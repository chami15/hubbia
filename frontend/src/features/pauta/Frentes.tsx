// Nível 1: as frentes (cartões com ícone pixel), a porta para "clarear a vista" e o "editar frentes".
import { useState } from 'react'
import { useApagarExemplos, useExemplos, useFrentes } from '../../hooks/usePauta'
import { mensagemDeErro } from '../../api/client'
import { EditarFrentes } from './EditarFrentes'
import type { Avisar } from './PainelPauta'
import { nomeDaFrente, prazoEmPalavras } from './logica'
import { Botao, Caixa, Icone, Rotulo } from './pixel'
import { FONTE, iconeDaFrente } from './estilos'
import { avisarTutorial } from '../tutorial/acoes'

const COR_PRAZO = { vencido: 'var(--danger)', perto: 'var(--pauta)', normal: 'var(--ink-dim)' } as const

export function Frentes({ aoAbrir, aoClarear, avisar }: { aoAbrir: (frenteId: number) => void; aoClarear: () => void; avisar: Avisar }) {
  const { data: frentes, isLoading } = useFrentes()
  const [editando, setEditando] = useState(false)
  if (isLoading) return <Rotulo>carregando…</Rotulo>
  if (editando && frentes) return <EditarFrentes frentes={frentes} avisar={avisar} aoFechar={() => setEditando(false)} />
  const hoje = new Date()
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <AvisoExemplos avisar={avisar} />
      <Rotulo>Frentes</Rotulo>
      <div data-tutorial="frentes" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))', gap: 10 }}>
        {frentes?.map((f) => {
          const prazo = prazoEmPalavras(f.prazo_mais_proximo, hoje)
          return (
            <Caixa key={f.id} cor="var(--pauta)" onClick={() => { avisarTutorial('abriu-frente'); aoAbrir(f.id) }} titulo={`abrir ${f.nome}`} style={{ display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'flex-start' }}>
              <Icone nome={iconeDaFrente(f.nome)} escala={4} />
              <div style={{ fontFamily: FONTE, fontSize: 18, fontWeight: 700 }}>{nomeDaFrente(f.nome)}</div>
              <div style={{ fontSize: 13, color: 'var(--ink-dim)' }}>
                {f.abertas === 0 ? 'nada aberto' : `${f.abertas} aberta${f.abertas > 1 ? 's' : ''}`}
              </div>
              {prazo && <div style={{ fontSize: 12, color: COR_PRAZO[prazo.tom] }}>próximo prazo: {prazo.texto}</div>}
            </Caixa>
          )
        })}
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <Botao onClick={aoClarear} titulo="Foco, o que pode esperar e o que talvez nem valha">
          <Icone nome="estrela" escala={1.5} /> clarear a vista
        </Botao>
        <Botao onClick={() => setEditando(true)} cor="var(--ink-dim)" titulo="Criar, renomear, reordenar ou apagar frentes">
          editar frentes
        </Botao>
      </div>
    </div>
  )
}

/** Banco novo do testador vem com tarefas de exemplo (o "antes e depois" da Pauta). Aqui elas se apresentam e saem
 *  com um clique; o que a pessoa escreveu nunca vai junto (o backend apaga só o que é exemplo). */
function AvisoExemplos({ avisar }: { avisar: Avisar }) {
  const { data } = useExemplos()
  const apagar = useApagarExemplos()
  if (!data?.total) return null
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', fontSize: 13, color: 'var(--ink-dim)', borderLeft: '2px dashed var(--pauta)', paddingLeft: 10 }}>
      <span style={{ flex: 1, minWidth: 200 }}>
        {data.total === 1 ? 'Tem 1 tarefa de exemplo' : `Tem ${data.total} tarefas de exemplo`} para você ver como a Pauta organiza. Abra uma para ver o texto
        original e o resultado.
      </span>
      <Botao pequeno cor="var(--ink-dim)" desligado={apagar.isPending}
        onClick={() => apagar.mutate(undefined, { onSuccess: () => avisar('Exemplos apagados.'), onError: (e) => avisar(mensagemDeErro(e), true) })}>
        {apagar.isPending ? 'apagando…' : 'apagar exemplos'}
      </Botao>
    </div>
  )
}
