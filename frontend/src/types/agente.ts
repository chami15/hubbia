// Espelha o retorno de GET /agentes (ver backend/sql/agentes.sql:listar).
// Mesma disciplina do Pydantic no backend: um contrato só, usado em
// qualquer lugar que precise do formato de um agente.

export type EstadoAgente = 'idle' | 'pensando' | 'falando' | 'executando'
export type TipoAgente = 'colaborador' | 'chefe'

export interface AvatarConfig {
  cor: string
  rosto: string
}

export interface Agente {
  id: number
  nome: string
  tipo: TipoAgente
  especialidade: string
  estado: EstadoAgente
  mesa: number | null
  avatar_config: AvatarConfig
  ativo: boolean
  // 0-10, do seed (fonte única): decide quem puxa conversa no tick e quanto o agente sai da sala no prédio
  extroversao: number
}

// GET /agentes/ativos (backend/utils/agentes_ativos.py): quais agentes estão ligados nesta instalação (AGENTES_ATIVOS).
// O hubbia completo tem todos; o produto de teste, só a Pauta. `especialidades` usa a mesma chave de `Agente.especialidade`.
export interface AgentesAtivos {
  especialidades: string[]
  modo_produto: boolean
}
