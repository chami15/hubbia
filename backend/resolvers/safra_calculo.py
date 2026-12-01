"""Motor de cálculo do Safra (S2): contas puras, sem banco, sem rede, sem LLM. Desenho: docs/safra-desenho.md (R1, R5).

Por que aqui e não no LLM: tem resposta certa, e LLM erra conta. Tudo em Decimal (centavo exato) e testado com
vetores fixos em tests/test_safra_calculo.py.

Convenções (aproximações conhecidas, escritas para não virarem surpresa):
  * CDB rende um percentual do CDI **por dia útil**: taxa do dia = ((1 + CDI ao ano) ^ (1/252) − 1) × percentual.
  * Dias úteis a partir de dias corridos: dias × 252/365 (um mês de 30 dias ≈ 21 dias úteis). Feriado não entra.
  * Imposto pelo prazo em dias corridos: IOF nos 29 primeiros dias (tabela regressiva sobre o rendimento) e IR
    regressivo (22,5% até 180 dias, 20% até 360, 17,5% até 720, 15% depois), sobre o rendimento que sobra do IOF.
  * Parcela k do cartão sai do bolso k meses depois (k × 30 dias, a partir de `dias_ate_primeira`). É a conta de
    "quanto preciso deixar hoje na caixinha para pagar aquela parcela".
"""
from dataclasses import dataclass
from decimal import ROUND_HALF_UP, Decimal, localcontext

_CENTAVO = Decimal("0.01")
_UM = Decimal(1)
_CEM = Decimal(100)
DIAS_UTEIS_ANO = 252
DIAS_MES = 30

# IOF sobre o rendimento por dia corrido de aplicação (1 a 29); no 30º dia é zero. Tabela da Receita (Decreto 6.306/2007).
_IOF = [96, 93, 90, 86, 83, 80, 76, 73, 70, 66, 63, 60, 56, 53, 50, 46, 43, 40, 36, 33, 30, 26, 23, 20, 16, 13, 10, 6, 3]


def centavos(v: Decimal) -> Decimal:
    return v.quantize(_CENTAVO, rounding=ROUND_HALF_UP)


def reais(v: Decimal) -> str:
    """R$ 1.400,00: o jeito que o chefe lê dinheiro. As frases do Safra usam isto, nunca o Decimal cru (R$ 1400.00)."""
    sinal = "-" if v < 0 else ""
    inteiro, centavos_ = f"{abs(centavos(v)):.2f}".split(".")
    grupos = f"{int(inteiro):,}".replace(",", ".")
    return f"{sinal}R$ {grupos},{centavos_}"


def pct(v: Decimal) -> str:
    """20%, 6,5%: sem notação científica (o `normalize()` do Decimal dá "2E+1") e com vírgula."""
    texto = f"{v:f}"
    if "." in texto:
        texto = texto.rstrip("0").rstrip(".")
    return texto.replace(".", ",") + "%"


def aliquota_ir(dias: int) -> Decimal:
    """IR regressivo da renda fixa, pelos dias corridos da aplicação."""
    if dias <= 180:
        return Decimal("0.225")
    if dias <= 360:
        return Decimal("0.20")
    if dias <= 720:
        return Decimal("0.175")
    return Decimal("0.15")


def aliquota_iof(dias: int) -> Decimal:
    """IOF regressivo sobre o rendimento: só nos primeiros 29 dias (cada aporte conta os seus)."""
    if dias <= 0:
        return _UM  # resgate no mesmo dia: não há rendimento a tributar; 100% do (zero) rendimento
    if dias >= 30:
        return Decimal(0)
    return Decimal(_IOF[dias - 1]) / _CEM


def dias_uteis(dias_corridos: int) -> int:
    return round(dias_corridos * DIAS_UTEIS_ANO / 365)


def taxa_diaria(cdi_aa_pct: Decimal, percentual_cdi: Decimal) -> Decimal:
    """Taxa por dia útil de um CDB que paga `percentual_cdi`% do CDI, com o CDI em % ao ano (ex.: 14.15)."""
    with localcontext() as ctx:
        ctx.prec = 34
        cdi_dia = (_UM + cdi_aa_pct / _CEM) ** (_UM / DIAS_UTEIS_ANO) - _UM
        return cdi_dia * percentual_cdi / _CEM


@dataclass(frozen=True)
class Rendimento:
    bruto: Decimal
    iof: Decimal
    ir: Decimal

    @property
    def liquido(self) -> Decimal:
        return self.bruto - self.iof - self.ir


def rendimento(valor: Decimal, cdi_aa_pct: Decimal, percentual_cdi: Decimal, dias_corridos: int) -> Rendimento:
    """Quanto `valor` rende em `dias_corridos`, já com IOF e IR do prazo (sem arredondar: quem mostra arredonda)."""
    with localcontext() as ctx:
        ctx.prec = 34
        fator = (_UM + taxa_diaria(cdi_aa_pct, percentual_cdi)) ** dias_uteis(dias_corridos)
        bruto = valor * (fator - _UM)
        iof = bruto * aliquota_iof(dias_corridos)
        ir = (bruto - iof) * aliquota_ir(dias_corridos)
        return Rendimento(bruto, iof, ir)


def fator_liquido(cdi_aa_pct: Decimal, percentual_cdi: Decimal, dias_corridos: int) -> Decimal:
    """1 real vira quanto, líquido de imposto, depois de `dias_corridos`."""
    return _UM + rendimento(_UM, cdi_aa_pct, percentual_cdi, dias_corridos).liquido


def projetar_caixinha(saldo: Decimal, cdi_aa_pct: Decimal, percentual_cdi: Decimal) -> dict:
    """Rendimento líquido do saldo em 1 mês, 6 meses e 1 ano (R5). O imposto é o do prazo de cada horizonte."""
    horizontes = {"mes": DIAS_MES, "seis_meses": 180, "ano": 365}
    saida = {}
    for nome, dias in horizontes.items():
        r = rendimento(saldo, cdi_aa_pct, percentual_cdi, dias)
        saida[nome] = {"bruto": centavos(r.bruto), "imposto": centavos(r.iof + r.ir), "liquido": centavos(r.liquido)}
    return saida


@dataclass(frozen=True)
class Comparacao:
    """À vista x parcelado (R1). `valor_presente` = o que basta deixar hoje na caixinha para pagar as parcelas."""
    avista: Decimal
    total_parcelado: Decimal
    valor_presente: Decimal
    vencedor: str  # 'avista' | 'parcelado' | 'empate'
    vantagem: Decimal  # quanto o vencedor deixa a mais no bolso (0 no empate)
    desconto_empate_pct: Decimal  # desconto à vista a partir do qual o à vista passa a ganhar


def comparar_avista_parcelado(
    valor_avista: Decimal, parcelas: int, valor_parcela: Decimal, cdi_aa_pct: Decimal, percentual_cdi: Decimal,
    dias_ate_primeira: int = DIAS_MES,
) -> Comparacao:
    """Compara pagar `valor_avista` hoje com `parcelas` x `valor_parcela`, deixando o dinheiro rendendo na caixinha.

    Cada parcela é descontada pelo rendimento LÍQUIDO do seu prazo (o IR muda com o prazo: a parcela 12 rende com
    alíquota menor que a 1). Empate = diferença de até 1 centavo (não dá para escolher por menos que isso).
    """
    if parcelas < 1:
        raise ValueError("Número de parcelas precisa ser 1 ou mais.")
    if valor_avista <= 0 or valor_parcela <= 0:
        raise ValueError("Valores precisam ser maiores que zero.")
    with localcontext() as ctx:
        ctx.prec = 34
        vp = sum(
            (valor_parcela / fator_liquido(cdi_aa_pct, percentual_cdi, dias_ate_primeira + DIAS_MES * k) for k in range(parcelas)),
            Decimal(0),
        )
        total = valor_parcela * parcelas
        empate_pct = (_UM - vp / total) * _CEM
    vp_c, avista_c = centavos(vp), centavos(valor_avista)
    diferenca = avista_c - vp_c
    if abs(diferenca) <= _CENTAVO:
        vencedor, vantagem = "empate", Decimal("0.00")
    elif diferenca > 0:
        vencedor, vantagem = "parcelado", diferenca
    else:
        vencedor, vantagem = "avista", -diferenca
    return Comparacao(avista_c, centavos(total), vp_c, vencedor, vantagem, empate_pct.quantize(Decimal("0.1"), rounding=ROUND_HALF_UP))
