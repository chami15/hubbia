import { describe, expect, it } from 'vitest'
import { criarControleMovimento, movimentoReduzido } from '../movimento'

describe('regressão: o canvas do prédio ignorava prefers-reduced-motion', () => {
  // O que acontecia: o CSS global e o elevador respeitavam "reduzir movimento", mas o laço do canvas
  // (mundo.ts) nunca lia a preferência — regra de CSS não alcança canvas, então os agentes se moviam
  // sem parar justamente para quem pediu menos movimento. A decisão do quadro mora em movimento.ts
  // (puro, como trocaDeAndar.ts); o mundo só lê o matchMedia e obedece.
  it('sem a preferência, a simulação avança e o tempo visual é o real', () => {
    const controle = criarControleMovimento()
    expect(controle.quadro(false, 1000)).toEqual({ avancar: true, tVisual: 1000 })
    expect(controle.quadro(false, 1016)).toEqual({ avancar: true, tVisual: 1016 })
  })

  it('com a preferência, a simulação não avança e o quadro fica congelado', () => {
    const controle = criarControleMovimento()
    controle.quadro(false, 1000)
    expect(controle.quadro(true, 1016)).toEqual({ avancar: false, tVisual: 1000 })
    expect(controle.quadro(true, 5000)).toEqual({ avancar: false, tVisual: 1000 })
    expect(controle.tempoVisual()).toBe(1000)
  })

  it('desligar a preferência retoma o movimento do tempo real', () => {
    const controle = criarControleMovimento()
    controle.quadro(false, 1000)
    controle.quadro(true, 2000)
    expect(controle.quadro(false, 3000)).toEqual({ avancar: true, tVisual: 3000 })
  })

  it('movimentoReduzido lê a consulta certa e aguenta navegador sem matchMedia', () => {
    const consultas: string[] = []
    const consultar = (q: string) => {
      consultas.push(q)
      return { matches: true }
    }
    expect(movimentoReduzido(consultar)).toBe(true)
    expect(consultas).toEqual(['(prefers-reduced-motion: reduce)'])
    expect(movimentoReduzido(() => undefined)).toBe(false)
  })
})
