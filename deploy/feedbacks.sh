#!/usr/bin/env bash
# Feedbacks NOVOS (não lidos) de todos os testadores, num CSV só. Com --marcar, marca como lidos os que imprimiu.
#
# Uso:  deploy/feedbacks.sh            # só lista
#       deploy/feedbacks.sh --marcar   # lista e marca como lidos
# Testado com docker falso (backend/tests/test_deploy.py).
set -euo pipefail
RAIZ="$(cd "$(dirname "$0")/.." && pwd)"
# Backup que falhou não pode passar despercebido (issue #26): o backup.sh deixa este arquivo e só o apaga quando dá certo.
if [ -f "${DESTINO:-/var/backups/hubbia}/FALHOU" ]; then
  echo "!!! BACKUP FALHOU: $(cat "${DESTINO:-/var/backups/hubbia}/FALHOU") — rode deploy/backup.sh e veja o log." >&2
fi
DADOS="${HUBBIA_DADOS:-$RAIZ/deploy/testadores}"
MARCAR=()
[ "${1:-}" = "--marcar" ] && MARCAR=(--marcar)

primeiro=1
for pasta in "$DADOS"/*/; do
  [ -f "$pasta/docker-compose.yml" ] || continue
  nome="$(basename "$pasta")"
  args=(python -m scripts.feedbacks --rotulo "$nome" "${MARCAR[@]}")
  [ "$primeiro" = 1 ] && args+=(--cabecalho) && primeiro=0
  docker exec "hubbia-$nome-api" "${args[@]}" || echo "AVISO: não consegui ler os feedbacks de $nome" >&2
done
[ "$primeiro" = 0 ] || echo "Nenhum testador em $DADOS." >&2
