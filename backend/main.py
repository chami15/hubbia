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

from routers import agenda, agentes, financeiro, infra, interacao, mensagens, norte, pauta, relogio, safra, saude, tick
from agents._shared.execucoes import expurgar_se_preciso
from utils.connection import close_pool
from utils.erros import ErroDeProvedor, erro_de_ia


@asynccontextmanager
async def lifespan(app: FastAPI):
    expurgar_se_preciso()  # retenção do texto das chamadas de LLM (issue #34); nunca impede o backend de subir
    yield
    close_pool()


app = FastAPI(title="Hub de Agentes — Backend", version="0.2.0", lifespan=lifespan)

# Libera o front local (Vite) a consumir a API durante o desenvolvimento.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:3000"],
    allow_methods=["*"],
    allow_headers=["*"],
)



# Erro da OpenAI que escapa dos agentes (o caso real: sem OPENAI_API_KEY, o erro sai ao CRIAR o modelo, antes do try
# de cada um). Sem isto virava 500 cru, que o navegador mostra como "não consegui falar com o servidor". Um tratador só,
# para todas as rotas, em vez de mexer nos dez lugares que criam modelo (regressão em tests/test_execucoes.py).
@app.exception_handler(OpenAIError)
async def erro_da_openai(request: Request, exc: OpenAIError) -> JSONResponse:
    # Erro da OpenAI que escapou de um agente (ex.: sem chave, sai ao criar o modelo). O texto cru e o caminho do .env
    # iam para a tela (issue #40): agora só o log os guarda, e a tela recebe a frase limpa com 502 (falha de fora).
    erro = erro_de_ia("usar a IA", exc, f"{request.method} {request.url.path}")
    return JSONResponse(status_code=502, content={"detail": str(erro)})


@app.exception_handler(ErroDeProvedor)
async def erro_de_provedor_solto(_request: Request, exc: ErroDeProvedor) -> JSONResponse:
    """Rota que não trata RuntimeError (virava 500 sem detalhe): a falha de provedor chega com a frase limpa."""
    return JSONResponse(status_code=502, content={"detail": str(exc)})


app.include_router(agentes.router)
app.include_router(mensagens.router)
app.include_router(financeiro.router)
app.include_router(agenda.router)
app.include_router(saude.router)
app.include_router(norte.router)
app.include_router(tick.router)
app.include_router(interacao.router)
app.include_router(infra.router)
app.include_router(relogio.router)
app.include_router(pauta.router)
app.include_router(safra.router)


@app.get("/health", tags=["infra"])
def health():
    return {"status": "ok"}
