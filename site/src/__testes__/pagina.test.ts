import { describe, expect, it } from 'vitest'
import { CONTEUDO } from '../conteudo.ts'
import { renderizar } from '../pagina.ts'

const paginas = { pt: renderizar('pt'), en: renderizar('en') }

describe('página nas duas línguas', () => {
  it('as duas têm as mesmas seções, na mesma ordem', () => {
    const secoes = (html: string) => [...html.matchAll(/<section class="([^"]+)"(?: id="([^"]+)")?/g)].map((m) => m[2] ?? m[1])
    expect(secoes(paginas.en)).toEqual(secoes(paginas.pt))
    expect(secoes(paginas.pt)).toEqual(['hero', 'equipe', 'teste', 'como', 'perguntas', 'final'])
  })
  it('título aprovado pelo chefe (opção A)', () => {
    expect(paginas.pt).toContain('<h1>Sua equipe de IA, num escritório que você vê funcionando.</h1>')
  })
  it('lang, canonical, hreflang e imagem de prévia certos em cada uma', () => {
    expect(paginas.pt).toContain('<html lang="pt-BR">')
    expect(paginas.en).toContain('<html lang="en">')
    expect(paginas.pt).toContain('<link rel="canonical" href="https://hubbia.ia.br/" />')
    expect(paginas.en).toContain('<link rel="canonical" href="https://hubbia.ia.br/en/" />')
    for (const html of Object.values(paginas)) {
      expect(html).toContain('hreflang="pt-BR" href="https://hubbia.ia.br/"')
      expect(html).toContain('hreflang="en" href="https://hubbia.ia.br/en/"')
      expect(html).toMatch(/og:image" content="https:\/\/hubbia\.ia\.br\/og-(pt|en)\.jpg"/)
    }
  })
})

describe('texto (pedido do chefe: sem travessão e sem emoji)', () => {
  const tudo = JSON.stringify(CONTEUDO)
  it('nenhum travessão', () => expect(tudo).not.toMatch(/[\u2014\u2013]/))
  it('nenhum emoji', () => expect(tudo).not.toMatch(/\p{Extended_Pictographic}/u))
})

describe('lista de espera (LGPD)', () => {
  it('a caixa de consentimento nasce desmarcada e aponta para a política certa', () => {
    for (const [idioma, html] of Object.entries(paginas)) {
      const caixas = [...html.matchAll(/<input type="checkbox" name="consentimento"[^>]*>/g)].map((m) => m[0])
      expect(caixas.length, idioma).toBe(2) // topo e final
      for (const c of caixas) expect(c).not.toContain('checked')
    }
    expect(paginas.pt).toContain('href="/privacidade"')
    expect(paginas.en).toContain('href="/privacy"')
  })
  it('todo formulário tem o campo-armadilha escondido dos leitores de tela', () => {
    for (const html of Object.values(paginas)) {
      expect((html.match(/name="site"/g) ?? []).length).toBe(3) // 2 listas + demo
      expect(html).toContain('class="armadilha" aria-hidden="true"')
    }
  })
})

describe('demo', () => {
  it('mostra o escritório de exemplo e o limite de tamanho do backend', () => {
    expect(paginas.pt).toContain('Consertar o carro')
    expect(paginas.en).toContain('Fix the car')
    expect(paginas.pt).toContain('maxlength="600"')
  })
})
