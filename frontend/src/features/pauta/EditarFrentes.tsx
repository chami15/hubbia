// Editar as frentes (produto de teste: cada pessoa tem as suas). Lista com nome editável, subir/descer e apagar com
// confirmação, e um campo de frente nova no topo (é para lá que o "novo" da prateleira leva, já com foco). Nada aqui gasta LLM: a Pauta passa a ver as frentes novas na próxima
// rodada, porque o prompt dela sai das frentes ativas do backend.
// Setas em vez de arrastar: com três a cinco frentes é um clique a menos de erro, funciona no teclado e no celular.
import { useState } from 'react'
import { mensagemDeErro } from '../../api/client'
import { useApagarFrente, useCriarFrente, useRenomearFrente, useReordenarFrentes } from '../../hooks/usePauta'
import type { Frente } from '../../types/pauta'
import { FRENTE_NOME_MAX, FRENTES_MAX, motivoParaNaoApagar, moverFrente, nomeDaFrente, problemaNoNomeDaFrente } from './logica'
import { Botao, Caixa } from './pixel'
import { CAMPO } from './estilos'
import { ObjetoDaArea } from './objetos'
import type { Avisar } from './PainelPauta'

export function EditarFrentes({ frentes, avisar, comecarNova }: { frentes: Frente[]; avisar: Avisar; comecarNova?: boolean }) {
  const reordenar = useReordenarFrentes()
  const ids = frentes.map((f) => f.id)

  function mover(id: number, delta: -1 | 1) {
    const nova = moverFrente(ids, id, delta)
    if (nova) reordenar.mutate(nova, { onError: (e) => avisar(mensagemDeErro(e), true) })
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <h2 className="pauta-h2">Suas áreas</h2>
      {frentes.length < FRENTES_MAX ? (
        <NovaFrente frentes={frentes} avisar={avisar} focar={comecarNova} />
      ) : (
        <p style={{ margin: 0, fontSize: 14, color: 'var(--ink-dim)' }}>Dá para ter até {FRENTES_MAX} áreas. Apague uma que não usa mais para criar outra.</p>
      )}
      {frentes.map((f, i) => (
        <LinhaFrente
          key={f.id}
          frente={f}
          frentes={frentes}
          primeira={i === 0}
          ultima={i === frentes.length - 1}
          movendo={reordenar.isPending}
          aoMover={(delta) => mover(f.id, delta)}
          avisar={avisar}
        />
      ))}
    </div>
  )
}

function LinhaFrente({ frente, frentes, primeira, ultima, movendo, aoMover, avisar }: {
  frente: Frente
  frentes: Frente[]
  primeira: boolean
  ultima: boolean
  movendo: boolean
  aoMover: (delta: -1 | 1) => void
  avisar: Avisar
}) {
  const [nome, setNome] = useState(frente.nome)
  const [confirmando, setConfirmando] = useState(false)
  const renomear = useRenomearFrente()
  const apagar = useApagarFrente()

  function salvarNome() {
    if (nome.trim() === frente.nome) return
    const problema = problemaNoNomeDaFrente(nome, frentes, frente.id)
    if (problema) {
      avisar(problema, true)
      setNome(frente.nome)
      return
    }
    renomear.mutate(
      { id: frente.id, nome: nome.trim() },
      {
        onSuccess: () => avisar(`Área renomeada para “${nome.trim()}”.`),
        onError: (e) => {
          avisar(mensagemDeErro(e), true)
          setNome(frente.nome)
        },
      },
    )
  }

  function pedirApagar() {
    // a trava é o 409 do backend; aqui só se adianta a mesma frase sem ida e volta
    const motivo = motivoParaNaoApagar(frente, frentes.length)
    if (motivo) avisar(`Não dá para apagar “${nomeDaFrente(frente.nome)}”. ${motivo}`, true)
    else setConfirmando(true)
  }

  function confirmarApagar() {
    apagar.mutate(frente.id, {
      onSuccess: () => avisar(`Área “${nomeDaFrente(frente.nome)}” apagada.`),
      onError: (e) => avisar(mensagemDeErro(e), true),
      onSettled: () => setConfirmando(false),
    })
  }

  return (
    <Caixa cor="var(--deck-line)" style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
      <ObjetoDaArea area={frente} tamanho={32} />
      <input
        aria-label={`nome da área ${frente.nome}`}
        value={nome}
        maxLength={FRENTE_NOME_MAX}
        onChange={(e) => setNome(e.target.value)}
        onBlur={salvarNome}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
        }}
        disabled={renomear.isPending}
        style={{ ...CAMPO, flex: '1 1 140px', width: 'auto', padding: '5px 8px' }}
      />
      <span style={{ fontSize: 12, color: 'var(--ink-dim)', minWidth: 64 }}>
        {frente.abertas === 0 ? 'nada aberto' : `${frente.abertas} aberta${frente.abertas > 1 ? 's' : ''}`}
      </span>
      <div style={{ display: 'flex', gap: 6 }}>
        <Botao pequeno onClick={() => aoMover(-1)} desligado={primeira || movendo} titulo={`subir ${frente.nome}`}>↑</Botao>
        <Botao pequeno onClick={() => aoMover(1)} desligado={ultima || movendo} titulo={`descer ${frente.nome}`}>↓</Botao>
        {confirmando ? (
          <>
            <Botao pequeno cheio cor="var(--danger)" onClick={confirmarApagar} desligado={apagar.isPending} titulo="confirmar">
              {apagar.isPending ? 'apagando…' : 'apagar mesmo'}
            </Botao>
            <Botao pequeno onClick={() => setConfirmando(false)} titulo="cancelar">não</Botao>
          </>
        ) : (
          <Botao pequeno cor="var(--danger)" onClick={pedirApagar} titulo={`apagar ${frente.nome}`}>apagar</Botao>
        )}
      </div>
    </Caixa>
  )
}

function NovaFrente({ frentes, avisar, focar }: { frentes: Frente[]; avisar: Avisar; focar?: boolean }) {
  const [nome, setNome] = useState('')
  const criar = useCriarFrente()
  function salvar() {
    const problema = problemaNoNomeDaFrente(nome, frentes)
    if (problema) return avisar(problema, true)
    criar.mutate(nome.trim(), {
      onSuccess: () => {
        avisar(`Área “${nome.trim()}” criada.`)
        setNome('')
      },
      onError: (e) => avisar(mensagemDeErro(e), true),
    })
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        salvar()
      }}
      style={{ display: 'flex', gap: 8 }}
    >
      <input
        autoFocus={focar}
        aria-label="nome da área nova"
        placeholder="Nova área (ex.: casa, saúde, igreja)"
        value={nome}
        maxLength={FRENTE_NOME_MAX}
        onChange={(e) => setNome(e.target.value)}
        style={{ ...CAMPO, flex: 1 }}
      />
      <Botao type="submit" cheio desligado={!nome.trim() || criar.isPending}>
        {criar.isPending ? 'criando…' : 'criar área'}
      </Botao>
    </form>
  )
}
