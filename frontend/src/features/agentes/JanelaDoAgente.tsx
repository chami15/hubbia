// A moldura de menu de jogo (hoje, a da Pauta): sobe de baixo, com o escritório escurecido e vivo atrás. O miolo é do agente,
// inclusive o "voltar"; daqui são só a moldura, a placa com o retrato e fechar (✕ ou clicar fora; Esc é do Escritorio).
import type { ReactNode } from 'react'
import type { AgenteVisual } from '../predio/agentes'
import { RetratoAgente } from './RetratoAgente'
import './janela.css'

export function JanelaDoAgente({ agente, saindo, aoFechar, children }: { agente: AgenteVisual; saindo?: boolean; aoFechar: () => void; children: ReactNode }) {
  return (
    // `inert` na saída: um clique nos 200 ms em que ela desce não pode abrir nem salvar nada
    <div className="janela-camada" data-saindo={saindo || undefined} inert={saindo}>
      <div className="janela-veu" onClick={aoFechar} />
      <section className="janela" aria-label={agente.nome}>
        <div className="janela-moldura" style={{ inset: 0, background: '#0b0c10' }} />
        <div className="janela-moldura" style={{ inset: 4, background: 'var(--moldura)' }} />
        <div className="janela-moldura" style={{ inset: 8, background: 'var(--moldura-sombra)' }} />
        <div className="janela-moldura" style={{ inset: 14, background: '#0b0c10' }} />
        {['tl', 'tr', 'bl', 'br'].map((canto) => <i key={canto} className={`janela-prego janela-${canto}`} />)}
        <div className="janela-placa">
          <RetratoAgente agente={agente} tamanho={44} anel={0} />
          {agente.nome}
        </div>
        <div className="janela-moldura janela-miolo">{children}</div>
        <button type="button" className="janela-x" onClick={aoFechar} aria-label={`fechar ${agente.nome} e voltar ao escritório`}>✕</button>
      </section>
    </div>
  )
}
