#!/usr/bin/env bash
# Cria um testador novo na VPS: banco próprio, migrations + seed vazio, backend próprio numa porta própria, frontend
# estático próprio e o bloco dele no Caddy (HTTPS automático + senha). Passo a passo e contexto: docs/deploy-vps.md.
#
# Uso (de /opt/hubbia, como root):
#   deploy/criar-testador.sh <nome> <porta> [chave-openai]
#   ex.: deploy/criar-testador.sh ana 8101
#
# <nome>  minúsculas, números e hífen: vira o subdomínio (ana.<DOMINIO>), o banco (hubbia_ana) e o container.
# <porta> porta do backend no host, só em 127.0.0.1 (o Caddy é a única porta de entrada). Uma por testador.
# [chave] chave da OpenAI só dela (recomendado: um project por pessoa, com limite de gasto). Sem ela, usa a do deploy/.env.
#
# A senha do basic auth é gerada aqui e mostrada UMA vez no fim; ela não fica guardada em lugar nenhum (só o hash).
#
# ATENÇÃO: este script NÃO foi rodado numa VPS de verdade (foi escrito e checado com `bash -n` e shellcheck).
# Rode a primeira vez acompanhando passo a passo.
set -euo pipefail

RAIZ="$(cd "$(dirname "$0")/.." && pwd)"
DEPLOY="$RAIZ/deploy"
CADDYFILE="${CADDYFILE:-/etc/caddy/Caddyfile}"
SITES="${SITES:-/srv/hubbia}"
IMAGEM="hubbia-backend"

falhar() { echo "ERRO: $*" >&2; exit 1; }
passo() { echo; echo "==> $*"; }

[ $# -ge 2 ] || falhar "uso: $0 <nome> <porta> [chave-openai]"
NOME="$1"
PORTA="$2"
CHAVE="${3:-}"

[[ "$NOME" =~ ^[a-z0-9][a-z0-9-]{0,30}$ ]] || falhar "nome inválido: use minúsculas, números e hífen (ex.: ana, joao-2)."
[[ "$PORTA" =~ ^[0-9]+$ ]] && [ "$PORTA" -ge 1024 ] && [ "$PORTA" -le 65535 ] || falhar "porta inválida: $PORTA."

[ -f "$DEPLOY/.env" ] || falhar "falta $DEPLOY/.env (copie de deploy/.env.example e preencha)."
set -a
# shellcheck disable=SC1091
. "$DEPLOY/.env"
set +a
: "${POSTGRES_PASSWORD:?preencha POSTGRES_PASSWORD no deploy/.env}"
: "${DOMINIO:?preencha DOMINIO no deploy/.env}"
CHAVE="${CHAVE:-${OPENAI_API_KEY:-}}"
[ -n "$CHAVE" ] || falhar "sem chave da OpenAI: passe como 3º argumento ou preencha OPENAI_API_KEY no deploy/.env."

BANCO="hubbia_${NOME//-/_}"
CONTAINER="hubbia-$NOME"
HOST="$NOME.$DOMINIO"
ENV_TESTADOR="$DEPLOY/testadores/$NOME.env"

docker ps -a --format '{{.Names}}' | grep -qx "$CONTAINER" && falhar "já existe o container $CONTAINER."
grep -q "^$HOST " "$CADDYFILE" 2>/dev/null && falhar "o Caddyfile já tem um bloco para $HOST."
if ss -ltn "sport = :$PORTA" | grep -q LISTEN; then falhar "a porta $PORTA já está em uso."; fi
docker inspect -f '{{.State.Health.Status}}' hubbia-db 2>/dev/null | grep -qx healthy \
  || falhar "o Postgres (hubbia-db) não está de pé: rode 'docker compose -f deploy/docker-compose.yml --env-file deploy/.env up -d'."

passo "1/7 banco $BANCO"
if docker exec hubbia-db psql -U hub -d postgres -Atc "SELECT 1 FROM pg_database WHERE datname = '$BANCO'" | grep -q 1; then
  falhar "o banco $BANCO já existe (testador repetido?). Nada foi mudado."
fi
docker exec hubbia-db psql -U hub -d postgres -c "CREATE DATABASE \"$BANCO\""

passo "2/7 .env do backend ($ENV_TESTADOR)"
mkdir -p "$DEPLOY/testadores"
umask 077
cat > "$ENV_TESTADOR" <<ENV
DATABASE_URL=postgresql://hub:$POSTGRES_PASSWORD@hubbia-db:5432/$BANCO
OPENAI_API_KEY=$CHAVE
AGENTES_ATIVOS=pauta
CORS_ORIGINS=https://$HOST
ORCAMENTO_DIARIO_USD=${ORCAMENTO_DIARIO_USD:-0.30}
ENV

passo "3/7 imagem do backend"
docker build -q -t "$IMAGEM" "$RAIZ/backend" >/dev/null

passo "4/7 migrations + seed vazio (sem nenhum dado pessoal)"
docker run --rm --network hubbia --env-file "$ENV_TESTADOR" "$IMAGEM" \
  sh -c "python -m scripts.migrate && python -m scripts.seed --vazio"

passo "5/7 backend $CONTAINER em 127.0.0.1:$PORTA"
docker run -d --name "$CONTAINER" --restart unless-stopped --network hubbia \
  --env-file "$ENV_TESTADOR" -p "127.0.0.1:$PORTA:8000" "$IMAGEM" >/dev/null
for _ in $(seq 1 20); do
  curl -fsS "http://127.0.0.1:$PORTA/health" >/dev/null 2>&1 && break
  sleep 1
done
curl -fsS "http://127.0.0.1:$PORTA/agentes/ativos" || falhar "o backend não respondeu. Veja: docker logs $CONTAINER"
echo

passo "6/7 frontend estático em $SITES/$NOME (VITE_API_URL=https://$HOST/api)"
# A API fica no MESMO endereço do site (/api): assim a senha do basic auth vale para as chamadas também, sem CORS
# com credencial nem segunda senha. O Caddy tira o /api antes de passar para o backend.
mkdir -p "$SITES/$NOME"
docker run --rm -v "$RAIZ/frontend:/app" -v "$SITES/$NOME:/saida" -w /app \
  -e VITE_API_URL="https://$HOST/api" node:22-slim \
  sh -c "npm ci --silent && npx vite build --outDir /saida --emptyOutDir"

passo "7/7 Caddy: https://$HOST com senha"
SENHA="$(openssl rand -base64 18 | tr -d '/+=' | cut -c1-16)"
HASH="$(caddy hash-password --plaintext "$SENHA")"
cp "$CADDYFILE" "$CADDYFILE.antes-de-$NOME"
cat >> "$CADDYFILE" <<CADDY

$HOST {
	basic_auth {
		$NOME $HASH
	}
	handle_path /api/* {
		reverse_proxy 127.0.0.1:$PORTA
	}
	handle {
		root * $SITES/$NOME
		try_files {path} /index.html
		file_server
	}
}
CADDY
if ! caddy validate --config "$CADDYFILE" --adapter caddyfile >/dev/null 2>&1; then
  cp "$CADDYFILE.antes-de-$NOME" "$CADDYFILE"
  falhar "o Caddyfile ficou inválido; voltei o anterior. O backend e o banco de $NOME ficaram criados."
fi
systemctl reload caddy

echo
echo "Pronto: https://$HOST"
echo "  usuário: $NOME"
echo "  senha:   $SENHA   (anote agora: ela não fica guardada)"
echo "  O DNS de $HOST precisa apontar para esta VPS; o certificado sai no primeiro acesso."
