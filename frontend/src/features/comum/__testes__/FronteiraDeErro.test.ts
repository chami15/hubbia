// Issue #46: sem ErrorBoundary, um painel que quebrava (ou cujo arquivo sumiu depois de um deploy, com a aba aberta)
// derrubava o React inteiro: tela branca, prédio junto. Agora a falha fica presa no painel, com saída.
import { describe, expect, it } from 'vitest'
import { FronteiraDeErro } from '../FronteiraDeErro'
import { mensagemDaFalha } from '../mensagemDaFalha'

describe('regressão: painel quebrado derrubava o escritório inteiro', () => {
  it('a fronteira guarda o erro em vez de deixar subir', () => {
    expect(FronteiraDeErro.getDerivedStateFromError(new Error('x'))).toEqual({ erro: expect.any(Error) })
  })

  it('arquivo de versão antiga (depois de um deploy) pede para recarregar', () => {
    const r = mensagemDaFalha(new TypeError('Failed to fetch dynamically imported module: /assets/PainelPauta-abc.js'))
    expect(r.versaoNova).toBe(true)
    expect(r.texto).toMatch(/versão nova/)
  })

  it('outro erro diz que o painel falhou, sem mostrar a pilha', () => {
    const r = mensagemDaFalha(new Error("Cannot read properties of undefined (reading 'map')"))
    expect(r.versaoNova).toBe(false)
    expect(r.texto).not.toMatch(/undefined/)
  })
})
