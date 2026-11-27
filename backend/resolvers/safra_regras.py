"""Regras puras do Safra, S3: projeção das faturas (R2), teto ideal com o investimento mínimo (R3) e o plano com a
reserva primeiro (R6). Sem banco, sem rede, sem LLM: recebem dados, devolvem números com a conta à mostra.
Desenho: docs/safra-desenho.md. Testes: tests/test_safra_planejamento.py.
"""
import math
from dataclasses import dataclass
from datetime import date
from decimal import ROUND_HALF_UP, Decimal

from resolvers.safra_calculo import pct, reais

_CENTAVO = Decimal("0.01")
_CEM = Decimal(100)
MESES_PROJETADOS = 12
# abaixo disso de limite livre, o painel avisa
LIMITE_LIVRE_BAIXO_PCT = Decimal(20)


def _c(v: Decimal) -> Decimal:
    return v.quantize(_CENTAVO, rounding=ROUND_HALF_UP)


def soma_mes(d: date, n: int) -> date:
    m = d.month - 1 + n
    return date(d.year + m // 12, m % 12 + 1, 1)


def _parcelas_do_compromisso(c: dict) -> list[date]:
    """Meses em que o compromisso cai na fatura. Fixo: não tem fim (o chamador corta no horizonte)."""
    if c["tipo"] == "fixo":
        return []
    return [soma_mes(c["primeiro_mes"], k) for k in range(c["parcelas_total"])]


def projetar_faturas(compromissos: list[dict], inicio: date, limite: Decimal, teto: Decimal | None,
                     meses: int = MESES_PROJETADOS) -> list[dict]:
    """As próximas `meses` faturas, a partir de `inicio` (mês corrente), com o limite livre de cada mês.

    Limite: compra parcelada prende o valor de TODAS as parcelas que ainda faltam; vai soltando a cada fatura paga.
    O fixo só prende o limite no mês dele. Compromisso desligado (`ativo` False) não entra.
    """
    inicio = inicio.replace(day=1)
    ativos = [c for c in compromissos if c["ativo"]]
    saida = []
    for k in range(meses):
        mes = soma_mes(inicio, k)
        fatura = Decimal(0)
        preso = Decimal(0)
        itens = []
        for c in ativos:
            if c["tipo"] == "fixo":
                if c["primeiro_mes"] <= mes:
                    fatura += c["valor_parcela"]
                    preso += c["valor_parcela"]
                    itens.append({"descricao": c["descricao"], "valor": c["valor_parcela"], "parcela": None})
                continue
            parcelas = _parcelas_do_compromisso(c)
            faltam = [p for p in parcelas if p >= mes]
            preso += c["valor_parcela"] * len(faltam)
            if mes in parcelas:
                fatura += c["valor_parcela"]
                itens.append({"descricao": c["descricao"], "valor": c["valor_parcela"],
                              "parcela": f"{parcelas.index(mes) + 1}/{len(parcelas)}", "novo": bool(c.get("novo"))})
        saida.append({
            "mes": mes, "fatura": _c(fatura), "itens": itens,
            "acima_do_teto": teto is not None and fatura > teto,
            "limite_livre": _c(limite - preso),
        })
    return saida


@dataclass(frozen=True)
class TetoIdeal:
    valor: Decimal | None
    renda: Decimal | None
    fonte_renda: str | None  # 'manual' | 'cifra' | None
    gastos_fora_do_cartao: Decimal | None
    investimento_minimo: Decimal | None
    conta: str  # a conta em uma linha, para o painel mostrar "de onde saiu esse número"


def teto_ideal(renda_manual: Decimal | None, renda_cifra: Decimal | None, gastos_fora_do_cartao: Decimal | None,
               investimento_min_pct: Decimal) -> TetoIdeal:
    """Renda − gastos fora do cartão − investimento mínimo (R3). A renda digitada vale mais que a da Cifra (que pode
    contar transferência entre contas próprias como renda). Sem renda nenhuma: não chuta."""
    renda, fonte = (renda_manual, "manual") if renda_manual is not None else (renda_cifra, "cifra" if renda_cifra is not None else None)
    if renda is None:
        return TetoIdeal(None, None, None, gastos_fora_do_cartao, None,
                         "Sem renda: importe extratos na Cifra ou digite sua renda na configuração.")
    investir = _c(renda * investimento_min_pct / _CEM)
    gastos = gastos_fora_do_cartao or Decimal(0)
    valor = _c(renda - gastos - investir)
    conta = (f"renda {reais(renda)} − gastos fora do cartão {reais(gastos)} − investir {pct(investimento_min_pct)} "
             f"({reais(investir)}) = {reais(valor)}")
    if gastos_fora_do_cartao is None:
        conta += " (sem extrato na Cifra: os gastos fora do cartão não foram descontados)"
    if valor <= 0:
        # teto zero não é teto: viraria "toda parcela pesa mais que 15% de R$ 0,00", sem dizer por quê
        return TetoIdeal(None, renda, fonte, gastos_fora_do_cartao, investir,
                         conta + ": a renda não cobre os gastos fora do cartão e o investimento mínimo.")
    return TetoIdeal(valor, renda, fonte, gastos_fora_do_cartao, investir, conta)


def plano(renda: Decimal | None, investimento_min_pct: Decimal, reserva_meses: int, saldo_reserva: Decimal,
          saldo_investimentos: Decimal, objetivos: list[dict], hoje: date) -> dict:
    """R6: reserva de emergência (N × renda) primeiro; depois os objetivos, na ordem, enchidos pelo saldo das caixinhas
    de investimento (a primeira da fila enche antes da segunda). Prazo de cada um no ritmo do investimento mínimo.

    Não conta o rendimento no "em quantos meses": a estimativa fica um pouco pessimista, nunca otimista.
    """
    if renda is None:
        return {"reserva": None, "objetivos": [], "aporte_mensal": None,
                "aviso": "Sem renda: importe extratos na Cifra ou digite sua renda na configuração."}
    aporte = _c(renda * investimento_min_pct / _CEM)
    alvo = _c(renda * reserva_meses)
    falta_reserva = max(alvo - saldo_reserva, Decimal(0))
    meses_reserva = 0 if falta_reserva == 0 else (math.ceil(falta_reserva / aporte) if aporte > 0 else None)
    reserva = {
        "alvo": alvo, "saldo": _c(saldo_reserva), "falta": _c(falta_reserva), "completa": falta_reserva == 0,
        "meses_para_completar": meses_reserva,
        "conta": f"{reserva_meses} × renda de {reais(renda)} = {reais(alvo)}",
    }
    sobra = saldo_investimentos
    acumulado = Decimal(0)  # o que falta, somado, até este objetivo (para o "no ritmo atual")
    saida = []
    for o in objetivos:
        guardado = min(sobra, o["valor_alvo"])
        sobra -= guardado
        falta = o["valor_alvo"] - guardado
        acumulado += falta
        if aporte > 0 and meses_reserva is not None:
            meses_no_ritmo = meses_reserva + (math.ceil(acumulado / aporte) if acumulado > 0 else 0)
        else:
            meses_no_ritmo = None
        por_mes_no_prazo = None
        chega_no_prazo = None
        if o["prazo"] is not None:
            meses_ate = (o["prazo"].year - hoje.year) * 12 + o["prazo"].month - hoje.month
            if falta == 0:
                chega_no_prazo = True
            elif meses_ate > 0:
                por_mes_no_prazo = _c(falta / meses_ate)
                chega_no_prazo = meses_no_ritmo is not None and meses_no_ritmo <= meses_ate
            else:
                chega_no_prazo = False
        saida.append({
            "id": o["id"], "nome": o["nome"], "valor_alvo": o["valor_alvo"], "prazo": o["prazo"],
            "guardado": _c(guardado), "falta": _c(falta), "concluivel": falta == 0,
            "meses_no_ritmo": meses_no_ritmo, "por_mes_no_prazo": por_mes_no_prazo, "chega_no_prazo": chega_no_prazo,
        })
    return {"reserva": reserva, "objetivos": saida, "aporte_mensal": aporte, "aviso": None}


def avisos(faturas: list[dict], limite: Decimal | None, teto_definido: Decimal | None, ideal: TetoIdeal,
           reserva: dict | None, caixinhas: list[dict], hoje: date) -> list[str]:
    """Os avisos do painel (só no painel, decisão do chefe): calculados na leitura, nunca mandados no chat."""
    lista = []
    acima = [f for f in faturas if f["acima_do_teto"]]
    if acima:
        meses = ", ".join(f"{f['mes']:%m/%Y}" for f in acima[:3])
        lista.append(f"Fatura acima do teto em {len(acima)} mês(es): {meses}{'...' if len(acima) > 3 else ''}.")
    if limite and faturas:
        piores = min(f["limite_livre"] for f in faturas)
        if piores < limite * LIMITE_LIVRE_BAIXO_PCT / _CEM:
            lista.append(f"Limite livre baixo: chega a {reais(piores)} nos próximos meses.")
    if teto_definido is not None and ideal.valor is not None and teto_definido > ideal.valor:
        lista.append(f"Seu teto ({reais(teto_definido)}) passa do ideal ({reais(ideal.valor)}): assim sobra menos que o investimento mínimo.")
    if reserva is not None and not reserva["completa"]:
        lista.append(f"Reserva de emergência incompleta: faltam {reais(reserva['falta'])}. Os aportes vão para ela primeiro.")
    for c in caixinhas:
        if c["vencimento"] is not None and 0 <= (c["vencimento"] - hoje).days <= 30:
            lista.append(f"A caixinha {c['nome']} vence em {c['vencimento']:%d/%m/%Y}.")
    return lista
