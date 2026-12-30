// Gera as imagens de prévia (og-pt.jpg e og-en.jpg, 1200x630) que aparecem quando alguém cola o link no X, LinkedIn,
// WhatsApp. Usa o poster do vídeo, a logo e o título da própria página (src/conteudo.ts não é lido aqui de propósito:
// é texto curto e o script roda sem compilar TypeScript). Rodar de novo quando o título ou o poster mudarem:
//   node site/scripts/gerar-og.mjs
import { createRequire } from 'node:module'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const require = createRequire(import.meta.url)
const { chromium } = (() => { try { return require('playwright') } catch { return require('playwright-core') } })()
const pub = resolve(dirname(fileURLToPath(import.meta.url)), '../public')
const url = (p) => pathToFileURL(resolve(pub, p)).href
const TITULOS = {
  pt: ['Sua equipe de IA, num escritório', 'que você vê funcionando.'],
  en: ['Your AI team, in an office', 'you can watch at work.'],
}
const b = await chromium.launch()
const p = await b.newPage({ viewport: { width: 1200, height: 630 } })
for (const [idioma, [l1, l2]] of Object.entries(TITULOS)) {
  // Arquivo de verdade, não setContent: página em about:blank não pode carregar imagem e fonte do disco.
  const html = join(mkdtempSync(join(tmpdir(), 'og-')), 'og.html')
  writeFileSync(html, `<!doctype html><style>
    @font-face { font-family: G; src: url('${url('fontes/general-sans-600.woff2')}'); font-weight: 600 }
    body { margin: 0; width: 1200px; height: 630px; position: relative; overflow: hidden; font-family: G, sans-serif; color: #fff }
    .f { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; image-rendering: pixelated }
    .v { position: absolute; inset: 0; background: linear-gradient(90deg, rgb(8 9 12 / .92) 0%, rgb(8 9 12 / .7) 60%, rgb(8 9 12 / .45) 100%) }
    .c { position: absolute; left: 72px; top: 0; bottom: 0; display: flex; flex-direction: column; justify-content: center; gap: 36px }
    .m { display: flex; align-items: center; gap: 16px; font-size: 40px; font-weight: 600; letter-spacing: -.02em }
    .m img { width: 56px; height: 56px; image-rendering: pixelated }
    h1 { margin: 0; font-size: 64px; line-height: 1.1; font-weight: 600; letter-spacing: -.02em }
    .d { font-size: 26px; color: #5eead4 }
  </style><img class="f" src="${url('midia/escritorio.webp')}"><div class="v"></div>
  <div class="c"><div class="m"><img src="${url('favicon.svg')}">hubbia</div><h1>${l1}<br>${l2}</h1><div class="d">hubbia.ia.br</div></div>`)
  await p.goto(pathToFileURL(html).href, { waitUntil: 'load' })
  await p.evaluate(() => document.fonts.ready)
  await p.screenshot({ path: resolve(pub, `og-${idioma}.jpg`), type: 'jpeg', quality: 86 })
}
await b.close()
console.log('og-pt.jpg e og-en.jpg gerados')
