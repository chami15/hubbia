// Grava o vídeo de fundo da landing: o prédio do hubbia com TODOS os agentes, dados 100 por cento simulados (nada de
// conta real aparece). Uso, com o Vite do frontend rodando (cd frontend && npx vite --port 5182):
//
//   node site/scripts/gravar-video.mjs [pasta_de_quadros]      # depois: site/scripts/montar-video.sh
//
// Por que quadro a quadro com o relógio falso do Playwright, e não a gravação de vídeo dele: o Chromium sem placa de
// vídeo desenha o prédio a ~2 quadros por segundo, e o vídeo saía picotado. Com o relógio parado, cada quadro avança
// exatamente 1/FPS de segundo do mundo e é fotografado com calma: o resultado é liso, seja qual for a máquina.
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'

const require = createRequire(import.meta.url)
const { chromium } = (() => {
  try { return require('playwright') } catch { return require('playwright-core') }
})()

const URL_APP = process.env.URL_APP ?? 'http://localhost:5182/'
const API = process.env.API ?? 'http://localhost:8000'
const SAIDA = process.argv[2] ?? 'quadros'
const FPS = 12
const SEGUNDOS = Number(process.env.SEGUNDOS ?? 23)
const TOTAL = Math.round(FPS * SEGUNDOS)
// Agentes saem do elevador e chegam às salas antes de gravar. 22 s: com menos, os primeiros 7 s de vídeo saíam parados.
const AQUECIMENTO_MS = 22000
// Tempo do mundo por segundo de vídeo. Cada agente troca de atividade a cada 30 a 120 s: em 14 s a 2,5x quase
// ninguém saía do lugar e o vídeo parecia uma foto. 30 s a 1,5x, com quase todos à toa (é quando circulam entre
// sala, copa e recepção), dá movimento sem deixar ninguém tonto (pedido do chefe: "meio termo").
const ACELERACAO = 1.5

const agente = (id, nome, especialidade, cor, mesa, estado) => ({
  id, nome, tipo: id === 1 ? 'chefe' : 'colaborador', especialidade, estado, mesa, avatar_config: { cor, rosto: '' }, ativo: true,
})
const AGENTES = [
  agente(1, 'Chefe', 'chefe', '#ffffff', null, 'idle'),
  agente(2, 'Cifra', 'financeiro', '#16a34a', 1, 'idle'),
  agente(3, 'Agenda', 'agenda', '#2563eb', 2, 'idle'),
  agente(4, 'Vita', 'saude', '#f97316', 3, 'idle'),
  agente(5, 'Norte', 'norte', '#0891b2', 4, 'idle'),
  agente(6, 'Motriz', 'infra', '#a855f7', null, 'executando'),
  agente(7, 'Pauta', 'pauta', '#eab308', 5, 'idle'),
  agente(8, 'Safra', 'safra', '#84cc16', 6, 'idle'),
]
const MOCK = {
  'GET /agentes': AGENTES,
  'GET /agentes/ativos': { especialidades: AGENTES.map((a) => a.especialidade), modo_produto: false },
  'GET /agentes/relacionamentos': [],
  'GET /mensagens': [],
  'GET /tick/atual': { tick: 42, data_mundo: '2027-01-04T10:30:00', relogio: { hora: 10, minuto: 30 } },
  'GET /tick/orcamento': { global_esgotado: false, agentes_esgotados: [] },
}

mkdirSync(SAIDA, { recursive: true })
const navegador = await chromium.launch()
const page = await navegador.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 })
await page.addInitScript(() => localStorage.setItem('hubbia:tutorial:visto', '1'))
page.on('pageerror', (e) => console.error('erro na página:', e.message))
page.on('console', (m) => m.type() === 'error' && console.error('console:', m.text()))
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }
await page.route(`${API}/**`, (r) => {
  const req = r.request()
  if (req.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors })
  const chave = `${req.method()} ${new URL(req.url()).pathname}`
  const corpo = chave in MOCK ? MOCK[chave] : { detail: 'mock' }
  return r.fulfill({ status: chave in MOCK ? 200 : 404, contentType: 'application/json', headers: cors, body: JSON.stringify(corpo) })
})
await page.clock.install({ time: new Date('2027-01-04T13:30:00Z') })
await page.goto(URL_APP, { waitUntil: 'domcontentloaded' })
await page.waitForTimeout(4000) // módulos do Vite e fontes (tempo real; o relógio do mundo continua parado)
// Só o prédio: a interface por cima (botões, painéis) não entra no vídeo.
if (!process.env.COM_INTERFACE) await page.addStyleTag({ content: 'body * { visibility: hidden !important } canvas { visibility: visible !important }' })
await page.clock.runFor(AQUECIMENTO_MS)
const tela = process.env.COM_INTERFACE ? page : page.locator('canvas').first() // só o prédio, sem a moldura da tela
const total = TOTAL
for (let i = 0; i < total; i++) {
  await page.clock.runFor(Math.round((1000 / FPS) * ACELERACAO))
  await tela.screenshot({ path: `${SAIDA}/q${String(i).padStart(4, '0')}.png` })
  if (i % 24 === 0) console.log(`quadro ${i}/${total}`)
}
await navegador.close()
console.log(`pronto: ${total} quadros em ${SAIDA}`)
