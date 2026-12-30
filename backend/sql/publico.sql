-- Site público: lista de espera e limite de uso (resolvers/publico.py). Migrations 027 e 029.

--QUERY: inscrever
-- Já inscrito não é erro nem é revelado: a resposta é a mesma (não dá para descobrir quem está na lista).
INSERT INTO lista_espera (email, idioma, versao_politica, origem)
VALUES (%s, %s, %s, %s)
ON CONFLICT ((lower(email))) DO NOTHING

--QUERY: expurgar_usos
DELETE FROM publico_usos WHERE criado_em < now() - interval '24 hours'

--QUERY: registrar_uso
INSERT INTO publico_usos (tipo, ip_hash) VALUES (%s, %s) RETURNING id

--QUERY: contar_usos
-- Usos deste visitante na janela (segundos), contando o que acabou de ser reservado.
SELECT count(*) AS n FROM publico_usos
WHERE tipo = %s AND ip_hash = %s AND criado_em > now() - make_interval(secs => %s)

--QUERY: usos_recentes_fora
-- Outro uso deste visitante nos últimos N segundos, sem contar o que acabou de ser reservado.
SELECT count(*) AS n FROM publico_usos
WHERE tipo = %s AND ip_hash = %s AND id <> %s AND criado_em > now() - make_interval(secs => %s)

--QUERY: devolver_uso
DELETE FROM publico_usos WHERE id = %s

--QUERY: contar_lista_geral
-- Tentativas na lista na janela (segundos), somando todos os visitantes (o uso de quem está tentando já entrou).
SELECT count(*) AS n FROM publico_usos WHERE tipo = 'lista' AND criado_em > now() - make_interval(secs => %s)
