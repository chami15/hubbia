// Gera as "fotos de currículo" da equipe (site/public/equipe/<id>.png): o MESMO busto em pixel art que o app usa
// (RetratoAgente.tsx), saído da mesma aparência que anda no prédio. Assim o site e o app nunca mostram rostos
// diferentes. Uso, com o Vite do frontend rodando (cd frontend && npx vite --port 5182):
//   node site/scripts/gerar-retratos.mjs
import { createRequire } from 'node:module'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const { chromium } = (() => { try { return require('playwright') } catch { return require('playwright-core') } })()
const URL_APP = process.env.URL_APP ?? 'http://localhost:5182/'
const IDS = ['pauta', 'agenda', 'cifra', 'safra', 'vita', 'norte']
const destino = resolve(dirname(fileURLToPath(import.meta.url)), '../public/equipe')
mkdirSync(destino, { recursive: true })

const b = await chromium.launch()
const p = await b.newPage()
await p.goto(URL_APP, { waitUntil: 'domcontentloaded' })
const fotos = await p.evaluate(async (ids) => {
  const art = await import('/src/features/predio/habblaud/art/index.ts')
  const { AGENTES } = await import('/src/features/predio/agentes.ts')
  const saida = {}
  for (const id of ids) {
    const a = AGENTES.find((x) => x.id === id)
    saida[id] = art.avatarCanvas(a.seed, { look: a.look, parts: a.parts, scale: 12 }).toDataURL('image/png')
  }
  return saida
}, IDS)
for (const [id, url] of Object.entries(fotos)) writeFileSync(resolve(destino, `${id}.png`), Buffer.from(url.split(',')[1], 'base64'))
await b.close()
console.log(`retratos em ${destino}: ${Object.keys(fotos).join(', ')}`)
