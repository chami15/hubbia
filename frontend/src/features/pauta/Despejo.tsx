// A caixa de despejar, a primeira coisa que se vê: abriu, já dá para escrever. Enter guarda (sem IA) e limpa a caixa, para
// ir anotando uma coisa atrás da outra; Ctrl+Enter ou o botão organiza tudo o que está guardado, junto com o da caixa.
// Depois de organizar, a Pauta CONTA o que fez no lugar da caixa, com o caminho de cada tarefa: sem isso parecia que o
// texto tinha sumido. "escrever mais" traz a caixa de volta.
import { useEffect, useRef, useState } from 'react'
import { mensagemDeErro } from '../../api/client'
import { useContagemTextos, useDespejar, useDispensarPergunta, useFalhas, usePergunta, useRegistrarTexto, useResponder, useSepararTexto, useTentarDeNovo } from '../../hooks/usePauta'
import type { Destino, ResumoRodada, Tarefa, TarefaDaLista } from '../../types/pauta'
import { avisarTutorial } from '../tutorial/acoes'
import { nomeDaFrente, resumoDaRodada } from './logica'
import { acaoDoEnter, rotuloOrganizar } from './navegacao'
import type { Avisar } from './PainelPauta'
import { Botao, Caixa, Icone } from './pixel'
import { PAPEL, TINTA_PAPEL, degraus } from './estilos'

/** Mouse ou touchpad: tem teclado de verdade. No celular, focar sozinho abriria o teclado por cima da tela toda. */
const TEM_TECLADO = window.matchMedia('(pointer: fine)').matches

export function Despejo({ visivel, avisar, aoAbrirTarefa, tarefas }: { visivel: boolean; avisar: Avisar; aoAbrirTarefa: (id: number) => void; tarefas: TarefaDaLista[] }) {
  const [texto, setTexto] = useState('')
  const [resultado, setResultado] = useState<ResumoRodada | null>(null)
  const { data: contagem } = useContagemTextos()
  const registrar = useRegistrarTexto()
  const despejar = useDespejar()
  const tentar = useTentarDeNovo()
  const caixa = useRef<HTMLTextAreaElement>(null)
  const guardando = useRef<Promise<unknown>>(Promise.resolve())
  const guardados = contagem?.novas ?? 0
  const temTexto = Boolean(texto.trim())
  const ocupada = despejar.isPending || tentar.isPending

  useEffect(() => {
    // preventScroll: a janela ainda está subindo quando a caixa ganha o foco, e o navegador tentaria "ajudar" rolando
    if (visivel && !resultado && TEM_TECLADO) caixa.current?.focus({ preventScroll: true })
  }, [visivel, resultado])

  async function organizar() {
    if (ocupada || (!temTexto && !guardados)) return
    setResultado(null)
    await guardando.current // Enter e logo depois Ctrl+Enter: espera o primeiro chegar ao banco para ir junto
    despejar.mutate({ texto, aoGuardar: () => setTexto((agora) => (agora === texto ? '' : agora)) }, {
      onSuccess: setResultado,
      onError: (e) => avisar(mensagemDeErro(e), true),
      // onSettled, não onSuccess: sem chave da OpenAI ou com o orçamento esgotado o tutorial não pode ficar preso
      onSettled: () => avisarTutorial('organizou'),
    })
  }

  function guardar() {
    if (!temTexto || ocupada) return
    // esvazia na hora, sem esperar o servidor: quem está anotando já começou a próxima. Falhou, o texto volta.
    setTexto('')
    guardando.current = registrar.mutateAsync({ texto }).catch((e: unknown) => {
      setTexto((agora) => (agora ? `${texto}\n${agora}` : texto))
      avisar(mensagemDeErro(e), true)
    })
  }

  return (
    // data-tutorial: âncora estável do tutorial de primeira visita (features/tutorial); inclui o botão, que o texto cita
    <div className="pauta-despejo" data-tutorial={resultado ? undefined : 'despejo'}>
      {!resultado && (
        <div>
          <h1 className="pauta-h1">O que está na sua cabeça?</h1>
          <textarea
            ref={caixa}
            className="pauta-caixa"
            aria-label="o que está na sua cabeça?"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            onKeyDown={(e) => {
              const acao = acaoDoEnter({ key: e.key, ctrlKey: e.ctrlKey, metaKey: e.metaKey, shiftKey: e.shiftKey, isComposing: e.nativeEvent.isComposing }, TEM_TECLADO)
              if (!acao) return
              e.preventDefault()
              if (acao === 'organizar') void organizar()
              else guardar()
            }}
            // readOnly e não disabled: desligado, o campo perdia o foco e a pessoa tinha que clicar de novo
            readOnly={ocupada}
            placeholder="Cola ou escreve tudo junto, do seu jeito."
            maxLength={20000}
          />
        </div>
      )}
      <div aria-live="polite">{resultado && <Resultado r={resultado} tarefas={tarefas} avisar={avisar} aoAbrir={aoAbrirTarefa} aoFechar={() => setResultado(null)} />}</div>
      <div className="pauta-pe">
        <span aria-live="polite">
          {guardados > 0 ? (
            <><span style={{ color: 'var(--good)' }}>{guardados === 1 ? '1 guardado' : `${guardados} guardados`}</span>, esperando você organizar</>
          ) : !resultado && TEM_TECLADO && (
            <><b>Enter</b> guarda · <b>Ctrl+Enter</b> organiza</>
          )}
        </span>
        {resultado && <Botao onClick={() => setResultado(null)}>escrever mais</Botao>}
        {!TEM_TECLADO && temTexto && !resultado && !ocupada && <Botao cor="var(--ink-dim)" onClick={guardar} titulo="Guarda como está, para organizar depois">guardar</Botao>}
        {(!resultado || guardados > 0) && (
          <Botao cheio onClick={() => void organizar()} desligado={ocupada || (!temTexto && !guardados)}>
            {ocupada ? 'organizando…' : rotuloOrganizar(guardados, temTexto)}
          </Botao>
        )}
      </div>
      <PerguntaDaVez avisar={avisar} aoAbrirTarefa={aoAbrirTarefa} tarefas={tarefas} />
      {(contagem?.falhas ?? 0) > 0 && <Falhas ocupado={ocupada} aoTentar={(id) => tentar.mutate(id, { onSuccess: setResultado, onError: (e) => avisar(mensagemDeErro(e), true) })} />}
    </div>
  )
}

function Resultado({ r, tarefas, avisar, aoAbrir, aoFechar }: { r: ResumoRodada; tarefas: TarefaDaLista[]; avisar: Avisar; aoAbrir: (id: number) => void; aoFechar: () => void }) {
  const separar = useSepararTexto()
  const [separados, setSeparados] = useState<Record<number, Tarefa>>({})
  // nome e área de agora: a pessoa pode ter mudado depois de organizar
  const atual = (d: Destino) => separados[d.texto_id] ?? tarefas.find((t) => t.id === d.tarefa_id) ?? { id: d.tarefa_id, titulo: d.titulo, frente: d.frente }
  return (
    // mesma âncora da lista: o tutorial mostra primeiro o que acabou de nascer (o primeiro do DOM vence)
    <div data-tutorial={r.destinos.length ? 'lista' : undefined}>
      <Caixa cor="var(--good)" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 15 }}>
          {r.destinos.length > 0 && <Icone nome="check" cor="var(--good)" />}
          <strong style={{ flex: 1 }}>{resumoDaRodada({ ...r, destinos: r.destinos.map((d) => ({ nova: d.nova || Boolean(separados[d.texto_id]) })) })}</strong>
          <button type="button" onClick={aoFechar} aria-label="fechar resumo" className="pauta-x">×</button>
        </div>
        {r.destinos.map((d) => {
          const t = atual(d)
          const juntou = !d.nova && !separados[d.texto_id]
          return (
            <div key={d.texto_id} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <button type="button" onClick={() => aoAbrir(t.id)} className="pauta-linha-simples">
                <span style={{ flex: 1, minWidth: 0 }}>
                  {juntou && <>“{d.texto}” <span style={{ color: 'var(--ink-dim)' }}>entrou em</span> </>}
                  {t.titulo}
                </span>
                {!juntou && <span style={{ fontSize: 13, color: 'var(--ink-dim)' }}>{nomeDaFrente(t.frente)}</span>}
              </button>
              {juntou && (
                <Botao pequeno cor="var(--ink-dim)" titulo="Não tem a ver: vira uma tarefa só dela" desligado={separar.isPending}
                  onClick={() => separar.mutate(d.texto_id, { onSuccess: (nova) => setSeparados((s) => ({ ...s, [d.texto_id]: nova })), onError: (e) => avisar(mensagemDeErro(e), true) })}>
                  virar tarefa
                </Botao>
              )}
            </div>
          )
        })}
      </Caixa>
    </div>
  )
}

/** Não deu para ler: o texto está guardado e só volta se a pessoa pedir (nunca retry automático). */
function Falhas({ ocupado, aoTentar }: { ocupado: boolean; aoTentar: (id: number) => void }) {
  const { data } = useFalhas()
  if (!data?.length) return null
  return (
    <Caixa cor="var(--danger)" style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 14 }}>
      <span>Não consegui organizar {data.length === 1 ? 'este texto. Ele está guardado' : 'estes textos. Eles estão guardados'}.</span>
      {data.map((f) => (
        <div key={f.id} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <span className="pauta-uma-linha" style={{ flex: 1, color: 'var(--ink-dim)' }} title={f.erro}>{f.texto}</span>
          <Botao
            pequeno
            desligado={ocupado}
            onClick={() => aoTentar(f.id)}
          >
            {ocupado ? 'tentando…' : 'tentar de novo'}
          </Botao>
        </div>
      ))}
    </Caixa>
  )
}

/** A dúvida da vez, num post-it (pedido do chefe: uma por vez, nada de texto grande). Sempre com saída: dá para dizer
 *  que não é tarefa ou apontar uma tarefa que a Pauta não ofereceu. */
function PerguntaDaVez({ avisar, aoAbrirTarefa, tarefas }: { avisar: Avisar; aoAbrirTarefa: (id: number) => void; tarefas: TarefaDaLista[] }) {
  const { data: p } = usePergunta()
  const responder = useResponder()
  const dispensar = useDispensarPergunta()
  if (!p) return null
  const ocupado = responder.isPending || dispensar.isPending
  const erro = (e: unknown) => avisar(mensagemDeErro(e), true)
  const responderCom = (resposta: { opcao: number } | { tarefa_id: number }) =>
    responder.mutate({ id: p.id, ...resposta }, {
      onSuccess: ({ tarefa }) => avisar(`Foi para “${tarefa.titulo}”.`, false, { rotulo: 'abrir', fazer: () => aoAbrirTarefa(tarefa.id) }),
      onError: erro,
    })
  const abertas = tarefas.filter((t) => t.status === 'aberta' && !t.exemplo)
  return (
    <div style={{ background: CONTORNO_POSTIT, clipPath: degraus(2), padding: 2 }}>
      <div style={{ background: PAPEL, color: TINTA_PAPEL, clipPath: degraus(2), padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 15 }}>
          <Icone nome="pergunta" cor="#c2410c" escala={2} />
          <span style={{ flex: 1 }} title={p.texto_original}>{p.texto}</span>
          {p.na_fila > 0 && <span style={{ fontSize: 13, whiteSpace: 'nowrap' }}>depois, mais {p.na_fila}</span>}
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          {p.opcoes.map((o) => (
            <Botao key={o.indice} cor={TINTA_PAPEL} desligado={ocupado} onClick={() => responderCom({ opcao: o.indice })}>{o.rotulo}</Botao>
          ))}
          {p.tipo === 'destino' && abertas.length > 0 && (
            <select aria-label="juntar numa tarefa que já existe" value="" disabled={ocupado} className="pauta-juntar" onChange={(e) => responderCom({ tarefa_id: Number(e.target.value) })}>
              <option value="" disabled>juntar em…</option>
              {abertas.map((t) => <option key={t.id} value={t.id}>{t.titulo}</option>)}
            </select>
          )}
          <button type="button" className="pauta-nao-e" disabled={ocupado} onClick={() => dispensar.mutate(p.id, { onError: erro })}>não é tarefa</button>
        </div>
      </div>
    </div>
  )
}

const CONTORNO_POSTIT = '#b8860b'
