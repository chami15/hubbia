// Regras do site sem DOM, para testar (src/__testes__/logica.test.ts). main.ts só liga isto à página.
import type { Idioma } from './conteudo.ts'
import { MENSAGENS, type Codigo } from './mensagens.ts'

export const TEXTO_MIN = 40 // iguais aos do backend (resolvers/publico.py): o site avisa antes, o servidor garante
export const TEXTO_MAX = 600

/** Código do que está errado no e-mail, ou null. Mesma regra de backend/resolvers/publico.py::erro_do_email (os dois
 *  testes leem emails.json). Aqui serve para avisar na hora; quem garante é o servidor. */
export function erroDoEmail(bruto: string): Codigo | null {
  const email = bruto.trim()
  if (!email) return 'email_vazio'
  if (/\s/.test(email)) return 'email_espaco'
  const partes = email.split('@')
  if (partes.length === 1) return 'email_sem_arroba'
  if (partes.length > 2) return 'email_arroba_demais'
  const [nome, dominio] = partes
  if (!nome) return 'email_sem_nome'
  if (!dominio) return 'email_sem_dominio'
  if (/[^A-Za-z0-9._%+@-]/.test(email)) return 'email_caractere'
  if (email.length > 254 || nome.length > 64 || !/^[A-Za-z0-9_%+-]+(\.[A-Za-z0-9_%+-]+)*$/.test(nome)) return 'email_invalido'
  return /^([A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+([A-Za-z]{2,63}|xn--[A-Za-z0-9-]{1,59})$/.test(dominio) ? null : 'email_dominio'
}

/** De onde a pessoa veio, lido do endereço da página: o utm_source do link ou, se faltar, a marca que o Google Ads põe
 *  sozinho no clique (gclid e parentes). Só o nome sai daqui: o identificador do clique não é enviado nem guardado. */
export function origemDaVisita(busca: string): string | null {
  const p = new URLSearchParams(busca)
  const fonte = (p.get('utm_source') ?? '').trim().toLowerCase()
  if (/^[a-z0-9_.-]{1,40}$/.test(fonte)) return fonte
  return ['gclid', 'gbraid', 'wbraid'].some((c) => p.has(c)) ? 'google' : null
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
/**
 * Vídeo de fundo. 'nao': celular ou economia de dados, nem baixa (fica a imagem). 'oferecer': "reduzir movimento" ligado,
 * não toca sozinho mas o botão de play aparece (antes sumia tudo, e no Windows essa opção liga só por desligar as
 * animações do sistema). 'tocar': toca sozinho, com botão de pausa.
 */
export function deveTocarVideo(a: Ambiente): 'tocar' | 'oferecer' | 'nao' {
  if (a.economizaDados || a.largura < 768) return 'nao'
  return a.reduzMovimento ? 'oferecer' : 'tocar'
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
