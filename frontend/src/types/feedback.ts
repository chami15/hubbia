// POST /feedback (backend/routers/feedback.py). Só o que a pessoa escreveu e contexto técnico: nada da Pauta.
export type TipoFeedback = 'bug' | 'sugestao' | 'aviso' | 'outro'

export interface NovoFeedback {
  tipo: TipoFeedback
  titulo: string
  descricao: string
  painel: string | null
  versao_app: string
}
