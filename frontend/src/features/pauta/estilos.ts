// Constantes e funções de estilo do painel da Pauta (separadas dos componentes de pixel.tsx por causa do fast refresh).
import type { CSSProperties } from 'react'

export const COR = 'var(--pauta)'
export const PAPEL = '#fff3b0' // o post-it
export const TINTA_PAPEL = '#3a2f12'
export const CONTORNO = '#0b0c10'
// Fonte legível, a mesma dos outros painéis (pedido do chefe, 2026-11-28: a fonte pixel "mal dá para enxergar").
// A pixel art fica nas bordas, nos ícones e no prédio; texto que se LÊ usa a fonte do corpo, e rótulo/botão a de títulos.
export const FONTE = 'var(--fonte-corpo)'
export const FONTE_TITULO = 'var(--fonte-display), ui-monospace, SFMono-Regular, Menlo, monospace'

/** Retângulo com os cantos cortados em degraus de `s` px: o "arredondado" da pixel art (mesmo da bolha da Vita). */
export function degraus(s: number): string {
  const d = s * 2
  return `polygon(0 ${d}px, ${s}px ${d}px, ${s}px ${s}px, ${d}px ${s}px, ${d}px 0, calc(100% - ${d}px) 0, calc(100% - ${d}px) ${s}px, calc(100% - ${s}px) ${s}px, calc(100% - ${s}px) ${d}px, 100% ${d}px, 100% calc(100% - ${d}px), calc(100% - ${s}px) calc(100% - ${d}px), calc(100% - ${s}px) calc(100% - ${s}px), calc(100% - ${d}px) calc(100% - ${s}px), calc(100% - ${d}px) 100%, ${d}px 100%, ${d}px calc(100% - ${s}px), ${s}px calc(100% - ${s}px), ${s}px calc(100% - ${d}px), 0 calc(100% - ${d}px))`
}

/** O ícone de cada frente; frente nova (criada depois) usa o post-it. */
export function iconeDaFrente(nome: string): 'trabalho' | 'faculdade' | 'pessoal' | 'postit' {
  const n = nome.toLowerCase() // renomear "trabalho" para "Trabalho" não pode trocar o ícone
  return n === 'trabalho' || n === 'faculdade' || n === 'pessoal' ? n : 'postit'
}

export const COR_PRAZO = { vencido: 'var(--danger)', perto: 'var(--pauta)', normal: 'var(--ink-dim)' } as const

export const CAMPO: CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  background: '#0a0b0e',
  border: '2px solid var(--deck-line)',
  borderRadius: 0,
  color: 'var(--ink)',
  fontFamily: FONTE,
  fontSize: 15,
  padding: '9px 11px',
  colorScheme: 'dark',
}
