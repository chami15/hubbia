#!/usr/bin/env bash
# Cria, UMA vez, a API pública de hubbia.ia.br (lista de espera + demo da Pauta): banco hubbia_publico com usuário só
# dele, backend.env com segredo novo, migrations e o container hubbia-publico-api. Nunca toca traefik, n8n nem acervo.
#
# Uso (de /opt/hubbia):  deploy/criar-publico.sh
# Depois, o atualizar.sh mantém ele em dia. Testado com docker falso (backend/tests/test_deploy.py).
set -euo pipefail
RAIZ="$(cd "$(dirname "$0")/.." && pwd)"
PASTA="${HUBBIA_PUBLICO:-$RAIZ/deploy/publico}"
ENV_CHEFE="${HUBBIA_ENV:-$RAIZ/deploy/.env}"
BANCO="hubbia_publico"
API="hubbia-publico-api"

falhar() { echo "ERRO: $*" >&2; exit 1; }
passo() { echo; echo "==> $*"; }

[ -f "$ENV_CHEFE" ] || falhar "falta $ENV_CHEFE."
set -a
# shellcheck disable=SC1090
. "$ENV_CHEFE"
set +a
[ -n "${OPENAI_API_KEY:-}" ] || falhar "preencha OPENAI_API_KEY no deploy/.env."

passo "0/4 conferindo a VPS antes de mexer"
EM_PE="$(docker ps --format '{{.Names}}')"
echo "$EM_PE" | grep -q traefik || falhar "não achei o Traefik de pé. Não sigo."
docker inspect -f '{{.State.Health.Status}}' hubbia-db 2>/dev/null | grep -qx healthy || falhar "o Postgres do hubbia (hubbia-db) não está de pé."
[ ! -f "$PASTA/backend.env" ] || falhar "já existe $PASTA/backend.env: a API pública já foi criada. Nada foi mudado."
if docker exec hubbia-db psql -U hub -d postgres -Atc "SELECT 1 FROM pg_database WHERE datname = '$BANCO'" | grep -q 1; then
  falhar "o banco $BANCO já existe. Nada foi mudado."
fi

passo "1/4 banco $BANCO e usuário só dele"
SENHA_BANCO="$(openssl rand -hex 24)"
docker exec hubbia-db psql -v ON_ERROR_STOP=1 -U hub -d postgres \
  -c "CREATE ROLE \"$BANCO\" LOGIN PASSWORD '$SENHA_BANCO'" \
  -c "CREATE DATABASE \"$BANCO\" OWNER \"$BANCO\"" \
  -c "REVOKE CONNECT ON DATABASE \"$BANCO\" FROM PUBLIC" >/dev/null

passo "2/4 configuração ($PASTA/backend.env, só o root lê)"
# PUBLICO_SEGREDO assina o hash do IP (limite de tentativas). Gerado aqui e nunca mostrado: perder é inofensivo
# (só zera a contagem do dia), vazar permitiria ligar um hash a um IP.
umask 077
cat > "$PASTA/backend.env" <<ENV
DATABASE_URL=postgresql://$BANCO:$SENHA_BANCO@hubbia-db:5432/$BANCO
OPENAI_API_KEY=$OPENAI_API_KEY
MODO_PUBLICO=true
PUBLICO_SEGREDO=$(openssl rand -hex 32)
AGENTES_ATIVOS=pauta
ORCAMENTO_DIARIO_USD=${ORCAMENTO_PUBLICO_USD:-0.30}
ENV
umask 022

passo "3/4 migrations + seed vazio (só o agente Pauta; nenhum dado pessoal)"
docker build -q -t hubbia-backend "$RAIZ/backend" >/dev/null
docker compose -p hubbia-publico -f "$PASTA/docker-compose.yml" run --rm --no-deps api \
  sh -c "python -m scripts.migrate && python -m scripts.seed --vazio"

passo "4/4 subindo $API"
docker compose -p hubbia-publico -f "$PASTA/docker-compose.yml" up -d
for _ in $(seq 1 20); do
  docker exec "$API" python -c "import urllib.request; urllib.request.urlopen('http://localhost:8000/health')" >/dev/null 2>&1 && break
  sleep 1
done
docker exec "$API" python -c "import urllib.request; urllib.request.urlopen('http://localhost:8000/health')" >/dev/null 2>&1 \
  || falhar "a API pública não respondeu. Veja: docker logs $API"
docker ps --format '{{.Names}}  {{.Status}}' | grep -E 'traefik|n8n' || echo "AVISO: não vi traefik/n8n no docker ps. Confira já."
echo
echo "Pronto: $API de pé. O site chega nela por /api/ (deploy/site/nginx.conf)."
