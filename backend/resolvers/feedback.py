"""Feedback do testador: o botão do app grava aqui. Sem LLM, sem nada da Pauta.

O contexto que vai junto é só técnico: qual painel estava aberto e a versão do app (a data/hora é a do servidor).
`painel` vem do navegador, então é conferido contra a lista abaixo: qualquer outra coisa vira nulo, para nenhum texto
livre entrar por esse campo. Erros: ValueError -> 422."""
import re

from utils.query_executor import executar_query

TIPOS = ("bug", "sugestao", "aviso", "outro")
TITULO_MAX = 120
DESCRICAO_MAX = 5000
# ids de painel do frontend (Escritorio.tsx): agentes, prédio, mensagens, configurações, sala de máquinas, elevador
PAINEIS = {"pauta", "safra", "cifra", "agenda", "vita", "norte", "predio", "mensagens", "configuracoes", "maquinas", "elevador"}
_VERSAO = re.compile(r"^[\w.+-]{1,40}$")


def registrar(tipo: str, titulo: str, descricao: str | None, painel: str | None, versao_app: str | None) -> dict:
    if tipo not in TIPOS:
        raise ValueError(f"Tipo de feedback desconhecido: {tipo!r}.")
    titulo = " ".join((titulo or "").split())  # uma linha só: quebra de linha vira espaço
    if not titulo:
        raise ValueError("Escreva um título.")
    if len(titulo) > TITULO_MAX:
        raise ValueError(f"O título pode ter no máximo {TITULO_MAX} caracteres.")
    descricao = (descricao or "").strip()
    if len(descricao) > DESCRICAO_MAX:
        raise ValueError(f"A descrição pode ter no máximo {DESCRICAO_MAX} caracteres.")
    painel = painel if painel in PAINEIS else None
    versao_app = versao_app if versao_app and _VERSAO.match(versao_app) else None
    return executar_query("feedbacks:inserir", returning=True, params=(tipo, titulo, descricao, painel, versao_app))[0]


def listar_novos() -> list[dict]:
    return executar_query("feedbacks:listar_novos")


def marcar_lidos(ids: list[int]) -> int:
    return executar_query("feedbacks:marcar_lidos", commit=True, params=(ids,)) if ids else 0
