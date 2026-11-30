-- Migration 024 — frentes da Pauta editáveis pelo chefe (produto de teste: docs/produto-comercial.md).
-- Decisões:
--   * apagar frente é `ativa = false` (soft delete): tarefas fechadas continuam apontando para ela e o histórico
--     não quebra. Por isso o UNIQUE(nome) da 015 sai: ele impediria recriar "faculdade" depois de apagar a antiga.
--     No lugar, nome único só entre as ATIVAS e sem diferenciar maiúsculas (índice parcial abaixo). O resolver
--     ainda compara sem acento e pontuação (é assim que o nome vindo do LLM é casado), o índice é só a rede;
--   * recriar uma frente apagada cria uma linha nova em vez de reativar a velha: as tarefas antigas ficam com a
--     frente antiga (fechadas, fora da vista) e a nova começa limpa;
--   * nome vazio barrado também no banco, igual ao título da tarefa.

ALTER TABLE frentes DROP CONSTRAINT frentes_nome_key;
ALTER TABLE frentes ADD CONSTRAINT frentes_nome_nao_vazio CHECK (length(btrim(nome)) > 0);
CREATE UNIQUE INDEX frentes_nome_unico_entre_ativas ON frentes (lower(btrim(nome))) WHERE ativa;
