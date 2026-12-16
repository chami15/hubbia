import { describe, expect, it } from 'vitest'
import { montarPredio, retanguloDaSala, areaEm } from '../../predio/predio'
import {
  PASSOS, acaoDoProximo, aoFazerAcao, aoMudarPainel, avancar, deveComecarSozinho, jaViu, marcarVisto, posicaoDaCaixa, recorte,
} from '../passos'

describe('passos do tutorial', () => {
  it('cinco passos, na ordem combinada, cada um ancorado por nome (nunca por posição)', () => {
    expect(PASSOS.map((p) => p.id)).toEqual(['sala', 'despejo', 'organizar', 'frentes', 'feedback'])
    expect(PASSOS[0].alvo).toEqual({ tipo: 'sala', agente: 'pauta' })
    expect(PASSOS.slice(1).map((p) => p.alvo)).toEqual(['despejo', 'organizar', 'frentes', 'feedback'].map((chave) => ({ tipo: 'elemento', chave })))
  })

  it('o primeiro avança quando o painel da Pauta abre', () => {
    expect(aoMudarPainel(0, false)).toBe(0)
    expect(aoMudarPainel(0, true)).toBe(1)
  })

  it('fechar o painel no meio volta para a sala; no passo do feedback não precisa do painel', () => {
    expect(aoMudarPainel(2, false)).toBe(0)
    expect(aoMudarPainel(3, true)).toBe(3)
    expect(aoMudarPainel(4, false)).toBe(4)
    expect(aoMudarPainel(null, true)).toBeNull()
  })

  it('próximo: abre o painel no primeiro, avança no meio, conclui no último', () => {
    expect(acaoDoProximo(0)).toBe('abrir-painel')
    expect(acaoDoProximo(2)).toBe('avancar')
    expect(acaoDoProximo(4)).toBe('concluir')
    expect(avancar(3)).toBe(4)
    expect(avancar(4)).toBeNull()
  })
})

describe('fazer o que o passo pede avança sozinho (pedido do chefe, 16/12)', () => {
  it('cada passo tem a sua ação; o da sala é abrir o painel (tratado por aoMudarPainel)', () => {
    expect(PASSOS.map((p) => p.acao)).toEqual(['abriu-pauta', 'guardou-texto', 'organizou', 'abriu-frente', 'abriu-feedback'])
  })

  it('a ação do passo atual avança para o próximo', () => {
    expect(aoFazerAcao(1, 'guardou-texto')).toEqual({ proximo: 2 })
    expect(aoFazerAcao(2, 'organizou')).toEqual({ proximo: 3 })
    expect(aoFazerAcao(3, 'abriu-frente')).toEqual({ proximo: 4 })
  })

  it('a ação do último passo conclui o tutorial', () => {
    expect(aoFazerAcao(4, 'abriu-feedback')).toEqual({ proximo: null })
  })

  it('ação de outro passo, ou com o tutorial fechado, não muda nada', () => {
    // ex.: no passo de despejar, abrir o feedback não pode pular dois passos nem concluir
    expect(aoFazerAcao(1, 'abriu-feedback')).toBeNull()
    expect(aoFazerAcao(3, 'guardou-texto')).toBeNull()
    expect(aoFazerAcao(null, 'guardou-texto')).toBeNull()
  })
})

describe('"já viu" no armazenamento', () => {
  it('grava e lê', () => {
    const mapa = new Map<string, string>()
    const arm = { getItem: (k: string) => mapa.get(k) ?? null, setItem: (k: string, v: string) => void mapa.set(k, v) }
    expect(jaViu(arm)).toBe(false)
    marcarVisto(arm)
    expect(jaViu(arm)).toBe(true)
  })
  it('armazenamento que lança (aba anônima) não quebra: conta como não viu', () => {
    const explode = { getItem: () => { throw new Error('bloqueado') }, setItem: () => { throw new Error('bloqueado') } }
    expect(jaViu(explode)).toBe(false)
    expect(() => marcarVisto(explode)).not.toThrow()
    expect(jaViu(undefined)).toBe(false)
  })
  it('começa sozinho só no modo produto, pronto e para quem não viu', () => {
    expect(deveComecarSozinho(true, true, false)).toBe(true)
    expect(deveComecarSozinho(false, true, false)).toBe(false)
    expect(deveComecarSozinho(true, false, false)).toBe(false)
    expect(deveComecarSozinho(true, true, true)).toBe(false)
  })
})

describe('geometria', () => {
  const tela = { w: 1000, h: 800 }
  it('recorte com folga, sem sair da tela', () => {
    expect(recorte({ x: 100, y: 100, w: 50, h: 20 }, tela)).toEqual({ x: 92, y: 92, w: 66, h: 36 })
    expect(recorte({ x: 2, y: 790, w: 50, h: 20 }, tela)).toEqual({ x: 0, y: 782, w: 60, h: 18 })
  })
  it('caixa embaixo se cabe, senão em cima, senão por cima do recorte; sem alvo, no centro', () => {
    const caixa = { w: 300, h: 120 }
    expect(posicaoDaCaixa({ x: 100, y: 100, w: 50, h: 20 }, caixa, tela)).toEqual({ x: 12, y: 132 })
    expect(posicaoDaCaixa({ x: 600, y: 700, w: 100, h: 60 }, caixa, tela)).toEqual({ x: 500, y: 568 })
    expect(posicaoDaCaixa({ x: 0, y: 50, w: 1000, h: 700 }, caixa, tela)).toEqual({ x: 350, y: 62 })
    expect(posicaoDaCaixa(null, caixa, tela)).toEqual({ x: 350, y: 340 })
  })
})

describe('sala no canvas', () => {
  it('o retângulo da sala é o mesmo recorte do clique (areaEm)', () => {
    const p = montarPredio(['pauta'])
    const r = retanguloDaSala(p, 'pauta')!
    expect(r).not.toBeNull()
    expect(areaEm(p, r.x + r.w / 2, r.y + r.h / 2)?.dono).toBe('pauta')
    expect(areaEm(p, r.x + 1, r.y + 1)?.dono).toBe('pauta')
    expect(retanguloDaSala(p, 'cifra')).toBeNull()
  })
})
