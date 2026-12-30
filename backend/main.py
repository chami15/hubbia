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

from routers import agenda, agentes, feedback, financeiro, infra, interacao, mensagens, norte, pauta, publico, relogio, safra, saude, tick
from config import settings
from utils import agentes_ativos, orcamento
from agents._shared.execucoes import expurgar_se_preciso
from utils.connection import close_pool
from utils.erros import ErroDeProvedor, erro_de_ia


@asynccontextmanager
async def lifespan(app: FastAPI):
    expurgar_se_preciso()  # retenção do texto das chamadas de LLM (issue #34); nunca impede o backend de subir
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
async def erro_da_openai(request: Request, exc: OpenAIError) -> JSONResponse:
    # Erro da OpenAI que escapou de um agente (ex.: sem chave, sai ao criar o modelo). O texto cru e o caminho do .env
    # iam para a tela (issue #40): agora só o log os guarda, e a tela recebe a frase limpa com 502 (falha de fora).
    erro = erro_de_ia("usar a IA", exc, f"{request.method} {request.url.path}")
    return JSONResponse(status_code=502, content={"detail": str(erro)})


async def erro_de_provedor_solto(_request: Request, exc: ErroDeProvedor) -> JSONResponse:
    """Rota que não trata RuntimeError (virava 500 sem detalhe): a falha de provedor chega com a frase limpa."""
    return JSONResponse(status_code=502, content={"detail": str(exc)})


def criar_app() -> FastAPI:
    """Monta o app a partir do `settings` do momento. Função (e não só o `app` do módulo) para os testes montarem
    um app no modo produto sem reimportar nada."""
    if settings.modo_publico:
        return _criar_app_publico()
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
    app.add_exception_handler(ErroDeProvedor, erro_de_provedor_solto)

    for router in _ROUTERS_DO_ESCRITORIO:
        app.include_router(router)
    for especialidade, router in _ROUTERS_DE_AGENTE.items():
        if especialidade in ligados:
            app.include_router(router)

    @app.get("/health", tags=["infra"])
    def health():
        return {"status": "ok"}

    return app


def _criar_app_publico() -> FastAPI:
    """Backend do site público: só lista de espera e demo, mais o health. Nenhuma rota do escritório (nem tick, nem
    agentes): quem chega pela internet sem senha não alcança nada além disto. Mesma origem do site (hubbia.ia.br/api),
    então sem CORS."""
    if not settings.publico_segredo:
        raise RuntimeError("MODO_PUBLICO sem PUBLICO_SEGREDO: o limite de uso precisa dele para embaralhar o IP.")
    app = FastAPI(title="hubbia, site público", version="0.1.0", lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)
    app.add_exception_handler(OpenAIError, erro_da_openai)
    app.add_exception_handler(ErroDeProvedor, erro_de_provedor_solto)
    app.include_router(publico.router)

    @app.get("/health", tags=["infra"])
    def health():
        return {"status": "ok"}

    return app


app = criar_app()
