import { lazy, Suspense } from 'react'
import { AGENTES, ehConceito } from '../predio/agentes'
import { useAgentes } from '../../hooks/useAgentes'
import { PainelAgente, type LarguraPainel } from './PainelAgente'
import { EsqueletoPainel } from './EsqueletoPainel'
import { FronteiraDeErro } from '../comum/FronteiraDeErro'
import { SeDaBemCom } from './SeDaBemCom'
import { HumorDoAgente } from './HumorDoAgente'
import { OrcamentoDoAgente } from './OrcamentoDoAgente'
import { TracosDoAgente } from './TracosDoAgente'

// Escolhe QUAL painel abrir pra cada agente. Existe porque não há um
// "painel genérico" que sirva pros quatro (ver frontend-design.md): o
// conteúdo é chat, dashboard, menu de forms ou card — coisas sem nada
// em comum além da moldura.
//
// Cada painel é seu próprio chunk (`lazy`), baixado só quando o chefe
// abre aquele agente — o Cifra sozinho carrega os gráficos (graficos.tsx)
// que os outros três nunca usam, então sem isso todo mundo pagava o
// bundle de todo mundo desde o primeiro carregamento da página. O
// Suspense fica só em volta do CONTEÚDO (children de PainelAgente):
// a moldura (retrato, nome, estado, botão de fechar) aparece na hora,
// o esqueleto ocupa só o espaço de baixo enquanto o chunk chega.
const PainelAgenda = lazy(() => import('../agenda/PainelAgenda').then((m) => ({ default: m.PainelAgenda })))
const PainelFinanceiro = lazy(() =>
  import('../financeiro/PainelFinanceiro').then((m) => ({ default: m.PainelFinanceiro })),
)
const PainelNorte = lazy(() => import('../norte/PainelNorte').then((m) => ({ default: m.PainelNorte })))
const PainelSaude = lazy(() => import('../saude/PainelSaude').then((m) => ({ default: m.PainelSaude })))
const PainelPauta = lazy(() => import('../pauta/PainelPauta').then((m) => ({ default: m.PainelPauta })))
const PainelSafra = lazy(() => import('../safra/PainelSafra').then((m) => ({ default: m.PainelSafra })))

// A largura sai do TIPO de conteúdo, não do gosto: conversa/menu/card
// cabem numa faixa estreita; dashboard e formulário tabular não; ferramenta de uso diário vira uma janela quase do tamanho da tela.
const LARGURA_POR_AGENTE: Record<string, LarguraPainel> = {
  agenda: 'estreito',
  cifra: 'largo',
  vita: 'largo',
  norte: 'largo',
  pauta: 'janela',
  safra: 'largo',
}

interface Props {
  agenteId: string
  /** Já foi fechado: só continua aqui o tempo da animação de saída. */
  saindo?: boolean
  aoFechar: () => void
}

export function PainelDoAgente({ agenteId, saindo, aoFechar }: Props) {
  const agente = AGENTES.find((a) => a.id === agenteId)
  const { data: doBackend } = useAgentes()

  const largura = LARGURA_POR_AGENTE[agenteId] ?? 'estreito'
  if (!agente || (saindo && largura !== 'janela')) return null // o painel lateral some na hora, como sempre

  // A junção é por ESPECIALIDADE — o id numérico do backend não tem
  // relação com o id string do escritório (ver guia-tecnico, PARTE 10).
  const backend = agente.especialidade ? doBackend?.find((a) => a.especialidade === agente.especialidade) : undefined

  return (
    <PainelAgente
      agente={agente}
      estado={backend?.estado}
      largura={largura}
      saindo={saindo}
      aoFechar={aoFechar}
      extra={
        <>
          <OrcamentoDoAgente agente={agente} />
          <TracosDoAgente agente={agente} />
          <HumorDoAgente agente={agente} />
          <SeDaBemCom agente={agente} />
        </>
      }
    >
      <FronteiraDeErro key={agenteId}>
      <Suspense fallback={<EsqueletoPainel />}>
        {agenteId === 'agenda' && <PainelAgenda agente={agente} />}
        {agenteId === 'vita' && <PainelSaude />}
        {agenteId === 'norte' && <PainelNorte />}
        {agenteId === 'cifra' && <PainelFinanceiro />}
        {agenteId === 'pauta' && <PainelPauta />}
        {agenteId === 'safra' && <PainelSafra />}
        {ehConceito(agente) && <PainelConceito nome={agente.nome} funcao={agente.funcao} />}
      </Suspense>
      </FronteiraDeErro>
    </PainelAgente>
  )
}

// Agente conceito (Lume, Lar, Rota): a arte e a sala já existem no prédio, o backend ainda não. O painel diz isso
// em vez de abrir vazio — e deixa claro que ele está ali só para mostrar como o prédio cresce.
function PainelConceito({ nome, funcao }: { nome: string; funcao: string }) {
  return (
    <div style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 10, fontSize: 13, lineHeight: 1.5, color: 'var(--ink)' }}>
      <div style={{ fontSize: 10, letterSpacing: '0.09em', textTransform: 'uppercase', color: 'var(--ink-dim)' }}>agente conceito</div>
      <p style={{ margin: 0 }}>
        {nome} ({funcao.replace(' (conceito)', '')}) ainda não existe no backend: a aparência e a sala estão prontas, o trabalho
        dele não.
      </p>
      <p style={{ margin: 0, color: 'var(--ink-dim)' }}>
        Quando o agente ganhar backend, é só preencher a especialidade em features/predio/agentes.ts e criar o painel dele
        aqui em PainelDoAgente.
      </p>
    </div>
  )
}
