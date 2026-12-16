// Canal das ações que o tutorial escuta. Os painéis só avisam ("guardou um texto"); quem decide se isso avança é
// passos.ts::aoFazerAcao, ouvido no Escritorio. Canal em vez de prop: o painel da Pauta não conhece o tutorial e
// continua igual no hubbia completo, onde ninguém escuta e o aviso simplesmente não faz nada.
import type { AcaoTutorial } from './passos'

type Ouvinte = (acao: AcaoTutorial) => void
const ouvintes = new Set<Ouvinte>()

export function avisarTutorial(acao: AcaoTutorial): void {
  for (const ouvir of ouvintes) ouvir(acao)
}

/** Devolve a função que para de ouvir (para o cleanup do useEffect). */
export function ouvirTutorial(ouvir: Ouvinte): () => void {
  ouvintes.add(ouvir)
  return () => void ouvintes.delete(ouvir)
}
