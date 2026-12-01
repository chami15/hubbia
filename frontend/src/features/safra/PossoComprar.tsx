// "Posso comprar?" (R1 + R4): o chefe descreve a compra; o Safra pré-seleciona a natureza pela descrição (dicionário no
// backend, sem LLM), devolve o veredito (crédito em Nx, pix ou juntar) com os motivos e as alternativas descartadas
// ("abrir a conta"), e o chefe registra o que fez. "Comprei no crédito" entra sozinho nas próximas faturas.
import { useState } from 'react'
import { mensagemDeErro } from '../../api/client'
import { sugerirNatureza } from '../../api/safra'
import { useDecidirSimulacao, useSimulacoes, useSimular } from '../../hooks/useSafra'
import type { Natureza, Simulacao } from '../../types/safra'
import { Botao, Caixa, Rotulo } from '../pauta/pixel'
import { ATENCAO, BOM, COR, LINHA, PEQUENO, RUIM } from './estilos'
import { NATUREZAS, lerValor, reais, tituloDoVeredito } from './logica'
import { Campo, Escolha, Valor } from './pecas'
import type { Avisar } from './PainelSafra'

export function PossoComprar({ avisar }: { avisar: Avisar }) {
  const [descricao, setDescricao] = useState('')
  const [natureza, setNatureza] = useState<Natureza | null>(null)
  const [valor, setValor] = useState('')
  const [avista, setAvista] = useState('')
  const [parcelas, setParcelas] = useState('1')
  const [proveito, setProveito] = useState('')
  const [evento, setEvento] = useState('')
  const [resposta, setResposta] = useState<Simulacao | null>(null)
  const simular = useSimular()

  // pré-seleção ao sair do campo (não a cada tecla): a natureza é do chefe, o Safra só sugere
  async function sugerir() {
    if (!descricao.trim() || natureza) return
    try {
      const n = await sugerirNatureza(descricao)
      if (n) setNatureza(n)
    } catch {
      // sem sugestão: o chefe escolhe
    }
  }

  const def = NATUREZAS.find((n) => n.valor === natureza)
  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <Rotulo>posso comprar?</Rotulo>
      <form
        style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
        onSubmit={(e) => {
          e.preventDefault()
          const total = lerValor(valor)
          const vista = avista ? lerValor(avista) : null
          if (!descricao.trim() || !total || (avista && !vista)) return avisar('Diga o que é e o preço.', true)
          if (natureza === 'evento' && !evento) return avisar('Compra para um evento: diga a data dele.', true)
          simular.mutate({
            descricao, valor_total: total, natureza, valor_avista: vista, parcelas_sem_juros: Number(parcelas) || 1,
            meses_proveito: proveito === '' ? null : Number(proveito), data_evento: natureza === 'evento' ? evento : null,
          }, { onSuccess: setResposta, onError: (er) => avisar(mensagemDeErro(er), true) })
        }}
      >
        <Campo rotulo="o que é" valor={descricao} aoMudar={setDescricao} aoSair={sugerir} placeholder="Jogo de PS5, geladeira, viagem…" />
        <div>
          <Escolha rotulo="tipo de compra" valor={natureza} aoEscolher={(n) => { setNatureza(n); setProveito('') }}
            opcoes={NATUREZAS.map((n) => ({ valor: n.valor, rotulo: n.rotulo, dica: n.dica }))} />
          {def && <p style={{ ...PEQUENO, margin: '4px 0 0' }}>{def.dica}</p>}
        </div>
        <div style={LINHA}>
          <Campo rotulo="preço parcelado (total)" valor={valor} aoMudar={setValor} placeholder="R$ 0,00" largura={150} />
          <Campo rotulo="à vista/pix (se tem desconto)" valor={avista} aoMudar={setAvista} placeholder="R$ 0,00" largura={180} />
          <Campo rotulo="até quantas vezes sem juros" valor={parcelas} aoMudar={setParcelas} tipo="number" largura={170} />
        </div>
        {natureza && natureza !== 'consumo' && natureza !== 'evento' && (
          <Campo rotulo="quantos meses vai aproveitar" valor={proveito} aoMudar={setProveito} tipo="number" largura={200}
            placeholder={String(def?.proveito ?? '')} dica={`padrão para ${def?.rotulo}: ${def?.proveito} meses`} />
        )}
        {natureza === 'evento' && <Campo rotulo="data do evento" valor={evento} aoMudar={setEvento} tipo="date" largura={170} />}
        <div><Botao type="submit" cor={COR} cheio desligado={simular.isPending}>{simular.isPending ? 'fazendo a conta…' : 'perguntar ao Safra'}</Botao></div>
      </form>
      {resposta && <Veredito s={resposta} aoMudar={setResposta} avisar={avisar} />}
      <Historico />
    </section>
  )
}

function Veredito({ s, aoMudar, avisar }: { s: Simulacao; aoMudar: (s: Simulacao) => void; avisar: Avisar }) {
  const [conta, setConta] = useState(false)
  const decidir = useDecidirSimulacao()
  const v = s.resultado.veredito
  const cor = v.forma === 'juntar' ? ATENCAO : BOM
  return (
    <Caixa cor={cor}>
      <Valor cor={cor}>{tituloDoVeredito(v)}</Valor>
      <ul style={{ ...PEQUENO, margin: '6px 0', paddingLeft: 18 }}>
        {s.resultado.motivos.map((m) => <li key={m}>{m}</li>)}
      </ul>
      <Botao cor={COR} pequeno onClick={() => setConta(!conta)}>{conta ? 'fechar a conta' : 'abrir a conta'}</Botao>
      {conta && (
        <table style={{ ...PEQUENO, width: '100%', marginTop: 6, borderCollapse: 'collapse' }}>
          <tbody>
            {s.resultado.alternativas.map((a) => (
              <tr key={a.parcelas}>
                <td style={{ padding: '2px 6px 2px 0' }}>{a.parcelas}x de {reais(a.valor_parcela)}</td>
                <td style={{ color: a.cabe ? BOM : RUIM }}>{a.cabe ? 'cabe' : a.por_que}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {s.decisao ? (
        <p style={{ ...PEQUENO, marginBottom: 0 }}>Registrado: {s.decisao === 'credito' ? `crédito em ${s.parcelas_escolhidas}x` : s.decisao}.</p>
      ) : (
        <div style={{ ...LINHA, marginTop: 8 }}>
          {v.forma === 'credito' && (
            <Botao cor={COR} cheio pequeno desligado={decidir.isPending}
              onClick={() => decidir.mutate({ id: s.id, decisao: 'credito' }, {
                onSuccess: (r) => { aoMudar(r); avisar('Lançado no cartão: já aparece nas próximas faturas.') },
                onError: (er) => avisar(mensagemDeErro(er), true),
              })}>
              comprei assim
            </Botao>
          )}
          <Botao cor={COR} pequeno desligado={decidir.isPending}
            onClick={() => decidir.mutate({ id: s.id, decisao: 'pix' }, { onSuccess: aoMudar, onError: (er) => avisar(mensagemDeErro(er), true) })}>
            paguei no pix
          </Botao>
          <Botao cor={COR} pequeno desligado={decidir.isPending}
            onClick={() => decidir.mutate({ id: s.id, decisao: 'desisti' }, { onSuccess: aoMudar, onError: (er) => avisar(mensagemDeErro(er), true) })}>
            desisti
          </Botao>
        </div>
      )}
    </Caixa>
  )
}

function Historico() {
  const { data: lista = [] } = useSimulacoes()
  if (!lista.length) return null
  return (
    <details style={PEQUENO}>
      <summary style={{ cursor: 'pointer' }}>últimas perguntas ({lista.length})</summary>
      <ul style={{ margin: '6px 0', paddingLeft: 18 }}>
        {lista.slice(0, 10).map((s) => (
          <li key={s.id}>
            {s.descricao} ({reais(s.valor_total)}): {tituloDoVeredito(s.resultado.veredito).toLowerCase()}
            {s.decisao && ` · ${s.decisao === 'credito' ? `comprou em ${s.parcelas_escolhidas}x` : s.decisao}`}
          </li>
        ))}
      </ul>
    </details>
  )
}
