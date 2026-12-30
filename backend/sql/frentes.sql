--QUERY: listar_com_contagem
-- As frentes com quantas tarefas abertas cada uma tem (oculta nunca é aberta, então não entra). Exemplo não conta.
SELECT f.id, f.nome, f.ordem,
       count(t.id) FILTER (WHERE t.status = 'aberta' AND NOT t.exemplo) AS abertas,
       min(t.prazo) FILTER (WHERE t.status = 'aberta' AND NOT t.exemplo) AS prazo_mais_proximo
FROM frentes f
LEFT JOIN tarefas t ON t.frente_id = f.id
WHERE f.ativa
GROUP BY f.id
ORDER BY f.ordem, f.id;

--QUERY: buscar_por_id
SELECT id, nome, ordem, ativa FROM frentes WHERE id = %s;

--QUERY: listar_ativas
SELECT id, nome FROM frentes WHERE ativa ORDER BY ordem, id;

--QUERY: listar_ativas_para_editar
-- Trava as ativas (FOR UPDATE) para as regras "nome único" e "pelo menos uma" valerem dentro da transação.
SELECT id, nome, ordem FROM frentes WHERE ativa ORDER BY ordem, id FOR UPDATE;

--QUERY: inserir
INSERT INTO frentes (nome, ordem)
VALUES (%s, (SELECT coalesce(max(ordem), 0) + 1 FROM frentes WHERE ativa))
RETURNING id, nome, ordem, ativa;

--QUERY: renomear
UPDATE frentes SET nome = %s WHERE id = %s RETURNING id, nome, ordem, ativa;

--QUERY: definir_ordem
UPDATE frentes SET ordem = %s WHERE id = %s;

--QUERY: contar_tarefas_abertas
-- Exemplo não prende a área: ele sai com "apagar exemplos", a pessoa não tem que cuidar dele.
SELECT count(*) AS total FROM tarefas WHERE frente_id = %s AND status = 'aberta' AND NOT exemplo;

--QUERY: desativar
UPDATE frentes SET ativa = false WHERE id = %s;

--QUERY: contar_ativas
SELECT count(*) AS total FROM frentes WHERE ativa;

--QUERY: inserir_iniciais_se_vazio
-- Seed (inclusive o vazio, do testador): as três frentes iniciais, só se não houver nenhuma ativa. A migration
-- 015 já as cria; isto cobre um banco em que alguém apagou tudo pelo SQL.
INSERT INTO frentes (nome, ordem)
SELECT nome, ordem FROM (VALUES ('trabalho', 1), ('faculdade', 2), ('pessoal', 3)) AS v(nome, ordem)
WHERE NOT EXISTS (SELECT 1 FROM frentes WHERE ativa);
