// Chamadas do relógio simulado — espelha backend/routers/tick.py.
import { api } from './client'
import type { EstadoOrcamento, OrcamentoDiario, RespostaTickAutomatico, TickAtual, TickAvancado } from '../types/tick'

export async function obterTickAtual(): Promise<TickAtual> {
  return (await api.get<TickAtual>('/tick/atual')).data
}

// dryRun=true calcula (próximo número, hora, orçamento) sem persistir
// nada — nem o tick, nem o estado dos agentes. É o "conferir antes de
// avançar de verdade" que o backend foi desenhado pra suportar desde o
// primeiro commit do motor de tick.
export async function avancarTick(dryRun: boolean): Promise<TickAvancado> {
  return (await api.post<TickAvancado>('/tick/avancar', null, { params: { dry_run: dryRun } })).data
}

export async function obterOrcamentoDoDia(): Promise<OrcamentoDiario> {
  return (await api.get<OrcamentoDiario>('/tick/orcamento')).data
}

// Quem está sem orçamento de IA hoje (só o estado, sem valor): a tela avisa no painel do agente.
export async function obterEstadoOrcamento(): Promise<EstadoOrcamento> {
  return (await api.get<EstadoOrcamento>('/tick/orcamento/estado')).data
}

// Uma rodada pedida pelo timer do app. O backend decide se pode (expediente, orçamento, limites) e responde 200 com
// `executado` true ou false + motivo: recusa não é erro.
export async function tickAutomatico(): Promise<RespostaTickAutomatico> {
  return (await api.post<RespostaTickAutomatico>('/tick/automatico')).data
}
