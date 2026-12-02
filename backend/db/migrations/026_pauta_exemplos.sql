-- Migration 026 — tarefas e textos de EXEMPLO da Pauta (seed --vazio do testador). Produto de teste.
-- O testador abre a Pauta e já vê como fica um texto organizado, antes de escrever o dele. Decisões:
--   * marcados com `exemplo = true` (tarefa e texto): um clique apaga todos, e as métricas de uso os ignoram;
--   * criados direto no banco, sem LLM (nada é gasto para mostrar um exemplo).

ALTER TABLE tarefas ADD COLUMN exemplo BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE anotacoes ADD COLUMN exemplo BOOLEAN NOT NULL DEFAULT false;
