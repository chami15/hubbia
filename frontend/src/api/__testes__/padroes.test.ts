// Issue #45: o axios não tinha timeout (uma chamada pendurada deixava o botão girando para sempre) e o React Query
// repetia 3 vezes, com espera crescente, toda consulta que falhava: o erro só aparecia uns 7 segundos depois.
import { AxiosError } from 'axios'
import { describe, expect, it } from 'vitest'
import { api, mensagemDeErro, TEMPO_LIMITE_MS } from '../client'
import { criarQueryClient } from '../queryClient'

describe('regressão: chamada sem timeout e consultas repetidas sozinhas', () => {
  it('axios tem tempo limite, acima do teto de uma chamada de IA no backend (60 s)', () => {
    expect(api.defaults.timeout).toBe(TEMPO_LIMITE_MS)
    expect(TEMPO_LIMITE_MS).toBeGreaterThan(60_000)
  })

  it('React Query não repete consulta nem mutação sozinho', () => {
    const padrao = criarQueryClient().getDefaultOptions()
    expect(padrao.queries?.retry).toBe(false)
    expect(padrao.mutations?.retry).toBe(false)
  })

  it('timeout vira frase clara, não "servidor está rodando?"', () => {
    const erro = new AxiosError('timeout of 75000ms exceeded', AxiosError.ECONNABORTED)
    expect(mensagemDeErro(erro)).toMatch(/demorou demais/)
  })
})
