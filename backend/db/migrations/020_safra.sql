-- Migration 020 — agente Safra (gerente do dinheiro), fase S1: o cadastro.
-- Desenho completo: docs/safra-desenho.md. Decisões desta migration:
--   * como na Pauta, cada fase traz a própria migration: simulações e pedidos de retirada nascem na S4 e o relatório
--     na S6. Criar tudo agora travaria o desenho antes do uso real (migration aplicada nunca se edita);
--   * dinheiro em NUMERIC(12, 2): conta de centavos exata. O motor de cálculo (S2) usa Decimal, nunca float;
--   * o Safra só LÊ a Cifra (transacoes). Nada aqui referencia as tabelas dela: os compromissos do cartão entram à
--     mão (decisão do chefe), porque a Cifra lê o extrato da conta, não a fatura;
--   * nada é apagado: caixinha, cartão e compromisso saem de uso por `ativa`/`ativo` = false (o histórico fica);
--   * compromisso guarda o PRIMEIRO mês e o total de parcelas, não "parcela atual": a parcela do mês é conta
--     (mês de referência − primeiro mês + 1), então não envelhece nem precisa de atualização mensal;
--   * `safra_config` tem uma linha só (id = 1). O resolver a cria com os padrões na primeira leitura, para os
--     testes (que truncam as tabelas) e um banco novo funcionarem do mesmo jeito.

CREATE TABLE safra_caixinhas (
    id               SERIAL PRIMARY KEY,
    nome             TEXT NOT NULL CHECK (length(btrim(nome)) > 0),
    percentual_cdi   NUMERIC(6, 2) NOT NULL CHECK (percentual_cdi > 0 AND percentual_cdi <= 300),
    saldo            NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (saldo >= 0),
    -- reserva de emergência ou investimento (R6: a reserva vem primeiro)
    papel            TEXT NOT NULL DEFAULT 'investimento' CHECK (papel IN ('reserva', 'investimento')),
    liquidez         TEXT NOT NULL DEFAULT 'diaria' CHECK (liquidez IN ('diaria', 'vencimento')),
    vencimento       DATE,
    ativa            BOOLEAN NOT NULL DEFAULT true,
    criada_em        TIMESTAMPTZ NOT NULL DEFAULT now(),
    atualizada_em    TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT safra_caixinhas_vencimento CHECK (liquidez = 'diaria' OR vencimento IS NOT NULL)
);

CREATE TABLE safra_cartoes (
    id               SERIAL PRIMARY KEY,
    nome             TEXT NOT NULL CHECK (length(btrim(nome)) > 0),
    limite           NUMERIC(12, 2) NOT NULL CHECK (limite > 0),
    dia_fechamento   SMALLINT NOT NULL CHECK (dia_fechamento BETWEEN 1 AND 31),
    dia_vencimento   SMALLINT NOT NULL CHECK (dia_vencimento BETWEEN 1 AND 31),
    -- o teto que o chefe definiu (R3); nulo = ainda não definiu (o Safra sugere o ideal na S3)
    teto_fatura      NUMERIC(12, 2) CHECK (teto_fatura IS NULL OR teto_fatura > 0),
    ativo            BOOLEAN NOT NULL DEFAULT true,
    criado_em        TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT safra_cartoes_teto_no_limite CHECK (teto_fatura IS NULL OR teto_fatura <= limite)
);

CREATE TABLE safra_compromissos (
    id               SERIAL PRIMARY KEY,
    cartao_id        INT NOT NULL REFERENCES safra_cartoes(id),
    descricao        TEXT NOT NULL CHECK (length(btrim(descricao)) > 0),
    tipo             TEXT NOT NULL CHECK (tipo IN ('fixo', 'parcelada')),
    valor_parcela    NUMERIC(12, 2) NOT NULL CHECK (valor_parcela > 0),
    -- sempre o dia 1 do mês da primeira fatura em que aparece
    primeiro_mes     DATE NOT NULL CHECK (extract(day FROM primeiro_mes) = 1),
    -- nulo no fixo (assinatura, sem fim); no parcelado, de 1 a 48
    parcelas_total   SMALLINT CHECK (parcelas_total BETWEEN 1 AND 48),
    -- 'simulacao' nasce na S4 ("comprei parcelado" vira compromisso); o valor já vale no CHECK para não mudar depois
    origem           TEXT NOT NULL DEFAULT 'manual' CHECK (origem IN ('manual', 'simulacao')),
    ativo            BOOLEAN NOT NULL DEFAULT true,
    criado_em        TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT safra_compromissos_parcelas CHECK ((tipo = 'fixo') = (parcelas_total IS NULL))
);

CREATE INDEX safra_compromissos_ativos ON safra_compromissos (cartao_id) WHERE ativo;

CREATE TABLE safra_objetivos (
    id               SERIAL PRIMARY KEY,
    nome             TEXT NOT NULL CHECK (length(btrim(nome)) > 0),
    valor_alvo       NUMERIC(12, 2) NOT NULL CHECK (valor_alvo > 0),
    prazo            DATE,
    -- a ordem de prioridade depois da reserva (a reserva é sempre a primeira e não é linha daqui: é calculada)
    ordem            INT NOT NULL DEFAULT 0,
    concluido        BOOLEAN NOT NULL DEFAULT false,
    criado_em        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE safra_config (
    id                    INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    -- piso de investimento (regra 50/30/20): o teto ideal da fatura respeita
    investimento_min_pct  NUMERIC(5, 2) NOT NULL DEFAULT 20 CHECK (investimento_min_pct BETWEEN 0 AND 100),
    -- reserva de emergência = N x renda mensal (regra do chefe)
    reserva_meses         SMALLINT NOT NULL DEFAULT 6 CHECK (reserva_meses BETWEEN 1 AND 24),
    -- quanto uma parcela nova pode pesar no teto da fatura (R4)
    peso_max_parcela_pct  NUMERIC(5, 2) NOT NULL DEFAULT 15 CHECK (peso_max_parcela_pct > 0 AND peso_max_parcela_pct <= 100),
    -- renda digitada: vale quando a Cifra não tem extrato bastante
    renda_manual          NUMERIC(12, 2) CHECK (renda_manual IS NULL OR renda_manual > 0),
    -- CDI ao ano, em %: o digitado é o plano B; o do Banco Central é cache (no máximo uma busca por dia, S2)
    cdi_manual_aa         NUMERIC(6, 3) CHECK (cdi_manual_aa IS NULL OR (cdi_manual_aa > 0 AND cdi_manual_aa < 100)),
    cdi_bc_aa             NUMERIC(6, 3),
    cdi_bc_em             DATE,
    atualizada_em         TIMESTAMPTZ NOT NULL DEFAULT now()
);
