import { describe, expect, it } from 'vitest'
import { ligadosNoPredio } from '../ativos'
import { CORES_CONTRATA_SE, ESCALA_DO_TEXTO, TEXTO_CONTRATA_SE, VAGA_DE_SEMPRE, faixaContrataSe, textoSemNinguemParaAdicionar, vagaDoPredio } from '../contrataSe'
import { FURNITURE, TILE } from '../habblaud/art/api'
import { lugaresInalcancaveis, montarPredio } from '../predio'
import { VAGA, VAGA_CONTRATANDO } from '../salas'
import { ANDARES, TERREO } from '../andares'

// "Vaga para contratar" (modo produto, decisão do chefe 2026-11-30): mesa vazia + faixa CONTRATA-SE vermelha na diagonal.
// No hubbia completo a VAGA tem de continuar idêntica.

const SO_PAUTA = ligadosNoPredio({ especialidades: ['pauta'], modo_produto: true })
const SALA = { x: 160, y: 112, w: 14 * TILE, h: 8 * TILE }

describe('qual vaga o prédio usa', () => {
  it('hubbia completo: a VAGA de sempre, sem faixa, e o texto de sempre no catálogo', () => {
    expect(vagaDoPredio(null)).toBe(VAGA_DE_SEMPRE)
    expect(vagaDoPredio(null)).toEqual({ modelo: VAGA, contratando: false })
    expect(textoSemNinguemParaAdicionar(null)).toBe('Todos os agentes do catálogo já estão no prédio.')
    // montar sem a opção é o mesmo que montar com a de sempre (quem não passa nada não muda)
    const vagas = ['pauta', null, null, null, null, null]
    expect(montarPredio(vagas, TERREO)).toEqual(montarPredio(vagas, TERREO, {}, new Set(), VAGA_DE_SEMPRE))
    expect(montarPredio(vagas, TERREO).areas.filter((a) => a.livre).every((a) => a.modelo === VAGA && !a.contratando)).toBe(true)
  })

  it('modo produto: vaga para contratar, e o catálogo vazio diz "em breve"', () => {
    const v = vagaDoPredio(SO_PAUTA)
    expect(v.contratando).toBe(true)
    expect(v.modelo).toBe(VAGA_CONTRATANDO)
    expect(textoSemNinguemParaAdicionar(SO_PAUTA)).toBe('Em breve novos agentes.')
    const p = montarPredio(['pauta', null, null, null, null, null], TERREO, {}, new Set(), v)
    const livres = p.areas.filter((a) => a.livre)
    expect(livres).toHaveLength(5)
    expect(livres.every((a) => a.contratando && a.modelo === VAGA_CONTRATANDO)).toBe(true)
    expect(p.areas.find((a) => a.id === 'pauta')?.contratando).toBeUndefined()
  })
})

describe('a sala da vaga para contratar', () => {
  it('mesa vazia (com computador) e cadeira, só peças do catálogo, sem lugar para ninguém sentar', () => {
    const kinds = VAGA_CONTRATANDO.chao.map((m) => m.kind)
    expect(kinds).toEqual(expect.arrayContaining(['desk', 'office_chair']))
    expect(VAGA_CONTRATANDO.chao.every((m) => m.kind in FURNITURE && (!m.variant || FURNITURE[m.kind].variants?.includes(m.variant)))).toBe(true)
    expect(VAGA_CONTRATANDO.chao.find((m) => m.kind === 'desk')?.extra).toBe('tela')
    expect(VAGA_CONTRATANDO.lugares).toEqual([])
    // mesmo piso, parede e placa da VAGA: a diferença é só a mesa e a faixa
    expect([VAGA_CONTRATANDO.piso, VAGA_CONTRATANDO.parede, VAGA_CONTRATANDO.naParede]).toEqual([VAGA.piso, VAGA.parede, VAGA.naParede])
  })

  it('nenhum móvel nas colunas da porta (6–7), em cima ou embaixo', () => {
    for (const m of VAGA_CONTRATANDO.chao) {
      const w = FURNITURE[m.kind].footprint.w
      const cols = Array.from({ length: w }, (_, k) => m.lx + k)
      expect(cols.some((c) => c === 6 || c === 7), `${m.kind} em lx ${m.lx}`).toBe(false)
    }
  })

  it('o prédio do produto continua com todos os lugares alcançáveis, em cima e embaixo, nos dois andares', () => {
    const v = vagaDoPredio(SO_PAUTA)
    for (const andar of ANDARES) {
      for (let i = 0; i < andar.maxVagas; i++) {
        const vagas = Array<string | null>(andar.maxVagas).fill(null)
        vagas[i] = 'pauta'
        expect(lugaresInalcancaveis(montarPredio(vagas, andar, {}, new Set(), v))).toEqual([])
      }
    }
  })
})

describe('faixa CONTRATA-SE (geometria pura)', () => {
  const f = faixaContrataSe(SALA.x, SALA.y, SALA.w, SALA.h)

  it('diagonal 2:1 subindo da esquerda para a direita, contínua, coordenadas inteiras', () => {
    for (let k = 1; k < f.colunas.length; k++) {
      const [a, b] = [f.colunas[k - 1], f.colunas[k]]
      expect(b.x - a.x).toBe(1)
      expect(a.topo - b.topo).toBe(k % 2 === 0 ? 1 : 0)
    }
    expect(f.colunas.every((c) => Number.isInteger(c.x) && Number.isInteger(c.topo))).toBe(true)
    expect(f.colunas[0].topo - f.colunas[f.colunas.length - 1].topo).toBeGreaterThan(SALA.h / 2)
  })

  it('cabe inteira no piso da sala (com a sombra de 2 px)', () => {
    for (const c of f.colunas) {
      expect(c.x).toBeGreaterThanOrEqual(SALA.x)
      expect(c.x).toBeLessThan(SALA.x + SALA.w)
      expect(c.topo).toBeGreaterThanOrEqual(SALA.y)
      expect(c.topo + f.espessura + 2).toBeLessThanOrEqual(SALA.y + SALA.h)
    }
  })

  it('o texto é CONTRATA-SE, em escala inteira, e cada letra fica dentro do miolo da faixa (entre as listras)', () => {
    expect(f.letras.map((l) => l.ch).join('')).toBe(TEXTO_CONTRATA_SE)
    expect(Number.isInteger(ESCALA_DO_TEXTO) && ESCALA_DO_TEXTO >= 2).toBe(true)
    const topo = new Map(f.colunas.map((c) => [c.x, c.topo]))
    for (const l of f.letras) {
      for (let dx = 0; dx < 3 * ESCALA_DO_TEXTO; dx++) {
        const t = topo.get(l.x + dx)
        expect(t, `letra ${l.ch} fora da faixa`).toBeDefined()
        // listras em topo+3 e topo+espessura-4: a letra fica estritamente entre elas
        expect(l.y).toBeGreaterThan((t as number) + 3)
        expect(l.y + 5 * ESCALA_DO_TEXTO).toBeLessThanOrEqual((t as number) + f.espessura - 4)
      }
    }
    // letras sobem com a faixa (é diagonal, não um texto reto por cima)
    expect(f.letras[0].y).toBeGreaterThan(f.letras[f.letras.length - 1].y)
  })

  it('o vermelho é o mesmo de --danger (constante nomeada, um lugar só)', () => {
    expect(CORES_CONTRATA_SE.faixa).toBe('#ef4444')
  })
})
