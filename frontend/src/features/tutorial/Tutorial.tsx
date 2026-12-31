// Tutorial de primeira visita (estilo tutorial de jogo): a tela escurece, um recorte destaca um elemento por vez e uma
// caixa em pixel art explica. A lógica (passos, transições, "já viu", geometria) está em passos.ts; aqui só se mede o
// alvo e desenha.
//
// O alvo é medido a cada quadro: o painel abre com animação, o prédio reescala com a janela e o chefe vai mudar o
// layout. Medir uma vez deixaria o recorte no lugar errado. Tudo por cima tem `pointer-events: none`, menos a caixa:
// a pessoa clica de verdade na sala e nos botões destacados (é o jeito de aprender).
import { useEffect, useRef, useState } from 'react'
import type { Mundo } from '../predio/mundo'
import { Botao, Caixa } from '../pauta/pixel'
import { FONTE, FONTE_TITULO } from '../pauta/estilos'
import { URL_PRIVACIDADE } from '../../links'
import { PASSOS, acaoDoProximo, ehUltimo, posicaoDaCaixa, recorte, type Alvo, type Retangulo } from './passos'

const ESCURO = 'rgba(5, 6, 10, 0.72)'
const LARGURA_CAIXA = 340

function medir(alvo: Alvo, mundo: Mundo | null): Retangulo | null {
  if (alvo.tipo === 'sala') return mundo?.salaNaTela(alvo.agente) ?? null
  const r = achar(alvo.chave)?.getBoundingClientRect()
  return r ? { x: r.left, y: r.top, w: r.width, h: r.height } : null
}

/** O primeiro alvo que está na tela: a Pauta deixa a página de início montada e escondida atrás da página aberta. */
function achar(chave: string): Element | undefined {
  return [...document.querySelectorAll(`[data-tutorial="${chave}"]`)].find((el) => el.getClientRects().length > 0)
}

const iguais = (a: Retangulo | null, b: Retangulo | null) =>
  a === b || (!!a && !!b && Math.round(a.x) === Math.round(b.x) && Math.round(a.y) === Math.round(b.y) && Math.round(a.w) === Math.round(b.w) && Math.round(a.h) === Math.round(b.h))

export function Tutorial({ passo, mundo, aoAbrirPauta, aoAvancar, aoPular }: {
  passo: number
  mundo: Mundo | null
  aoAbrirPauta: () => void
  aoAvancar: () => void
  aoPular: () => void
}) {
  const p = PASSOS[passo]
  const [alvo, setAlvo] = useState<Retangulo | null>(null)
  const [tela, setTela] = useState({ w: window.innerWidth, h: window.innerHeight })
  const caixaRef = useRef<HTMLDivElement>(null)
  const [alturaCaixa, setAlturaCaixa] = useState(140)

  useEffect(() => {
    let quadro = 0
    const laco = () => {
      const r = medir(p.alvo, mundo)
      setAlvo((antes) => (iguais(antes, r) ? antes : r))
      setTela((antes) => (antes.w === window.innerWidth && antes.h === window.innerHeight ? antes : { w: window.innerWidth, h: window.innerHeight }))
      const h = caixaRef.current?.offsetHeight
      if (h) setAlturaCaixa((antes) => (antes === h ? antes : h))
      quadro = requestAnimationFrame(laco)
    }
    laco()
    return () => cancelAnimationFrame(quadro)
  }, [p, mundo])

  // alvo fora da vista (tela pequena, lista abaixo da dobra): traz para dentro antes de apontar
  useEffect(() => {
    if (p.alvo.tipo === 'elemento') achar(p.alvo.chave)?.scrollIntoView({ block: 'nearest' })
  }, [p])

  const buraco = alvo ? recorte(alvo, tela) : null
  const caixa = posicaoDaCaixa(buraco, { w: LARGURA_CAIXA, h: alturaCaixa }, tela)
  const acao = acaoDoProximo(passo)

  return (
    <div aria-live="polite" style={{ position: 'fixed', inset: 0, zIndex: 90, pointerEvents: 'none' }}>
      {buraco ? (
        // o "recorte": uma caixa transparente cuja sombra gigante escurece todo o resto
        <div
          data-testid="tutorial-recorte"
          style={{
            position: 'absolute',
            left: buraco.x,
            top: buraco.y,
            width: buraco.w,
            height: buraco.h,
            boxShadow: `0 0 0 9999px ${ESCURO}`,
            outline: '2px dashed var(--pauta)',
            outlineOffset: 2,
          }}
        />
      ) : (
        <div style={{ position: 'absolute', inset: 0, background: ESCURO }} />
      )}

      <div ref={caixaRef} role="dialog" aria-label="tutorial" style={{ position: 'absolute', left: caixa.x, top: caixa.y, width: LARGURA_CAIXA, pointerEvents: 'auto' }}>
        <Caixa cor="var(--pauta)" style={{ display: 'flex', flexDirection: 'column', gap: 10, fontFamily: FONTE, color: 'var(--ink)' }}>
          <div style={{ fontFamily: FONTE_TITULO, fontSize: 11, letterSpacing: '0.09em', textTransform: 'uppercase', color: 'var(--pauta)' }}>
            tutorial · {passo + 1} de {PASSOS.length}
          </div>
          <div style={{ fontSize: 15, lineHeight: 1.45 }}>{p.texto}</div>
          {ehUltimo(passo) && (
            <a href={URL_PRIVACIDADE} target="_blank" rel="noreferrer" style={{ fontSize: 12, color: 'var(--ink-dim)' }}>
              Como cuido dos seus dados: política de privacidade
            </a>
          )}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            {ehUltimo(passo) ? <span /> : <Botao pequeno cor="var(--ink-dim)" onClick={aoPular}>pular</Botao>}
            <Botao cheio onClick={acao === 'abrir-painel' ? aoAbrirPauta : aoAvancar}>
              {acao === 'concluir' ? 'entendi' : 'próximo'}
            </Botao>
          </div>
        </Caixa>
      </div>
    </div>
  )
}
