// Frases que o JavaScript mostra (erros e estados). A API devolve um CÓDIGO (backend/resolvers/publico.py) e a
// tradução fica aqui, nas duas línguas. Código que não está aqui cai no `generico`.
import type { Idioma } from './conteudo.ts'

export const CODIGOS = [
  'email_invalido', 'sem_consentimento', 'muitas_tentativas', 'texto_curto', 'texto_longo', 'espere',
  'limite_diario', 'esgotado_hoje', 'erro_ia', 'rede', 'generico',
] as const
export type Codigo = (typeof CODIGOS)[number]

export const MENSAGENS: Record<Idioma, Record<Codigo, string> & Record<string, string>> = {
  pt: {
    email_invalido: 'Esse e-mail não parece certo. Confere?',
    sem_consentimento: 'Marca a caixinha para eu poder te mandar o e-mail.',
    muitas_tentativas: 'Muitas tentativas seguidas. Tenta de novo daqui a pouco.',
    texto_curto: 'Escreve um pouco mais, pelo menos 40 caracteres.',
    texto_longo: 'Texto grande demais para o teste. Até 600 caracteres.',
    espere: 'Espera uns segundos antes do próximo teste.',
    limite_diario: 'Você já usou os 3 testes de hoje. Entra na lista para usar sem limite quando abrir.',
    esgotado_hoje: 'Os testes de hoje acabaram. Volta amanhã, ou entra na lista.',
    erro_ia: 'A IA não respondeu agora. Tenta de novo em instantes, esse não contou.',
    rede: 'Não consegui falar com o servidor. Confere a internet e tenta de novo.',
    generico: 'Algo deu errado. Tenta de novo.',
    enviando: 'Enviando...',
    organizando: 'Organizando...',
    foiPara: 'Foi para',
    tarefaNova: 'Tarefa nova',
    duvida: 'Ficou em dúvida entre',
    duvidaDica: 'No app, você responde com um clique.',
    prazo: 'Prazo',
    passos: 'Passos',
    caracteres: 'caracteres',
  },
  en: {
    email_invalido: 'That email does not look right. Mind checking it?',
    sem_consentimento: 'Tick the box so I can send you the email.',
    muitas_tentativas: 'Too many tries in a row. Try again in a bit.',
    texto_curto: 'Write a bit more, at least 40 characters.',
    texto_longo: 'Too long for the demo. Up to 600 characters.',
    espere: 'Wait a few seconds before the next try.',
    limite_diario: 'You used your 3 tries for today. Join the list to use it without limits when it opens.',
    esgotado_hoje: 'The demo is done for today. Come back tomorrow, or join the list.',
    erro_ia: 'The AI did not answer just now. Try again in a moment, this one did not count.',
    rede: 'Could not reach the server. Check your connection and try again.',
    generico: 'Something went wrong. Try again.',
    enviando: 'Sending...',
    organizando: 'Organizing...',
    foiPara: 'Filed under',
    tarefaNova: 'New task',
    duvida: 'Not sure between',
    duvidaDica: 'In the app, you answer with one click.',
    prazo: 'Due',
    passos: 'Steps',
    caracteres: 'characters',
  },
}
