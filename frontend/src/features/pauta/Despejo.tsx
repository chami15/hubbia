// A caixa de despejar: a pessoa escreve do jeito que vier e aperta UM botão. Ele guarda o texto (sem IA) e já organiza.
// Antes eram dois passos ("guardar" e depois "organizar agora") e o segundo passava batido. "deixar para depois" continua, para
// quem quer ir anotando e organizar tudo de uma vez.
// Depois de organizar, a Pauta CONTA o que fez, com o caminho de cada tarefa: sem isso parecia que o texto tinha sumido.
import { useState } from 'react'
import { mensagemDeErro } from '../../api/client'
import { useContagemTextos, useDespejar, useDispensarPergunta, useFalhas, usePergunta, useRegistrarTexto, useResponder, useSepararTexto, useTentarDeNovo } from '../../hooks/usePauta'
import type { Destino, ResumoRodada, Tarefa, TarefaDaLista } from '../../types/pauta'
import { avisarTutorial } from '../tutorial/acoes'
import { nomeDaFrente, resumoDaRodada } from './logica'
import type { Avisar } from './PainelPauta'
import { Botao, Caixa, Icone } from './pixel'
import { CAMPO, COR, PAPEL, TINTA_PAPEL, degraus } from './estilos'

export function Despejo({ avisar, aoAbrirTarefa, tarefas }: { avisar: Avisar; aoAbrirTarefa: (id: number) => void; tarefas: TarefaDaLista[] }) {
  const [texto, setTexto] = useState('')
  const [resultado, setResultado] = useState<ResumoRodada | null>(null)
  const { data: contagem } = useContagemTextos()
  const registrar = useRegistrarTexto()
  const despejar = useDespejar()
  const tentar = useTentarDeNovo()
  const guardados = contagem?.novas ?? 0
  const temTexto = Boolean(texto.trim())
  const ocupada = despejar.isPending || tentar.isPending

  function organizar() {
    if (ocupada || (!temTexto && !guardados)) return
    setResultado(null)
    despejar.mutate({ texto, aoGuardar: () => setTexto('') }, {
      onSuccess: setResultado,
      onError: (e) => avisar(mensagemDeErro(e), true),
      // onSettled, não onSuccess: sem chave da OpenAI ou com o orçamento esgotado o tutorial não pode ficar preso
      onSettled: () => avisarTutorial('organizou'),
    })
  }

  function soGuardar() {
    registrar.mutate({ texto }, {
      onSuccess: () => {
        setTexto('')
        avisar('Guardado. Organize quando quiser.')
      },
      onError: (e) => avisar(mensagemDeErro(e), true),
    })
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {/* data-tutorial: âncora estável do tutorial de primeira visita (features/tutorial), independente do layout */}
      <div data-tutorial="despejo" style={{ background: COR, clipPath: degraus(2), padding: 2 }}>
        <div style={{ background: 'var(--deck-2)', clipPath: degraus(2), padding: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <textarea
            aria-label="o que está na sua cabeça?"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) organizar()
            }}
            disabled={ocupada}
            placeholder="O que está na sua cabeça? Escreva tudo junto, do seu jeito."
            rows={texto.length > 120 || texto.includes('\n') ? 6 : 3}
            maxLength={20000}
            style={{ ...CAMPO, resize: 'vertical', lineHeight: 1.4, fontSize: 16 }}
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 10, minHeight: 34 }}>
            {!temTexto && guardados > 0 && !ocupada && (
              <span style={{ flex: 1, fontSize: 13, color: 'var(--ink-dim)' }}>{guardados === 1 ? '1 texto esperando' : `${guardados} textos esperando`} você organizar</span>
            )}
            {temTexto && !ocupada && (
              <Botao cor="var(--ink-dim)" onClick={soGuardar} desligado={registrar.isPending} titulo="Guarda como está, para organizar depois">deixar para depois</Botao>
            )}
            <Botao cheio onClick={organizar} desligado={ocupada || (!temTexto && !guardados)} titulo="Ctrl+Enter também organiza">
              {ocupada ? 'organizando…' : 'organizar'}
            </Botao>
          </div>
        </div>
      </div>

      <div aria-live="polite">{resultado && <Resultado r={resultado} tarefas={tarefas} avisar={avisar} aoAbrir={aoAbrirTarefa} aoFechar={() => setResultado(null)} />}</div>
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
