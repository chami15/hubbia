// Hook = onde a lógica mora (equivalente a um resolver). O componente
// nunca chama listarAgentes() direto — sempre por aqui, pra ganhar
// cache/loading/erro de graça via TanStack Query.
import { useQuery } from '@tanstack/react-query'
import { listarAgentes, listarRelacionamentos, obterAgentesAtivos } from '../api/agentes'

export function useAgentes() {
  return useQuery({
    queryKey: ['agentes'], // identifica esse dado no cache — se dois
    // componentes pedirem ['agentes'], só UMA chamada de rede é feita
    queryFn: listarAgentes,
  })
}

// Afinidade entre colegas. A chave começa com 'agentes': o invalidar depois de cada tick (useMundo.ts) já a renova.
export function useRelacionamentos() {
  return useQuery({ queryKey: ['agentes', 'relacionamentos'], queryFn: listarRelacionamentos })
}

// Quais agentes estão ligados (AGENTES_ATIVOS do backend). Não muda com o app aberto (é config do servidor): sem
// refetch. Enquanto carrega ou se falhar, `data` fica undefined e quem usa trata como "todos" (o hubbia de sempre).
export function useAgentesAtivos() {
  return useQuery({ queryKey: ['agentes-ativos'], queryFn: obterAgentesAtivos, staleTime: Infinity })
}
