# Safra: gerente do dinheiro (desenho para aprovação)

> **Status:** **S1 a S6 feitas** (2026-11-27, branch `feat/safra`, sem PR). A chamada real à OpenAI do relatório não foi testada (sem chave no ambiente). Desenho de 2026-11-27, aprovado pelo chefe ("depois já comece fazendo"), com as correções dele do mesmo dia
> (sem parcela mínima: o melhor parcelamento é pelo tempo de proveito e pelo peso na fatura; investir no mínimo 20%;
> plano com reserva de emergência primeiro; pedidos de retirada da reserva). Substitui `docs/investimentos-proposta.md`.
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

1. **Carteira e plano:** as caixinhas de CDB, quanto rendem de verdade (descontado o imposto), a **reserva de
   emergência** (quanto falta, quando fica pronta), os **objetivos** depois dela e os **pedidos de retirada**.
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
desconto). Para pagar as 12 parcelas basta deixar hoje R$ 2.837,81 na caixinha de 100% ou **R$ 2.806,44 na de 120%**.
As duas saem mais baratas que os R$ 2.850 à vista: **parcelado ganha** (R$ 43,56 a mais no bolso com a caixinha de
120%). O empate fica em 6,5% de desconto (5,4% na de 100%). Esses números são teste (`test_safra_calculo.py`). Parcelado **com juros** entra na mesma conta e quase sempre perde.

### R2. Cabe no limite e no teto

- **Limite:** compra parcelada prende o valor **inteiro** no limite na hora e vai liberando conforme cada parcela é paga.
  O Safra projeta o limite livre mês a mês.
- **Fatura:** as próximas 12 faturas = fixos + parcelas em andamento + a compra nova. Veredito por mês: cabe no teto /
  cabe no limite mas passa do teto / não cabe no limite.

### R3. Teto da fatura e investimento mínimo

- **Investimento mínimo:** **20% da renda**, sempre (regra 50/30/20: 50% necessidades, 30% desejos, 20% investir). O
  chefe pode subir (25%, 30%), nunca é tirado da conta. É o **piso** que o teto da fatura respeita.
- **Teto definido:** o chefe escreve e muda quando quiser. É o que vale para os vereditos.
- **Teto ideal (sugestão):** renda média dos últimos 3 meses − gastos médios fora do cartão − investimento mínimo. O
  painel mostra a conta ("de onde saiu esse número"), nunca só o resultado. Sem dado da Cifra, usa a renda que ele
  digitar. Teto definido acima do ideal: aviso no painel ("assim sobram só X% para investir").

### R4. Crédito ou pix, e o melhor parcelamento

**Não existe parcela mínima** (correção do chefe). O melhor parcelamento sai de dois limites:

1. **Tempo de proveito** (teto de parcelas): a compra não pode continuar na fatura depois que acabou de servir. "Não quero
   um jogo de PS5 na fatura por um ano depois que já zerei." Parcelas ≤ meses de proveito.
2. **Peso na fatura** (piso de parcelas): a parcela não pode pesar demais. Parcela ≤ **15% do teto da fatura** (padrão; o
   chefe muda) **e** a fatura do mês continua dentro do teto.

Entre os dois, fica o **menor número de parcelas que não pesa**: paga logo, sem apertar.

Exemplo do chefe: jogo de R$ 250, fatura média de R$ 500, zera em uns 4 meses, até 12x sem juros.
- 12x de R$ 20: leve, mas fica 8 meses na fatura depois de zerado. **Passa do proveito.**
- 2x de R$ 125: 25% da fatura. **Pesa demais.**
- 3x de R$ 83: 17%. Ainda pesa.
- **4x de R$ 62,50: 12,5%, termina junto com o proveito. É esta.**

Se nenhum número de parcelas cabe nos dois limites (proveito curto e compra cara para a fatura), o veredito diz isso
com todas as letras: "pesa demais para o tempo que vai durar; vale juntar antes e comprar depois". Nunca força.

A natureza da compra preenche o tempo de proveito (o chefe ajusta no formulário):

| Natureza | Exemplos | Proveito padrão | Regra |
|---|---|---|---|
| **Consumo na hora** | Uber, iFood, cinema, mercado do dia | 0 | **Nunca parcelado.** Crédito à vista se a fatura tem folga no teto; senão pix. |
| **Lazer** | jogo, livro, ingresso de curso curto | 3 meses | Proveito curto: poucas parcelas, pelo peso. |
| **Dura pouco** | roupa, tênis, fone barato | 6 meses | Idem. |
| **Durável** | geladeira, eletrodoméstico, console, móvel | 24 meses | Usa o **máximo de parcelas sem juros** que respeite o peso (geladeira 12x sem juros: sim). |
| **Com data** | viagem, show, evento | até a data | **Nenhuma parcela depois do evento.** |

Valem para todas:
- **Com desconto no pix ou à vista**, a R1 decide se o desconto ganha do parcelado.
- **Parcelado com juros** só se o chefe informar; a R1 mostra quanto custa, e quase sempre perde.
- Crédito à vista (1x) e pix sem desconto: o crédito ganha o rendimento até a fatura, **se** a fatura tem folga no teto.

**Jogo de tabuleiro ou videogame?** O console é **durável**: até 12x sem juros, se a parcela respeitar o peso. O jogo
(de console ou de tabuleiro) é **lazer**: o proveito curto manda, e o peso escolhe entre 1x e poucas parcelas, como no
exemplo acima.

Quem escolhe a natureza é o chefe, em botões no formulário. O Safra **pré-seleciona** por um dicionário de palavras
(iFood → consumo na hora; geladeira → durável), sem LLM.

### R5. Caixinhas

Rendimento líquido projetado (mês, 6 meses, 1 ano) de cada caixinha, com o imposto do prazo, e a diferença entre elas
("a de 120% rende R$ X a mais por mês com o mesmo saldo"). Cada caixinha tem um **papel**: `reserva` ou `investimento`
(o chefe marca qual é qual).

### R6. Plano: reserva primeiro, depois objetivos

1. **Reserva de emergência = 6 × renda mensal** (regra do chefe; o número de meses ele muda). É o **objetivo 1**, sempre.
   O padrão mais citado é 6 meses de **custo de vida**; usar a renda é mais conservador (a reserva fica maior), e é o que
   ele escolheu.
2. **Enquanto a reserva não está completa**, todo o investimento mínimo vai para ela. O painel mostra quanto falta e em
   quantos meses fica pronta no ritmo atual.
3. **Reserva completa:** os aportes passam para os **objetivos** que o chefe cadastrar (nome, valor, prazo, ordem). Cada
   um mostra quanto falta, quanto por mês para chegar no prazo e se o ritmo atual chega.
4. **Reserva abaixo do alvo** (depois de uma retirada, ou porque a renda subiu): volta a ser a prioridade, até repor.

### R7. Pedido de retirada (o chefe pergunta antes de tirar)

O chefe manda: **valor**, **para quê** (texto curto) e o **motivo** em botões: saúde, casa ou carro (conserto
necessário), perda de renda, compra planejada, oportunidade, outro. O Safra responde com a conta à mostra:

- **Emergência de verdade** (saúde, conserto necessário, perda de renda): é para isso que a reserva existe. **Retirar.**
  Mostra quanto a reserva fica, quanto tempo leva para repor no ritmo atual e de onde tirar (a caixinha de menor
  rendimento primeiro).
- **Compra planejada, oportunidade, outro:** **não sai da reserva.** Ele compara, com a R1 e a R4, parcelar no crédito
  sem juros (se a natureza e o peso deixarem) ou juntar antes (quanto por mês, por quantos meses). Se o dinheiro sai de
  uma caixinha de investimento (não da reserva), mostra o que se perde de rendimento.
- **Melhor momento para tirar:** dinheiro aplicado há **menos de 30 dias** paga IOF sobre o rendimento (cada aporte conta
  separado), e o IR cai com o tempo (22,5% até 180 dias, 20% até 360). Se der para esperar alguns dias até o aporte
  completar 30 dias, ele avisa. Como o Safra não sabe a data de cada aporte, o chefe informa no pedido se houve aporte
  no último mês.
- O pedido e o que o chefe decidiu ficam no histórico. **Retirada é só registro**: o Safra nunca move dinheiro.

## Banco (`020_safra.sql`)

| Tabela | Para quê | Campos principais |
|---|---|---|
| `safra_caixinhas` | Os CDBs | `nome`, `percentual_cdi` (100, 120), `saldo`, `papel` ('reserva' ou 'investimento'), `liquidez` ('diaria' ou 'vencimento'), `vencimento` (opcional), `ativa`, `atualizado_em` |
| `safra_cartoes` | O cartão (a tela mostra um; o banco aceita mais) | `nome`, `limite`, `dia_fechamento`, `dia_vencimento`, `teto_fatura` (o definido; nulo = ainda não definiu), `ativo` |
| `safra_compromissos` | O que já pesa nas faturas | `cartao_id`, `descricao`, `tipo` ('fixo' ou 'parcelada'), `valor_parcela`, `primeiro_mes`, `parcelas_total` (nulo no fixo), `origem` ('manual' ou 'simulacao'), `simulacao_id`, `ativo` |
| `safra_simulacoes` | Cada "posso comprar?" e o que o chefe fez | `descricao`, `natureza`, `valor_total`, `valor_avista`, `parcelas_sem_juros`, `meses_proveito`, `data_evento`, `cartao_id`, `caixinha_id`, `resultado` (JSONB), `decisao` ('credito', 'pix', 'desisti' ou nulo), `parcelas_escolhidas` |
| `safra_objetivos` | O que vem depois da reserva | `nome`, `valor_alvo`, `prazo` (opcional), `ordem`, `concluido` |
| `safra_retiradas` | Cada pedido de retirada e a decisão | `valor`, `para_que`, `motivo`, `aporte_recente`, `caixinha_id`, `resultado` (JSONB), `decisao` ('retirei', 'parcelei', 'esperei', 'desisti' ou nulo) |
| `safra_config` | Uma linha só | `investimento_min_pct` (20), `reserva_meses` (6), `peso_max_parcela_pct` (15), `renda_manual`, `cdi_manual_aa`, `cdi_bc_aa` e `cdi_bc_em` (cache do Banco Central) |
| `safra_relatorios` | S6 | `mes_referencia` UNIQUE, `relatorio` JSONB, `modelo`, `tokens_in`, `tokens_out`, `custo_usd` |

Decisões:
- "Comprei parcelado" numa simulação vira **compromisso** sozinho (escrita no banco próprio, não precisa de confirmação).
  "Comprei à vista" no crédito vira compromisso de uma parcela; no pix, nada.
- "Retirei" num pedido **não** mexe no saldo sozinho: o chefe atualiza o saldo da caixinha (o Safra não sabe o valor exato que caiu).
- Compromisso que terminou não é apagado: `ativo` some da projeção, o histórico fica.
- Todas entram em `tests/conftest.py::_TABELAS`.
- Agente no `seed.py`: `especialidade: "safra"`, cor própria (a definir na S5, sem repetir as do prédio), extroversão baixa.

## LLM: onde entra e onde não entra

| Onde | LLM? | Por quê |
|---|---|---|
| Rendimento, à vista x parcelado, limite, teto, crédito x pix, melhor parcelamento, reserva, retirada | **não** | É conta e regra: tem resposta certa, e LLM erra conta |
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
4. **Validação na entrada:** valores maiores que zero, 1 a 24 parcelas, percentual do CDI entre 1 e 300, percentuais da
   configuração entre 0 e 100, data do evento no futuro. Erro → 422 com mensagem legível.
5. **Safra só lê a Cifra.** Nunca escreve em `transacoes` nem em nada dela.
6. **Custo nunca na UI** (o relatório grava modelo, tokens e custo, como todos).
7. **Simulação é sugestão.** Quem compra é o chefe; o Safra só registra o que ele disser que fez.
8. **Avisos só no painel** (decisão do chefe), calculados na leitura: caixinha com vencimento perto, fatura projetada
   acima do teto, limite livre baixo, reserva abaixo do alvo, teto definido que come o investimento mínimo. Nada de mensagem no chat, nada no tick. O Safra **não** ganha handler de trabalho
   no tick (não tem o que fazer sozinho).

## Painel (S5)

Duas abas, sem chat (princípio 5):
- **Carteira e plano:** as caixinhas (saldo, % do CDI, papel, rende líquido por mês), o CDI usado e a data dele, a
  reserva (barra até 6 × renda, quanto falta, quando fica pronta), os objetivos em ordem e o **"posso tirar?"** (pedido
  de retirada → card com o veredito).
- **Planejamento:** cartão (limite, teto definido e o ideal com a conta), as **próximas 12 faturas** em barras contra o
  teto e o limite, a lista de compromissos (adicionar, encerrar) e o **"posso comprar?"**: formulário curto → card com o
  veredito (à vista/parcelado, crédito/pix, em quantas vezes, cabe/não cabe) e "abrir a conta". Embaixo, o histórico das
  simulações com o que ele decidiu.

No prédio: personagem e sala no **2º andar** (cofre, gráfico na parede, mesa), personalidade e lugar de descanso, como
todo agente (receita do `frontend/src/features/predio/AGENTS.md`).

## Fases (cada uma com testes, commit próprio e o chefe vendo antes da próxima)

| Fase | Entrega | Testes principais |
|---|---|---|
| **S1** | Migration, seed, cadastro: caixinhas, cartão, compromissos, objetivos, configuração (API) | Validações (422), cadastro e edição, compromisso encerrado sai da lista ativa, tabelas limpas entre testes |
| **S2** | Motor puro de cálculo: rendimento líquido, IR e IOF por prazo, valor presente (R1); CDI do Banco Central com cache e plano B | Vetores fixos (o exemplo da geladeira vira teste), virada de IR em 180/360/720 dias, uma busca por dia, falha do BC usa o guardado |
| **S3** | Leitura da Cifra (renda, gastos fora do cartão), projeção das 12 faturas, teto ideal e investimento mínimo (R2, R3), reserva e objetivos (R6) | Dados reais no Postgres de teste; sem extrato → pede à mão; limite liberando parcela a parcela; reserva incompleta recebe tudo |
| **S4** | "Posso comprar?" (R1, R4) e "posso tirar?" (R7), histórico, "comprei" vira compromisso | Casos: iFood, jogo de R$ 250 (4x), geladeira 12x, console, viagem em 4 meses com 10x oferecidas (só 4x), compra que estoura o limite, pix com desconto, retirada de emergência, retirada para compra (não sai da reserva), aporte com menos de 30 dias |
| **S5** | Painel (duas abas) e Safra no 2º andar | Vitest (hooks e lógica de tela) e navegador com console limpo |
| **S6** | Relatório do mês (LLM) | Trava de um por mês com `call_count == 0`, gasto registrado, ticker na saída é rejeitado |

Ordem: backend primeiro (S1 a S4), tela depois (S5), LLM por último (S6).

### S1 como ficou (implementada, 2026-11-27)

- `020_safra.sql`: `safra_caixinhas`, `safra_cartoes`, `safra_compromissos`, `safra_objetivos`, `safra_config`.
  Simulações e retiradas ficam para a migration da S4, o relatório para a da S6 (como na Pauta, cada fase traz a sua).
- Compromisso guarda o **primeiro mês** e o **total de parcelas**; "parcela 3 de 10" e "terminou" são conta sobre o mês
  de referência, então nada envelhece. Parcelado que terminou sai da lista e continua no banco.
- `resolvers/safra.py` + `routers/safra.py` (`/safra/caixinhas`, `/cartoes`, `/compromissos`, `/objetivos`, `/config`):
  cadastro e edição com validação e frase legível (422), 404 do que não existe. Dinheiro em `Decimal`, centavo exato.
  No PATCH, `null` só apaga o que pode ser apagado (vencimento, teto, prazo, renda e CDI digitados).
- `safra_config` nasce com os padrões na primeira leitura: investir 20%, reserva de 6 meses, parcela até 15% do teto.
- Seed: agente **Safra** (`especialidade: "safra"`, verde-broto `#84cc16`, provisório até a S5).
- `tests/test_safra.py`: 37 testes (Postgres real); mutações conferidas (parcela do mês, último mês, `null` no PATCH,
  vencimento em liquidez diária).

### S2 como ficou (implementada, 2026-11-27)

- `resolvers/safra_calculo.py`: motor puro em `Decimal`. CDB rende o percentual do CDI por dia útil (dias corridos ×
  252/365); IOF regressivo nos 29 primeiros dias e IR regressivo sobre o que sobra do IOF; valor presente das parcelas
  com o imposto do prazo de cada uma (R1); rendimento líquido em 1 mês, 6 meses e 1 ano (R5).
- `agents/safra/banco_central.py`: CDI da SGS (série 12, % ao dia, anualizado em 252 dias úteis), tempo-limite de 5 s,
  sem nova tentativa. Formato conferido contra a resposta real da API (vira teste). A rede da nuvem bloqueia a API: nos
  testes ela é sempre simulada.
- `021_safra_cdi.sql`: data da última **tentativa**, para "uma busca por dia" valer também quando o Banco Central falha.
- `resolvers/safra_carteira.py`: CDI em uso (Banco Central recente → digitado → Banco Central antigo com aviso da data →
  nenhum, e aí a conta não sai), carteira com o rendimento de cada caixinha e quanto renderia a mais na melhor, e a
  calculadora à vista x parcelado com o veredito em uma frase (modelo de frase, sem LLM).
- Rotas: `GET /safra/cdi`, `GET /safra/carteira`, `POST /safra/calcular/avista-ou-parcelado`.
- `tests/test_safra_calculo.py`: 44 testes, conferidos contra uma conta independente em float; mutações pegas (IR sobre
  o bruto, primeira parcela no dia da compra, busca contando só sucesso, ignorar o CDI digitado).

### S3 como ficou (implementada, 2026-11-27)

- `sql/safra_cifra.sql` + `resolvers/safra_cifra.py`: lê da Cifra (só `SELECT`, teste prova que nada muda) os 3 meses
  completos antes do atual e tira as médias de renda, gastos fora do cartão e fatura paga. Classifica cada linha por
  palavra-chave: pagamento de fatura, aplicar/resgatar caixinha (dinheiro que só trocou de lugar, fica de fora) ou normal.
  Média só dos meses que têm extrato. Limitação: transferência entre contas próprias conta como renda e gasto, por isso
  a **renda digitada vale mais** que a calculada.
- `resolvers/safra_regras.py` (puro): as 12 faturas com o limite livre (o parcelado prende todas as parcelas que faltam
  e vai soltando; o fixo só o mês dele), o teto ideal com a conta escrita, o plano (reserva = N × renda primeiro;
  objetivos enchidos na ordem pelo saldo das caixinhas de investimento; prazo no ritmo do investimento mínimo, sem contar
  rendimento, para errar para o lado pessimista) e os avisos do painel.
- Dinheiro nas frases no padrão brasileiro (`reais()`: R$ 1.400,00; `pct()`: 20%). Achado no caminho: `Decimal.normalize()`
  escrevia "investir 2E+1%"; virou teste de regressão.
- Rota: `GET /safra/planejamento` (faturas, teto definido e ideal, médias da Cifra, renda e de onde veio, plano, avisos).
- `tests/test_safra_planejamento.py`: 31 testes; mutações pegas (limite só da parcela do mês, caixinha contando como
  renda, mês corrente na média, saldo investido ignorado nos objetivos).

### S4 como ficou (implementada, 2026-11-27)

- `022_safra_simulacoes.sql`: `safra_simulacoes` e `safra_retiradas`, com o resultado do dia em JSONB (o histórico
  mostra o que o Safra disse, não o que diria hoje) e a decisão do chefe. Compromisso ganha `simulacao_id` (uma compra
  não vira dois compromissos).
- `resolvers/safra_decisao.py` (puro):
  - **natureza** pré-selecionada por dicionário ("jogo de PS5" é lazer; "PS5" é durável);
  - **melhor parcelamento**: teto pelo proveito (consumo só 1x; evento até o mês dele), piso pelo peso (parcela até
    15% do teto, **inclusive 1x**: o jogo de R$ 250 à vista pesa 50% de uma fatura de R$ 500), nenhuma fatura acima do
    teto e limite nunca negativo. Lazer e "dura pouco" ficam com o menor número que passa; durável e evento, com o maior.
    Nada passa: consumo vai no pix, o resto "vale juntar antes". Cada alternativa descartada diz por quê;
  - **desconto à vista**: a R1 contra o parcelamento escolhido decide pix ou crédito;
  - **retirada**: emergência (saúde, conserto, perda de renda) tira da reserva que rende menos primeiro e diz em quantos
    meses repõe; compra, oportunidade ou outro não sai da reserva (mostra tirar do investimento e quanto deixa de
    render, crédito sem juros ou juntar). Aporte nos últimos 30 dias: aviso do IOF.
- `resolvers/safra_simulacao.py`: junta cartão, teto (o definido; sem ele, o ideal), CDI e caixinha; guarda e decide.
  "Crédito" vira compromisso com a primeira parcela no mês seguinte à **decisão**; "pix" e "desisti" só registram;
  decidir duas vezes é 409. "Retirei" é registro: o saldo da caixinha não muda sozinho.
- Rotas: `GET /safra/natureza`, `POST/GET /safra/simulacoes`, `POST /safra/simulacoes/{id}/decisao`,
  `POST/GET /safra/retiradas`, `POST /safra/retiradas/{id}/decisao`.
- Aproximação conhecida: a compra de hoje cai na fatura do mês que vem (o dia do fechamento ainda não entra na conta).
- `tests/test_safra_decisao.py`: 36 testes com os exemplos do chefe; mutações pegas (peso só acima de 1x, sempre o
  máximo de parcelas, parcela depois do evento, limite ignorado, reserva que rende mais primeiro, compra saindo da reserva).

**Revisão do backend (revisor-hub, 2026-11-27):** nenhum bloqueante; os achados importantes viraram testes de regressão
(`TestRegressoes` em `test_safra_decisao.py` e `test_safra_planejamento.py`) e foram corrigidos: decisão e compromisso
numa transação só; caixinha que só libera no vencimento fora do "pode retirar"; perda de rendimento repartida por todas
as caixinhas; a última parcela dentro da projeção; compra nova marcada (não achada pelo nome); teto ideal que daria
zero vira "a renda não cobre"; média da Cifra sem mês só de aplicações e palavra-chave por palavra inteira.

### S5 como ficou (implementada, 2026-11-27)

- **Prédio:** personagem Safra (verde-broto `#84cc16`, camisa e gravata, barba, óculos), sala no **2º andar** (piso de
  madeira, estantes de pastas, arquivo de extratos, quadro de metas, bonsai e ficus, poltrona das contas para o
  descanso), ampliação própria (sala de planejamento com o "cofre" e a mesa das metas) e personalidade (sai pouco da
  sala). Na primeira visita ele já está no 2º andar; quem já tinha o prédio salvo adiciona pelo painel do prédio.
- **Painel** (`features/safra/`), em pixel art reaproveitando as peças da Pauta, duas abas:
  - **Planejamento:** cadastro do cartão; teto definido e o ideal com a conta, botão "usar o ideal"; as 12 faturas em
    barras contra a linha do teto (vermelho acima do teto); o que já pesa no cartão (lançar, encerrar); o **"posso
    comprar?"** (tipo pré-selecionado pela descrição, veredito em uma linha, motivos, "abrir a conta" com cada
    parcelamento e por que caiu, "comprei assim / paguei no pix / desisti") e o histórico.
  - **Carteira e plano:** CDI e de onde veio (campo para digitar quando o Banco Central não responde), caixinhas com
    saldo atualizável e quanto rendem por mês e por ano já sem imposto, a reserva em barra de blocos, os objetivos, o
    **"posso tirar?"** e os ajustes (renda, % para investir, meses de reserva, peso da parcela).
  - Avisos só no topo do painel (decisão do chefe). Nenhuma chamada de LLM.
- `types/safra.ts`, `api/safra.ts`, `hooks/useSafra.ts` (mutação recarrega no `onSettled`, teste em
  `hooks/__testes__/useSafra.test.ts`), lógica pura em `features/safra/logica.ts` (dinheiro em R$ 1.234,56, ler
  "1.234,56", barras das faturas, título do veredito) com testes.
- **Conferido no navegador com o backend de verdade** (Postgres e API rodando, sem simulação): abrir o Safra pelo painel
  do prédio, o jogo de R$ 250 (12x sem juros, 4 meses de proveito) virou "Crédito em 4x de R$ 62,50", "comprei assim"
  lançou no cartão e apareceu nas faturas, carteira e reserva com os números certos, retirada de emergência respondida.
  Console limpo. Obs.: a API só aceita a tela na porta 5173 (CORS), a do `npm run dev`.

### S6 como ficou (implementada, 2026-11-27)

- `023_safra_relatorios.sql` (`mes_referencia` UNIQUE) e `agents/safra/agente.py`: uma chamada estruturada (padrão A),
  modelo **barato**, `include_raw=True`, uma tentativa só; o modelo é criado dentro do `try` (sem chave, o erro sai ao
  criar); todo gasto, inclusive o que falhou, vai para `tick_execucoes`.
- `resolvers/safra_relatorio.py`: antes de gastar, um por mês (409), orçamento do dia (409) e "há o que relatar"
  (422). O contexto é montado em código, já com os números calculados (caixinhas, reserva, objetivos, cartão e
  próximas faturas, compras e retiradas do mês, avisos); o modelo só narra. Depois: listas cortadas em código e ticker
  de ativo (padrão `ABCD3`/`ABCD11`) derruba o relatório sem guardar. A API nunca devolve modelo, tokens nem custo.
- Rotas: `GET /safra/relatorio` (ler não gasta) e `POST /safra/relatorio` (só por clique).
- Tela: seção "relatório do mês" na aba Carteira e plano, botão com "pensando…" (RNF07).
- Achado no navegador: aviso de erro saía no topo do painel, fora da vista de quem tinha rolado até o botão. O aviso
  agora fica grudado no topo da área que rola (visual; conferido no navegador, sem lógica para extrair em teste).
- `tests/test_safra_relatorio.py`: 10 testes com o modelo simulado; `call_count == 0` nos três bloqueios; gasto em
  `tick_execucoes`; custo fora da resposta; mutações pegas (trava do mês, orçamento, ticker, custo na resposta).
- **Não testado:** a chamada real à OpenAI (não há chave neste ambiente). No navegador, sem chave, o botão mostra o
  erro claro, nada é guardado e a falha fica registrada.

## Fora desta versão (backlog, com o porquê)

- **Ações e fundos** (decisão do chefe): precisam de cotação externa (chave e rede), vigilância contínua (custo) e
  esbarram na trava de não indicar ativo. Voltam quando houver carteira além do CDB.
- **Importar a fatura do cartão na Cifra:** resolve as parcelas sozinhas; mexe no domínio da Cifra, então fica para depois.
- **Sugestão de "quando comprar"** (esperar e juntar na caixinha antes de comprar): cabe na R1, mas só depois de ver a S4 em uso.
