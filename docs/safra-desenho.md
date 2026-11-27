# Safra: gerente do dinheiro (desenho para aprovação)

> **Status:** desenho de 2026-11-27, **sem "pode"**. Nada foi codado. Substitui `docs/investimentos-proposta.md`.
> Branch `feat/safra`, a partir da `feat/andares` (o 2º andar já existe e está vazio esperando o Safra).
>
> Decidido pelo chefe (2026-11-13 e 2026-11-27): agente **separado da Cifra**; nome **Safra**; começa **só com CDB**
> (duas caixinhas, uma a 100% e outra a 120% do CDI, que ele mesmo atualiza); dados **à mão**, mais o que a Cifra já
> sabe; avisos **só no painel**; Safra no 2º andar e Cifra no térreo, por enquanto; teto da fatura definido por ele,
> com o Safra sugerindo um **teto ideal** pela renda e pelos gastos; ações e fundos ficam fora da primeira versão.

## O papel

A **Cifra olha para trás**: o que entrou, o que saiu e o que sobrou, pelo extrato. O **Safra olha para frente**: quanto
vai sair nos próximos meses, se uma compra cabe, se vale pagar à vista ou parcelado, se vai no crédito ou no pix, e
quanto o dinheiro rende nas caixinhas. Duas partes:

1. **Carteira:** as caixinhas de CDB, quanto rendem de verdade (descontado o imposto) e qual rende mais.
2. **Planejamento:** cartão (limite, teto, as próximas 12 faturas) e o **"posso comprar?"**: o chefe preenche a compra
   e o Safra devolve o veredito com a conta à mostra.

**Tudo isso é conta, não LLM.** O LLM entra só no relatório do mês (S6), por botão, uma vez por mês.

## O que a Cifra sabe, e o que não sabe (limitação honesta)

A Cifra importa o extrato da **conta** (Itaú e Nubank), não a **fatura do cartão**. Então:

| Dado | Da Cifra? |
|---|---|
| Renda (entradas) dos últimos meses | **sim** |
| Gastos fora do cartão (débito, pix, boleto) | **sim** |
| Quanto foi pago de fatura em cada mês (a linha "pagamento de fatura") | **sim**: dá a fatura média real |
| Assinaturas debitadas na conta | **sim** (já detectadas em `recorrencias.py`) |
| **As compras e as parcelas dentro da fatura** | **não**: viram uma linha só, o pagamento |

Por isso, como o chefe decidiu, os **compromissos do cartão** (fixos e parcelas em andamento) entram **à mão** na S1.
Proposta para depois (backlog, não está nas fases): a Cifra importar também o **CSV da fatura** do cartão. Aí as parcelas
("Parcela 3/10") entram sozinhas e o cadastro manual vira só correção.

**Contrato com a Cifra:** o Safra **só lê** (queries nomeadas novas, só `SELECT`, em `sql/transacoes.sql`). Nunca escreve
nas tabelas dela. Se a Cifra não tiver dado bastante (menos de um mês de extrato), o Safra diz o que falta e pede o valor
à mão, em vez de chutar.

## As regras do dinheiro (decisões do chefe viradas regra)

Todas são funções puras em `resolvers/safra_calculo.py`, testadas com casos de verdade. Dinheiro em `Decimal` (centavos
exatos), nunca `float`.

### R1. À vista ou parcelado

Compara o preço à vista com o **valor presente** das parcelas: quanto seria preciso deixar hoje na caixinha para pagar
cada parcela no mês dela. A taxa é a da **caixinha que o chefe escolher** (padrão: a de maior rendimento), com o
**imposto de renda regressivo** de cada prazo (22,5% até 180 dias, 20% até 360, 17,5% até 720, 15% depois).

Exemplo (CDI ilustrativo de 14% ao ano): geladeira por R$ 3.000 em 12x de R$ 250 sem juros, ou R$ 2.850 à vista (5% de
desconto). Para pagar as 12 parcelas basta deixar hoje R$ 2.836 na caixinha de 100% ou **R$ 2.804 na de 120%**. As duas
saem mais baratas que os R$ 2.850 à vista: **parcelado ganha** (cerca de R$ 46 a mais no bolso com a caixinha de 120%).
O empate fica perto de 6,5% de desconto. Parcelado **com juros** entra na mesma conta e quase sempre perde.

### R2. Cabe no limite e no teto

- **Limite:** compra parcelada prende o valor **inteiro** no limite na hora e vai liberando conforme cada parcela é paga.
  O Safra projeta o limite livre mês a mês.
- **Fatura:** as próximas 12 faturas = fixos + parcelas em andamento + a compra nova. Veredito por mês: cabe no teto /
  cabe no limite mas passa do teto / não cabe no limite.

### R3. Teto da fatura

- **Teto definido:** o chefe escreve e muda quando quiser. É o que vale para os vereditos.
- **Teto ideal (sugestão):** renda média dos últimos 3 meses − gastos médios fora do cartão − aporte mínimo (padrão 10%
  da renda, ele muda). O painel mostra a conta ("de onde saiu esse número"), nunca só o resultado. Sem dado da Cifra,
  usa a renda que ele digitar.

### R4. Crédito ou pix, e em quantas vezes

A natureza da compra manda (pedido do chefe: "pagou, comeu", eletrodoméstico, viagem):

| Natureza | Exemplos | Regra |
|---|---|---|
| **Consumo na hora** | Uber, iFood, cinema, mercado do dia | **Nunca parcelado.** Crédito à vista só se a fatura tem folga no teto; senão pix. |
| **Dura pouco** | roupa, curso curto | Parcelas no máximo até a vida útil (padrão 6 meses). |
| **Durável** | geladeira, eletrodoméstico, videogame, móvel | Usa o **máximo de parcelas sem juros** que caiba no teto, até a vida útil (geladeira dura mais de 12 meses: 12x sem juros, sim). |
| **Com data** | viagem, show, evento | **Nenhuma parcela depois do evento**: as parcelas terminam no mês dele. |

Valem para todas:
- Com **desconto no pix maior que o rendimento** do dinheiro no período, pix ganha (é a R1).
- **Parcela mínima** (padrão R$ 100, o chefe muda): abaixo dela não parcela. Sem isso a fatura vira pó de parcelinhas,
  difícil de acompanhar.
- Juros só entram se o chefe informar parcelamento com juros; aí a R1 mostra quanto custa.

**A pergunta do chefe, jogo de tabuleiro ou videogame:** são **duráveis** (duram anos), então crédito sem juros vale.
- Videogame de R$ 3.000 em 10x sem juros: crédito em 10x, se as faturas couberem no teto.
- Jogo de tabuleiro de R$ 250: durável, mas pequeno. Com parcela mínima de R$ 100, no máximo 2x; na prática **crédito
  à vista**, pagando só na fatura (o dinheiro rende até lá). Pix só se tiver desconto no pix.

Quem escolhe a natureza é o chefe, em botões no formulário. O Safra **pré-seleciona** por um dicionário de palavras
(iFood → consumo na hora; geladeira → durável), sem LLM. A vida útil vem preenchida pela natureza e ele pode mudar.

### R5. Caixinhas

Rendimento líquido projetado (mês, 6 meses, 1 ano) de cada caixinha, com o imposto do prazo, e a diferença entre elas
("a de 120% rende R$ X a mais por mês com o mesmo saldo"). Liquidez diária: o imposto conta pelo tempo que o dinheiro
fica, por isso a R1 usa o prazo de cada parcela.

## Banco (`020_safra.sql`)

| Tabela | Para quê | Campos principais |
|---|---|---|
| `safra_caixinhas` | Os CDBs | `nome`, `percentual_cdi` (100, 120), `saldo`, `liquidez` ('diaria' ou 'vencimento'), `vencimento` (opcional), `ativa`, `atualizado_em` |
| `safra_cartoes` | O cartão (a tela mostra um; o banco aceita mais) | `nome`, `limite`, `dia_fechamento`, `dia_vencimento`, `teto_fatura` (o definido; nulo = ainda não definiu), `ativo` |
| `safra_compromissos` | O que já pesa nas faturas | `cartao_id`, `descricao`, `tipo` ('fixo' ou 'parcelada'), `valor_parcela`, `primeiro_mes`, `parcelas_total` (nulo no fixo), `origem` ('manual', 'simulacao'), `simulacao_id`, `ativo` |
| `safra_simulacoes` | Cada "posso comprar?" e o que o chefe fez | `descricao`, `natureza`, `valor_avista`, `desconto_avista`, `parcelas_sem_juros`, `valor_parcelado`, `data_evento`, `vida_util_meses`, `caixinha_id`, `resultado` (JSONB: veredito e contas), `decisao` ('avista', 'parcelado', 'desisti', nulo), `criado_em` |
| `safra_config` | Uma linha só | `aporte_minimo_pct` (10), `parcela_minima` (100), `renda_manual` (opcional), `cdi_manual_aa` (opcional), `cdi_bc_aa` e `cdi_bc_em` (cache do Banco Central) |
| `safra_relatorios` | S6 | `mes_referencia` UNIQUE, `relatorio` JSONB, `modelo`, `tokens_in`, `tokens_out`, `custo_usd` |

Decisões:
- "Comprei parcelado" numa simulação vira **compromisso** sozinho (escrita no banco próprio, não precisa de confirmação).
  "Comprei à vista" no crédito vira compromisso de uma parcela; no pix, nada.
- Compromisso que terminou não é apagado: `ativo` some da projeção, o histórico fica.
- Todas entram em `tests/conftest.py::_TABELAS`.
- Agente no `seed.py`: `especialidade: "safra"`, cor própria (a definir na S5, sem repetir as do prédio), extroversão baixa.

## LLM: onde entra e onde não entra

| Onde | LLM? | Por quê |
|---|---|---|
| Rendimento, à vista x parcelado, limite, teto, crédito x pix | **não** | É conta: tem resposta certa, e LLM erra conta |
| Pré-seleção da natureza da compra | **não** | Dicionário de palavras; quem decide é o chefe |
| Texto do veredito | **não** | Modelo de frase com os números ("parcelado ganha: R$ 46 a mais na caixinha") |
| **Relatório do mês (S6)** | **sim** | Síntese: o que mudou, como as decisões do mês se saíram, o que olhar no próximo |

Relatório (padrão A, chamada estruturada única): só por botão; **um por mês** (trava determinística por `mes_referencia`
UNIQUE, checada antes de chamar); checa o orçamento diário antes; registra em `tick_execucoes`; `include_raw=True`;
nunca retry automático. O LLM recebe só números já calculados e devolve texto curto em campos fixos. Custo esperado:
centavos de dólar por mês.

## Guardrails e regras

1. **Nunca indica ativo específico** (ação, fundo, CDB de banco tal) e **nunca move dinheiro** nem fala com banco ou
   corretora. Só compara o que o chefe digitou. O prompt do relatório proíbe e a saída é validada: menção a ticker
   (padrão `ABCD3`/`ABCD11`) derruba o relatório com erro claro.
2. **Sem chute:** faltou dado (renda, limite, CDI), o veredito é "não dá para dizer" com o que falta, não um número inventado.
3. **CDI do Banco Central** (API pública SGS, série 12): só leitura; no máximo **uma busca por dia** (cache em
   `safra_config`); tempo-limite curto; sem nova tentativa automática. Falhou: usa o último valor guardado ou o CDI
   digitado, e o painel mostra a data do valor usado. (Neste ambiente de nuvem a API está bloqueada pela rede; nos
   testes ela é simulada.)
4. **Validação na entrada:** valores maiores que zero, 1 a 24 parcelas, percentual do CDI entre 1 e 300, data do evento
   no futuro. Erro → 422 com mensagem legível.
5. **Safra só lê a Cifra.** Nunca escreve em `transacoes` nem em nada dela.
6. **Custo nunca na UI** (o relatório grava modelo, tokens e custo, como todos).
7. **Simulação é sugestão.** Quem compra é o chefe; o Safra só registra o que ele disser que fez.
8. **Avisos só no painel** (decisão do chefe), calculados na leitura: caixinha com vencimento perto, fatura projetada
   acima do teto, limite livre baixo. Nada de mensagem no chat, nada no tick. O Safra **não** ganha handler de trabalho
   no tick (não tem o que fazer sozinho).

## Painel (S5)

Duas abas, sem chat (princípio 5):
- **Carteira:** as duas caixinhas (saldo, % do CDI, rende líquido por mês), a diferença entre elas, o CDI usado e a data dele.
- **Planejamento:** cartão (limite, teto definido e o ideal com a conta), as **próximas 12 faturas** em barras contra o
  teto e o limite, a lista de compromissos (adicionar, encerrar) e o **"posso comprar?"**: formulário curto → card com o
  veredito (à vista/parcelado, crédito/pix, em quantas vezes, cabe/não cabe) e "abrir a conta". Embaixo, o histórico das
  simulações com o que ele decidiu.

No prédio: personagem e sala no **2º andar** (cofre, gráfico na parede, mesa), personalidade e lugar de descanso, como
todo agente (receita do `frontend/src/features/predio/AGENTS.md`).

## Fases (cada uma com testes, commit próprio e o chefe vendo antes da próxima)

| Fase | Entrega | Testes principais |
|---|---|---|
| **S1** | Migration, seed, cadastro: caixinhas, cartão, compromissos, config (CRUD por API) | Validações (422), CRUD, compromisso que termina sai da projeção, tabelas limpas entre testes |
| **S2** | Motor puro de cálculo: rendimento líquido, IR por prazo, valor presente (R1); CDI do Banco Central com cache e plano B | Vetores fixos (o exemplo da geladeira acima vira teste), troca de IR na virada de 180/360/720 dias, uma busca por dia, falha do BC usa o guardado |
| **S3** | Leitura da Cifra (renda, gastos fora do cartão, fatura média) e projeção das 12 faturas + teto ideal (R2, R3) | Dados reais no Postgres de teste; sem extrato → pede à mão; limite liberando parcela a parcela |
| **S4** | "Posso comprar?" (R1 a R4), histórico, "comprei" vira compromisso | Tabela de casos: iFood, geladeira 12x, viagem em 4 meses com 10x oferecidas (só 4x), videogame, jogo de tabuleiro, compra que estoura o limite, pix com desconto |
| **S5** | Painel (duas abas) e Safra no 2º andar | Vitest (hooks e lógica de tela) e navegador com console limpo |
| **S6** | Relatório do mês (LLM) | Trava de um por mês com `call_count == 0`, gasto registrado, ticker na saída é rejeitado |

Ordem: backend primeiro (S1 a S4), tela depois (S5), LLM por último (S6).

## Fora desta versão (backlog, com o porquê)

- **Ações e fundos** (decisão do chefe): precisam de cotação externa (chave e rede), vigilância contínua (custo) e
  esbarram na trava de não indicar ativo. Voltam quando houver carteira além do CDB.
- **Importar a fatura do cartão na Cifra:** resolve as parcelas sozinhas; mexe no domínio da Cifra, então fica para depois.
- **Sugestão de "quando comprar"** (esperar e juntar na caixinha antes de comprar): cabe na R1, mas só depois de ver a S4 em uso.
