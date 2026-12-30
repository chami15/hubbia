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
  idiomaAtual: string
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
    quem: string
    faz: string
    agentes: Agente[]
  }
  teste: {
    titulo: string
    sub: string
    escritorio: string
    jogue: string
    voceEscreveu: string
    semFrente: string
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
  rodape: {
    assinatura: string
    politica: string
    sobre: string
    produto: string
    contato: string
    legal: string
    email: string
    direitos: string
  }
}

export interface Agente {
  nome: string
  agente: NomeAgente
  papel: string
  disponivel: boolean
  /** Uma linha, sempre visível no cartão. */
  resumo: string
  /** Personalidade: a mesma do prédio (frontend/src/features/predio/personalidade.ts). */
  quem: string
  /** Três coisas concretas que ele faz. */
  faz: [string, string, string]
}

const AGENTES_PT: Agente[] = [
  { nome: 'Pauta', agente: 'pauta', papel: 'Tarefas', disponivel: true,
    resumo: 'Você joga o que está na cabeça. Ela devolve em tarefas, com prazo e checklist.',
    quem: 'Metódica e madrugadora. Vive entre o quadro e as pastas, e quase não sai da sala.',
    faz: ['Transforma texto solto em tarefa, cada uma na frente certa', 'Acha o prazo no meio do texto e monta o checklist',
      'Na dúvida, te pergunta em vez de chutar'] },
  { nome: 'Agenda', agente: 'agenda', papel: 'Compromissos', disponivel: false,
    resumo: 'Acha o horário livre, marca e te lembra antes. Seu calendário só muda com o seu ok.',
    quem: 'A mais social do prédio. Vive ao telefone e é quem mais anda pelos corredores.',
    faz: ['Olha o seu Google Agenda e acha um horário livre', 'Marca e remarca compromissos',
      'Nada entra no seu calendário sem o seu ok'] },
  { nome: 'Cifra', agente: 'cifra', papel: 'Gastos', disponivel: false,
    resumo: 'Lê seus extratos e te mostra, sem rodeio, para onde o dinheiro está indo.',
    quem: 'Metódico. Levanta pouco da mesa e gosta mesmo é de revisar gastos e arquivar extrato.',
    faz: ['Lê o extrato do banco e separa os gastos por categoria', 'Mostra o mês em números simples',
      'Fecha um relatório do mês com o que mudou'] },
  { nome: 'Safra', agente: 'safra', papel: 'Dinheiro', disponivel: false,
    resumo: 'Diz se cabe no bolso antes da compra e cuida da reserva e dos investimentos.',
    quem: 'Pé no chão. Vive no quadro de metas e faz as contas antes de qualquer compra.',
    faz: ['Diz se vale mais pagar à vista ou parcelar', 'Monta a reserva primeiro, depois os objetivos',
      'Simula quanto o dinheiro rende guardado'] },
  { nome: 'Vita', agente: 'vita', papel: 'Saúde', disponivel: false,
    resumo: 'Acompanha sono, água, treino e comida. Te dá um toque quando precisa, sem sermão.',
    quem: 'Ativa e madrugadora. Entre um registro e outro, está se alongando ou no bebedouro.',
    faz: ['Registra sono, água, treino e comida em poucos toques', 'Faz um balanço da sua semana',
      'Sugere ajustes pequenos, sem sermão'] },
  { nome: 'Norte', agente: 'norte', papel: 'Projetos', disponivel: false,
    resumo: 'Lê seus projetos no GitHub e te diz qual é o próximo passo de cada um.',
    quem: 'Notívago. Divide a noite entre o fliperama e a leitura de pull request.',
    faz: ['Lê o que mudou nos seus repositórios', 'Sugere o próximo passo de cada projeto',
      'Te entrega a tarefa pronta para começar'] },
]

const AGENTES_EN: Agente[] = [
  { nome: 'Pauta', agente: 'pauta', papel: 'Tasks', disponivel: true,
    resumo: 'You dump whatever is on your mind. She hands it back as tasks, with deadlines and checklists.',
    quem: 'Methodical and an early riser. Lives between the board and the folders, and rarely leaves her room.',
    faz: ['Turns loose text into tasks, each under the right area', 'Spots the deadline in the text and builds the checklist',
      'When unsure, she asks instead of guessing'] },
  { nome: 'Agenda', agente: 'agenda', papel: 'Schedule', disponivel: false,
    resumo: 'Finds the free slot, books it and reminds you ahead. Your calendar only changes with your ok.',
    quem: 'The most social one in the building. Always on the phone, always in the hallways.',
    faz: ['Checks your Google Calendar and finds a free slot', 'Books and reschedules appointments',
      'Nothing goes on your calendar without your ok'] },
  { nome: 'Cifra', agente: 'cifra', papel: 'Spending', disponivel: false,
    resumo: 'Reads your bank statements and shows you, no fluff, where the money is going.',
    quem: 'Methodical. Rarely leaves the desk, and actually enjoys going through expenses.',
    faz: ['Reads your bank statement and sorts spending by category', 'Shows your month in plain numbers',
      'Wraps up a monthly report of what changed'] },
  { nome: 'Safra', agente: 'safra', papel: 'Money', disponivel: false,
    resumo: 'Tells you if it fits your budget before you buy, and looks after savings and investments.',
    quem: 'Down to earth. Lives by the goals board and runs the numbers before any purchase.',
    faz: ['Tells you if paying upfront or in installments is better', 'Builds your emergency fund first, then your goals',
      'Shows how much your money grows when saved'] },
  { nome: 'Vita', agente: 'vita', papel: 'Health', disponivel: false,
    resumo: 'Tracks sleep, water, workouts and food. Nudges you when it matters, no lectures.',
    quem: 'Active and an early riser. Between check-ins, she is stretching or at the water cooler.',
    faz: ['Logs sleep, water, workouts and food in a few taps', 'Sums up your week',
      'Suggests small tweaks, no lectures'] },
  { nome: 'Norte', agente: 'norte', papel: 'Projects', disponivel: false,
    resumo: 'Reads your GitHub projects and tells you the next step for each one.',
    quem: 'A night owl. Splits the night between the arcade machine and reading pull requests.',
    faz: ['Reads what changed in your repositories', 'Suggests the next step for each project',
      'Hands you the task ready to start'] },
]

export const CONTEUDO: Record<Idioma, Conteudo> = {
  pt: {
    lang: 'pt-BR',
    caminho: '/',
    outroIdioma: { rotulo: 'EN', caminho: '/en/', nome: 'English' },
    idiomaAtual: 'PT',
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
      tocar: 'Tocar o vídeo',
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
      quem: 'Quem é',
      faz: 'O que faz',
      agentes: AGENTES_PT,
    },
    teste: {
      titulo: 'Teste a Pauta agora',
      sub: 'Cola um texto bagunçado, do jeito que sairia da sua cabeça. Ela encaixa cada parte nas tarefas do escritório de exemplo.',
      escritorio: 'Escritório de exemplo',
      jogue: 'Joga aqui o que estiver na cabeça',
      voceEscreveu: 'Você escreveu',
      semFrente: 'a definir',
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
    rodape: {
      assinatura: 'Feito por Becu, construindo em público.',
      politica: 'Política de privacidade',
      sobre: 'Uma equipe de agentes de IA num escritório em pixel art. Em fase de testes.',
      produto: 'Produto',
      contato: 'Contato',
      legal: 'Legal',
      email: 'tosslabdev@gmail.com',
      direitos: 'Todos os direitos reservados.',
    },
  },
  en: {
    lang: 'en',
    caminho: '/en/',
    outroIdioma: { rotulo: 'PT', caminho: '/', nome: 'Português' },
    idiomaAtual: 'EN',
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
      quem: 'Who they are',
      faz: 'What they do',
      agentes: AGENTES_EN,
    },
    teste: {
      titulo: 'Try Pauta now',
      sub: 'Paste a messy text, the way it comes out of your head. She files each part into the tasks of the sample office.',
      escritorio: 'Sample office',
      jogue: 'Dump whatever is on your mind',
      voceEscreveu: 'You wrote',
      semFrente: 'to sort',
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
    rodape: {
      assinatura: 'Made by Becu, building in public.',
      politica: 'Privacy policy',
      sobre: 'A team of AI agents in a pixel art office. Currently in testing.',
      produto: 'Product',
      contato: 'Contact',
      legal: 'Legal',
      email: 'tosslabdev@gmail.com',
      direitos: 'All rights reserved.',
    },
  },
}

export const LINKS = { x: 'https://x.com/aizenllm', github: 'https://github.com/chami15/hubbia', site: 'https://hubbia.ia.br' }
