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

describe('ajustes do chefe (30/12)', () => {
  it('mostra PT e EN, com o idioma atual marcado (não só o outro)', () => {
    expect(paginas.pt).toMatch(/<span aria-current="true" lang="pt-BR">PT<\/span><a href="\/en\/"/)
    expect(paginas.en).toMatch(/<a href="\/"[^>]*>PT<\/a><span aria-current="true" lang="en">EN<\/span>/)
  })
  it('cada agente tem foto, resumo e os dois "dropdowns" fechados', () => {
    for (const [idioma, html] of Object.entries(paginas)) {
      const c = CONTEUDO[idioma as 'pt' | 'en']
      for (const a of c.equipe.agentes) expect(html, a.nome).toContain(`src="/equipe/${a.agente}.png"`)
      expect((html.match(/<details><summary>/g) ?? []).length).toBe(c.equipe.agentes.length * 2 + c.faq.itens.length)
      expect(html).not.toMatch(/<details open/)
    }
  })
  it('o teste não tem mais a lista lateral: o escritório de exemplo é o próprio quadro de frentes', () => {
    expect(paginas.pt).not.toContain('class="escritorio"')
    expect(paginas.pt).toContain('data-tarefa="Consertar o carro"')
    expect(paginas.en).toContain('data-frente="personal"')
  })
  it('rodapé com contato, links e política', () => {
    for (const html of Object.values(paginas)) {
      const rodape = html.slice(html.indexOf('<footer'))
      expect(rodape).toContain('mailto:tosslabdev@gmail.com')
      expect(rodape).toContain('https://github.com/chami15/hubbia')
      expect(rodape).toMatch(/href="\/(privacidade|privacy)"/)
    }
  })
})

describe('regressão: cartões da equipe com alturas diferentes', () => {
  // Resumo de uma linha (Agenda, Safra) deixava o cartão mais baixo que os vizinhos. Os resumos têm o mesmo fôlego
  // e o CSS reserva duas linhas: nenhum pode ser curto demais nem passar de duas linhas no cartão.
  it('todo resumo tem entre 60 e 95 caracteres', () => {
    for (const idioma of ['pt', 'en'] as const)
      for (const a of CONTEUDO[idioma].equipe.agentes)
        expect(a.resumo.length, `${idioma} ${a.nome}: ${a.resumo}`).toBeGreaterThanOrEqual(60)
  })
  it('nenhum resumo passa de 95 caracteres', () => {
    for (const idioma of ['pt', 'en'] as const)
      for (const a of CONTEUDO[idioma].equipe.agentes) expect(a.resumo.length, `${idioma} ${a.nome}`).toBeLessThanOrEqual(95)
  })
})
