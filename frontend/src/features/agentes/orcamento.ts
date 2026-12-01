// O aviso de orçamento no painel do agente (puro, testado em __testes__/orcamento.test.ts). Diz só QUE acabou e para
// quem; nunca quanto (princípio 4). O global vence: se acabou para todos, o aviso diz isso.
import type { EstadoOrcamento } from '../../types/tick'

export function avisoDeOrcamento(estado: EstadoOrcamento | undefined, especialidade: string | null, nome: string): string | null {
  if (!estado || !especialidade) return null
  if (estado.global_esgotado) return 'O orçamento de IA do dia acabou para todos. O que não usa IA segue funcionando; volta amanhã.'
  if (estado.agentes_esgotados.includes(especialidade)) {
    return `O orçamento de IA de hoje acabou para ${nome}. O que não usa IA segue funcionando; volta amanhã.`
  }
  return null
}
