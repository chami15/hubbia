// Relatório do mês: a única parte do Safra com LLM. Só por clique (RNF01), um por mês (o backend trava), "pensando…"
// enquanto roda (RNF07). O texto é síntese dos números que o Safra já calculou; custo nunca aparece aqui.
import { mensagemDeErro } from '../../api/client'
import { useGerarRelatorio, useRelatorio } from '../../hooks/useSafra'
import { Botao, Caixa, Rotulo } from '../pauta/pixel'
import { COR, PEQUENO } from './estilos'
import { mesCurto } from './logica'
import type { Avisar } from './PainelSafra'

export function Relatorio({ avisar }: { avisar: Avisar }) {
  const { data: rel } = useRelatorio()
  const gerar = useGerarRelatorio()
  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <Rotulo>relatório do mês</Rotulo>
      {!rel ? (
        <div>
          <p style={PEQUENO}>Um por mês: o Safra resume como o dinheiro está, as compras e retiradas do mês e o que olhar no próximo.</p>
          <Botao cor={COR} cheio desligado={gerar.isPending}
            onClick={() => gerar.mutate(undefined, { onError: (er) => avisar(mensagemDeErro(er), true) })}>
            {gerar.isPending ? 'pensando…' : 'fazer o relatório deste mês'}
          </Botao>
        </div>
      ) : (
        <Caixa cor={COR}>
          <p style={{ margin: '0 0 6px', fontSize: 14 }}>{rel.relatorio.resumo}</p>
          {([['o que mudou', rel.relatorio.o_que_mudou], ['decisões do mês', rel.relatorio.decisoes], ['para olhar no próximo mês', rel.relatorio.atencao]] as const).map(([titulo, itens]) =>
            itens.length ? (
              <div key={titulo} style={{ marginTop: 6 }}>
                <Rotulo>{titulo}</Rotulo>
                <ul style={{ ...PEQUENO, margin: '4px 0', paddingLeft: 18 }}>{itens.map((i) => <li key={i}>{i}</li>)}</ul>
              </div>
            ) : null,
          )}
          <p style={{ ...PEQUENO, marginBottom: 0 }}>Relatório de {mesCurto(rel.mes_referencia)}. O próximo sai no mês que vem.</p>
        </Caixa>
      )}
    </section>
  )
}
