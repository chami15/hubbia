#!/usr/bin/env bash
# Métricas de uso de TODOS os testadores, num CSV só (só números, nunca texto): por dia, textos despejados, rodadas de
# organizar, tarefas criadas e concluídas, e o último dia de uso. Roda o scripts/metricas.py dentro do backend de cada
# um (que já tem o banco e o código certos).
#
# Uso:  deploy/metricas.sh [--desde 2026-12-01] > metricas.csv
# Testado com docker falso (backend/tests/test_deploy.py).
set -euo pipefail
RAIZ="$(cd "$(dirname "$0")/.." && pwd)"
# Backup que falhou não pode passar despercebido (issue #26): o backup.sh deixa este arquivo e só o apaga quando dá certo.
if [ -f "${DESTINO:-/var/backups/hubbia}/FALHOU" ]; then
  echo "!!! BACKUP FALHOU: $(cat "${DESTINO:-/var/backups/hubbia}/FALHOU") — rode deploy/backup.sh e veja o log." >&2
fi
DADOS="${HUBBIA_DADOS:-$RAIZ/deploy/testadores}"
EXTRA=("$@")

primeiro=1
for pasta in "$DADOS"/*/; do
  [ -f "$pasta/docker-compose.yml" ] || continue
  nome="$(basename "$pasta")"
  args=(python -m scripts.metricas --csv --rotulo "$nome" "${EXTRA[@]}")
  [ "$primeiro" = 1 ] && args+=(--cabecalho) && primeiro=0
  docker exec "hubbia-$nome-api" "${args[@]}" || echo "AVISO: não consegui ler as métricas de $nome (o backend está de pé?)" >&2
done
[ "$primeiro" = 0 ] || echo "Nenhum testador em $DADOS." >&2
