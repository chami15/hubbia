"""HTTP fino do domínio Financeiro: upload de extrato, dashboard (ao vivo) e
relatório mensal (narrativa persistida).

Upload nunca gera o relatório sozinho — é uma ação separada e deliberada
(POST /financeiro/relatorio/gerar), pra nunca disparar custo de LLM sem uma
decisão explícita.
"""
from datetime import date
from typing import Literal

from fastapi import APIRouter, File, HTTPException, Query, UploadFile

from resolvers import financeiro as resolver

router = APIRouter(prefix="/financeiro", tags=["financeiro"])

# Extrato real (Itaú/Nubank) tem KBs ou poucos MB; 8MB é o mesmo teto do
# upload de foto da Saúde e sobra folgado. Sem teto, um arquivo gigante é
# lido inteiro pra memória antes de qualquer rejeição (issue #16).
_TAMANHO_MAX_EXTRATO_BYTES = 8 * 1024 * 1024  # 8MB
_TAMANHO_CHUNK_BYTES = 1024 * 1024  # 1MB por leitura


def _primeiro_dia_do_mes(mes: str) -> date:
    """`mes` no formato 'YYYY-MM'."""
    try:
        ano, numero_mes = mes.split("-")
        return date(int(ano), int(numero_mes), 1)
    except (ValueError, AttributeError):
        raise HTTPException(status_code=422, detail="Parâmetro 'mes' precisa ser 'YYYY-MM'.")


async def _ler_extrato_com_limite(arquivo: UploadFile) -> bytes:
    """Lê o upload em chunks e rejeita com 422 ao passar do teto, sem
    materializar o arquivo inteiro em memória. Não confia em
    `arquivo.size` (pode vir None conforme o cliente): a garantia é
    contar os bytes enquanto lê."""
    partes: list[bytes] = []
    total = 0
    while True:
        chunk = await arquivo.read(_TAMANHO_CHUNK_BYTES)
        if not chunk:
            break
        total += len(chunk)
        if total > _TAMANHO_MAX_EXTRATO_BYTES:
            raise HTTPException(status_code=422, detail="Extrato grande demais (máximo 8MB).")
        partes.append(chunk)
    return b"".join(partes)


@router.post("/extrato")
async def importar_extrato(
    banco: Literal["itau", "nubank"],
    arquivo: UploadFile = File(...),
):
    # bytes crus — cada parser decide como interpretar (CSV decodifica
    # texto, PDF abre os bytes direto), o router não assume formato.
    conteudo_bytes = await _ler_extrato_com_limite(arquivo)
    return resolver.importar_extrato(banco, arquivo.filename, conteudo_bytes)


@router.get("/dashboard")
def obter_dashboard(mes: str = Query(..., description="Mês no formato YYYY-MM")):
    return resolver.obter_dashboard(_primeiro_dia_do_mes(mes))


@router.get("/relatorio")
def obter_relatorio(mes: str = Query(..., description="Mês no formato YYYY-MM")):
    relatorio = resolver.obter_relatorio(_primeiro_dia_do_mes(mes))
    if relatorio is None:
        raise HTTPException(status_code=404, detail="Relatório ainda não gerado para esse mês.")
    return relatorio


@router.post("/relatorio/gerar")
async def gerar_relatorio(mes: str = Query(..., description="Mês no formato YYYY-MM")):
    return await resolver.gerar_relatorio(_primeiro_dia_do_mes(mes))
