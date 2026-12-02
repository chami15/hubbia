// Regras do formulário de feedback (puro, testado em __testes__/formulario.test.ts). O backend valida de novo;
// aqui é só para o botão "enviar" saber quando pode e a frase sair na hora.
import type { NovoFeedback, TipoFeedback } from '../../types/feedback'

export const TIPOS: { valor: TipoFeedback; rotulo: string }[] = [
  { valor: 'bug', rotulo: 'Bug' },
  { valor: 'sugestao', rotulo: 'Sugestão de melhoria' },
  { valor: 'aviso', rotulo: 'Aviso' },
  { valor: 'outro', rotulo: 'Outro' },
]
export const TITULO_MAX = 120
export const DESCRICAO_MAX = 5000

/** Título numa linha só (quebra de linha colada vira espaço), como o backend guarda. */
export const tituloLimpo = (t: string) => t.split(/\s+/).filter(Boolean).join(' ')

export function problemaNoFeedback(titulo: string, descricao: string): string | null {
  const t = tituloLimpo(titulo)
  if (!t) return 'Escreva um título.'
  if (t.length > TITULO_MAX) return `O título pode ter no máximo ${TITULO_MAX} caracteres.`
  if (descricao.trim().length > DESCRICAO_MAX) return `A descrição pode ter no máximo ${DESCRICAO_MAX} caracteres.`
  return null
}

/** Qual painel estava aberto, no vocabulário que o backend aceita (o resto vira nulo lá). */
export function painelDoContexto(painel: { tipo: string; id?: string } | null): string | null {
  if (!painel) return null
  return painel.tipo === 'agente' ? (painel.id ?? null) : painel.tipo
}

export function montarFeedback(tipo: TipoFeedback, titulo: string, descricao: string, painel: string | null, versao: string): NovoFeedback {
  return { tipo, titulo: tituloLimpo(titulo), descricao: descricao.trim(), painel, versao_app: versao }
}
