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

import { agentesDoEdificio, andarAtual, concluirDispensas, criarEdificio, dispensar } from '../edificio'

describe('regressão: dispensar com movimento reduzido travava em "indo embora"', () => {
  // A auditoria noturna achou: com a preferência ligada a simulação congela, então quem era
  // dispensado nunca chegava ao elevador — ficava "indo embora" para sempre e a sala nunca
  // desmontava. Com movimento reduzido a transição é instantânea: dispensou, saiu, vaga livre.
  it('dispensa conclui na hora, sem passo de simulação, e a vaga é liberada', () => {
    const salvas: unknown[] = []
    const ed = criarEdificio(
      { 0: ['cifra', 'vita', null, null, null, null], 1: [null, null, null, null, null, null] },
      0,
      { aoMudarVagas: (v) => salvas.push(v), status: () => 'trabalhando' },
    )
    dispensar(ed, 'cifra', 1000)
    expect(agentesDoEdificio(ed).find((a) => a.id === 'cifra')?.saindo).toBe(true)
    // nenhum passoEdificio: é o quadro congelado do movimento reduzido
    concluirDispensas(ed, 1000)
    expect(andarAtual(ed, 'cifra')).toBeUndefined()
    expect(agentesDoEdificio(ed).some((a) => a.id === 'cifra')).toBe(false)
    expect(salvas.at(-1)).toEqual({ 0: [null, 'vita', null, null, null, null], 1: [null, null, null, null, null, null] })
  })

  it('sem ninguém saindo, concluirDispensas não mexe em nada', () => {
    const ed = criarEdificio(
      { 0: ['cifra', null, null, null, null, null], 1: [null, null, null, null, null, null] },
      0,
      { aoMudarVagas: () => {}, status: () => 'trabalhando' },
    )
    concluirDispensas(ed, 1000)
    expect(andarAtual(ed, 'cifra')).toBe(0)
  })
})

import { adicionarNoAndar, concluirTransicoes, mudarDeAndar } from '../edificio'
import { visivel } from '../sim'

describe('regressão: contratar e trocar de andar com movimento reduzido travavam', () => {
  // Segunda rodada da auditoria noturna: a correção da dispensa não cobria os caminhos irmãos.
  // Com a simulação congelada, o recém-contratado nunca saía do elevador (obra nunca acabava) e
  // quem mudava de andar nunca embarcava. Com movimento reduzido, transição é instantânea.
  function edificioBase() {
    const salvas: unknown[] = []
    const ed = criarEdificio(
      { 0: ['cifra', 'vita', null, null, null, null], 1: [null, null, null, null, null, null] },
      0,
      { aoMudarVagas: (v) => salvas.push(v), status: () => 'trabalhando' },
    )
    return { ed, salvas }
  }

  it('contratado aparece na hora, sem passo de simulação', () => {
    const { ed } = edificioBase()
    expect(adicionarNoAndar(ed, 'lume', 0, 1000)).toBe(true)
    concluirTransicoes(ed, 1000)
    const lume = ed.andares.get(0)!.sim.agentes.find((a) => a.def.id === 'lume')!
    expect(lume.chegando).toBe(false)
    expect(visivel(lume, 1000)).toBe(true)
    expect(andarAtual(ed, 'lume')).toBe(0)
    expect(ed.andares.get(0)!.obras.size).toBe(0)
  })

  it('mudança de andar conclui na hora: sala nova pronta, antiga liberada', () => {
    const { ed, salvas } = edificioBase()
    expect(mudarDeAndar(ed, 'cifra', 1, 1000)).toBe(true)
    concluirTransicoes(ed, 1000)
    expect(andarAtual(ed, 'cifra')).toBe(1)
    const cifra = ed.andares.get(1)!.sim.agentes.find((a) => a.def.id === 'cifra')!
    expect(cifra.chegando).toBe(false)
    expect(visivel(cifra, 1000)).toBe(true)
    expect(salvas.at(-1)).toEqual({ 0: [null, 'vita', null, null, null, null], 1: ['cifra', null, null, null, null, null] })
  })
})

import { visitarNoEdificio, visitandoNoEdificio } from '../edificio'

describe('regressão: visita com movimento reduzido nunca virava balão', () => {
  // Terceira rodada da auditoria noturna (relato do Bernardo): com "reduzir movimento" ligado, a
  // mensagem entre agentes não virava balão e o visitante ficava "visitando" para sempre, recusando
  // novas visitas. Com movimento reduzido o balão sai na hora e a visita se encerra.
  function edificioBase() {
    return criarEdificio(
      { 0: ['cifra', 'vita', null, null, null, null], 1: ['pauta', null, null, null, null, null] },
      0,
      { aoMudarVagas: () => {}, status: () => 'trabalhando' },
    )
  }

  it('visita no mesmo andar: balão na hora, visita encerrada, aceita outra', () => {
    const ed = edificioBase()
    expect(visitarNoEdificio(ed, 'cifra', 'vita', ['oi vita'], 1000)).toBe(true)
    concluirTransicoes(ed, 1000)
    const cifra = ed.andares.get(0)!.sim.agentes.find((a) => a.def.id === 'cifra')!
    const vita = ed.andares.get(0)!.sim.agentes.find((a) => a.def.id === 'vita')!
    expect(cifra.fala?.linhas).toEqual(['oi vita'])
    expect(cifra.fala!.ate).toBeGreaterThan(1000)
    expect(visitandoNoEdificio(ed).size).toBe(0)
    expect(vita.recebendo).toBeUndefined()
    expect(visitarNoEdificio(ed, 'cifra', 'vita', ['de novo'], 2000)).toBe(true)
  })

  it('visita em outro andar: balão na hora sem viajar, visita encerrada, aceita outra', () => {
    const ed = edificioBase()
    expect(visitarNoEdificio(ed, 'cifra', 'pauta', ['oi pauta'], 1000)).toBe(true)
    concluirTransicoes(ed, 1000)
    const cifra = ed.andares.get(0)!.sim.agentes.find((a) => a.def.id === 'cifra')!
    expect(cifra.fala?.linhas).toEqual(['oi pauta'])
    expect(andarAtual(ed, 'cifra')).toBe(0)
    expect(visitandoNoEdificio(ed).size).toBe(0)
    expect(visitarNoEdificio(ed, 'cifra', 'pauta', ['de novo'], 2000)).toBe(true)
  })
})
