"""Safra, S3: o que o Safra lê da Cifra. Só leitura (contrato do docs/safra-desenho.md).

A Cifra importa o extrato da CONTA, não a fatura do cartão. Dele o Safra tira, por mês: a renda (entradas), os gastos
fora do cartão (saídas) e quanto foi pago de fatura. Dinheiro que só trocou de lugar (aplicar e resgatar caixinha)
não é renda nem gasto, e a fatura não entra nos "gastos fora do cartão" (senão o cartão contaria duas vezes).

A classificação é por palavra-chave (como o categorizador da Cifra), sem LLM. Limitação conhecida: transferência
entre contas do próprio chefe (Itaú ↔ Nubank) aparece como entrada num banco e saída no outro. Por isso a renda
digitada na configuração, quando existe, vale mais que a calculada aqui.
"""
from dataclasses import dataclass
from datetime import date
from decimal import Decimal

import re
import unicodedata

from utils.query_executor import executar_query

MESES_DE_HISTORICO = 3

# já normalizados (sem acento, minúsculas): ver `normalizar`
_FATURA = ("pagamento de fatura", "pagto fatura", "pag fatura", "fatura cartao", "fatura do cartao", "pagamento fatura")
_CAIXINHA = ("rdb", "cdb", "caixinha", "aplicacao", "resgate", "dinheiro guardado", "dinheiro resgatado", "investimento")


def normalizar(texto: str) -> str:
    # cópia de 4 linhas do `resolvers/pauta.normalizar` de propósito: o Safra não passa a depender do domínio da Pauta
    sem_acento = "".join(c for c in unicodedata.normalize("NFKD", texto) if not unicodedata.combining(c))
    return re.sub(r"[\W_]+", " ", sem_acento.lower()).strip()


def classificar(descricao: str, tipo: str) -> str:
    """'fatura' (pagamento da fatura), 'caixinha' (aplicar/resgatar: dinheiro que só trocou de lugar) ou 'normal'."""
    # palavra inteira (" cdb "), não pedaço: "Lacdbar Ltda" não é aplicação
    d = f" {normalizar(descricao)} "
    if tipo == "saida" and any(f" {p} " in d for p in _FATURA):
        return "fatura"
    if any(f" {p} " in d for p in _CAIXINHA):
        return "caixinha"
    return "normal"


@dataclass(frozen=True)
class Medias:
    meses_com_dado: int
    renda: Decimal | None
    gastos_fora_do_cartao: Decimal | None
    fatura: Decimal | None


def _soma_mes(d: date, n: int) -> date:
    m = d.month - 1 + n
    return date(d.year + m // 12, m % 12 + 1, 1)


def medias(hoje: date) -> Medias:
    """Médias mensais dos últimos 3 meses COMPLETOS (o mês corrente ainda está pela metade). Conta só os meses que têm
    algum lançamento: dois meses de extrato dão a média de dois, não a soma dividida por três."""
    fim = hoje.replace(day=1)
    inicio = _soma_mes(fim, -MESES_DE_HISTORICO)
    por_mes: dict[date, dict[str, Decimal]] = {}
    for t in executar_query("safra_cifra:lancamentos_do_periodo", params=(inicio, fim)):
        tipo = classificar(t["descricao"], t["tipo"])
        if tipo == "caixinha":
            continue  # antes de contar o mês: um mês só de aplicações não pode entrar no divisor da média
        mes = t["data"].replace(day=1)
        soma = por_mes.setdefault(mes, {"renda": Decimal(0), "gastos": Decimal(0), "fatura": Decimal(0)})
        if tipo == "fatura":
            soma["fatura"] += t["valor"]
        elif t["tipo"] == "entrada":
            soma["renda"] += t["valor"]
        else:
            soma["gastos"] += t["valor"]
    n = len(por_mes)
    if n == 0:
        return Medias(0, None, None, None)

    def media(chave: str) -> Decimal:
        return (sum((m[chave] for m in por_mes.values()), Decimal(0)) / n).quantize(Decimal("0.01"))

    return Medias(n, media("renda"), media("gastos"), media("fatura"))
