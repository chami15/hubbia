// A tela da Pauta. Ocupa a tela toda (moldura `tela` em PainelAgente) e tem duas metades:
//   esquerda: a caixa de despejar e UMA lista de tarefas, separada por data;
//   direita:  o que está aberto (a tarefa, "o que importa agora" ou as áreas).
// Antes eram três níveis com "voltar" (áreas -> tarefas -> tarefa) numa faixa lateral; no teste de uso (30/12,
// docs/pauta-desenho.md) as pessoas se perdiam entre eles e não achavam o que tinham acabado de escrever.
// Em tela estreita as metades viram uma só: o que se abre cobre a lista (pauta.css).
// Só gastam LLM, e sempre por clique (RNF01): organizar, ajuda na tarefa, "o que importa agora" e resumir notas.
import { useCallback, useEffect, useState } from 'react'
import { mensagemDeErro } from '../../api/client'
import { useFrentes, useMudarStatus, useTodasAsTarefas } from '../../hooks/usePauta'
import { Agora } from './Agora'
import { Despejo } from './Despejo'
import { DetalheTarefa } from './DetalheTarefa'
import { EditarFrentes } from './EditarFrentes'
import { ListaTarefas } from './ListaTarefas'
import { Botao } from './pixel'
import { FONTE } from './estilos'
import { avisarTutorial } from '../tutorial/acoes'
import './pauta.css'

/** Recado curto embaixo da tela. `acao` é o botão do recado (ex.: desfazer). */
export type Avisar = (texto: string, erro?: boolean, acao?: { rotulo: string; fazer: () => void }) => void

/** Concluir, deixar de lado e reabrir, sempre com "desfazer". Mora aqui, e não na linha da lista: a linha some quando a
 *  tarefa sai da lista, e o aviso com o "desfazer" sumia junto. */
export type MudarStatus = (t: { id: number; titulo: string }, status: 'aberta' | 'feita' | 'arquivada') => void

type Aberto = { tipo: 'agora' } | { tipo: 'areas' } | { tipo: 'tarefa'; id: number }

export function PainelPauta() {
  // null = nada aberto. Em tela larga a metade direita mostra "o que importa agora"; na estreita, só a lista.
  const [aberto, setAberto] = useState<Aberto | null>(null)
  const [aviso, setAviso] = useState<{ texto: string; erro: boolean; acao?: { rotulo: string; fazer: () => void } } | null>(null)
  const avisar: Avisar = useCallback((texto, erro = false, acao) => setAviso({ texto, erro, acao }), [])
  // o aviso some sozinho: sem isso o de antes parece resposta da próxima ação. Erro e "desfazer" ficam mais tempo.
  useEffect(() => {
    if (!aviso) return
    const t = setTimeout(() => setAviso(null), aviso.erro || aviso.acao ? 9000 : 4000)
    return () => clearTimeout(t)
  }, [aviso])
  const { data: frentes } = useFrentes()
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

  // Esc volta um passo: fecha o que está aberto; só sai da Pauta quando não há nada aberto. `capture` para chegar antes
  // do Esc do escritório, que fecharia a tela toda.
  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || document.querySelector('[role="dialog"]')) return
      // Esc num campo de busca preenchido só limpa a busca (é o que o navegador já faz)
      const campo = e.target instanceof HTMLInputElement && e.target.type === 'search' && e.target.value !== ''
      if (!aberto && !campo) return
      e.stopImmediatePropagation()
      if (!campo) setAberto(null)
    }
    window.addEventListener('keydown', aoTeclar, true)
    return () => window.removeEventListener('keydown', aoTeclar, true)
  }, [aberto])

  const abrirTarefa = (id: number) => {
    avisarTutorial('abriu-tarefa')
    setAberto({ tipo: 'tarefa', id })
  }
  const fechar = () => setAberto(null)

  return (
    <div className="pauta-tela" data-aberto={aberto ? 'sim' : 'nao'} style={{ fontFamily: FONTE, color: 'var(--ink)' }}>
      <div className="pauta-colunas">
        <div className="pauta-esquerda">
          <Despejo avisar={avisar} aoAbrirTarefa={abrirTarefa} tarefas={tarefas ?? []} />
          <ListaTarefas
            tarefas={tarefas}
            carregando={isLoading}
            erro={error}
            frentes={frentes ?? []}
            abertaId={aberto?.tipo === 'tarefa' ? aberto.id : null}
            aoAbrir={abrirTarefa}
            aoVerAgora={() => setAberto({ tipo: 'agora' })}
            mudarStatus={mudarStatus}
            aoEditarAreas={() => setAberto({ tipo: 'areas' })}
            avisar={avisar}
          />
        </div>
        <div className="pauta-direita">
          {aberto && (
            <div className={aberto.tipo === 'agora' ? 'pauta-so-estreita' : undefined} style={{ marginBottom: 14 }}>
              <Botao cor="var(--ink-dim)" onClick={fechar}>
                <span className="pauta-so-estreita">← voltar à lista</span>
                <span className="pauta-so-larga">× fechar</span>
              </Botao>
            </div>
          )}
          {aberto?.tipo === 'tarefa' ? (
            <DetalheTarefa key={aberto.id} tarefaId={aberto.id} frentes={frentes ?? []} avisar={avisar} aoAbrir={abrirTarefa} mudarStatus={mudarStatus} />
          ) : aberto?.tipo === 'areas' ? (
            <EditarFrentes frentes={frentes ?? []} avisar={avisar} aoFechar={fechar} />
          ) : (
            <Agora avisar={avisar} mudarStatus={mudarStatus} aoAbrirTarefa={abrirTarefa} temTarefas={Boolean(tarefas?.some((t) => t.status === 'aberta'))} />
          )}
        </div>
      </div>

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
