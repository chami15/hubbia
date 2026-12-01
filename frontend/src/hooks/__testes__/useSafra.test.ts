import { QueryClient } from '@tanstack/react-query'
import { describe, expect, it, vi } from 'vitest'
import { opcoesDaMutacaoSafra } from '../useSafra'

// A mesma armadilha já paga na Pauta (frontend/AGENTS.md): mutação que só recarrega no onSuccess deixa a tela velha
// quando falha. No Safra seria "comprei no crédito" falhando e as 12 faturas mostrando a compra (ou não) errado.
describe('mutação do Safra recarrega tudo ao terminar, dando certo ou não', () => {
  it('depois de falhar', async () => {
    const cliente = new QueryClient()
    const recarregar = vi.spyOn(cliente, 'invalidateQueries').mockResolvedValue()
    const opcoes = opcoesDaMutacaoSafra(cliente, async () => {
      throw new Error('falhou')
    })
    await opcoes.onSettled?.(undefined, new Error('falhou'), undefined, undefined, undefined as never)
    expect(recarregar).toHaveBeenCalledWith({ queryKey: ['safra'] })
  })

  it('depois de dar certo', async () => {
    const cliente = new QueryClient()
    const recarregar = vi.spyOn(cliente, 'invalidateQueries').mockResolvedValue()
    await opcoesDaMutacaoSafra(cliente, async () => 'ok').onSettled?.('ok', null, undefined, undefined, undefined as never)
    expect(recarregar).toHaveBeenCalledWith({ queryKey: ['safra'] })
  })
})
