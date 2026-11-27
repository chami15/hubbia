-- Safra (gerente do dinheiro), S1: cadastro. Desenho: docs/safra-desenho.md.
-- Nenhuma query daqui escreve em tabela da Cifra.

--QUERY: listar_caixinhas
SELECT id, nome, percentual_cdi, saldo, papel, liquidez, vencimento, ativa, criada_em, atualizada_em
FROM safra_caixinhas
WHERE ativa OR %s
ORDER BY ativa DESC, papel = 'investimento', id;

--QUERY: buscar_caixinha
SELECT id, nome, percentual_cdi, saldo, papel, liquidez, vencimento, ativa, criada_em, atualizada_em
FROM safra_caixinhas WHERE id = %s;

--QUERY: inserir_caixinha
INSERT INTO safra_caixinhas (nome, percentual_cdi, saldo, papel, liquidez, vencimento)
VALUES (%s, %s, %s, %s, %s, %s)
RETURNING id;

--QUERY: salvar_caixinha
-- O resolver junta o que mudou com o que já existe e manda a linha inteira: uma query só, sem COALESCE campo a
-- campo (o vencimento pode voltar a ser nulo, e COALESCE não distingue "não mexe" de "tira").
UPDATE safra_caixinhas
SET nome = %s, percentual_cdi = %s, saldo = %s, papel = %s, liquidez = %s, vencimento = %s, ativa = %s,
    atualizada_em = now()
WHERE id = %s
RETURNING id;

--QUERY: listar_cartoes
SELECT id, nome, limite, dia_fechamento, dia_vencimento, teto_fatura, ativo, criado_em
FROM safra_cartoes
WHERE ativo OR %s
ORDER BY ativo DESC, id;

--QUERY: buscar_cartao
SELECT id, nome, limite, dia_fechamento, dia_vencimento, teto_fatura, ativo, criado_em
FROM safra_cartoes WHERE id = %s;

--QUERY: inserir_cartao
INSERT INTO safra_cartoes (nome, limite, dia_fechamento, dia_vencimento, teto_fatura)
VALUES (%s, %s, %s, %s, %s)
RETURNING id;

--QUERY: salvar_cartao
UPDATE safra_cartoes
SET nome = %s, limite = %s, dia_fechamento = %s, dia_vencimento = %s, teto_fatura = %s, ativo = %s
WHERE id = %s
RETURNING id;

--QUERY: listar_compromissos
-- `ultimo_mes` e `parcela_do_mes` são conta sobre o mês de referência (parâmetro), nunca coluna: não envelhecem.
-- Encerrado = desligado à mão OU parcelado cujo último mês já passou. Só aparece quando pedido.
SELECT c.id, c.cartao_id, c.descricao, c.tipo, c.valor_parcela, c.primeiro_mes, c.parcelas_total, c.origem, c.ativo,
       c.criado_em,
       CASE WHEN c.tipo = 'parcelada'
            THEN (c.primeiro_mes + make_interval(months => c.parcelas_total - 1))::date END AS ultimo_mes,
       CASE WHEN c.tipo = 'parcelada' AND %(mes)s >= c.primeiro_mes
            THEN (extract(year FROM age(%(mes)s, c.primeiro_mes)) * 12
                  + extract(month FROM age(%(mes)s, c.primeiro_mes)))::int + 1 END AS parcela_do_mes,
       (c.ativo AND (c.tipo = 'fixo'
                     OR (c.primeiro_mes + make_interval(months => c.parcelas_total - 1))::date >= %(mes)s)) AS em_andamento
FROM safra_compromissos c
WHERE (%(cartao)s::int IS NULL OR c.cartao_id = %(cartao)s)
  AND (%(todos)s OR (c.ativo AND (c.tipo = 'fixo'
       OR (c.primeiro_mes + make_interval(months => c.parcelas_total - 1))::date >= %(mes)s)))
ORDER BY c.tipo, c.primeiro_mes, c.id;

--QUERY: buscar_compromisso
SELECT id, cartao_id, descricao, tipo, valor_parcela, primeiro_mes, parcelas_total, origem, ativo, criado_em
FROM safra_compromissos WHERE id = %s;

--QUERY: inserir_compromisso
INSERT INTO safra_compromissos (cartao_id, descricao, tipo, valor_parcela, primeiro_mes, parcelas_total, origem)
VALUES (%s, %s, %s, %s, %s, %s, %s)
RETURNING id;

--QUERY: salvar_compromisso
UPDATE safra_compromissos
SET descricao = %s, valor_parcela = %s, primeiro_mes = %s, parcelas_total = %s, ativo = %s
WHERE id = %s
RETURNING id;

--QUERY: listar_objetivos
SELECT id, nome, valor_alvo, prazo, ordem, concluido, criado_em
FROM safra_objetivos
WHERE NOT concluido OR %s
ORDER BY concluido, ordem, id;

--QUERY: buscar_objetivo
SELECT id, nome, valor_alvo, prazo, ordem, concluido, criado_em FROM safra_objetivos WHERE id = %s;

--QUERY: inserir_objetivo
-- entra no fim da fila de prioridades
INSERT INTO safra_objetivos (nome, valor_alvo, prazo, ordem)
VALUES (%s, %s, %s, (SELECT COALESCE(max(ordem), 0) + 1 FROM safra_objetivos))
RETURNING id;

--QUERY: salvar_objetivo
UPDATE safra_objetivos
SET nome = %s, valor_alvo = %s, prazo = %s, ordem = %s, concluido = %s
WHERE id = %s
RETURNING id;

--QUERY: garantir_config
INSERT INTO safra_config (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

--QUERY: obter_config
SELECT investimento_min_pct, reserva_meses, peso_max_parcela_pct, renda_manual, cdi_manual_aa, cdi_bc_aa, cdi_bc_em,
       cdi_bc_tentativa_em,
       atualizada_em
FROM safra_config WHERE id = 1;

--QUERY: salvar_config
UPDATE safra_config
SET investimento_min_pct = %s, reserva_meses = %s, peso_max_parcela_pct = %s, renda_manual = %s, cdi_manual_aa = %s,
    atualizada_em = now()
WHERE id = 1
RETURNING id;

--QUERY: marcar_tentativa_cdi
UPDATE safra_config SET cdi_bc_tentativa_em = %s WHERE id = 1 RETURNING id;

--QUERY: salvar_cdi_bc
UPDATE safra_config SET cdi_bc_aa = %s, cdi_bc_em = %s WHERE id = 1 RETURNING id;

-- ---------------------------------------------------------------------------- S4: simulações e retiradas

--QUERY: inserir_simulacao
INSERT INTO safra_simulacoes (descricao, natureza, valor_total, valor_avista, parcelas_sem_juros, meses_proveito,
                              data_evento, cartao_id, caixinha_id, resultado)
VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s::jsonb)
RETURNING id;

--QUERY: buscar_simulacao
SELECT id, descricao, natureza, valor_total, valor_avista, parcelas_sem_juros, meses_proveito, data_evento, cartao_id,
       caixinha_id, resultado, decisao, parcelas_escolhidas, decidida_em, criada_em
FROM safra_simulacoes WHERE id = %s;

--QUERY: listar_simulacoes
-- histórico do painel, a mais recente primeiro, com teto (contexto limitado)
SELECT id, descricao, natureza, valor_total, valor_avista, parcelas_sem_juros, resultado, decisao, parcelas_escolhidas,
       decidida_em, criada_em
FROM safra_simulacoes
ORDER BY criada_em DESC, id DESC
LIMIT %s;

--QUERY: decidir_simulacao
-- só decide uma vez: a condição no WHERE impede duas decisões (e dois compromissos) para a mesma compra
UPDATE safra_simulacoes SET decisao = %s, parcelas_escolhidas = %s, decidida_em = now()
WHERE id = %s AND decisao IS NULL
RETURNING id;

--QUERY: inserir_compromisso_da_simulacao
INSERT INTO safra_compromissos (cartao_id, descricao, tipo, valor_parcela, primeiro_mes, parcelas_total, origem, simulacao_id)
VALUES (%s, %s, 'parcelada', %s, %s, %s, 'simulacao', %s)
RETURNING id;

--QUERY: inserir_retirada
INSERT INTO safra_retiradas (valor, para_que, motivo, aporte_recente, resultado)
VALUES (%s, %s, %s, %s, %s::jsonb)
RETURNING id;

--QUERY: buscar_retirada
SELECT id, valor, para_que, motivo, aporte_recente, resultado, decisao, decidida_em, criada_em
FROM safra_retiradas WHERE id = %s;

--QUERY: listar_retiradas
SELECT id, valor, para_que, motivo, aporte_recente, resultado, decisao, decidida_em, criada_em
FROM safra_retiradas
ORDER BY criada_em DESC, id DESC
LIMIT %s;

--QUERY: decidir_retirada
UPDATE safra_retiradas SET decisao = %s, decidida_em = now()
WHERE id = %s AND decisao IS NULL
RETURNING id;

-- ---------------------------------------------------------------------------- S6: relatório do mês

--QUERY: buscar_relatorio
-- sem modelo, tokens nem custo: o que sai daqui vai para a tela (princípio 4)
SELECT mes_referencia, relatorio, gerado_em FROM safra_relatorios WHERE mes_referencia = %s;

--QUERY: inserir_relatorio
INSERT INTO safra_relatorios (mes_referencia, relatorio, modelo, tokens_in, tokens_out, custo_usd)
VALUES (%s, %s::jsonb, %s, %s, %s, %s)
RETURNING id;

--QUERY: simulacoes_do_mes
SELECT descricao, valor_total, resultado->'veredito' AS veredito, decisao, parcelas_escolhidas
FROM safra_simulacoes WHERE criada_em >= %s ORDER BY criada_em LIMIT 20;

--QUERY: retiradas_do_mes
SELECT valor, para_que, motivo, resultado->>'veredito' AS veredito, decisao
FROM safra_retiradas WHERE criada_em >= %s ORDER BY criada_em LIMIT 10;
