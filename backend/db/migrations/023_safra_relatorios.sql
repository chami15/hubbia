-- Migration 023 — Safra, S6: o relatório do mês (a única parte do Safra com LLM). Desenho: docs/safra-desenho.md.
--   * um por mês: UNIQUE em `mes_referencia` é a trava de banco; o resolver confere ANTES de chamar o modelo (o
--     UNIQUE é a rede, não o guardrail: sem a checagem antes, a segunda chamada gastaria e só depois falharia);
--   * modelo, tokens e custo gravados sempre e nunca devolvidos à tela (princípio 4).
CREATE TABLE safra_relatorios (
    id              SERIAL PRIMARY KEY,
    mes_referencia  DATE NOT NULL UNIQUE CHECK (extract(day FROM mes_referencia) = 1),
    relatorio       JSONB NOT NULL,
    modelo          TEXT,
    tokens_in       INT DEFAULT 0,
    tokens_out      INT DEFAULT 0,
    custo_usd       NUMERIC(10, 6) DEFAULT 0,
    gerado_em       TIMESTAMPTZ NOT NULL DEFAULT now()
);
