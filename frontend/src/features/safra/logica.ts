// Lógica pura do painel do Safra (testada em __testes__/logica.test.ts). Nada de conta de dinheiro aqui: quem decide
// é o backend (resolvers/safra_*.py). A tela só formata, lê o que o chefe digita e desenha.
import type { Dinheiro, Fatura, Motivo, Natureza, Veredito } from '../../types/safra'

export const num = (d: Dinheiro | null | undefined): number | null => (d === null || d === undefined || d === '' ? null : Number(d))

/** R$ 1.234,56, igual às frases do backend (`reais()` em safra_calculo.py). Sem Intl: o espaço dele varia por navegador. */
export function reais(d: Dinheiro | null | undefined): string {
  const v = num(d)
  if (v === null || Number.isNaN(v)) return '—'
  const sinal = v < 0 ? '-' : ''
  const [inteiro, centavos] = Math.abs(v).toFixed(2).split('.')
  return `${sinal}R$ ${inteiro.replace(/\B(?=(\d{3})+(?!\d))/g, '.')},${centavos}`
}

export function pct(d: Dinheiro | null | undefined): string {
  const v = num(d)
  if (v === null || Number.isNaN(v)) return '—'
  return `${Number(v.toFixed(2)).toString().replace('.', ',')}%`
}

/**
 * O que o chefe digita ("1.234,56", "1234.56", "62,5", "R$ 250") vira o texto que a API aceita ("1234.56"), ou null.
 * Com vírgula: ponto é milhar. Só com ponto: um ponto com até 2 casas é decimal ("62.5"); senão é milhar ("1.234").
 */
export function lerValor(texto: string): string | null {
  let t = texto.trim().replace(/^R\$\s*/i, '').replace(/\s/g, '')
  if (!t) return null
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.')
  else if ((t.match(/\./g) ?? []).length > 1 || /\.\d{3}$/.test(t)) t = t.replace(/\./g, '')
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null
  return Number(t).toFixed(2)
}

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

/** "2026-12-01" → "dez/26". */
export function mesCurto(iso: string): string {
  const [ano, mes] = iso.split('-')
  return `${MESES[Number(mes) - 1]}/${ano.slice(2)}`
}

/** "2026-12" (input type=month) → "2026-12-01" (o que a API guarda). */
export const primeiroDia = (mes: string): string => `${mes}-01`

export interface Barra {
  mes: string
  rotulo: string
  valor: number
  altura: number // 0 a 100 (% da escala)
  acima: boolean
}

/** As 12 barras das faturas numa escala comum: o maior entre o teto e a maior fatura (com folga de 10%). */
export function barrasDasFaturas(faturas: Fatura[], teto: Dinheiro | null): { barras: Barra[]; linhaDoTeto: number | null } {
  const t = num(teto)
  const maior = Math.max(t ?? 0, ...faturas.map((f) => num(f.fatura) ?? 0))
  const escala = maior > 0 ? maior * 1.1 : 1
  return {
    barras: faturas.map((f) => {
      const valor = num(f.fatura) ?? 0
      return { mes: f.mes, rotulo: mesCurto(f.mes), valor, altura: Math.round((valor / escala) * 100), acima: f.acima_do_teto }
    }),
    linhaDoTeto: t === null ? null : Math.round((t / escala) * 100),
  }
}

/** O título grande do card do "posso comprar?". */
export function tituloDoVeredito(v: Veredito): string {
  if (v.forma === 'juntar') return 'Melhor juntar antes'
  if (v.forma === 'pix') return `Pix ou débito: ${reais(v.valor_parcela)}`
  if (v.parcelas === 1) return `Crédito à vista (1x): ${reais(v.valor_parcela)}`
  return `Crédito em ${v.parcelas}x de ${reais(v.valor_parcela)}`
}

export const NATUREZAS: { valor: Natureza; rotulo: string; proveito: number | null; dica: string }[] = [
  { valor: 'consumo', rotulo: 'na hora', proveito: 0, dica: 'Uber, iFood, cinema: nunca parcela' },
  { valor: 'lazer', rotulo: 'lazer', proveito: 3, dica: 'jogo, livro: termina junto com a diversão' },
  { valor: 'dura_pouco', rotulo: 'dura pouco', proveito: 6, dica: 'roupa, tênis, fone barato' },
  { valor: 'duravel', rotulo: 'durável', proveito: 24, dica: 'geladeira, console: máximo sem juros que caiba' },
  { valor: 'evento', rotulo: 'com data', proveito: null, dica: 'viagem, show: nenhuma parcela depois' },
]

export const MOTIVOS: { valor: Motivo; rotulo: string; emergencia: boolean }[] = [
  { valor: 'saude', rotulo: 'saúde', emergencia: true },
  { valor: 'conserto', rotulo: 'conserto necessário', emergencia: true },
  { valor: 'perda_renda', rotulo: 'perdi renda', emergencia: true },
  { valor: 'compra', rotulo: 'compra', emergencia: false },
  { valor: 'oportunidade', rotulo: 'oportunidade', emergencia: false },
  { valor: 'outro', rotulo: 'outro', emergencia: false },
]

/** Blocos acesos de uma barra de progresso pixel (a reserva), de 0 a `total`. */
export function blocos(atual: Dinheiro | null, alvo: Dinheiro | null, total = 20): boolean[] {
  const a = num(atual) ?? 0
  const b = num(alvo) ?? 0
  const acesos = b > 0 ? Math.min(total, Math.floor((a / b) * total)) : 0
  return Array.from({ length: total }, (_, i) => i < acesos)
}
