# Deploy numa VPS (produto de teste)

Como pôr o hubbia no ar para testadores, cada um com a própria Pauta. Decisões do produto: `docs/produto-comercial.md`.

> **Estado:** os arquivos (`deploy/`, `backend/Dockerfile`) foram escritos e checados com `bash -n`, `shellcheck` e uma
> execução do `criar-testador.sh` com `docker`/`caddy`/`systemctl` **falsos** (fluxo, travas e Caddyfile gerado).
> **Nada disto rodou numa VPS de verdade.** Na primeira vez, acompanhe passo a passo.

## Como fica

```
                     ┌──────────── VPS Ubuntu ────────────────────────────────────────────┐
ana.seudominio  ──►  │ Caddy (host, :443, HTTPS automático + senha por subdomínio)         │
joao.seudominio ──►  │   /api/*  → 127.0.0.1:8101 (backend da Ana, container hubbia-ana)   │
                     │   /*      → /srv/hubbia/ana (frontend estático da Ana)               │
                     │   ... um bloco por testador                                          │
                     │                                                                      │
                     │ Postgres (container hubbia-db, só 127.0.0.1)                         │
                     │   hubbia_ana, hubbia_joao, ... um banco por pessoa                   │
                     └──────────────────────────────────────────────────────────────────────┘
```

- **Um backend por pessoa, porta própria** (8101, 8102...), só em `127.0.0.1`: o Caddy é a única porta aberta.
  Cada um com o próprio `.env` em `deploy/testadores/<nome>.env`: banco, `AGENTES_ATIVOS=pauta`, `CORS_ORIGINS`, chave da OpenAI e teto do dia.
- **A API mora no mesmo endereço do site** (`https://ana.seudominio/api`). Por quê: com basic auth, chamada para outro
  domínio precisaria de CORS com credencial e o navegador pediria a senha de novo. No mesmo endereço, a senha do site
  vale para a API e o CORS nem entra em jogo (fica configurado mesmo assim). O Caddy tira o `/api` antes de passar ao backend.
- **Frontend estático por pessoa**, compilado com o `VITE_API_URL` dela. (Como a API é sempre `/api` no próprio domínio,
  daria para ter um build só para todos com `VITE_API_URL=/api`; ficou um por pessoa porque foi o combinado. Mudar é trocar uma linha do script.)
- **Sem dado do chefe:** o banco do testador nasce com `python -m scripts.seed --vazio` (só o chefe genérico "Você", a Pauta e as três frentes iniciais).

## 1. Preparar a VPS (uma vez)

Ubuntu 22.04 ou 24.04, 2 GB de RAM dão para uns 10 testadores (cada backend ~120 MB).

```bash
apt update && apt install -y git curl openssl docker.io docker-compose-v2 debian-keyring debian-archive-keyring apt-transport-https
```

Caddy (repositório oficial, para vir uma versão com `basic_auth`, 2.8 ou mais nova):

```bash
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
```

```bash
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | tee /etc/apt/sources.list.d/caddy-stable.list
```

```bash
apt update && apt install -y caddy
```

Firewall: só SSH, 80 (o Caddy precisa para emitir o certificado) e 443.

```bash
ufw allow OpenSSH && ufw allow 80 && ufw allow 443 && ufw enable
```

Código e configuração:

```bash
git clone https://github.com/chami15/hubbia.git /opt/hubbia
```

```bash
cd /opt/hubbia && git checkout feat/produto-teste && cp deploy/.env.example deploy/.env
```

Edite `deploy/.env`: `POSTGRES_PASSWORD` (gere com `openssl rand -hex 24`; só letras e números, porque vai dentro da URL do banco), `DOMINIO`,
`OPENAI_API_KEY` (padrão) e `ORCAMENTO_DIARIO_USD`.

Suba o Postgres:

```bash
docker compose -f deploy/docker-compose.yml --env-file deploy/.env up -d
```

**DNS:** um registro `A` curinga `*.seudominio` apontando para o IP da VPS (ou um `A` por testador). O certificado de cada
subdomínio sai sozinho no primeiro acesso.

## 2. Limite de gasto na OpenAI (antes do primeiro testador)

Duas travas, nesta ordem:

1. **Na OpenAI** (a que vale de verdade): em platform.openai.com, crie um **project por testador** (ou um "hubbia-teste" para todos),
   ponha um **limite mensal de gasto** no project e gere a chave dentro dele. Passe a chave como 3º argumento do script.
   Ative também o limite da organização inteira (Settings → Limits) como teto geral.
2. **No hubbia:** `ORCAMENTO_DIARIO_USD` por testador. O app para de chamar o LLM quando o gasto do dia (tabela `tick_execucoes`) bate o teto.
   É uma estimativa (preços em `config.py`, conferir), por isso a trava 1 é a que manda.

A Pauta só gasta com clique (organizar, sugestão, clarear a vista, atualizar contexto) ou com o tick (manual ou o "auto", que respeita expediente e teto).

## 3. Criar um testador

```bash
cd /opt/hubbia && deploy/criar-testador.sh ana 8101 sk-proj-chave-so-da-ana
```

O script, em ordem: confere nome, porta livre, Postgres de pé e que nada disso já existe → cria o banco `hubbia_ana` →
escreve `deploy/testadores/ana.env` (permissão 600) → monta a imagem `hubbia-backend` → roda migrations + `seed --vazio` →
sobe o container `hubbia-ana` em `127.0.0.1:8101` e confere `/agentes/ativos` → compila o frontend em `/srv/hubbia/ana` →
acrescenta o bloco no Caddyfile (com backup `Caddyfile.antes-de-ana`), valida e recarrega o Caddy.
No fim mostra **usuário e senha uma vez só** (só o hash fica no Caddyfile). Mande para a pessoa por um canal privado.

Se algo falhar no meio, o script para e diz onde. O que ele já criou fica criado (banco, container); veja "Remover" para limpar e rodar de novo.

## 4. Backup diário

`deploy/backup.sh` faz `pg_dump -Fc` de cada banco `hubbia_*` em `/var/backups/hubbia/`, um arquivo por dia, e apaga os de mais de 14 dias.

```bash
(crontab -l 2>/dev/null; echo '17 4 * * * /opt/hubbia/deploy/backup.sh >> /var/log/hubbia-backup.log 2>&1') | crontab -
```

Backup na mesma máquina não protege de perder a VPS: copie `/var/backups/hubbia` para fora (rclone para um bucket, ou o snapshot do provedor).
Restaurar um banco:

```bash
docker exec -i hubbia-db pg_restore -U hub -d hubbia_ana --clean --if-exists < /var/backups/hubbia/hubbia_ana-2026-12-01.dump
```

## 5. Atualizar o código de todos

```bash
cd /opt/hubbia && git pull && docker build -t hubbia-backend backend
```

Para cada testador: migrations, recriar o container e recompilar o frontend (o script de criar não serve aqui porque recusa quem já existe):

```bash
docker run --rm --network hubbia --env-file deploy/testadores/ana.env hubbia-backend python -m scripts.migrate
```

```bash
docker rm -f hubbia-ana && docker run -d --name hubbia-ana --restart unless-stopped --network hubbia --env-file deploy/testadores/ana.env -p 127.0.0.1:8101:8000 hubbia-backend
```

```bash
docker run --rm -v /opt/hubbia/frontend:/app -v /srv/hubbia/ana:/saida -w /app -e VITE_API_URL=https://ana.seudominio/api node:22-slim sh -c "npm ci --silent && npx vite build --outDir /saida --emptyOutDir"
```

(Com mais de três testadores vale um `atualizar-todos.sh`; ficou de fora por não ter sido pedido.)

## 6. Remover um testador

```bash
docker rm -f hubbia-ana && docker exec hubbia-db psql -U hub -d postgres -c 'DROP DATABASE "hubbia_ana"'
```

Depois apague `deploy/testadores/ana.env`, `/srv/hubbia/ana`, o bloco `ana.seudominio { ... }` do `/etc/caddy/Caddyfile` e rode `systemctl reload caddy`.
Faça um último backup antes do `DROP` se a pessoa pode querer os dados.

## Problemas comuns

| Sintoma | Onde olhar |
|---|---|
| Site pede senha e depois dá 502 nas chamadas | `docker logs hubbia-ana` (backend caiu? `.env` errado?) |
| Certificado não sai | DNS do subdomínio ainda não aponta para a VPS; porta 80 fechada; `journalctl -u caddy` |
| "Não consegui usar o modelo de IA" no painel | chave da OpenAI inválida ou sem saldo no project |
| Backend não sobe com erro de `AGENTES_ATIVOS` | nome de agente errado no `.env` dele (de propósito: o backend recusa subir) |
| Painel abre mas não lista frentes | migrations não rodaram: rode o `scripts.migrate` do passo 5 |
