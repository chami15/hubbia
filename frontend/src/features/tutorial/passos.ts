// O tutorial de primeira visita (modo produto), sem React nem DOM: os passos, para onde cada evento leva, o "já viu" e
// a geometria do recorte e da caixa. Testado em __testes__/passos.test.ts.
//
// Por que alvos por NOME e não por posição: o chefe vai mexer no layout. Cada destaque procura um atributo estável
// (`data-tutorial="despejo"` no HTML) ou, no canvas do prédio, a sala pelo dono (`mundo.salaNaTela('pauta')`). Mudou o
// lugar do botão, o recorte vai junto.
import type { AgenteId } from '../predio/agentes'

export type Alvo = { tipo: 'sala'; agente: AgenteId } | { tipo: 'elemento'; chave: string }

export interface Passo {
  id: 'sala' | 'despejo' | 'organizar' | 'frentes' | 'feedback'
  alvo: Alvo
  texto: string
  /** O alvo mora no painel da Pauta: painel fechado no meio do tutorial volta para o primeiro passo. */
  dentroDoPainel: boolean
}

export const PASSOS: readonly Passo[] = [
  { id: 'sala', alvo: { tipo: 'sala', agente: 'pauta' }, dentroDoPainel: false,
    texto: 'Para abrir o painel da Pauta, clique em qualquer lugar da sala dela, ou nela mesma.' },
  { id: 'despejo', alvo: { tipo: 'elemento', chave: 'despejo' }, dentroDoPainel: true,
    texto: 'Despeje aqui tudo o que está na cabeça: um lembrete ou cinco parágrafos, tanto faz.' },
  { id: 'organizar', alvo: { tipo: 'elemento', chave: 'organizar' }, dentroDoPainel: true,
    texto: 'Quando quiser, aperte aqui e a Pauta transforma tudo em tarefas.' },
  { id: 'frentes', alvo: { tipo: 'elemento', chave: 'frentes' }, dentroDoPainel: true,
    texto: 'Ela separa por área da sua vida. Dá para renomear, apagar ou criar frentes.' },
  { id: 'feedback', alvo: { tipo: 'elemento', chave: 'feedback' }, dentroDoPainel: false,
    texto: 'Achou um bug ou teve uma ideia? Me conta por aqui.' },
]

/** Índice do passo atual, ou null com o tutorial fechado. */
export type EstadoTutorial = number | null

export const ehUltimo = (i: number) => i === PASSOS.length - 1

/** O que o botão principal faz neste passo. No primeiro, "próximo" abre o painel da Pauta por você (é o mesmo que
 *  clicar na sala); no último, vira "concluir". */
export function acaoDoProximo(i: number): 'abrir-painel' | 'avancar' | 'concluir' {
  if (i === 0) return 'abrir-painel'
  return ehUltimo(i) ? 'concluir' : 'avancar'
}

export function avancar(i: number): EstadoTutorial {
  return ehUltimo(i) ? null : i + 1
}

/** O painel da Pauta abriu ou fechou. No passo da sala, abrir avança; num passo de dentro do painel, fechar volta à sala
 *  (o alvo sumiu e o texto não faria sentido). */
export function aoMudarPainel(estado: EstadoTutorial, pautaAberta: boolean): EstadoTutorial {
  if (estado === null) return null
  if (estado === 0 && pautaAberta) return 1
  if (PASSOS[estado].dentroDoPainel && !pautaAberta) return 0
  return estado
}

// ------------------------------------------------------------------------------------------------ "já viu"
const CHAVE = 'hubbia:tutorial:visto'

/** O armazenamento pode lançar (aba anônima, cota): sempre em try/catch. Na dúvida conta como "não viu": pior que ver
 *  o tutorial duas vezes é nunca ver. */
export function jaViu(armazenamento: Pick<Storage, 'getItem'> | undefined): boolean {
  try {
    return armazenamento?.getItem(CHAVE) === '1'
  } catch {
    return false
  }
}

export function marcarVisto(armazenamento: Pick<Storage, 'setItem'> | undefined): void {
  try {
    armazenamento?.setItem(CHAVE, '1')
  } catch {
    // sem armazenamento, o tutorial volta na próxima visita: aceitável
  }
}

/** Começa sozinho só no modo produto, depois de saber quem está ligado, e para quem ainda não viu. */
export function deveComecarSozinho(modoProduto: boolean, pronto: boolean, viu: boolean): boolean {
  return modoProduto && pronto && !viu
}

// ------------------------------------------------------------------------------------------------ geometria
export interface Retangulo {
  x: number
  y: number
  w: number
  h: number
}

/** O buraco do destaque: o alvo com uma folga, sem sair da tela. */
export function recorte(alvo: Retangulo, tela: { w: number; h: number }, folga = 8): Retangulo {
  const x = Math.max(0, alvo.x - folga)
  const y = Math.max(0, alvo.y - folga)
  const fimX = Math.min(tela.w, alvo.x + alvo.w + folga)
  const fimY = Math.min(tela.h, alvo.y + alvo.h + folga)
  return { x, y, w: Math.max(0, fimX - x), h: Math.max(0, fimY - y) }
}

/** Onde a caixa de texto fica: embaixo do recorte se couber, senão em cima, senão sobreposta no topo do recorte; sempre
 *  dentro da tela. Sem alvo (sumiu da tela), no centro. */
export function posicaoDaCaixa(r: Retangulo | null, caixa: { w: number; h: number }, tela: { w: number; h: number }, vao = 12): { x: number; y: number } {
  const dentro = (v: number, max: number) => Math.max(vao, Math.min(v, max - vao))
  if (!r) return { x: dentro((tela.w - caixa.w) / 2, tela.w - caixa.w), y: dentro((tela.h - caixa.h) / 2, tela.h - caixa.h) }
  const x = dentro(r.x + r.w / 2 - caixa.w / 2, tela.w - caixa.w)
  if (r.y + r.h + vao + caixa.h <= tela.h - vao) return { x, y: r.y + r.h + vao }
  if (r.y - vao - caixa.h >= vao) return { x, y: r.y - vao - caixa.h }
  return { x, y: dentro(r.y + vao, tela.h - caixa.h) }
}
