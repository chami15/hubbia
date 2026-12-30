# Landing e lista de espera (hubbia.ia.br)

O que é, onde mora e por que é assim. Deploy: `docs/deploy-vps.md` seção 8.

## Peças

| Peça | Onde | Faz |
|---|---|---|
| Página | `site/` (Vite, TypeScript, sem React) | PT em `/`, EN em `/en/`. O HTML sai pronto do build (`src/pagina.ts` + `src/conteudo.ts`): bom para o Google e abre rápido |
| API pública | `backend/` com `MODO_PUBLICO=true` | Só `POST /publico/lista-espera`, `POST /publico/demo` e `/health`. Resto do app nem é montado |
| Banco | `hubbia_publico` (migrations 027 e 029) | `lista_espera` (e-mail, idioma, versão da política, quando consentiu, origem) e `publico_usos` (hash do IP, 24 h) |
| Servidor | `deploy/site/` (nginx) e `deploy/publico/` | nginx serve o build e repassa `/api/` para `hubbia-publico-api` |

## Decisões (e o que foi descartado)

- **Texto:** todo em `site/src/conteudo.ts`, as duas línguas lado a lado. O teste reprova travessão e emoji (pedido do
  chefe) e PT/EN com seções diferentes. Ícones são Lucide (licença ISC em `site/LICENSE-lucide.txt`), embutidos.
- **Fonte:** General Sans (Fontshare, licença livre), servida daqui. Nada de Google Fonts: zero pedido a terceiros.
- **Vídeo:** o prédio de verdade com dados simulados, gravado quadro a quadro (`site/scripts/gravar-video.mjs` e
  `montar-video.sh`; o Chromium sem placa de vídeo desenha a 2 quadros por segundo, gravação direta saía picotada).
  Só toca em tela larga, sem "reduzir movimento" e sem economia de dados; no resto fica o poster. 23 s a 1,5x, com os
  agentes ociosos (são os que circulam pelo prédio) e 22 s de aquecimento: a primeira versão, a 2,5x com todos
  trabalhando, saía parada (o chefe viu "tela estática"). Mais rápido que 1,5x cansa a vista.
- **LGPD:** caixa de consentimento desmarcada, obrigatória. Grava a versão da política (`VERSAO_POLITICA`, testada contra
  a data no topo de `docs/politica-de-privacidade.md`). IP nunca ao lado do e-mail: só um HMAC com chave e data,
  apagado em 24 h. Texto da demo não é gravado (`organizar_lote(..., guardar_texto=False)`: custo vai para
  `tick_execucoes` sem o prompt). Double opt-in fica para quando houver envio de e-mail.
- **Origem do inscrito:** todo link de divulgação leva `?utm_source=` (`google`, `x`, `linkedin`) e a lista grava só esse
  nome. Sem cookie e sem a tag do Google Ads: a política promete não ter rastreador de terceiros e a CSP bloqueia. O
  preço é o Google não otimizar por inscrição. Clique do Google sem `utm_source` conta como `google` pelo `gclid`, que
  não é enviado nem guardado. Origem estranha vira vazio e nunca barra a inscrição.
- **E-mail:** só letras, números e `. _ % + -`, um @, nome antes e domínio com final depois; cada erro tem aviso próprio,
  já ao sair do campo. A regra existe no site e no backend, e os testes dos dois leem `site/src/__testes__/emails.json`.
  Apóstrofo e acento são válidos na RFC, mas recusados de propósito (decisão do chefe). Isso é higiene da lista: contra
  SQL injection quem protege é o parâmetro da query.
- **Demo:** 3 por dia por visitante, 30 s entre tentativas, 40 a 600 caracteres, teto global diário pelo orçamento normal
  (`ORCAMENTO_DIARIO_USD` do container), campo-armadilha contra robô. Falhou a IA: a tentativa volta para o visitante.
  Usa um escritório de exemplo fixo (`resolvers/publico.py::TAREFAS_DEMO`, o mesmo que a página mostra; teste garante).
- **Equipe:** foto de cada agente é o busto pixel do próprio app (`site/scripts/gerar-retratos.mjs`, rode com o Vite do
  `frontend/` em :5182). Cartão mostra nome, papel e uma linha; "Quem é" (a personalidade do prédio,
  `predio/personalidade.ts`) e "O que faz" ficam em `<details>` fechados.
- **Demo com cara de app:** chapa escura, moldura em degraus e amarelo da Pauta, para quem testar reconhecer o painel
  depois. O escritório de exemplo é o próprio quadro de frentes, e o resultado aparece dentro da tarefa para onde foi
  (antes era uma lista ao lado que confundia). O texto some da caixa depois de enviado; se der erro, fica.
- **Abuso:** nginx limita `/api/` a 20 por minuto por visitante (último IP do X-Forwarded-For), o backend trava a demo
  por visitante e no total, a lista tem teto geral por hora, e o texto da demo é marcado como dado não confiável no
  prompt, sem caracteres invisíveis e com a saída da IA conferida (`backend/tests/test_publico.py::TestAtaques`).
- **Sem Traefik novo:** o `/api/` passa pelo nginx do site, como nos testadores. Nenhum label, nenhum risco ao certificado.

## Rodar local

```bash
cd backend && MODO_PUBLICO=true PUBLICO_SEGREDO=local uvicorn main:app --port 8001   # banco: o de dev serve
cd site && npm install && npm run dev                                                  # :5173, /api -> :8001
npm test && npm run build
```

Logo e ícones: `site/scripts/icones.py` (gera também o favicon do app). Imagens de prévia: `site/scripts/gerar-og.mjs`.
