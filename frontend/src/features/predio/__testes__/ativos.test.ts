import { describe, expect, it } from 'vitest'
import { AGENTES, INICIAIS } from '../agentes'
import { agenteLigado, chaveDosLigados, especialidadeLigada, idLigado, ligadosNoPredio, mostrarControlesDoTick, type Ligados } from '../ativos'
import { agentesDoEdificio, criarEdificio, passoEdificio, type VagasPorAndar } from '../edificio'
import { chaveDasVagas, lerAmpliadas, lerVagas, vagasPadrao } from '../vagas'
import type { Status } from '../sim'

// Produto de teste: o backend liga só alguns agentes (AGENTES_ATIVOS, GET /agentes/ativos). No prédio, desligado não
// aparece, não volta pela disposição salva, não entra no catálogo. E o hubbia completo (`null`) não pode mudar nada.

const SO_PAUTA: Ligados = ligadosNoPredio({ especialidades: ['pauta'], modo_produto: true })
const livre6 = Array(6).fill(null)

describe('quem está ligado (ativos.ts)', () => {
  it('sem resposta do backend, ou fora do modo produto, vale todos (inclusive os conceitos)', () => {
    expect(ligadosNoPredio(undefined)).toBeNull()
    expect(ligadosNoPredio({ especialidades: ['financeiro', 'agenda', 'saude', 'norte', 'infra', 'pauta', 'safra'], modo_produto: false })).toBeNull()
    expect(AGENTES.every((a) => agenteLigado(a, null))).toBe(true)
    expect(especialidadeLigada('infra', null)).toBe(true)
  })

  it('modo produto: só quem a lista traz; conceito (sem backend) fica de fora', () => {
    expect(AGENTES.filter((a) => agenteLigado(a, SO_PAUTA)).map((a) => a.id)).toEqual(['pauta'])
    expect(idLigado('lume', SO_PAUTA)).toBe(false)
    expect(idLigado('ninguem', null)).toBe(false)
    expect(especialidadeLigada('infra', SO_PAUTA)).toBe(false)
    expect(especialidadeLigada('norte', SO_PAUTA)).toBe(false)
    expect(especialidadeLigada('pauta', SO_PAUTA)).toBe(true)
  })

  it('a chave do efeito é estável (não depende da ordem nem do Set novo a cada render)', () => {
    expect(chaveDosLigados(null)).toBe('todos')
    expect(chaveDosLigados(new Set(['pauta', 'agenda']))).toBe(chaveDosLigados(new Set(['agenda', 'pauta'])))
  })
})

describe('vagas padrão com a lista de ligados', () => {
  it('padrão "todos" é idêntico ao de sempre', () => {
    expect(vagasPadrao(null)).toEqual(vagasPadrao())
    expect(vagasPadrao()).toEqual({ 0: ['cifra', 'vita', 'agenda', 'norte', 'motriz', 'pauta'], 1: ['safra', null, null, null, null, null] })
    expect(lerVagas(null, null)).toEqual(lerVagas(null))
  })

  it('só a Pauta: ela na primeira sala do térreo (a do lado da recepção), todo o resto vaga para contratar', () => {
    expect(vagasPadrao(SO_PAUTA)).toEqual({ 0: ['pauta', null, null, null, null, null], 1: livre6 })
    expect(lerVagas(null, SO_PAUTA)).toEqual(vagasPadrao(SO_PAUTA))
  })

  it('Safra ligado continua no 2º andar; os ligados do térreo entram na ordem de fábrica', () => {
    const v = vagasPadrao(new Set(['norte', 'pauta', 'safra']))
    expect(v[0]).toEqual(['norte', 'pauta', null, null, null, null])
    expect(v[1]).toEqual(['safra', null, null, null, null, null])
  })

  it('o modo produto guarda a disposição em outra chave (não apaga a arrumação do hubbia completo no mesmo navegador)', () => {
    expect(chaveDasVagas(null)).toBe('hubbia:predio:vagas')
    expect(chaveDasVagas(SO_PAUTA)).not.toBe(chaveDasVagas(null))
  })
})

describe('disposição salva com agentes desligados', () => {
  it('v2: desligado vira vaga livre, no lugar (sem embaralhar quem ficou)', () => {
    const salvo = JSON.stringify({ versao: 2, andares: { 0: ['cifra', 'vita', 'agenda', 'norte', 'motriz', 'pauta'], 1: ['safra', 'lume', null, null, null, null] } })
    expect(lerVagas(salvo, SO_PAUTA)).toEqual({ 0: [null, null, null, null, null, 'pauta'], 1: livre6 })
    // e sem a lista, a mesma disposição volta inteira
    expect(Object.values(lerVagas(salvo)).flat().filter(Boolean)).toHaveLength(8)
  })

  it('v1 (só o térreo) e a sobra de térreo longo também passam pelo filtro', () => {
    const antigo = JSON.stringify(['cifra', 'vita', 'agenda', 'norte', 'motriz', 'pauta', 'lume', 'lar'])
    expect(lerVagas(antigo, SO_PAUTA)).toEqual({ 0: [null, null, null, null, null, 'pauta'], 1: livre6 })
  })

  it('ampliação de agente desligado some; a da copa e a de quem está ligado ficam', () => {
    const salvo = JSON.stringify({
      versao: 2,
      andares: { 0: ['cifra', null, null, null, 'pauta', null], 1: livre6 },
      ampliadas: { 0: { 2: 'cifra', 5: 'pauta' } },
    })
    const todos = lerVagas(salvo)
    const so = lerVagas(salvo, SO_PAUTA)
    expect(Object.values(lerAmpliadas(salvo, todos)[0])).toEqual(expect.arrayContaining(['cifra']))
    const amp = lerAmpliadas(salvo, so, SO_PAUTA)[0]
    expect(Object.values(amp)).not.toContain('cifra')
    // a da Pauta só fica se a geometria permitir; o que importa aqui é a Cifra nunca voltar pela ampliação
    expect(Object.values(amp).every((d) => d === 'pauta' || d === 'copa')).toBe(true)
  })
})

describe('quem anda no prédio', () => {
  function rodar(vagas: VagasPorAndar, ms: number): Set<string> {
    const ed = criarEdificio(vagas, 0, { aoMudarVagas: () => {}, status: (): Status => 'ocioso' })
    const vistos = new Set<string>()
    for (let t = 50; t <= ms; t += 50) {
      passoEdificio(ed, t, 50)
      for (const a of agentesDoEdificio(ed)) vistos.add(a.id)
    }
    return vistos
  }

  it('só a Pauta ligada: ninguém mais aparece em nenhum andar (nem no elevador) por 5 min de simulação', () => {
    expect([...rodar(vagasPadrao(SO_PAUTA), 5 * 60_000)]).toEqual(['pauta'])
  })

  it('todos ligados: os 7 de fábrica, como sempre', () => {
    expect([...rodar(vagasPadrao(), 1000)].sort()).toEqual([...INICIAIS].sort())
  })
})

describe('controles do tick (avançar e auto)', () => {
  it('só no hubbia completo, e só depois de saber quem está ligado', () => {
    expect(mostrarControlesDoTick(true, null)).toBe(true)
    expect(mostrarControlesDoTick(true, new Set(['pauta']))).toBe(false)
    expect(mostrarControlesDoTick(false, null)).toBe(false)
  })
})
