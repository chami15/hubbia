"""Produto de teste (docs/produto-comercial.md): AGENTES_ATIVOS, CORS por config e seed vazio.

O que se prova:
  * agente desligado não tem rota (404), não aparece em /agentes e /agentes/ativos diz quem está ligado;
  * NENHUMA chamada de LLM sai por agente desligado na rodada do tick, no tick automático e no papo social. A prova
    conta as chamadas em dois níveis: os handlers de trabalho/social (mockados) e o `init_chat_model` de TODOS os
    módulos de agente (se algum caminho escapar do mock e tentar criar modelo, a contagem pega). O caso de controle
    (todos ligados) roda o mesmo cenário e vê os mocks chamados: sem ele, "zero chamadas" podia ser só cenário vazio;
  * o banco recém-semeado com --vazio não tem dado pessoal nenhum;
  * CORS sai do .env.
"""
import importlib
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock

import pytest
from fastapi.testclient import TestClient

import resolvers.interacao as interacao
import resolvers.tick as tick
from config import settings
from tests.helpers import resultado_agente
from utils import agentes_ativos
from utils.query_executor import executar_query

_MODULOS_COM_LLM = [
    "agents.agenda.agente", "agents.pauta.agente", "agents.norte.agente", "agents.safra.agente",
    "agents.saude.agente", "agents.interacao.agente", "agents.financeiro.agente",
]


@pytest.fixture
def produto(monkeypatch):
    monkeypatch.setattr(settings, "agentes_ativos", "pauta")


def _app():
    from main import criar_app
    return TestClient(criar_app())


def _semear_todos():
    from scripts import seed
    seed.main()


class TestConfig:
    def test_padrao_e_todos(self):
        assert settings.agentes_ativos == "todos"
        assert agentes_ativos.ativos() == list(agentes_ativos.AGENTES_CONHECIDOS)
        assert not agentes_ativos.modo_produto()

    def test_lista_com_apelido_espaco_e_maiuscula(self, monkeypatch):
        monkeypatch.setattr(settings, "agentes_ativos", " Vita, pauta ,MOTRIZ")
        assert agentes_ativos.ativos() == ["saude", "infra", "pauta"]
        assert agentes_ativos.modo_produto()

    @pytest.mark.parametrize("valor", ["pautas", "pauta,xyz", ",", " , "])
    def test_nome_desconhecido_ou_vazio_nao_deixa_o_backend_subir(self, monkeypatch, valor):
        monkeypatch.setattr(settings, "agentes_ativos", valor)
        with pytest.raises(ValueError, match="AGENTES_ATIVOS"):
            _app()

    def test_chefe_sempre_ativo_e_desconhecido_so_no_modo_todos(self, produto):
        assert agentes_ativos.esta_ativo("chefe")
        assert not agentes_ativos.esta_ativo("teste")


class TestRotas:
    def test_padrao_monta_todos(self):
        c = _app()
        rotas = {r.path for r in c.app.routes}
        for prefixo in ("/financeiro", "/agenda", "/saude", "/norte", "/infra", "/pauta", "/safra"):
            assert any(p.startswith(prefixo) for p in rotas), prefixo

    def test_modo_produto_so_monta_a_pauta(self, produto):
        c = _app()
        rotas = {r.path for r in c.app.routes}
        assert any(p.startswith("/pauta") for p in rotas)
        for prefixo in ("/financeiro", "/agenda", "/saude", "/norte", "/infra", "/safra"):
            assert not any(p.startswith(prefixo) for p in rotas), prefixo
        # rota que gasta LLM de agente desligado: 404, nem chega no resolver
        assert c.post("/safra/relatorio").status_code == 404
        assert c.post("/norte/projetos/1/cards/gerar").status_code == 404
        assert c.get("/pauta/frentes").status_code == 200
        # o escritório continua
        for rota in ("/agentes", "/agentes/ativos", "/tick/atual", "/relogio", "/health"):
            assert c.get(rota).status_code == 200, rota

    def test_agentes_ativos_e_listagem(self, produto):
        _semear_todos()
        c = _app()
        assert c.get("/agentes/ativos").json() == {"especialidades": ["pauta"], "modo_produto": True}
        assert {a["especialidade"] for a in c.get("/agentes").json()} == {"chefe", "pauta"}

    def test_agentes_ativos_no_padrao(self, client):
        corpo = client.get("/agentes/ativos").json()
        assert corpo["modo_produto"] is False and "safra" in corpo["especialidades"]


@pytest.fixture
def llm_contado(monkeypatch):
    """Todo caminho de LLM contado: handlers de trabalho, papo social e a criação de modelo em todo módulo de agente."""
    criacoes = MagicMock(side_effect=AssertionError("init_chat_model chamado: caminho de LLM fora dos mocks"))
    for nome in _MODULOS_COM_LLM:
        modulo = importlib.import_module(nome)
        monkeypatch.setattr(modulo, "init_chat_model", criacoes)

    handlers = {}
    for esp, h in interacao._HANDLERS_TRABALHO.items():
        falso = {
            "checar": MagicMock(return_value={"motivo": esp}),
            "descrever": MagicMock(return_value=f"trabalho de {esp}"),
            "executar": AsyncMock(return_value=None),
            "custa_llm": h["custa_llm"],
        }
        handlers[esp] = falso
    monkeypatch.setattr(interacao, "_HANDLERS_TRABALHO", handlers)
    social = AsyncMock(return_value=resultado_agente(SimpleNamespace(conteudo="oi")))
    monkeypatch.setattr(interacao.agente_interacao, "gerar_mensagem_social", social)
    # todo mundo quer falar: se algum desligado entrasse no social, o mock seria chamado
    monkeypatch.setattr(interacao.random, "random", lambda: 0.0)
    return SimpleNamespace(criacoes=criacoes, handlers=handlers, social=social)


def _chamados(llm) -> set[str]:
    return {esp for esp, h in llm.handlers.items() if h["checar"].call_count or h["executar"].call_count}


class TestNenhumLLMPorAgenteDesligado:
    async def test_controle_todos_ligados_chamam(self, llm_contado):
        _semear_todos()
        tick.avancar_tick()
        await interacao.processar_tick_completo()
        assert _chamados(llm_contado) == set(interacao._HANDLERS_TRABALHO)
        assert llm_contado.criacoes.call_count == 0

    async def test_rodada_do_tick_so_a_pauta(self, produto, llm_contado):
        _semear_todos()  # banco com todos os agentes: o filtro é a config, não o banco
        tick.avancar_tick()
        rodada = await interacao.processar_tick_completo()
        assert _chamados(llm_contado) == {"pauta"}
        assert llm_contado.handlers["pauta"]["executar"].call_count == 1
        for esp, h in llm_contado.handlers.items():
            if esp != "pauta":
                assert h["checar"].call_count == 0 and h["executar"].call_count == 0, esp
        assert llm_contado.social.call_count == 0  # sozinha, a Pauta não tem com quem falar
        assert llm_contado.criacoes.call_count == 0
        assert [i["agente_nome"] for i in rodada["interacoes"]] == ["Pauta"]

    async def test_social_so_entre_ligados(self, monkeypatch, llm_contado):
        # dois ligados sem trabalho: os dois falam, só entre si (ou com o chefe), nunca com um desligado
        monkeypatch.setattr(settings, "agentes_ativos", "pauta,safra")
        for h in llm_contado.handlers.values():
            h["checar"].return_value = None
        _semear_todos()
        tick.avancar_tick()
        rodada = await interacao.processar_tick_completo()
        falaram = {i["agente_nome"] for i in rodada["interacoes"] if i["tipo"] == "social"}
        destinos = {i["destinatario_nome"] for i in rodada["interacoes"] if i["destinatario_nome"]}
        assert falaram == {"Pauta", "Safra"}
        assert destinos <= {"Pauta", "Safra", "Você"}
        assert llm_contado.social.call_count == 2
        especialidades_que_falaram = {c.args[2] for c in llm_contado.social.call_args_list}
        assert especialidades_que_falaram == {"pauta", "safra"}

    async def test_tick_automatico_so_a_pauta(self, produto, llm_contado, monkeypatch):
        import resolvers.tick_automatico as auto
        monkeypatch.setattr(auto.relogio, "expediente_agora", lambda: True)
        _semear_todos()
        resposta = await auto.tentar_tick_automatico()
        assert resposta["executado"] is True
        assert _chamados(llm_contado) == {"pauta"}
        assert llm_contado.social.call_count == 0 and llm_contado.criacoes.call_count == 0

    async def test_motriz_desligado_tambem_nao_roda(self, produto, llm_contado):
        # o Motriz não gasta LLM, mas desligado é desligado: não manda aviso nenhum
        _semear_todos()
        tick.avancar_tick()
        await interacao.processar_tick_completo()
        assert llm_contado.handlers["infra"]["checar"].call_count == 0


class TestSeedVazio:
    # tabelas que o seed vazio PODE preencher: estrutura do app, nada que o chefe escreveu. As da Pauta só com os
    # exemplos inventados e marcados (migration 026); o teste abaixo confere que não há linha fora disso.
    _PERMITIDAS = {"agentes", "relacionamentos", "frentes", "schema_migrations",
                   "tarefas", "anotacoes", "checklist_itens", "contexto_topicos"}

    def _tabelas_com_dado(self) -> dict[str, int]:
        from utils.db import Database
        with Database() as conn:
            conn.execute("SELECT tablename FROM pg_tables WHERE schemaname = 'public'")
            nomes = [r["tablename"] for r in conn.fetchall()]
            cheias = {}
            for nome in nomes:
                conn.execute(f'SELECT count(*) AS n FROM "{nome}"')
                n = conn.fetchall()[0]["n"]
                if n:
                    cheias[nome] = n
        return cheias

    def test_banco_novo_so_com_o_necessario(self, produto):
        from scripts import seed
        seed.main(vazio=True)
        cheias = self._tabelas_com_dado()
        assert set(cheias) <= self._PERMITIDAS, f"seed vazio escreveu em: {set(cheias) - self._PERMITIDAS}"
        assert {a["especialidade"] for a in executar_query("agentes:listar")} == {"chefe", "pauta"}
        assert [f["nome"] for f in executar_query("frentes:listar_ativas")] == ["trabalho", "faculdade", "pessoal"]
        assert executar_query("eventos_mundo:contar")[0]["total"] == 0
        from utils.db import Database
        with Database() as conn:
            conn.execute("SELECT (SELECT count(*) FROM tarefas WHERE NOT exemplo) + (SELECT count(*) FROM anotacoes WHERE NOT exemplo) AS n")
            assert conn.fetchall()[0]["n"] == 0  # da Pauta, só exemplo

    def test_agentes_sem_dado_pessoal(self, produto):
        # o que vai na linha do agente é personagem, não a vida do chefe: nome do chefe é o genérico "Você"
        from scripts import seed
        seed.main(vazio=True)
        chefe = next(a for a in executar_query("agentes:listar") if a["tipo"] == "chefe")
        assert chefe["nome"] == "Você"

    def test_idempotente_e_recria_frentes_se_todas_sumiram(self, produto):
        from scripts import seed
        from utils.db import Database
        with Database() as conn:
            conn.execute("UPDATE frentes SET ativa = false")
            conn.commit()
        seed.main(vazio=True)
        seed.main(vazio=True)
        assert [f["nome"] for f in executar_query("frentes:listar_ativas")] == ["trabalho", "faculdade", "pessoal"]
        assert len(executar_query("agentes:listar")) == 2


class TestCors:
    def test_origem_do_env(self, monkeypatch):
        monkeypatch.setattr(settings, "cors_origins", "https://ana.exemplo.com/, https://b.exemplo.com")
        c = _app()
        ok = c.options("/health", headers={"Origin": "https://ana.exemplo.com", "Access-Control-Request-Method": "GET"})
        assert ok.headers.get("access-control-allow-origin") == "https://ana.exemplo.com"
        fora = c.options("/health", headers={"Origin": "http://localhost:5173", "Access-Control-Request-Method": "GET"})
        assert "access-control-allow-origin" not in fora.headers

    def test_padrao_e_o_vite_local(self):
        assert settings.lista_cors_origins() == ["http://localhost:5173", "http://localhost:3000"]
