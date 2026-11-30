// Lógica pura do painel da Pauta (testada em __testes__/logica.test.ts): prazo em palavras, barra em blocos e a
// navegação entre os níveis (frentes -> tarefas -> tarefa, e a revisão). Nada aqui toca DOM nem API.

/** Data local AAAA-MM-DD sem fuso: `new Date('2026-11-20')` seria meia-noite UTC, que no Brasil vira o dia anterior. */
export function dataLocal(iso: string): Date {
  const [a, m, d] = iso.slice(0, 10).split('-').map(Number)
  return new Date(a, m - 1, d)
}

function diasAte(prazo: string, hoje: Date): number {
  const h = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate())
  return Math.round((dataLocal(prazo).getTime() - h.getTime()) / 86_400_000)
}

export type TomPrazo = 'vencido' | 'perto' | 'normal'

/** "venceu ontem", "vence hoje", "amanhã", "em 5 dias", "20/12". Curto, para caber na linha da tarefa. */
export function prazoEmPalavras(prazo: string | null, hoje: Date): { texto: string; tom: TomPrazo } | null {
  if (!prazo) return null
  const dias = diasAte(prazo, hoje)
  if (dias < -1) return { texto: `venceu há ${-dias} dias`, tom: 'vencido' }
  if (dias === -1) return { texto: 'venceu ontem', tom: 'vencido' }
  if (dias === 0) return { texto: 'vence hoje', tom: 'perto' }
  if (dias === 1) return { texto: 'amanhã', tom: 'perto' }
  if (dias <= 2) return { texto: `em ${dias} dias`, tom: 'perto' }
  if (dias <= 7) return { texto: `em ${dias} dias`, tom: 'normal' }
  const d = dataLocal(prazo)
  return { texto: `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`, tom: 'normal' }
}

/** Barra de progresso em blocos (pixel): quantos dos `n` blocos acendem. Sem item, nenhum; com algum feito, ao menos um. */
export function blocos(feitos: number, total: number, n = 8): boolean[] {
  if (total <= 0) return Array(n).fill(false)
  const cheios = feitos === 0 ? 0 : Math.max(1, Math.round((feitos / total) * n))
  return Array.from({ length: n }, (_, i) => i < Math.min(n, cheios))
}

export type Nivel =
  | { tipo: 'frentes' }
  | { tipo: 'frente'; frenteId: number }
  | { tipo: 'tarefa'; frenteId: number; tarefaId: number }
  | { tipo: 'revisao' }

/** Para onde o "voltar" leva. A revisão volta para as frentes; a tarefa, para a lista da frente dela. */
export function voltar(n: Nivel): Nivel {
  if (n.tipo === 'tarefa') return { tipo: 'frente', frenteId: n.frenteId }
  return { tipo: 'frentes' }
}

export const nomeDaFrente = (nome: string): string => nome.charAt(0).toUpperCase() + nome.slice(1)

/** O que a rodada fez, numa frase curta (vira aviso no painel). Nada feito = diz isso, em vez de silêncio. */
export function resumoDaRodada(r: { organizados: number; perguntas: number; duplicados: number; falhas: number; lidos: number; contexto?: { tarefas: number } }): string {
  const partes: string[] = []
  if (r.organizados) partes.push(`${r.organizados} organizado${r.organizados > 1 ? 's' : ''}`)
  if (r.perguntas) partes.push(`${r.perguntas} pergunta${r.perguntas > 1 ? 's' : ''}`)
  if (r.duplicados) partes.push(`${r.duplicados} repetido${r.duplicados > 1 ? 's' : ''}`)
  if (r.falhas) partes.push(`${r.falhas} com erro`)
  if (r.contexto?.tarefas) partes.push(`contexto de ${r.contexto.tarefas} tarefa${r.contexto.tarefas > 1 ? 's' : ''}`)
  return partes.length ? partes.join(' · ') : 'Nada novo para organizar.'
}

// ------------------------------------------------------------------------------------------- editar frentes
// O backend é quem manda (nome único, 409 com tarefa aberta, pelo menos uma); isto só evita mandar o que com certeza
// volta recusado e dá a frase na hora. A comparação é a mesma do backend (`normalizar`): sem maiúscula, acento ou
// pontuação, porque é assim que o nome que o LLM devolve é casado com a frente.
export const FRENTE_NOME_MAX = 40

export function normalizarNome(nome: string): string {
  return nome
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[\W_]+/g, ' ')
    .trim()
}

/** Frase do problema com o nome, ou `null` se dá para mandar. `ignorarId`: a própria frente, ao renomear. */
export function problemaNoNomeDaFrente(nome: string, frentes: { id: number; nome: string }[], ignorarId?: number): string | null {
  const limpo = nome.trim()
  if (!limpo) return 'O nome da frente não pode ficar vazio.'
  if (!normalizarNome(limpo)) return 'O nome da frente precisa ter pelo menos uma letra ou número.'
  if (limpo.length > FRENTE_NOME_MAX) return `O nome da frente pode ter no máximo ${FRENTE_NOME_MAX} caracteres.`
  const igual = frentes.find((f) => f.id !== ignorarId && normalizarNome(f.nome) === normalizarNome(limpo))
  return igual ? `Já existe uma frente chamada “${igual.nome}”.` : null
}

/** A ordem nova (lista inteira de ids, como o backend pede) ao subir (-1) ou descer (+1) uma frente; `null` na ponta. */
export function moverFrente(ids: number[], id: number, delta: -1 | 1): number[] | null {
  const i = ids.indexOf(id)
  const j = i + delta
  if (i < 0 || j < 0 || j >= ids.length) return null
  const nova = [...ids]
  ;[nova[i], nova[j]] = [nova[j], nova[i]]
  return nova
}

/** Pode tentar apagar? A trava de verdade é o 409 do backend; isto deixa o botão desligado com o porquê no título. */
export function motivoParaNaoApagar(frente: { abertas: number }, totalDeFrentes: number): string | null {
  if (totalDeFrentes <= 1) return 'Precisa ficar pelo menos uma frente.'
  if (frente.abertas > 0) return `Tem ${frente.abertas} tarefa${frente.abertas > 1 ? 's abertas' : ' aberta'}: mova antes de apagar.`
  return null
}
