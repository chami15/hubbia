#!/usr/bin/env bash
# Cria um testador novo na VPS, atrás do Traefik que JÁ roda lá (docs/deploy-vps.md):
#   banco e usuário próprios no Postgres do hubbia -> migrations + seed vazio (com exemplos) -> compose próprio
#   (api + web) roteado por labels do Traefik para <nome>.<DOMINIO>, com HTTPS (letsencrypt) e senha (basic auth).
#
# Uso (de /opt/hubbia, como root):
#   deploy/criar-testador.sh <nome> [--orcamento 0.40] [--chave sk-...]
#   ex.: deploy/criar-testador.sh ana
#
# <nome>        minúsculas, números e hífen: vira o subdomínio, o banco (hubbia_<nome>) e os containers.
# --orcamento   teto de gasto por dia deste testador em USD (padrão: ORCAMENTO_DIARIO_USD do deploy/.env, ou 0.40).
# --chave       chave da OpenAI só desta pessoa (padrão: OPENAI_API_KEY do deploy/.env).
#
# REGRAS (a VPS não é só nossa): nunca mexe, para, recria ou reconfigura os projetos "traefik", "n8n-a9qd" e "acervo";
# nada do hubbia publica porta (nem 80/443, nem outra): tudo entra pelo Traefik, por labels. O script confere antes
# que o Traefik está de pé e, no fim, mostra que ele e o n8n continuam de pé.
#
# A senha do site é gerada aqui e mostrada UMA vez no fim; só o hash fica no compose.
# Testado com docker falso (backend/tests/test_deploy.py); a primeira vez numa VPS de verdade, acompanhe passo a passo.
set -euo pipefail

RAIZ="$(cd "$(dirname "$0")/.." && pwd)"
DEPLOY="$RAIZ/deploy"
DADOS="${HUBBIA_DADOS:-$DEPLOY/testadores}"
BUILD="${HUBBIA_BUILD:-$DEPLOY/build}"
ENV_CHEFE="${HUBBIA_ENV:-$DEPLOY/.env}"
IMAGEM="hubbia-backend"
NGINX="nginx:1.27-alpine"
RESERVADOS="www api site admin traefik n8n acervo"

falhar() { echo "ERRO: $*" >&2; exit 1; }
passo() { echo; echo "==> $*"; }

[ $# -ge 1 ] || falhar "uso: $0 <nome> [--orcamento 0.40] [--chave sk-...]"
NOME="$1"; shift
ORCAMENTO=""
CHAVE=""
while [ $# -gt 0 ]; do
  case "$1" in
    --orcamento) ORCAMENTO="${2:-}"; shift 2 ;;
    --chave) CHAVE="${2:-}"; shift 2 ;;
    *) falhar "argumento desconhecido: $1" ;;
  esac
done

[[ "$NOME" =~ ^[a-z0-9][a-z0-9-]{0,30}$ ]] || falhar "nome inválido: use minúsculas, números e hífen (ex.: ana, joao-2)."
for r in $RESERVADOS; do [ "$NOME" != "$r" ] || falhar "o nome '$NOME' é reservado."; done

[ -f "$ENV_CHEFE" ] || falhar "falta $ENV_CHEFE (copie de deploy/.env.example e preencha)."
set -a
# shellcheck disable=SC1090,SC1091
. "$ENV_CHEFE"
set +a
: "${POSTGRES_PASSWORD:?preencha POSTGRES_PASSWORD no deploy/.env}"
: "${DOMINIO:?preencha DOMINIO no deploy/.env}"
ORCAMENTO="${ORCAMENTO:-${ORCAMENTO_DIARIO_USD:-0.40}}"
[[ "$ORCAMENTO" =~ ^[0-9]+(\.[0-9]+)?$ ]] || falhar "orçamento inválido: $ORCAMENTO (use ponto, ex.: 0.40)."
CHAVE="${CHAVE:-${OPENAI_API_KEY:-}}"
[ -n "$CHAVE" ] || falhar "sem chave da OpenAI: passe --chave ou preencha OPENAI_API_KEY no deploy/.env."

BANCO="hubbia_${NOME//-/_}"
USUARIO="$BANCO"
PROJETO="hubbia-$NOME"
API="hubbia-$NOME-api"
WEB="hubbia-$NOME-web"
HOST="$NOME.$DOMINIO"
PASTA="$DADOS/$NOME"

passo "0/8 conferindo a VPS antes de mexer"
EM_PE="$(docker ps --format '{{.Names}}')"
echo "$EM_PE" | grep -q traefik || falhar "não achei o Traefik de pé (docker ps). Não sigo: sem ele nada do hubbia fica acessível."
echo "$EM_PE" | grep -q n8n || echo "AVISO: não vi o n8n de pé. Não é problema do hubbia, mas confira antes de seguir."
docker network inspect hubbia >/dev/null 2>&1 || falhar "falta a rede 'hubbia': suba o Postgres antes (docker compose -f deploy/docker-compose.yml --env-file deploy/.env up -d)."
docker inspect -f '{{.State.Health.Status}}' hubbia-db 2>/dev/null | grep -qx healthy || falhar "o Postgres do hubbia (hubbia-db) não está de pé."
[ ! -e "$PASTA" ] || falhar "já existe $PASTA (testador repetido?). Nada foi mudado."
! echo "$EM_PE" | grep -qx "$WEB" || falhar "já existe o container $WEB."

passo "1/8 banco $BANCO e usuário só dele"
if docker exec hubbia-db psql -U hub -d postgres -Atc "SELECT 1 FROM pg_database WHERE datname = '$BANCO'" | grep -q 1; then
  falhar "o banco $BANCO já existe. Nada foi mudado."
fi
SENHA_BANCO="$(openssl rand -hex 24)"
docker exec hubbia-db psql -v ON_ERROR_STOP=1 -U hub -d postgres \
  -c "CREATE ROLE \"$USUARIO\" LOGIN PASSWORD '$SENHA_BANCO'" \
  -c "CREATE DATABASE \"$BANCO\" OWNER \"$USUARIO\"" \
  -c "REVOKE CONNECT ON DATABASE \"$BANCO\" FROM PUBLIC" >/dev/null

passo "2/8 configuração do backend ($PASTA/backend.env)"
mkdir -p "$PASTA"
umask 077
cat > "$PASTA/backend.env" <<ENV
DATABASE_URL=postgresql://$USUARIO:$SENHA_BANCO@hubbia-db:5432/$BANCO
OPENAI_API_KEY=$CHAVE
AGENTES_ATIVOS=pauta
CORS_ORIGINS=https://$HOST
ORCAMENTO_DIARIO_USD=$ORCAMENTO
ENV
umask 022

passo "3/8 imagem do backend"
docker build -q -t "$IMAGEM" "$RAIZ/backend" >/dev/null

passo "4/8 frontend (um build só para todos: a API é /api no próprio endereço de cada um)"
if [ ! -f "$BUILD/frontend/index.html" ]; then
  mkdir -p "$BUILD/frontend"
  VERSAO="$(git -C "$RAIZ" rev-parse --short HEAD 2>/dev/null || echo dev)"
  docker run --rm -v "$RAIZ/frontend:/app" -v "$BUILD/frontend:/saida" -w /app \
    -e VITE_API_URL=/api -e VITE_VERSAO_APP="$VERSAO" -e VITE_URL_PRIVACIDADE="https://$DOMINIO/privacidade" \
    node:22-slim sh -c "npm ci --silent && npx vite build --outDir /saida --emptyOutDir"
fi
[ -f "$BUILD/frontend/index.html" ] || falhar "o build do frontend não saiu em $BUILD/frontend."

passo "5/8 senha do site e compose do testador"
SENHA="$(openssl rand -base64 18 | tr -d '/+=' | cut -c1-16)"
# Lê a saída inteira e só depois pega a 1ª linha: o htpasswd escreve o hash e uma linha em branco, e `| head -n1`
# fechava o cano no meio (broken pipe; com pipefail o script morria aqui). Regressão em tests/test_deploy.py.
SAIDA_HTPASSWD="$(docker run --rm httpd:2.4-alpine htpasswd -nbB "$NOME" "$SENHA")"
HASH="$(printf '%s\n' "$SAIDA_HTPASSWD" | sed -n '1s/^[^:]*://p')"
[ -n "$HASH" ] || falhar "não consegui gerar o hash da senha."
# no compose, "$" é interpolação: o hash bcrypt ($2y$05$...) precisa ir com "$$"
HASH_COMPOSE="${HASH//\$/\$\$}"

cat > "$PASTA/nginx.conf" <<NGINX
# Gerado pelo deploy/criar-testador.sh. O app estático e a API no mesmo endereço: a senha do site vale para as duas.
server {
    listen 80;
    client_max_body_size 1m;
    root /usr/share/nginx/html;

    location /api/ {
        proxy_pass http://$API:8000/;
        proxy_set_header Host \$host;
        proxy_set_header X-Forwarded-Proto https;
        proxy_read_timeout 120s;
    }
    location / {
        try_files \$uri /index.html;
    }
}
NGINX

cat > "$PASTA/docker-compose.yml" <<COMPOSE
# Gerado pelo deploy/criar-testador.sh para o testador "$NOME". Sem porta publicada: o Traefik da VPS chega no "web"
# pela rede "hubbia" (traefik.docker.network). A "api" não fica exposta: só o nginx do "web" fala com ela.
name: $PROJETO

services:
  api:
    image: $IMAGEM
    container_name: $API
    restart: unless-stopped
    env_file: backend.env
    networks: [hubbia]
    labels:
      - traefik.enable=false

  web:
    image: $NGINX
    container_name: $WEB
    restart: unless-stopped
    depends_on: [api]
    volumes:
      - $BUILD/frontend:/usr/share/nginx/html:ro
      - ./nginx.conf:/etc/nginx/conf.d/default.conf:ro
    networks: [hubbia]
    labels:
      - traefik.enable=true
      - traefik.docker.network=hubbia
      - traefik.http.routers.$PROJETO.rule=Host(\`$HOST\`)
      - traefik.http.routers.$PROJETO.entrypoints=websecure
      - traefik.http.routers.$PROJETO.tls.certresolver=letsencrypt
      - traefik.http.routers.$PROJETO.middlewares=$PROJETO-senha
      - traefik.http.middlewares.$PROJETO-senha.basicauth.users=$NOME:$HASH_COMPOSE
      - traefik.http.services.$PROJETO.loadbalancer.server.port=80

networks:
  hubbia:
    external: true
COMPOSE

passo "6/8 migrations + seed vazio (só os exemplos da Pauta, nenhum dado pessoal)"
docker compose -p "$PROJETO" -f "$PASTA/docker-compose.yml" run --rm --no-deps api \
  sh -c "python -m scripts.migrate && python -m scripts.seed --vazio"

passo "7/8 subindo $PROJETO"
docker compose -p "$PROJETO" -f "$PASTA/docker-compose.yml" up -d
for _ in $(seq 1 20); do
  docker exec "$API" python -c "import urllib.request; urllib.request.urlopen('http://localhost:8000/health')" >/dev/null 2>&1 && break
  sleep 1
done
docker exec "$API" python -c "import urllib.request; urllib.request.urlopen('http://localhost:8000/health')" >/dev/null 2>&1 \
  || falhar "o backend não respondeu. Veja: docker logs $API"

passo "8/8 conferindo que traefik e n8n continuam de pé"
docker ps --format '{{.Names}}  {{.Status}}' | grep -E 'traefik|n8n' || echo "AVISO: não vi traefik/n8n no docker ps. Confira já."

echo
echo "Pronto: https://$HOST"
echo "  usuário: $NOME"
echo "  senha:   $SENHA   (anote agora: ela não fica guardada)"
echo "  orçamento de IA: até $ORCAMENTO USD por dia"
echo "  O certificado sai no primeiro acesso, se o registro A de $HOST já existir no DNS (o registro.br não aceita curinga)."
