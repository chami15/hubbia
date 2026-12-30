// Todas as tarefas numa lista só, separadas por data, com filtro por área e busca. O quadradinho da linha conclui (e dá
// para desfazer); clicar no resto abre. Feitas e deixadas de lado moram num grupo fechado no fim: o antigo "ocultar"
// deixou de ser necessário, porque elas já nascem fora da vista.
import { useState } from 'react'
import { mensagemDeErro } from '../../api/client'
import { useApagarExemplos, useCriarTarefa } from '../../hooks/usePauta'
import type { Frente, TarefaDaLista } from '../../types/pauta'
import type { Avisar, MudarStatus } from './PainelPauta'
import { agrupar, filtrar, nomeDaFrente, prazoEmPalavras } from './logica'
import { Botao, Marcar, Rotulo } from './pixel'
import { CAMPO, COR_PRAZO } from './estilos'

const BUSCA_A_PARTIR_DE = 6

export function ListaTarefas({ tarefas, carregando, erro, frentes, abertaId, aoAbrir, aoVerAgora, aoEditarAreas, mudarStatus, avisar }: {
  tarefas: TarefaDaLista[] | undefined
  carregando: boolean
  erro: unknown
  frentes: Frente[]
  abertaId: number | null
  aoAbrir: (id: number) => void
  aoVerAgora: () => void
  aoEditarAreas: () => void
  mudarStatus: MudarStatus
  avisar: Avisar
}) {
  const [frenteId, setFrenteId] = useState<number | null>(null)
  const [busca, setBusca] = useState('')
  const apagar = useApagarExemplos() // aqui e não no cabeçalho dos exemplos: ele some junto, e o aviso com ele
  if (carregando) return <Rotulo>carregando…</Rotulo>
  if (erro || !tarefas) return <div style={{ color: 'var(--danger)', fontSize: 14 }}>{mensagemDeErro(erro)}</div>

  // área apagada com o filtro nela: volta para todas, em vez de uma lista vazia sem explicação
  const area = frentes.some((f) => f.id === frenteId) ? frenteId : null
  const abertas = (frente: number | null) => tarefas.filter((t) => t.status === 'aberta' && !t.exemplo && (frente === null || t.frente_id === frente)).length
  const { grupos, exemplos, terminadas } = agrupar(filtrar(tarefas, area, busca), new Date())
  const linha = (t: TarefaDaLista) => (
    <Linha key={t.id} t={t} aberta={t.id === abertaId} mostrarArea={area === null} aoAbrir={() => aoAbrir(t.id)} mudarStatus={mudarStatus} />
  )

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="pauta-filtros">
        {/* sem tarefa nenhuma, uma fileira de zeros só atrapalha */}
        {tarefas.some((t) => !t.exemplo) && <Filtro ativo={area === null} onClick={() => setFrenteId(null)}>Tudo {abertas(null)}</Filtro>}
        {tarefas.some((t) => !t.exemplo) && frentes.map((f) => (
          <Filtro key={f.id} ativo={area === f.id} onClick={() => setFrenteId(f.id)}>{nomeDaFrente(f.nome)} {abertas(f.id)}</Filtro>
        ))}
        <Filtro onClick={aoEditarAreas}>editar áreas</Filtro>
      </div>

      <div className="pauta-so-estreita">
        <Botao onClick={aoVerAgora}>o que importa agora?</Botao>
      </div>

      {tarefas.length >= BUSCA_A_PARTIR_DE && (
        <input aria-label="buscar tarefa" type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar…" style={CAMPO} />
      )}

      <div data-tutorial="lista" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {grupos.length === 0 && (
          <div style={{ fontSize: 15, color: 'var(--ink-dim)', padding: '8px 0' }}>
            {busca ? 'Nenhuma tarefa com esse nome.' : 'Nada por aqui. Escreva na caixa acima.'}
          </div>
        )}
        {grupos.map((g) => (
          <section key={g.chave}>
            <Rotulo cor={g.chave === 'atrasadas' ? 'var(--danger)' : g.chave === 'hoje' ? 'var(--pauta)' : undefined}>{g.titulo}</Rotulo>
            <div style={{ marginTop: 4 }}>{g.tarefas.map(linha)}</div>
          </section>
        ))}
        {exemplos.length > 0 && (
          <section>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <Rotulo>Exemplos</Rotulo>
              <Botao pequeno cor="var(--ink-dim)" desligado={apagar.isPending}
                onClick={() => apagar.mutate(undefined, { onSuccess: () => avisar('Exemplos apagados. O que é seu ficou.'), onError: (e) => avisar(mensagemDeErro(e), true) })}>
                {apagar.isPending ? 'apagando…' : 'apagar exemplos'}
              </Botao>
            </div>
            {exemplos.map(linha)}
          </section>
        )}
      </div>

      <NovaTarefa frentes={frentes} area={area} avisar={avisar} aoCriar={aoAbrir} />
      {terminadas.length > 0 && (
        <details open={Boolean(busca) || undefined}>
          <summary className="pauta-resumo">Concluídas e deixadas de lado ({terminadas.length})</summary>
          {terminadas.map(linha)}
        </details>
      )}
    </div>
  )
}

function Filtro({ ativo, onClick, children }: { ativo?: boolean; onClick: () => void; children: React.ReactNode }) {
  return <button type="button" className="pauta-filtro" aria-pressed={ativo} onClick={onClick}>{children}</button>
}

function Linha({ t, aberta, mostrarArea, aoAbrir, mudarStatus }: { t: TarefaDaLista; aberta: boolean; mostrarArea: boolean; aoAbrir: () => void; mudarStatus: MudarStatus }) {
  const feita = t.status === 'feita'
  const prazo = t.status === 'aberta' && !t.exemplo ? prazoEmPalavras(t.prazo, new Date()) : null
  const detalhes = [
    mostrarArea && nomeDaFrente(t.frente),
    t.itens_total > 0 && t.status === 'aberta' && `${t.itens_feitos} de ${t.itens_total} ${t.itens_total === 1 ? 'passo' : 'passos'}`,
    t.status === 'arquivada' && 'deixada de lado',
  ].filter(Boolean)
  return (
    <div className="pauta-linha" data-aberta={aberta || undefined}>
      <Marcar feito={feita} rotulo={feita ? `reabrir ${t.titulo}` : `concluir ${t.titulo}`} onChange={() => mudarStatus(t, t.status === 'aberta' ? 'feita' : 'aberta')} />
      <button type="button" onClick={aoAbrir} aria-current={aberta || undefined} className="pauta-linha-abrir">
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ display: 'block', textDecoration: feita ? 'line-through' : undefined, color: t.status === 'aberta' ? undefined : 'var(--ink-dim)' }}>{t.titulo}</span>
          {detalhes.length > 0 && <span style={{ display: 'block', fontSize: 13, color: 'var(--ink-dim)' }}>{detalhes.join(' · ')}</span>}
        </span>
        {prazo && <span style={{ fontSize: 13, whiteSpace: 'nowrap', color: COR_PRAZO[prazo.tom] }}>{prazo.texto}</span>}
      </button>
    </div>
  )
}

/** Criar uma tarefa à mão, sem IA. Discreto: a caixa de cima é o caminho principal. */
function NovaTarefa({ frentes, area, avisar, aoCriar }: { frentes: Frente[]; area: number | null; avisar: Avisar; aoCriar: (id: number) => void }) {
  const [aberto, setAberto] = useState(false)
  const [titulo, setTitulo] = useState('')
  const criar = useCriarTarefa()
  const destino = area ?? frentes[0]?.id
  if (!destino) return null
  if (!aberto) return <button type="button" className="pauta-resumo" style={{ alignSelf: 'flex-start' }} onClick={() => setAberto(true)}>+ criar tarefa à mão</button>
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (!titulo.trim()) return
        criar.mutate({ frente_id: destino, titulo }, {
          onSuccess: (t) => {
            setTitulo('')
            setAberto(false)
            aoCriar(t.id)
          },
          onError: (err) => avisar(mensagemDeErro(err), true),
        })
      }}
      style={{ display: 'flex', gap: 8 }}
    >
      <input autoFocus aria-label="nova tarefa" value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={120} placeholder="O que precisa fazer?" style={CAMPO} />
      <Botao type="submit" desligado={!titulo.trim() || criar.isPending}>criar</Botao>
    </form>
  )
}
