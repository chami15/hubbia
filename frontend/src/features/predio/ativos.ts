// Quem pode existir no prédio nesta instalação (AGENTES_ATIVOS do backend, lido de GET /agentes/ativos). Puro e testado:
// o React só passa o resultado da consulta.
//
// `null` = todos, o hubbia de sempre (inclusive os conceitos Lume, Lar e Rota). É o valor quando a consulta ainda não
// voltou, falhou (backend antigo, fora do ar) ou o backend diz que não está em modo produto: o hubbia completo não pode
// mudar por causa desta peça.
//
// No modo produto vale só a lista do backend. Conceito (especialidade null) fica de fora: não tem backend, então num
// produto de teste seria um personagem que não faz nada. E agente desligado não tem router (404): se entrasse no prédio,
// o clique nele abriria um painel quebrado.
import type { AgentesAtivos } from '../../types/agente'
import type { AgenteId, AgenteVisual } from './agentes'
import { agentePorId } from './agentes'

/** Especialidades ligadas, ou `null` para "todos". */
export type Ligados = ReadonlySet<string> | null

export function ligadosNoPredio(ativos: AgentesAtivos | undefined): Ligados {
  if (!ativos || !ativos.modo_produto) return null
  return new Set(ativos.especialidades)
}

/** A especialidade do backend está ligada? Serve para os hooks (`enabled`) que batem na rota do agente. */
export function especialidadeLigada(especialidade: string, ligados: Ligados): boolean {
  return ligados === null || ligados.has(especialidade)
}

export function agenteLigado(agente: AgenteVisual, ligados: Ligados): boolean {
  if (ligados === null) return true
  return agente.especialidade !== null && ligados.has(agente.especialidade)
}

/** Pelo id local (cifra, pauta...). Id desconhecido nunca está ligado. */
export function idLigado(id: AgenteId, ligados: Ligados): boolean {
  const a = agentePorId(id)
  return !!a && agenteLigado(a, ligados)
}

/** Chave estável para dependência de efeito (Set novo a cada render não serve). */
export function chaveDosLigados(ligados: Ligados): string {
  return ligados === null ? 'todos' : [...ligados].sort().join(',')
}

/** "avançar tick" e "auto" só no hubbia completo: no modo produto o testador não mexe no relógio do motor (o tick
 *  automático do servidor ainda respeita expediente e orçamento, mas o botão confundiria quem só quer a Pauta). Enquanto
 *  não se sabe quem está ligado, escondidos: piscar o botão e sumir seria pior. */
export function mostrarControlesDoTick(pronto: boolean, ligados: Ligados): boolean {
  return pronto && ligados === null
}
