import { describe, expect, it } from 'vitest'
import { codigoDaResposta, deveTocarVideo, erroDoEmail, escapar, estadoDoTexto, formatarPrazo, mensagemDoErro, origemDaVisita } from '../logica.ts'
import EMAILS from './emails.json'
import { CODIGOS, MENSAGENS } from '../mensagens.ts'

describe('erroDoEmail (emails.json é a mesma tabela do teste do backend)', () => {
  it.each(EMAILS as [string, string | null][])('%s: %s', (email, codigo) => expect(erroDoEmail(email)).toBe(codigo))
})

describe('origemDaVisita', () => {
  it.each([
    ['?utm_source=google', 'google'], ['?utm_source=Google&gclid=abc123', 'google'], ['?utm_source=x', 'x'],
    ['?gclid=abc123', 'google'], ['?gbraid=abc', 'google'], ['', null], ['?utm_source=', null],
    ['?utm_source=%3Cscript%3E', null], [`?utm_source=${'a'.repeat(41)}`, null],
  ] as [string, string | null][])('%s: %s', (busca, origem) => expect(origemDaVisita(busca)).toBe(origem))
})

describe('estadoDoTexto (limites iguais aos do backend: 40 a 600)', () => {
  it('vazio, curto, ok e longo', () => {
    expect(estadoDoTexto('   ')).toBe('vazio')
    expect(estadoDoTexto('x'.repeat(39))).toBe('curto')
    expect(estadoDoTexto('x'.repeat(40))).toBe('ok')
    expect(estadoDoTexto('x'.repeat(600))).toBe('ok')
    expect(estadoDoTexto('x'.repeat(601))).toBe('longo')
  })
  it('espaço nas pontas não conta', () => expect(estadoDoTexto(`  ${'x'.repeat(39)}  `)).toBe('curto'))
})

describe('mensagens de erro', () => {
  it('todo erro de e-mail tem frase própria', () => {
    for (const [, c] of EMAILS as [string, string | null][]) if (c) expect(CODIGOS).toContain(c)
  })
  it('todo código que o backend devolve tem frase nas duas línguas', () => {
    for (const idioma of ['pt', 'en'] as const) for (const c of CODIGOS) expect(MENSAGENS[idioma][c], `${idioma}/${c}`).toBeTruthy()
  })
  it('código desconhecido não vira texto cru na tela', () => {
    expect(mensagemDoErro('KeyError: x', 'pt')).toBe(MENSAGENS.pt.generico)
    expect(mensagemDoErro(undefined, 'en')).toBe(MENSAGENS.en.generico)
  })
  it('lê o código do FastAPI e trata a lista de validação do pydantic', () => {
    expect(codigoDaResposta(429, { detail: 'espere' })).toBe('espere')
    expect(codigoDaResposta(422, { detail: [{ loc: ['body', 'email'] }] })).toBe('generico')
    expect(codigoDaResposta(429, null)).toBe('muitas_tentativas')
  })
})

describe('deveTocarVideo', () => {
  const base = { reduzMovimento: false, economizaDados: false, largura: 1280 }
  it('toca sozinho em tela grande sem restrição', () => expect(deveTocarVideo(base)).toBe('tocar'))
  it('nem carrega com economia de dados ou no celular', () => {
    expect(deveTocarVideo({ ...base, economizaDados: true })).toBe('nao')
    expect(deveTocarVideo({ ...base, largura: 390 })).toBe('nao')
  })
})

describe('regressão: vídeo nunca aparecia com "reduzir movimento" ligado', () => {
  // No Windows, "Efeitos de animação" desligado (comum, para deixar o PC leve) liga o reduzir movimento: o chefe via
  // o topo parado e sem botão. Quem pediu menos movimento não recebe vídeo tocando sozinho, mas pode dar play.
  it('oferece o play em vez de esconder', () => {
    expect(deveTocarVideo({ reduzMovimento: true, economizaDados: false, largura: 1440 })).toBe('oferecer')
  })
})

describe('formatarPrazo e escapar', () => {
  it('formata a data nas duas línguas e devolve o que não entende', () => {
    expect(formatarPrazo('2027-01-08', 'pt')).toMatch(/8 de jan/)
    expect(formatarPrazo('2027-01-08', 'en')).toMatch(/Jan 8/)
    expect(formatarPrazo('sexta', 'pt')).toBe('sexta')
  })
  it('texto da IA ou do visitante nunca vira HTML', () => {
    expect(escapar('<img src=x onerror=alert(1)>')).toBe('&lt;img src=x onerror=alert(1)&gt;')
  })
})
