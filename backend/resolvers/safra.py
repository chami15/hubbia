"""Domínio do Safra (gerente do dinheiro), fase S1: o cadastro.

Caixinhas (CDB), cartão, compromissos do cartão (fixos e parcelas), objetivos e a configuração (investimento
mínimo, meses de reserva, peso máximo da parcela, renda e CDI digitados). Nada aqui chama LLM nem lê a Cifra: o
cálculo entra na S2 e a leitura da Cifra na S3. Desenho: docs/safra-desenho.md.

Erros, do jeito que o router traduz:
  LookupError -> 404 (caixinha, cartão, compromisso ou objetivo não existe)
  ValueError  -> 422 (entrada inválida, com a frase que o chefe lê na tela)

Dinheiro chega e sai como Decimal com 2 casas: nunca float (centavo perdido em conta de parcela vira diferença na fatura).
"""
from datetime import date, datetime
from decimal import ROUND_HALF_UP, Decimal, InvalidOperation
from zoneinfo import ZoneInfo

from config import settings
from utils.query_executor import executar_query

_PAPEIS = ("reserva", "investimento")
_LIQUIDEZ = ("diaria", "vencimento")
_TIPOS = ("fixo", "parcelada")
_MAX_PARCELAS = 48
_CENTAVO = Decimal("0.01")


def _hoje() -> date:
    return datetime.now(ZoneInfo(settings.timezone_padrao)).date()


def _mes(d: date) -> date:
    """O mês de uma data, como dia 1 (é assim que a fatura e o compromisso contam)."""
    return d.replace(day=1)


def _dinheiro(valor, campo: str, *, permite_zero: bool = False) -> Decimal:
    try:
        v = Decimal(str(valor))
    except (InvalidOperation, ValueError):
        raise ValueError(f"{campo}: valor inválido.")
    if not v.is_finite():
        raise ValueError(f"{campo}: valor inválido.")
    if v < 0:
        raise ValueError(f"{campo} não pode ser negativo.")
    if v == 0 and not permite_zero:
        raise ValueError(f"{campo} precisa ser maior que zero.")
    return v.quantize(_CENTAVO, rounding=ROUND_HALF_UP)


def _percentual(valor, campo: str, minimo: Decimal, maximo: Decimal, *, inclui_minimo: bool = False) -> Decimal:
    try:
        v = Decimal(str(valor))
    except (InvalidOperation, ValueError):
        raise ValueError(f"{campo}: valor inválido.")
    abaixo = v < minimo if inclui_minimo else v <= minimo
    if not v.is_finite() or abaixo or v > maximo:
        faixa = f"de {minimo} a {maximo}" if inclui_minimo else f"acima de {minimo} e até {maximo}"
        raise ValueError(f"{campo} precisa estar {faixa}.")
    return v


def _texto(texto: str | None, campo: str) -> str:
    texto = (texto or "").strip()
    if not texto:
        raise ValueError(f"{campo} não pode ficar vazio.")
    return texto


def _escolha(valor: str, campo: str, opcoes: tuple[str, ...]) -> str:
    if valor not in opcoes:
        raise ValueError(f"{campo} precisa ser um destes: {', '.join(opcoes)}.")
    return valor


def _um(query: str, id_: int, nome: str) -> dict:
    rows = executar_query(f"safra:{query}", params=(id_,))
    if not rows:
        raise LookupError(f"{nome} {id_} não encontrado.")
    return rows[0]


# ---------------------------------------------------------------------------- caixinhas

def listar_caixinhas(incluir_inativas: bool = False) -> list[dict]:
    return executar_query("safra:listar_caixinhas", params=(incluir_inativas,))


def _validar_caixinha(c: dict) -> tuple:
    nome = _texto(c["nome"], "Nome da caixinha")
    pct = _percentual(c["percentual_cdi"], "Percentual do CDI", Decimal(0), Decimal(300))
    saldo = _dinheiro(c["saldo"], "Saldo", permite_zero=True)
    papel = _escolha(c["papel"], "Papel", _PAPEIS)
    liquidez = _escolha(c["liquidez"], "Liquidez", _LIQUIDEZ)
    vencimento = c.get("vencimento")
    if liquidez == "vencimento" and vencimento is None:
        raise ValueError("Caixinha com liquidez no vencimento precisa da data de vencimento.")
    if liquidez == "diaria":
        vencimento = None  # liquidez diária não vence: um vencimento esquecido ali só confundiria os avisos
    return nome, pct, saldo, papel, liquidez, vencimento


def criar_caixinha(nome: str, percentual_cdi, saldo=0, papel: str = "investimento", liquidez: str = "diaria",
                   vencimento: date | None = None) -> dict:
    campos = _validar_caixinha(locals())
    novo = executar_query("safra:inserir_caixinha", returning=True, params=campos)
    return _um("buscar_caixinha", novo[0]["id"], "Caixinha")


def atualizar_caixinha(caixinha_id: int, **mudancas) -> dict:
    """Muda só o que veio. O saldo é o que o chefe mais atualiza (ele mesmo atualiza, decisão de 2026-11-27)."""
    atual = _um("buscar_caixinha", caixinha_id, "Caixinha")
    junto = {**atual, **mudancas}
    campos = _validar_caixinha(junto)
    executar_query("safra:salvar_caixinha", returning=True, params=(*campos, bool(junto["ativa"]), caixinha_id))
    return _um("buscar_caixinha", caixinha_id, "Caixinha")


# ---------------------------------------------------------------------------- cartões

def listar_cartoes(incluir_inativos: bool = False) -> list[dict]:
    return executar_query("safra:listar_cartoes", params=(incluir_inativos,))


def _validar_cartao(c: dict) -> tuple:
    nome = _texto(c["nome"], "Nome do cartão")
    limite = _dinheiro(c["limite"], "Limite")
    for campo, rotulo in (("dia_fechamento", "Dia do fechamento"), ("dia_vencimento", "Dia do vencimento")):
        if not isinstance(c[campo], int) or not 1 <= c[campo] <= 31:
            raise ValueError(f"{rotulo} precisa ser de 1 a 31.")
    teto = None if c.get("teto_fatura") is None else _dinheiro(c["teto_fatura"], "Teto da fatura")
    if teto is not None and teto > limite:
        raise ValueError("O teto da fatura não pode passar do limite do cartão.")
    return nome, limite, c["dia_fechamento"], c["dia_vencimento"], teto


def criar_cartao(nome: str, limite, dia_fechamento: int, dia_vencimento: int, teto_fatura=None) -> dict:
    campos = _validar_cartao(locals())
    novo = executar_query("safra:inserir_cartao", returning=True, params=campos)
    return _um("buscar_cartao", novo[0]["id"], "Cartão")


def atualizar_cartao(cartao_id: int, **mudancas) -> dict:
    """`teto_fatura=None` explícito tira o teto (volta a valer só a sugestão); não mandar não mexe."""
    atual = _um("buscar_cartao", cartao_id, "Cartão")
    junto = {**atual, **mudancas}
    campos = _validar_cartao(junto)
    executar_query("safra:salvar_cartao", returning=True, params=(*campos, bool(junto["ativo"]), cartao_id))
    return _um("buscar_cartao", cartao_id, "Cartão")


# ---------------------------------------------------------------------------- compromissos do cartão

def listar_compromissos(cartao_id: int | None = None, incluir_encerrados: bool = False, mes: date | None = None) -> list[dict]:
    """Em andamento no mês de referência (padrão: este mês). Parcelado que já terminou e o desligado à mão saem da
    lista, mas continuam no banco (`incluir_encerrados` traz)."""
    params = {"mes": _mes(mes or _hoje()), "cartao": cartao_id, "todos": incluir_encerrados}
    return executar_query("safra:listar_compromissos", params=params)


def _validar_compromisso(c: dict) -> tuple:
    descricao = _texto(c["descricao"], "Descrição")
    tipo = _escolha(c["tipo"], "Tipo", _TIPOS)
    valor = _dinheiro(c["valor_parcela"], "Valor da parcela")
    if c.get("primeiro_mes") is None:
        raise ValueError("Diga em que mês a primeira parcela cai na fatura.")
    primeiro = _mes(c["primeiro_mes"])
    total = c.get("parcelas_total")
    if tipo == "fixo":
        total = None  # fixo (assinatura) não tem fim
    elif not isinstance(total, int) or not 1 <= total <= _MAX_PARCELAS:
        raise ValueError(f"Compra parcelada precisa do número de parcelas (de 1 a {_MAX_PARCELAS}).")
    return descricao, tipo, valor, primeiro, total


def criar_compromisso(cartao_id: int, descricao: str, tipo: str, valor_parcela, primeiro_mes: date,
                      parcelas_total: int | None = None) -> dict:
    cartao = _um("buscar_cartao", cartao_id, "Cartão")
    if not cartao["ativo"]:
        raise ValueError("Esse cartão foi desligado: reative antes de lançar compromisso nele.")
    descricao, tipo, valor, primeiro, total = _validar_compromisso(locals())
    novo = executar_query("safra:inserir_compromisso", returning=True,
                          params=(cartao_id, descricao, tipo, valor, primeiro, total, "manual"))
    return _um("buscar_compromisso", novo[0]["id"], "Compromisso")


def atualizar_compromisso(compromisso_id: int, **mudancas) -> dict:
    """O tipo e o cartão não mudam (outro tipo é outro compromisso); `ativo=False` encerra antes da hora."""
    if "tipo" in mudancas or "cartao_id" in mudancas:
        raise ValueError("Tipo e cartão não mudam: encerre este compromisso e lance outro.")
    atual = _um("buscar_compromisso", compromisso_id, "Compromisso")
    junto = {**atual, **mudancas}
    descricao, _tipo, valor, primeiro, total = _validar_compromisso(junto)
    executar_query("safra:salvar_compromisso", returning=True,
                   params=(descricao, valor, primeiro, total, bool(junto["ativo"]), compromisso_id))
    return _um("buscar_compromisso", compromisso_id, "Compromisso")


# ---------------------------------------------------------------------------- objetivos

def listar_objetivos(incluir_concluidos: bool = False) -> list[dict]:
    return executar_query("safra:listar_objetivos", params=(incluir_concluidos,))


def criar_objetivo(nome: str, valor_alvo, prazo: date | None = None) -> dict:
    nome = _texto(nome, "Nome do objetivo")
    valor = _dinheiro(valor_alvo, "Valor do objetivo")
    if prazo is not None and prazo <= _hoje():
        raise ValueError("O prazo do objetivo precisa ser no futuro.")
    novo = executar_query("safra:inserir_objetivo", returning=True, params=(nome, valor, prazo))
    return _um("buscar_objetivo", novo[0]["id"], "Objetivo")


def atualizar_objetivo(objetivo_id: int, **mudancas) -> dict:
    """Prazo que já passou pode ficar (é histórico); só um prazo NOVO precisa ser no futuro."""
    atual = _um("buscar_objetivo", objetivo_id, "Objetivo")
    junto = {**atual, **mudancas}
    nome = _texto(junto["nome"], "Nome do objetivo")
    valor = _dinheiro(junto["valor_alvo"], "Valor do objetivo")
    prazo = junto["prazo"]
    if "prazo" in mudancas and prazo is not None and prazo <= _hoje():
        raise ValueError("O prazo do objetivo precisa ser no futuro.")
    if not isinstance(junto["ordem"], int) or junto["ordem"] < 0:
        raise ValueError("A ordem precisa ser um número inteiro, zero ou mais.")
    executar_query("safra:salvar_objetivo", returning=True,
                   params=(nome, valor, prazo, junto["ordem"], bool(junto["concluido"]), objetivo_id))
    return _um("buscar_objetivo", objetivo_id, "Objetivo")


# ---------------------------------------------------------------------------- configuração

def obter_config() -> dict:
    """Uma linha só, criada com os padrões na primeira leitura (20% investir, 6 meses de reserva, 15% de peso)."""
    executar_query("safra:garantir_config", commit=True)
    return executar_query("safra:obter_config")[0]


def atualizar_config(**mudancas) -> dict:
    """`renda_manual=None` / `cdi_manual_aa=None` explícitos apagam o valor digitado; não mandar não mexe."""
    desconhecidos = set(mudancas) - {"investimento_min_pct", "reserva_meses", "peso_max_parcela_pct", "renda_manual", "cdi_manual_aa"}
    if desconhecidos:
        raise ValueError(f"Configuração desconhecida: {', '.join(sorted(desconhecidos))}.")
    junto = {**obter_config(), **mudancas}
    investir = _percentual(junto["investimento_min_pct"], "Investimento mínimo", Decimal(0), Decimal(100), inclui_minimo=True)
    meses = junto["reserva_meses"]
    if not isinstance(meses, int) or not 1 <= meses <= 24:
        raise ValueError("Meses de reserva precisa ser de 1 a 24.")
    peso = _percentual(junto["peso_max_parcela_pct"], "Peso máximo da parcela", Decimal(0), Decimal(100))
    renda = None if junto["renda_manual"] is None else _dinheiro(junto["renda_manual"], "Renda")
    cdi = None if junto["cdi_manual_aa"] is None else _percentual(junto["cdi_manual_aa"], "CDI ao ano", Decimal(0), Decimal(99))
    executar_query("safra:salvar_config", returning=True, params=(investir, meses, peso, renda, cdi))
    return obter_config()
