#!/usr/bin/env bash
# pg_dump diário de cada banco de testador (hubbia_*), um arquivo por banco por dia, guardando os últimos 7 dias.
# Depois de copiar: restaura cada dump do dia num banco descartável e confere que voltou com tabelas (issue #26);
# espelha a pasta para fora da VPS se BACKUP_REMOTO estiver configurado; e, se algo falhar, deixa o arquivo FALHOU,
# que o metricas.sh e o feedbacks.sh mostram em destaque (uma linha de log ninguém lê).
# Cron (docs/deploy-vps.md):  17 4 * * * /opt/hubbia/deploy/backup.sh >> /var/log/hubbia-backup.log 2>&1
# Testado com docker falso (backend/tests/test_deploy.py).
set -Eeuo pipefail  # -E: o trap de erro vale também dentro de restaurar_teste
RAIZ="$(cd "$(dirname "$0")/.." && pwd)"

DESTINO="${DESTINO:-/var/backups/hubbia}"
DIAS="${DIAS:-7}"  # a política de privacidade promete no máximo 7 dias (seção 5)
HOJE="$(date +%F)"
FALHOU="$DESTINO/FALHOU"
# Banco descartável da restauração de teste. NUNCA com o prefixo hubbia_: backup, métricas e atualizar passam por
# todo banco hubbia_*, e um banco de teste ali viraria "testador" fantasma.
TESTE="restauro_teste"
mkdir -p "$DESTINO"

# Destino externo (rclone, ex.: "meudrive:hubbia-backup"): do ambiente ou do deploy/.env. Lido com grep, sem
# carregar o .env inteiro (a chave da OpenAI não tem o que fazer aqui).
ENV_ARQ="${HUBBIA_ENV:-$RAIZ/deploy/.env}"
if [ -z "${BACKUP_REMOTO:-}" ] && [ -f "$ENV_ARQ" ]; then
  BACKUP_REMOTO="$(grep -E '^BACKUP_REMOTO=' "$ENV_ARQ" | tail -n1 | cut -d= -f2- || true)"
fi

falhar() {
  echo "$(date -Is) ERRO: $*" | tee "$FALHOU"
  exit 1
}
trap 'falhar "o backup parou na linha $LINENO (veja /var/log/hubbia-backup.log)"' ERR

bancos="$(docker exec hubbia-db psql -U hub -d postgres -Atc "SELECT datname FROM pg_database WHERE datname LIKE 'hubbia\_%'")"
[ -n "$bancos" ] || { echo "$(date -Is) nenhum banco hubbia_* para copiar"; rm -f "$FALHOU"; exit 0; }

restaurar_teste() {
  local arquivo="$1" tabelas
  docker exec hubbia-db psql -U hub -d postgres -qc "DROP DATABASE IF EXISTS \"$TESTE\"" >/dev/null
  docker exec hubbia-db psql -U hub -d postgres -qc "CREATE DATABASE \"$TESTE\"" >/dev/null
  docker exec -i hubbia-db pg_restore -U hub -d "$TESTE" --no-owner --exit-on-error < "$arquivo"
  tabelas="$(docker exec hubbia-db psql -U hub -d "$TESTE" -Atc \
    "SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public'")"
  docker exec hubbia-db psql -U hub -d postgres -qc "DROP DATABASE IF EXISTS \"$TESTE\"" >/dev/null
  [ "${tabelas:-0}" -gt 0 ] || falhar "o dump $arquivo restaurou sem nenhuma tabela"
  echo "$(date -Is) restauração ok $(basename "$arquivo") ($tabelas tabelas)"
}

for banco in $bancos; do
  arquivo="$DESTINO/$banco-$HOJE.dump"
  # -Fc: formato do pg_restore, já comprimido. Escreve num temporário e só renomeia no fim: dump pela metade não
  # passa por backup bom.
  docker exec hubbia-db pg_dump -U hub -Fc "$banco" > "$arquivo.parcial"
  mv "$arquivo.parcial" "$arquivo"
  echo "$(date -Is) ok $arquivo ($(du -h "$arquivo" | cut -f1))"
  restaurar_teste "$arquivo"
done

# -mtime +N apaga o que tem MAIS de N dias inteiros: +6 apaga a partir de 7 dias, para nenhum passar de 7
find "$DESTINO" -name 'hubbia_*.dump' -mtime +"$((DIAS - 1))" -delete

if [ -n "${BACKUP_REMOTO:-}" ]; then
  # sync (espelho), nunca copy: o que saiu daqui por passar de 7 dias sai de lá também, como a política promete
  rclone sync "$DESTINO" "$BACKUP_REMOTO" --include 'hubbia_*.dump'
  echo "$(date -Is) cópia fora da VPS ok ($BACKUP_REMOTO)"
else
  echo "$(date -Is) AVISO: sem cópia fora da VPS (BACKUP_REMOTO vazio no deploy/.env; docs/deploy-vps.md seção 5)"
fi

rm -f "$FALHOU"
