"""Safra, S4: "posso comprar?" e "posso tirar?". Junta o cadastro, o CDI, o teto e o plano e chama as decisões puras
(`safra_decisao.py`). Guarda cada pergunta com a resposta daquele dia e o que o chefe decidiu. Sem LLM.

Erros: LookupError -> 404; ValueError -> 422; ConflitoDeEstado -> 409 (decidir duas vezes a mesma pergunta).
Desenho: docs/safra-desenho.md (R1, R4, R7).
"""
import json
from datetime import date
from decimal import Decimal

from resolvers import safra, safra_carteira, safra_cifra, safra_decisao, safra_regras
from utils.query_executor import executar_query
from utils.transacao import em_transacao

_HISTORICO = 30


class ConflitoDeEstado(Exception):
    """Já decidida: uma pergunta tem uma decisão só (senão a compra viraria dois compromissos)."""


def _json(obj) -> str:
    return json.dumps(obj, default=str, ensure_ascii=False)


def _cartao(cartao_id: int | None) -> dict | None:
    if cartao_id is not None:
        c = safra._um("buscar_cartao", cartao_id, "Cartão")
        if not c["ativo"]:
            raise ValueError("Esse cartão foi desligado: escolha outro.")
        return c
    ativos = safra.listar_cartoes()
    return ativos[0] if ativos else None


def _teto(cartao: dict | None, cfg: dict, hoje: date) -> tuple[Decimal | None, str | None]:
    """O teto definido manda; sem ele, o ideal (com a conta). Devolve o teto e de onde veio."""
    if cartao and cartao["teto_fatura"] is not None:
        return cartao["teto_fatura"], "definido"
    medias = safra_cifra.medias(hoje)
    ideal = safra_regras.teto_ideal(cfg["renda_manual"], medias.renda, medias.gastos_fora_do_cartao, cfg["investimento_min_pct"])
    return ideal.valor, ("ideal" if ideal.valor is not None else None)


def simular(descricao: str, valor_total, natureza: str | None = None, valor_avista=None, parcelas_sem_juros: int = 1,
            meses_proveito: int | None = None, data_evento: date | None = None, cartao_id: int | None = None,
            caixinha_id: int | None = None, hoje: date | None = None) -> dict:
    hoje = hoje or safra._hoje()
    descricao = safra._texto(descricao, "Descrição")
    natureza = natureza or safra_decisao.sugerir_natureza(descricao)
    if natureza is None:
        raise ValueError("Diga que tipo de compra é (consumo na hora, lazer, dura pouco, durável ou com data).")
    total = safra._dinheiro(valor_total, "Valor")
    avista = total if valor_avista is None else safra._dinheiro(valor_avista, "Valor à vista")
    if not isinstance(parcelas_sem_juros, int) or not 1 <= parcelas_sem_juros <= 24:
        raise ValueError("Parcelas sem juros precisa ser de 1 a 24.")
    if meses_proveito is not None and not 0 <= meses_proveito <= 120:
        raise ValueError("Meses de proveito precisa ser de 0 a 120.")
    if natureza == "evento" and (data_evento is None or data_evento <= hoje):
        raise ValueError("Compra para um evento precisa da data dele, no futuro.")
    if natureza != "evento":
        data_evento = None

    cfg = safra.obter_config()
    cartao = _cartao(cartao_id)
    teto, fonte_teto = _teto(cartao, cfg, hoje)
    compromissos = safra.listar_compromissos(cartao["id"], incluir_encerrados=True, mes=hoje) if cartao else []
    caixinha = None
    try:
        caixinha = safra_carteira._caixinha_da_conta(caixinha_id)
    except ValueError:
        if caixinha_id is not None:
            raise  # escolheu uma caixinha desligada: avisa; sem caixinha nenhuma, só não compara o desconto
    cdi = safra_carteira.cdi_atual(hoje) if caixinha else None

    resultado = safra_decisao.melhor_forma(
        descricao=descricao, natureza=natureza, valor_total=total, valor_avista=avista,
        parcelas_sem_juros=parcelas_sem_juros, meses_proveito=meses_proveito, data_evento=data_evento, hoje=hoje,
        compromissos=compromissos, limite=cartao["limite"] if cartao else None, teto=teto,
        peso_max_pct=cfg["peso_max_parcela_pct"], cdi_aa=cdi["cdi_aa"] if cdi else None,
        percentual_cdi=caixinha["percentual_cdi"] if caixinha else None, caixinha_nome=caixinha["nome"] if caixinha else None,
    )
    if valor_avista is not None and avista < total and (cdi is None or cdi["cdi_aa"] is None):
        resultado["motivos"].append("Sem CDI ou caixinha: não deu para comparar o desconto à vista com o rendimento.")
    resultado.update({"natureza": natureza, "teto": teto, "fonte_teto": fonte_teto, "cdi": cdi})
    novo = executar_query("safra:inserir_simulacao", returning=True, params=(
        descricao, natureza, total, avista, parcelas_sem_juros, meses_proveito, data_evento,
        cartao["id"] if cartao else None, caixinha["id"] if caixinha else None, _json(resultado)))
    return obter_simulacao(novo[0]["id"])


def obter_simulacao(simulacao_id: int) -> dict:
    return safra._um("buscar_simulacao", simulacao_id, "Simulação")


def listar_simulacoes() -> list[dict]:
    return executar_query("safra:listar_simulacoes", params=(_HISTORICO,))


def decidir_simulacao(simulacao_id: int, decisao: str, parcelas: int | None = None) -> dict:
    """'credito' vira compromisso no cartão da simulação (com as parcelas escolhidas, ou as do veredito); 'pix' e
    'desisti' só registram. Uma decisão por simulação."""
    if decisao not in ("credito", "pix", "desisti"):
        raise ValueError("Decisão precisa ser: credito, pix ou desisti.")
    s = obter_simulacao(simulacao_id)
    if s["decisao"] is not None:
        raise ConflitoDeEstado("Essa compra já foi decidida.")
    if decisao == "credito":
        if s["cartao_id"] is None:
            raise ValueError("Simulação sem cartão: cadastre o cartão e simule de novo para lançar no crédito.")
        if parcelas is None:  # `is None`, não `or`: 0 é erro, não "use o padrão"
            parcelas = s["resultado"]["veredito"].get("parcelas") or 1
        if not isinstance(parcelas, int) or not 1 <= parcelas <= s["parcelas_sem_juros"]:
            raise ValueError(f"Parcelas precisa ser de 1 a {s['parcelas_sem_juros']} (as sem juros da loja).")
    else:
        parcelas = None
    # decisão e compromisso juntos (tudo ou nada): se o compromisso falhasse depois da decisão gravada, a compra
    # ficava "decidida" fora da fatura e sem como decidir de novo (regressão em test_safra_decisao.py)
    with em_transacao() as q:
        if not q("safra:decidir_simulacao", (decisao, parcelas, simulacao_id)):
            raise ConflitoDeEstado("Essa compra já foi decidida.")
        if decisao == "credito":
            valor_parcela = (s["valor_total"] / parcelas).quantize(Decimal("0.01"), rounding="ROUND_UP")
            # "comprei" é agora: a primeira parcela cai na fatura do mês que vem a partir da DECISÃO (decidir semanas
            # depois da simulação é comprar semanas depois)
            primeiro = safra_regras.soma_mes(safra._hoje(), 1)
            q("safra:inserir_compromisso_da_simulacao", (s["cartao_id"], s["descricao"], valor_parcela, primeiro, parcelas, simulacao_id))
    return obter_simulacao(simulacao_id)


# ---------------------------------------------------------------------------- posso tirar?

def pedir_retirada(valor, para_que: str, motivo: str, aporte_recente: bool = False, hoje: date | None = None) -> dict:
    hoje = hoje or safra._hoje()
    valor = safra._dinheiro(valor, "Valor")
    para_que = safra._texto(para_que, "Para quê")
    cfg = safra.obter_config()
    medias = safra_cifra.medias(hoje)
    renda = cfg["renda_manual"] if cfg["renda_manual"] is not None else medias.renda
    aporte = (renda * cfg["investimento_min_pct"] / 100).quantize(Decimal("0.01")) if renda else None
    # emergência não usa o CDI: não vai à rede à toa
    cdi_aa = None if motivo in safra_decisao.EMERGENCIAS else safra_carteira.cdi_atual(hoje)["cdi_aa"]
    resultado = safra_decisao.analisar_retirada(valor=valor, motivo=motivo, aporte_recente=aporte_recente,
                                                caixinhas=safra.listar_caixinhas(), aporte_mensal=aporte, cdi_aa=cdi_aa)
    novo = executar_query("safra:inserir_retirada", returning=True, params=(valor, para_que, motivo, aporte_recente, _json(resultado)))
    return safra._um("buscar_retirada", novo[0]["id"], "Pedido de retirada")


def listar_retiradas() -> list[dict]:
    return executar_query("safra:listar_retiradas", params=(_HISTORICO,))


def decidir_retirada(retirada_id: int, decisao: str) -> dict:
    """Só registro: o Safra nunca mexe no dinheiro nem no saldo (o chefe atualiza a caixinha à mão)."""
    if decisao not in ("retirei", "parcelei", "esperei", "desisti"):
        raise ValueError("Decisão precisa ser: retirei, parcelei, esperei ou desisti.")
    r = safra._um("buscar_retirada", retirada_id, "Pedido de retirada")
    if r["decisao"] is not None or not executar_query("safra:decidir_retirada", returning=True, params=(decisao, retirada_id)):
        raise ConflitoDeEstado("Esse pedido já foi decidido.")
    return safra._um("buscar_retirada", retirada_id, "Pedido de retirada")
