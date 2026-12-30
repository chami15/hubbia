// Todo texto da landing, nas duas línguas. A página sai de `pagina.ts` a partir daqui (no build e no dev), então
// português e inglês nunca ficam com seções diferentes. Regras de escrita (pedido do chefe): pouco texto, direto, do
// jeito que ele escreveria; sem travessão e sem emoji (ícones no lugar).
//
// As tarefas do escritório de exemplo precisam bater com backend/resolvers/publico.py::TAREFAS_DEMO: é para lá que a
// IA manda cada pedaço do texto. backend/tests/test_publico.py lê este arquivo e confere.

export type Idioma = 'pt' | 'en'
export type NomeAgente = 'pauta' | 'agenda' | 'cifra' | 'safra' | 'vita' | 'norte'

export interface Conteudo {
  lang: string
  caminho: string
  outroIdioma: { rotulo: string; caminho: string; nome: string }
  meta: { titulo: string; descricao: string; ogImagem: string; ogAlt: string }
  nav: { equipe: string; teste: string; perguntas: string; menu: string }
  hero: { titulo: string; sub: string; pausar: string; tocar: string }
  form: {
    rotulo: string
    placeholder: string
    botao: string
    consentimento: string
    politica: string
    caminhoPolitica: string
    micro: string
    sucesso: string
  }
  equipe: {
    titulo: string
    sub: string
    disponivel: string
    emBreve: string
    agentes: { nome: string; agente: NomeAgente; papel: string; descricao: string; disponivel: boolean }[]
  }
  teste: {
    titulo: string
    sub: string
    escritorio: string
    frentes: { nome: string; tarefas: string[] }[]
    rotulo: string
    placeholder: string
    exemplo: string
    usarExemplo: string
    botao: string
    nota: string
  }
  como: { titulo: string; passos: { icone: 'contratar' | 'mensagem' | 'aprovar'; titulo: string; texto: string }[] }
  faq: { titulo: string; itens: { pergunta: string; resposta: string }[] }
  final: { titulo: string; sub: string }
  rodape: { assinatura: string; politica: string }
}

const AGENTES_PT: Conteudo['equipe']['agentes'] = [
  { nome: 'Pauta', agente: 'pauta', papel: 'Tarefas', disponivel: true,
    descricao: 'Pega o que você jogou nela e separa em tarefas, com prazo e checklist.' },
  { nome: 'Agenda', agente: 'agenda', papel: 'Compromissos', disponivel: false,
    descricao: 'Marca, remarca e te lembra antes. Só mexe no seu calendário com o seu ok.' },
  { nome: 'Cifra', agente: 'cifra', papel: 'Finanças', disponivel: false,
    descricao: 'Lê seus extratos e mostra para onde o dinheiro está indo.' },
  { nome: 'Safra', agente: 'safra', papel: 'Planejamento', disponivel: false,
    descricao: 'Ajuda a montar reserva e metas, e acompanha se está dando certo.' },
  { nome: 'Vita', agente: 'vita', papel: 'Saúde', disponivel: false,
    descricao: 'Acompanha sono, água, treino e alimentação, sem cobrança chata.' },
  { nome: 'Norte', agente: 'norte', papel: 'Projetos', disponivel: false,
    descricao: 'Olha seus projetos no GitHub e sugere o próximo passo.' },
]

const AGENTES_EN: Conteudo['equipe']['agentes'] = [
  { nome: 'Pauta', agente: 'pauta', papel: 'Tasks', disponivel: true,
    descricao: 'Takes whatever you dump on her and turns it into tasks, with deadlines and checklists.' },
  { nome: 'Agenda', agente: 'agenda', papel: 'Schedule', disponivel: false,
    descricao: 'Books, reschedules and reminds you ahead. Only touches your calendar after you say ok.' },
  { nome: 'Cifra', agente: 'cifra', papel: 'Spending', disponivel: false,
    descricao: 'Reads your bank statements and shows where the money is going.' },
  { nome: 'Safra', agente: 'safra', papel: 'Planning', disponivel: false,
    descricao: 'Helps you build savings and goals, and keeps track of how it is going.' },
  { nome: 'Vita', agente: 'vita', papel: 'Health', disponivel: false,
    descricao: 'Keeps an eye on sleep, water, workouts and food, without nagging.' },
  { nome: 'Norte', agente: 'norte', papel: 'Projects', disponivel: false,
    descricao: 'Looks at your GitHub projects and suggests the next step.' },
]

export const CONTEUDO: Record<Idioma, Conteudo> = {
  pt: {
    lang: 'pt-BR',
    caminho: '/',
    outroIdioma: { rotulo: 'EN', caminho: '/en/', nome: 'English' },
    meta: {
      titulo: 'hubbia | Sua equipe de agentes de IA',
      descricao:
        'Agentes de IA que cuidam das suas tarefas, agenda, dinheiro e saúde, num escritório em pixel art que você vê funcionando. Entre na lista de espera.',
      ogImagem: '/og-pt.jpg',
      ogAlt: 'O escritório do hubbia em pixel art, com os agentes trabalhando',
    },
    nav: { equipe: 'Equipe', teste: 'Testar', perguntas: 'Perguntas', menu: 'Navegação' },
    hero: {
      titulo: 'Sua equipe de IA, num escritório que você vê funcionando.',
      sub: 'Tarefas, agenda, dinheiro, saúde. Cada agente cuida de uma área, e nada acontece sem o seu ok.',
      pausar: 'Pausar o vídeo',
      tocar: 'Continuar o vídeo',
    },
    form: {
      rotulo: 'Seu e-mail',
      placeholder: 'voce@email.com',
      botao: 'Entrar na lista',
      consentimento: 'Quero receber um e-mail quando minha vaga abrir. Li a',
      politica: 'política de privacidade',
      caminhoPolitica: '/privacidade',
      micro: 'Grátis durante os testes. Sem spam.',
      sucesso: 'Pronto, você está na lista. Quando sua vaga abrir, te mando um e-mail.',
    },
    equipe: {
      titulo: 'Conheça a equipe',
      sub: 'Cada um tem a sua sala no prédio. Você contrata quem precisar.',
      disponivel: 'Disponível',
      emBreve: 'Em breve',
      agentes: AGENTES_PT,
    },
    teste: {
      titulo: 'Teste a Pauta agora',
      sub: 'Cola um texto bagunçado, do jeito que sairia da sua cabeça. Ela encaixa cada parte no escritório de exemplo.',
      escritorio: 'Escritório de exemplo',
      frentes: [
        { nome: 'trabalho', tarefas: ['Apresentação para o cliente', 'Fechar o orçamento do mês'] },
        { nome: 'pessoal', tarefas: ['Consertar o carro', 'Organizar a viagem de férias'] },
        { nome: 'estudos', tarefas: ['Curso de inglês'] },
      ],
      rotulo: 'Seu texto',
      placeholder: 'Uma coisa por linha, do jeito que vier.',
      exemplo:
        'levar o carro na oficina até sexta, tá fazendo um barulho estranho\nterminar os slides pra reunião com o cliente\nmarcar dentista, faz um ano que não vou',
      usarExemplo: 'Usar um exemplo',
      botao: 'Organizar',
      nota: 'Até 3 testes por dia. Seu texto não fica salvo.',
    },
    como: {
      titulo: 'Como funciona',
      passos: [
        { icone: 'contratar', titulo: 'Contrate quem precisa', texto: 'Comece pela Pauta. Os outros chegam quando você quiser.' },
        { icone: 'mensagem', titulo: 'Mande do seu jeito', texto: 'Texto solto, lista, lembrete pela metade. Eles entendem.' },
        { icone: 'aprovar', titulo: 'Você aprova, eles fazem', texto: 'Nada importante acontece sem o seu ok. E você vê tudo acontecendo.' },
      ],
    },
    faq: {
      titulo: 'Perguntas',
      itens: [
        { pergunta: 'Quanto custa?',
          resposta: 'Nada durante os testes. O preço ainda não está definido, e quem está na lista fica sabendo antes.' },
        { pergunta: 'O que acontece com o meu e-mail?',
          resposta: 'Ele serve só para avisar quando sua vaga abrir. Não vendo e não passo para ninguém. Quer sair? É só pedir.' },
        { pergunta: 'Qual IA vocês usam?',
          resposta: 'Os modelos da OpenAI, pela API. O que você manda não é usado para treinar modelo nenhum.' },
        { pergunta: 'Quando eu consigo entrar?',
          resposta: 'Os convites saem aos poucos, por ordem de chegada. Quando for a sua vez, chega um e-mail.' },
      ],
    },
    final: { titulo: 'Seu escritório está quase pronto.', sub: 'Entra na lista e eu te aviso quando a sua sala abrir.' },
    rodape: { assinatura: 'Feito por Becu, construindo em público.', politica: 'Privacidade' },
  },
  en: {
    lang: 'en',
    caminho: '/en/',
    outroIdioma: { rotulo: 'PT', caminho: '/', nome: 'Português' },
    meta: {
      titulo: 'hubbia | Your team of AI agents',
      descricao:
        'AI agents that take care of your tasks, schedule, money and health, in a pixel art office you can watch at work. Join the waitlist.',
      ogImagem: '/og-en.jpg',
      ogAlt: 'The hubbia pixel art office, with the agents at work',
    },
    nav: { equipe: 'Team', teste: 'Try it', perguntas: 'FAQ', menu: 'Navigation' },
    hero: {
      titulo: 'Your AI team, in an office you can watch at work.',
      sub: 'Tasks, schedule, money, health. Each agent owns one area, and nothing happens without your ok.',
      pausar: 'Pause the video',
      tocar: 'Play the video',
    },
    form: {
      rotulo: 'Your email',
      placeholder: 'you@email.com',
      botao: 'Join the waitlist',
      consentimento: 'Email me when my spot opens. I have read the',
      politica: 'privacy policy',
      caminhoPolitica: '/privacy',
      micro: 'Free while in testing. No spam.',
      sucesso: "You're on the list. I'll email you when your spot opens.",
    },
    equipe: {
      titulo: 'Meet the team',
      sub: 'Each one has a room in the building. You hire who you need.',
      disponivel: 'Available',
      emBreve: 'Coming soon',
      agentes: AGENTES_EN,
    },
    teste: {
      titulo: 'Try Pauta now',
      sub: 'Paste a messy text, the way it comes out of your head. She files each part into the sample office.',
      escritorio: 'Sample office',
      frentes: [
        { nome: 'work', tarefas: ['Client presentation', 'Close the monthly budget'] },
        { nome: 'personal', tarefas: ['Fix the car', 'Plan the vacation trip'] },
        { nome: 'studies', tarefas: ['Spanish course'] },
      ],
      rotulo: 'Your text',
      placeholder: 'One thing per line, however it comes.',
      exemplo:
        'take the car to the garage by friday, it is making a weird noise\nfinish the slides for the client meeting\nbook a dentist, it has been a year',
      usarExemplo: 'Use an example',
      botao: 'Organize',
      nota: 'Up to 3 tries a day. Your text is not saved.',
    },
    como: {
      titulo: 'How it works',
      passos: [
        { icone: 'contratar', titulo: 'Hire who you need', texto: 'Start with Pauta. The others join whenever you want.' },
        { icone: 'mensagem', titulo: 'Talk your way', texto: 'Loose text, a list, a half-written reminder. They get it.' },
        { icone: 'aprovar', titulo: 'You approve, they do', texto: 'Nothing important happens without your ok. And you watch it all happen.' },
      ],
    },
    faq: {
      titulo: 'FAQ',
      itens: [
        { pergunta: 'How much does it cost?',
          resposta: 'Nothing while in testing. Pricing is not set yet, and people on the list hear about it first.' },
        { pergunta: 'What happens to my email?',
          resposta: 'It is only used to tell you when your spot opens. I do not sell it or share it. Want out? Just ask.' },
        { pergunta: 'Which AI do you use?',
          resposta: 'OpenAI models, through the API. What you send is not used to train any model.' },
        { pergunta: 'When can I get in?',
          resposta: 'Invites go out little by little, first come, first served. When it is your turn, you get an email.' },
      ],
    },
    final: { titulo: 'Your office is almost ready.', sub: "Join the list and I'll let you know when your room opens." },
    rodape: { assinatura: 'Made by Becu, building in public.', politica: 'Privacy' },
  },
}

export const LINKS = { x: 'https://x.com/aizenllm', github: 'https://github.com/chami15/hubbia', site: 'https://hubbia.ia.br' }
