// Estilos do painel do Safra. As peças pixel (Caixa, Botao, Barra, Rotulo) e o campo vêm da Pauta, para os dois painéis
// falarem a mesma língua visual (pedido do chefe: "uma arte mais pixel art"); aqui só a cor e o que é do Safra.
import type { CSSProperties } from 'react'
export { CAMPO, FONTE, FONTE_TITULO } from '../pauta/estilos'

export const COR = 'var(--safra)'
export const BOM = 'var(--good)'
export const RUIM = 'var(--danger)'
export const ATENCAO = 'var(--official)'

export const LINHA: CSSProperties = { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }
export const PEQUENO: CSSProperties = { fontSize: 13, color: 'var(--ink-dim)', lineHeight: 1.5 }
