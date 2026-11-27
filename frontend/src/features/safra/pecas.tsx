// Peças pequenas do painel do Safra: campo com rótulo, chips de escolha e a lista de avisos.
import type { ReactNode } from 'react'
import { Botao } from '../pauta/pixel'
import { ATENCAO, CAMPO, COR, FONTE } from './estilos'

export function Campo({ rotulo, valor, aoMudar, aoSair, tipo = 'text', placeholder, largura, dica }: {
  rotulo: string
  valor: string
  aoMudar: (v: string) => void
  aoSair?: () => void
  tipo?: 'text' | 'number' | 'date' | 'month'
  placeholder?: string
  largura?: number
  dica?: string
}) {
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: 'var(--ink-dim)', width: largura, minWidth: 0, flex: largura ? undefined : 1 }}>
      {rotulo}
      <input
        type={tipo}
        value={valor}
        placeholder={placeholder}
        inputMode={tipo === 'text' && placeholder?.startsWith('R$') ? 'decimal' : undefined}
        onChange={(e) => aoMudar(e.target.value)}
        onBlur={aoSair}
        style={CAMPO}
      />
      {dica && <span style={{ fontSize: 11, color: 'var(--ink-faint)' }}>{dica}</span>}
    </label>
  )
}

export function Escolha<T extends string>({ opcoes, valor, aoEscolher, rotulo }: {
  opcoes: { valor: T; rotulo: string; dica?: string }[]
  valor: T | null
  aoEscolher: (v: T) => void
  rotulo: string
}) {
  return (
    <div role="radiogroup" aria-label={rotulo} style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
      {opcoes.map((o) => (
        <Botao key={o.valor} pequeno cor={COR} cheio={valor === o.valor} titulo={o.dica} onClick={() => aoEscolher(o.valor)}>
          {o.rotulo}
        </Botao>
      ))}
    </div>
  )
}

export function Avisos({ lista }: { lista: string[] }) {
  if (!lista.length) return null
  return (
    <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 4 }}>
      {lista.map((a) => (
        <li key={a} style={{ fontSize: 13, color: ATENCAO, fontFamily: FONTE }}>! {a}</li>
      ))}
    </ul>
  )
}

export function Valor({ children, cor }: { children: ReactNode; cor?: string }) {
  return <strong style={{ fontSize: 15, color: cor ?? 'var(--ink)', fontWeight: 400 }}>{children}</strong>
}
