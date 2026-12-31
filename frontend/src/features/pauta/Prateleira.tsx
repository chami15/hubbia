// As áreas em cima da prateleira. A fileira quebra sozinha: até 6 por prateleira (4 em tela estreita), dividindo igual.
// Cada célula carrega o seu pedaço de tábua, então a tábua tem sempre o tamanho do que está em cima dela.
import type { CSSProperties } from 'react'
import type { Frente } from '../../types/pauta'
import { FRENTES_MAX, nomeDaFrente } from './logica'
import { porPrateleira } from './navegacao'
import { Objeto, ObjetoDaArea } from './objetos'

export function Prateleira({ frentes, aoAbrir, aoCriar }: { frentes: Frente[]; aoAbrir: (id: number) => void; aoCriar: () => void }) {
  const podeCriar = frentes.length < FRENTES_MAX
  const total = frentes.length + (podeCriar ? 1 : 0)
  const colunas = { '--larga': porPrateleira(total, 6), '--estreita': porPrateleira(total, 4) } as CSSProperties
  return (
    <div className="pauta-prateleira" style={colunas}>
      {frentes.map((f) => (
        <button key={f.id} type="button" className="pauta-objeto" title={f.nome} onClick={() => aoAbrir(f.id)}
          aria-label={`${nomeDaFrente(f.nome)}, ${f.abertas === 1 ? '1 tarefa aberta' : `${f.abertas} tarefas abertas`}`}>
          <span className="pauta-objeto-desenho">
            <ObjetoDaArea area={f} />
            {f.abertas > 0 && <span className="pauta-objeto-conta">{f.abertas}</span>}
          </span>
          <span className="pauta-objeto-nome">{nomeDaFrente(f.nome)}</span>
        </button>
      ))}
      {podeCriar && (
        <button type="button" className="pauta-objeto" data-novo onClick={aoCriar} aria-label="criar uma área nova">
          <span className="pauta-objeto-desenho"><Objeto nome="mais" /></span>
          <span className="pauta-objeto-nome">novo</span>
        </button>
      )}
    </div>
  )
}
