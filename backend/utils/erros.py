"""Falha de serviço externo (OpenAI, GitHub): mensagem curta para a tela, detalhe cru só no log (issue #40).

O frontend mostra a `detail` da API ao usuário (RNF03). Antes, o texto inteiro do provedor ia junto: nome de modelo,
id de requisição, pedaço do corpo do GitHub, e o recado "confira a OPENAI_API_KEY no backend/.env", que não faz sentido
para um testador. Agora quem embrulha a falha usa `erro_de_provedor`: o log do servidor (docker logs) guarda o detalhe
para depurar, e a tela recebe uma frase em português dizendo o que fazer.

`ErroDeProvedor` é RuntimeError de propósito: os resolvers que desfazem estado em `except RuntimeError` (a Pauta marca
os textos como falhos) continuam pegando. Só o status HTTP muda: 502, porque o pedido estava certo e quem falhou foi o
serviço de fora (422 fica para pedido inválido).
"""
import logging

from fastapi import HTTPException

log = logging.getLogger("hubbia.provedor")

TENTE_DE_NOVO = "Tente de novo em instantes."


class ErroDeProvedor(RuntimeError):
    """`status`: o HTTP que o provedor devolveu, quando houver (o Norte trata 404 do GitHub como 'arquivo não existe')."""

    def __init__(self, mensagem: str, status: int | None = None):
        super().__init__(mensagem)
        self.status = status


def erro_de_provedor(mensagem: str, causa: object = None, contexto: str = "", status: int | None = None) -> ErroDeProvedor:
    """Registra a causa crua no log e devolve o erro com a mensagem limpa. Uso: `raise erro_de_provedor(...) from exc`."""
    log.warning("falha de provedor [%s]: %r", contexto or "?", causa)
    return ErroDeProvedor(mensagem, status=status)


def erro_de_ia(o_que: str, causa: object = None, contexto: str = "") -> ErroDeProvedor:
    return erro_de_provedor(f"Não consegui {o_que}: o serviço de IA não respondeu agora. {TENTE_DE_NOVO}", causa, contexto)


def saida_fora_do_formato(causa: object = None, contexto: str = "") -> ErroDeProvedor:
    return erro_de_provedor(f"A IA devolveu uma resposta fora do formato esperado. {TENTE_DE_NOVO}", causa, contexto)


def http_de_runtime(exc: Exception) -> HTTPException:
    """Para os routers: falha de provedor -> 502; outro RuntimeError (mensagem de domínio, já escrita para a tela) -> 422."""
    return HTTPException(status_code=502 if isinstance(exc, ErroDeProvedor) else 422, detail=str(exc))
