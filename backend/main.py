"""Ponto de entrada da API (FastAPI).

Fatia atual: leitura (health, agentes, mensagens) + domínio do Financeiro
(upload de extrato, dashboard, relatório mensal) + domínio da Agenda
(mensagem roteada, gate de confirmação no Google Calendar) + domínio de
Saúde (perfil, peso, hidratação, sono, atividade, refeição, ficha de
treino, plano de dieta, relatório semanal) + domínio do Norte (projetos
do GitHub, cards de sugestão um por vez) + motor de tick, Etapa 1
(relógio simulado) e Etapa 2 (camada social — quem puxa assunto com
quem, mensagens sociais entre agentes; ver conversa de design do módulo
de interação). Sobe com:  uvicorn main:app --reload
"""
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from openai import OpenAIError

from routers import agenda, agentes, feedback, financeiro, infra, interacao, mensagens, norte, pauta, relogio, safra, saude, tick
from config import settings
from utils import agentes_ativos, orcamento
from utils.connection import close_pool


@asynccontextmanager
async def lifespan(app: FastAPI):
    yield
    close_pool()


# Router de cada agente: só é montado se o agente estiver ligado (AGENTES_ATIVOS, utils/agentes_ativos.py). Desligado,
# a URL dá 404 e nenhum botão do painel dele consegue gastar LLM. A chave é a especialidade do agente.
_ROUTERS_DE_AGENTE = {
    "financeiro": financeiro.router,
    "agenda": agenda.router,
    "saude": saude.router,
    "norte": norte.router,
    "infra": infra.router,
    "pauta": pauta.router,
    "safra": safra.router,
}
# Do escritório, não de um agente: sempre montados. O tick e a interação filtram os agentes desligados por dentro.
_ROUTERS_DO_ESCRITORIO = (agentes.router, mensagens.router, tick.router, interacao.router, relogio.router, feedback.router)


# Erro da OpenAI que escapa dos agentes (o caso real: sem OPENAI_API_KEY, o erro sai ao CRIAR o modelo, antes do try
# de cada um). Sem isto virava 500 cru, que o navegador mostra como "não consegui falar com o servidor". Um tratador só,
# para todas as rotas, em vez de mexer nos dez lugares que criam modelo (regressão em tests/test_execucoes.py).
async def erro_da_openai(_request: Request, exc: OpenAIError) -> JSONResponse:
    return JSONResponse(
        status_code=422,
        content={"detail": f"Não consegui usar o modelo de IA ({exc}). Confira a OPENAI_API_KEY no backend/.env."},
    )


def criar_app() -> FastAPI:
    """Monta o app a partir do `settings` do momento. Função (e não só o `app` do módulo) para os testes montarem
    um app no modo produto sem reimportar nada."""
    ligados = agentes_ativos.ativos()  # nome desconhecido em AGENTES_ATIVOS levanta aqui: o backend nem sobe
    orcamento.tetos_por_agente()  # idem para ORCAMENTO_DIARIO_POR_AGENTE mal escrito

    app = FastAPI(title="Hub de Agentes — Backend", version="0.2.0", lifespan=lifespan)

    # Quem pode chamar a API pelo navegador: o Vite local por padrão; na VPS, a URL do frontend (CORS_ORIGINS).
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.lista_cors_origins(),
        allow_methods=["*"],
        allow_headers=["*"],
    )
    app.add_exception_handler(OpenAIError, erro_da_openai)

    for router in _ROUTERS_DO_ESCRITORIO:
        app.include_router(router)
    for especialidade, router in _ROUTERS_DE_AGENTE.items():
        if especialidade in ligados:
            app.include_router(router)

    @app.get("/health", tags=["infra"])
    def health():
        return {"status": "ok"}

    return app


app = criar_app()
