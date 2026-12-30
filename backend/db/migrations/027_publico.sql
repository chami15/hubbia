-- Site público (hubbia.ia.br): lista de espera e o controle de uso da demo da Pauta e do formulário.
-- Só ganham dado de verdade no banco hubbia_publico, o do backend em MODO_PUBLICO (deploy/publico/). Nos bancos dos
-- testadores as tabelas existem (a cadeia de migrations é uma só) e ficam vazias: lá a rota /publico nem é montada.

-- LGPD: só o necessário para avisar quando a vaga abrir. E-mail, idioma da página (para escrever na língua certa) e a
-- prova do consentimento (quando e qual versão da política). Nenhum IP fica ligado ao e-mail.
CREATE TABLE lista_espera (
    id              BIGSERIAL PRIMARY KEY,
    email           TEXT NOT NULL,
    idioma          TEXT NOT NULL CHECK (idioma IN ('pt', 'en')),
    versao_politica TEXT NOT NULL,
    consentiu_em    TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- Único sem diferenciar maiúscula: "Ana@x.com" e "ana@x.com" são a mesma pessoa.
CREATE UNIQUE INDEX lista_espera_email_unico ON lista_espera (lower(email));

-- Limite de uso por visitante (demo: 3 por dia e 1 a cada 30 s; formulário: 5 por hora). O IP nunca é guardado:
-- só um HMAC dele com um segredo e a data do dia, que não volta ao IP e muda todo dia. Linhas com mais de 24 horas
-- são apagadas a cada uso (resolvers/publico.py).
CREATE TABLE publico_usos (
    id        BIGSERIAL PRIMARY KEY,
    tipo      TEXT NOT NULL CHECK (tipo IN ('demo', 'lista')),
    ip_hash   TEXT NOT NULL,
    criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX publico_usos_busca ON publico_usos (tipo, ip_hash, criado_em);
