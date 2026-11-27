// Chamadas do domínio "safra" — espelha backend/routers/safra.py. Só `gerarRelatorio` chama LLM, e só por clique (RNF01). O GET /safra/carteira e o /planejamento podem buscar o CDI no Banco Central:
// no máximo uma vez por dia, quem garante é o backend.
import { api } from './client'
import type {
  Caixinha, Carteira, Cartao, Compromisso, Config, Natureza, NovaSimulacao, Objetivo, Planejamento, RelatorioMes, Retirada, Simulacao,
} from '../types/safra'

export const obterCarteira = async (): Promise<Carteira> => (await api.get<Carteira>('/safra/carteira')).data
export const obterPlanejamento = async (): Promise<Planejamento> => (await api.get<Planejamento>('/safra/planejamento')).data
export const obterConfig = async (): Promise<Config> => (await api.get<Config>('/safra/config')).data
export const listarCompromissos = async (): Promise<Compromisso[]> => (await api.get<Compromisso[]>('/safra/compromissos')).data
export const listarObjetivos = async (): Promise<Objetivo[]> => (await api.get<Objetivo[]>('/safra/objetivos')).data
export const listarSimulacoes = async (): Promise<Simulacao[]> => (await api.get<Simulacao[]>('/safra/simulacoes')).data
export const listarRetiradas = async (): Promise<Retirada[]> => (await api.get<Retirada[]>('/safra/retiradas')).data

export const sugerirNatureza = async (descricao: string): Promise<Natureza | null> =>
  (await api.get<{ natureza: Natureza | null }>('/safra/natureza', { params: { descricao } })).data.natureza

export const criarCaixinha = async (dados: { nome: string; percentual_cdi: string; saldo: string; papel: string }): Promise<Caixinha> =>
  (await api.post<Caixinha>('/safra/caixinhas', dados)).data
export const atualizarCaixinha = async ({ id, ...dados }: { id: number; saldo?: string; ativa?: boolean; percentual_cdi?: string }): Promise<Caixinha> =>
  (await api.patch<Caixinha>(`/safra/caixinhas/${id}`, dados)).data

export const criarCartao = async (dados: { nome: string; limite: string; dia_fechamento: number; dia_vencimento: number; teto_fatura?: string | null }): Promise<Cartao> =>
  (await api.post<Cartao>('/safra/cartoes', dados)).data
export const atualizarCartao = async ({ id, ...dados }: { id: number; teto_fatura?: string | null; limite?: string }): Promise<Cartao> =>
  (await api.patch<Cartao>(`/safra/cartoes/${id}`, dados)).data

export const criarCompromisso = async (dados: {
  cartao_id: number; descricao: string; tipo: 'fixo' | 'parcelada'; valor_parcela: string; primeiro_mes: string; parcelas_total?: number | null
}): Promise<Compromisso> => (await api.post<Compromisso>('/safra/compromissos', dados)).data
export const encerrarCompromisso = async (id: number): Promise<Compromisso> =>
  (await api.patch<Compromisso>(`/safra/compromissos/${id}`, { ativo: false })).data

export const criarObjetivo = async (dados: { nome: string; valor_alvo: string; prazo?: string | null }): Promise<Objetivo> =>
  (await api.post<Objetivo>('/safra/objetivos', dados)).data
export const concluirObjetivo = async (id: number): Promise<Objetivo> =>
  (await api.patch<Objetivo>(`/safra/objetivos/${id}`, { concluido: true })).data

export const atualizarConfig = async (dados: Partial<Record<keyof Config, string | number | null>>): Promise<Config> =>
  (await api.patch<Config>('/safra/config', dados)).data

export const simular = async (dados: NovaSimulacao): Promise<Simulacao> => (await api.post<Simulacao>('/safra/simulacoes', dados)).data
export const decidirSimulacao = async ({ id, decisao, parcelas }: { id: number; decisao: 'credito' | 'pix' | 'desisti'; parcelas?: number }): Promise<Simulacao> =>
  (await api.post<Simulacao>(`/safra/simulacoes/${id}/decisao`, { decisao, parcelas: parcelas ?? null })).data

export const pedirRetirada = async (dados: { valor: string; para_que: string; motivo: string; aporte_recente: boolean }): Promise<Retirada> =>
  (await api.post<Retirada>('/safra/retiradas', dados)).data
export const decidirRetirada = async ({ id, decisao }: { id: number; decisao: 'retirei' | 'parcelei' | 'esperei' | 'desisti' }): Promise<Retirada> =>
  (await api.post<Retirada>(`/safra/retiradas/${id}/decisao`, { decisao })).data

export const obterRelatorio = async (): Promise<RelatorioMes | null> => (await api.get<RelatorioMes | null>('/safra/relatorio')).data
export const gerarRelatorio = async (): Promise<RelatorioMes> => (await api.post<RelatorioMes>('/safra/relatorio')).data
