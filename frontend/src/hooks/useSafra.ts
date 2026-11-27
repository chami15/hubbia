// Hooks do Safra. Como na Pauta, toda mutação invalida tudo de ['safra'] no onSettled: as telas se cruzam (decidir
// "comprei no crédito" muda os compromissos, as 12 faturas, o limite e os avisos), são leituras baratas e sem LLM,
// e uma ação que falha não pode deixar número velho na tela.
import { useMutation, useQuery, useQueryClient, type QueryClient, type UseMutationOptions } from '@tanstack/react-query'
import * as apiSafra from '../api/safra'

const RAIZ = ['safra']

export const useCarteira = () => useQuery({ queryKey: [...RAIZ, 'carteira'], queryFn: apiSafra.obterCarteira })
export const usePlanejamento = () => useQuery({ queryKey: [...RAIZ, 'planejamento'], queryFn: apiSafra.obterPlanejamento })
export const useConfigSafra = () => useQuery({ queryKey: [...RAIZ, 'config'], queryFn: apiSafra.obterConfig })
export const useCompromissos = () => useQuery({ queryKey: [...RAIZ, 'compromissos'], queryFn: apiSafra.listarCompromissos })
export const useSimulacoes = () => useQuery({ queryKey: [...RAIZ, 'simulacoes'], queryFn: apiSafra.listarSimulacoes })
export const useRetiradas = () => useQuery({ queryKey: [...RAIZ, 'retiradas'], queryFn: apiSafra.listarRetiradas })
export const useRelatorio = () => useQuery({ queryKey: [...RAIZ, 'relatorio'], queryFn: apiSafra.obterRelatorio })

/** Opções de toda mutação do Safra (pura, testada em hooks/__testes__/useSafra.test.ts). */
export function opcoesDaMutacaoSafra<A, R>(cliente: QueryClient, fn: (a: A) => Promise<R>): UseMutationOptions<R, Error, A> {
  return { mutationFn: fn, onSettled: () => cliente.invalidateQueries({ queryKey: RAIZ }) }
}

function useMutacaoSafra<A, R>(fn: (a: A) => Promise<R>) {
  return useMutation(opcoesDaMutacaoSafra(useQueryClient(), fn))
}

export const useCriarCaixinha = () => useMutacaoSafra(apiSafra.criarCaixinha)
export const useAtualizarCaixinha = () => useMutacaoSafra(apiSafra.atualizarCaixinha)
export const useCriarCartao = () => useMutacaoSafra(apiSafra.criarCartao)
export const useAtualizarCartao = () => useMutacaoSafra(apiSafra.atualizarCartao)
export const useCriarCompromisso = () => useMutacaoSafra(apiSafra.criarCompromisso)
export const useEncerrarCompromisso = () => useMutacaoSafra(apiSafra.encerrarCompromisso)
export const useCriarObjetivo = () => useMutacaoSafra(apiSafra.criarObjetivo)
export const useConcluirObjetivo = () => useMutacaoSafra(apiSafra.concluirObjetivo)
export const useAtualizarConfig = () => useMutacaoSafra(apiSafra.atualizarConfig)
export const useSimular = () => useMutacaoSafra(apiSafra.simular)
export const useDecidirSimulacao = () => useMutacaoSafra(apiSafra.decidirSimulacao)
export const usePedirRetirada = () => useMutacaoSafra(apiSafra.pedirRetirada)
export const useDecidirRetirada = () => useMutacaoSafra(apiSafra.decidirRetirada)
/** O único com LLM: só por clique, e o botão mostra "pensando…" enquanto roda (RNF07). */
export const useGerarRelatorio = () => useMutacaoSafra(apiSafra.gerarRelatorio)
