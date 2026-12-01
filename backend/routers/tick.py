"""HTTP fino do motor de tick — Etapa 1 (fundação): só o relógio, sem
comportamento de agente ainda. Disparo sempre manual (você chama quando
quiser "avançar o tempo"), nunca automático nessa versão.
"""
from fastapi import APIRouter, Query

from resolvers import tick as resolver
from resolvers import tick_automatico
from utils import orcamento

router = APIRouter(prefix="/tick", tags=["tick"])


@router.post("/avancar")
def avancar_tick(
    dry_run: bool = Query(False, description="Calcula sem persistir — conferir sem gastar/gravar de verdade."),
):
    return resolver.avancar_tick(dry_run=dry_run)


@router.get("/atual")
def obter_tick_atual():
    tick = resolver.obter_tick_atual()
    if tick is None:
        return {"numero": 0, "hora_simulada": None, "mensagem": "Nenhum tick rodou ainda."}
    return tick


@router.get("/orcamento")
def obter_orcamento_do_dia():
    return {
        "gasto_hoje": round(resolver.orcamento_gasto_hoje(), 6),
        "disponivel_hoje": round(resolver.orcamento_disponivel_hoje(), 6),
    }


@router.get("/orcamento/estado")
def obter_estado_do_orcamento():
    """Quem ficou sem orçamento de IA hoje (o global e cada agente). Só o estado, nunca valor: é o que a tela mostra
    (princípio 4). Os valores continuam em GET /tick/orcamento, que a tela não exibe."""
    return orcamento.estado_do_dia()


@router.post("/automatico")
async def tick_automatico_endpoint():
    """O timer do app pede uma rodada. Recusa também é 200 (resultado esperado, não erro): o corpo diz
    `executado`, o `motivo` e se o app deve `parar` (ver resolvers/tick_automatico.py)."""
    return await tick_automatico.tentar_tick_automatico()
