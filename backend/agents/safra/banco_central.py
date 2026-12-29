"""Cliente do CDI na API pública do Banco Central (SGS, série 12: CDI em % ao dia). Só leitura, sem chave.

Regras (guardrail 3 do docs/safra-desenho.md): tempo-limite curto, **nenhuma nova tentativa automática** (falhou,
o resolver usa o último valor guardado ou o CDI digitado) e no máximo uma busca por dia, garantida pelo resolver
(`resolvers/safra_carteira.py`), não aqui. Os testes simulam esta função: a rede da nuvem bloqueia a API.
"""
from datetime import date, datetime
from decimal import Decimal, InvalidOperation, localcontext

import requests
from utils.erros import TENTE_DE_NOVO, erro_de_provedor

URL = "https://api.bcb.gov.br/dados/serie/bcdata.sgs.12/dados/ultimos/1?formato=json"
TEMPO_LIMITE_S = 5


def anualizar(cdi_dia_pct: Decimal) -> Decimal:
    """CDI do dia (% ao dia) → % ao ano, base 252 dias úteis (é como o mercado fala "o CDI está em 14,9%")."""
    with localcontext() as ctx:
        ctx.prec = 34
        aa = ((Decimal(1) + cdi_dia_pct / 100) ** 252 - 1) * 100
    return aa.quantize(Decimal("0.001"))


def interpretar(corpo) -> tuple[Decimal, date]:
    """Lê a resposta da SGS (`[{"data": "26/11/2026", "valor": "0.055131"}]`). Formato estranho → ValueError."""
    try:
        item = corpo[-1]
        dia = datetime.strptime(item["data"], "%d/%m/%Y").date()
        aa = anualizar(Decimal(str(item["valor"]).replace(",", ".")))
    except (KeyError, IndexError, TypeError, ValueError, InvalidOperation) as exc:
        raise ValueError(f"Resposta do Banco Central fora do formato esperado: {exc}") from exc
    if not Decimal(0) < aa < Decimal(100):
        raise ValueError(f"CDI fora de qualquer faixa plausível: {aa}% ao ano.")
    return aa, dia


def buscar_cdi() -> tuple[Decimal, date]:
    """CDI ao ano (%) e a data dele. Qualquer falha (rede, HTTP, formato) vira RuntimeError com a causa."""
    try:
        resposta = requests.get(URL, timeout=TEMPO_LIMITE_S)
        resposta.raise_for_status()
        return interpretar(resposta.json())
    except (requests.RequestException, ValueError) as exc:
        raise erro_de_provedor(f"Não consegui buscar o CDI no Banco Central agora. {TENTE_DE_NOVO}", exc, "banco_central") from exc
