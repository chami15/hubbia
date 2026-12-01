"""Agente do Safra: UMA chamada estruturada (padrão A), modelo barato, só no relatório do mês (S6).

Tudo o mais do Safra é conta (resolvers/safra_*.py). Aqui o modelo só NARRA números que o resolver já calculou: o que
mudou no mês, como as decisões se saíram e o que olhar no próximo. Nunca indica ativo (guardrail 1): o prompt proíbe e o
resolver confere a saída (ticker derruba o relatório). Uma tentativa só; falhou, RuntimeError (o gasto fica registrado).
"""
from dotenv import load_dotenv
from langchain.chat_models import init_chat_model
from pydantic import BaseModel, Field

from agents._shared.execucoes import cronometrar, registrar_execucao
from config import settings
from utils import orcamento

load_dotenv()

_ESPECIALIDADE = "safra"


class RelatorioDoMes(BaseModel):
    resumo: str = Field(..., min_length=1, description="2 ou 3 frases curtas: como o dinheiro do chefe está neste mês. Use os números dados.")
    o_que_mudou: list[str] = Field(default_factory=list, description="Até 4 frases curtas com o que mudou (reserva, faturas, caixinhas).")
    decisoes: list[str] = Field(default_factory=list, description="Até 4 frases sobre as compras e retiradas do mês e o que o chefe decidiu.")
    atencao: list[str] = Field(default_factory=list, description="Até 3 pontos para olhar no próximo mês, a partir dos avisos dados.")


PROMPT = """Você é o Safra, gerente do dinheiro do chefe. Escreva o relatório do mês em português do Brasil, direto,
sem jargão, em frases curtas. Use SÓ os números abaixo (já calculados; não refaça contas nem invente valores).
Regras: nunca indique ativo, ação, fundo, banco ou produto específico para comprar; não dê ordem, sugira com base nas
regras do chefe (reserva de emergência primeiro, investir no mínimo o percentual dele, fatura dentro do teto).

DADOS DO MÊS ({mes}):
{dados}
"""


def _custo(tokens_in: int, tokens_out: int) -> float:
    return round(
        (tokens_in / 1000) * settings.preco_input_por_1k_barato + (tokens_out / 1000) * settings.preco_output_por_1k_barato,
        6,
    )


def _criar_modelo():
    base = init_chat_model(f"openai:{settings.llm_model_cheap}", temperature=0.3)
    return base.with_structured_output(RelatorioDoMes, include_raw=True)


async def gerar_relatorio(mes: str, dados: str) -> dict:
    """Uma chamada, uma tentativa. O modelo é criado DENTRO do try (sem chave, o erro sai ao criar)."""
    prompt = PROMPT.format(mes=mes, dados=dados)
    orcamento.garantir(_ESPECIALIDADE)  # teto do agente e global (utils/orcamento.py)
    erro = None
    with cronometrar() as t:
        try:
            resultado = await _criar_modelo().ainvoke(prompt)
        except Exception as exc:  # noqa: BLE001 — vira RuntimeError claro logo abaixo
            erro = exc
    if erro is not None:
        registrar_execucao(especialidade=_ESPECIALIDADE, modelo=settings.llm_model_cheap, contexto_prompt=prompt,
                           erro=f"falha na chamada: {erro}", duracao_ms=t.ms)
        raise RuntimeError(f"Falha ao chamar o modelo para o relatório do mês: {erro}") from erro
    if resultado.get("parsing_error"):
        registrar_execucao(especialidade=_ESPECIALIDADE, modelo=settings.llm_model_cheap, contexto_prompt=prompt,
                           erro=f"parsing_error: {resultado['parsing_error']}", duracao_ms=t.ms)
        raise RuntimeError(f"Saída fora do formato esperado: {resultado['parsing_error']}")
    usage = getattr(resultado["raw"], "usage_metadata", None) or {}
    tokens_in, tokens_out = usage.get("input_tokens", 0), usage.get("output_tokens", 0)
    custo = _custo(tokens_in, tokens_out)
    dado = resultado["parsed"]
    registrar_execucao(especialidade=_ESPECIALIDADE, modelo=settings.llm_model_cheap, tokens_in=tokens_in, tokens_out=tokens_out,
                       custo_usd=custo, contexto_prompt=prompt, saida_bruta=dado.model_dump_json(), duracao_ms=t.ms)
    return {"dado": dado, "modelo": settings.llm_model_cheap, "tokens_in": tokens_in, "tokens_out": tokens_out, "custo_usd": custo}
