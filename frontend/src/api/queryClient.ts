import { QueryClient } from '@tanstack/react-query'

// Uma instância só pro app inteiro — é o "cofre" do cache de dados do servidor (agentes, mensagens, etc).
// retry: false (issue #45): o padrão do React Query repete 3 vezes, com espera crescente, toda consulta que falha, e o
// erro só aparecia uns 7 segundos depois. Aqui a regra é a do projeto: falhou, mostra; quem tenta de novo é a pessoa.
export function criarQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  })
}
