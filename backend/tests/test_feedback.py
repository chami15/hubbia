"""Feedback do testador: POST /feedback grava tipo, título, descrição e só contexto técnico (painel, versão).
Sem LLM. O que se prova: validação (422 com frase legível), que nada além disso é guardado, e que funciona no modo
produto (só a Pauta ligada)."""
import pytest
from fastapi.testclient import TestClient

from config import settings
from resolvers import feedback
from utils.query_executor import executar_query


def _linhas() -> list[dict]:
    from utils.db import Database
    with Database() as conn:
        conn.execute("SELECT * FROM feedbacks ORDER BY id")
        return conn.fetchall()


class TestEnviar:
    def test_grava_com_contexto_tecnico(self, client):
        r = client.post("/feedback", json={"tipo": "bug", "titulo": "  O botão\nsome  ", "descricao": " detalhe ",
                                           "painel": "pauta", "versao_app": "0.6.0+abc123"})
        assert r.status_code == 201 and r.json()["recebido"] is True
        [f] = _linhas()
        assert (f["tipo"], f["titulo"], f["descricao"], f["painel"], f["versao_app"]) == ("bug", "O botão some", "detalhe", "pauta", "0.6.0+abc123")
        assert f["criado_em"] is not None and f["lido_em"] is None

    def test_descricao_e_opcional(self, client):
        assert client.post("/feedback", json={"tipo": "sugestao", "titulo": "Modo escuro"}).status_code == 201

    @pytest.mark.parametrize("corpo, trecho", [
        ({"tipo": "elogio", "titulo": "x"}, "Tipo"),
        ({"tipo": "bug", "titulo": "   "}, "título"),
        ({"tipo": "bug", "titulo": "x" * 121}, "120"),
        ({"tipo": "bug", "titulo": "x", "descricao": "y" * 5001}, "5000"),
    ])
    def test_invalido_422_com_frase(self, client, corpo, trecho):
        r = client.post("/feedback", json=corpo)
        assert r.status_code == 422 and trecho in r.json()["detail"]
        assert _linhas() == []

    def test_contexto_estranho_vira_nulo_nunca_texto_livre(self, client):
        # o navegador manda o que quiser nesses campos: só valor conhecido/curto entra
        client.post("/feedback", json={"tipo": "outro", "titulo": "t", "painel": "minha tarefa secreta",
                                       "versao_app": "1.0 <script>"})
        [f] = _linhas()
        assert f["painel"] is None and f["versao_app"] is None

    def test_nada_da_pauta_vai_junto(self, client):
        from resolvers import pauta
        pauta.registrar_texto("texto pessoal que não pode vazar")
        client.post("/feedback", json={"tipo": "bug", "titulo": "t", "painel": "pauta"})
        [f] = _linhas()
        assert "texto pessoal" not in repr(f)
        assert set(f) == {"id", "tipo", "titulo", "descricao", "painel", "versao_app", "criado_em", "lido_em"}

    def test_funciona_no_modo_produto(self, monkeypatch):
        monkeypatch.setattr(settings, "agentes_ativos", "pauta")
        from main import criar_app
        assert TestClient(criar_app()).post("/feedback", json={"tipo": "bug", "titulo": "t"}).status_code == 201


class TestLerNovos:
    def test_lista_novos_e_marca_lidos(self):
        a = feedback.registrar("bug", "um", "", None, None)
        b = feedback.registrar("aviso", "dois", "", None, None)
        assert [f["id"] for f in feedback.listar_novos()] == [a["id"], b["id"]]
        assert feedback.marcar_lidos([a["id"]]) == 1
        assert [f["id"] for f in feedback.listar_novos()] == [b["id"]]
        assert feedback.marcar_lidos([]) == 0
        assert executar_query("feedbacks:listar_novos")[0]["titulo"] == "dois"
