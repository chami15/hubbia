import { useEstadoOrcamento } from '../../hooks/useTick'
import type { AgenteVisual } from '../predio/agentes'
import { avisoDeOrcamento } from './orcamento'

// Uma linha no painel quando o orçamento de IA deste agente (ou o do dia) acabou. Sem número: só o estado.
export function OrcamentoDoAgente({ agente }: { agente: AgenteVisual }) {
  const { data } = useEstadoOrcamento()
  const aviso = avisoDeOrcamento(data, agente.especialidade, agente.nome)
  if (!aviso) return null
  return (
    <div
      role="status"
      style={{ padding: '8px 16px', background: 'var(--deck-2)', borderBottom: '1px solid var(--deck-line)', fontSize: 11.5, lineHeight: 1.5, color: 'var(--danger)' }}
    >
      {aviso}
    </div>
  )
}
