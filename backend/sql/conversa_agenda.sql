--QUERY: inserir
INSERT INTO conversa_agenda (de, texto, acao_pendente_id)
VALUES (%s, %s, %s)
RETURNING id, de, texto, acao_pendente_id, criado_em;

--QUERY: ultimas
-- Com o tipo e o payload da ação de cada proposta: o cartão de confirmação é montado deles, não da frase.
SELECT r.id, r.de, r.texto, r.acao_pendente_id, r.criado_em, a.tipo AS acao_tipo, a.payload AS acao_payload
FROM (
    SELECT id, de, texto, acao_pendente_id, criado_em
    FROM conversa_agenda
    ORDER BY criado_em DESC, id DESC
    LIMIT %s
) r
LEFT JOIN acoes_pendentes a ON a.id = r.acao_pendente_id
ORDER BY r.criado_em ASC, r.id ASC;
