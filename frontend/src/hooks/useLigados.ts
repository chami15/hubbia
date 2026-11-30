import { useMemo } from 'react'
import { chaveDosLigados, ligadosNoPredio, type Ligados } from '../features/predio/ativos'
import { useAgentesAtivos } from './useAgentes'

// Quem está ligado, já no formato do prédio (`null` = todos), e se a resposta já chegou.
//
// `pronto` existe por causa das consultas que batem na rota de um agente (humor do Motriz e do Norte): disparar antes
// de saber quem está ligado dá 404 no modo produto. A primeira FALHA já conta como pronto (= todos): esperar as três
// tentativas do TanStack seria deixar o prédio do hubbia completo vazio por ~7 s quando o backend é antigo ou caiu.
export function useLigados(): { pronto: boolean; ligados: Ligados; chave: string } {
  const q = useAgentesAtivos()
  const ligados = useMemo(() => ligadosNoPredio(q.data), [q.data])
  return { pronto: q.isSuccess || q.isError || q.failureCount > 0, ligados, chave: chaveDosLigados(ligados) }
}
