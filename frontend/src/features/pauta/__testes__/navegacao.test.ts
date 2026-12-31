import { describe, expect, it } from 'vitest'
import { INICIO, acaoDoEnter, anterior, aprenderOculos, atual, conheceOculos, irPara, nomeDaPagina, porPrateleira, rotuloOrganizar, voltar } from '../navegacao'

describe('trilha', () => {
  it('uma coisa leva a outra e cada volta desfaz um passo só, até o início', () => {
    const t = irPara(irPara(INICIO, { tipo: 'area', id: 2 }), { tipo: 'tarefa', id: 9 })
    expect(atual(t)).toEqual({ tipo: 'tarefa', id: 9 })
    expect(anterior(t)).toMatchObject({ tipo: 'area', id: 2 })
    expect(atual(voltar(t))).toMatchObject({ tipo: 'area', id: 2 })
    expect(atual(voltar(voltar(t)))).toMatchObject({ tipo: 'inicio' })
    expect(voltar(INICIO)).toBe(INICIO)
    expect(anterior(INICIO)).toBeUndefined()
  })
  it('abrir a página que já está aberta não empilha; outra tarefa, sim', () => {
    const t = irPara(INICIO, { tipo: 'tarefa', id: 1 })
    expect(irPara(t, { tipo: 'tarefa', id: 1 })).toBe(t)
    expect(irPara(t, { tipo: 'tarefa', id: 2 })).toHaveLength(3)
  })
  it('guarda onde a lista estava rolada para a volta', () => {
    const t = irPara(irPara(INICIO, { tipo: 'todas' }), { tipo: 'tarefa', id: 1 }, 340)
    expect(atual(voltar(t)).rolagem).toBe(340)
  })
  it('o botão de voltar diz para onde vai', () => {
    const frentes = [{ id: 2, nome: 'faculdade' }]
    expect(nomeDaPagina({ tipo: 'inicio' }, frentes)).toBe('início')
    expect(nomeDaPagina({ tipo: 'area', id: 2 }, frentes)).toBe('Faculdade')
    expect(nomeDaPagina({ tipo: 'area', id: 3 }, frentes)).toBe('Área')
    expect(nomeDaPagina({ tipo: 'tarefa', id: 3 }, frentes)).toBe('voltar')
  })
})

describe('o Enter na caixa', () => {
  const e = (extra = {}) => ({ key: 'Enter', ctrlKey: false, metaKey: false, shiftKey: false, isComposing: false, ...extra })
  it('guarda; com Ctrl ou Cmd organiza; com Shift pula linha', () => {
    expect(acaoDoEnter(e(), true)).toBe('guardar')
    expect(acaoDoEnter(e({ ctrlKey: true }), true)).toBe('organizar')
    expect(acaoDoEnter(e({ metaKey: true }), true)).toBe('organizar')
    expect(acaoDoEnter(e({ shiftKey: true }), true)).toBeNull()
  })
  it('no celular pula linha: lá não existe Shift+Enter', () => {
    expect(acaoDoEnter(e(), false)).toBeNull()
    expect(acaoDoEnter(e({ ctrlKey: true }), false)).toBe('organizar')
  })
  it('confirmar acento ou ideograma não envia, nem outra tecla', () => {
    expect(acaoDoEnter(e({ isComposing: true }), true)).toBeNull()
    expect(acaoDoEnter(e({ key: 'a', ctrlKey: true }), true)).toBeNull()
  })
  it('o botão diz quantos textos vão nessa', () => {
    expect(rotuloOrganizar(0, true)).toBe('organizar')
    expect(rotuloOrganizar(2, false)).toBe('organizar 2')
    expect(rotuloOrganizar(2, true)).toBe('organizar 3')
  })
})

describe('prateleira', () => {
  it('divide igual e nunca passa do máximo', () => {
    expect([1, 4, 6, 7, 8, 12, 13, 15].map((n) => porPrateleira(n, 6))).toEqual([1, 4, 6, 4, 4, 6, 5, 5])
    expect([4, 5, 12].map((n) => porPrateleira(n, 4))).toEqual([4, 3, 4])
    expect(porPrateleira(0, 6)).toBe(1)
  })
})

describe('dica dos óculos', () => {
  it('some depois do primeiro clique; armazenamento que lança não quebra a tela', () => {
    const mapa = new Map<string, string>()
    const arm = { getItem: (k: string) => mapa.get(k) ?? null, setItem: (k: string, v: string) => void mapa.set(k, v) }
    expect(conheceOculos(arm)).toBe(false)
    aprenderOculos(arm)
    expect(conheceOculos(arm)).toBe(true)
    const quebrado = { getItem: () => { throw new Error('x') }, setItem: () => { throw new Error('x') } }
    expect(conheceOculos(quebrado)).toBe(false)
    expect(() => aprenderOculos(quebrado)).not.toThrow()
  })
})
