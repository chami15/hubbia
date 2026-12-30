# Landing e lista de espera (hubbia.ia.br)

O que é, onde mora e por que é assim. Deploy: `docs/deploy-vps.md` seção 8.

## Peças

| Peça | Onde | Faz |
|---|---|---|
| Página | `site/` (Vite, TypeScript, sem React) | PT em `/`, EN em `/en/`. O HTML sai pronto do build (`src/pagina.ts` + `src/conteudo.ts`): bom para o Google e abre rápido |
| API pública | `backend/` com `MODO_PUBLICO=true` | Só `POST /publico/lista-espera`, `POST /publico/demo` e `/health`. Resto do app nem é montado |
| Banco | `hubbia_publico` (migration 027) | `lista_espera` (e-mail, idioma, versão da política, quando consentiu) e `publico_usos` (hash do IP, 24 h) |
| Servidor | `deploy/site/` (nginx) e `deploy/publico/` | nginx serve o build e repassa `/api/` para `hubbia-publico-api` |

## Decisões (e o que foi descartado)

- **Texto:** todo em `site/src/conteudo.ts`, as duas línguas lado a lado. O teste reprova travessão e emoji (pedido do
  chefe) e PT/EN com seções diferentes. Ícones são Lucide (licença ISC em `site/LICENSE-lucide.txt`), embutidos.
- **Fonte:** General Sans (Fontshare, licença livre), servida daqui. Nada de Google Fonts: zero pedido a terceiros.
- **Vídeo:** o prédio de verdade com dados simulados, gravado quadro a quadro (`site/scripts/gravar-video.mjs` e
  `montar-video.sh`; o Chromium sem placa de vídeo desenha a 2 quadros por segundo, gravação direta saía picotada).
  Só toca em tela larga, sem "reduzir movimento" e sem economia de dados; no resto fica o poster.
- **LGPD:** caixa de consentimento desmarcada, obrigatória. Grava a versão da política (`VERSAO_POLITICA`, testada contra
  a data no topo de `docs/politica-de-privacidade.md`). IP nunca ao lado do e-mail: só um HMAC com chave e data,
  apagado em 24 h. Texto da demo não é gravado (`organizar_lote(..., guardar_texto=False)`: custo vai para
  `tick_execucoes` sem o prompt). Double opt-in fica para quando houver envio de e-mail.
- **Demo:** 3 por dia por visitante, 30 s entre tentativas, 40 a 600 caracteres, teto global diário pelo orçamento normal
  (`ORCAMENTO_DIARIO_USD` do container), campo-armadilha contra robô. Falhou a IA: a tentativa volta para o visitante.
  Usa um escritório de exemplo fixo (`resolvers/publico.py::TAREFAS_DEMO`, o mesmo que a página mostra; teste garante).
- **Sem Traefik novo:** o `/api/` passa pelo nginx do site, como nos testadores. Nenhum label, nenhum risco ao certificado.

## Rodar local

```bash
cd backend && MODO_PUBLICO=true PUBLICO_SEGREDO=local uvicorn main:app --port 8001   # banco: o de dev serve
cd site && npm install && npm run dev                                                  # :5173, /api -> :8001
npm test && npm run build
```

Logo e ícones: `site/scripts/icones.py` (gera também o favicon do app). Imagens de prévia: `site/scripts/gerar-og.mjs`.
