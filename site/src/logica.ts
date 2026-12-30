// Regras do site sem DOM, para testar (src/__testes__/logica.test.ts). main.ts só liga isto à página.
import type { Idioma } from './conteudo.ts'
import { MENSAGENS } from './mensagens.ts'

export const TEXTO_MIN = 40 // iguais aos do backend (resolvers/publico.py): o site avisa antes, o servidor garante
export const TEXTO_MAX = 600

/** Mesma regra do backend: algo@algo.tld, sem espaço. A validação de verdade é a de lá. */
export function emailValido(email: string): boolean {
  const e = email.trim()
  return e.length <= 254 && /^[^@\s]{1,64}@[^@\s]+\.[^@\s]{2,}$/.test(e)
}

export type EstadoTexto = 'vazio' | 'curto' | 'ok' | 'longo'
export function estadoDoTexto(texto: string): EstadoTexto {
  const n = texto.trim().length
  if (n === 0) return 'vazio'
  if (n < TEXTO_MIN) return 'curto'
  if (n > TEXTO_MAX) return 'longo'
  return 'ok'
}

/** Frase para o código que a API devolveu (ou para a falha de rede). Código desconhecido não vira texto cru. */
export function mensagemDoErro(codigo: string | undefined, idioma: Idioma): string {
  const m = MENSAGENS[idioma]
  return (codigo && m[codigo]) || m.generico
}

/** Lê o código de uma resposta de erro do FastAPI ({"detail": "codigo"}). Validação do pydantic vem como lista. */
export function codigoDaResposta(status: number, corpo: unknown): string {
  const detalhe = (corpo as { detail?: unknown } | null)?.detail
  if (typeof detalhe === 'string') return detalhe
  if (status === 429) return 'muitas_tentativas'
  return 'generico'
}

export interface Ambiente {
  reduzMovimento: boolean
  economizaDados: boolean
  largura: number
}
/** Vídeo de fundo só onde ele não atrapalha: tela grande, sem "reduzir movimento" e sem economia de dados. No resto
 *  fica a imagem parada (que é também o que carrega primeiro em todo lugar). */
export function deveTocarVideo(a: Ambiente): boolean {
  return !a.reduzMovimento && !a.economizaDados && a.largura >= 768
}

/** "2027-01-08" -> "8 de jan." / "Jan 8". Data inválida volta como veio. */
export function formatarPrazo(iso: string, idioma: Idioma): string {
  const [a, m, d] = iso.split('-').map(Number)
  if (!a || !m || !d) return iso
  const data = new Date(Date.UTC(a, m - 1, d))
  return new Intl.DateTimeFormat(idioma === 'pt' ? 'pt-BR' : 'en-US', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(data)
}

export function escapar(texto: string): string {
  return texto.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
}
