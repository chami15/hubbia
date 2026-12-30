// Hooks da Pauta. Toda mutação invalida tudo de ['pauta']: as telas se cruzam (marcar um item muda a lista da frente,
// a contagem, a "sugestão desatualizada" e a revisão), e são poucas leituras baratas. Melhor recarregar a mais do que
// mostrar um número velho.
import { useMutation, useQuery, useQueryClient, type QueryClient, type UseMutationOptions } from '@tanstack/react-query'
import * as apiPauta from '../api/pauta'

const RAIZ = ['pauta']

export const useFrentes = () => useQuery({ queryKey: [...RAIZ, 'frentes'], queryFn: apiPauta.listarFrentes })

export const useTodasAsTarefas = () => useQuery({ queryKey: [...RAIZ, 'tarefas'], queryFn: apiPauta.listarTodas })

export const useTarefa = (id: number | null) =>
  useQuery({ queryKey: [...RAIZ, 'tarefa', id], queryFn: () => apiPauta.obterTarefa(id as number), enabled: id !== null })

export const useContagemTextos = () => useQuery({ queryKey: [...RAIZ, 'contagem'], queryFn: apiPauta.contarTextos })

export const useFalhas = () => useQuery({ queryKey: [...RAIZ, 'falhas'], queryFn: apiPauta.listarFalhas })

export const usePergunta = () => useQuery({ queryKey: [...RAIZ, 'pergunta'], queryFn: apiPauta.perguntaAtual })

export const useExemplos = () => useQuery({ queryKey: [...RAIZ, 'exemplos'], queryFn: apiPauta.contarExemplos })

export const useRevisao = () => useQuery({ queryKey: [...RAIZ, 'revisao'], queryFn: apiPauta.obterRevisao })

/** Opções de toda mutação da Pauta (pura, testada em __testes__/usePauta.test.ts). */
export function opcoesDaMutacaoPauta<A, R>(cliente: QueryClient, fn: (a: A) => Promise<R>): UseMutationOptions<R, Error, A> {
  // onSettled, não onSuccess: ação que falha também muda o backend (o "organizar" marca os textos como "com erro").
  // Só no sucesso, a tela ficava dizendo "2 textos esperando" depois da falha.
  return { mutationFn: fn, onSettled: () => cliente.invalidateQueries({ queryKey: RAIZ }) }
}

/** Mutação que, ao terminar, recarrega tudo da Pauta. */
function useMutacaoPauta<A, R>(fn: (a: A) => Promise<R>) {
  return useMutation(opcoesDaMutacaoPauta(useQueryClient(), fn))
}

export const useRegistrarTexto = () =>
  useMutacaoPauta(({ texto, tarefaId }: { texto: string; tarefaId?: number }) => apiPauta.registrarTexto(texto, tarefaId))
export const useCriarTarefa = () => useMutacaoPauta(apiPauta.criarTarefa)
export const useMudarStatus = () =>
  useMutacaoPauta(({ id, status }: { id: number; status: 'aberta' | 'feita' | 'arquivada' }) => apiPauta.mudarStatus(id, status))
export const useAdicionarItem = () =>
  useMutacaoPauta(({ tarefaId, texto }: { tarefaId: number; texto: string }) => apiPauta.adicionarItem(tarefaId, texto))
export const useMarcarItem = () => useMutacaoPauta(({ id, feito }: { id: number; feito: boolean }) => apiPauta.atualizarItem(id, { feito }))
export const useRemoverItem = () => useMutacaoPauta(apiPauta.removerItem)
/** Guarda o despejo e já organiza: um clique só. `aoGuardar` avisa assim que o texto está no banco, ANTES da IA: é a
 *  hora de esvaziar a caixa. Se a IA falhar depois, nada se perde nem é gravado de novo. */
export async function despejar({ texto, aoGuardar }: { texto: string; aoGuardar?: () => void }) {
  if (texto.trim()) {
    await apiPauta.registrarTexto(texto)
    aoGuardar?.()
  }
  return apiPauta.organizar()
}
export const CHAVE_DESPEJAR = [...RAIZ, 'despejar']
export const useDespejar = () => useMutation({ ...opcoesDaMutacaoPauta(useQueryClient(), despejar), mutationKey: CHAVE_DESPEJAR })
export const useResponder = () =>
  useMutacaoPauta(({ id, ...resposta }: { id: number } & ({ opcao: number } | { tarefa_id: number })) => apiPauta.responder(id, resposta))
export const useDispensarPergunta = () => useMutacaoPauta(apiPauta.dispensarPergunta)
export const useSepararTexto = () => useMutacaoPauta(apiPauta.separarTexto)
export async function tentarEOrganizar(id: number) {
  await apiPauta.tentarDeNovo(id)
  return apiPauta.organizar()
}
/** Use no componente que fica na tela (não no cartão da falha): o react-query não chama o onSuccess de quem desmontou. */
export const useTentarDeNovo = () => useMutacaoPauta(tentarEOrganizar)
export const useAtualizarContexto = () => useMutacaoPauta(apiPauta.atualizarContexto)
export const useSugerir = () => useMutacaoPauta(apiPauta.sugerir)
export const useResolverSugestao = () =>
  useMutacaoPauta(({ id, aceitar }: { id: number; aceitar: boolean }) => apiPauta.resolverSugestao(id, aceitar))
export const useClarear = () => useMutacaoPauta(apiPauta.clarear)
export const useResolverItemRevisao = () =>
  useMutacaoPauta(({ id, aceitar }: { id: number; aceitar: boolean }) => apiPauta.resolverItemRevisao(id, aceitar))
export const useCriarFrente = () => useMutacaoPauta(apiPauta.criarFrente)
export const useRenomearFrente = () => useMutacaoPauta(({ id, nome }: { id: number; nome: string }) => apiPauta.renomearFrente(id, nome))
export const useReordenarFrentes = () => useMutacaoPauta(apiPauta.reordenarFrentes)
export const useApagarFrente = () => useMutacaoPauta(apiPauta.apagarFrente)
export const useEditarTarefa = () =>
  useMutacaoPauta(({ id, ...dados }: { id: number; titulo?: string; prazo?: string | null; frente_id?: number }) => apiPauta.atualizarTarefa(id, dados))
export const useApagarExemplos = () => useMutacaoPauta(apiPauta.apagarExemplos)
