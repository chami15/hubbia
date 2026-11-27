"""Safra, S2: o CDI em uso e a carteira (rendimento líquido das caixinhas) e a calculadora à vista x parcelado.

O CDI vem do Banco Central no máximo uma vez por dia (contando as tentativas que falharam: migration 021). Ordem do
que vale: o do Banco Central recente → o digitado pelo chefe → o do Banco Central antigo (avisando a data) → nenhum
(e aí a conta não sai: "não dá para dizer" em vez de chutar, guardrail 2). Desenho: docs/safra-desenho.md.
"""
from datetime import date, timedelta
from decimal import Decimal

from agents.safra import banco_central
from resolvers import safra
from resolvers import safra_calculo as calculo
from resolvers.safra_calculo import pct, reais
from utils.query_executor import executar_query

# Até quantos dias o CDI do Banco Central ainda conta como "atual": fim de semana e feriado prolongado sem dado novo
# não devem virar aviso.
_CDI_RECENTE_DIAS = 7


def cdi_atual(hoje: date | None = None) -> dict:
    hoje = hoje or safra._hoje()
    cfg = safra.obter_config()
    if cfg["cdi_bc_tentativa_em"] != hoje:
        executar_query("safra:marcar_tentativa_cdi", returning=True, params=(hoje,))
        try:
            aa, dia = banco_central.buscar_cdi()
            executar_query("safra:salvar_cdi_bc", returning=True, params=(aa, dia))
            cfg = safra.obter_config()
        except RuntimeError:
            pass  # sem nova tentativa (guardrail 3): vale o guardado ou o digitado, logo abaixo
    bc, bc_em, manual = cfg["cdi_bc_aa"], cfg["cdi_bc_em"], cfg["cdi_manual_aa"]
    if bc is not None and bc_em is not None and hoje - bc_em <= timedelta(days=_CDI_RECENTE_DIAS):
        return {"cdi_aa": bc, "fonte": "banco_central", "data": bc_em, "aviso": None}
    if manual is not None:
        return {"cdi_aa": manual, "fonte": "manual", "data": None, "aviso": None}
    if bc is not None:
        return {"cdi_aa": bc, "fonte": "banco_central_antigo", "data": bc_em,
                "aviso": f"CDI de {bc_em:%d/%m/%Y}: o Banco Central não respondeu desde então. Se mudou, digite o atual."}
    return {"cdi_aa": None, "fonte": None, "data": None,
            "aviso": "Sem CDI: o Banco Central não respondeu. Digite o CDI na configuração para as contas saírem."}


def _exigir_cdi(cdi: dict) -> Decimal:
    if cdi["cdi_aa"] is None:
        raise ValueError(cdi["aviso"])
    return cdi["cdi_aa"]


def carteira(hoje: date | None = None) -> dict:
    """As caixinhas ativas com o rendimento líquido (mês, 6 meses, ano) e quanto cada uma renderia a mais na melhor."""
    cdi = cdi_atual(hoje)
    caixinhas = safra.listar_caixinhas()
    if cdi["cdi_aa"] is None or not caixinhas:
        return {"cdi": cdi, "caixinhas": [{**c, "rendimento": None, "a_mais_na_melhor": None} for c in caixinhas]}
    melhor = max(caixinhas, key=lambda c: c["percentual_cdi"])
    saida = []
    for c in caixinhas:
        proj = calculo.projetar_caixinha(c["saldo"], cdi["cdi_aa"], c["percentual_cdi"])
        a_mais = None
        if c["percentual_cdi"] < melhor["percentual_cdi"]:
            na_melhor = calculo.projetar_caixinha(c["saldo"], cdi["cdi_aa"], melhor["percentual_cdi"])
            a_mais = {"caixinha": melhor["nome"], "por_mes": na_melhor["mes"]["liquido"] - proj["mes"]["liquido"]}
        saida.append({**c, "rendimento": proj, "a_mais_na_melhor": a_mais})
    return {"cdi": cdi, "caixinhas": saida}


def _caixinha_da_conta(caixinha_id: int | None) -> dict:
    """A caixinha escolhida, ou a de maior rendimento (é onde o dinheiro da compra ficaria rendendo)."""
    if caixinha_id is not None:
        c = safra._um("buscar_caixinha", caixinha_id, "Caixinha")
        if not c["ativa"]:
            raise ValueError("Essa caixinha foi desligada: escolha outra.")
        return c
    ativas = safra.listar_caixinhas()
    if not ativas:
        raise ValueError("Cadastre ao menos uma caixinha: é pelo rendimento dela que a conta compara.")
    return max(ativas, key=lambda c: c["percentual_cdi"])


def frase_da_comparacao(r: calculo.Comparacao, caixinha: str) -> str:
    """O veredito em uma frase, com os números (modelo de frase, sem LLM)."""
    if r.vencedor == "empate":
        return f"Dá na mesma: pagar à vista ou deixar {reais(r.valor_presente)} rendendo na caixinha {caixinha} para as parcelas."
    if r.vencedor == "parcelado":
        return (f"Parcelado ganha: basta deixar {reais(r.valor_presente)} na caixinha {caixinha} para pagar as parcelas, "
                f"{reais(r.vantagem)} a menos que os {reais(r.avista)} à vista.")
    return (f"À vista ganha: {reais(r.vantagem)} a menos do que deixar {reais(r.valor_presente)} na caixinha {caixinha} para as parcelas. "
            f"O desconto empata a partir de {pct(r.desconto_empate_pct)}.")


def comparar(valor_avista: Decimal, parcelas: int, valor_parcela: Decimal, caixinha_id: int | None = None,
             hoje: date | None = None) -> dict:
    """R1 sozinha (a S4 junta com limite, teto e natureza da compra)."""
    if not 1 <= parcelas <= 24:
        raise ValueError("Número de parcelas precisa ser de 1 a 24.")
    avista = safra._dinheiro(valor_avista, "Valor à vista")
    parcela = safra._dinheiro(valor_parcela, "Valor da parcela")
    caixinha = _caixinha_da_conta(caixinha_id)
    cdi = cdi_atual(hoje)
    r = calculo.comparar_avista_parcelado(avista, parcelas, parcela, _exigir_cdi(cdi), caixinha["percentual_cdi"])
    return {
        "vencedor": r.vencedor, "avista": r.avista, "total_parcelado": r.total_parcelado,
        "valor_presente": r.valor_presente, "vantagem": r.vantagem, "desconto_empate_pct": r.desconto_empate_pct,
        "caixinha": {"id": caixinha["id"], "nome": caixinha["nome"], "percentual_cdi": caixinha["percentual_cdi"]},
        "cdi": cdi, "frase": frase_da_comparacao(r, caixinha["nome"]),
    }
