"""Orçamento por agente, além do global (feedback da 1ª rodada, docs/produto-comercial.md).

O que se prova:
  * a configuração (lista agente=valor, apelido do personagem, padrão, formato errado não deixa subir);
  * agente A esgota o próprio teto e para; o agente B continua chamando o modelo;
  * o global ainda para tudo, mesmo com cada agente abaixo do seu teto;
  * NENHUMA chamada sai com teto estourado: em cada um dos 11 pontos de chamada (8 módulos), a trava roda antes e o
    modelo nem é criado (contagem no criador do modelo);
  * a rodada do tick pula só quem estourou;
  * o estado para a tela diz quem esgotou, sem valor nenhum.
"""
import importlib
from datetime import date
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock

import pytest

import resolvers.interacao as interacao
import resolvers.tick as tick
from config import settings
from tests.helpers import registrar_gasto, resultado_agente, resultado_llm
from utils import orcamento
from utils.query_executor import executar_query


def _agente(nome: str, especialidade: str) -> int:
    return executar_query("agentes:upsert", returning=True,
                          params=(nome, "colaborador", especialidade, f"Sou {nome}.", "{}", 0, 5))[0]["id"]


@pytest.fixture
def agentes() -> dict[str, int]:
    from scripts import seed
    seed.main()
    return {a["especialidade"]: a["id"] for a in executar_query("agentes:listar")}


class TestConfig:
    def test_padrao_e_lista_com_apelido(self, monkeypatch):
        monkeypatch.setattr(settings, "orcamento_diario_por_agente", " vita=0.2, agenda = 0.10 ,")
        assert orcamento.tetos_por_agente() == {"saude": 0.2, "agenda": 0.10}
        assert orcamento.teto_do_agente("saude") == 0.2
        assert orcamento.teto_do_agente("pauta") == settings.orcamento_diario_agente_padrao_usd == 0.5

    @pytest.mark.parametrize("valor", ["pautas=0.1", "pauta", "pauta=muito", "pauta=-1"])
    def test_formato_errado_nao_deixa_o_backend_subir(self, monkeypatch, valor):
        from main import criar_app  # antes de quebrar a config: importar o main monta o app padrão
        monkeypatch.setattr(settings, "orcamento_diario_por_agente", valor)
        with pytest.raises(ValueError, match="ORCAMENTO_DIARIO_POR_AGENTE"):
            criar_app()


class TestTetos:
    def test_agente_a_esgota_e_o_b_continua(self, agentes):
        registrar_gasto(agentes["pauta"], 0.5)  # bate o teto padrão da Pauta; global (1.0) ainda tem folga
        with pytest.raises(orcamento.OrcamentoEsgotado, match="acabou para Pauta"):
            orcamento.garantir("pauta")
        orcamento.garantir("safra")  # não levanta

    def test_global_ainda_para_tudo(self, agentes):
        # cada um abaixo do próprio teto (0.5), mas a soma passa do global (1.0)
        for esp in ("pauta", "safra", "agenda"):
            registrar_gasto(agentes[esp], 0.35)
        for esp in ("pauta", "safra", "agenda", "norte"):
            with pytest.raises(orcamento.OrcamentoEsgotado, match="do dia acabou"):
                orcamento.garantir(esp)

    def test_teto_configurado_vale_mais_que_o_padrao(self, agentes, monkeypatch):
        monkeypatch.setattr(settings, "orcamento_diario_por_agente", "pauta=0.05")
        registrar_gasto(agentes["pauta"], 0.06)
        assert not orcamento.pode_gastar("pauta") and orcamento.pode_gastar("norte")

    def test_dry_run_e_gasto_de_ontem_nao_contam(self, agentes):
        registrar_gasto(agentes["pauta"], 5.0, dry_run=True)
        from utils.db import Database
        registrar_gasto(agentes["pauta"], 5.0)
        with Database() as conn:
            conn.execute("UPDATE tick_execucoes SET criado_em = now() - interval '2 days' WHERE dry_run = FALSE")
            conn.commit()
        assert orcamento.pode_gastar("pauta")

    async def test_caminho_real_pauta_bloqueada_safra_chama(self, agentes, monkeypatch):
        # pelos resolvers de verdade, com o modelo simulado contando chamadas
        import resolvers.pauta as pauta
        import resolvers.pauta_organizar as org
        import resolvers.safra as safra
        import resolvers.safra_relatorio as relatorio
        from agents.pauta import agente as agente_pauta
        from agents.safra import agente as agente_safra
        from agents.safra import banco_central
        from decimal import Decimal as D

        registrar_gasto(agentes["pauta"], 0.5)
        pauta.registrar_texto("ligar pro contador")
        modelo_pauta = MagicMock()
        monkeypatch.setattr(agente_pauta, "_get_model", modelo_pauta)
        with pytest.raises(pauta.ConflitoDeEstado, match="orçamento"):
            await org.organizar()
        assert modelo_pauta.call_count == 0
        assert pauta.contar_textos()["novas"] == 1  # nada reservado nem marcado como erro

        monkeypatch.setattr(safra, "_hoje", lambda: date(2026, 11, 27))
        monkeypatch.setattr(banco_central, "buscar_cdi", lambda: (D("14"), date(2026, 11, 26)))
        safra.criar_caixinha("Reserva", D("100"), D("6000"), papel="reserva")
        falso = AsyncMock()
        falso.ainvoke = AsyncMock(return_value=resultado_llm(agente_safra.RelatorioDoMes(resumo="ok", o_que_mudou=[], decisoes=[], atencao=[])))
        monkeypatch.setattr(agente_safra, "_criar_modelo", lambda: falso)
        await relatorio.gerar_relatorio()
        assert falso.ainvoke.call_count == 1


# (módulo, função, argumentos, criador do modelo, especialidade que paga)
_PONTOS_DE_CHAMADA = [
    ("agents.agenda.agente", "decidir", ("contexto", "2026-12-01T10:00:00-03:00"), "_get_agente", "agenda"),
    ("agents.financeiro.agente", "gerar_analise", ({},), "_get_model", "financeiro"),
    ("agents.interacao.agente", "gerar_mensagem_social",
     ("p", "Vita", "saude", "Norte", [], None, "fato", False, None, True), "_get_model_social", "saude"),
    ("agents.norte.agente", "escanear_projeto", ([], None, []), "_get_model_scan", "norte"),
    ("agents.norte.agente", "gerar_card", ({}, {}, []), "_get_model_card", "norte"),
    ("agents.pauta.agente", "organizar_lote", ("prompt",), "_get_model", "pauta"),
    ("agents.safra.agente", "gerar_relatorio", ("11/2026", "dados"), "_criar_modelo", "safra"),
    ("agents.saude.agente", "estimar_macros_texto", ("arroz", "almoco", {}), "_get_model_macro", "saude"),
    ("agents.saude.agente", "estimar_macros_foto", ("aGk=", "image/png", "almoco", {}), "_get_model_macro", "saude"),
    ("agents.saude.agente", "gerar_plano_dieta", ({},), "_get_model_plano", "saude"),
    ("agents.saude.agente", "gerar_relatorio_semanal", ({},), "_get_model_relatorio", "saude"),
]


class TestNenhumaChamadaComTetoEstourado:
    @pytest.mark.parametrize("modulo, funcao, args, criador, esp", _PONTOS_DE_CHAMADA, ids=[f"{p[0].split('.')[1]}.{p[1]}" for p in _PONTOS_DE_CHAMADA])
    async def test_teto_do_agente(self, agentes, monkeypatch, modulo, funcao, args, criador, esp):
        mod = importlib.import_module(modulo)
        cria = MagicMock(side_effect=AssertionError("modelo criado com teto estourado"))
        monkeypatch.setattr(mod, criador, cria)
        registrar_gasto(agentes[esp], 0.5)
        with pytest.raises(orcamento.OrcamentoEsgotado):
            await getattr(mod, funcao)(*args)
        assert cria.call_count == 0

    @pytest.mark.parametrize("modulo, funcao, args, criador, esp", _PONTOS_DE_CHAMADA[:1] + _PONTOS_DE_CHAMADA[5:7])
    async def test_teto_global(self, agentes, monkeypatch, modulo, funcao, args, criador, esp):
        mod = importlib.import_module(modulo)
        cria = MagicMock()
        monkeypatch.setattr(mod, criador, cria)
        outro = "norte" if esp != "norte" else "pauta"
        registrar_gasto(agentes[outro], 1.0)  # outro agente gastou o dia de todos
        with pytest.raises(orcamento.OrcamentoEsgotado, match="do dia acabou"):
            await getattr(mod, funcao)(*args)
        assert cria.call_count == 0

    def test_todo_ainvoke_dos_agentes_tem_a_trava(self):
        # agente novo que esquecer a trava aparece aqui: um ainvoke a mais que garantir no mesmo módulo
        import pathlib
        raiz = pathlib.Path(__file__).resolve().parent.parent / "agents"
        for arq in raiz.glob("*/agente.py"):
            texto = arq.read_text(encoding="utf-8")
            chamadas = texto.count(".ainvoke(")
            travas = texto.count("orcamento.garantir(")
            # a Pauta passa todas as chamadas por um _chamar só (1 ainvoke, 1 trava)
            assert travas >= chamadas, f"{arq.parent.name}: {chamadas} ainvoke e {travas} travas"
        # um ponto da tabela acima por ainvoke: agente novo (ou chamada nova) precisa entrar lá para ser testado
        assert len(_PONTOS_DE_CHAMADA) == sum(
            p.read_text(encoding="utf-8").count(".ainvoke(") for p in raiz.glob("*/agente.py")
        )


class TestRodadaDoTick:
    async def test_quem_estourou_para_e_os_outros_seguem(self, agentes, monkeypatch):
        handlers = {}
        for esp in ("pauta", "safra"):
            handlers[esp] = {"checar": MagicMock(return_value={"x": 1}), "descrever": MagicMock(return_value="t"),
                             "executar": AsyncMock(return_value=None), "custa_llm": True}
        monkeypatch.setattr(interacao, "_HANDLERS_TRABALHO", handlers)
        monkeypatch.setattr(settings, "agentes_ativos", "pauta,safra,agenda")
        social = AsyncMock(return_value=resultado_agente(SimpleNamespace(conteudo="oi")))
        monkeypatch.setattr(interacao.agente_interacao, "gerar_mensagem_social", social)
        monkeypatch.setattr(interacao.random, "random", lambda: 0.0)

        # tetos pequenos: a soma (0.2) fica longe do global, para provar o teto POR AGENTE e não o global
        monkeypatch.setattr(settings, "orcamento_diario_por_agente", "pauta=0.1,agenda=0.1")
        registrar_gasto(agentes["pauta"], 0.1)
        registrar_gasto(agentes["agenda"], 0.1)
        tick.avancar_tick()
        rodada = await interacao.processar_tick_completo()

        assert handlers["pauta"]["checar"].call_count == 0 and handlers["pauta"]["executar"].call_count == 0
        assert handlers["safra"]["executar"].call_count == 1
        # agenda (sem trabalho aqui) estourou: não puxa papo. Ninguém fala por quem estourou
        assert all(c.args[2] not in ("pauta", "agenda") for c in social.call_args_list)
        avisos = {i["agente_nome"]: i.get("aviso") for i in rodada["interacoes"]}
        assert "acabou" in avisos["Pauta"] and "acabou" in avisos["Agenda"] and not avisos["Safra"]


class TestEstadoParaATela:
    def test_diz_quem_esgotou_sem_valor(self, client, agentes):
        registrar_gasto(agentes["pauta"], 0.5)
        corpo = client.get("/tick/orcamento/estado").json()
        assert corpo == {"global_esgotado": False, "agentes_esgotados": ["pauta"]}
        registrar_gasto(agentes["norte"], 0.6)
        assert client.get("/tick/orcamento/estado").json()["global_esgotado"] is True
