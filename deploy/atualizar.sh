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

echo "==> site (landing + política, um build só)"
# Mesmo esquema do frontend: compila em .novo e só troca se deu certo, senão o site antigo continua no ar.
rm -rf "$BUILD/site.novo" && mkdir -p "$BUILD/site.novo"
docker run --rm -v "$RAIZ/site:/app" -v "$BUILD/site.novo:/saida" -w /app \
  node:22-slim sh -c "npm ci --silent && npx vite build --outDir /saida --emptyOutDir"
[ -f "$BUILD/site.novo/index.html" ] || { echo "ERRO: build do site falhou; nada foi trocado." >&2; exit 1; }
python3 "$RAIZ/deploy/site/gerar.py" "$BUILD/site.novo"
mkdir -p "$BUILD/site" && rm -rf "${BUILD:?}/site/"* && cp -a "$BUILD/site.novo/." "$BUILD/site/" && rm -rf "$BUILD/site.novo"
# Recria (1 s fora do ar), não "nginx -s reload": o nginx.conf é montado como arquivo, e o git pull troca o arquivo
# por outro; o container continuaria lendo o antigo. Só o hubbia-site: o Traefik percebe sozinho, sem reiniciar.
docker compose -f "$RAIZ/deploy/site/docker-compose.yml" up -d --force-recreate

PUBLICO="${HUBBIA_PUBLICO:-$RAIZ/deploy/publico}"
if [ -f "$PUBLICO/backend.env" ]; then
  echo "==> API pública: migrations e backend novo"
  docker compose -p hubbia-publico -f "$PUBLICO/docker-compose.yml" run --rm --no-deps api python -m scripts.migrate
  docker compose -p hubbia-publico -f "$PUBLICO/docker-compose.yml" up -d --force-recreate api
fi

for pasta in "$DADOS"/*/; do
  [ -f "$pasta/docker-compose.yml" ] || continue
  nome="$(basename "$pasta")"
  echo "==> $nome: migrations e backend novo"
  docker compose -p "hubbia-$nome" -f "$pasta/docker-compose.yml" run --rm --no-deps api python -m scripts.migrate
  docker compose -p "hubbia-$nome" -f "$pasta/docker-compose.yml" up -d --force-recreate api
done

echo "==> conferindo que traefik e n8n continuam de pé"
docker ps --format '{{.Names}}  {{.Status}}' | grep -E 'traefik|n8n' || echo "AVISO: não vi traefik/n8n no docker ps. Confira já."
