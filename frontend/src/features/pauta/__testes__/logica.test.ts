import { describe, expect, it } from 'vitest'
import { agrupar, dataLocal, filtrar, motivoParaNaoApagar, moverFrente, nomeDaFrente, notasSoltas, prazoEmPalavras, problemaNoNomeDaFrente, resumoDaRodada, resumoUrgente } from '../logica'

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

describe('a lista de tarefas', () => {
  const t = (titulo: string, prazo: string | null, extra = {}) => ({ titulo, prazo, status: 'aberta' as const, frente_id: 1, ...extra })

  it('separa por data, sem grupo vazio, e tira as terminadas da frente', () => {
    const { grupos, terminadas } = agrupar(
      [t('velha', '2026-11-10'), t('de hoje', '2026-11-11'), t('em 7', '2026-11-18'), t('em 8', '2026-11-19'), t('solta', null), { ...t('pronta', '2026-11-01'), status: 'feita' as const }],
      HOJE,
    )
    expect(grupos.map((g) => [g.titulo, g.tarefas.map((x) => x.titulo)])).toEqual([
      ['Atrasadas', ['velha']], ['Hoje', ['de hoje']], ['Próximos 7 dias', ['em 7']], ['Mais para frente', ['em 8']], ['Sem data', ['solta']],
    ])
    expect(terminadas.map((x) => x.titulo)).toEqual(['pronta'])
  })

  it('filtra por área e busca sem ligar para acento nem maiúscula', () => {
    const lista = [t('Relatório da Dona Sônia', null), t('Dentista', null, { frente_id: 2 })]
    expect(filtrar(lista, null, 'sonia').map((x) => x.titulo)).toEqual(['Relatório da Dona Sônia'])
    expect(filtrar(lista, 2, '').map((x) => x.titulo)).toEqual(['Dentista'])
    expect(filtrar(lista, 2, 'sonia')).toEqual([])
    expect(filtrar(lista, null, '  ')).toHaveLength(2)
  })

  it('o que tem pressa, em uma frase; exemplo e concluída não contam', () => {
    expect(resumoUrgente([t('a', '2026-11-10'), t('b', '2026-11-11'), t('c', '2026-11-11'), t('d', '2026-11-12')], HOJE)).toBe('1 atrasada e 2 para hoje')
    expect(resumoUrgente([t('a', '2026-11-08'), t('b', '2026-11-09')], HOJE)).toBe('2 atrasadas')
    expect(resumoUrgente([t('b', '2026-11-11')], HOJE)).toBe('1 para hoje')
    expect(resumoUrgente([t('ex', '2026-11-01', { exemplo: true }), t('ok', '2026-11-01', { status: 'feita' }), t('s', null)], HOJE)).toBeNull()
  })

  it('nome da área com maiúscula', () => expect(nomeDaFrente('faculdade')).toBe('Faculdade'))
})

describe('regressão: exemplo vencia no meio das tarefas da pessoa', () => {
  // no teste de uso, dias depois, "Apresentação de resultados" (exemplo) aparecia "venceu há 2 dias" em vermelho
  it('exemplo nunca entra nos grupos por data', () => {
    const { grupos, exemplos } = agrupar([{ titulo: 'exemplo', prazo: '2026-11-01', status: 'aberta', frente_id: 1, exemplo: true }], HOJE)
    expect(grupos).toEqual([])
    expect(exemplos).toHaveLength(1)
  })
})

describe('regressão: detalhe escrito sumia da tarefa', () => {
  // "trocar o vestido M da dona Sonia" virava "Trocar o vestido"; o resto só aparecia num bloco fechado no fim
  it('mostra o que o título e o resumo não dizem, na ordem em que foi escrito, sem o despejo inteiro', () => {
    const t = (id: number, texto: string, status = 'organizada') => ({ id, texto, status })
    const textos = [t(5, 'paga 100 segunda'), t(4, 'resumido'), t(3, 'trocar vestido!'), t(2, 'trocar o vestido M da Sonia'), t(1, 'tudo junto', 'duplicada')]
    expect(notasSoltas(textos, [{ fontes: [4] }], 'Trocar vestido').map((x) => x.id)).toEqual([2, 5])
  })
})

describe('resumoDaRodada', () => {
  const nada = { perguntas: 0, duplicados: 0, falhas: 0 }
  it('conta o que foi criado e o que juntou', () => {
    expect(resumoDaRodada({ ...nada, destinos: [{ nova: true }, { nova: true }, { nova: false }] })).toBe('2 tarefas novas, juntei 1 coisa em tarefa que já existia.')
    expect(resumoDaRodada({ ...nada, destinos: [{ nova: false }] })).toBe('Juntei 1 coisa em tarefa que já existia.')
  })
  it('só dúvida, ou nada feito, é dito e não silenciado', () => {
    expect(resumoDaRodada({ ...nada, perguntas: 2, destinos: [] })).toBe('Preciso de uma resposta sua:')
    expect(resumoDaRodada(nada)).toBe('Nada novo para organizar.')
  })
})

describe('editar áreas', () => {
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
    expect(problemaNoNomeDaFrente(' TRABALHO ', frentes)).toBe('Já existe uma área chamada “trabalho”.')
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
