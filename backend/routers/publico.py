"""Rotas do site público (hubbia.ia.br/api/publico/...). Montadas SÓ no backend em MODO_PUBLICO (main.py): os
backends dos testadores não as expõem. O `detail` do erro é um código que o site traduz (resolvers/publico.py)."""
from typing import Literal

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field

from resolvers import publico

router = APIRouter(prefix="/publico", tags=["publico"])


class Inscricao(BaseModel):
    email: str = Field(..., max_length=320)
    idioma: Literal["pt", "en"] = "pt"
    consentimento: bool = False
    site: str = Field("", max_length=200)  # campo-armadilha: escondido na página, só robô preenche
    origem: str | None = None  # sem max_length de propósito: link torto não pode virar 422 (o resolver descarta)


class PedidoDemo(BaseModel):
    texto: str = Field(..., max_length=4000)  # o limite de verdade (600) é do resolver, com código traduzível
    idioma: Literal["pt", "en"] = "pt"
    site: str = Field("", max_length=200)


def ip_do_visitante(request: Request) -> str:
    """O Traefik da VPS põe o IP de quem chamou no fim do X-Forwarded-For. O último valor é o que ele escreveu; os da
    frente vieram do cliente e podem ser inventados (por isso não o primeiro)."""
    encaminhado = request.headers.get("x-forwarded-for", "")
    if encaminhado.strip():
        return encaminhado.split(",")[-1].strip()
    return request.client.host if request.client else "desconhecido"


@router.post("/lista-espera", status_code=201)
def entrar_na_lista(corpo: Inscricao, request: Request):
    try:
        publico.inscrever(corpo.email, corpo.idioma, corpo.consentimento, corpo.site, ip_do_visitante(request), corpo.origem)
    except publico.ErroPublico as exc:
        raise HTTPException(exc.status, exc.codigo) from exc
    return {"ok": True}


@router.post("/demo")
async def testar_a_pauta(corpo: PedidoDemo, request: Request):
    try:
        return {"resultado": await publico.demo(corpo.texto, corpo.idioma, corpo.site, ip_do_visitante(request))}
    except publico.ErroPublico as exc:
        raise HTTPException(exc.status, exc.codigo) from exc
