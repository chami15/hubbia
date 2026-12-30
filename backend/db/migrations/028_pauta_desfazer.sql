-- Desfazer o que a Pauta entendeu errado (teste de uso de 30/12: "levar a Bia no dentista" foi parar dentro de "Levar
-- maquininha" e não havia como tirar). Para separar um texto depois, é preciso saber o que ELE trouxe para a tarefa:
-- quais passos e se o prazo veio dele.
ALTER TABLE checklist_itens ADD COLUMN anotacao_id INT REFERENCES anotacoes(id) ON DELETE SET NULL;
ALTER TABLE anotacoes ADD COLUMN prazo DATE;
ALTER TABLE anotacoes ADD COLUMN deu_prazo BOOLEAN NOT NULL DEFAULT false;

-- `descartada`: a pessoa respondeu "não é tarefa" (um "aff" no meio do despejo). O texto fica no banco, só sai da vista.
ALTER TABLE anotacoes DROP CONSTRAINT anotacoes_status_check;
ALTER TABLE anotacoes ADD CONSTRAINT anotacoes_status_check
    CHECK (status IN ('nova', 'lendo', 'aguardando_voce', 'organizada', 'duplicada', 'falhou', 'descartada'));
