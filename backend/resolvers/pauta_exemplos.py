"""Exemplos da Pauta para o testador novo (seed --vazio): três tarefas já organizadas, uma por frente inicial, com o
texto "despejado" que as formou, checklist e o que já se sabe. Sem LLM: é dado fixo, escrito aqui.

Por quê: abrir um painel vazio não mostra o que a Pauta faz. Com o exemplo, a pessoa vê o antes (o texto solto) e o
depois (tarefa, checklist, prazo) antes de escrever o dela. Tudo marcado `exemplo = true` (migration 026): um clique
apaga, e as métricas de uso ignoram. Conteúdo inventado, sem nenhum dado de ninguém."""
from datetime import date, timedelta

from resolvers.pauta import normalizar
from utils.query_executor import executar_query
from utils.transacao import em_transacao

# (frente inicial, título, dias até o prazo ou None, termos, texto despejado, checklist [(item, feito)], o que já se sabe)
EXEMPLOS = [
    (
        "trabalho", "Apresentação de resultados de sexta", 3, ["apresentação", "resultados"],
        "preciso montar a apresentação de resultados pra sexta. revisar os números do trimestre com o financeiro antes, "
        "e mandar um rascunho pro gestor até quinta pra ele dar uma olhada",
        [("Revisar os números do trimestre com o financeiro", True), ("Montar os slides", False),
         ("Mandar o rascunho para o gestor até quinta", False)],
        ["A apresentação é na sexta.", "O gestor quer ver um rascunho até quinta."],
    ),
    (
        "faculdade", "Trabalho de estatística em grupo", 9, ["estatística", "grupo"],
        "trabalho de estatística em grupo, entrega daqui a uns 9 dias. falta dividir as partes, eu fiquei com a coleta "
        "dos dados. marcar uma call com o grupo essa semana",
        [("Marcar uma call com o grupo esta semana", False), ("Dividir as partes do trabalho", False),
         ("Fazer a coleta dos dados (minha parte)", False)],
        ["Minha parte é a coleta dos dados."],
    ),
    (
        "pessoal", "Marcar dentista", None, ["dentista"],
        "lembrar de marcar dentista, faz tempo que não vou",
        [("Ligar para marcar a consulta", False)],
        [],
    ),
]


def contar() -> int:
    return executar_query("exemplos:contar")[0]["total"]


def criar(hoje: date | None = None) -> int:
    """Cria os exemplos se o banco não tem nada da pessoa nem exemplo ainda (idempotente). Devolve quantos criou.
    Frente inicial apagada ou renomeada: aquele exemplo é pulado."""
    if contar() or executar_query("exemplos:ha_conteudo_do_usuario")[0]["ha"]:
        return 0
    hoje = hoje or date.today()
    frentes = {f["nome"]: f["id"] for f in executar_query("frentes:listar_ativas")}
    criados = 0
    with em_transacao() as q:
        for frente, titulo, dias, termos, texto, itens, topicos in EXEMPLOS:
            if frente not in frentes:
                continue
            prazo = hoje + timedelta(days=dias) if dias is not None else None
            tarefa_id = q("exemplos:inserir_tarefa", (frentes[frente], titulo, prazo, termos))[0]["id"]
            texto_id = q("exemplos:inserir_texto", (texto, normalizar(texto), tarefa_id))[0]["id"]
            for ordem, (item, feito) in enumerate(itens, start=1):
                q("exemplos:inserir_item", (tarefa_id, item, ordem, feito, feito))
            for ordem, topico in enumerate(topicos, start=1):
                q("exemplos:inserir_topico", (tarefa_id, topico, [texto_id], ordem))
            criados += 1
    return criados


def apagar() -> int:
    """Apaga os exemplos (tarefas, textos e o que pende deles). O que a pessoa escreveu nunca vai junto: exemplo em que
    ela mexeu passa a ser tarefa dela e fica."""
    with em_transacao() as q:
        q("exemplos:adotar_os_mexidos")
        q("exemplos:apagar_textos")
        return q("exemplos:apagar_tarefas")
