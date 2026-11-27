// "Posso tirar?" (R7): o chefe diz quanto, para quê e o motivo; o Safra responde com a conta, e o chefe registra o que
// fez. É só registro: o Safra nunca mexe no dinheiro (o saldo da caixinha ele atualiza à mão).
import { useState } from 'react'
import { mensagemDeErro } from '../../api/client'
import { useDecidirRetirada, usePedirRetirada } from '../../hooks/useSafra'
import type { Motivo, Retirada } from '../../types/safra'
import { Botao, Caixa, Rotulo } from '../pauta/pixel'
import { ATENCAO, BOM, COR, LINHA, PEQUENO } from './estilos'
import { MOTIVOS, lerValor, reais } from './logica'
import { Campo, Escolha, Valor } from './pecas'
import type { Avisar } from './PainelSafra'

const TITULO = { retirar: 'Pode retirar', nao_da_reserva: 'Não tire da reserva', sem_reserva: 'Reserva zerada' } as const

export function PossoTirar({ avisar }: { avisar: Avisar }) {
  const [valor, setValor] = useState('')
  const [paraQue, setParaQue] = useState('')
  const [motivo, setMotivo] = useState<Motivo | null>(null)
  const [recente, setRecente] = useState(false)
  const [resposta, setResposta] = useState<Retirada | null>(null)
  const pedir = usePedirRetirada()
  const decidir = useDecidirRetirada()

  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <Rotulo>posso tirar?</Rotulo>
      <form
        style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
        onSubmit={(e) => {
          e.preventDefault()
          const v = lerValor(valor)
          if (!v || !paraQue.trim() || !motivo) return avisar('Diga quanto, para quê e o motivo.', true)
          pedir.mutate({ valor: v, para_que: paraQue, motivo, aporte_recente: recente }, {
            onSuccess: setResposta,
            onError: (er) => avisar(mensagemDeErro(er), true),
          })
        }}
      >
        <div style={LINHA}>
          <Campo rotulo="quanto" valor={valor} aoMudar={setValor} placeholder="R$ 0,00" largura={120} />
          <Campo rotulo="para quê" valor={paraQue} aoMudar={setParaQue} placeholder="dentista, conserto do carro…" />
        </div>
        <Escolha rotulo="motivo" valor={motivo} aoEscolher={setMotivo} opcoes={MOTIVOS.map((m) => ({ valor: m.valor, rotulo: m.rotulo }))} />
        <label style={{ ...PEQUENO, display: 'flex', alignItems: 'center', gap: 6 }}>
          <input type="checkbox" checked={recente} onChange={(e) => setRecente(e.target.checked)} />
          coloquei dinheiro na reserva nos últimos 30 dias
        </label>
        <div><Botao type="submit" cor={COR} cheio desligado={pedir.isPending}>{pedir.isPending ? 'pensando…' : 'perguntar ao Safra'}</Botao></div>
      </form>

      {resposta && (
        <Caixa cor={resposta.resultado.veredito === 'retirar' ? BOM : ATENCAO}>
          <Valor cor={resposta.resultado.veredito === 'retirar' ? BOM : ATENCAO}>{TITULO[resposta.resultado.veredito]}</Valor>
          <ul style={{ ...PEQUENO, margin: '6px 0', paddingLeft: 18 }}>
            {resposta.resultado.motivos.map((m) => <li key={m}>{m}</li>)}
            {resposta.resultado.de_onde.map((d) => <li key={d.caixinha}>Tire {reais(d.valor)} da {d.caixinha}.</li>)}
            {resposta.resultado.opcoes?.map((o) => <li key={o.opcao}>{o.texto}</li>)}
          </ul>
          {resposta.decisao ? (
            <p style={PEQUENO}>Registrado: {resposta.decisao}.</p>
          ) : (
            <div style={LINHA}>
              {(['retirei', 'parcelei', 'esperei', 'desisti'] as const).map((d) => (
                <Botao key={d} cor={COR} pequeno desligado={decidir.isPending}
                  onClick={() => decidir.mutate({ id: resposta.id, decisao: d }, {
                    onSuccess: (r) => { setResposta(r); avisar(d === 'retirei' ? 'Registrado. Atualize o saldo da caixinha quando o dinheiro sair.' : 'Registrado.') },
                    onError: (er) => avisar(mensagemDeErro(er), true),
                  })}
                >
                  {d}
                </Botao>
              ))}
            </div>
          )}
        </Caixa>
      )}
    </section>
  )
}
