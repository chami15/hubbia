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
from resolvers import safra_relatorio as relatorio
from resolvers import safra_simulacao as simulacao
from resolvers.safra_decisao import sugerir_natureza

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


class SimulacaoInput(BaseModel):
    descricao: str = Field(..., max_length=_NOME_MAX)
    valor_total: Decimal = Field(..., le=_VALOR_MAX)
    natureza: Literal["consumo", "lazer", "dura_pouco", "duravel", "evento"] | None = None
    valor_avista: Decimal | None = Field(None, le=_VALOR_MAX)
    parcelas_sem_juros: int = 1
    meses_proveito: int | None = None
    data_evento: date | None = None
    cartao_id: int | None = None
    caixinha_id: int | None = None


class DecisaoCompraInput(BaseModel):
    decisao: Literal["credito", "pix", "desisti"]
    parcelas: int | None = None


class RetiradaInput(BaseModel):
    valor: Decimal = Field(..., le=_VALOR_MAX)
    para_que: str = Field(..., max_length=200)
    motivo: Literal["saude", "conserto", "perda_renda", "compra", "oportunidade", "outro"]
    aporte_recente: bool = False


class DecisaoRetiradaInput(BaseModel):
    decisao: Literal["retirei", "parcelei", "esperei", "desisti"]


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
    except simulacao.ConflitoDeEstado as exc:
        raise HTTPException(status_code=409, detail=str(exc))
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


# ---------------------------------------------------------------------------- S4: posso comprar? e posso tirar?

@router.get("/natureza")
def natureza(descricao: str):
    """Pré-seleção da natureza pela descrição (o chefe confirma no formulário)."""
    return {"natureza": sugerir_natureza(descricao)}


@router.post("/simulacoes", status_code=201)
def simular(corpo: SimulacaoInput):
    return _executar(simulacao.simular, **corpo.model_dump())


@router.get("/simulacoes")
def listar_simulacoes():
    return simulacao.listar_simulacoes()


@router.post("/simulacoes/{simulacao_id}/decisao")
def decidir_simulacao(simulacao_id: int, corpo: DecisaoCompraInput):
    return _executar(simulacao.decidir_simulacao, simulacao_id, corpo.decisao, corpo.parcelas)


@router.post("/retiradas", status_code=201)
def pedir_retirada(corpo: RetiradaInput):
    return _executar(simulacao.pedir_retirada, **corpo.model_dump())


@router.get("/retiradas")
def listar_retiradas():
    return simulacao.listar_retiradas()


@router.post("/retiradas/{retirada_id}/decisao")
def decidir_retirada(retirada_id: int, corpo: DecisaoRetiradaInput):
    return _executar(simulacao.decidir_retirada, retirada_id, corpo.decisao)


# ---------------------------------------------------------------------------- S6: relatório do mês (o único com LLM)

@router.get("/relatorio")
def obter_relatorio():
    """O relatório deste mês, se já foi feito (sem modelo, tokens nem custo). Ler não gasta nada."""
    return relatorio.obter_relatorio()


@router.post("/relatorio", status_code=201)
async def gerar_relatorio():
    """Só por clique (RNF01). Um por mês; checa orçamento antes; falha do modelo vira 422."""
    try:
        return await relatorio.gerar_relatorio()
    except simulacao.ConflitoDeEstado as exc:
        raise HTTPException(status_code=409, detail=str(exc))
    except (ValueError, RuntimeError) as exc:
        raise HTTPException(status_code=422, detail=str(exc))
