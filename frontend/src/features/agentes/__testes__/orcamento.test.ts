import { describe, expect, it } from 'vitest'
import { avisoDeOrcamento } from '../orcamento'

describe('aviso de orçamento no painel do agente', () => {
  it('só o agente que esgotou ganha aviso, com o nome dele e sem valor', () => {
    const estado = { global_esgotado: false, agentes_esgotados: ['pauta'] }
    const aviso = avisoDeOrcamento(estado, 'pauta', 'Pauta')
    expect(aviso).toBe('O orçamento de IA de hoje acabou para Pauta. O que não usa IA segue funcionando; volta amanhã.')
    expect(aviso).not.toMatch(/\d|\$|R\$|USD/)
    expect(avisoDeOrcamento(estado, 'safra', 'Safra')).toBeNull()
  })
  it('o global vence e vale para todos', () => {
    expect(avisoDeOrcamento({ global_esgotado: true, agentes_esgotados: [] }, 'safra', 'Safra')).toMatch(/para todos/)
  })
  it('sem resposta ainda, ou agente conceito sem backend: nada', () => {
    expect(avisoDeOrcamento(undefined, 'pauta', 'Pauta')).toBeNull()
    expect(avisoDeOrcamento({ global_esgotado: true, agentes_esgotados: [] }, null, 'Rota')).toBeNull()
  })
})
