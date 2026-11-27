"""Safra, S3: junta o cadastro, a Cifra e as regras puras numa leitura só para o painel: as próximas 12 faturas, o
teto (definido e ideal), o plano (reserva e objetivos) e os avisos. Só lê. Desenho: docs/safra-desenho.md."""
from datetime import date
from decimal import Decimal

from resolvers import safra, safra_cifra, safra_regras


def _cartao(cartao_id: int | None) -> dict | None:
    if cartao_id is not None:
        return safra._um("buscar_cartao", cartao_id, "Cartão")
    ativos = safra.listar_cartoes()
    return ativos[0] if ativos else None


def _saldos() -> tuple[Decimal, Decimal, list[dict]]:
    caixinhas = safra.listar_caixinhas()
    reserva = sum((c["saldo"] for c in caixinhas if c["papel"] == "reserva"), Decimal(0))
    investido = sum((c["saldo"] for c in caixinhas if c["papel"] == "investimento"), Decimal(0))
    return reserva, investido, caixinhas


def planejamento(cartao_id: int | None = None, hoje: date | None = None) -> dict:
    hoje = hoje or safra._hoje()
    cfg = safra.obter_config()
    cifra = safra_cifra.medias(hoje)
    ideal = safra_regras.teto_ideal(cfg["renda_manual"], cifra.renda, cifra.gastos_fora_do_cartao, cfg["investimento_min_pct"])
    cartao = _cartao(cartao_id)
    faturas = []
    if cartao is not None:
        # todos os compromissos do cartão, inclusive os que ainda não começaram e os já terminados (a projeção corta)
        compromissos = safra.listar_compromissos(cartao["id"], incluir_encerrados=True, mes=hoje)
        faturas = safra_regras.projetar_faturas(compromissos, hoje, cartao["limite"], cartao["teto_fatura"])
    reserva, investido, caixinhas = _saldos()
    renda = ideal.renda
    plano = safra_regras.plano(renda, cfg["investimento_min_pct"], cfg["reserva_meses"], reserva, investido,
                               safra.listar_objetivos(), hoje)
    return {
        "cartao": cartao,
        "faturas": faturas,
        "teto": {"definido": cartao["teto_fatura"] if cartao else None, "ideal": ideal.valor, "conta": ideal.conta},
        "cifra": {"meses_com_dado": cifra.meses_com_dado, "renda": cifra.renda,
                  "gastos_fora_do_cartao": cifra.gastos_fora_do_cartao, "fatura_media": cifra.fatura},
        "renda": {"valor": renda, "fonte": ideal.fonte_renda},
        "plano": plano,
        "avisos": safra_regras.avisos(faturas, cartao["limite"] if cartao else None,
                                      cartao["teto_fatura"] if cartao else None, ideal, plano["reserva"], caixinhas, hoje),
    }
