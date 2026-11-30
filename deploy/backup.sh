#!/usr/bin/env bash
# pg_dump diário de cada banco de testador (hubbia_*), um arquivo por banco por dia, guardando os últimos N dias.
# Cron (docs/deploy-vps.md):  17 4 * * * /opt/hubbia/deploy/backup.sh >> /var/log/hubbia-backup.log 2>&1
# Não foi rodado numa VPS de verdade (checado com bash -n e shellcheck).
set -euo pipefail

DESTINO="${DESTINO:-/var/backups/hubbia}"
DIAS="${DIAS:-14}"
HOJE="$(date +%F)"
mkdir -p "$DESTINO"

bancos="$(docker exec hubbia-db psql -U hub -d postgres -Atc "SELECT datname FROM pg_database WHERE datname LIKE 'hubbia\_%'")"
[ -n "$bancos" ] || { echo "$(date -Is) nenhum banco hubbia_* para copiar"; exit 0; }

for banco in $bancos; do
  arquivo="$DESTINO/$banco-$HOJE.dump"
  # -Fc: formato do pg_restore, já comprimido. Escreve num temporário e só renomeia no fim: dump pela metade não
  # passa por backup bom.
  docker exec hubbia-db pg_dump -U hub -Fc "$banco" > "$arquivo.parcial"
  mv "$arquivo.parcial" "$arquivo"
  echo "$(date -Is) ok $arquivo ($(du -h "$arquivo" | cut -f1))"
done

find "$DESTINO" -name 'hubbia_*.dump' -mtime +"$DIAS" -delete
