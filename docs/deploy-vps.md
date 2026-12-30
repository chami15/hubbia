# Deploy na VPS (produto de teste)

Como pôr o hubbia no ar para testadores, cada um com a própria Pauta. Decisões do produto: `docs/produto-comercial.md`.
O deploy é feito pelo chefe, por SSH (o conector da Hostinger não abre terminal).

> **Estado:** os scripts de `deploy/` são testados com `docker` falso (`backend/tests/test_deploy.py`): labels geradas,
> nenhuma porta publicada, nada tocando projetos alheios, travas e orçamento. **Docker, Traefik, certificado e DNS de
> verdade só se provam na VPS.** Na primeira vez, acompanhe passo a passo.

## A VPS não é só nossa (leia antes de qualquer comando)

A VPS (Hostinger KVM 2, Ubuntu 24.04, IP `187.77.227.189`) já roda:

| Projeto | O que é | O que o hubbia faz com ele |
|---|---|---|
| `traefik` | O proxy em `network_mode: host`, dono das portas 80 e 443, com o certresolver `letsencrypt` | **Nada.** Só usa: o hubbia se pendura nele por labels |
| `n8n-a9qd` | O n8n do chefe, atrás do Traefik | **Nada** |
| `acervo` | Outro projeto, com o próprio Postgres | **Nada.** O hubbia tem Postgres próprio |

Regras que os scripts seguem e que valem para qualquer comando à mão:
- **Nunca** parar, recriar, reconfigurar nem dar `docker compose down` em `traefik`, `n8n-a9qd` ou `acervo`.
- **Nada do hubbia publica porta** (`ports:`), nem 80/443, nem outra. Tudo entra pelo Traefik, por labels.
- Todo projeto do hubbia tem nome próprio (`name: hubbia-...`), nunca o nome da pasta.

### Checklist antes de subir (e depois de cada mudança)

```bash
docker ps --format '{{.Names}}  {{.Status}}'
```

Confira que `traefik` e o container do n8n aparecem como `Up` **antes** de começar e **depois** de terminar. O
`criar-testador.sh` e o `atualizar.sh` fazem essa conferência sozinhos e o primeiro se recusa a seguir sem Traefik.

## Como fica

```
                         ┌──────────────────────── VPS ────────────────────────────────────┐
hubbia.ia.br        ──►  │ Traefik (já existente, :443)                                     │
ana.hubbia.ia.br    ──►  │   hubbia.ia.br          → hubbia-site (nginx, landing, sem senha) │
bia.hubbia.ia.br    ──►  │   ana.hubbia.ia.br      → hubbia-ana-web (nginx, COM senha)       │
                         │                              ├ /      → app estático (build único)  │
                         │                              └ /api/  → hubbia-ana-api (backend)    │
                         │                                            │                      │
                         │   rede Docker "hubbia" ── hubbia-db (Postgres só do hubbia)        │
                         │                            hubbia_ana, hubbia_bia: banco e usuário │
                         │                            próprios por testador                   │
                         └──────────────────────────────────────────────────────────────────┘
```

- **Um compose por testador** (`deploy/testadores/<nome>/`, gerado e fora do git), com dois containers: `api` (o
  backend, `AGENTES_ATIVOS=pauta`) e `web` (nginx com o app e o `/api` → `api`). Só o `web` tem labels do Traefik.
- **Senha por subdomínio:** middleware `basicauth` do Traefik, com hash bcrypt (o `$` do hash vai como `$$` no compose).
  A API fica no mesmo endereço do site (`/api`), então a senha vale para ela também.
- **Banco por testador, com usuário próprio:** dono só do banco dele, e `CONNECT` revogado para os outros. Ninguém
  usa o superusuário `hub` fora o chefe.
- **Site público** em `hubbia.ia.br` (landing PT em `/`, EN em `/en/`) e a política em `/privacidade` e `/privacy`, sem
  senha (`deploy/site/`, conteúdo em `deploy/build/site`). O `/api/` dele vai para `hubbia-publico-api`: lista de espera
  e demo da Pauta, backend em `MODO_PUBLICO` com banco próprio `hubbia_publico` (seção 8 e `docs/landing.md`).
- **Sem dado do chefe:** cada banco nasce do `seed --vazio` (o chefe genérico "Você", a Pauta, as três frentes e as três
  tarefas de exemplo, marcadas e apagáveis).

## 1. DNS (registro.br)

No painel do registro.br, em `hubbia.ia.br` → DNS → **Configurar endereçamento** → **Modo avançado** → **Configurar
zona DNS**, crie registros `A` apontando para `187.77.227.189`:

| Nome | Tipo | Valor |
|---|---|---|
| em branco (o próprio `hubbia.ia.br`) | A | `187.77.227.189` |
| um por testador (`becu`, `ana`...) | A | `187.77.227.189` |

**O registro.br não aceita curinga (`*`)**: cada testador novo precisa do seu registro `A` **antes** do
`criar-testador.sh` (seção 4), senão o certificado dele não sai. Confira na VPS: `getent hosts ana.hubbia.ia.br` tem de
responder `187.77.227.189`.

O certificado de cada endereço sai sozinho no primeiro acesso, pelo `letsencrypt` do Traefik (desafio HTTP na porta 80,
que é dele). Se o certificado falhar uma vez (DNS ainda não propagado), o Traefik **não tenta de novo** com a mesma
configuração, e o endereço fica com o "TRAEFIK DEFAULT CERT". Não reinicie o Traefik (ele não é nosso e derruba o n8n):
confira o DNS e recrie só o container daquele endereço. Para conferir o certificado:
`echo | openssl s_client -connect ana.hubbia.ia.br:443 -servername ana.hubbia.ia.br 2>/dev/null | openssl x509 -noout -issuer`
(tem de dizer Let's Encrypt). Riscos do domínio em si (anuidade, whois): `docs/dominio-registro-br.md`.

## 2. Preparar (uma vez)

Acesso ao servidor só por chave SSH (a política de privacidade promete isso). Docker e o plugin compose já existem na VPS
(o Traefik e o n8n rodam neles).

```bash
git clone https://github.com/chami15/hubbia.git /opt/hubbia
```

```bash
cd /opt/hubbia && git checkout producao && cp deploy/.env.example deploy/.env && chmod 600 deploy/.env
```

Edite `deploy/.env`: `POSTGRES_PASSWORD` (gere com `openssl rand -hex 24`), `DOMINIO=hubbia.ia.br`, `OPENAI_API_KEY`
(a do chefe, com limite mensal: seção 3) e `ORCAMENTO_DIARIO_USD` (padrão `0.40`).

Suba o Postgres do hubbia (cria também a rede `hubbia`):

```bash
docker compose -f deploy/docker-compose.yml --env-file deploy/.env up -d
```

Suba a política de privacidade pública. Antes, preencha os campos `[...]` dos dois arquivos
(`docs/politica-de-privacidade.md` e `.en.md`); o gerador avisa o que faltou.

```bash
python3 deploy/site/gerar.py && docker compose -f deploy/site/docker-compose.yml up -d
```

Confira: `https://hubbia.ia.br/privacidade` abre sem senha.

## 3. Orçamento: a conta do pior caso

Duas travas, nesta ordem de importância:

1. **No painel da OpenAI (a que vale de verdade):** em platform.openai.com, ponha um **limite de gasto mensal** no
   projeto da chave (e um alerta antes dele). É ele que garante que a conta não passa do combinado, aconteça o que
   acontecer no código.
2. **No hubbia:** cada testador tem teto diário (`ORCAMENTO_DIARIO_USD`, padrão **0,40 USD**; outro valor por pessoa com
   `--orcamento`). Bateu, a IA daquele testador para até o dia seguinte; o resto do app continua.

Pior caso por mês, se **todo mundo** bater o teto **todo dia**:

| Testadores | Conta (0,40 × 30 × testadores) | Pior caso |
|---|---|---|
| 1 (o chefe) | 0,40 × 30 × 1 | 12 USD |
| 5 | 0,40 × 30 × 5 | 60 USD |
| 10 | 0,40 × 30 × 10 | 120 USD |

Na prática a Pauta usa o modelo barato e só gasta quando a pessoa aperta "organizar" (ou no tick), então o gasto real
deve ficar muito abaixo disso. Ponha o limite da OpenAI no que você aceita perder num mês ruim, não no pior caso: o
teto diário do app é a segunda barreira.

## 4. Criar um testador

```bash
cd /opt/hubbia && deploy/criar-testador.sh ana
```

Opções: `--orcamento 0.25` (teto diário só desta pessoa) e `--chave sk-...` (chave própria). Nome em minúsculas, números
e hífen; `www`, `api`, `traefik`, `n8n` e `acervo` são reservados.

O script, em ordem: confere que o Traefik está de pé, que a rede e o Postgres do hubbia existem e que o testador é novo
→ cria banco e usuário só dele → escreve `deploy/testadores/ana/backend.env` (permissão 600) → monta a imagem do backend
→ faz o build do frontend (uma vez só; os próximos reaproveitam) → gera a senha, o `nginx.conf` e o `docker-compose.yml`
com as labels → roda migrations e `seed --vazio` → sobe `hubbia-ana` e espera o backend responder → confere de novo
traefik e n8n. No fim mostra **usuário e senha uma vez só**. Mande por um canal privado.

Se falhar no meio, ele para e diz onde. O que já criou fica criado; veja "Remover" para limpar e rodar de novo.

## 5. Métricas, feedbacks e backup

Uso de todos os testadores num CSV (só números, nunca texto; a métrica do teste é "ainda usa depois de 2 semanas?"):

```bash
deploy/metricas.sh > metricas.csv
```

Feedbacks novos de todos (`--marcar` marca como lidos os que imprimiu):

```bash
deploy/feedbacks.sh --marcar
```

Backup diário de cada banco `hubbia_*` em `/var/backups/hubbia/`, guardado por **no máximo 7 dias** (o que a política
promete):

```bash
(crontab -l 2>/dev/null; echo '17 4 * * * /opt/hubbia/deploy/backup.sh >> /var/log/hubbia-backup.log 2>&1') | crontab -
```

Toda noite, depois de copiar, o `backup.sh` **restaura cada dump num banco descartável** (`restauro_teste`, apagado no
fim) e confere que ele volta com tabelas: backup que não restaura se descobre no dia seguinte, não no dia em que
precisar. Se qualquer coisa falhar (dump, restauração, cópia externa), ele deixa o arquivo
`/var/backups/hubbia/FALHOU`, e o `metricas.sh` e o `feedbacks.sh` abrem com **"!!! BACKUP FALHOU"**. O arquivo some
sozinho no próximo backup que der certo. Quando aparecer: `tail -50 /var/log/hubbia-backup.log`, corrija e rode
`deploy/backup.sh` na mão para ver ficar verde.

**Cópia fora da VPS** (backup na mesma máquina não protege de perder a VPS): instale e configure o
[rclone](https://rclone.org) com o destino que escolher e ponha em `deploy/.env` `BACKUP_REMOTO=<remoto>:<pasta>`. O
`backup.sh` usa `rclone sync` (espelho): o que passa de 7 dias aqui some lá também, como a política promete. Duas
condições antes de ligar: (1) o destino precisa entrar na tabela "Quem mais tem acesso" da política de privacidade;
(2) snapshot automático do provedor guarda mais de 7 dias, então não serve sem ajustar a política. Sem
`BACKUP_REMOTO`, o log avisa "sem cópia fora da VPS" todo dia.

Restaurar um banco de verdade:

```bash
docker exec -i hubbia-db pg_restore -U hub -d hubbia_ana --clean --if-exists < /var/backups/hubbia/hubbia_ana-2026-12-01.dump
```

**Retenção do texto das chamadas de IA:** o prompt de cada chamada (que tem o que a pessoa escreveu) fica em
`tick_execucoes` por 30 dias (`RETENCAO_TEXTO_EXECUCOES_DIAS`); depois o backend apaga o texto sozinho, uma vez por
dia, e mantém só custo, tokens, duração e erro.

## 6. Atualizar o código de todos

```bash
cd /opt/hubbia && git pull && deploy/atualizar.sh
```

Monta a imagem e o build novos, roda as migrations de cada banco e recria **só** os containers `api` dos projetos
`hubbia-*`. O nginx de cada um passa a servir o build novo sozinho (a pasta é a mesma). Também compila o site
(`site/` + política), recria só o `hubbia-site` e, se a API pública existir, roda as migrations dela e a recria.
Confere traefik e n8n no fim.

## 7. Remover um testador

Faça um último backup se a pessoa pode querer os dados (a política dá até 30 dias depois do fim do teste).

```bash
docker compose -p hubbia-ana -f deploy/testadores/ana/docker-compose.yml down
```

```bash
docker exec hubbia-db psql -U hub -d postgres -c 'DROP DATABASE "hubbia_ana"' -c 'DROP ROLE "hubbia_ana"'
```

```bash
rm -rf deploy/testadores/ana
```

O `down` usa `-p hubbia-ana`: confira o nome antes de apertar Enter, para nunca derrubar outro projeto.

## 8. Site público e lista de espera (uma vez)

```bash
cd /opt/hubbia && deploy/criar-publico.sh          # banco hubbia_publico, backend.env com segredo novo, container
deploy/atualizar.sh                                 # compila o site e recria o hubbia-site já apontando para o build
```

- O `backend.env` (chave, senha do banco, `PUBLICO_SEGREDO`) fica em `deploy/publico/`, fora do git, só o root lê.
- O backup diário já pega o `hubbia_publico` (passa por todo banco `hubbia_*`).
- Ver a lista: `docker exec hubbia-db psql -U hub -d hubbia_publico -c "select email, idioma, consentiu_em from lista_espera order by id"`.
- Quantos vieram de cada divulgação: `docker exec hubbia-db psql -U hub -d hubbia_publico -c "select coalesce(origem, 'sem marca') as origem, count(*) from lista_espera group by 1 order by 2 desc"`.
- Alguém pediu para sair: `... -c "delete from lista_espera where lower(email) = lower('x@y.com')"`.
- A demo gasta no máximo `ORCAMENTO_PUBLICO_USD` por dia (0,30), somando todos os visitantes.

## Problemas comuns

| Sintoma | Onde olhar |
|---|---|
| 404 do Traefik no subdomínio | `docker ps` mostra `hubbia-ana-web`? Labels: `docker inspect hubbia-ana-web`; o Traefik vê a rede `hubbia`? |
| Pede senha e depois 502 nas chamadas | `docker logs hubbia-ana-api` (backend caiu? `.env` errado?) |
| Certificado não sai | DNS ainda não aponta para a VPS (`dig +short ana.hubbia.ia.br`); logs do Traefik (só ler, nunca reiniciar sem o chefe) |
| "Não consegui usar o modelo de IA" no painel | chave da OpenAI inválida, sem saldo ou acima do limite mensal |
| "O orçamento de IA de hoje acabou" | o teto diário daquele testador bateu; volta amanhã (ou `--orcamento` maior ao recriar) |
| Backend não sobe com erro de `AGENTES_ATIVOS` ou `ORCAMENTO_DIARIO_POR_AGENTE` | valor errado no `backend.env` dele (de propósito: o backend recusa subir) |
