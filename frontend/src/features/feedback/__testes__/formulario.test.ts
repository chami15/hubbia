import { describe, expect, it } from 'vitest'
import { montarFeedback, painelDoContexto, problemaNoFeedback, tituloLimpo } from '../formulario'

describe('formulário de feedback', () => {
  it('título numa linha só', () => {
    expect(tituloLimpo('  O botão\n some  ')).toBe('O botão some')
  })
  it('título obrigatório e limites, descrição opcional', () => {
    expect(problemaNoFeedback('  ', '')).toBe('Escreva um título.')
    expect(problemaNoFeedback('x'.repeat(121), '')).toMatch(/120/)
    expect(problemaNoFeedback('ok', 'y'.repeat(5001))).toMatch(/5000/)
    expect(problemaNoFeedback('ok', '')).toBeNull()
  })
  it('contexto: só qual painel estava aberto, nunca o conteúdo dele', () => {
    expect(painelDoContexto({ tipo: 'agente', id: 'pauta' })).toBe('pauta')
    expect(painelDoContexto({ tipo: 'configuracoes' })).toBe('configuracoes')
    expect(painelDoContexto(null)).toBeNull()
    expect(montarFeedback('bug', ' a\nb ', ' c ', 'pauta', 'dev')).toEqual({ tipo: 'bug', titulo: 'a b', descricao: 'c', painel: 'pauta', versao_app: 'dev' })
  })
})
