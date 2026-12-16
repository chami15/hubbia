import { describe, expect, it } from 'vitest'
import { avisarTutorial, ouvirTutorial } from '../acoes'
import type { AcaoTutorial } from '../passos'

describe('canal de ações do tutorial', () => {
  it('entrega o aviso a quem ouve e para de entregar depois de cancelar', () => {
    const recebidas: AcaoTutorial[] = []
    const parar = ouvirTutorial((a) => recebidas.push(a))
    avisarTutorial('guardou-texto')
    parar()
    avisarTutorial('organizou')
    expect(recebidas).toEqual(['guardou-texto'])
  })

  it('sem ninguém ouvindo (hubbia completo), avisar não quebra', () => {
    expect(() => avisarTutorial('abriu-feedback')).not.toThrow()
  })
})
