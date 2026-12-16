# Mapa de branches — experimentos a integrar

> **Nenhuma branch é definitiva.** A maioria são **testes separados** que o chefe e os agentes vão mudar e integrar aos poucos.
> Este mapa diz o que cada experimento **tem de bom para colher** e como integrar sem sofrimento.
>
> Fotografia de **2026-10-23**. Pode estar velha: **o git manda**. Para refazer em dois minutos:
>
> ```bash
> git fetch --all -q
> git for-each-ref --sort=-committerdate refs/remotes --format='%(committerdate:short) %(refname:short) %(subject)'
> git merge-base --is-ancestor <A> <B> && echo "A está dentro de B"
> git rev-list --left-right --count <A>...<B>      # commits só em A / só em B
> ```
>
> Mexeu numa branch ou criou uma? **Atualize este arquivo**: propósito, base e o que vale colher.

## Situação (2026-10-23): linha única

O backend da Sprint 2 entrou na `main` pelo [PR #3](https://github.com/chami15/hubbia/pull/3). A `feat/predio-pixel` (frontend principal, com tudo da linha isométrica menos o mundo isométrico) foi levada à `main` por PR. As linhas encerradas ficam só nas tags.

```
main ── backend (Sprint 0 e 2) + frontend com o prédio pixel + docs + suporte a IA        v0.4.0 → v0.5.0
 └─ claude/modest-wright-cmvki7 ── 3D (Sims) + Blender: laboratório, tag 3d/v0.1
```

| Branch | Decisão | Por quê |
|---|---|---|
| `main` | Linha única | back 140 ✓ · front 24 ✓ |
| `feat/historico-saude` | **Pronta, sem PR** (base `main`) | Aba "histórico" da Vita + `GET /saude/historico` + correção do arquivo com nome duplicado |
| `feat/relogio-do-mundo` | **Pronta, sem PR** (base `main`; inclui `docs/relogio-do-mundo`) | Sprint 2, Fase C: relógio do mundo, expediente e tick automático opt-in. Falta o chefe testar o "auto" |
| `feat/vida-do-predio` | **Pronta, sem PR** (base `feat/relogio-do-mundo`) | Sprint 2, Fase E: personalidade, ritmo calmo, descanso e sono individual, almoço, encontros com balão. Mergear **depois** da `feat/relogio-do-mundo` |
| `feat/relacoes` | **Pronta, sem PR** (base `feat/vida-do-predio`) | Ideias do 3D, fase 2: afinidade real exposta, duplas do almoço por afinidade, "se dá bem com" no painel. Mergear **depois** da `feat/vida-do-predio` |
| `feat/humor` | **Pronta, sem PR** (base `feat/relacoes`) | Ideias do 3D, fase 3: humor com motivo (painel, postura, pensamento ao selecionar). Mergear **depois** da `feat/relacoes` |
| `feat/autonomia` | **Pronta, sem PR** (base `feat/humor`) | Ideias do 3D, fase 4: extroversão real (`GET /agentes`) e humor guiam a escolha da pausa; traços em chips no painel. Mergear **depois** da `feat/humor` |
| `feat/pauta` | **Pauta pronta (P1 a P6), sem PR** (base `feat/autonomia`) | Agente Pauta (secretário pessoal), `docs/pauta-desenho.md`. Migrations 015 a 019, rotas `/pauta`, agente no seed; P2: organizar (botão e tick) e perguntas; P3: o que já se sabe de cada tarefa; P4: sugestão do próximo passo; P5: clarear a vista; P6: painel em pixel art e sala no prédio. Traz também o tratador de erro da OpenAI (todos os agentes). Traz também a correção da duração nula das chamadas que falham (todos os agentes). Mergear **depois** da `feat/autonomia` e rodar `python -m scripts.migrate && python -m scripts.seed` |
| `feat/andares` | **Pronta, sem PR** (base `feat/pauta`) | Prédio com andares: `docs/segundo-andar.md`. 2º andar vazio esperando o agente de investimentos; elevador de verdade entre andares; painel do elevador e portas na troca; salas ampliadas (agente ou copa) e mudança de agente de andar com obra. Mergear **depois** da `feat/pauta` |
| `feat/safra` | **Em construção, sem PR** (base `feat/andares`) | Safra, gerente do dinheiro no 2º andar: `docs/safra-desenho.md`. S1 a S6 feitas (backend, painel, sala no 2º andar e relatório do mês); falta só testar o relatório com a chave da OpenAI |
| `producao` | **O que roda em `hubbia.ia.br`. NÃO vai para a `main`** (criada em 16/12 a partir da `feat/produto-teste`, com a `main` mergeada) | Produto de teste (só a Pauta): `docs/produto-comercial.md` e `docs/deploy-vps.md`. Frentes da Pauta editáveis (migration 024), `AGENTES_ATIVOS` (modo produto: só a Pauta ligada, prédio com vagas para contratar), `CORS_ORIGINS`, `seed --vazio`, o kit da VPS (`deploy/`) e as melhorias da primeira rodada de feedback. Regras em "Linha do produto" abaixo |
| `claude/modest-wright-cmvki7` | **Mantida** como laboratório 3D | Peso: `.glb` de 16,7 MB no git, bundle de 2,2 MB. As ideias dela entram na próxima sprint (`docs/aproveitamento-the-sims.md`) |

Apagadas (o histórico segue nas tags): `claude/agents-hub-mvp-review-oh6zb0`, `feat/the-sims`, `frontend` (`v0.3.0`), `test/hubblaud` (`arquivo/hubblaud-prototipo`), `feat/backend-sprint-2`, `feat/predio-pixel`.

### Auditoria `frontend` → `feat/predio-pixel` (feita)

- **Removido, de propósito** (tudo do mundo isométrico): cena, maquete, editor de salas, catálogo de móveis, portas, salas em JSON, âncoras, sprites do Kenney e os 8 testes dessas peças.
- **Intacto:** os quatro painéis dos agentes, mensagens, configurações, sala de máquinas, toasts, som, `dry_run`, `api/`, `hooks/` e `types/`.
- **Contrato:** as 45 chamadas do frontend têm rota no backend. 3 rotas o frontend não usa (`/mensagens/caixa-de-entrada`, `/norte/projetos/{id}`, `PATCH .../status`).
- **Perda real corrigida:** `pensando` e `executando` viraram o mesmo "trabalhando"; corrigido com teste de regressão (`status.test.ts`).
- **Decisão do chefe:** os retratos antigos `frontend/public/agentes/*.png` **ficam** (podem servir depois).
- **RNF02 aplicado:** a sala de máquinas mostra só o orçamento agregado; a API `/infra/*` não devolve modelo, tokens nem custo por execução.

## Linha do produto (`producao`), decidido em 01/12/2026, branch renomeada em 16/12

A `main` é o projeto completo do chefe, com todos os agentes; a `producao` é o que vai para o domínio (`docs/produto-comercial.md`) e **não é mergeada na `main`**. O deploy na VPS (`docs/deploy-vps.md`) sempre sobe a `producao`. A antiga `feat/produto-teste` deu origem a ela e não recebe mais commits.

- **Da `main` para o produto:** merge da `main` na `producao` (nunca o contrário). Foi assim em 01/12 (histórico da Vita) e em 16/12 (correções do Muse, #19, #21 e #24; o CSS do elevador ficou com o nome da `main`, `elevador-estilos.css`).
- **Do produto para a `main`:** só por **cherry-pick** de commits de melhoria geral. Por isso essas melhorias entram em commits próprios e
  pequenos, sem misturar com o que é só do produto (modo produto, vaga CONTRATA-SE, `deploy/`). Backend e frontend em commits separados.
- Candidatos a cherry-pick (01/12), na ordem em que aplicam:
  | Commit | O quê | Depende de |
  |---|---|---|
  | `eeecad4` (backend) + `69044d1` (frontend) | Agenda: payload validado e cartão montado dele | nada |
  | `d2db4a0` | Cifra: só campos estruturados no prompt (prompt injection) | nada (o `backend/AGENTS.md` pode pedir ajuste de uma linha) |
  | `e241d5e` (backend) + `d9b125a` (frontend) | Pauta: frentes editáveis | nada |
  | `22ac374` | `AGENTES_ATIVOS` (padrão `todos`), `CORS_ORIGINS`, `seed --vazio`, `main.py::criar_app` | nada |
  | `c1556b7` (backend) + `92f69bb` (frontend) | orçamento por agente | `22ac374` (usa `utils/agentes_ativos.py` e o `criar_app`) |

  O frontend do prédio no modo produto (`d959b9a`, `b26fbf1`) e o `deploy/` são só do produto.

## Como integrar (diretrizes, não decisões)

1. **Backend primeiro.** (Feito: PR #3.) Vale para o que vier: o que não depende do visual chega à `main` antes.
2. **O "mundo" é a peça trocável.** Isométrico, 3D e pixel só diferem na tela do escritório; painéis, hooks, `api/` e `types/` são comuns. O prédio pixel expõe o mundo por um contrato pequeno
   (`criarMundo(hospedeiro, opcoes)` → `adicionar`, `dispensar`, `definirStatus`, `definirHora`, `selecionar`, `agentes`, `vagas`, `destruir`; `features/predio/mundo.ts`).
   **Sugestão:** se o 3D falar esse mesmo contrato, dá para alternar entre mundos sem reescrever `Escritorio.tsx`.
3. **Conflito prevê-se.** As linhas reescrevem `Escritorio.tsx`, `index.css` e `docs/guia-tecnico-frontend.md`. Quem integra lista o que cada lado tem e **espera o chefe escolher**.
4. **Passos pequenos**, cada um com a suíte verde (`pytest`, `npm test`, `npm run build`, `npm run lint`) e **os testes de regressão de cada linha preservados**.
5. **Binários grandes** (Blender, texturas): confira `.gitignore` e licença antes de levar a outra branch; o `.glb` de 16,7 MB pede Git LFS ou release.

## Tags de versão

Anotadas, em português, no estilo da `v0.1beta` (a primeira, backend testado). Convenção: `vX.Y.Z` marcos do projeto · `3d/vX.Y` experimento 3D · `arquivo/<nome>` ponta de uma linha encerrada (mantém o histórico acessível sem manter a branch).

| Tag | Commit | O que marca |
|---|---|---|
| `v0.1beta` | `9d7ef0a` | Primeira versão do backend testada (já publicada) |
| `v0.2.0` | `ce6b2f8` | Sprint 0 fechada: 4 agentes + motor de tick, 105 testes |
| `v0.2.1` | `544d29b` | `main` com os arquivos de suporte a IA |
| `v0.3.0` | `685625a` | Frontend isométrico completo + Sprint 2 parcial (Motriz, `tick_execucoes`) |
| `v0.4.0` | `75b82af` | Prédio pixel como frontend, com testes de regressão |
| `3d/v0.1` | `a2416c3` | Experimento 3D: modo simulação + modelos Blender |
| `arquivo/the-sims-3d` | `4559df6` | Ponta da `feat/the-sims` |
| `arquivo/mvp-review-frontend-inicial` | `e27340d` | Ponta da `claude/agents-hub-mvp-review` |
| `arquivo/hubblaud-prototipo` | `147695e` | Ponta da `test/hubblaud` |
| `v0.5.0` | `5161b26` | Linha única: prédio pixel + backend da Sprint 2 na `main` |

**Marco novo?** Crie a tag no commit certo (`git tag -a vX.Y.Z <sha> -m "o que muda e quantos testes passam"`), acrescente a linha aqui e em `scripts/criar-tags.sh`.

## Ações pendentes do chefe

Nenhuma. (`feat/predio-pixel` apagada e `v0.5.0` publicada em 2026-10-23.)

## Arquivos de suporte a agentes de IA (`AGENTS.md`, `CLAUDE.md`, `.claude/`)

Estão na `main`. Toda branch nova a partir dela os herda; as antigas recebem com `git merge origin/main`.
Específicos do prédio pixel: `frontend/AGENTS.md`, `frontend/src/features/predio/AGENTS.md`, `.claude/agents/predio-pixel.md`.
Uma linha de frontend nova (o 3D, por exemplo) precisa do **próprio** `frontend/AGENTS.md`, escrito por quem conhece aquele frontend, e dos **próprios** testes de regressão.
