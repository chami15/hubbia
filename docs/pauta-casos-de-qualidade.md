# Casos de qualidade da Pauta (issue #23)

Decisão: o menor ciclo que pega regressão grosseira de **prompt ou modelo** na Pauta, sem infraestrutura nova e sem
custo fixo. Ferramenta: `backend/scripts/avaliar_pauta.py`. Juiz: `avaliar()` no mesmo arquivo, testado em
`backend/tests/test_avaliar_pauta.py`.

## Como usar

```bash
python -m scripts.avaliar_pauta              # lista os casos e o custo estimado; não chama nada
python -m scripts.avaliar_pauta --chamar     # uma chamada real por caso
```

Na VPS, dentro do backend de um testador (o gasto entra em `tick_execucoes` e no teto diário dele, como todo gasto):

```bash
docker exec hubbia-becu-api python -m scripts.avaliar_pauta --chamar
```

**Quando rodar:** antes de mexer no prompt da Pauta (`agents/pauta/agente.py`) ou trocar `LLM_MODEL_CHEAP`, e depois:
os dois resultados vão na descrição do commit/PR. Nunca no CI, nem no deploy, nem sozinho (regra de custo do projeto).

## Respostas às perguntas da issue

1. **`tick_execucoes` basta para replay?** Não para casos versionados. O texto vem truncado em 4.000 caracteres, não
   guarda a versão do prompt e, desde a #34, some em 30 dias. E, mais importante: é dado real de pessoa, e o repositório
   é público. Serve para **ler e achar o modo de falha**; o caso que vai para o repositório é reescrito do zero, sintético.
2. **Quais falhas importam e quais o código julga?** Quase todas as que importam na organização em lote são mecânicas,
   porque a saída é estruturada:
   - texto na tarefa errada ou tarefa inventada (`tarefa_id` fora da lista);
   - tarefa nova na frente errada;
   - prazo inventado ou errado (o relativo, "até sexta", é o que mais quebra);
   - checklist com item a mais (inventado);
   - certeza num texto ambíguo (devia virar pergunta) e dúvida num óbvio.

   Todas viram checagem em código, sem LLM-juiz. O que precisa de leitura (sugestão genérica no "próximo passo",
   contexto que perde informação) fica para um segundo passo, com juiz binário, se a primeira rodada mostrar que vale.
3. **Quantos casos e quanto custa?** Seis, um por modo de falha acima. Cerca de US$ 0,003 por rodada no `gpt-6-luna`
   (uma chamada por caso). Seis não medem qualidade fina, e não é o objetivo: pegam quebra grosseira, como modelo novo
   que ignora o formato, inventa tarefa ou erra prazo relativo.
4. **Onde roda?** Script manual, antes e depois da mudança. Um job de CI precisaria da chave da OpenAI no GitHub e
   gastaria a cada push; não compensa com seis casos.
5. **Como versionar prompt e casos juntos?** Moram no mesmo repositório. Mudou o prompt, o mesmo commit mostra o
   resultado do script. Caso novo entra quando um bug de qualidade real aparecer: o modo de falha vira caso sintético,
   do mesmo jeito que bug de código vira teste de regressão.

## Quando expandir

- Um modo de falha visto em uso real e não coberto: caso novo (sintético) na lista `CASOS`.
- Outra função da Pauta começar a dar problema (sugestão, contexto, clarear a vista): casos para ela, mesmo juiz em código
  onde der.
- Outro agente entrar no produto: o mesmo formato (casos + `avaliar()` puro + `--chamar`).
