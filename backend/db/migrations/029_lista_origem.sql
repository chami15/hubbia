-- De onde veio cada inscrito da lista de espera ("google", "x", "linkedin"), para saber se um anúncio trouxe gente.
-- Vem do utm_source do link, sem cookie e sem ferramenta de terceiros (a política promete isso). NULL: sem marca no
-- link, e todos os inscritos de antes desta migration. É só o nome da origem: o identificador do clique (gclid) não
-- é guardado, porque ligaria o e-mail à pessoa no Google.
ALTER TABLE lista_espera ADD COLUMN origem TEXT;
