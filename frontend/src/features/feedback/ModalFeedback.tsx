// Modal de feedback: tipo, título (uma linha) e descrição. Nada mais, sem LLM. Vai junto só o painel aberto e a versão
// do app (contexto técnico, sem conteúdo da Pauta). Link para a política de privacidade logo abaixo do envio.
import { useEffect, useRef, useState } from 'react'
import { mensagemDeErro } from '../../api/client'
import { useEnviarFeedback } from '../../hooks/useFeedback'
import { URL_PRIVACIDADE, VERSAO_APP } from '../../links'
import type { TipoFeedback } from '../../types/feedback'
import { DESCRICAO_MAX, TIPOS, TITULO_MAX, montarFeedback, problemaNoFeedback } from './formulario'

const CAMPO: React.CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  background: 'var(--deck-2)',
  border: '1px solid var(--deck-line)',
  borderRadius: 6,
  color: 'var(--ink)',
  font: 'inherit',
  fontSize: 13,
  padding: '8px 10px',
  colorScheme: 'dark',
}

export function ModalFeedback({ painel, aoFechar }: { painel: string | null; aoFechar: () => void }) {
  const [tipo, setTipo] = useState<TipoFeedback>('bug')
  const [titulo, setTitulo] = useState('')
  const [descricao, setDescricao] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const enviar = useEnviarFeedback()
  const primeiroCampo = useRef<HTMLInputElement>(null)
  useEffect(() => primeiroCampo.current?.focus(), [])

  function submeter(e: React.FormEvent) {
    e.preventDefault()
    const problema = problemaNoFeedback(titulo, descricao)
    if (problema) return setErro(problema)
    setErro(null)
    enviar.mutate(montarFeedback(tipo, titulo, descricao, painel, VERSAO_APP), { onError: (err) => setErro(mensagemDeErro(err)) })
  }

  return (
    <>
      <div onClick={aoFechar} style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.55)', zIndex: 80 }} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="enviar feedback"
        style={{
          position: 'absolute',
          zIndex: 81,
          top: '50%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
          width: 'min(440px, calc(100% - 32px))',
          background: 'var(--deck)',
          border: '1px solid var(--deck-line)',
          borderRadius: 'var(--radius-deck)',
          padding: 18,
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
          fontFamily: 'var(--fonte-corpo)',
          color: 'var(--ink)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <strong style={{ fontFamily: 'var(--fonte-display)', fontSize: 15 }}>Achou um bug ou teve uma ideia?</strong>
          <button onClick={aoFechar} aria-label="fechar feedback" style={{ background: 'none', border: 0, color: 'var(--ink-dim)', fontSize: 18, cursor: 'pointer' }}>
            ×
          </button>
        </div>

        {enviar.isSuccess ? (
          <>
            <div role="status" style={{ fontSize: 14, color: 'var(--good)' }}>Recebido. Obrigado por contar!</div>
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button onClick={aoFechar} style={botao(true)}>fechar</button>
            </div>
          </>
        ) : (
          <form onSubmit={submeter} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <fieldset style={{ border: 0, padding: 0, margin: 0, display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              <legend style={{ fontSize: 11.5, color: 'var(--ink-dim)', marginBottom: 6 }}>tipo</legend>
              {TIPOS.map((t) => (
                <label
                  key={t.valor}
                  style={{
                    fontSize: 12.5,
                    padding: '6px 10px',
                    borderRadius: 6,
                    cursor: 'pointer',
                    border: `1px solid ${tipo === t.valor ? 'var(--accent)' : 'var(--deck-line)'}`,
                    background: tipo === t.valor ? 'rgba(var(--accent-rgb), 0.12)' : 'transparent',
                  }}
                >
                  <input type="radio" name="tipo" value={t.valor} checked={tipo === t.valor} onChange={() => setTipo(t.valor)} style={{ marginRight: 6 }} />
                  {t.rotulo}
                </label>
              ))}
            </fieldset>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 11.5, color: 'var(--ink-dim)' }}>
              título
              <input ref={primeiroCampo} value={titulo} maxLength={TITULO_MAX} onChange={(e) => setTitulo(e.target.value)} placeholder="Em uma linha: o que aconteceu ou o que você quer" style={CAMPO} />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 11.5, color: 'var(--ink-dim)' }}>
              descrição (opcional)
              <textarea value={descricao} maxLength={DESCRICAO_MAX} rows={5} onChange={(e) => setDescricao(e.target.value)} placeholder="O que você fez, o que esperava, o que aconteceu" style={{ ...CAMPO, resize: 'vertical' }} />
            </label>
            {erro && <div role="alert" style={{ fontSize: 12.5, color: 'var(--danger)' }}>{erro}</div>}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
              <a href={URL_PRIVACIDADE} target="_blank" rel="noreferrer" style={{ fontSize: 11.5, color: 'var(--ink-dim)' }}>
                política de privacidade
              </a>
              <div style={{ display: 'flex', gap: 8 }}>
                <button type="button" onClick={aoFechar} style={botao(false)}>cancelar</button>
                <button type="submit" disabled={enviar.isPending || !titulo.trim()} style={{ ...botao(true), opacity: enviar.isPending || !titulo.trim() ? 0.5 : 1 }}>
                  {enviar.isPending ? 'enviando…' : 'enviar'}
                </button>
              </div>
            </div>
            <div style={{ fontSize: 11, color: 'var(--ink-faint)' }}>Vai junto só qual tela estava aberta e a versão do app. Nada do que você escreveu na Pauta.</div>
          </form>
        )}
      </div>
    </>
  )
}

function botao(principal: boolean): React.CSSProperties {
  return {
    font: 'inherit',
    fontSize: 12.5,
    fontWeight: 600,
    padding: '7px 14px',
    borderRadius: 6,
    cursor: 'pointer',
    border: principal ? '1px solid var(--good)' : '1px solid var(--deck-line)',
    background: principal ? 'var(--good)' : 'transparent',
    color: principal ? '#0b0e14' : 'var(--ink)',
  }
}
