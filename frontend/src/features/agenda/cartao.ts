// O cartão de confirmação da Agenda em texto de tela, de forma determinística (testado em __testes__/cartao.test.ts).
// Sai SÓ dos campos do payload (tipo, título, início, fim), nunca da frase do LLM: é o que o Google vai executar.
//
// A hora mostrada é a que está escrita no ISO (com o fuso que o backend fixou), lida direto da string. Não passa por
// `new Date()`: no navegador isso converteria para o fuso da máquina e o cartão podia mostrar uma hora diferente da
// que vai para o Google.
import type { CartaoAgenda } from '../../types/agenda'

const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']
const VERBO = { criar: 'Criar evento', mover: 'Mover evento', cancelar: 'Cancelar evento' } as const

interface Momento {
  dia: string // 'qua, 03/12'
  hora: string | null // '14:00', ou null em evento de dia inteiro
  chaveDia: string // '2026-12-03', para saber se início e fim caem no mesmo dia
}

export function lerMomento(iso: string): Momento | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(iso)
  if (!m) return null
  const [, a, mes, d, h, min] = m
  const semana = new Date(Date.UTC(Number(a), Number(mes) - 1, Number(d))).getUTCDay()
  return { dia: `${DIAS[semana]}, ${d}/${mes}`, hora: h ? `${h}:${min}` : null, chaveDia: `${a}-${mes}-${d}` }
}

/** "qua, 03/12 · 14:00–15:00"; dias diferentes: "qua, 03/12 22:00 → qui, 04/12 01:00"; dia inteiro: "qua, 03/12 · dia inteiro". */
export function intervaloEmTexto(inicioIso: string, fimIso: string): string {
  const ini = lerMomento(inicioIso)
  const fim = lerMomento(fimIso)
  if (!ini || !fim) return `${inicioIso} → ${fimIso}` // nunca esconde o dado: mostra cru se não reconhecer
  if (!ini.hora) return `${ini.dia} · dia inteiro`
  if (ini.chaveDia === fim.chaveDia) return `${ini.dia} · ${ini.hora}–${fim.hora}`
  return `${ini.dia} ${ini.hora} → ${fim.dia} ${fim.hora ?? ''}`.trim()
}

export interface CartaoNaTela {
  verbo: string
  titulo: string
  quando: string
  // ao mover: de quando sai
  antes?: string
  // cancelar é destrutivo: a tela destaca
  destrutivo: boolean
}

export function cartaoNaTela(c: CartaoAgenda): CartaoNaTela {
  return {
    verbo: VERBO[c.acao],
    titulo: c.titulo,
    quando: intervaloEmTexto(c.inicio_iso, c.fim_iso),
    ...(c.acao === 'mover' && c.de_inicio_iso && c.de_fim_iso ? { antes: intervaloEmTexto(c.de_inicio_iso, c.de_fim_iso) } : {}),
    destrutivo: c.acao === 'cancelar',
  }
}
