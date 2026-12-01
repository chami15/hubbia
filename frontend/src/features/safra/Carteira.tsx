// Aba "Carteira e plano": o CDI em uso, as caixinhas (saldo que o chefe atualiza à mão, quanto rende de verdade), a
// reserva de emergência (objetivo 1), os objetivos depois dela e o "posso tirar?". Nada aqui chama LLM.
import { useState } from 'react'
import { mensagemDeErro } from '../../api/client'
import {
  useAtualizarCaixinha, useAtualizarConfig, useCarteira, useConcluirObjetivo, useConfigSafra, useCriarCaixinha, useCriarObjetivo,
  usePlanejamento,
} from '../../hooks/useSafra'
import type { CaixinhaComRendimento, Papel, Planejamento } from '../../types/safra'
import { Barra, Botao, Caixa, Rotulo } from '../pauta/pixel'
import { BOM, COR, LINHA, PEQUENO, RUIM } from './estilos'
import { blocos, lerValor, mesCurto, num, pct, reais } from './logica'
import { Campo, Escolha, Valor } from './pecas'
import { PossoTirar } from './PossoTirar'
import { Relatorio } from './Relatorio'
import type { Avisar } from './PainelSafra'

export function Carteira({ avisar }: { avisar: Avisar }) {
  const { data: carteira, isLoading } = useCarteira()
  const { data: plano } = usePlanejamento()
  if (isLoading || !carteira) return <p style={PEQUENO}>Carregando a carteira…</p>
  const { cdi } = carteira
  return (
    <>
      <Cdi cdi={cdi} avisar={avisar} />
      <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <Rotulo>caixinhas</Rotulo>
        {carteira.caixinhas.length === 0 && <p style={PEQUENO}>Cadastre suas caixinhas (as duas de CDB) para o Safra fazer as contas.</p>}
        {carteira.caixinhas.map((c) => <LinhaCaixinha key={c.id} c={c} avisar={avisar} />)}
        <NovaCaixinha avisar={avisar} />
      </section>
      {plano && <Reserva plano={plano} />}
      {plano && <Objetivos plano={plano} avisar={avisar} />}
      <PossoTirar avisar={avisar} />
      <Relatorio avisar={avisar} />
      <Ajustes avisar={avisar} />
    </>
  )
}

function Cdi({ cdi, avisar }: { cdi: { cdi_aa: number | string | null; fonte: string | null; data: string | null; aviso: string | null }; avisar: Avisar }) {
  const [valor, setValor] = useState('')
  const config = useAtualizarConfig()
  const origem = cdi.fonte === 'manual' ? 'digitado por você' : cdi.data ? `Banco Central, ${cdi.data.split('-').reverse().slice(0, 2).join('/')}` : ''
  return (
    <Caixa>
      <div style={LINHA}>
        <Rotulo>CDI</Rotulo>
        <Valor cor={COR}>{cdi.cdi_aa !== null ? `${pct(cdi.cdi_aa)} ao ano` : 'sem CDI'}</Valor>
        <span style={PEQUENO}>{origem}</span>
      </div>
      {cdi.aviso && (
        <>
          <p style={{ ...PEQUENO, margin: '6px 0' }}>{cdi.aviso}</p>
          <form
            style={LINHA}
            onSubmit={(e) => {
              e.preventDefault()
              const v = lerValor(valor)
              if (!v) return avisar('Digite o CDI ao ano, como 13,65.', true)
              config.mutate({ cdi_manual_aa: v }, { onSuccess: () => avisar('CDI guardado.'), onError: (er) => avisar(mensagemDeErro(er), true) })
            }}
          >
            <Campo rotulo="CDI ao ano (%)" valor={valor} aoMudar={setValor} placeholder="13,65" largura={140} />
            <Botao type="submit" cor={COR} cheio pequeno desligado={config.isPending}>guardar</Botao>
          </form>
        </>
      )}
    </Caixa>
  )
}

function LinhaCaixinha({ c, avisar }: { c: CaixinhaComRendimento; avisar: Avisar }) {
  const [saldo, setSaldo] = useState('')
  const atualizar = useAtualizarCaixinha()
  const mes = c.rendimento?.mes
  return (
    <Caixa cor={c.papel === 'reserva' ? COR : undefined}>
      <div style={{ ...LINHA, justifyContent: 'space-between' }}>
        <div style={LINHA}>
          <Valor>{c.nome}</Valor>
          <span style={PEQUENO}>{pct(c.percentual_cdi)} do CDI · {c.papel === 'reserva' ? 'reserva' : 'investimento'}</span>
        </div>
        <Valor cor={COR}>{reais(c.saldo)}</Valor>
      </div>
      {mes && (
        <p style={{ ...PEQUENO, margin: '6px 0 0' }}>
          Rende uns <span style={{ color: BOM }}>{reais(mes.liquido)}</span> por mês já sem imposto ({reais(c.rendimento?.ano.liquido)} em um ano).
          {c.a_mais_na_melhor && <> Na {c.a_mais_na_melhor.caixinha}, renderia {reais(c.a_mais_na_melhor.por_mes)} a mais por mês.</>}
        </p>
      )}
      <form
        style={{ ...LINHA, marginTop: 8 }}
        onSubmit={(e) => {
          e.preventDefault()
          const v = lerValor(saldo)
          if (!v) return avisar('Digite o saldo, como 1.234,56.', true)
          atualizar.mutate({ id: c.id, saldo: v }, {
            onSuccess: () => { setSaldo(''); avisar(`Saldo da ${c.nome} atualizado.`) },
            onError: (er) => avisar(mensagemDeErro(er), true),
          })
        }}
      >
        <Campo rotulo="saldo de hoje" valor={saldo} aoMudar={setSaldo} placeholder="R$ 0,00" largura={140} />
        <Botao type="submit" cor={COR} pequeno desligado={atualizar.isPending}>atualizar</Botao>
      </form>
    </Caixa>
  )
}

function NovaCaixinha({ avisar }: { avisar: Avisar }) {
  const [aberta, setAberta] = useState(false)
  const [nome, setNome] = useState('')
  const [percentual, setPercentual] = useState('')
  const [saldo, setSaldo] = useState('')
  const [papel, setPapel] = useState<Papel>('reserva')
  const criar = useCriarCaixinha()
  if (!aberta) return <div><Botao cor={COR} pequeno onClick={() => setAberta(true)}>+ caixinha</Botao></div>
  return (
    <Caixa>
      <form
        style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
        onSubmit={(e) => {
          e.preventDefault()
          const p = lerValor(percentual)
          const s = lerValor(saldo || '0')
          if (!nome.trim() || !p || !s) return avisar('Preencha nome, % do CDI e saldo.', true)
          criar.mutate({ nome, percentual_cdi: p, saldo: s, papel }, {
            onSuccess: () => { setAberta(false); setNome(''); setPercentual(''); setSaldo(''); avisar('Caixinha cadastrada.') },
            onError: (er) => avisar(mensagemDeErro(er), true),
          })
        }}
      >
        <div style={LINHA}>
          <Campo rotulo="nome" valor={nome} aoMudar={setNome} placeholder="Reserva" />
          <Campo rotulo="% do CDI" valor={percentual} aoMudar={setPercentual} placeholder="100" largura={90} />
          <Campo rotulo="saldo" valor={saldo} aoMudar={setSaldo} placeholder="R$ 0,00" largura={120} />
        </div>
        <Escolha rotulo="papel da caixinha" valor={papel} aoEscolher={setPapel}
          opcoes={[{ valor: 'reserva', rotulo: 'reserva de emergência' }, { valor: 'investimento', rotulo: 'investimento' }]} />
        <div style={LINHA}>
          <Botao type="submit" cor={COR} cheio pequeno desligado={criar.isPending}>cadastrar</Botao>
          <Botao cor={COR} pequeno onClick={() => setAberta(false)}>cancelar</Botao>
        </div>
      </form>
    </Caixa>
  )
}

function Reserva({ plano }: { plano: Planejamento }) {
  const r = plano.plano.reserva
  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <Rotulo>reserva de emergência (objetivo 1)</Rotulo>
      {!r ? (
        <p style={PEQUENO}>{plano.plano.aviso}</p>
      ) : (
        <Caixa cor={r.completa ? BOM : COR}>
          <div style={{ ...LINHA, justifyContent: 'space-between' }}>
            <Valor>{reais(r.saldo)} de {reais(r.alvo)}</Valor>
            <span style={PEQUENO}>{r.conta}</span>
          </div>
          <div style={{ margin: '8px 0' }}><Barra acesos={blocos(r.saldo, r.alvo)} cor={r.completa ? BOM : COR} /></div>
          <p style={{ ...PEQUENO, margin: 0 }}>
            {r.completa
              ? 'Completa. Os aportes vão para os objetivos abaixo.'
              : `Faltam ${reais(r.falta)}. Investindo ${reais(plano.plano.aporte_mensal)} por mês, fica pronta em uns ${r.meses_para_completar} meses. Até lá, todo aporte vai para ela.`}
          </p>
        </Caixa>
      )}
    </section>
  )
}

function Objetivos({ plano, avisar }: { plano: Planejamento; avisar: Avisar }) {
  const [nome, setNome] = useState('')
  const [valor, setValor] = useState('')
  const [prazo, setPrazo] = useState('')
  const criar = useCriarObjetivo()
  const concluir = useConcluirObjetivo()
  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <Rotulo>objetivos depois da reserva</Rotulo>
      {plano.plano.objetivos.map((o) => (
        <Caixa key={o.id} cor={o.concluivel ? BOM : undefined}>
          <div style={{ ...LINHA, justifyContent: 'space-between' }}>
            <Valor>{o.nome}</Valor>
            <span style={PEQUENO}>{reais(o.guardado)} de {reais(o.valor_alvo)}{o.prazo ? ` · até ${mesCurto(o.prazo)}` : ''}</span>
          </div>
          <p style={{ ...PEQUENO, margin: '6px 0 0' }}>
            {o.concluivel ? 'Já dá: o saldo das caixinhas de investimento cobre.' : `Faltam ${reais(o.falta)}. No ritmo atual, uns ${o.meses_no_ritmo ?? '?'} meses (contando a reserva antes).`}
            {/* o "por mês no prazo" é só para este objetivo, sem a reserva na frente: dito assim para não parecer contradizer o "não chega" */}
            {o.por_mes_no_prazo !== null && !o.concluivel && <> Guardando só para ele, {reais(o.por_mes_no_prazo)} por mês chegam no prazo.</>}
            {o.chega_no_prazo === false && <span style={{ color: RUIM }}> Não chega no prazo neste ritmo.</span>}
          </p>
          {o.concluivel && (
            <div style={{ marginTop: 6 }}>
              <Botao cor={BOM} pequeno onClick={() => concluir.mutate(o.id, { onSuccess: () => avisar(`${o.nome}: concluído.`) })}>concluído</Botao>
            </div>
          )}
        </Caixa>
      ))}
      <form
        style={LINHA}
        onSubmit={(e) => {
          e.preventDefault()
          const v = lerValor(valor)
          if (!nome.trim() || !v) return avisar('Diga o nome e o valor do objetivo.', true)
          criar.mutate({ nome, valor_alvo: v, prazo: prazo ? `${prazo}-01` : null }, {
            onSuccess: () => { setNome(''); setValor(''); setPrazo(''); avisar('Objetivo na fila.') },
            onError: (er) => avisar(mensagemDeErro(er), true),
          })
        }}
      >
        <Campo rotulo="novo objetivo" valor={nome} aoMudar={setNome} placeholder="Viagem" />
        <Campo rotulo="valor" valor={valor} aoMudar={setValor} placeholder="R$ 0,00" largura={110} />
        <Campo rotulo="prazo (opcional)" valor={prazo} aoMudar={setPrazo} tipo="month" largura={150} />
        <Botao type="submit" cor={COR} pequeno desligado={criar.isPending}>+ objetivo</Botao>
      </form>
    </section>
  )
}

function Ajustes({ avisar }: { avisar: Avisar }) {
  const { data: cfg } = useConfigSafra()
  const [aberto, setAberto] = useState(false)
  const [renda, setRenda] = useState('')
  const [investir, setInvestir] = useState('')
  const [meses, setMeses] = useState('')
  const [peso, setPeso] = useState('')
  const salvar = useAtualizarConfig()
  if (!cfg) return null
  if (!aberto) {
    return (
      <p style={PEQUENO}>
        Investir {pct(cfg.investimento_min_pct)} da renda · reserva de {cfg.reserva_meses} meses · parcela até {pct(cfg.peso_max_parcela_pct)} do teto
        {cfg.renda_manual !== null && <> · renda {reais(cfg.renda_manual)}</>}{' '}
        <Botao cor={COR} pequeno onClick={() => setAberto(true)}>ajustar</Botao>
      </p>
    )
  }
  return (
    <Caixa>
      <form
        style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
        onSubmit={(e) => {
          e.preventDefault()
          const dados: Record<string, string | number | null> = {}
          if (renda) dados.renda_manual = lerValor(renda)
          if (investir) dados.investimento_min_pct = lerValor(investir)
          if (meses) dados.reserva_meses = Number(meses)
          if (peso) dados.peso_max_parcela_pct = lerValor(peso)
          if (Object.values(dados).some((v) => v === null || Number.isNaN(v))) return avisar('Algum valor não ficou claro.', true)
          salvar.mutate(dados, {
            onSuccess: () => { setAberto(false); avisar('Ajustes guardados.') },
            onError: (er) => avisar(mensagemDeErro(er), true),
          })
        }}
      >
        <div style={LINHA}>
          <Campo rotulo="sua renda por mês" valor={renda} aoMudar={setRenda} placeholder={reais(cfg.renda_manual ?? 0)} dica="vale mais que a calculada pela Cifra" />
          <Campo rotulo="investir (% da renda)" valor={investir} aoMudar={setInvestir} placeholder={String(num(cfg.investimento_min_pct))} largura={150} dica="mínimo recomendado: 20" />
        </div>
        <div style={LINHA}>
          <Campo rotulo="reserva (meses de renda)" valor={meses} aoMudar={setMeses} tipo="number" placeholder={String(cfg.reserva_meses)} largura={170} />
          <Campo rotulo="parcela até (% do teto)" valor={peso} aoMudar={setPeso} placeholder={String(num(cfg.peso_max_parcela_pct))} largura={170} />
        </div>
        <div style={LINHA}>
          <Botao type="submit" cor={COR} cheio pequeno desligado={salvar.isPending}>guardar</Botao>
          <Botao cor={COR} pequeno onClick={() => setAberto(false)}>cancelar</Botao>
        </div>
      </form>
    </Caixa>
  )
}
