// Espelha o retorno dos endpoints do Agenda (ver backend/routers/agenda.py
// e resolvers/agenda.py). Mesma disciplina do Pydantic no backend: o
// contrato mora num lugar só.

// O cartão de confirmação, montado pelo backend a partir do PAYLOAD da ação (o que o Google executa), nunca da frase
// do LLM (backend/resolvers/agenda_proposta.py). Os horários vêm em ISO com fuso; a tela mostra a hora escrita ali.
export interface CartaoAgenda {
  acao: 'criar' | 'mover' | 'cancelar'
  titulo: string
  inicio_iso: string
  fim_iso: string
  // só ao mover: de onde o evento sai (lido do próprio evento no Google)
  de_inicio_iso?: string
  de_fim_iso?: string
}

export interface RespostaAgenda {
  mensagem: string
  // id da ação que ficou pendente por causa desta resposta — null quando
  // a resposta foi só informativa e não deixou nada em aberto
  acao_pendente_id: number | null
  // Só `/agenda/mensagem` devolve este campo. `/confirmar` e `/rejeitar`
  // não devolvem — por isso é opcional aqui, e não `boolean` puro: o tipo
  // conta a verdade do contrato, não o que seria mais cômodo.
  //
  // true  = é uma PROPOSTA esperando confirmação (tem Confirmar/Rejeitar)
  // false + acao_pendente_id != null = é uma PERGUNTA esperando resposta
  //         em texto (aguardando_info) — não tem botão pra clicar
  aguardando_confirmacao?: boolean
  // devolvido pelo /confirmar quando a ação real no Google Calendar deu
  // certo. Formato depende do tipo de ação; a UI só precisa saber que
  // existe, não interpretar.
  resultado?: unknown
  // só na proposta (aguardando_confirmacao true)
  cartao?: CartaoAgenda | null
}

// GET /agenda/conversa: o histórico do chat e a pendência aberta agora.
export interface FalaDoServidor {
  id: number
  de: 'chefe' | 'agente'
  texto: string
  // só nas PROPOSTAS (as que têm botão); pergunta não guarda
  acao_pendente_id: number | null
  // só nas propostas; null em ação antiga sem payload válido (a tela cai na frase)
  cartao?: CartaoAgenda | null
  criado_em: string
}

export interface ConversaAgenda {
  falas: FalaDoServidor[]
  acao_pendente_id: number | null
  // mesma regra de RespostaAgenda: true = proposta (botões); false com id = pergunta
  aguardando_confirmacao: boolean
}
