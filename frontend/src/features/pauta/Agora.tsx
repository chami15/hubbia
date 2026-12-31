// "O que importa agora?" (o antigo "clarear a vista", que no teste de uso ninguém entendeu: "achei que era tema claro").
// UM clique pede a revisão; antes eram dois (abrir a tela e "clarear agora"). Abrir a Pauta não gasta nada: mostra a
// última que foi pedida. Só "talvez nem valha" tem ação, e só no clique: deixar de lado ou juntar com outra.
import { useIsMutating } from '@tanstack/react-query'
import { mensagemDeErro } from '../../api/client'
import { CHAVE_DESPEJAR, useClarear, useResolverItemRevisao, useRevisao } from '../../hooks/usePauta'
import type { ItemRevisao } from '../../types/pauta'
import type { Avisar, MudarStatus } from './PainelPauta'
import { nomeDaFrente } from './logica'
import { Objeto } from './objetos'
import { Botao, Caixa, Icone, Rotulo, type NomeIcone } from './pixel'

const GRUPOS: { chave: 'foco' | 'pode_esperar' | 'talvez_nem_valha'; titulo: string; icone: NomeIcone; cor: string }[] = [
  { chave: 'foco', titulo: 'Comece por aqui', icone: 'estrela', cor: 'var(--pauta)' },
  { chave: 'pode_esperar', titulo: 'Pode esperar', icone: 'ampulheta', cor: 'var(--info)' },
  { chave: 'talvez_nem_valha', titulo: 'Ainda vale a pena?', icone: 'nuvem', cor: 'var(--ink-dim)' },
]

export function Agora({ avisar, mudarStatus, aoAbrirTarefa, temTarefas }: { avisar: Avisar; mudarStatus: MudarStatus; aoAbrirTarefa: (tarefaId: number) => void; temTarefas: boolean }) {
  const { data: revisao, isLoading } = useRevisao()
  const clarear = useClarear()
  const resolver = useResolverItemRevisao()
  const resolverItem = (i: ItemRevisao, aceitar: boolean) => resolver.mutate({ id: i.id, aceitar }, { onError: (e) => avisar(mensagemDeErro(e), true) })
  // "deixar de lado" passa pelo mesmo caminho da lista, para ter o mesmo aviso com "desfazer"
  const deixarDeLado = (i: ItemRevisao) => mudarStatus({ id: i.tarefa_id, titulo: i.titulo }, 'arquivada')
  // organizando: perguntar agora deixaria de fora o que a pessoa acabou de escrever
  const organizando = useIsMutating({ mutationKey: CHAVE_DESPEJAR }) > 0
  if (isLoading) return <Rotulo>carregando…</Rotulo>

  const itens = (chave: (typeof GRUPOS)[number]['chave']) => revisao?.[chave].filter((i) => i.tarefa_status === 'aberta') ?? []
  const vazia = GRUPOS.every((g) => itens(g.chave).length === 0)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, alignItems: 'flex-start' }}>
        <h2 className="pauta-h2"><Objeto nome="oculos" tamanho={56} /> O que importa agora?</h2>
        {vazia && <div style={{ fontSize: 15, color: 'var(--ink-dim)' }}>{temTarefas ? 'Eu olho tudo e digo por onde começar.' : 'Assim que você tiver tarefas, eu digo por onde começar.'}</div>}
        {temTarefas && (vazia || !revisao?.atual) && (
          <Botao cheio desligado={clarear.isPending || organizando}
            onClick={() => clarear.mutate(undefined, { onError: (e) => avisar(mensagemDeErro(e), true) })}>
            <Icone nome="estrela" cor="#0b0c10" /> {clarear.isPending ? 'olhando tudo…' : vazia ? 'me diga' : 'olhar de novo'}
          </Botao>
        )}
        {!vazia && !revisao?.atual && <span style={{ fontSize: 13, color: 'var(--ink-dim)' }}>Suas tarefas mudaram desde a última vez.</span>}
      </div>
      {GRUPOS.filter((g) => itens(g.chave).length > 0).map((g) => (
        <section key={g.chave} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Icone nome={g.icone} cor={g.cor} escala={2} />
            <Rotulo cor={g.cor}>{g.titulo}</Rotulo>
          </div>
          {itens(g.chave).map((i) => (
            <Caixa key={i.id} cor={g.chave === 'foco' ? 'var(--pauta)' : undefined} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <button type="button" onClick={() => aoAbrirTarefa(i.tarefa_id)} className="pauta-linha-simples" style={{ fontSize: g.chave === 'foco' ? 17 : 15 }}>
                <span style={{ flex: 1 }}>{i.titulo}</span>
                <span style={{ fontSize: 13, color: 'var(--ink-dim)' }}>{nomeDaFrente(i.frente)}</span>
              </button>
              {i.por_que && <div style={{ fontSize: 14, color: 'var(--ink-dim)' }}>{i.por_que}</div>}
              {i.acao && (
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
                  {i.acao === 'arquivar' && <Botao pequeno onClick={() => deixarDeLado(i)}>deixar de lado</Botao>}
                  {i.acao === 'juntar' && <Botao pequeno onClick={() => resolverItem(i, true)}>juntar com “{i.juntar_com_titulo}”</Botao>}
                  <Botao pequeno cor="var(--ink-dim)" onClick={() => resolverItem(i, false)}>manter</Botao>
                </div>
              )}
            </Caixa>
          ))}
        </section>
      ))}
    </div>
  )
}
