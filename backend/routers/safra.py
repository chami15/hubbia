"""HTTP fino do Safra (gerente do dinheiro), fase S1: o cadastro (caixinhas, cartão, compromissos do cartão,
objetivos e configuração). Nada aqui chama LLM. Regras em resolvers/safra.py; desenho em docs/safra-desenho.md."""
from datetime import date
from decimal import Decimal
from typing import Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from resolvers import safra as resolver
from resolvers import safra_carteira as carteira
from resolvers import safra_planejamento as planejamento

router = APIRouter(prefix="/safra", tags=["safra"])

_NOME_MAX = 80
# teto de sanidade para valores: o CHECK do banco aceita até NUMERIC(12, 2); um número maior que isso é erro de digitação
_VALOR_MAX = Decimal("9999999999.99")


class CaixinhaInput(BaseModel):
    nome: str = Field(..., max_length=_NOME_MAX)
    percentual_cdi: Decimal
    saldo: Decimal = Field(Decimal(0), le=_VALOR_MAX)
    papel: Literal["reserva", "investimento"] = "investimento"
    liquidez: Literal["diaria", "vencimento"] = "diaria"
    vencimento: date | None = None


class CaixinhaPatch(BaseModel):
    nome: str | None = Field(None, max_length=_NOME_MAX)
    percentual_cdi: Decimal | None = None
    saldo: Decimal | None = Field(None, le=_VALOR_MAX)
    papel: Literal["reserva", "investimento"] | None = None
    liquidez: Literal["diaria", "vencimento"] | None = None
    vencimento: date | None = None
    ativa: bool | None = None


class CartaoInput(BaseModel):
    nome: str = Field(..., max_length=_NOME_MAX)
    limite: Decimal = Field(..., le=_VALOR_MAX)
    dia_fechamento: int
    dia_vencimento: int
    teto_fatura: Decimal | None = Field(None, le=_VALOR_MAX)


class CartaoPatch(BaseModel):
    nome: str | None = Field(None, max_length=_NOME_MAX)
    limite: Decimal | None = Field(None, le=_VALOR_MAX)
    dia_fechamento: int | None = None
    dia_vencimento: int | None = None
    teto_fatura: Decimal | None = Field(None, le=_VALOR_MAX)  # `"teto_fatura": null` tira o teto
    ativo: bool | None = None


class CompromissoInput(BaseModel):
    cartao_id: int
    descricao: str = Field(..., max_length=_NOME_MAX)
    tipo: Literal["fixo", "parcelada"]
    valor_parcela: Decimal = Field(..., le=_VALOR_MAX)
    primeiro_mes: date
    parcelas_total: int | None = None


class CompromissoPatch(BaseModel):
    descricao: str | None = Field(None, max_length=_NOME_MAX)
    valor_parcela: Decimal | None = Field(None, le=_VALOR_MAX)
    primeiro_mes: date | None = None
    parcelas_total: int | None = None
    ativo: bool | None = None


class ObjetivoInput(BaseModel):
    nome: str = Field(..., max_length=_NOME_MAX)
    valor_alvo: Decimal = Field(..., le=_VALOR_MAX)
    prazo: date | None = None


class ObjetivoPatch(BaseModel):
    nome: str | None = Field(None, max_length=_NOME_MAX)
    valor_alvo: Decimal | None = Field(None, le=_VALOR_MAX)
    prazo: date | None = None  # `"prazo": null` tira o prazo
    ordem: int | None = None
    concluido: bool | None = None


class ComparacaoInput(BaseModel):
    valor_avista: Decimal = Field(..., le=_VALOR_MAX)
    parcelas: int
    valor_parcela: Decimal = Field(..., le=_VALOR_MAX)
    caixinha_id: int | None = None


class ConfigPatch(BaseModel):
    investimento_min_pct: Decimal | None = None
    reserva_meses: int | None = None
    peso_max_parcela_pct: Decimal | None = None
    renda_manual: Decimal | None = Field(None, le=_VALOR_MAX)  # `null` apaga a renda digitada
    cdi_manual_aa: Decimal | None = None


# Campos que aceitam `null` de propósito (tirar o valor). Nos outros, null é o mesmo que não mandar.
_ANULAVEIS = {"vencimento", "teto_fatura", "prazo", "renda_manual", "cdi_manual_aa"}


def _mudancas(corpo: BaseModel) -> dict:
    enviados = corpo.model_dump(exclude_unset=True)
    return {k: v for k, v in enviados.items() if v is not None or k in _ANULAVEIS}


def _executar(funcao, *args, **kwargs):
    try:
        return funcao(*args, **kwargs)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))


@router.get("/caixinhas")
def listar_caixinhas(incluir_inativas: bool = False):
    return resolver.listar_caixinhas(incluir_inativas)


@router.post("/caixinhas", status_code=201)
def criar_caixinha(corpo: CaixinhaInput):
    return _executar(resolver.criar_caixinha, **corpo.model_dump())


@router.patch("/caixinhas/{caixinha_id}")
def atualizar_caixinha(caixinha_id: int, corpo: CaixinhaPatch):
    return _executar(resolver.atualizar_caixinha, caixinha_id, **_mudancas(corpo))


@router.get("/cartoes")
def listar_cartoes(incluir_inativos: bool = False):
    return resolver.listar_cartoes(incluir_inativos)


@router.post("/cartoes", status_code=201)
def criar_cartao(corpo: CartaoInput):
    return _executar(resolver.criar_cartao, **corpo.model_dump())


@router.patch("/cartoes/{cartao_id}")
def atualizar_cartao(cartao_id: int, corpo: CartaoPatch):
    return _executar(resolver.atualizar_cartao, cartao_id, **_mudancas(corpo))


@router.get("/compromissos")
def listar_compromissos(cartao_id: int | None = None, incluir_encerrados: bool = False):
    return resolver.listar_compromissos(cartao_id, incluir_encerrados)


@router.post("/compromissos", status_code=201)
def criar_compromisso(corpo: CompromissoInput):
    return _executar(resolver.criar_compromisso, **corpo.model_dump())


@router.patch("/compromissos/{compromisso_id}")
def atualizar_compromisso(compromisso_id: int, corpo: CompromissoPatch):
    return _executar(resolver.atualizar_compromisso, compromisso_id, **_mudancas(corpo))


@router.get("/objetivos")
def listar_objetivos(incluir_concluidos: bool = False):
    return resolver.listar_objetivos(incluir_concluidos)


@router.post("/objetivos", status_code=201)
def criar_objetivo(corpo: ObjetivoInput):
    return _executar(resolver.criar_objetivo, **corpo.model_dump())


@router.patch("/objetivos/{objetivo_id}")
def atualizar_objetivo(objetivo_id: int, corpo: ObjetivoPatch):
    return _executar(resolver.atualizar_objetivo, objetivo_id, **_mudancas(corpo))


@router.get("/config")
def obter_config():
    return resolver.obter_config()


@router.patch("/config")
def atualizar_config(corpo: ConfigPatch):
    return _executar(resolver.atualizar_config, **_mudancas(corpo))


# ---------------------------------------------------------------------------- S2: CDI, carteira e calculadora

@router.get("/cdi")
def cdi():
    return carteira.cdi_atual()


@router.get("/carteira")
def obter_carteira():
    return carteira.carteira()


@router.post("/calcular/avista-ou-parcelado")
def avista_ou_parcelado(corpo: ComparacaoInput):
    return _executar(carteira.comparar, **corpo.model_dump())


# ---------------------------------------------------------------------------- S3: faturas, teto, plano e avisos

@router.get("/planejamento")
def obter_planejamento(cartao_id: int | None = None):
    return _executar(planejamento.planejamento, cartao_id)
