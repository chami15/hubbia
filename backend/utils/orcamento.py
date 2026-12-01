"""Orçamento de LLM do dia: o teto GLOBAL (última barreira) e o teto POR AGENTE (feedback da 1ª rodada,
docs/produto-comercial.md: um agente gastão não pode calar os outros).

Tudo sai de `tick_execucoes` (o registro central de toda chamada, agents/_shared/execucoes.py), por dia real no fuso
do chefe. `garantir(especialidade)` é chamada IMEDIATAMENTE antes de cada `ainvoke` de cada agente: é o que garante
que nenhuma chamada sai com teto estourado, mesmo nos caminhos que o resolver não checava (relatório da Cifra, Vita,
Norte, Agenda). Os resolvers e o tick ainda checam antes, por conta própria, para não montar contexto nem reservar
estado à toa; a trava daqui é a rede.

Configuração (config.py / .env.example):
  ORCAMENTO_DIARIO_USD                 teto global
  ORCAMENTO_DIARIO_POR_AGENTE          ex.: "agenda=0.10,pauta=0.20" (especialidade ou nome do personagem)
  ORCAMENTO_DIARIO_AGENTE_PADRAO_USD   teto de quem não está na lista acima

A mensagem de erro nunca tem valor (custo nunca aparece na UI, princípio 4): diz só QUEM ficou sem orçamento.
Vive em utils (e não em resolvers) porque os módulos de agents/ a chamam, e agents não importa resolvers.
"""
from datetime import datetime
from zoneinfo import ZoneInfo

from config import settings
from utils import agentes_ativos
from utils.query_executor import executar_query


class OrcamentoEsgotado(RuntimeError):
    """RuntimeError de propósito: os routers já transformam RuntimeError de agente em 422 com a mensagem para o chefe."""


def inicio_do_dia() -> datetime:
    agora = datetime.now(ZoneInfo(settings.timezone_padrao))
    return datetime.combine(agora.date(), datetime.min.time(), tzinfo=ZoneInfo(settings.timezone_padrao))


def gasto_global_hoje() -> float:
    return float(executar_query("tick_execucoes:custo_gasto_hoje", params=(inicio_do_dia(),))[0]["total"])


def gasto_por_agente_hoje() -> dict[str, float]:
    rows = executar_query("tick_execucoes:custo_gasto_hoje_por_agente", params=(inicio_do_dia(),))
    return {r["especialidade"]: float(r["total"]) for r in rows}


def tetos_por_agente() -> dict[str, float]:
    """Lê ORCAMENTO_DIARIO_POR_AGENTE. Formato errado derruba a subida do backend (main.py chama isto): um teto que
    some em silêncio por um erro de digitação seria pior que não subir."""
    tetos: dict[str, float] = {}
    for parte in (settings.orcamento_diario_por_agente or "").split(","):
        parte = parte.strip()
        if not parte:
            continue
        nome, sep, valor = parte.partition("=")
        nome = nome.strip().lower()
        esp = nome if nome in agentes_ativos.AGENTES_CONHECIDOS else agentes_ativos.apelido(nome)
        if not sep or esp is None:
            raise ValueError(
                f"ORCAMENTO_DIARIO_POR_AGENTE com entrada inválida: {parte!r}. "
                f"Use agente=valor, ex.: agenda=0.10 ({', '.join(agentes_ativos.AGENTES_CONHECIDOS)})."
            )
        try:
            teto = float(valor.strip())  # ponto decimal: a vírgula separa os agentes
        except ValueError:
            raise ValueError(f"ORCAMENTO_DIARIO_POR_AGENTE: valor inválido em {parte!r}.") from None
        if teto < 0:
            raise ValueError(f"ORCAMENTO_DIARIO_POR_AGENTE: valor negativo em {parte!r}.")
        tetos[esp] = teto
    return tetos


def teto_do_agente(especialidade: str) -> float:
    return tetos_por_agente().get(especialidade, settings.orcamento_diario_agente_padrao_usd)


def _nome(especialidade: str) -> str:
    return agentes_ativos.AGENTES_CONHECIDOS.get(especialidade, especialidade)


def motivo_bloqueio(especialidade: str) -> str | None:
    """Frase para o chefe se `especialidade` não pode gastar agora; None se pode. Global primeiro (é a última barreira)."""
    if gasto_global_hoje() >= settings.orcamento_diario_usd:
        return "O orçamento de IA do dia acabou. Volta amanhã."
    if gasto_por_agente_hoje().get(especialidade, 0.0) >= teto_do_agente(especialidade):
        return f"O orçamento de IA de hoje acabou para {_nome(especialidade)}. Os outros agentes seguem; volta amanhã."
    return None


def pode_gastar(especialidade: str) -> bool:
    return motivo_bloqueio(especialidade) is None


def garantir(especialidade: str) -> None:
    """Chame imediatamente antes de cada `ainvoke`. Estourou o teto do agente ou o global: levanta e a chamada não sai."""
    motivo = motivo_bloqueio(especialidade)
    if motivo:
        raise OrcamentoEsgotado(motivo)


def estado_do_dia() -> dict:
    """Para a UI: quem está sem orçamento hoje. Sem nenhum valor (princípio 4)."""
    global_esgotado = gasto_global_hoje() >= settings.orcamento_diario_usd
    gastos = gasto_por_agente_hoje()
    sem = [esp for esp in agentes_ativos.ativos() if gastos.get(esp, 0.0) >= teto_do_agente(esp)]
    return {"global_esgotado": global_esgotado, "agentes_esgotados": sem}
