--QUERY: inserir
INSERT INTO feedbacks (tipo, titulo, descricao, painel, versao_app)
VALUES (%s, %s, %s, %s, %s)
RETURNING id, tipo, titulo, criado_em;

--QUERY: listar_novos
-- Para o deploy/feedbacks.sh (um banco por testador). Só o que ainda não foi lido.
SELECT id, tipo, titulo, descricao, painel, versao_app, criado_em
FROM feedbacks
WHERE lido_em IS NULL
ORDER BY criado_em, id;

--QUERY: marcar_lidos
UPDATE feedbacks SET lido_em = now() WHERE lido_em IS NULL AND id = ANY(%s);
