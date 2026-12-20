"""Leitura de upload com teto de tamanho, compartilhada pelos routers.

Nasceu no extrato do Financeiro (issue #16) e virou módulo quando a foto
da Saúde apresentou o mesmo defeito (issue #27): ler o arquivo inteiro e
só depois conferir o teto não protege memória nenhuma.
"""
from fastapi import HTTPException, UploadFile

_TAMANHO_CHUNK_BYTES = 1024 * 1024  # 1MB por leitura


async def ler_upload_com_limite(arquivo: UploadFile, tamanho_maximo: int, mensagem: str) -> bytes:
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
        if total > tamanho_maximo:
            raise HTTPException(status_code=422, detail=mensagem)
        partes.append(chunk)
    return b"".join(partes)
