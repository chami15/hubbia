// A tela da Pauta: um menu de jogo, em que uma coisa leva a outra. Primeiro a caixa para despejar, logo abaixo as áreas
// na prateleira; clicar abre a página seguinte, com um "voltar" que diz para onde vai. A moldura é a JanelaDoAgente.
// Antes eram duas metades lado a lado (lista e detalhe), cada uma com a sua barra de rolagem, e o chefe reprovou
// justamente isso: aqui há UMA rolagem só, a da página aberta.
// Só gastam LLM, e sempre por clique ou Ctrl+Enter (RNF01): organizar, ajuda na tarefa, "o que importa agora" e resumir notas.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { mensagemDeErro } from '../../api/client'
import { useFrentes, useMudarStatus, useTodasAsTarefas } from '../../hooks/usePauta'
import { Agora } from './Agora'
import { Despejo } from './Despejo'
import { DetalheTarefa } from './DetalheTarefa'
import { EditarFrentes } from './EditarFrentes'
import { ListaTarefas } from './ListaTarefas'
import { Prateleira } from './Prateleira'
import { Objeto } from './objetos'
import { resumoUrgente } from './logica'
import { INICIO, anterior, aprenderOculos, atual, conheceOculos, irPara, nomeDaPagina, voltar, type Pagina } from './navegacao'
import { Botao, Rotulo } from './pixel'
import { FONTE } from './estilos'
import { avisarTutorial } from '../tutorial/acoes'
import './pauta.css'

/** Recado curto embaixo da tela. `acao` é o botão do recado (ex.: desfazer). */
export type Avisar = (texto: string, erro?: boolean, acao?: { rotulo: string; fazer: () => void }) => void

/** Concluir, deixar de lado e reabrir, sempre com "desfazer". Mora aqui, e não na linha da lista: a linha some quando a
 *  tarefa sai da lista, e o aviso com o "desfazer" sumia junto. */
export type MudarStatus = (t: { id: number; titulo: string }, status: 'aberta' | 'feita' | 'arquivada') => void

export function PainelPauta() {
  const [trilha, setTrilha] = useState(INICIO)
  const [sentido, setSentido] = useState<'ida' | 'volta'>('ida')
  const [conhece, setConhece] = useState(() => conheceOculos(window.localStorage))
  const rolagem = useRef<HTMLDivElement>(null)
  const pagina = atual(trilha)
  const antes = anterior(trilha)

  const abrir = useCallback((p: Pagina) => {
    const onde = rolagem.current?.scrollTop ?? 0 // lido agora: dentro do setState a página nova já poderia ter mexido nele
    setSentido('ida')
    setTrilha((t) => irPara(t, p, onde))
  }, [])
  const recuar = useCallback(() => {
    setSentido('volta')
    setTrilha(voltar)
  }, [])
  // antes de pintar, senão a lista aparece no topo e pula
  useLayoutEffect(() => {
    if (rolagem.current) rolagem.current.scrollTop = atual(trilha).rolagem ?? 0
  }, [trilha])

  const [aviso, setAviso] = useState<{ texto: string; erro: boolean; acao?: { rotulo: string; fazer: () => void } } | null>(null)
  const avisar: Avisar = useCallback((texto, erro = false, acao) => setAviso({ texto, erro, acao }), [])
  // o aviso some sozinho: sem isso o de antes parece resposta da próxima ação. Erro e "desfazer" ficam mais tempo.
  useEffect(() => {
    if (!aviso) return
    const t = setTimeout(() => setAviso(null), aviso.erro || aviso.acao ? 9000 : 4000)
    return () => clearTimeout(t)
  }, [aviso])
  const { data: frentes, error: erroFrentes } = useFrentes()
  const { data: tarefas, isLoading, error } = useTodasAsTarefas()

  const status = useMudarStatus()
  const mudarStatus: MudarStatus = (t, novo) =>
    status.mutate({ id: t.id, status: novo }, {
      onSuccess: () => {
        if (novo === 'aberta') return
        avisar(novo === 'feita' ? `Feito: ${t.titulo}` : 'Deixada de lado.', false, { rotulo: 'desfazer', fazer: () => mudarStatus(t, 'aberta') })
      },
      onError: (e) => avisar(mensagemDeErro(e), true),
    })

  // Esc volta uma página; só fecha a janela quando já se está no início. `capture` para chegar antes do Esc do
  // escritório, que fecharia tudo.
  const temVolta = trilha.length > 1
  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || document.querySelector('[role="dialog"]')) return
      // Esc num campo de busca preenchido só limpa a busca (é o que o navegador já faz)
      const campo = e.target instanceof HTMLInputElement && e.target.type === 'search' && e.target.value !== ''
      if (!temVolta && !campo) return
      e.stopImmediatePropagation()
      if (!campo) recuar()
    }
    window.addEventListener('keydown', aoTeclar, true)
    return () => window.removeEventListener('keydown', aoTeclar, true)
  }, [temVolta, recuar])

  const abrirTarefa = (id: number) => {
    avisarTutorial('abriu-tarefa')
    abrir({ tipo: 'tarefa', id })
  }
  const verAgora = () => {
    aprenderOculos(window.localStorage)
    setConhece(true)
    abrir({ tipo: 'agora' })
  }

  const noInicio = pagina.tipo === 'inicio'
  const urgente = tarefas && resumoUrgente(tarefas, new Date())
  const lista = { tarefas, carregando: isLoading, erro: error, frentes: frentes ?? [], aoAbrir: abrirTarefa, mudarStatus, avisar }

  return (
    <div className="pauta-tela" style={{ fontFamily: FONTE, color: 'var(--ink)' }}>
      <div className="pauta-topo">
        {antes && <Botao cor="var(--ink-dim)" onClick={recuar}>← {nomeDaPagina(antes, frentes ?? [])}</Botao>}
      </div>

      <div className="pauta-rolagem" ref={rolagem}>
        {/* o início fica montado, só escondido: ir ver uma tarefa e voltar não pode apagar o que estava escrito */}
        <div className="pauta-inicio" data-sentido={sentido} hidden={!noInicio}>
          <Despejo visivel={noInicio} avisar={avisar} aoAbrirTarefa={abrirTarefa} tarefas={tarefas ?? []} />
          <div className="pauta-mesa" data-tutorial="lista">
            {frentes ? (
              <Prateleira frentes={frentes} aoAbrir={(id) => abrir({ tipo: 'area', id })} aoCriar={() => abrir({ tipo: 'areas', nova: true })} />
            ) : erroFrentes ? (
              <div style={{ color: 'var(--danger)', fontSize: 14 }}>{mensagemDeErro(erroFrentes)}</div>
            ) : (
              <Rotulo>carregando…</Rotulo>
            )}
            <div className="pauta-atalhos">
              {urgente && <button type="button" data-urgente onClick={() => abrir({ tipo: 'urgentes' })}>{urgente}</button>}
              {tarefas && tarefas.length > 0 && <button type="button" onClick={() => abrir({ tipo: 'todas' })}>ver todas</button>}
              {frentes && <button type="button" onClick={() => abrir({ tipo: 'areas' })}>editar áreas</button>}
            </div>
          </div>
        </div>

        {!noInicio && (
          <div className="pauta-pagina" data-sentido={sentido} key={`${trilha.length}-${pagina.tipo}-${'id' in pagina ? pagina.id : ''}`}>
            {pagina.tipo === 'area' && <ListaTarefas {...lista} frenteId={pagina.id} />}
            {pagina.tipo === 'urgentes' && <ListaTarefas {...lista} soUrgentes />}
            {pagina.tipo === 'todas' && <ListaTarefas {...lista} />}
            {pagina.tipo === 'tarefa' && <DetalheTarefa tarefaId={pagina.id} frentes={frentes ?? []} avisar={avisar} aoAbrir={abrirTarefa} mudarStatus={mudarStatus} />}
            {pagina.tipo === 'areas' && <EditarFrentes frentes={frentes ?? []} avisar={avisar} comecarNova={pagina.nova} />}
            {pagina.tipo === 'agora' && <Agora avisar={avisar} mudarStatus={mudarStatus} aoAbrirTarefa={abrirTarefa} temTarefas={Boolean(tarefas?.some((t) => t.status === 'aberta'))} />}
          </div>
        )}
      </div>

      {pagina.tipo !== 'agora' && (
        <button type="button" className="pauta-oculos" data-ensina={!conhece || undefined} onClick={verAgora} aria-label="o que importa agora?">
          <span className="pauta-balao" aria-hidden>o que importa agora?</span>
          <Objeto nome="oculos" tamanho={72} />
        </button>
      )}

      {aviso && (
        <div role={aviso.erro ? 'alert' : 'status'} className="pauta-aviso" style={{ border: `2px solid ${aviso.erro ? 'var(--danger)' : 'var(--good)'}` }}>
          <span>{aviso.texto}</span>
          {aviso.acao && (
            <Botao pequeno onClick={() => { aviso.acao?.fazer(); setAviso(null) }}>{aviso.acao.rotulo}</Botao>
          )}
          <button type="button" onClick={() => setAviso(null)} aria-label="fechar aviso" className="pauta-x">×</button>
        </div>
      )}
    </div>
  )
}
