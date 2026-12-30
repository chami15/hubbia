// Monta o HTML inteiro da landing para um idioma, a partir de conteudo.ts. Roda no Vite (vite.config.ts), no build e
// no dev: o navegador recebe HTML pronto, que o Google lê sem rodar JavaScript (SEO) e que aparece antes do JS chegar.
// O JS (main.ts) só dá vida ao formulário, à demo e ao vídeo.
import { CONTEUDO, LINKS, type Conteudo, type Idioma } from './conteudo.ts'
import { icone, type NomeIcone } from './icones.ts'
import { escapar as e } from './logica.ts'

const ICONE_DO_AGENTE: Record<string, NomeIcone> = {
  pauta: 'tarefas', agenda: 'agenda', cifra: 'cifra', safra: 'safra', vita: 'vita', norte: 'norte',
}

const LOGO = '<img class="logo-h" src="/favicon.svg" width="28" height="28" alt="" />'

function formulario(c: Conteudo, id: string): string {
  return `
<form class="lista" data-lista data-sucesso="${e(c.form.sucesso)}" novalidate>
  <div class="lista-linha">
    <label class="sr" for="${id}-email">${e(c.form.rotulo)}</label>
    <input id="${id}-email" name="email" type="email" inputmode="email" autocomplete="email" required
           placeholder="${e(c.form.placeholder)}" />
    <button type="submit" class="botao">${e(c.form.botao)} ${icone('seta')}</button>
  </div>
  <label class="consentimento">
    <input type="checkbox" name="consentimento" />
    <span>${e(c.form.consentimento)} <a href="${c.form.caminhoPolitica}">${e(c.form.politica)}</a>.</span>
  </label>
  <div class="armadilha" aria-hidden="true">
    <label>Site <input name="site" tabindex="-1" autocomplete="off" /></label>
  </div>
  <p class="lista-micro">${icone('cadeado', 'icone pequeno')} ${e(c.form.micro)}</p>
  <p class="lista-retorno" role="status" aria-live="polite"></p>
</form>`
}

function cabecalho(c: Conteudo): string {
  // Os dois idiomas à vista, o atual marcado. Antes era um botão só com o OUTRO idioma ("EN" na página em português),
  // que se lia como "você está em EN" (o chefe estranhou em 30/12).
  const idiomas = [['PT', '/', 'pt-BR', 'Português'], ['EN', '/en/', 'en', 'English']]
    .map(([rotulo, caminho, lang, nome]) => rotulo === c.idiomaAtual
      ? `<span aria-current="true" lang="${lang}">${rotulo}</span>`
      : `<a href="${caminho}" hreflang="${lang}" lang="${lang}" aria-label="${nome}">${rotulo}</a>`)
    .join('')
  return `
<header class="topo">
  <a class="marca" href="${c.caminho}">${LOGO}<span>hubbia</span></a>
  <nav aria-label="${e(c.nav.menu)}">
    <a href="#equipe">${e(c.nav.equipe)}</a>
    <a href="#teste">${e(c.nav.teste)}</a>
    <a href="#perguntas">${e(c.nav.perguntas)}</a>
    <span class="idiomas">${idiomas}</span>
  </nav>
</header>`
}

function hero(c: Conteudo): string {
  return `
<section class="hero">
  <div class="hero-midia" aria-hidden="true">
    <img class="hero-poster" src="/midia/escritorio.webp" width="1280" height="616" alt="" fetchpriority="high" />
    <video class="hero-video" muted loop playsinline preload="none"
           data-webm="/midia/escritorio.webm" data-mp4="/midia/escritorio.mp4"></video>
  </div>
  <div class="hero-conteudo">
    <h1>${e(c.hero.titulo)}</h1>
    <p class="hero-sub">${e(c.hero.sub)}</p>
    ${formulario(c, 'hero')}
  </div>
  <button class="hero-pausa" type="button" hidden data-pausar="${e(c.hero.pausar)}" data-tocar="${e(c.hero.tocar)}"
          aria-label="${e(c.hero.pausar)}">${icone('pausar')}${icone('tocar')}</button>
</section>`
}

function equipe(c: Conteudo): string {
  // Foto de currículo: o busto em pixel art do próprio agente (site/scripts/gerar-retratos.mjs, o mesmo do app).
  // "Quem é" e "O que faz" ficam fechados (details): o cartão mostra só nome, papel e uma linha.
  const cartoes = c.equipe.agentes
    .map((a) => `
    <li class="agente agente-${a.agente}${a.disponivel ? ' agente-livre' : ''}">
      <div class="agente-topo">
        <img class="agente-foto" src="/equipe/${a.agente}.png" width="96" height="96" alt="${e(a.nome)}" loading="lazy" />
        <div class="agente-nome">
          <h3>${e(a.nome)}</h3>
          <span class="agente-papel">${icone(ICONE_DO_AGENTE[a.agente], 'icone pequeno')} ${e(a.papel)}</span>
          <span class="selo${a.disponivel ? ' selo-livre' : ''}">${e(a.disponivel ? c.equipe.disponivel : c.equipe.emBreve)}</span>
        </div>
      </div>
      <p class="agente-resumo">${e(a.resumo)}</p>
      <details><summary>${e(c.equipe.quem)}</summary><p>${e(a.quem)}</p></details>
      <details><summary>${e(c.equipe.faz)}</summary><ul>${a.faz.map((f) => `<li>${icone('check', 'icone pequeno')} ${e(f)}</li>`).join('')}</ul></details>
    </li>`)
    .join('')
  return `
<section class="secao" id="equipe">
  <div class="miolo">
    <h2>${e(c.equipe.titulo)}</h2>
    <p class="secao-sub">${e(c.equipe.sub)}</p>
    <ul class="equipe">${cartoes}</ul>
  </div>
</section>`
}

function teste(c: Conteudo): string {
  // Parece o painel da Pauta no app (chapa escura, borda em degraus, amarelo da Pauta): quem testa aqui reconhece a
  // tela quando entrar. O quadro de frentes É o escritório de exemplo (antes era uma lista solta ao lado, que o chefe
  // achou confusa); o resultado aparece dentro dele, na tarefa para onde cada pedaço foi.
  const frentes = c.teste.frentes
    .map((f) => `
      <div class="frente-coluna" data-frente="${e(f.nome)}">
        <p class="frente-nome">${e(f.nome)}</p>
        <ul>${f.tarefas.map((t) => `<li class="tarefa" data-tarefa="${e(t)}"><span class="tarefa-titulo">${e(t)}</span></li>`).join('')}</ul>
      </div>`)
    .join('')
  return `
<section class="secao secao-teste" id="teste">
  <div class="miolo">
    <h2>${e(c.teste.titulo)}</h2>
    <p class="secao-sub">${e(c.teste.sub)}</p>
    <div class="painel-pauta"><div class="painel-miolo">
      <div class="painel-cabeca">
        <img src="/equipe/pauta.png" width="40" height="40" alt="" />
        <div><strong>Pauta</strong><span>${e(c.teste.escritorio)}</span></div>
      </div>
      <form class="demo" data-demo novalidate>
        <label for="demo-texto">${e(c.teste.jogue)}</label>
        <textarea id="demo-texto" name="texto" rows="4" maxlength="600" placeholder="${e(c.teste.placeholder)}"
                  data-exemplo="${e(c.teste.exemplo)}"></textarea>
        <div class="armadilha" aria-hidden="true"><label>Site <input name="site" tabindex="-1" autocomplete="off" /></label></div>
        <div class="demo-acoes">
          <button type="button" class="botao-texto" data-usar-exemplo>${icone('varinha', 'icone pequeno')} ${e(c.teste.usarExemplo)}</button>
          <span class="demo-contador" aria-live="polite">0/600</span>
          <button type="submit" class="botao-pixel">${e(c.teste.botao)} ${icone('seta', 'icone pequeno')}</button>
        </div>
        <p class="demo-nota">${icone('relogio', 'icone pequeno')} ${e(c.teste.nota)}</p>
        <p class="demo-retorno" role="status" aria-live="polite"></p>
      </form>
      <div class="demo-duvidas" aria-live="polite"></div>
      <div class="quadro" data-sem-frente="${e(c.teste.semFrente)}" data-voce-escreveu="${e(c.teste.voceEscreveu)}">${frentes}</div>
    </div></div>
  </div>
</section>`
}

function como(c: Conteudo): string {
  return `
<section class="secao" id="como">
  <div class="miolo">
    <h2>${e(c.como.titulo)}</h2>
    <ol class="passos">${c.como.passos
      .map((p, i) => `<li><span class="passo-icone">${icone(p.icone)}</span><span class="passo-num">${i + 1}</span>
        <h3>${e(p.titulo)}</h3><p>${e(p.texto)}</p></li>`)
      .join('')}</ol>
  </div>
</section>`
}

function faq(c: Conteudo): string {
  return `
<section class="secao" id="perguntas">
  <div class="miolo">
    <h2>${e(c.faq.titulo)}</h2>
    <div class="faq">${c.faq.itens
      .map((i) => `<details><summary>${e(i.pergunta)}</summary><p>${e(i.resposta)}</p></details>`)
      .join('')}</div>
  </div>
</section>`
}

function final(c: Conteudo): string {
  return `
<section class="final">
  <div class="miolo">
    <h2>${e(c.final.titulo)}</h2>
    <p>${e(c.final.sub)}</p>
    ${formulario(c, 'final')}
  </div>
</section>`
}

function rodape(c: Conteudo): string {
  const r = c.rodape
  return `
<footer class="rodape">
  <div class="miolo rodape-grade">
    <div class="rodape-marca">
      <a class="marca" href="${c.caminho}">${LOGO}<span>hubbia</span></a>
      <p>${e(r.sobre)}</p>
    </div>
    <nav aria-label="${e(r.produto)}">
      <h3>${e(r.produto)}</h3>
      <a href="#equipe">${e(c.nav.equipe)}</a>
      <a href="#teste">${e(c.nav.teste)}</a>
      <a href="#perguntas">${e(c.nav.perguntas)}</a>
    </nav>
    <nav aria-label="${e(r.contato)}">
      <h3>${e(r.contato)}</h3>
      <a href="mailto:${r.email}">${icone('mensagem', 'icone pequeno')} ${r.email}</a>
      <a href="${LINKS.x}" rel="noopener">X (@aizenllm)</a>
      <a href="${LINKS.github}" rel="noopener">GitHub</a>
    </nav>
    <nav aria-label="${e(r.legal)}">
      <h3>${e(r.legal)}</h3>
      <a href="${c.form.caminhoPolitica}">${e(r.politica)}</a>
      <a href="${c.outroIdioma.caminho}">${e(c.outroIdioma.nome)}</a>
    </nav>
  </div>
  <div class="miolo rodape-base">
    <span>© ${new Date().getFullYear()} hubbia. ${e(r.direitos)}</span>
    <span>${e(r.assinatura)}</span>
  </div>
</footer>`
}

function dadosEstruturados(c: Conteudo): string {
  // schema.org para o Google entender o que é a página. Sem preço inventado: ainda não existe.
  const dados = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: 'hubbia',
    applicationCategory: 'ProductivityApplication',
    operatingSystem: 'Web',
    description: c.meta.descricao,
    url: LINKS.site + c.caminho,
    inLanguage: c.lang,
  }
  return JSON.stringify(dados).replace(/</g, '\\u003c')
}

export function renderizar(idioma: Idioma): string {
  const c = CONTEUDO[idioma]
  const url = LINKS.site + c.caminho
  return `<!doctype html>
<html lang="${c.lang}">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${e(c.meta.titulo)}</title>
<meta name="description" content="${e(c.meta.descricao)}" />
<link rel="canonical" href="${url}" />
<link rel="alternate" hreflang="pt-BR" href="${LINKS.site}/" />
<link rel="alternate" hreflang="en" href="${LINKS.site}/en/" />
<link rel="alternate" hreflang="x-default" href="${LINKS.site}/" />
<link rel="icon" href="/favicon.svg" type="image/svg+xml" />
<link rel="icon" href="/favicon-32.png" sizes="32x32" type="image/png" />
<link rel="apple-touch-icon" href="/apple-touch-icon.png" />
<link rel="manifest" href="/site.webmanifest" />
<meta name="theme-color" content="#0e0f13" />
<link rel="preload" href="/fontes/general-sans-400.woff2" as="font" type="font/woff2" crossorigin />
<link rel="preload" href="/fontes/general-sans-600.woff2" as="font" type="font/woff2" crossorigin />
<meta property="og:type" content="website" />
<meta property="og:site_name" content="hubbia" />
<meta property="og:title" content="${e(c.meta.titulo)}" />
<meta property="og:description" content="${e(c.meta.descricao)}" />
<meta property="og:url" content="${url}" />
<meta property="og:image" content="${LINKS.site}${c.meta.ogImagem}" />
<meta property="og:image:width" content="1200" />
<meta property="og:image:height" content="630" />
<meta property="og:image:alt" content="${e(c.meta.ogAlt)}" />
<meta property="og:locale" content="${idioma === 'pt' ? 'pt_BR' : 'en_US'}" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:title" content="${e(c.meta.titulo)}" />
<meta name="twitter:description" content="${e(c.meta.descricao)}" />
<meta name="twitter:image" content="${LINKS.site}${c.meta.ogImagem}" />
<script type="application/ld+json">${dadosEstruturados(c)}</script>
<link rel="stylesheet" href="/src/estilo.css" />
</head>
<body>
${cabecalho(c)}
<main>
${hero(c)}
${equipe(c)}
${teste(c)}
${como(c)}
${faq(c)}
${final(c)}
</main>
${rodape(c)}
<script type="module" src="/src/main.ts"></script>
</body>
</html>
`
}
