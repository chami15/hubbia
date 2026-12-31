// Por onde a pessoa anda dentro da janela da Pauta, sem React nem DOM: a trilha de páginas (com volta), o que o Enter
// faz, a arrumação da prateleira e a dica dos óculos. Testado em __testes__/navegacao.test.ts.
import { nomeDaFrente } from './logica'

export type Pagina =
  | { tipo: 'inicio' }
  | { tipo: 'area'; id: number }
  | { tipo: 'urgentes' }
  | { tipo: 'todas' }
  | { tipo: 'tarefa'; id: number }
  | { tipo: 'agora' }
  | { tipo: 'areas'; nova?: boolean }

/** `rolagem`: onde a página estava quando se saiu dela, para a volta não jogar a pessoa no topo da lista. */
export type Passo = Pagina & { rolagem?: number }
export type Trilha = readonly [Passo, ...Passo[]]

export const INICIO: Trilha = [{ tipo: 'inicio' }]

const mesma = (a: Pagina, b: Pagina) => a.tipo === b.tipo && ('id' in a ? a.id : 0) === ('id' in b ? b.id : 0)

export const atual = (t: Trilha): Passo => t[t.length - 1]
export const anterior = (t: Trilha): Passo | undefined => t[t.length - 2]

/** Abre uma página por cima. Abrir a que já está aberta não empilha (senão "voltar" pareceria não fazer nada). */
export function irPara(t: Trilha, pagina: Pagina, rolagem = 0): Trilha {
  if (mesma(atual(t), pagina)) return t
  const [inicio, ...resto] = [...t.slice(0, -1), { ...atual(t), rolagem }]
  return [inicio, ...resto, pagina]
}

export function voltar(t: Trilha): Trilha {
  const [inicio, ...resto] = t
  return resto.length ? [inicio, ...resto.slice(0, -1)] : t
}

/** O nome da página para onde o botão volta. */
export function nomeDaPagina(p: Pagina, frentes: { id: number; nome: string }[]): string {
  switch (p.tipo) {
    case 'inicio': return 'início'
    case 'area': return nomeDaFrente(frentes.find((f) => f.id === p.id)?.nome ?? 'área')
    case 'urgentes': return 'atrasadas e de hoje'
    case 'todas': return 'todas as tarefas'
    case 'agora': return 'o que importa agora'
    default: return 'voltar'
  }
}

// ------------------------------------------------------------------------------------------------ o Enter
/** Enter guarda (sem IA), Ctrl/Cmd+Enter organiza, Shift+Enter pula linha. `null` = deixa o navegador agir.
 *  Sem teclado de verdade (celular) o Enter pula linha: lá não existe Shift+Enter, e guardar tem botão.
 *  `isComposing`: o Enter que confirma um acento ou um ideograma não é um "enviar". */
export function acaoDoEnter(e: { key: string; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean; isComposing: boolean }, temTeclado: boolean): 'guardar' | 'organizar' | null {
  if (e.key !== 'Enter' || e.isComposing) return null
  if (e.ctrlKey || e.metaKey) return 'organizar'
  return temTeclado && !e.shiftKey ? 'guardar' : null
}

/** "organizar 3": quantos textos vão nessa. O que está na caixa conta junto; sem nada guardado, só "organizar". */
export const rotuloOrganizar = (guardados: number, temTexto: boolean): string =>
  guardados > 0 ? `organizar ${guardados + (temTexto ? 1 : 0)}` : 'organizar'

// ------------------------------------------------------------------------------------------------ a prateleira
/** Quantos objetos por prateleira, sem passar de `maximo` e dividindo igual: 7 viram 4 e 3, não 6 e 1. */
export function porPrateleira(total: number, maximo: number): number {
  return total <= maximo ? Math.max(1, total) : Math.ceil(total / Math.ceil(total / maximo))
}

// ------------------------------------------------------------------------------------------------ a dica dos óculos
const CHAVE_OCULOS = 'hubbia:pauta:oculos'

/** Só o desenho não se explica: o balão fica aberto até o primeiro clique. Sem armazenamento, volta a aparecer. */
export function conheceOculos(armazenamento: Pick<Storage, 'getItem'> | undefined): boolean {
  try {
    return armazenamento?.getItem(CHAVE_OCULOS) === '1'
  } catch {
    return false
  }
}

export function aprenderOculos(armazenamento: Pick<Storage, 'setItem'> | undefined): void {
  try {
    armazenamento?.setItem(CHAVE_OCULOS, '1')
  } catch {
    // aba anônima: a dica aparece de novo na próxima visita
  }
}
