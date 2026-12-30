// A tarefa aberta: título, área e prazo (tudo editável ali mesmo), a ajuda da Pauta, os passos e as notas.
import { useState } from 'react'
import { mensagemDeErro } from '../../api/client'
import {
  useAdicionarItem, useAtualizarContexto, useEditarTarefa, useMarcarItem, useRegistrarTexto, useRemoverItem,
  useResolverSugestao, useSepararTexto, useSugerir, useTarefa,
} from '../../hooks/usePauta'
import type { Frente, Sugestao, Tarefa } from '../../types/pauta'
import type { Avisar, MudarStatus } from './PainelPauta'
import { nomeDaFrente, notasSoltas, prazoEmPalavras } from './logica'
import { Botao, Icone, Marcar, Rotulo } from './pixel'
import { CAMPO, COR_PRAZO, PAPEL, TINTA_PAPEL, degraus } from './estilos'

export function DetalheTarefa({ tarefaId, frentes, avisar, aoAbrir, mudarStatus }: { mudarStatus: MudarStatus; tarefaId: number; frentes: Frente[]; avisar: Avisar; aoAbrir: (id: number) => void }) {
  const { data: t, isLoading, error } = useTarefa(tarefaId)
  if (isLoading) return <Rotulo>carregando…</Rotulo>
  if (error || !t) return <div style={{ color: 'var(--danger)', fontSize: 14 }}>{mensagemDeErro(error)}</div>
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <Cabecalho t={t} frentes={frentes} avisar={avisar} mudarStatus={mudarStatus} />
      <AjudaDaPauta t={t} avisar={avisar} />
      <Passos t={t} avisar={avisar} />
      <Notas t={t} avisar={avisar} aoAbrir={aoAbrir} />
      {t.contexto.length > 0 && (
        <details>
          <summary className="pauta-resumo">O que você escreveu</summary>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8 }}>
            {t.textos.map((x) => (
              <div key={x.id} style={{ whiteSpace: 'pre-wrap', borderLeft: '2px solid var(--deck-line)', paddingLeft: 8, color: 'var(--ink-dim)', fontSize: 14 }}>{x.texto}</div>
            ))}
          </div>
        </details>
      )}
    </div>
  )
}

function Cabecalho({ t, frentes, avisar, mudarStatus }: { t: Tarefa; frentes: Frente[]; avisar: Avisar; mudarStatus: MudarStatus }) {
  const mudar = (novo: 'aberta' | 'feita' | 'arquivada') => mudarStatus(t, novo)
  const editar = useEditarTarefa()
  const [titulo, setTitulo] = useState(t.titulo)
  const erro = (e: unknown) => avisar(mensagemDeErro(e), true)
  const prazo = t.status === 'aberta' && !t.exemplo ? prazoEmPalavras(t.prazo, new Date()) : null
  const salvarTitulo = () => {
    const novo = titulo.trim()
    if (!novo) return setTitulo(t.titulo)
    if (novo !== t.titulo) editar.mutate({ id: t.id, titulo: novo }, { onError: (e) => { erro(e); setTitulo(t.titulo) } })
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <textarea
        aria-label="título da tarefa"
        className="pauta-titulo"
        value={titulo}
        rows={1}
        maxLength={120}
        onChange={(e) => setTitulo(e.target.value.replace(/\n/g, ' '))}
        onBlur={salvarTitulo}
        onKeyDown={(e) => {
          if (e.key !== 'Enter') return
          e.preventDefault()
          e.currentTarget.blur()
        }}
        style={{ textDecoration: t.status === 'feita' ? 'line-through' : undefined }}
      />
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', fontSize: 14 }}>
        <label className="pauta-campo-curto">
          área
          <select
            aria-label="área da tarefa"
            value={t.frente_id}
            disabled={editar.isPending}
            onChange={(e) => {
              const destino = Number(e.target.value)
              editar.mutate({ id: t.id, frente_id: destino }, { onSuccess: (nova) => avisar(`Agora está em ${nomeDaFrente(nova.frente)}.`), onError: erro })
            }}
            style={{ ...CAMPO, width: 'auto' }}
          >
            {!frentes.some((f) => f.id === t.frente_id) && <option value={t.frente_id}>{nomeDaFrente(t.frente)}</option>}
            {frentes.map((f) => <option key={f.id} value={f.id}>{nomeDaFrente(f.nome)}</option>)}
          </select>
        </label>
        <label className="pauta-campo-curto">
          prazo
          {/* key: o prazo pode mudar por fora (a Pauta leu num texto) e o campo é não controlado, para dar para digitar a data */}
          <input
            key={t.prazo ?? ''}
            aria-label="prazo da tarefa"
            type="date"
            defaultValue={t.prazo?.slice(0, 10) ?? ''}
            onBlur={(e) => {
              const novo = e.target.value || null
              if (novo !== (t.prazo?.slice(0, 10) ?? null)) editar.mutate({ id: t.id, prazo: novo }, { onError: erro })
            }}
            style={{ ...CAMPO, width: 'auto' }}
          />
        </label>
        {prazo && <span style={{ color: COR_PRAZO[prazo.tom] }}>{prazo.texto}</span>}
      </div>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        {t.status === 'aberta' ? (
          <>
            <Botao cheio={t.tudo_feito} cor="var(--good)" onClick={() => mudar('feita')}>{t.tudo_feito ? 'tudo pronto, concluir' : 'concluir'}</Botao>
            <Botao cor="var(--ink-dim)" onClick={() => mudar('arquivada')} titulo="Sai da lista, nada é apagado">deixar de lado</Botao>
          </>
        ) : (
          <>
            <span style={{ fontSize: 14, color: 'var(--ink-dim)' }}>{t.status === 'feita' ? 'Concluída.' : 'Deixada de lado.'}</span>
            <Botao onClick={() => mudar('aberta')}>reabrir</Botao>
          </>
        )}
      </div>
    </div>
  )
}

/** A ajuda como um post-it colado na tarefa: por onde começar, como (até 3 linhas) e por que agora. */
function AjudaDaPauta({ t, avisar }: { t: Tarefa; avisar: Avisar }) {
  const sugerir = useSugerir()
  const resolver = useResolverSugestao()
  if (t.status !== 'aberta') return null
  const pedir = () => sugerir.mutate(t.id, { onError: (e) => avisar(mensagemDeErro(e), true) })
  if (!t.sugestao) {
    return (
      <div>
        <Botao onClick={pedir} desligado={sugerir.isPending}>
          <Icone nome="lampada" /> {sugerir.isPending ? 'pensando…' : 'por onde eu começo?'}
        </Botao>
      </div>
    )
  }
  const s = t.sugestao
  return (
    <PostIt s={s} pensando={sugerir.isPending} aoRefazer={pedir}
      aoResolver={(aceitar) => resolver.mutate({ id: s.id, aceitar }, { onSuccess: () => aceitar && avisar('Está nos passos.'), onError: (e) => avisar(mensagemDeErro(e), true) })} />
  )
}

function PostIt({ s, pensando, aoRefazer, aoResolver }: { s: Sugestao; pensando: boolean; aoRefazer: () => void; aoResolver: (aceitar: boolean) => void }) {
  return (
    <div style={{ background: '#b8860b', clipPath: degraus(2), padding: 2, maxWidth: 520, boxShadow: '4px 4px 0 #0b0c10' }}>
      <div style={{ background: PAPEL, color: TINTA_PAPEL, clipPath: degraus(2), padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <Icone nome="lampada" cor="#d97706" escala={2} />
          <span style={{ fontSize: 12, letterSpacing: '0.08em', textTransform: 'uppercase', opacity: 0.75 }}>comece por aqui</span>
          {s.atual === false && <span style={{ fontSize: 12, color: '#b91c1c' }}>a tarefa mudou</span>}
        </div>
        <div style={{ fontSize: 17, fontWeight: 700, lineHeight: 1.25 }}>{s.proximo_passo}</div>
        {s.como.length > 0 && (
          <ol style={{ margin: 0, paddingLeft: 20, fontSize: 14, lineHeight: 1.4 }}>
            {s.como.map((c, i) => <li key={i}>{c}</li>)}
          </ol>
        )}
        {s.por_que && <div style={{ fontSize: 13, opacity: 0.8 }}>{s.por_que}</div>}
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <Botao pequeno cheio cor={TINTA_PAPEL} tinta={PAPEL} onClick={() => aoResolver(true)}>pôr nos passos</Botao>
          <Botao pequeno cor={TINTA_PAPEL} onClick={() => aoResolver(false)}>não ajudou</Botao>
          {s.atual === false && <Botao pequeno cor={TINTA_PAPEL} onClick={aoRefazer} desligado={pensando}>{pensando ? 'pensando…' : 'sugerir de novo'}</Botao>}
        </div>
      </div>
    </div>
  )
}

function Passos({ t, avisar }: { t: Tarefa; avisar: Avisar }) {
  const marcar = useMarcarItem()
  const remover = useRemoverItem()
  const adicionar = useAdicionarItem()
  const [novo, setNovo] = useState('')
  const erro = (e: unknown) => avisar(mensagemDeErro(e), true)
  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <Rotulo>Passos{t.itens_total > 0 && ` · ${t.itens_feitos} de ${t.itens_total}`}</Rotulo>
      {t.checklist.map((i) => (
        <div key={i.id} className="pauta-passo">
          <Marcar feito={i.feito} rotulo={i.texto} onChange={(v) => marcar.mutate({ id: i.id, feito: v }, { onError: erro })} />
          <span style={{ flex: 1, textDecoration: i.feito ? 'line-through' : undefined, color: i.feito ? 'var(--ink-dim)' : undefined }}>{i.texto}</span>
          <button type="button" aria-label={`remover ${i.texto}`} className="pauta-x"
            onClick={() => remover.mutate(i.id, {
              onSuccess: () => avisar('Passo removido.', false, { rotulo: 'desfazer', fazer: () => adicionar.mutate({ tarefaId: t.id, texto: i.texto }, { onError: erro }) }),
              onError: erro,
            })}>×</button>
        </div>
      ))}
      <Escrever rotulo="novo passo" placeholder="Mais um passo…" botao="+ passo" maximo={200} ocupado={adicionar.isPending}
        valor={novo} aoMudar={setNovo} aoEnviar={() => adicionar.mutate({ tarefaId: t.id, texto: novo }, { onSuccess: () => setNovo(''), onError: erro })} />
    </section>
  )
}

/** O que já se sabe (resumido pela Pauta) e o que a pessoa anotou aqui, juntos: uma seção só. */
function Notas({ t, avisar, aoAbrir }: { t: Tarefa; avisar: Avisar; aoAbrir: (id: number) => void }) {
  const registrar = useRegistrarTexto()
  const resumir = useAtualizarContexto()
  const separar = useSepararTexto()
  const [nova, setNova] = useState('')
  const soltas = notasSoltas(t.textos, t.contexto, t.titulo)
  const erro = (e: unknown) => avisar(mensagemDeErro(e), true)
  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <Rotulo>Notas</Rotulo>
      {t.contexto.map((c) => <Nota key={`c${c.id}`} texto={c.texto} />)}
      {soltas.map((x) => (
        <Nota key={x.id} texto={x.texto}>
          {t.textos.length > 1 && t.status === 'aberta' && (
            <Botao pequeno cor="var(--ink-dim)" titulo="Tira daqui e cria uma tarefa só para isto" desligado={separar.isPending}
              onClick={() => separar.mutate(x.id, { onSuccess: (nova) => avisar(`Virou tarefa: ${nova.titulo}`, false, { rotulo: 'abrir', fazer: () => aoAbrir(nova.id) }), onError: erro })}>
              virar tarefa
            </Botao>
          )}
        </Nota>
      ))}
      <Escrever rotulo="nova nota" placeholder="Anotar algo sobre isto…" botao="anotar" maximo={20000} ocupado={registrar.isPending}
        valor={nova} aoMudar={setNova} aoEnviar={() => registrar.mutate({ texto: nova, tarefaId: t.id }, { onSuccess: () => setNova(''), onError: erro })} />
      {soltas.length >= 3 && (
        <div>
          <Botao pequeno cor="var(--ink-dim)" desligado={resumir.isPending} onClick={() => resumir.mutate(t.id, { onError: erro })}>
            {resumir.isPending ? 'resumindo…' : 'resumir notas'}
          </Botao>
        </div>
      )}
    </section>
  )
}

function Nota({ texto, children }: { texto: string; children?: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', gap: 10, fontSize: 15, lineHeight: 1.4, whiteSpace: 'pre-wrap' }}>
      <span aria-hidden style={{ width: 6, height: 6, background: 'var(--pauta)', marginTop: 8, flexShrink: 0 }} />
      <span style={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>{texto}</span>
      {children}
    </div>
  )
}

function Escrever({ rotulo, placeholder, botao, maximo, ocupado, valor, aoMudar, aoEnviar }: {
  rotulo: string
  placeholder: string
  botao: string
  maximo: number
  ocupado: boolean
  valor: string
  aoMudar: (v: string) => void
  aoEnviar: () => void
}) {
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (valor.trim() && !ocupado) aoEnviar() }} style={{ display: 'flex', gap: 8, marginTop: 4 }}>
      <input aria-label={rotulo} value={valor} onChange={(e) => aoMudar(e.target.value)} maxLength={maximo} placeholder={placeholder} style={CAMPO} />
      {valor.trim() && <Botao type="submit" desligado={ocupado}>{botao}</Botao>}
    </form>
  )
}
