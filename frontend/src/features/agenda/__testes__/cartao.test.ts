import { describe, expect, it } from 'vitest'
import { cartaoNaTela, intervaloEmTexto, lerMomento } from '../cartao'

describe('cartão da Agenda montado do payload', () => {
  it('criar: verbo, título, dia da semana e horário', () => {
    expect(cartaoNaTela({ acao: 'criar', titulo: 'Jantar', inicio_iso: '2026-12-04T19:00:00-03:00', fim_iso: '2026-12-04T21:00:00-03:00' })).toEqual({
      verbo: 'Criar evento',
      titulo: 'Jantar',
      quando: 'sex, 04/12 · 19:00–21:00',
      destrutivo: false,
    })
  })

  it('mover mostra de onde sai e para onde vai', () => {
    const c = cartaoNaTela({
      acao: 'mover', titulo: 'Dentista',
      inicio_iso: '2026-12-04T09:00:00-03:00', fim_iso: '2026-12-04T10:00:00-03:00',
      de_inicio_iso: '2026-12-03T09:00:00-03:00', de_fim_iso: '2026-12-03T10:00:00-03:00',
    })
    expect(c.verbo).toBe('Mover evento')
    expect(c.antes).toBe('qui, 03/12 · 09:00–10:00')
    expect(c.quando).toBe('sex, 04/12 · 09:00–10:00')
  })

  it('cancelar é destrutivo', () => {
    const c = cartaoNaTela({ acao: 'cancelar', titulo: 'Dentista', inicio_iso: '2026-12-03T09:00:00-03:00', fim_iso: '2026-12-03T10:00:00-03:00' })
    expect(c).toMatchObject({ verbo: 'Cancelar evento', destrutivo: true })
    expect(c.antes).toBeUndefined()
  })

  it('a hora é a escrita no ISO, não a do fuso da máquina', () => {
    // 23h em São Paulo é 02h UTC do dia seguinte: o cartão mostra 23h do dia 31
    expect(intervaloEmTexto('2026-12-31T23:00:00-03:00', '2026-12-31T23:30:00-03:00')).toBe('qui, 31/12 · 23:00–23:30')
    expect(intervaloEmTexto('2026-12-05T20:00:00Z', '2026-12-05T21:00:00Z')).toBe('sáb, 05/12 · 20:00–21:00')
  })

  it('atravessa a meia-noite, dia inteiro e ISO irreconhecível', () => {
    expect(intervaloEmTexto('2026-12-05T22:00:00-03:00', '2026-12-06T01:00:00-03:00')).toBe('sáb, 05/12 22:00 → dom, 06/12 01:00')
    expect(intervaloEmTexto('2026-12-05', '2026-12-06')).toBe('sáb, 05/12 · dia inteiro')
    expect(intervaloEmTexto('sábado', '2026-12-06')).toBe('sábado → 2026-12-06')
    expect(lerMomento('lixo')).toBeNull()
  })
})
