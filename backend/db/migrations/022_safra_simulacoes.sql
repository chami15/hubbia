-- Migration 022 — Safra, S4: "posso comprar?" (simulações) e "posso tirar?" (pedidos de retirada).
-- Desenho: docs/safra-desenho.md (R1, R4, R7). Decisões desta migration:
--   * o resultado inteiro (veredito, contas, alternativas descartadas) fica em JSONB: é o retrato do que o Safra
--     respondeu naquele dia, com o CDI e o teto daquele dia. Recalcular depois daria outra resposta, e o histórico
--     tem de mostrar o que ele disse, não o que diria hoje;
--   * a decisão do chefe é registro. "Comprei no crédito" vira compromisso no cartão (banco próprio, sem confirmação);
--     "retirei" NÃO mexe no saldo da caixinha: ele atualiza à mão (o Safra não sabe quanto caiu de verdade);
--   * o compromisso guarda de qual simulação veio (para não lançar duas vezes a mesma compra).

CREATE TABLE safra_simulacoes (
    id                   SERIAL PRIMARY KEY,
    descricao            TEXT NOT NULL CHECK (length(btrim(descricao)) > 0),
    natureza             TEXT NOT NULL CHECK (natureza IN ('consumo', 'lazer', 'dura_pouco', 'duravel', 'evento')),
    valor_total          NUMERIC(12, 2) NOT NULL CHECK (valor_total > 0),
    valor_avista         NUMERIC(12, 2) NOT NULL CHECK (valor_avista > 0),
    parcelas_sem_juros   SMALLINT NOT NULL CHECK (parcelas_sem_juros BETWEEN 1 AND 24),
    meses_proveito       SMALLINT CHECK (meses_proveito BETWEEN 0 AND 120),
    data_evento          DATE,
    cartao_id            INT REFERENCES safra_cartoes(id),
    caixinha_id          INT REFERENCES safra_caixinhas(id),
    resultado            JSONB NOT NULL,
    decisao              TEXT CHECK (decisao IN ('credito', 'pix', 'desisti')),
    parcelas_escolhidas  SMALLINT CHECK (parcelas_escolhidas BETWEEN 1 AND 24),
    decidida_em          TIMESTAMPTZ,
    criada_em            TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT safra_simulacoes_evento CHECK ((natureza = 'evento') = (data_evento IS NOT NULL))
);

ALTER TABLE safra_compromissos ADD COLUMN simulacao_id INT UNIQUE REFERENCES safra_simulacoes(id);

CREATE TABLE safra_retiradas (
    id               SERIAL PRIMARY KEY,
    valor            NUMERIC(12, 2) NOT NULL CHECK (valor > 0),
    para_que         TEXT NOT NULL CHECK (length(btrim(para_que)) > 0),
    motivo           TEXT NOT NULL CHECK (motivo IN ('saude', 'conserto', 'perda_renda', 'compra', 'oportunidade', 'outro')),
    -- houve aporte na reserva nos últimos 30 dias? (IOF: cada aporte conta os seus 30 dias; o Safra não sabe as datas)
    aporte_recente   BOOLEAN NOT NULL DEFAULT false,
    resultado        JSONB NOT NULL,
    decisao          TEXT CHECK (decisao IN ('retirei', 'parcelei', 'esperei', 'desisti')),
    decidida_em      TIMESTAMPTZ,
    criada_em        TIMESTAMPTZ NOT NULL DEFAULT now()
);
