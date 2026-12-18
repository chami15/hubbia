// "Reduzir movimento" no prédio: a decisão pura de cada quadro (o mundo lê o matchMedia e obedece).
// Regra de CSS não alcança canvas, então quem congela a cena é o laço: com a preferência ligada a
// simulação não avança e o desenho usa o tempo congelado — agentes parados onde estão, mas status,
// balões, hover e cliques continuam respondendo (o quadro continua sendo desenhado).
export const CONSULTA_MOVIMENTO_REDUZIDO = '(prefers-reduced-motion: reduce)'

type Consultar = (consulta: string) => { matches: boolean } | undefined

/** A preferência do sistema agora. Sem matchMedia (teste, navegador antigo), movimento normal. */
export function movimentoReduzido(
  consultar: Consultar = (q) => (typeof window !== 'undefined' ? window.matchMedia?.(q) : undefined),
): boolean {
  return consultar(CONSULTA_MOVIMENTO_REDUZIDO)?.matches ?? false
}

export interface ControleMovimento {
  /** Decide o quadro: avançar a simulação? E qual tempo o desenho usa (congelado, se reduzido). */
  quadro: (reduzido: boolean, tReal: number) => { avancar: boolean; tVisual: number }
  /** O tempo do último quadro desenhado (clique e âncora enxergam a cena como ela está na tela). */
  tempoVisual: () => number
}

export function criarControleMovimento(): ControleMovimento {
  let tVisual = 0
  return {
    quadro: (reduzido, tReal) => {
      if (!reduzido) tVisual = tReal
      return { avancar: !reduzido, tVisual }
    },
    tempoVisual: () => tVisual,
  }
}
