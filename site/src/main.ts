// Dá vida à página que pagina.ts montou: vídeo de fundo, formulários da lista de espera e a demo da Pauta.
// Sem framework: são três comportamentos pequenos, e a página precisa abrir rápido em celular ruim.
import type { Idioma } from './conteudo.ts'
import { icone } from './icones.ts'
import {
  TEXTO_MAX, codigoDaResposta, deveTocarVideo, emailValido, escapar, estadoDoTexto, formatarPrazo, mensagemDoErro,
} from './logica.ts'
import { MENSAGENS } from './mensagens.ts'

const idioma: Idioma = document.documentElement.lang.startsWith('en') ? 'en' : 'pt'
const m = MENSAGENS[idioma]
const API = '/api/publico'

async function postar(caminho: string, corpo: object): Promise<{ ok: true; dados: any } | { ok: false; codigo: string }> {
  try {
    const r = await fetch(API + caminho, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo),
    })
    const dados = await r.json().catch(() => null)
    return r.ok ? { ok: true, dados } : { ok: false, codigo: codigoDaResposta(r.status, dados) }
  } catch {
    return { ok: false, codigo: 'rede' }
  }
}

// ---------- vídeo de fundo ----------
// A imagem parada é o que pinta primeiro (é ela que conta para a velocidade da página). O vídeo só ganha endereço
// depois que a página terminou de carregar, e só onde deveTocarVideo deixa.
function iniciarVideo() {
  const video = document.querySelector<HTMLVideoElement>('.hero-video')
  const botao = document.querySelector<HTMLButtonElement>('.hero-pausa')
  if (!video || !botao) return
  const conexao = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
  const pode = deveTocarVideo({
    reduzMovimento: matchMedia('(prefers-reduced-motion: reduce)').matches,
    economizaDados: !!conexao?.saveData,
    largura: innerWidth,
  })
  if (!pode) return
  const carregar = () => {
    for (const [tipo, chave] of [['video/webm', 'webm'], ['video/mp4', 'mp4']] as const) {
      const fonte = document.createElement('source')
      fonte.type = tipo
      fonte.src = video.dataset[chave]!
      video.append(fonte)
    }
    video.addEventListener('playing', () => video.classList.add('tocando'), { once: true })
    video.load()
    video.play().catch(() => {}) // navegador que barra autoplay: fica a imagem, sem erro na tela
    botao.hidden = false
  }
  if (document.readyState === 'complete') carregar()
  else addEventListener('load', carregar, { once: true })

  botao.addEventListener('click', () => {
    const pausar = !video.paused
    if (pausar) video.pause()
    else video.play().catch(() => {})
    botao.classList.toggle('pausado', pausar)
    botao.setAttribute('aria-label', pausar ? botao.dataset.tocar! : botao.dataset.pausar!)
  })
}

// ---------- lista de espera ----------
function iniciarListas() {
  for (const form of document.querySelectorAll<HTMLFormElement>('form[data-lista]')) {
    const retorno = form.querySelector<HTMLElement>('.lista-retorno')!
    const botao = form.querySelector<HTMLButtonElement>('button[type=submit]')!
    form.addEventListener('submit', async (ev) => {
      ev.preventDefault()
      const dados = new FormData(form)
      const email = String(dados.get('email') ?? '')
      const consentimento = dados.get('consentimento') === 'on'
      retorno.classList.remove('erro')
      if (!emailValido(email)) return mostrarErro(retorno, 'email_invalido', form.querySelector('input[type=email]'))
      if (!consentimento) return mostrarErro(retorno, 'sem_consentimento', form.querySelector('input[type=checkbox]'))
      botao.disabled = true
      retorno.textContent = m.enviando
      const r = await postar('/lista-espera', { email, idioma, consentimento, site: String(dados.get('site') ?? '') })
      botao.disabled = false
      if (!r.ok) return mostrarErro(retorno, r.codigo)
      form.classList.add('feito')
      form.innerHTML = `<p class="lista-sucesso" role="status">${icone('ok')} ${escapar(form.dataset.sucesso ?? '')}</p>`
    })
  }
}

function mostrarErro(onde: HTMLElement, codigo: string, focar?: HTMLElement | null) {
  onde.textContent = mensagemDoErro(codigo, idioma)
  onde.classList.add('erro')
  focar?.focus()
}

// ---------- demo da Pauta ----------
interface Item {
  texto: string
  tipo: 'existente' | 'nova' | 'duvida'
  tarefa?: string
  frente?: string | null
  candidatos?: string[]
  prazo: string | null
  itens: string[]
}

function cartao(i: Item): string {
  const cabeca =
    i.tipo === 'duvida'
      ? `<span class="res-rotulo res-duvida">${m.duvida}</span><strong>${i.candidatos!.map(escapar).join(' / ')}</strong>
         <span class="res-dica">${m.duvidaDica}</span>`
      : `<span class="res-rotulo${i.tipo === 'nova' ? ' res-nova' : ''}">${i.tipo === 'nova' ? m.tarefaNova : m.foiPara}</span>
         <strong>${escapar(i.tarefa ?? '')}</strong>${i.frente ? `<span class="frente">${escapar(i.frente)}</span>` : ''}`
  const prazo = i.prazo ? `<p class="res-prazo">${icone('relogio', 'icone pequeno')} ${m.prazo}: ${formatarPrazo(i.prazo, idioma)}</p>` : ''
  const passos = i.itens.length
    ? `<ul class="res-passos" aria-label="${m.passos}">${i.itens.map((p) => `<li>${icone('check', 'icone pequeno')} ${escapar(p)}</li>`).join('')}</ul>`
    : ''
  return `<li class="res"><p class="res-texto">${escapar(i.texto)}</p><div class="res-destino">${cabeca}</div>${prazo}${passos}</li>`
}

function iniciarDemo() {
  const form = document.querySelector<HTMLFormElement>('form[data-demo]')
  if (!form) return
  const area = form.querySelector<HTMLTextAreaElement>('textarea')!
  const contador = form.querySelector<HTMLElement>('.demo-contador')!
  const retorno = form.querySelector<HTMLElement>('.demo-retorno')!
  const resultado = form.querySelector<HTMLElement>('.demo-resultado')!
  const botao = form.querySelector<HTMLButtonElement>('button[type=submit]')!
  const atualizar = () => {
    const n = area.value.trim().length
    contador.textContent = `${n}/${TEXTO_MAX}`
    contador.classList.toggle('alerta', estadoDoTexto(area.value) === 'longo')
  }
  area.addEventListener('input', atualizar)
  form.querySelector('[data-usar-exemplo]')!.addEventListener('click', () => {
    area.value = area.dataset.exemplo ?? ''
    atualizar()
    area.focus()
  })
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault()
    const estado = estadoDoTexto(area.value)
    retorno.classList.remove('erro')
    if (estado === 'vazio' || estado === 'curto') return mostrarErro(retorno, 'texto_curto', area)
    if (estado === 'longo') return mostrarErro(retorno, 'texto_longo', area)
    botao.disabled = true
    form.classList.add('pensando')
    retorno.innerHTML = `${icone('carregando', 'icone pequeno girando')} ${m.organizando}`
    const site = (form.querySelector<HTMLInputElement>('input[name=site]')?.value ?? '')
    const r = await postar('/demo', { texto: area.value, idioma, site })
    botao.disabled = false
    form.classList.remove('pensando')
    if (!r.ok) return mostrarErro(retorno, r.codigo)
    retorno.textContent = ''
    resultado.innerHTML = (r.dados.resultado as Item[]).map(cartao).join('')
    resultado.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'nearest' })
  })
}

iniciarVideo()
iniciarListas()
iniciarDemo()
