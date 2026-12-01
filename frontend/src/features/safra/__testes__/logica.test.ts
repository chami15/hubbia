import { describe, expect, it } from 'vitest'
import { barrasDasFaturas, blocos, lerValor, mesCurto, pct, reais, tituloDoVeredito } from '../logica'
import type { Fatura } from '../../../types/safra'

describe('dinheiro na tela', () => {
  it.each([
    [1400, 'R$ 1.400,00'], ['62.50', 'R$ 62,50'], [1234567.891, 'R$ 1.234.567,89'], [0.5, 'R$ 0,50'], [-43.56, '-R$ 43,56'],
    [null, '—'],
  ])('reais(%s) = %s', (v, texto) => expect(reais(v as never)).toBe(texto))

  it('percentual sem casas inúteis e com vírgula', () => {
    expect([pct(20), pct('20.00'), pct('6.5'), pct(13.65)]).toEqual(['20%', '20%', '6,5%', '13,65%'])
  })
})

describe('o que o chefe digita', () => {
  it.each([
    ['1.234,56', '1234.56'], ['1234,5', '1234.50'], ['62.5', '62.50'], ['250', '250.00'], ['R$ 2.850', '2850.00'],
    ['1.234', '1234.00'], ['1.234.567,8', '1234567.80'], ['  45 ', '45.00'],
  ])('lerValor(%s) = %s', (texto, valor) => expect(lerValor(texto)).toBe(valor))

  it.each(['', 'abc', '12,345', '-5', '1,2,3'])('recusa %j', (texto) => expect(lerValor(texto)).toBeNull())
})

describe('faturas em barras', () => {
  const f = (mes: string, fatura: number, acima = false): Fatura => ({ mes, fatura, itens: [], acima_do_teto: acima, limite_livre: 0 })

  it('escala comum com o teto, e a linha do teto na altura certa', () => {
    const { barras, linhaDoTeto } = barrasDasFaturas([f('2026-11-01', 250), f('2026-12-01', 550, true)], 500)
    // escala = 550 × 1,1 = 605
    expect(barras.map((b) => [b.rotulo, b.altura, b.acima])).toEqual([['nov/26', 41, false], ['dez/26', 91, true]])
    expect(linhaDoTeto).toBe(83)
  })

  it('sem teto e sem fatura não divide por zero', () => {
    const { barras, linhaDoTeto } = barrasDasFaturas([f('2026-11-01', 0)], null)
    expect(barras[0].altura).toBe(0)
    expect(linhaDoTeto).toBeNull()
  })
})

describe('veredito em uma linha', () => {
  it('cada forma', () => {
    expect(tituloDoVeredito({ forma: 'credito', parcelas: 4, valor_parcela: '62.50' })).toBe('Crédito em 4x de R$ 62,50')
    expect(tituloDoVeredito({ forma: 'credito', parcelas: 1, valor_parcela: 45 })).toBe('Crédito à vista (1x): R$ 45,00')
    expect(tituloDoVeredito({ forma: 'pix', parcelas: 1, valor_parcela: '2600.00' })).toBe('Pix ou débito: R$ 2.600,00')
    expect(tituloDoVeredito({ forma: 'juntar', parcelas: null, valor_parcela: null })).toBe('Melhor juntar antes')
  })
})

describe('outros', () => {
  it('mês curto', () => expect(mesCurto('2027-01-01')).toBe('jan/27'))
  it('blocos da reserva', () => {
    expect(blocos(6000, 12000, 10).filter(Boolean)).toHaveLength(5)
    expect(blocos(20000, 12000, 10).filter(Boolean)).toHaveLength(10)
    expect(blocos(100, 0, 10).filter(Boolean)).toHaveLength(0)
  })
})
