#!/usr/bin/env bash
# pg_dump diário de cada banco de testador (hubbia_*), um arquivo por banco por dia, guardando os últimos 7 dias.
# Cron (docs/deploy-vps.md):  17 4 * * * /opt/hubbia/deploy/backup.sh >> /var/log/hubbia-backup.log 2>&1
# Testado com docker falso (backend/tests/test_deploy.py).
set -euo pipefail

DESTINO="${DESTINO:-/var/backups/hubbia}"
DIAS="${DIAS:-7}"  # a política de privacidade promete no máximo 7 dias (seção 5)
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

# -mtime +N apaga o que tem MAIS de N dias inteiros: +6 apaga a partir de 7 dias, para nenhum passar de 7
find "$DESTINO" -name 'hubbia_*.dump' -mtime +"$((DIAS - 1))" -delete
