-- Migration 025 — feedback do testador (e do chefe): botão no app, sem LLM. Produto de teste: docs/produto-comercial.md.
-- Decisões:
--   * só o que a pessoa escreveu (tipo, título, descrição) e contexto TÉCNICO (qual painel estava aberto, versão do app).
--     Nunca conteúdo da Pauta: a política de privacidade promete isso (docs/politica-de-privacidade.md, seção 1);
--   * `painel` é texto curto validado no resolver contra uma lista conhecida, não texto livre do navegador;
--   * `lido_em`: o deploy/feedbacks.sh lista só os novos e pode marcá-los como lidos.

CREATE TABLE feedbacks (
    id          SERIAL PRIMARY KEY,
    tipo        TEXT NOT NULL CHECK (tipo IN ('bug', 'sugestao', 'aviso', 'outro')),
    titulo      TEXT NOT NULL CHECK (length(btrim(titulo)) BETWEEN 1 AND 120),
    descricao   TEXT NOT NULL DEFAULT '' CHECK (length(descricao) <= 5000),
    painel      TEXT,
    versao_app  TEXT,
    criado_em   TIMESTAMPTZ NOT NULL DEFAULT now(),
    lido_em     TIMESTAMPTZ
);

CREATE INDEX feedbacks_novos ON feedbacks (criado_em) WHERE lido_em IS NULL;
