#!/usr/bin/env bash
# Atualiza o código de todos os testadores depois de um `git pull`: imagem do backend, build do frontend, migrations de
# cada banco e recriação SÓ dos containers do hubbia (projetos hubbia-*). Nunca toca traefik, n8n-a9qd nem acervo.
#
# Uso (de /opt/hubbia):  git pull && deploy/atualizar.sh
# Testado com docker falso (backend/tests/test_deploy.py).
set -euo pipefail
RAIZ="$(cd "$(dirname "$0")/.." && pwd)"
DADOS="${HUBBIA_DADOS:-$RAIZ/deploy/testadores}"
BUILD="${HUBBIA_BUILD:-$RAIZ/deploy/build}"
set -a
# shellcheck disable=SC1090,SC1091
. "${HUBBIA_ENV:-$RAIZ/deploy/.env}"
set +a

echo "==> imagem do backend"
docker build -q -t hubbia-backend "$RAIZ/backend" >/dev/null

echo "==> frontend (um build para todos)"
rm -rf "$BUILD/frontend.novo" && mkdir -p "$BUILD/frontend.novo"
VERSAO="$(git -C "$RAIZ" rev-parse --short HEAD 2>/dev/null || echo dev)"
docker run --rm -v "$RAIZ/frontend:/app" -v "$BUILD/frontend.novo:/saida" -w /app \
  -e VITE_API_URL=/api -e VITE_VERSAO_APP="$VERSAO" -e VITE_URL_PRIVACIDADE="https://$DOMINIO/privacidade" \
  node:22-slim sh -c "npm ci --silent && npx vite build --outDir /saida --emptyOutDir"
[ -f "$BUILD/frontend.novo/index.html" ] || { echo "ERRO: build do frontend falhou; nada foi trocado." >&2; exit 1; }
# troca o conteúdo (não a pasta): os containers montam o caminho, então a pasta precisa continuar a mesma
mkdir -p "$BUILD/frontend" && rm -rf "${BUILD:?}/frontend/"* && cp -a "$BUILD/frontend.novo/." "$BUILD/frontend/" && rm -rf "$BUILD/frontend.novo"

for pasta in "$DADOS"/*/; do
  [ -f "$pasta/docker-compose.yml" ] || continue
  nome="$(basename "$pasta")"
  echo "==> $nome: migrations e backend novo"
  docker compose -p "hubbia-$nome" -f "$pasta/docker-compose.yml" run --rm --no-deps api python -m scripts.migrate
  docker compose -p "hubbia-$nome" -f "$pasta/docker-compose.yml" up -d --force-recreate api
done

echo "==> conferindo que traefik e n8n continuam de pé"
docker ps --format '{{.Names}}  {{.Status}}' | grep -E 'traefik|n8n' || echo "AVISO: não vi traefik/n8n no docker ps. Confira já."
