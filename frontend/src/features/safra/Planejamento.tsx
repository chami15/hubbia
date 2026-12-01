// Aba "Planejamento": o cartão (limite, teto definido e o ideal com a conta), as próximas 12 faturas em barras contra o
// teto, os compromissos (fixos e parcelas) e o "posso comprar?". Nada aqui chama LLM.
import { useState } from 'react'
import { mensagemDeErro } from '../../api/client'
import { useAtualizarCartao, useCompromissos, useCriarCartao, useCriarCompromisso, useEncerrarCompromisso, usePlanejamento } from '../../hooks/useSafra'
import type { Cartao, Planejamento as TPlanejamento } from '../../types/safra'
import { Botao, Caixa, Rotulo } from '../pauta/pixel'
import { COR, FONTE_TITULO, LINHA, PEQUENO, RUIM } from './estilos'
import { barrasDasFaturas, lerValor, mesCurto, primeiroDia, reais } from './logica'
import { Campo, Escolha, Valor } from './pecas'
import { PossoComprar } from './PossoComprar'
import type { Avisar } from './PainelSafra'

export function Planejamento({ avisar }: { avisar: Avisar }) {
  const { data: plano, isLoading } = usePlanejamento()
  if (isLoading || !plano) return <p style={PEQUENO}>Carregando o planejamento…</p>
  if (!plano.cartao) return <NovoCartao avisar={avisar} />
  return (
    <>
      <Teto plano={plano} cartao={plano.cartao} avisar={avisar} />
      <Faturas plano={plano} />
      <Compromissos cartao={plano.cartao} avisar={avisar} />
      <PossoComprar avisar={avisar} />
    </>
  )
}

function NovoCartao({ avisar }: { avisar: Avisar }) {
  const [nome, setNome] = useState('')
  const [limite, setLimite] = useState('')
  const [fecha, setFecha] = useState('')
  const [vence, setVence] = useState('')
  const [teto, setTeto] = useState('')
  const criar = useCriarCartao()
  return (
    <Caixa cor={COR}>
      <p style={{ ...PEQUENO, marginTop: 0 }}>Cadastre o cartão para o Safra projetar as faturas e dizer se uma compra cabe.</p>
      <form
        style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
        onSubmit={(e) => {
          e.preventDefault()
          const l = lerValor(limite)
          const t = teto ? lerValor(teto) : null
          if (!nome.trim() || !l || !Number(fecha) || !Number(vence) || (teto && !t)) return avisar('Preencha nome, limite, fechamento e vencimento.', true)
          criar.mutate({ nome, limite: l, dia_fechamento: Number(fecha), dia_vencimento: Number(vence), teto_fatura: t }, {
            onSuccess: () => avisar('Cartão cadastrado.'),
            onError: (er) => avisar(mensagemDeErro(er), true),
          })
        }}
      >
        <div style={LINHA}>
          <Campo rotulo="nome" valor={nome} aoMudar={setNome} placeholder="Nubank" />
          <Campo rotulo="limite" valor={limite} aoMudar={setLimite} placeholder="R$ 0,00" largura={120} />
        </div>
        <div style={LINHA}>
          <Campo rotulo="dia do fechamento" valor={fecha} aoMudar={setFecha} tipo="number" largura={140} />
          <Campo rotulo="dia do vencimento" valor={vence} aoMudar={setVence} tipo="number" largura={140} />
          <Campo rotulo="teto da fatura (opcional)" valor={teto} aoMudar={setTeto} placeholder="R$ 0,00" largura={170} dica="sem teto, vale o ideal" />
        </div>
        <div><Botao type="submit" cor={COR} cheio desligado={criar.isPending}>cadastrar cartão</Botao></div>
      </form>
    </Caixa>
  )
}

function Teto({ plano, cartao, avisar }: { plano: TPlanejamento; cartao: Cartao; avisar: Avisar }) {
  const [novo, setNovo] = useState('')
  const atualizar = useAtualizarCartao()
  return (
    <Caixa>
      <div style={{ ...LINHA, justifyContent: 'space-between' }}>
        <Valor>{cartao.nome}</Valor>
        <span style={PEQUENO}>limite {reais(cartao.limite)} · fecha dia {cartao.dia_fechamento} · vence dia {cartao.dia_vencimento}</span>
      </div>
      <div style={{ ...LINHA, marginTop: 8 }}>
        <Rotulo>teto da fatura</Rotulo>
        <Valor cor={COR}>{plano.teto.definido !== null ? reais(plano.teto.definido) : 'não definido'}</Valor>
        <span style={PEQUENO}>ideal: {plano.teto.ideal !== null ? reais(plano.teto.ideal) : '—'}</span>
      </div>
      <p style={{ ...PEQUENO, margin: '4px 0 8px' }}>{plano.teto.conta}</p>
      <form
        style={LINHA}
        onSubmit={(e) => {
          e.preventDefault()
          const v = lerValor(novo)
          if (!v) return avisar('Digite o teto, como 800.', true)
          atualizar.mutate({ id: cartao.id, teto_fatura: v }, {
            onSuccess: () => { setNovo(''); avisar('Teto guardado.') },
            onError: (er) => avisar(mensagemDeErro(er), true),
          })
        }}
      >
        <Campo rotulo="mudar o teto" valor={novo} aoMudar={setNovo} placeholder="R$ 0,00" largura={130} />
        <Botao type="submit" cor={COR} pequeno desligado={atualizar.isPending}>guardar</Botao>
        {plano.teto.ideal !== null && (
          <Botao cor={COR} pequeno desligado={atualizar.isPending}
            onClick={() => atualizar.mutate({ id: cartao.id, teto_fatura: String(plano.teto.ideal) }, { onSuccess: () => avisar('Teto = ideal.') })}>
            usar o ideal
          </Botao>
        )}
      </form>
    </Caixa>
  )
}

function Faturas({ plano }: { plano: TPlanejamento }) {
  const teto = plano.teto.definido ?? plano.teto.ideal
  const { barras, linhaDoTeto } = barrasDasFaturas(plano.faturas, teto)
  const ALTURA = 110
  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <Rotulo>próximas 12 faturas</Rotulo>
      <div role="img" aria-label="próximas 12 faturas contra o teto"
        style={{ position: 'relative', height: ALTURA + 18, display: 'grid', gridTemplateColumns: 'repeat(12, 1fr)', gap: 4, alignItems: 'end' }}>
        {linhaDoTeto !== null && (
          <div aria-hidden style={{ position: 'absolute', left: 0, right: 0, bottom: 18 + (linhaDoTeto / 100) * ALTURA, borderTop: `2px dashed ${COR}` }} />
        )}
        {barras.map((b) => (
          <div key={b.mes} title={`${b.rotulo}: ${reais(b.valor)}`} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
            <div style={{ width: '100%', height: Math.max(2, (b.altura / 100) * ALTURA), background: b.acima ? RUIM : COR, opacity: b.acima ? 1 : 0.85 }} />
            <span style={{ fontSize: 11, color: 'var(--ink-dim)', fontFamily: FONTE_TITULO }}>{b.rotulo}</span>
          </div>
        ))}
      </div>
      <p style={{ ...PEQUENO, margin: 0 }}>
        {plano.faturas[0] && <>Este mês: {reais(plano.faturas[0].fatura)}. </>}
        Limite livre mais baixo: {reais(Math.min(...plano.faturas.map((f) => Number(f.limite_livre))))}.
        {teto !== null && <> A linha tracejada é o teto.</>}
      </p>
    </section>
  )
}

function Compromissos({ cartao, avisar }: { cartao: Cartao; avisar: Avisar }) {
  const { data: lista = [] } = useCompromissos()
  const [descricao, setDescricao] = useState('')
  const [tipo, setTipo] = useState<'fixo' | 'parcelada'>('parcelada')
  const [valor, setValor] = useState('')
  const [mes, setMes] = useState('')
  const [parcelas, setParcelas] = useState('')
  const criar = useCriarCompromisso()
  const encerrar = useEncerrarCompromisso()
  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <Rotulo>o que já pesa no cartão</Rotulo>
      {lista.length === 0 && <p style={PEQUENO}>Nada lançado. Lance os gastos fixos (assinaturas) e as compras parceladas em andamento.</p>}
      {lista.map((c) => (
        <div key={c.id} style={{ ...LINHA, justifyContent: 'space-between', fontSize: 13 }}>
          <span>
            {c.descricao}{' '}
            <span style={PEQUENO}>
              {c.tipo === 'fixo' ? 'todo mês' : c.parcela_do_mes ? `parcela ${c.parcela_do_mes}/${c.parcelas_total}` : `${c.parcelas_total}x, começa em ${mesCurto(c.primeiro_mes)}`}
            </span>
          </span>
          <span style={LINHA}>
            {reais(c.valor_parcela)}
            <Botao cor={COR} pequeno titulo="encerrar (sai das próximas faturas)" onClick={() => encerrar.mutate(c.id, { onSuccess: () => avisar(`${c.descricao} encerrado.`) })}>x</Botao>
          </span>
        </div>
      ))}
      <form
        style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
        onSubmit={(e) => {
          e.preventDefault()
          const v = lerValor(valor)
          if (!descricao.trim() || !v || !mes || (tipo === 'parcelada' && !Number(parcelas))) return avisar('Preencha descrição, valor, mês e parcelas.', true)
          criar.mutate({ cartao_id: cartao.id, descricao, tipo, valor_parcela: v, primeiro_mes: primeiroDia(mes), parcelas_total: tipo === 'parcelada' ? Number(parcelas) : null }, {
            onSuccess: () => { setDescricao(''); setValor(''); setParcelas(''); avisar('Lançado.') },
            onError: (er) => avisar(mensagemDeErro(er), true),
          })
        }}
      >
        <Escolha rotulo="tipo" valor={tipo} aoEscolher={setTipo} opcoes={[{ valor: 'parcelada', rotulo: 'parcelada' }, { valor: 'fixo', rotulo: 'fixo (todo mês)' }]} />
        <div style={LINHA}>
          <Campo rotulo="descrição" valor={descricao} aoMudar={setDescricao} placeholder="Fone" />
          <Campo rotulo="valor da parcela" valor={valor} aoMudar={setValor} placeholder="R$ 0,00" largura={120} />
          <Campo rotulo="1ª fatura" valor={mes} aoMudar={setMes} tipo="month" largura={150} />
          {tipo === 'parcelada' && <Campo rotulo="parcelas" valor={parcelas} aoMudar={setParcelas} tipo="number" largura={80} />}
        </div>
        <div><Botao type="submit" cor={COR} pequeno desligado={criar.isPending}>+ lançar</Botao></div>
      </form>
    </section>
  )
}
