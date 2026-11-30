// "Vaga para contratar" do modo produto (decisão do chefe, 2026-11-30): a sala vaga ganha uma mesa vazia e uma faixa
// vermelha CONTRATA-SE atravessada na diagonal, como placa de "aluga-se". No hubbia completo (`ligados` null) a VAGA
// continua a de sempre.
//
// A faixa é pixel art de verdade, não um retângulo girado: `ctx.rotate` borra as bordas (antialias) e o canvas é
// ampliado sem suavização, então o borrão viraria serrilhado sujo. Em vez disso a faixa é uma escada 2:1 (sobe 1 px a
// cada 2 colunas, a diagonal clássica de pixel art) e as letras ficam em pé, cada uma na altura da faixa no seu meio.
// A conta é pura (`faixaContrataSe`) e testada; o desenho só pinta o que ela devolve.
import type { Ligados } from './ativos'
import { pixelText } from './habblaud/art/pixelfont'
import { VAGA, VAGA_CONTRATANDO, type ModeloSala } from './salas'

export interface VagaDoPredio {
  modelo: ModeloSala
  /** true = vaga para contratar (faixa no lugar do "+"). */
  contratando: boolean
}

export const VAGA_DE_SEMPRE: VagaDoPredio = { modelo: VAGA, contratando: false }
const VAGA_PARA_CONTRATAR: VagaDoPredio = { modelo: VAGA_CONTRATANDO, contratando: true }

/** Qual sala vaga o prédio usa: a de contratar só no modo produto. */
export function vagaDoPredio(ligados: Ligados): VagaDoPredio {
  return ligados === null ? VAGA_DE_SEMPRE : VAGA_PARA_CONTRATAR
}

/** Texto do catálogo quando não há ninguém para pôr na vaga. No produto não há "catálogo inteiro": há o que vem. */
export function textoSemNinguemParaAdicionar(ligados: Ligados): string {
  return ligados === null ? 'Todos os agentes do catálogo já estão no prédio.' : 'Em breve novos agentes.'
}

/**
 * Cores da faixa. O vermelho é o mesmo de `--danger` (index.css): o canvas não lê variável CSS a cada quadro, então
 * o valor mora aqui, com nome, num lugar só. Se `--danger` mudar, mude aqui junto.
 */
export const CORES_CONTRATA_SE = {
  faixa: '#ef4444', // = --danger
  borda: '#7f1d1d',
  listra: '#fee2e2',
  texto: '#ffffff',
  sombra: 'rgba(20, 12, 12, 0.32)',
} as const

export const TEXTO_CONTRATA_SE = 'contrata-se' // a fonte pixel só tem um desenho por letra (já parece maiúscula)
/** Letra desenhada em 2x (escala inteira): em 1x, 3x5 px some na sala. */
export const ESCALA_DO_TEXTO = 2
const LETRA_W = 3 * ESCALA_DO_TEXTO
const LETRA_H = 5 * ESCALA_DO_TEXTO
const AVANCO = 4 * ESCALA_DO_TEXTO
/** Espessura da faixa: borda 1 + folga 1 + listra 1 + miolo + listra 1 + folga 1 + borda 1. */
export const ESPESSURA = 22
const MARGEM = 20

export interface FaixaContrataSe {
  /** Uma entrada por coluna de pixel: x e o topo da faixa nela (coordenadas do mundo, inteiras). */
  colunas: { x: number; topo: number }[]
  /** Canto de cima à esquerda de cada letra (já na escala do texto). */
  letras: { ch: string; x: number; y: number }[]
  espessura: number
}

/**
 * Geometria da faixa sobre o piso de uma sala (x, y, w, h em px do mundo). Sobe da esquerda para a direita, centrada
 * na sala, com `MARGEM` px livres de cada lado. Puro.
 */
export function faixaContrataSe(x: number, y: number, w: number, h: number): FaixaContrataSe {
  const L = w - 2 * MARGEM
  const subida = Math.floor((L - 1) / 2)
  const y0 = y + Math.floor((h - subida - ESPESSURA) / 2)
  const topoEm = (i: number) => y0 + subida - Math.floor(i / 2)
  const colunas = Array.from({ length: L }, (_, i) => ({ x: x + MARGEM + i, topo: topoEm(i) }))
  const largura = TEXTO_CONTRATA_SE.length * AVANCO - ESCALA_DO_TEXTO
  const i0 = Math.floor((L - largura) / 2)
  const letras = [...TEXTO_CONTRATA_SE].map((ch, k) => {
    const i = i0 + k * AVANCO
    // a letra fica em pé na altura da faixa no meio dela; nas bordas da letra a faixa anda ±1 px, que cabe na folga
    const meio = topoEm(i + Math.floor(LETRA_W / 2))
    return { ch, x: x + MARGEM + i, y: meio + Math.floor((ESPESSURA - LETRA_H) / 2) }
  })
  return { colunas, letras, espessura: ESPESSURA }
}

/** Pinta a faixa (só retângulos inteiros: nítido em qualquer ampliação). */
export function desenharContrataSe(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
  const f = faixaContrataSe(x, y, w, h)
  const T = f.espessura
  const c = CORES_CONTRATA_SE
  // sombra no chão, 2 px abaixo: dá a ideia de placa encostada, não de tinta no piso
  ctx.fillStyle = c.sombra
  for (const col of f.colunas) ctx.fillRect(col.x, col.topo + T, 1, 2)
  for (const col of f.colunas) {
    ctx.fillStyle = c.borda
    ctx.fillRect(col.x, col.topo, 1, T)
    ctx.fillStyle = c.faixa
    ctx.fillRect(col.x, col.topo + 1, 1, T - 2)
    ctx.fillStyle = c.listra
    ctx.fillRect(col.x, col.topo + 3, 1, 1)
    ctx.fillRect(col.x, col.topo + T - 4, 1, 1)
  }
  // pontas da faixa na borda escura (sem isso o fim parece cortado por engano)
  ctx.fillStyle = c.borda
  for (const col of [f.colunas[0], f.colunas[f.colunas.length - 1]]) ctx.fillRect(col.x, col.topo, 1, T)
  for (const l of f.letras) {
    ctx.save()
    ctx.translate(l.x, l.y)
    ctx.scale(ESCALA_DO_TEXTO, ESCALA_DO_TEXTO)
    pixelText(ctx, l.ch, 0, 0, c.texto)
    ctx.restore()
  }
}
