--QUERY: contar
SELECT count(*) AS total FROM tarefas WHERE exemplo;

--QUERY: ha_conteudo_do_usuario
-- O seed só põe exemplo num banco sem nada da pessoa: nunca mistura exemplo com o que ela escreveu.
SELECT EXISTS (SELECT 1 FROM tarefas WHERE NOT exemplo) OR EXISTS (SELECT 1 FROM anotacoes WHERE NOT exemplo) AS ha;

--QUERY: inserir_tarefa
INSERT INTO tarefas (frente_id, titulo, prazo, termos, contexto, origem, exemplo)
VALUES (%s, %s, %s, %s, NULL, 'agente', true)
RETURNING id;

--QUERY: inserir_texto
-- O texto "despejado" que formou a tarefa, já organizado (como se a Pauta tivesse lido).
INSERT INTO anotacoes (texto, texto_normalizado, tarefa_id, status, lida_em, organizada_em, exemplo)
VALUES (%s, %s, %s, 'organizada', now(), now(), true)
RETURNING id;

--QUERY: inserir_item
INSERT INTO checklist_itens (tarefa_id, texto, ordem, feito, feito_em, origem)
VALUES (%s, %s, %s, %s, CASE WHEN %s THEN now() END, 'agente');

--QUERY: inserir_topico
INSERT INTO contexto_topicos (tarefa_id, texto, fontes, ordem) VALUES (%s, %s, %s, %s);

--QUERY: adotar_os_mexidos
-- Exemplo em que a pessoa escreveu (texto dentro dele ou item no checklist) deixa de ser exemplo: é trabalho dela.
UPDATE tarefas t SET exemplo = false
WHERE t.exemplo AND (EXISTS (SELECT 1 FROM anotacoes a WHERE a.tarefa_id = t.id AND NOT a.exemplo)
                     OR EXISTS (SELECT 1 FROM checklist_itens c WHERE c.tarefa_id = t.id AND c.origem = 'manual'));

--QUERY: apagar_textos
DELETE FROM anotacoes WHERE exemplo;

--QUERY: apagar_tarefas
-- checklist, contexto, sugestões e itens de revisão caem junto (ON DELETE CASCADE das migrations 015 a 019)
DELETE FROM tarefas WHERE exemplo;
