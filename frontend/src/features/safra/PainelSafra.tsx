// Painel do Safra (gerente do dinheiro), em pixel art como o da Pauta. Duas abas (desenho aprovado em 2026-11-27):
//   Carteira e plano: CDI, caixinhas, reserva de emergência, objetivos, "posso tirar?" e os ajustes.
//   Planejamento: cartão e teto, as 12 faturas, o que já pesa no cartão e o "posso comprar?".
// Os avisos (só no painel, decisão do chefe) ficam no topo, nas duas abas. Só o botão do relatório do mês chama LLM,
// e só por clique (RNF01). O CDI do Banco Central é buscado pelo backend no máximo uma vez por dia.
import { useEffect, useState } from 'react'
import { usePlanejamento } from '../../hooks/useSafra'
import { Botao } from '../pauta/pixel'
import { Carteira } from './Carteira'
import { Planejamento } from './Planejamento'
import { COR, FONTE } from './estilos'
import { Avisos } from './pecas'
import '../pauta/pauta.css'

export type Avisar = (texto: string, erro?: boolean) => void

type Aba = 'carteira' | 'planejamento'

export function PainelSafra() {
  const [aba, setAba] = useState<Aba>('planejamento')
  const [aviso, setAviso] = useState<{ texto: string; erro: boolean } | null>(null)
  const avisar: Avisar = (texto, erro = false) => setAviso({ texto, erro })
  useEffect(() => {
    if (!aviso) return
    const t = setTimeout(() => setAviso(null), aviso.erro ? 9000 : 4000)
    return () => clearTimeout(t)
  }, [aviso])
  const { data: plano, isError } = usePlanejamento()

  return (
    <div className="pauta-painel" style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: 14, display: 'flex', flexDirection: 'column', gap: 14, fontFamily: FONTE, color: 'var(--ink)' }}>
      <div role="tablist" aria-label="abas do Safra" style={{ display: 'flex', gap: 8 }}>
        {([['planejamento', 'planejamento'], ['carteira', 'carteira e plano']] as const).map(([valor, rotulo]) => (
          <Botao key={valor} cor={COR} cheio={aba === valor} onClick={() => setAba(valor)}>{rotulo}</Botao>
        ))}
      </div>
      {isError && <p style={{ color: 'var(--danger)', fontSize: 13 }}>Não consegui falar com o backend do Safra.</p>}
      {plano && <Avisos lista={plano.avisos} />}
      {aviso && (
        // grudado no topo da área que rola: o botão que deu erro pode estar lá embaixo (achado no navegador: o erro do
        // relatório saía no topo, fora da vista de quem tinha rolado até o botão)
        <div role="status" style={{ position: 'sticky', top: -14, zIndex: 2, background: 'var(--deck)', padding: '8px 0', borderBottom: '1px solid var(--deck-line)', fontSize: 13, color: aviso.erro ? 'var(--danger)' : 'var(--good)', display: 'flex', justifyContent: 'space-between', gap: 8 }}>
          <span>{aviso.texto}</span>
          <button type="button" onClick={() => setAviso(null)} aria-label="fechar aviso" style={{ background: 'none', border: 0, color: 'inherit', cursor: 'pointer', fontFamily: FONTE }}>x</button>
        </div>
      )}
      {aba === 'carteira' ? <Carteira avisar={avisar} /> : <Planejamento avisar={avisar} />}
    </div>
  )
}
