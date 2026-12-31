// Lógica pura do painel da Pauta (testada em __testes__/logica.test.ts): prazo em palavras, a lista
// separada por data e o editar áreas. Nada aqui toca DOM nem API.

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

// ------------------------------------------------------------------------------------------- a lista
// Uma lista só, de todas as áreas, separada por QUANDO: "o que tem para hoje?" se responde olhando, sem abrir área por
// área (no teste de uso ninguém achava onde a tarefa tinha ido parar).
export type ChaveGrupo = 'atrasadas' | 'hoje' | 'semana' | 'depois' | 'sem-data'
const TITULO_GRUPO: Record<ChaveGrupo, string> = {
  atrasadas: 'Atrasadas', hoje: 'Hoje', semana: 'Próximos 7 dias', depois: 'Mais para frente', 'sem-data': 'Sem data',
}

export interface NaLista {
  titulo: string
  prazo: string | null
  status: 'aberta' | 'feita' | 'arquivada'
  frente_id: number
  exemplo?: boolean
}

/** As abertas por data (grupo vazio não aparece) e, à parte, as que já saíram da frente. A ordem que veio se mantém.
 *  Exemplo tem lugar próprio, no fim: misturado, ele "vencia" e dava bronca por uma tarefa que nem é da pessoa. */
export function agrupar<T extends NaLista>(tarefas: T[], hoje: Date): { grupos: { chave: ChaveGrupo; titulo: string; tarefas: T[] }[]; exemplos: T[]; terminadas: T[] } {
  const por: Record<ChaveGrupo, T[]> = { atrasadas: [], hoje: [], semana: [], depois: [], 'sem-data': [] }
  for (const t of tarefas) {
    if (t.status !== 'aberta' || t.exemplo) continue
    const dias = t.prazo ? diasAte(t.prazo, hoje) : null
    por[dias === null ? 'sem-data' : dias < 0 ? 'atrasadas' : dias === 0 ? 'hoje' : dias <= 7 ? 'semana' : 'depois'].push(t)
  }
  const chaves = Object.keys(por) as ChaveGrupo[]
  return {
    grupos: chaves.filter((c) => por[c].length).map((chave) => ({ chave, titulo: TITULO_GRUPO[chave], tarefas: por[chave] })),
    exemplos: tarefas.filter((t) => t.exemplo && t.status === 'aberta'),
    terminadas: tarefas.filter((t) => t.status !== 'aberta'),
  }
}

/** "1 atrasada e 2 para hoje", o atalho embaixo da prateleira. `null` quando não há nada com pressa. */
export function resumoUrgente(tarefas: NaLista[], hoje: Date): string | null {
  const { grupos } = agrupar(tarefas, hoje)
  const quantas = (c: ChaveGrupo) => grupos.find((g) => g.chave === c)?.tarefas.length ?? 0
  const atrasadas = quantas('atrasadas')
  const deHoje = quantas('hoje')
  return [atrasadas && vezes(atrasadas, 'atrasada', 'atrasadas'), deHoje && `${deHoje} para hoje`].filter(Boolean).join(' e ') || null
}

/** Área escolhida (null = todas) e busca pelo título, sem ligar para acento nem maiúscula. */
export function filtrar<T extends NaLista>(tarefas: T[], frenteId: number | null, busca: string): T[] {
  const alvo = normalizarNome(busca)
  return tarefas.filter((t) => (frenteId === null || t.frente_id === frenteId) && (!alvo || normalizarNome(t.titulo).includes(alvo)))
}

/** Tudo o que foi escrito e que o título e o resumo não mostram fica à vista, como nota: no teste de uso o "vestido M" e
 *  o "10h" sumiam e a pessoa concluía que o app tinha perdido. O despejo inteiro (`duplicada`) mistura assuntos: fora. */
export function notasSoltas<T extends { id: number; texto: string; status: string }>(textos: T[], contexto: { fontes: number[] }[], titulo: string): T[] {
  const resumidas = new Set(contexto.flatMap((c) => c.fontes))
  return textos.filter((t) => t.status !== 'duplicada' && !resumidas.has(t.id) && normalizarNome(t.texto) !== normalizarNome(titulo)).reverse()
}

export const nomeDaFrente = (nome: string): string => nome.charAt(0).toUpperCase() + nome.slice(1)

const vezes = (n: number, um: string, muitos: string) => `${n} ${n === 1 ? um : muitos}`

/** O que a Pauta fez com o despejo, em uma frase. A lista de onde cada coisa foi parar vem logo abaixo (`destinos`). */
export function resumoDaRodada(r: { perguntas: number; duplicados: number; falhas: number; devolvidos?: number; destinos?: { nova: boolean }[] }): string {
  const novas = r.destinos?.filter((d) => d.nova).length ?? 0
  const juntas = (r.destinos?.length ?? 0) - novas
  const partes: string[] = []
  if (novas) partes.push(vezes(novas, 'tarefa nova', 'tarefas novas'))
  if (juntas) partes.push(`juntei ${vezes(juntas, 'coisa', 'coisas')} em tarefa que já existia`)
  if (r.duplicados) partes.push(vezes(r.duplicados, 'repetido', 'repetidos'))
  if (r.falhas) partes.push(`${r.falhas} que não consegui ler`)
  if (r.devolvidos) partes.push(`${r.devolvidos} para a próxima`)
  if (partes.length) partes[0] = partes[0][0].toUpperCase() + partes[0].slice(1)
  return partes.length ? partes.join(', ') + '.' : r.perguntas ? 'Preciso de uma resposta sua:' : 'Nada novo para organizar.'
}

// ------------------------------------------------------------------------------------------- editar áreas
// Na tela é "área" (no teste de uso "frente" não disse nada a ninguém); no código e no banco continua `frente`.
// O backend é quem manda (nome único, 409 com tarefa aberta, pelo menos uma); isto só evita mandar o que com certeza
// volta recusado e dá a frase na hora. A comparação é a mesma do backend (`normalizar`): sem maiúscula, acento ou
// pontuação, porque é assim que o nome que o LLM devolve é casado com a frente.
export const FRENTE_NOME_MAX = 40
export const FRENTES_MAX = 12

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
  if (!limpo) return 'O nome da área não pode ficar vazio.'
  if (!normalizarNome(limpo)) return 'O nome da área precisa ter pelo menos uma letra ou número.'
  if (limpo.length > FRENTE_NOME_MAX) return `O nome da área pode ter no máximo ${FRENTE_NOME_MAX} caracteres.`
  const igual = frentes.find((f) => f.id !== ignorarId && normalizarNome(f.nome) === normalizarNome(limpo))
  return igual ? `Já existe uma área chamada “${igual.nome}”.` : null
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
  if (totalDeFrentes <= 1) return 'Precisa ficar pelo menos uma área.'
  if (frente.abertas > 0) return `Tem ${frente.abertas} tarefa${frente.abertas > 1 ? 's abertas' : ' aberta'}: mova antes de apagar.`
  return null
}
