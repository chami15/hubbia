"""Configuração central do backend.

Tudo vem do .env (ou de variáveis de ambiente). Nada de segredo hardcoded.
Um único objeto `settings` é importado pelo resto do código.
"""
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # Banco
    database_url: str = "postgresql://hub:hub@localhost:5000/hub_agentes"

    # Produto de teste (docs/produto-comercial.md). Quais agentes estão ligados: "todos" (o hubbia do chefe) ou a
    # lista separada por vírgula, ex.: "pauta". Agente desligado não tem rota, não roda no tick e não gasta LLM
    # (utils/agentes_ativos.py).
    agentes_ativos: str = "todos"
    # Origens que podem chamar a API pelo navegador, separadas por vírgula. Na VPS: a URL do frontend do testador.
    cors_origins: str = "http://localhost:5173,http://localhost:3000"

    # Site público (hubbia.ia.br). MODO_PUBLICO=true monta SÓ as rotas /publico (lista de espera e demo da Pauta) e
    # nada do escritório: é o backend do deploy/publico, com banco próprio (hubbia_publico). PUBLICO_SEGREDO é a chave
    # do HMAC que embaralha o IP para o limite de uso; obrigatória nesse modo (sem ela o backend não sobe).
    modo_publico: bool = False
    publico_segredo: str = ""
    # Versão da política de privacidade que quem entra na lista aceita (prova de consentimento, LGPD). Mudou a
    # política? Mude aqui também.
    versao_politica: str = "2026-12-31"

    # LLM (OpenAI) — modelos trocáveis por .env
    openai_api_key: str = ""
    # gpt-4o-mini/gpt-4o foram deprecados pela OpenAI em 14/10/2026 (substituto indicado: gpt-6-luna; issue #32).
    # Barato: gpt-6-luna. Forte: gpt-6.1-terra, um degrau acima e ainda mais barato que o gpt-4o era.
    llm_model_cheap: str = "gpt-6-luna"
    llm_model_strong: str = "gpt-6.1-terra"
    # Os dois são modelos de raciocínio: sem isto, pensam em "medium" (tokens de raciocínio pagos e mais lentidão) e,
    # no Chat Completions, a Agenda (que usa tools) não funciona. "none" deixa o comportamento perto do gpt-4o-mini e
    # mantém a temperature. Vazio = não manda o parâmetro (para um modelo sem raciocínio posto por .env).
    llm_reasoning_effort: str = "none"
    # Teto de uma chamada de LLM, em segundos. Sem ele, uma chamada pendurada segurava o request do chefe (issue #33).
    llm_timeout_segundos: float = 60.0

    # Motor de tick

    # Relógio do mundo (só ambiente: céu, luz, expediente; não custa nada). 1 min real = `relogio_fator` min do mundo:
    # 24 faz o dia do mundo durar 1 hora real. Trocável em runtime por PUT /relogio/fator (aqui é só o valor inicial).
    relogio_fator: float = 24.0

    # Expediente (hora do MUNDO, não a real): só dentro dele o tick automático dispara. Todo dia igual, sem fim de semana.
    expediente_inicio: int = 9
    expediente_fim: int = 18

    # Tick automático (opt-in no app; o backend garante os limites): 1 rodada a cada N min REAIS, no máximo M por dia real,
    # gastando no máximo `fatia` do teto diário. O resto do teto fica de reserva para o que o chefe pedir na hora.
    tick_automatico_intervalo_min: int = 5
    tick_automatico_max_dia: int = 40
    tick_automatico_fatia_orcamento: float = 0.75

    # Controle de custo (utils/orcamento.py). O global é a última barreira; cada agente tem também o próprio teto.
    orcamento_diario_usd: float = 1.0
    # "agenda=0.10,pauta=0.20" (especialidade ou nome do personagem). Quem não está aqui usa o padrão abaixo.
    orcamento_diario_por_agente: str = ""
    # Padrão por agente: metade do global padrão, para um agente sozinho não comer o dia de todos.
    orcamento_diario_agente_padrao_usd: float = 0.5

    # Preço por 1K tokens (USD) do modelo forte, usado só pra estimar
    # custo_usd nos registros de execução. CONFERIR na página de pricing
    # da OpenAI antes de confiar nesse número — pode estar desatualizado.
    # Conferido em developers.openai.com/api/docs/pricing em 29/12/2026: gpt-6.1-terra $1,00/$5,00 por 1M (Standard, Short).
    preco_input_por_1k_forte: float = 0.001
    preco_output_por_1k_forte: float = 0.005

    # Idem, pro modelo barato (usado na estimativa de macro de refeição do
    # agente de Saúde — não precisa do modelo forte pra isso). CONFERIR
    # também antes de confiar.
    # Conferido em 29/12/2026: gpt-6-luna $0,10/$0,50 por 1M (Standard, Short).
    preco_input_por_1k_barato: float = 0.0001
    preco_output_por_1k_barato: float = 0.0005

    # Contexto
    contexto_max_tokens: int = 2000

    # Dias que o texto (prompt e saída crua) de cada chamada de LLM fica em tick_execucoes. Depois, só os números
    # (custo, tokens, duração, erro). 30 = o prazo da política de privacidade para registros técnicos (issue #34).
    retencao_texto_execucoes_dias: int = 30

    # Google Calendar — credentials.json baixado do Cloud Console,
    # token.json gerado na primeira autorização (nenhum dos dois vai pro
    # git). "primary" é o calendário principal da conta autorizada.
    google_credentials_path: str = "credentials.json"
    google_token_path: str = "token.json"
    google_calendar_id: str = "primary"
    timezone_padrao: str = "America/Sao_Paulo"

    # Pendência aberta (ex: "qual dia?") mais velha que isso vira expirada
    # sozinha — sem isso, uma pergunta esquecida vira uma armadilha de
    # contexto pra qualquer mensagem nova e não-relacionada que vier depois.
    agenda_pendencia_ttl_minutos: int = 15

    # GitHub (agente Norte) — OAuth App com Device Flow habilitado (só
    # precisa de client_id, device flow não usa client_secret). Token
    # gerado uma vez por scripts/autorizar_github.py, nunca vai pro git.
    github_client_id: str = ""
    github_token_path: str = "github_token.json"
    github_oauth_scope: str = "repo"

    # Módulo de interação, Etapa 2 (camada social) — constantes-exemplo
    # combinadas na conversa de design, ajustáveis depois de rodar de
    # verdade. Ver docs/produto-e-sprints.md pro desenho completo.
    interacao_peso_extroversao: float = 0.5       # contribuição máx. da extroversão na chance de falar
    interacao_incremento_cooldown: float = 0.05   # soma por tick parado sem falar socialmente
    interacao_chance_falar_max: float = 0.9       # nunca vira obrigação (nunca chega a 100%)
    interacao_peso_afinidade_max: float = 3.0     # quanto a afinidade pode inflar o peso na roleta
    interacao_peso_minimo: float = 0.1            # piso do peso — nunca zera/inverte com afinidade negativa
    interacao_afinidade_incremento_max: float = 3.0  # ganho de afinidade quando afinidade atual = 0
    interacao_historico_mensagens_par: int = 3    # quantas mensagens recentes do par entram no prompt
    interacao_rate_limit_par_por_dia: int = 6     # máx. de mensagens sociais por par, por dia real
    interacao_chance_novo_assunto: float = 0.3    # numa conversa já em andamento, chance de puxar assunto novo (senão, segue o papo)

    # Módulo de interação, Etapa 3 (proatividade de trabalho) — Norte é o
    # primeiro domínio com gatilho real; os outros ainda não têm regra.
    interacao_dias_estagnacao_norte: int = 3         # dias reais parado (sem card ativo) pra virar candidato
    interacao_rate_limit_trabalho_por_dia: int = 5   # máx. de avisos proativos de trabalho por agente, por dia real

    # Pauta (secretário pessoal), P2 — organizar os textos que o chefe despeja (docs/pauta-desenho.md)
    pauta_lote_max_textos: int = 10             # textos por chamada de LLM (o resto fica para a próxima rodada)
    pauta_lote_max_caracteres: int = 12000      # soma dos textos de um lote (o primeiro sempre entra)
    pauta_caracteres_por_texto: int = 6000      # pedaço de cada texto que vai para o prompt
    pauta_perguntas_por_lote: int = 5           # dúvidas além disso voltam para a fila de textos
    pauta_rodadas_por_dia: int = 10             # teto de chamadas da Pauta por dia real; o tick para ao bater
    pauta_minutos_leitura_travada: int = 10     # texto preso em "lendo" há mais que isso vira falha
    pauta_dias_repeticao: int = 60              # janela para achar texto repetido igual (sem LLM)
    # P3 — "o que já se sabe" de cada tarefa
    pauta_contexto_tarefas_por_rodada: int = 3  # tarefas consolidadas por rodada (uma chamada cada)
    pauta_contexto_max_caracteres: int = 8000   # textos novos por chamada (o resto fica para a próxima)
    pauta_contexto_min_caracteres: int = 80     # lembrete organizado mais curto que isso não vira contexto
    # P4 — sugestão do próximo passo
    pauta_sugestao_itens_no_prompt: int = 30    # itens do checklist que vão para o LLM
    pauta_sugestao_descartadas: int = 3         # últimas descartadas que entram como "não repetir"
    # P5 — clarear a vista
    pauta_revisao_tarefas_no_prompt: int = 40   # as mais urgentes pela conta; o resto não entra


    def lista_cors_origins(self) -> list[str]:
        return [o.strip().rstrip("/") for o in self.cors_origins.split(",") if o.strip()]


settings = Settings()
