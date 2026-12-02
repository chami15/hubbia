"""HTTP fino do feedback (botão do app). Do escritório, não de um agente: sempre montado, inclusive no modo produto."""
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from resolvers import feedback as resolver

router = APIRouter(prefix="/feedback", tags=["feedback"])


class FeedbackInput(BaseModel):
    tipo: str
    # limites folgados aqui; a mensagem legível sai do resolver
    titulo: str = Field(..., max_length=500)
    descricao: str = Field("", max_length=20_000)
    painel: str | None = Field(None, max_length=40)
    versao_app: str | None = Field(None, max_length=80)


@router.post("", status_code=201)
def enviar(corpo: FeedbackInput):
    try:
        r = resolver.registrar(corpo.tipo, corpo.titulo, corpo.descricao, corpo.painel, corpo.versao_app)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))
    return {"id": r["id"], "recebido": True}
