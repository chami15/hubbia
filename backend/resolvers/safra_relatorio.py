"""Safra, S6: o relatório do mês. A única parte do Safra que chama LLM, e só por clique do chefe (RNF01).

Guardrails, todos ANTES de gastar (princípio 2): um por mês (já existe → 409, sem chamar), orçamento do dia
(acabou → 409, sem chamar), algo para relatar (sem caixinha nem cartão → 422, sem chamar). Depois da chamada: listas
cortadas em código (não só pedido no prompt) e ticker de ativo na saída derruba o relatório (guardrail 1). O gasto é
registrado em `tick_execucoes` pelo agente; modelo, tokens e custo ficam no banco e nunca voltam para a tela.
"""
import json
import re
from datetime import datetime
from zoneinfo import ZoneInfo

from agents.safra import agente as agente_safra
from config import settings
from resolvers import safra, safra_carteira, safra_planejamento
from resolvers import tick as resolver_tick
from resolvers.safra_calculo import reais
from resolvers.safra_simulacao import ConflitoDeEstado
from utils import orcamento
from utils.query_executor import executar_query

# PETR4, BOVA11, HGLG11: o padrão de ticker da B3. Só maiúsculas (é como ticker aparece), para não pegar palavra comum.
_TICKER = re.compile(r"\b[A-Z]{4}\d{1,2}\b")
_MAX_ITENS = {"o_que_mudou": 4, "decisoes": 4, "atencao": 3}


def _mes_atual():
    return safra._hoje().replace(day=1)


def obter_relatorio() -> dict | None:
    rows = executar_query("safra:buscar_relatorio", params=(_mes_atual(),))
    return rows[0] if rows else None


def _dados_do_mes(mes) -> str:
    """O contexto inteiro, já calculado e curto (números do Safra, nada da LLM): o modelo só narra."""
    plano = safra_planejamento.planejamento()
    carteira = safra_carteira.carteira()
    inicio = datetime(mes.year, mes.month, 1, tzinfo=ZoneInfo(settings.timezone_padrao))
    linhas = []
    for c in carteira["caixinhas"]:
        rende = c["rendimento"]["mes"]["liquido"] if c["rendimento"] else None
        linhas.append(f"- caixinha {c['nome']} ({c['papel']}): saldo {reais(c['saldo'])}"
                      + (f", rende {reais(rende)} por mês líquido" if rende is not None else ""))
    r = plano["plano"]["reserva"]
    if r:
        situacao = "completa" if r["completa"] else f"faltam {reais(r['falta'])}"
        linhas.append(f"- reserva de emergência: {reais(r['saldo'])} de {reais(r['alvo'])} ({situacao})")
    for o in plano["plano"]["objetivos"]:
        linhas.append(f"- objetivo {o['nome']}: {reais(o['guardado'])} de {reais(o['valor_alvo'])}")
    if plano["cartao"]:
        teto = plano["teto"]["definido"] or plano["teto"]["ideal"]
        proximas = ", ".join(f"{f['mes']:%m/%Y} {reais(f['fatura'])}" for f in plano["faturas"][:3])
        linhas.append(f"- cartão: limite {reais(plano['cartao']['limite'])}, teto {reais(teto) if teto else 'sem teto'}; próximas faturas: {proximas}")
    for s in executar_query("safra:simulacoes_do_mes", params=(inicio,)):
        v = s["veredito"] or {}
        linhas.append(f"- compra pensada: {s['descricao']} ({reais(s['valor_total'])}), Safra disse {v.get('forma')}"
                      f"{' em ' + str(v.get('parcelas')) + 'x' if v.get('forma') == 'credito' else ''}; decisão: {s['decisao'] or 'nenhuma ainda'}")
    for t in executar_query("safra:retiradas_do_mes", params=(inicio,)):
        linhas.append(f"- retirada pedida: {reais(t['valor'])} para {t['para_que']} ({t['motivo']}), Safra disse {t['veredito']}; decisão: {t['decisao'] or 'nenhuma ainda'}")
    for a in plano["avisos"]:
        linhas.append(f"- aviso: {a}")
    return "\n".join(linhas)


async def gerar_relatorio() -> dict:
    mes = _mes_atual()
    if obter_relatorio():
        raise ConflitoDeEstado("O relatório deste mês já foi feito. O próximo sai no mês que vem.")
    if not safra.listar_caixinhas() and not safra.listar_cartoes():
        raise ValueError("Ainda não há nada para relatar: cadastre as caixinhas ou o cartão primeiro.")
    if not orcamento.pode_gastar("safra"):
        raise ConflitoDeEstado("O orçamento de hoje acabou. Peça o relatório de novo amanhã.")
    resultado = await agente_safra.gerar_relatorio(f"{mes:%m/%Y}", _dados_do_mes(mes))
    rel = resultado["dado"].model_dump()
    for campo, maximo in _MAX_ITENS.items():
        rel[campo] = [x.strip() for x in rel[campo] if x.strip()][:maximo]
    texto = json.dumps(rel, ensure_ascii=False)
    if _TICKER.search(texto):
        # o gasto já foi registrado pelo agente; o texto não é guardado nem mostrado
        raise ValueError("O relatório citou um ativo específico, o que o Safra não faz. Descartei; peça de novo.")
    executar_query("safra:inserir_relatorio", returning=True, params=(
        mes, texto, resultado["modelo"], resultado["tokens_in"], resultado["tokens_out"], resultado["custo_usd"]))
    return obter_relatorio()
