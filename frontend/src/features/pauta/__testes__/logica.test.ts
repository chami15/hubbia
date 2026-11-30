import { describe, expect, it } from 'vitest'
import { blocos, dataLocal, motivoParaNaoApagar, moverFrente, nomeDaFrente, prazoEmPalavras, problemaNoNomeDaFrente, resumoDaRodada, voltar } from '../logica'

const HOJE = new Date(2026, 10, 11, 22, 30) // 11/11, 22h30: de noite, onde o fuso costuma errar

describe('prazoEmPalavras', () => {
  it.each([
    ['2026-11-08', 'venceu há 3 dias', 'vencido'],
    ['2026-11-10', 'venceu ontem', 'vencido'],
    ['2026-11-11', 'vence hoje', 'perto'],
    ['2026-11-12', 'amanhã', 'perto'],
    ['2026-11-13', 'em 2 dias', 'perto'],
    ['2026-11-18', 'em 7 dias', 'normal'],
    ['2026-12-20', '20/12', 'normal'],
  ])('%s -> %s', (prazo, texto, tom) => {
    expect(prazoEmPalavras(prazo, HOJE)).toEqual({ texto, tom })
  })
  it('sem prazo, nada', () => expect(prazoEmPalavras(null, HOJE)).toBeNull())
  it('a data é a do calendário, não meia-noite UTC (que no Brasil é o dia anterior)', () => {
    expect(dataLocal('2026-11-20').getDate()).toBe(20)
  })
})

describe('blocos', () => {
  it('proporcional, com ao menos um aceso se algo foi feito', () => {
    expect(blocos(0, 5).filter(Boolean)).toHaveLength(0)
    expect(blocos(1, 30).filter(Boolean)).toHaveLength(1)
    expect(blocos(5, 10).filter(Boolean)).toHaveLength(4)
    expect(blocos(10, 10).filter(Boolean)).toHaveLength(8)
  })
  it('sem item, tudo apagado', () => expect(blocos(0, 0).every((b) => !b)).toBe(true))
})

describe('navegação', () => {
  it('tarefa volta para a lista da frente dela; o resto volta para as frentes', () => {
    expect(voltar({ tipo: 'tarefa', frenteId: 2, tarefaId: 9 })).toEqual({ tipo: 'frente', frenteId: 2 })
    expect(voltar({ tipo: 'frente', frenteId: 2 })).toEqual({ tipo: 'frentes' })
    expect(voltar({ tipo: 'revisao' })).toEqual({ tipo: 'frentes' })
  })
  it('nome da frente com maiúscula', () => expect(nomeDaFrente('faculdade')).toBe('Faculdade'))
})

describe('resumoDaRodada', () => {
  it('fala o que aconteceu em poucas palavras', () => {
    expect(resumoDaRodada({ lidos: 4, organizados: 2, perguntas: 1, duplicados: 1, falhas: 0, contexto: { tarefas: 1 } })).toBe(
      '2 organizados · 1 pergunta · 1 repetido · contexto de 1 tarefa',
    )
  })
  it('nada feito é dito, não silenciado', () => {
    expect(resumoDaRodada({ lidos: 0, organizados: 0, perguntas: 0, duplicados: 0, falhas: 0 })).toBe('Nada novo para organizar.')
  })
})

describe('editar frentes', () => {
  const frentes = [
    { id: 1, nome: 'trabalho' },
    { id: 2, nome: 'Saúde' },
  ]
  it('nome vazio, só pontuação ou longo demais', () => {
    expect(problemaNoNomeDaFrente('   ', frentes)).toMatch(/vazio/)
    expect(problemaNoNomeDaFrente('!!!', frentes)).toMatch(/letra ou número/)
    expect(problemaNoNomeDaFrente('x'.repeat(41), frentes)).toMatch(/40/)
    expect(problemaNoNomeDaFrente('x'.repeat(40), frentes)).toBeNull()
  })
  it('repetido sem diferenciar maiúscula, acento ou espaço (igual ao backend)', () => {
    expect(problemaNoNomeDaFrente(' TRABALHO ', frentes)).toBe('Já existe uma frente chamada “trabalho”.')
    expect(problemaNoNomeDaFrente('saude', frentes)).toMatch(/Saúde/)
    expect(problemaNoNomeDaFrente('Casa', frentes)).toBeNull()
  })
  it('renomear a própria frente (só a maiúscula) pode', () => {
    expect(problemaNoNomeDaFrente('Trabalho', frentes, 1)).toBeNull()
    expect(problemaNoNomeDaFrente('Trabalho', frentes, 2)).not.toBeNull()
  })
  it('mover manda a lista inteira e para nas pontas', () => {
    expect(moverFrente([1, 2, 3], 2, -1)).toEqual([2, 1, 3])
    expect(moverFrente([1, 2, 3], 2, 1)).toEqual([1, 3, 2])
    expect(moverFrente([1, 2, 3], 1, -1)).toBeNull()
    expect(moverFrente([1, 2, 3], 3, 1)).toBeNull()
    expect(moverFrente([1, 2, 3], 9, 1)).toBeNull()
  })
  it('apagar: com tarefa aberta ou se for a última, diz o porquê', () => {
    expect(motivoParaNaoApagar({ abertas: 0 }, 3)).toBeNull()
    expect(motivoParaNaoApagar({ abertas: 1 }, 3)).toBe('Tem 1 tarefa aberta: mova antes de apagar.')
    expect(motivoParaNaoApagar({ abertas: 2 }, 3)).toBe('Tem 2 tarefas abertas: mova antes de apagar.')
    expect(motivoParaNaoApagar({ abertas: 0 }, 1)).toMatch(/pelo menos uma/)
  })
})
