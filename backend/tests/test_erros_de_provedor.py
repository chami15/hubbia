"""Falha de provedor (OpenAI, GitHub) chega à tela com frase limpa e 502; o texto cru fica só no log (issue #40)."""
import logging
from unittest.mock import MagicMock, patch

import pytest
import requests
from openai import OpenAIError

from agents.norte import github_client
from utils.erros import ErroDeProvedor

CRU = "Incorrect API key provided: sk-proj-ABC123. request id req_999 org-xyz"


class TestRegressoes:
    async def test_regressao_erro_cru_da_openai_ia_para_a_tela(self, client, caplog):
        # O agente embrulhava a falha como RuntimeError(f"...: {exc}") e o router mandava str(exc) na `detail`: o testador
        # via a mensagem inteira da OpenAI (pedaço de chave, id de requisição) e o recado de conferir o backend/.env.
        from resolvers import pauta as resolver_pauta
        import agents.pauta.agente as agente

        resolver_pauta.registrar_texto("comprar café")
        agente._modelos.clear()
        modelo = MagicMock()
        modelo.ainvoke.side_effect = OpenAIError(CRU)
        with patch.object(agente, "_get_model", return_value=modelo), caplog.at_level(logging.WARNING, "hubbia.provedor"):
            r = client.post("/pauta/organizar")
        assert r.status_code == 502
        detail = r.json()["detail"]
        assert "sk-proj" not in detail and "req_999" not in detail and ".env" not in detail
        assert "Tente de novo" in detail
        assert "sk-proj-ABC123" in caplog.text  # o detalhe não se perde: vai para o log do servidor

    def test_regressao_openai_solto_dizia_para_conferir_o_env(self, client):
        # Sem chave, o erro sai ao criar o modelo, fora dos agentes: o tratador global devolvia 422 com o texto cru.
        import agents.pauta.agente as agente
        from resolvers import pauta as resolver_pauta

        resolver_pauta.registrar_texto("algo")
        agente._modelos.clear()
        with patch("agents._shared.modelo.init_chat_model", side_effect=OpenAIError(CRU)):
            r = client.post("/pauta/organizar")
        agente._modelos.clear()
        assert r.status_code == 502 and "sk-proj" not in r.json()["detail"]


class TestGitHub:
    def _sessao(self, monkeypatch, **kw):
        sessao = MagicMock(**kw)
        monkeypatch.setattr(github_client, "_get_sessao", lambda: sessao)
        return sessao

    def test_regressao_github_sem_timeout_pendurava_a_api(self, monkeypatch):
        # #37: `requests` sem timeout espera para sempre; cada chamada pendurada segurava uma thread do backend.
        sessao = self._sessao(monkeypatch)
        sessao.get.return_value = MagicMock(status_code=200)
        github_client._get("/repos/a/b")
        assert sessao.get.call_args.kwargs["timeout"] == github_client.TEMPO_LIMITE_S

    def test_timeout_vira_erro_claro_sem_nova_tentativa(self, monkeypatch):
        sessao = self._sessao(monkeypatch)
        sessao.get.side_effect = requests.Timeout("read timed out")
        with pytest.raises(ErroDeProvedor, match="não respondeu a tempo"):
            github_client._get("/repos/a/b")
        assert sessao.get.call_count == 1

    def test_corpo_cru_do_github_nao_vai_na_mensagem(self, monkeypatch):
        sessao = self._sessao(monkeypatch)
        sessao.get.return_value = MagicMock(status_code=403, text='{"message":"Bad credentials","documentation_url":"x"}')
        with pytest.raises(ErroDeProvedor) as exc:
            github_client._get("/repos/a/b")
        assert "Bad credentials" not in str(exc.value) and exc.value.status == 403

    def test_404_continua_sendo_arquivo_que_nao_existe(self, monkeypatch):
        sessao = self._sessao(monkeypatch)
        sessao.get.return_value = MagicMock(status_code=404, text="Not Found")
        assert github_client.obter_readme("a", "b", "main") is None
