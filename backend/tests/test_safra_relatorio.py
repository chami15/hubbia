"""Testes do Safra, S6: o relatório do mês, a única parte com LLM. O modelo é sempre simulado (mock só do LLM).
Guardrails provados com `call_count`: um por mês, orçamento e "nada para relatar" não chamam o modelo. Ticker na
saída é recusado; custo nunca sai na resposta da API; o gasto vai para tick_execucoes."""
from datetime import date
from decimal import Decimal as D
from unittest.mock import AsyncMock

import pytest

import resolvers.safra as safra
import resolvers.safra_relatorio as relatorio
from agents.safra import agente, banco_central
from resolvers.safra_simulacao import ConflitoDeEstado
from tests.helpers import resultado_agente, resultado_llm
from utils.query_executor import executar_query

HOJE = date(2026, 11, 27)


def _sql(consulta: str, params=None) -> list[dict]:
    from utils.db import Database
    with Database() as conn:
        conn.execute(consulta, params)
        return conn.fetchall() if conn.get_cur().description else []


def rel(**kw):
    base = dict(resumo="Reserva na metade, fatura dentro do teto.", o_que_mudou=["A reserva subiu."], decisoes=[], atencao=["Fatura de dezembro."])
    base.update(kw)
    return agente.RelatorioDoMes(**base)


@pytest.fixture
def cenario(monkeypatch):
    monkeypatch.setattr(safra, "_hoje", lambda: HOJE)
    monkeypatch.setattr(banco_central, "buscar_cdi", lambda: (D("14"), date(2026, 11, 26)))
    safra.atualizar_config(renda_manual=D("2000"))
    safra.criar_caixinha("Reserva", D("100"), D("6000"), papel="reserva")
    safra.criar_cartao("Nubank", D("3000"), 3, 10, teto_fatura=D("500"))


@pytest.fixture
def modelo(monkeypatch):
    m = AsyncMock(return_value=resultado_agente(rel()))
    monkeypatch.setattr(agente, "gerar_relatorio", m)
    return m


class TestGuardrails:
    async def test_gera_um_e_o_segundo_do_mes_nao_chama_o_modelo(self, cenario, modelo):
        r = await relatorio.gerar_relatorio()
        assert r["mes_referencia"] == date(2026, 11, 1) and r["relatorio"]["resumo"]
        with pytest.raises(ConflitoDeEstado, match="já foi feito"):
            await relatorio.gerar_relatorio()
        assert modelo.call_count == 1

    async def test_sem_orcamento_nao_chama(self, cenario, modelo, monkeypatch):
        # gasto de verdade em tick_execucoes acima do teto global (antes simulava a função antiga do tick)
        from tests.helpers import registrar_gasto
        outro = executar_query("agentes:upsert", returning=True, params=("Pauta", "colaborador", "pauta", None, "{}", 5, 4))[0]["id"]
        registrar_gasto(outro, 5.0)
        with pytest.raises(ConflitoDeEstado, match="orçamento"):
            await relatorio.gerar_relatorio()
        assert modelo.call_count == 0

    async def test_sem_nada_para_relatar_nao_chama(self, modelo, monkeypatch):
        monkeypatch.setattr(safra, "_hoje", lambda: HOJE)
        with pytest.raises(ValueError, match="nada para relatar"):
            await relatorio.gerar_relatorio()
        assert modelo.call_count == 0

    async def test_ticker_na_saida_e_recusado_e_nao_guarda(self, cenario, monkeypatch):
        monkeypatch.setattr(agente, "gerar_relatorio", AsyncMock(return_value=resultado_agente(rel(atencao=["Vale olhar BOVA11."]))))
        with pytest.raises(ValueError, match="ativo específico"):
            await relatorio.gerar_relatorio()
        assert relatorio.obter_relatorio() is None

    async def test_listas_cortadas_em_codigo(self, cenario, monkeypatch):
        longo = rel(o_que_mudou=[f"item {i}" for i in range(9)], atencao=["a", " ", "b", "c", "d"])
        monkeypatch.setattr(agente, "gerar_relatorio", AsyncMock(return_value=resultado_agente(longo)))
        r = (await relatorio.gerar_relatorio())["relatorio"]
        assert len(r["o_que_mudou"]) == 4 and r["atencao"] == ["a", "b", "c"]


class TestContexto:
    async def test_o_modelo_recebe_numeros_ja_calculados(self, cenario, modelo):
        await relatorio.gerar_relatorio()
        mes, dados = modelo.call_args.args
        assert mes == "11/2026"
        assert "reserva de emergência: R$ 6.000,00 de R$ 12.000,00 (faltam R$ 6.000,00)" in dados
        assert "teto R$ 500,00" in dados


class TestAgente:
    async def test_registra_o_gasto_em_tick_execucoes(self, cenario, monkeypatch):
        # o agente do Safra precisa existir no banco: o registro liga o gasto a ele pela especialidade
        safra_id = executar_query("agentes:upsert", returning=True,
                                  params=("Safra", "colaborador", "safra", None, "{}", 6, 3))[0]["id"]
        falso = AsyncMock()
        falso.ainvoke = AsyncMock(return_value=resultado_llm(rel(), tokens_in=1000, tokens_out=200))
        monkeypatch.setattr(agente, "_criar_modelo", lambda: falso)
        await relatorio.gerar_relatorio()
        [gasto] = _sql("SELECT custo_usd, tokens_in, erro FROM tick_execucoes WHERE agente_id = %s", (safra_id,))
        assert (gasto["tokens_in"], gasto["erro"]) == (1000, None) and gasto["custo_usd"] > 0

    async def test_sem_chave_vira_runtime_error_sem_guardar(self, cenario, monkeypatch):
        def explode():
            raise RuntimeError("sem chave da OpenAI")
        monkeypatch.setattr(agente, "_criar_modelo", explode)
        with pytest.raises(RuntimeError, match="relatório do mês"):
            await relatorio.gerar_relatorio()
        assert relatorio.obter_relatorio() is None


class TestHttp:
    def test_custo_nunca_sai_na_resposta(self, client, cenario, modelo):
        r = client.post("/safra/relatorio")
        assert r.status_code == 201
        corpo = r.json()
        assert set(corpo) == {"mes_referencia", "relatorio", "gerado_em"}
        assert set(client.get("/safra/relatorio").json()) == {"mes_referencia", "relatorio", "gerado_em"}
        assert client.post("/safra/relatorio").status_code == 409

    def test_sem_relatorio_ainda(self, client, monkeypatch):
        monkeypatch.setattr(safra, "_hoje", lambda: HOJE)
        assert client.get("/safra/relatorio").json() is None
