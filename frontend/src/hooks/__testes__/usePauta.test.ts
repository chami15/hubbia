import { QueryClient } from '@tanstack/react-query'
import { describe, expect, it, vi } from 'vitest'
import * as apiPauta from '../../api/pauta'
import { despejar, tentarEOrganizar, opcoesDaMutacaoPauta } from '../usePauta'

describe('regressão: ação da Pauta que falhava deixava a tela velha', () => {
  // A mutação só recarregava os dados no onSuccess. Quando o "organizar agora" falhava (ex.: sem chave da OpenAI), o
  // backend já tinha marcado os textos como "com erro", mas a tela continuava dizendo "2 textos esperando" e o link
  // "com erro" não aparecia. Achado no navegador; agora recarrega ao terminar, dando certo ou não.
  it('recarrega tudo da Pauta depois de falhar', async () => {
    const cliente = new QueryClient()
    const recarregar = vi.spyOn(cliente, 'invalidateQueries').mockResolvedValue()
    const opcoes = opcoesDaMutacaoPauta(cliente, async () => {
      throw new Error('falhou')
    })
    await opcoes.onSettled?.(undefined, new Error('falhou'), undefined, undefined, undefined as never)
    expect(recarregar).toHaveBeenCalledWith({ queryKey: ['pauta'] })
  })

  it('e também depois de dar certo', async () => {
    const cliente = new QueryClient()
    const recarregar = vi.spyOn(cliente, 'invalidateQueries').mockResolvedValue()
    const opcoes = opcoesDaMutacaoPauta(cliente, async () => 'ok')
    await opcoes.onSettled?.('ok', null, undefined, undefined, undefined as never)
    expect(recarregar).toHaveBeenCalledWith({ queryKey: ['pauta'] })
  })
})

describe('regressão: despejo guardado duas vezes quando a IA falhava', () => {
  // o texto era gravado, a IA falhava e ele continuava na caixa: apertar "organizar" de novo gravava uma cópia
  it('avisa que guardou antes da IA, mesmo que ela falhe depois', async () => {
    vi.spyOn(apiPauta, 'registrarTexto').mockResolvedValue({} as never)
    vi.spyOn(apiPauta, 'organizar').mockRejectedValue(new Error('IA fora'))
    const guardou = vi.fn()
    await expect(despejar({ texto: 'pagar a luz', aoGuardar: guardou })).rejects.toThrow('IA fora')
    expect(guardou).toHaveBeenCalledOnce()
  })

  it('se nem guardar deu, a caixa não esvazia e a IA nem é chamada', async () => {
    vi.spyOn(apiPauta, 'registrarTexto').mockRejectedValue(new Error('sem rede'))
    const organizar = vi.spyOn(apiPauta, 'organizar').mockClear()
    const guardou = vi.fn()
    await expect(despejar({ texto: 'pagar a luz', aoGuardar: guardou })).rejects.toThrow('sem rede')
    expect(guardou).not.toHaveBeenCalled()
    expect(organizar).not.toHaveBeenCalled()
  })
})

describe('regressão: "tentar de novo" só devolvia o texto para a fila', () => {
  // o organizar era encadeado no cartão da falha, que some assim que o texto volta para a fila: a segunda parte nunca
  // rodava. Os dois passos são uma ação só, e o texto que falhou volta ANTES de organizar.
  it('devolve o texto e organiza, nessa ordem', async () => {
    const ordem: string[] = []
    vi.spyOn(apiPauta, 'tentarDeNovo').mockImplementation(async (id) => void ordem.push(`volta ${id}`) as never)
    vi.spyOn(apiPauta, 'organizar').mockImplementation(async () => void ordem.push('organiza') as never)
    await tentarEOrganizar(7)
    expect(ordem).toEqual(['volta 7', 'organiza'])
  })
})
