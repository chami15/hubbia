"""Decisões puras do Safra, S4: "posso comprar?" (R1 + R4) e "posso tirar?" (R7). Sem banco, sem rede, sem LLM.
Desenho: docs/safra-desenho.md. Testes: tests/test_safra_decisao.py.

Como sai o melhor parcelamento (correção do chefe de 2026-11-27: não existe parcela mínima):
  1. Proveito (teto de parcelas): nada fica na fatura depois de deixar de servir. Consumo na hora: só 1x.
     Evento com data: nenhuma parcela depois do mês do evento.
  2. Peso (piso de parcelas): a parcela nova pesa no máximo `peso_max_pct` do teto da fatura, e nenhuma fatura dos
     meses seguintes passa do teto nem o limite fica negativo.
  3. Entre os que passam: lazer e "dura pouco" ficam com o MENOR número (paga logo sem apertar); durável e evento,
     com o MAIOR (o dinheiro rende mais tempo e a fatura fica leve).
  4. Desconto à vista/pix: a R1 decide se o desconto ganha do parcelado escolhido.
"""
import math
from datetime import date
from decimal import ROUND_HALF_UP, Decimal

from resolvers import safra_calculo as calculo
from resolvers.safra_calculo import pct, reais
from resolvers.safra_cifra import normalizar
from resolvers.safra_regras import projetar_faturas, soma_mes

_CENTAVO = Decimal("0.01")
_CEM = Decimal(100)

NATUREZAS = ("consumo", "lazer", "dura_pouco", "duravel", "evento")
PROVEITO_PADRAO = {"consumo": 0, "lazer": 3, "dura_pouco": 6, "duravel": 24}
_PREFERE_MAIS_PARCELAS = {"duravel", "evento"}

# Pré-seleção da natureza pela descrição (o chefe confirma no formulário). Sem LLM: dicionário, como o da Cifra.
_PALAVRAS = {
    "consumo": ["ifood", "uber", "99", "rappi", "cinema", "mercado", "lanche", "restaurante", "padaria", "delivery", "bar", "pizza"],
    "evento": ["viagem", "passagem", "hotel", "hospedagem", "show", "festival", "ingresso", "airbnb", "intercambio"],
    "duravel": ["geladeira", "fogao", "maquina de lavar", "lava loucas", "microondas", "televisao", "tv", "notebook",
                "computador", "celular", "ps5", "playstation", "xbox", "console", "nintendo switch", "sofa", "cama",
                "colchao", "armario", "ar condicionado", "monitor", "cadeira"],
    "lazer": ["jogo", "game", "livro", "boardgame", "tabuleiro", "curso", "assinatura anual", "steam"],
    "dura_pouco": ["roupa", "camisa", "calca", "tenis", "sapato", "vestido", "fone", "perfume", "maquiagem"],
}


def sugerir_natureza(descricao: str) -> str | None:
    """A natureza mais provável pela descrição, ou None. Ordem importa: "jogo de PS5" é lazer (o jogo), não o console."""
    d = f" {normalizar(descricao)} "
    for natureza in ("consumo", "evento", "lazer", "duravel", "dura_pouco"):
        # plural simples também ("jogos", "roupas"): sem ele o chefe cai no "diga que tipo de compra é" à toa
        if any(f" {p} " in d or f" {p}s " in d for p in _PALAVRAS[natureza]):
            return natureza
    return None


def _c(v: Decimal) -> Decimal:
    return v.quantize(_CENTAVO, rounding=ROUND_HALF_UP)


def _parcelas_iguais(total: Decimal, n: int) -> Decimal:
    """Valor de cada parcela (a loja arredonda; aqui, para cima no centavo: nunca promete parcela menor que a real)."""
    return (total / n).quantize(_CENTAVO, rounding="ROUND_UP")


def max_parcelas_pelo_proveito(natureza: str, meses_proveito: int | None, data_evento: date | None, primeiro_mes: date) -> int:
    """Teto de parcelas pelo tempo que a compra serve. Evento: os meses da primeira fatura até o mês do evento."""
    if natureza == "consumo":
        return 1
    if natureza == "evento":
        if data_evento is None:
            raise ValueError("Evento precisa da data.")
        meses = (data_evento.year - primeiro_mes.year) * 12 + data_evento.month - primeiro_mes.month + 1
        return max(meses, 1)
    meses = PROVEITO_PADRAO[natureza] if meses_proveito is None else meses_proveito
    return max(meses, 1)


def melhor_forma(
    *, descricao: str, natureza: str, valor_total: Decimal, valor_avista: Decimal, parcelas_sem_juros: int,
    meses_proveito: int | None, data_evento: date | None, hoje: date, compromissos: list[dict],
    limite: Decimal | None, teto: Decimal | None, peso_max_pct: Decimal, cdi_aa: Decimal | None,
    percentual_cdi: Decimal | None, caixinha_nome: str | None,
) -> dict:
    """O veredito do "posso comprar?": forma (crédito ou pix), em quantas vezes, e por quê, com as alternativas
    descartadas e o motivo de cada uma (é o "abrir a conta" do painel)."""
    if natureza not in NATUREZAS:
        raise ValueError(f"Natureza precisa ser uma destas: {', '.join(NATUREZAS)}.")
    if valor_avista > valor_total:
        raise ValueError("O preço à vista não pode ser maior que o parcelado.")
    primeiro_mes = soma_mes(hoje, 1)  # aproximação: a compra de hoje cai na fatura do mês que vem
    max_proveito = max_parcelas_pelo_proveito(natureza, meses_proveito, data_evento, primeiro_mes)
    peso_max = _c(teto * peso_max_pct / _CEM) if teto is not None else None
    # +1: a parcela n cai no mês n (a primeira é o mês que vem); sem ele a última parcela ficava fora da conta
    horizonte = max(12, parcelas_sem_juros + 1)
    motivos: list[str] = []
    alternativas = []
    for n in range(1, parcelas_sem_juros + 1):
        parcela = _parcelas_iguais(valor_total, n)
        if n > max_proveito:
            alternativas.append({"parcelas": n, "valor_parcela": parcela, "cabe": False,
                                 "por_que": "passa do tempo de proveito" if natureza != "evento" else "parcela depois do evento"})
            continue
        # o peso vale também para 1x: o jogo de R$ 250 à vista pesa 50% de uma fatura de R$ 500 (exemplo do chefe)
        if peso_max is not None and parcela > peso_max:
            alternativas.append({"parcelas": n, "valor_parcela": parcela, "cabe": False,
                                 "por_que": f"parcela pesa mais que {pct(peso_max_pct)} do teto ({reais(peso_max)})"})
            continue
        if limite is not None:
            # `novo`: a compra é reconhecida na fatura por esta marca, não pelo nome (um "Fone" antigo não é este)
            nova = {"descricao": descricao, "tipo": "parcelada", "valor_parcela": parcela, "primeiro_mes": primeiro_mes,
                    "parcelas_total": n, "ativo": True, "novo": True}
            faturas = projetar_faturas([*compromissos, nova], hoje, limite, teto, meses=horizonte)
            if any(f["limite_livre"] < 0 for f in faturas):
                alternativas.append({"parcelas": n, "valor_parcela": parcela, "cabe": False, "por_que": "não cabe no limite"})
                continue
            estouro = [f for f in faturas if f["acima_do_teto"] and any(i.get("novo") for i in f["itens"])]
            if estouro:
                alternativas.append({"parcelas": n, "valor_parcela": parcela, "cabe": False,
                                     "por_que": f"a fatura de {estouro[0]['mes']:%m/%Y} passa do teto ({reais(estouro[0]['fatura'])})"})
                continue
        alternativas.append({"parcelas": n, "valor_parcela": parcela, "cabe": True, "por_que": None})

    validas = [a for a in alternativas if a["cabe"]]
    escolhida = None
    if validas:
        escolhida = (max if natureza in _PREFERE_MAIS_PARCELAS else min)(validas, key=lambda a: a["parcelas"])

    # o desconto à vista (pix/débito) contra o crédito escolhido: R1
    comparacao = None
    if escolhida and valor_avista < valor_total and cdi_aa is not None and percentual_cdi is not None:
        r = calculo.comparar_avista_parcelado(valor_avista, escolhida["parcelas"], escolhida["valor_parcela"], cdi_aa, percentual_cdi)
        comparacao = {"vencedor": r.vencedor, "valor_presente": r.valor_presente, "vantagem": r.vantagem,
                      "desconto_empate_pct": r.desconto_empate_pct, "caixinha": caixinha_nome}

    if teto is None:
        motivos.append("Sem teto da fatura: defina o teto (ou a renda) para o Safra pesar a parcela na fatura.")
    if limite is None:
        motivos.append("Sem cartão cadastrado: não deu para conferir o limite e as próximas faturas.")

    if escolhida is None:
        # nenhum parcelamento cabe nos dois limites: não força (decisão do chefe). Consumo vai no pix (é coisa do dia,
        # paga com o que tem); o resto, pesado demais para o tempo que serve, é "juntar antes"
        if natureza == "consumo":
            forma = {"forma": "pix", "parcelas": 1, "valor_parcela": valor_avista}
            motivos.insert(0, "No crédito não cabe bem na fatura agora: melhor no pix ou débito.")
        else:
            prazo_txt = "o tempo que a compra serve" if natureza != "evento" else "a data do evento"
            forma = {"forma": "juntar", "parcelas": None, "valor_parcela": None}
            motivos.insert(0, f"Pesa demais na fatura para {prazo_txt}: vale juntar antes e comprar depois.")
        return {"veredito": forma, "motivos": motivos, "alternativas": alternativas, "comparacao": comparacao,
                "max_parcelas_proveito": max_proveito, "peso_max": peso_max, "primeiro_mes": primeiro_mes}

    if comparacao and comparacao["vencedor"] == "avista":
        forma = {"forma": "pix", "parcelas": 1, "valor_parcela": valor_avista}
        motivos.insert(0, f"Pix/à vista ganha: o desconto vale mais que deixar o dinheiro rendendo "
                          f"({reais(comparacao['vantagem'])} a mais no bolso).")
    else:
        forma = {"forma": "credito", "parcelas": escolhida["parcelas"], "valor_parcela": escolhida["valor_parcela"]}
        if escolhida["parcelas"] == 1:
            folga = ", e ela tem folga no teto" if teto is not None else ""
            motivos.insert(0, f"Crédito à vista (1x): o dinheiro rende até a fatura{folga}.")
        elif natureza in _PREFERE_MAIS_PARCELAS:
            limite_txt = "até o evento" if natureza == "evento" else "sem juros"
            motivos.insert(0, f"Crédito em {escolhida['parcelas']}x de {reais(escolhida['valor_parcela'])}: o máximo {limite_txt} "
                              "que respeita o teto, e o dinheiro rende enquanto isso.")
        else:
            motivos.insert(0, f"Crédito em {escolhida['parcelas']}x de {reais(escolhida['valor_parcela'])}: o menor parcelamento "
                              "que não pesa na fatura, e termina antes de a compra deixar de servir.")
        if comparacao and comparacao["vencedor"] == "parcelado":
            motivos.append(f"O desconto à vista não compensa: parcelado deixa {reais(comparacao['vantagem'])} a mais "
                           f"rendendo na caixinha {caixinha_nome}.")
    return {"veredito": forma, "motivos": motivos, "alternativas": alternativas, "comparacao": comparacao,
            "max_parcelas_proveito": max_proveito, "peso_max": peso_max, "primeiro_mes": primeiro_mes}


# ---------------------------------------------------------------------------- posso tirar? (R7)

EMERGENCIAS = ("saude", "conserto", "perda_renda")
MOTIVOS = (*EMERGENCIAS, "compra", "oportunidade", "outro")


def analisar_retirada(
    *, valor: Decimal, motivo: str, aporte_recente: bool, caixinhas: list[dict], aporte_mensal: Decimal | None,
    cdi_aa: Decimal | None,
) -> dict:
    """Emergência: é para isso que a reserva existe (retira, da caixinha de reserva que rende menos primeiro).
    Qualquer outro motivo: não sai da reserva; mostra as saídas (crédito, juntar, tirar do investimento e o que
    se perde). O Safra só responde: quem mexe no dinheiro é o chefe."""
    if motivo not in MOTIVOS:
        raise ValueError(f"Motivo precisa ser um destes: {', '.join(MOTIVOS)}.")
    # só o que se tira hoje: CDB que libera no vencimento não é dinheiro disponível (fica de fora, com aviso)
    disponivel = [c for c in caixinhas if c.get("liquidez", "diaria") == "diaria"]
    presas = [c for c in caixinhas if c.get("liquidez", "diaria") != "diaria" and c["saldo"] > 0]
    reservas = sorted((c for c in disponivel if c["papel"] == "reserva"), key=lambda c: c["percentual_cdi"])
    investimentos = sorted((c for c in disponivel if c["papel"] == "investimento"), key=lambda c: c["percentual_cdi"])
    saldo_reserva = sum((c["saldo"] for c in reservas), Decimal(0))
    motivos: list[str] = []
    for c in presas:
        venc = f" (vence em {c['vencimento']:%d/%m/%Y})" if c.get("vencimento") else ""
        motivos.append(f"A caixinha {c['nome']} só libera no vencimento{venc}: não entra na conta do que dá para tirar hoje.")
    aviso_iof = ("Teve aporte nos últimos 30 dias: o rendimento desse dinheiro paga IOF se sair antes de completar "
                 "30 dias. Se der para esperar até lá, espere; numa emergência, tire assim mesmo.")

    if motivo in EMERGENCIAS:
        if saldo_reserva == 0:
            return {"veredito": "sem_reserva", "motivos": [
                "Emergência, mas a reserva está zerada: use o que tiver nas caixinhas de investimento e, se faltar, "
                "parcele sem juros no crédito.", *motivos], "de_onde": [], "reserva_depois": Decimal("0.00"), "meses_para_repor": None}
        de_onde, falta = [], valor
        for c in reservas:  # tira primeiro da que rende menos: perde menos rendimento
            tira = min(c["saldo"], falta)
            if tira > 0:
                de_onde.append({"caixinha": c["nome"], "valor": _c(tira)})
                falta -= tira
        depois = saldo_reserva - (valor - falta)
        meses = math.ceil((valor - falta) / aporte_mensal) if aporte_mensal else None
        motivos.insert(0, f"É emergência: é para isso que a reserva existe. Pode retirar {reais(valor - falta)}.")
        if aporte_recente:
            motivos.append(aviso_iof)
        if meses:
            motivos.append(f"Para repor no ritmo atual ({reais(aporte_mensal)}/mês): uns {meses} meses. Até lá, os aportes voltam para a reserva.")
        if falta > 0:
            motivos.append(f"A reserva não cobre tudo: faltam {reais(falta)}. Veja as caixinhas de investimento ou o crédito sem juros.")
        return {"veredito": "retirar", "motivos": motivos, "de_onde": de_onde, "reserva_depois": _c(depois), "meses_para_repor": meses}

    # não é emergência: a reserva não é para isso
    motivos.insert(0, "Não é emergência: a reserva fica onde está.")
    saldo_invest = sum((c["saldo"] for c in investimentos), Decimal(0))
    opcoes = []
    if saldo_invest >= valor:
        # reparte o valor pelas caixinhas, a que rende menos primeiro, e soma o que cada parte deixa de render
        texto = "Tirar das caixinhas de investimento: dá"
        if cdi_aa is not None:
            perda, falta = Decimal(0), valor
            for c in investimentos:
                parte = min(c["saldo"], falta)
                if parte > 0:
                    perda += calculo.projetar_caixinha(_c(parte), cdi_aa, c["percentual_cdi"])["ano"]["liquido"]
                    falta -= parte
            texto += f", e deixa de render uns {reais(perda)} em um ano."
        else:
            texto += " (sem CDI, não deu para dizer quanto deixa de render)."
        opcoes.append({"opcao": "investimento", "texto": texto})
    opcoes.append({"opcao": "credito", "texto": "Parcelar sem juros no crédito: simule no \"posso comprar?\" com as condições da loja."})
    if aporte_mensal:
        meses = math.ceil(valor / aporte_mensal)
        opcoes.append({"opcao": "juntar", "texto": f"Juntar antes: {reais(aporte_mensal)} por mês, uns {meses} meses."})
    return {"veredito": "nao_da_reserva", "motivos": motivos, "opcoes": opcoes, "de_onde": [], "reserva_depois": _c(saldo_reserva),
            "meses_para_repor": None}
