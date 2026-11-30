from utils import agentes_ativos
from utils.query_executor import executar_query


def listar_agentes() -> list[dict]:
    # agente desligado (AGENTES_ATIVOS) não existe para o app: nem personagem, nem painel
    return [a for a in executar_query("agentes:listar") if agentes_ativos.esta_ativo(a["especialidade"])]


def obter_agentes_ativos() -> dict:
    """O que o frontend lê para montar o prédio (quem trabalha, quais salas viram "vaga para contratar").
    `modo_produto` é true quando nem todos estão ligados."""
    return {"especialidades": agentes_ativos.ativos(), "modo_produto": agentes_ativos.modo_produto()}


def listar_relacionamentos() -> list[dict]:
    """Afinidade real entre colegas (o tick grava a cada conversa social). O frontend usa para quem almoça com quem e
    para o "se dá bem com" do painel, sem mostrar número."""
    return [
        {"agente_id": r["agente_id"], "alvo_agente_id": r["alvo_agente_id"], "afinidade": int(r["afinidade"])}
        for r in executar_query("relacionamentos:listar_entre_colegas")
    ]
