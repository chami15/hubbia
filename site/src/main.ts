// Dá vida à página que pagina.ts montou: vídeo de fundo, formulários da lista de espera e a demo da Pauta.
// Sem framework: são três comportamentos pequenos, e a página precisa abrir rápido em celular ruim.
import type { Idioma } from './conteudo.ts'
import { icone } from './icones.ts'
import {
  TEXTO_MAX, codigoDaResposta, deveTocarVideo, erroDoEmail, escapar, estadoDoTexto, formatarPrazo, mensagemDoErro, origemDaVisita,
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
  const modo = deveTocarVideo({
    reduzMovimento: matchMedia('(prefers-reduced-motion: reduce)').matches,
    economizaDados: !!conexao?.saveData,
    largura: innerWidth,
  })
  if (modo === 'nao') return
  let carregado = false
  const carregar = () => {
    if (carregado) return
    carregado = true
    for (const [tipo, chave] of [['video/webm', 'webm'], ['video/mp4', 'mp4']] as const) {
      const fonte = document.createElement('source')
      fonte.type = tipo
      fonte.src = video.dataset[chave]!
      video.append(fonte)
    }
    video.addEventListener('playing', () => video.classList.add('tocando'), { once: true })
    video.load()
  }
  const marcar = (pausado: boolean) => {
    botao.classList.toggle('pausado', pausado)
    botao.setAttribute('aria-label', pausado ? botao.dataset.tocar! : botao.dataset.pausar!)
  }
  botao.hidden = false
  if (modo === 'tocar') {
    const comecar = () => { carregar(); video.play().catch(() => marcar(true)) } // autoplay barrado: vira botão de play
    if (document.readyState === 'complete') comecar()
    else addEventListener('load', comecar, { once: true })
  } else {
    marcar(true) // reduzir movimento: só baixa o vídeo se a pessoa pedir
  }

  botao.addEventListener('click', () => {
    const pausar = !video.paused
    if (pausar) video.pause()
    else { carregar(); video.play().catch(() => {}) }
    marcar(pausar)
  })
}

// ---------- lista de espera ----------
function iniciarListas() {
  for (const form of document.querySelectorAll<HTMLFormElement>('form[data-lista]')) {
    const retorno = form.querySelector<HTMLElement>('.lista-retorno')!
    const botao = form.querySelector<HTMLButtonElement>('button[type=submit]')!
    const campo = form.querySelector<HTMLInputElement>('input[type=email]')!
    // Avisa ao sair do campo (não a cada letra: ninguém gosta de levar bronca no meio da palavra). Corrigiu, some.
    const limparErro = () => {
      retorno.textContent = ''
      retorno.classList.remove('erro')
      campo.removeAttribute('aria-invalid')
    }
    campo.addEventListener('blur', () => {
      const erro = campo.value.trim() ? erroDoEmail(campo.value) : null
      if (erro) mostrarErroDoEmail(retorno, erro, campo)
    })
    campo.addEventListener('input', () => {
      if (campo.hasAttribute('aria-invalid') && !erroDoEmail(campo.value)) limparErro()
    })
    form.addEventListener('submit', async (ev) => {
      ev.preventDefault()
      const dados = new FormData(form)
      const email = String(dados.get('email') ?? '')
      const consentimento = dados.get('consentimento') === 'on'
      limparErro()
      const erro = erroDoEmail(email)
      if (erro) {
        mostrarErroDoEmail(retorno, erro, campo)
        return campo.focus()
      }
      if (!consentimento) return mostrarErro(retorno, 'sem_consentimento', form.querySelector('input[type=checkbox]'))
      botao.disabled = true
      retorno.textContent = m.enviando
      const r = await postar('/lista-espera', {
        email, idioma, consentimento, site: String(dados.get('site') ?? ''), origem: origemDaVisita(location.search),
      })
      botao.disabled = false
      if (!r.ok) return mostrarErro(retorno, r.codigo)
      form.classList.add('feito')
      form.innerHTML = `<p class="lista-sucesso" role="status">${icone('ok')} ${escapar(form.dataset.sucesso ?? '')}</p>`
    })
  }
}

function mostrarErroDoEmail(onde: HTMLElement, codigo: string, campo: HTMLInputElement) {
  mostrarErro(onde, codigo)
  campo.setAttribute('aria-invalid', 'true')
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

function detalhes(i: Item, voceEscreveu: string): string {
  const prazo = i.prazo ? `<p class="res-prazo">${icone('relogio', 'icone pequeno')} ${m.prazo}: ${formatarPrazo(i.prazo, idioma)}</p>` : ''
  const passos = i.itens.length
    ? `<ul class="res-passos" aria-label="${m.passos}">${i.itens.map((p) => `<li>${icone('check', 'icone pequeno')} ${escapar(p)}</li>`).join('')}</ul>`
    : ''
  return `<div class="res"><p class="res-texto"><span>${escapar(voceEscreveu)}:</span> ${escapar(i.texto)}</p>${prazo}${passos}</div>`
}

/** Põe cada resultado no quadro: na tarefa para onde foi, como tarefa nova na frente dela, ou como pergunta. */
function mostrarNoQuadro(itens: Item[], quadro: HTMLElement, duvidas: HTMLElement) {
  // limpa a rodada anterior: o quadro volta a ser só o escritório de exemplo
  quadro.querySelectorAll('.res, .tarefa-nova, .frente-extra').forEach((n) => n.remove())
  quadro.querySelectorAll('.tocada').forEach((n) => n.classList.remove('tocada'))
  duvidas.innerHTML = ''
  const voce = quadro.dataset.voceEscreveu ?? ''
  const coluna = (frente: string | null | undefined): HTMLElement => {
    const nome = frente ?? quadro.dataset.semFrente ?? ''
    const achada = quadro.querySelector<HTMLElement>(`.frente-coluna[data-frente="${CSS.escape(nome)}"]`)
    if (achada) return achada
    const nova = document.createElement('div')
    nova.className = 'frente-coluna frente-extra'
    nova.dataset.frente = nome
    nova.innerHTML = `<p class="frente-nome">${escapar(nome)}</p><ul></ul>`
    quadro.append(nova)
    return nova
  }
  for (const i of itens) {
    if (i.tipo === 'duvida') {
      duvidas.insertAdjacentHTML('beforeend', `<div class="pergunta">
        <p><strong>${m.duvida}</strong> ${i.candidatos!.map((c) => `<span class="opcao">${escapar(c)}</span>`).join('')}</p>
        <p class="res-dica">${m.duvidaDica}</p>${detalhes(i, voce)}</div>`)
      continue
    }
    const alvo = i.tipo === 'existente' ? quadro.querySelector<HTMLElement>(`.tarefa[data-tarefa="${CSS.escape(i.tarefa ?? '')}"]`) : null
    if (alvo) {
      alvo.classList.add('tocada')
      alvo.insertAdjacentHTML('beforeend', detalhes(i, voce))
    } else {
      const li = document.createElement('li')
      li.className = 'tarefa tarefa-nova tocada'
      li.innerHTML = `<span class="tarefa-titulo">${escapar(i.tarefa ?? '')}</span><span class="selo-nova">${m.tarefaNova}</span>${detalhes(i, voce)}`
      coluna(i.frente).querySelector('ul')!.append(li)
    }
  }
}

function iniciarDemo() {
  const form = document.querySelector<HTMLFormElement>('form[data-demo]')
  const quadro = document.querySelector<HTMLElement>('.quadro')
  const duvidas = document.querySelector<HTMLElement>('.demo-duvidas')
  if (!form || !quadro || !duvidas) return
  const area = form.querySelector<HTMLTextAreaElement>('textarea')!
  const contador = form.querySelector<HTMLElement>('.demo-contador')!
  const retorno = form.querySelector<HTMLElement>('.demo-retorno')!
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
    if (!r.ok) return mostrarErro(retorno, r.codigo) // erro: o texto fica, para a pessoa ajustar e tentar de novo
    retorno.textContent = ''
    // Como no app: o que foi entregue à Pauta sai da caixa e aparece onde ela guardou.
    area.value = ''
    atualizar()
    mostrarNoQuadro(r.dados.resultado as Item[], quadro, duvidas)
    quadro.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'nearest' })
  })
}

iniciarVideo()
iniciarListas()
iniciarDemo()
