// Contrato do domínio Safra (gerente do dinheiro) — espelha backend/routers/safra.py.
// Dinheiro: as rotas devolvem número (o FastAPI converte o Decimal), mas o que vem guardado em `resultado` (JSONB) vem
// como texto ("62.50"). Por isso `Dinheiro` aceita os dois; a tela converte com `num()` (features/safra/logica.ts).
export type Dinheiro = number | string

export type Papel = 'reserva' | 'investimento'
export type Natureza = 'consumo' | 'lazer' | 'dura_pouco' | 'duravel' | 'evento'
export type Motivo = 'saude' | 'conserto' | 'perda_renda' | 'compra' | 'oportunidade' | 'outro'

export interface Caixinha {
  id: number
  nome: string
  percentual_cdi: Dinheiro
  saldo: Dinheiro
  papel: Papel
  liquidez: 'diaria' | 'vencimento'
  vencimento: string | null
  ativa: boolean
}

export interface Rendimento {
  bruto: Dinheiro
  imposto: Dinheiro
  liquido: Dinheiro
}

export interface CaixinhaComRendimento extends Caixinha {
  rendimento: { mes: Rendimento; seis_meses: Rendimento; ano: Rendimento } | null
  a_mais_na_melhor: { caixinha: string; por_mes: Dinheiro } | null
}

export interface Cdi {
  cdi_aa: Dinheiro | null
  fonte: 'banco_central' | 'manual' | 'banco_central_antigo' | null
  data: string | null
  aviso: string | null
}

export interface Carteira {
  cdi: Cdi
  caixinhas: CaixinhaComRendimento[]
}

export interface Cartao {
  id: number
  nome: string
  limite: Dinheiro
  dia_fechamento: number
  dia_vencimento: number
  teto_fatura: Dinheiro | null
  ativo: boolean
}

export interface Compromisso {
  id: number
  cartao_id: number
  descricao: string
  tipo: 'fixo' | 'parcelada'
  valor_parcela: Dinheiro
  primeiro_mes: string
  parcelas_total: number | null
  origem: 'manual' | 'simulacao'
  ativo: boolean
  ultimo_mes: string | null
  parcela_do_mes: number | null
  em_andamento: boolean
}

export interface Objetivo {
  id: number
  nome: string
  valor_alvo: Dinheiro
  prazo: string | null
  ordem: number
  concluido: boolean
}

export interface Config {
  investimento_min_pct: Dinheiro
  reserva_meses: number
  peso_max_parcela_pct: Dinheiro
  renda_manual: Dinheiro | null
  cdi_manual_aa: Dinheiro | null
}

export interface Fatura {
  mes: string
  fatura: Dinheiro
  itens: { descricao: string; valor: Dinheiro; parcela: string | null }[]
  acima_do_teto: boolean
  limite_livre: Dinheiro
}

export interface ObjetivoNoPlano {
  id: number
  nome: string
  valor_alvo: Dinheiro
  prazo: string | null
  guardado: Dinheiro
  falta: Dinheiro
  concluivel: boolean
  meses_no_ritmo: number | null
  por_mes_no_prazo: Dinheiro | null
  chega_no_prazo: boolean | null
}

export interface Planejamento {
  cartao: Cartao | null
  faturas: Fatura[]
  teto: { definido: Dinheiro | null; ideal: Dinheiro | null; conta: string }
  cifra: { meses_com_dado: number; renda: Dinheiro | null; gastos_fora_do_cartao: Dinheiro | null; fatura_media: Dinheiro | null }
  renda: { valor: Dinheiro | null; fonte: 'manual' | 'cifra' | null }
  plano: {
    reserva: { alvo: Dinheiro; saldo: Dinheiro; falta: Dinheiro; completa: boolean; meses_para_completar: number | null; conta: string } | null
    objetivos: ObjetivoNoPlano[]
    aporte_mensal: Dinheiro | null
    aviso: string | null
  }
  avisos: string[]
}

export interface Alternativa {
  parcelas: number
  valor_parcela: Dinheiro
  cabe: boolean
  por_que: string | null
}

export interface Veredito {
  forma: 'credito' | 'pix' | 'juntar'
  parcelas: number | null
  valor_parcela: Dinheiro | null
}

export interface Simulacao {
  id: number
  descricao: string
  natureza: Natureza
  valor_total: Dinheiro
  valor_avista: Dinheiro
  parcelas_sem_juros: number
  resultado: {
    veredito: Veredito
    motivos: string[]
    alternativas: Alternativa[]
    comparacao: { vencedor: string; valor_presente: Dinheiro; vantagem: Dinheiro; desconto_empate_pct: Dinheiro; caixinha: string | null } | null
    max_parcelas_proveito: number
    natureza: Natureza
  }
  decisao: 'credito' | 'pix' | 'desisti' | null
  parcelas_escolhidas: number | null
  criada_em: string
}

export interface NovaSimulacao {
  descricao: string
  valor_total: string
  natureza?: Natureza | null
  valor_avista?: string | null
  parcelas_sem_juros: number
  meses_proveito?: number | null
  data_evento?: string | null
}

export interface Retirada {
  id: number
  valor: Dinheiro
  para_que: string
  motivo: Motivo
  aporte_recente: boolean
  resultado: {
    veredito: 'retirar' | 'nao_da_reserva' | 'sem_reserva'
    motivos: string[]
    de_onde: { caixinha: string; valor: Dinheiro }[]
    opcoes?: { opcao: string; texto: string }[]
    reserva_depois: Dinheiro
    meses_para_repor: number | null
  }
  decisao: 'retirei' | 'parcelei' | 'esperei' | 'desisti' | null
  criada_em: string
}

/** Relatório do mês (S6, o único com LLM). Nunca traz modelo, tokens nem custo (princípio 4). */
export interface RelatorioMes {
  mes_referencia: string
  relatorio: { resumo: string; o_que_mudou: string[]; decisoes: string[]; atencao: string[] }
  gerado_em: string
}
