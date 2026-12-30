// Landing do hubbia (hubbia.ia.br). Duas páginas (português em /, inglês em /en/) que nascem do MESMO molde
// (src/pagina.ts + src/conteudo.ts): index.html e en/index.html são só a porta de entrada que o Vite exige, e o
// plugin abaixo troca o conteúdo deles pela página pronta. Assim o HTML já chega montado (bom para o Google e para
// abrir rápido) e as duas línguas nunca ficam com seções diferentes.
//
// Em dev, /api vai para o backend em MODO_PUBLICO na porta 8001 (docs/landing.md).
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'
import { renderizar } from './src/pagina.ts'

function paginas(): Plugin {
  return {
    name: 'hubbia-paginas',
    transformIndexHtml: {
      order: 'pre',
      handler(_html, ctx) {
        return renderizar(ctx.path.startsWith('/en') ? 'en' : 'pt')
      },
    },
  }
}

export default defineConfig({
  plugins: [paginas()],
  build: {
    rollupOptions: { input: { pt: 'index.html', en: 'en/index.html' } },
  },
  server: {
    proxy: { '/api': { target: 'http://localhost:8001', rewrite: (p) => p.replace(/^\/api/, '') } },
  },
  test: { environment: 'node' },
})
