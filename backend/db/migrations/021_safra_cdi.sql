-- Migration 021 — Safra, S2: guarda também a data da última TENTATIVA de buscar o CDI no Banco Central.
-- Por quê: "no máximo uma busca por dia" (guardrail 3 do docs/safra-desenho.md) tem de valer também quando a busca
-- falha; só com a data do último sucesso (`cdi_bc_em`), um Banco Central fora do ar seria chamado a cada abertura
-- do painel. Migration nova em vez de editar a 020 (migration aplicada nunca se edita).
ALTER TABLE safra_config ADD COLUMN cdi_bc_tentativa_em DATE;
