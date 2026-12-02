--QUERY: por_dia
-- Métricas de uso de UM banco (um testador), por dia no fuso do chefe. Só contagem: nenhum texto sai daqui.
-- Exemplo (migration 026) não conta. "Rodada de organizar" = um lote lido pela Pauta: o pegar_lote marca o lote
-- inteiro com o mesmo lida_em, então instantes distintos de lida_em são rodadas que leram pelo menos um texto
-- (rodada sem texto novo não chama LLM e não deixa rastro, de propósito). Texto escrito dentro de uma tarefa
-- nunca é "lido" (lida_em nulo) e por isso não vira rodada.
WITH eventos AS (
    SELECT (recebida_em AT TIME ZONE %(fuso)s)::date AS dia, 'texto' AS tipo, NULL::timestamptz AS lote
    FROM anotacoes WHERE NOT exemplo
    UNION ALL
    SELECT (lida_em AT TIME ZONE %(fuso)s)::date, 'rodada', lida_em
    FROM anotacoes WHERE NOT exemplo AND lida_em IS NOT NULL
    UNION ALL
    SELECT (criada_em AT TIME ZONE %(fuso)s)::date, 'criada', NULL FROM tarefas WHERE NOT exemplo
    UNION ALL
    SELECT (concluida_em AT TIME ZONE %(fuso)s)::date, 'concluida', NULL
    FROM tarefas WHERE NOT exemplo AND concluida_em IS NOT NULL
)
SELECT dia,
       count(*) FILTER (WHERE tipo = 'texto') AS textos,
       count(DISTINCT lote) FILTER (WHERE tipo = 'rodada') AS rodadas_organizar,
       count(*) FILTER (WHERE tipo = 'criada') AS tarefas_criadas,
       count(*) FILTER (WHERE tipo = 'concluida') AS tarefas_concluidas
FROM eventos
WHERE dia >= %(desde)s
GROUP BY dia
ORDER BY dia;

--QUERY: ultimo_dia_de_uso
-- Qualquer sinal de que a pessoa mexeu: texto, tarefa mexida (item marcado, prazo, status) ou feedback. Sem exemplo.
SELECT (max(momento) AT TIME ZONE %(fuso)s)::date AS dia
FROM (
    SELECT max(recebida_em) AS momento FROM anotacoes WHERE NOT exemplo
    UNION ALL SELECT max(ultimo_movimento_em) FROM tarefas WHERE NOT exemplo
    UNION ALL SELECT max(c.feito_em) FROM checklist_itens c JOIN tarefas t ON t.id = c.tarefa_id WHERE NOT t.exemplo
    UNION ALL SELECT max(criado_em) FROM feedbacks
) m;
