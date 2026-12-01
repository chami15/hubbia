"""Proposta da Agenda: o payload que o LLM devolveu é validado ANTES de virar ação pendente, e o cartão de confirmação
sai dele (produto de teste, feedback da 1ª rodada: docs/produto-comercial.md).

Por quê: o que o Google Calendar executa é o payload (título, horários, evento_id); a frase do LLM
(`acoes_pendentes.descricao`) é só prosa e nada conferia se as duas batiam. O chefe confirmava a frase e o Google recebia
outra coisa. Agora:
  * payload incompleto ou inválido para o tipo de ação -> `PropostaInvalida`, a proposta NÃO vira ação pendente;
  * horário sem fuso ganha o fuso padrão (`timezone_padrao`) aqui, uma vez: o cartão mostra exatamente o que vai ser
    executado (o Google recusa horário sem fuso, então deixar passar só adiava o erro para depois do "confirmar");
  * mover/cancelar: o título e o horário atuais vêm do PRÓPRIO evento no Google (leitura, sem LLM), guardados em
    `evento_atual`. O que o LLM tenha escrito com essa chave é descartado. `evento_id` que não existe = proposta inválida;
  * só os campos conhecidos de cada tipo seguem para o banco (o resto do dict do LLM é jogado fora).

Funções puras salvo `validar`, que lê o evento no Google para mover/cancelar (o `obter_evento` é injetável nos testes).
"""
from datetime import datetime
from zoneinfo import ZoneInfo

from config import settings

TIPOS = ("criar_evento", "mover_evento", "cancelar_evento")
_TITULO_MAX = 200
# um compromisso de agenda com mais que isso é quase certamente data errada (ano trocado, dia trocado)
_DURACAO_MAX_HORAS = 24


class PropostaInvalida(ValueError):
    """O payload do LLM não dá para executar. A mensagem vai para o chefe (e para o log)."""


def _texto(payload: dict, campo: str, rotulo: str) -> str:
    valor = payload.get(campo)
    if not isinstance(valor, str) or not valor.strip():
        raise PropostaInvalida(f"faltou {rotulo}")
    return valor.strip()


def _horario(payload: dict, campo: str, rotulo: str) -> datetime:
    texto = _texto(payload, campo, rotulo)
    try:
        momento = datetime.fromisoformat(texto)
    except ValueError:
        raise PropostaInvalida(f"{rotulo} não é uma data e hora válida ({texto!r})") from None
    if momento.tzinfo is None:
        momento = momento.replace(tzinfo=ZoneInfo(settings.timezone_padrao))
    return momento


def _intervalo(payload: dict, campo_inicio: str, campo_fim: str) -> tuple[str, str]:
    inicio = _horario(payload, campo_inicio, "o horário de início")
    fim = _horario(payload, campo_fim, "o horário de fim")
    if fim <= inicio:
        raise PropostaInvalida("o fim é antes (ou igual) ao início")
    if (fim - inicio).total_seconds() > _DURACAO_MAX_HORAS * 3600:
        raise PropostaInvalida(f"o compromisso duraria mais de {_DURACAO_MAX_HORAS} horas")
    return inicio.isoformat(), fim.isoformat()


def _evento_atual(evento_id: str, obter_evento) -> dict:
    try:
        bruto = obter_evento(evento_id)
    except Exception as exc:
        raise PropostaInvalida(f"não achei o evento a alterar na agenda ({exc})") from None
    if not bruto or bruto.get("status") == "cancelled":
        raise PropostaInvalida("o evento a alterar não existe mais na agenda")
    inicio = bruto.get("start", {})
    fim = bruto.get("end", {})
    return {
        "titulo": bruto.get("summary") or "(sem título)",
        "inicio_iso": inicio.get("dateTime") or inicio.get("date"),
        "fim_iso": fim.get("dateTime") or fim.get("date"),
    }


def validar(acao: str | None, payload: dict | None, obter_evento) -> dict:
    """Payload limpo e normalizado, pronto para gravar e executar. Levanta `PropostaInvalida` com o motivo."""
    if acao not in TIPOS:
        raise PropostaInvalida(f"tipo de ação desconhecido ({acao!r})")
    if not isinstance(payload, dict):
        raise PropostaInvalida("a proposta veio sem os dados do evento")

    if acao == "criar_evento":
        titulo = _texto(payload, "titulo", "o título")[:_TITULO_MAX]
        inicio, fim = _intervalo(payload, "inicio_iso", "fim_iso")
        limpo = {"titulo": titulo, "inicio_iso": inicio, "fim_iso": fim}
        descricao = payload.get("descricao")
        if isinstance(descricao, str) and descricao.strip():
            limpo["descricao"] = descricao.strip()[:1000]
        return limpo

    evento_id = _texto(payload, "evento_id", "qual evento alterar (evento_id)")
    limpo = {"evento_id": evento_id}
    if acao == "mover_evento":
        limpo["novo_inicio_iso"], limpo["novo_fim_iso"] = _intervalo(payload, "novo_inicio_iso", "novo_fim_iso")
    limpo["evento_atual"] = _evento_atual(evento_id, obter_evento)
    return limpo


def cartao(acao: str, payload: dict) -> dict | None:
    """O que o cartão de confirmação mostra, tirado só do payload (a frase do LLM fica de fora). `None` quando o
    payload não é de proposta válida (ação antiga, de antes desta validação): a tela cai na frase e o backend recusa
    executar."""
    try:
        if acao == "criar_evento":
            return {"acao": "criar", "titulo": payload["titulo"], "inicio_iso": payload["inicio_iso"], "fim_iso": payload["fim_iso"]}
        atual = payload["evento_atual"]
        if acao == "mover_evento":
            return {
                "acao": "mover",
                "titulo": atual["titulo"],
                "inicio_iso": payload["novo_inicio_iso"],
                "fim_iso": payload["novo_fim_iso"],
                "de_inicio_iso": atual["inicio_iso"],
                "de_fim_iso": atual["fim_iso"],
            }
        if acao == "cancelar_evento":
            return {"acao": "cancelar", "titulo": atual["titulo"], "inicio_iso": atual["inicio_iso"], "fim_iso": atual["fim_iso"]}
    except (KeyError, TypeError):
        return None
    return None
