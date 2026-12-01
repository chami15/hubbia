"""Agenda: o cartão de confirmação sai do payload, e payload inválido não vira ação pendente.

Feedback da 1ª rodada (docs/produto-comercial.md): o chefe confirmava a FRASE do LLM e o Google executava o PAYLOAD,
sem nada conferindo se batiam. O que se prova aqui: por tipo de ação, o que é aceito, normalizado e recusado; que a
recusa não grava pendência nem chama o Google para escrever; e que o cartão vem dos campos, não da frase."""
from unittest.mock import AsyncMock, MagicMock, patch

import pytest

import resolvers.agenda as agenda
from resolvers.agenda_proposta import PropostaInvalida, cartao, validar
from utils.query_executor import executar_query

EVENTO_NO_GOOGLE = {
    "id": "ev1",
    "summary": "Dentista",
    "start": {"dateTime": "2026-12-03T09:00:00-03:00"},
    "end": {"dateTime": "2026-12-03T10:00:00-03:00"},
}


def _obter(evento=EVENTO_NO_GOOGLE):
    return MagicMock(return_value=evento)


def _sem_evento():
    return MagicMock(side_effect=RuntimeError("404 Not Found"))


class TestValidarCriar:
    def test_valido_normaliza_e_descarta_o_resto(self):
        limpo = validar("criar_evento", {
            "titulo": "  Jantar  ", "inicio_iso": "2026-12-05T20:00:00-03:00", "fim_iso": "2026-12-05T22:00:00-03:00",
            "qualquer_coisa": "o LLM inventou", "evento_atual": {"titulo": "falso"},
        }, _obter())
        assert limpo == {"titulo": "Jantar", "inicio_iso": "2026-12-05T20:00:00-03:00", "fim_iso": "2026-12-05T22:00:00-03:00"}

    def test_horario_sem_fuso_ganha_o_fuso_padrao(self):
        # o Google recusa horário sem fuso: deixar passar só adiava o erro para depois do "confirmar"
        limpo = validar("criar_evento", {"titulo": "Jantar", "inicio_iso": "2026-12-05T20:00:00", "fim_iso": "2026-12-05T22:00:00"}, _obter())
        assert limpo["inicio_iso"] == "2026-12-05T20:00:00-03:00"

    @pytest.mark.parametrize("payload, motivo", [
        ({"inicio_iso": "2026-12-05T20:00:00-03:00", "fim_iso": "2026-12-05T22:00:00-03:00"}, "título"),
        ({"titulo": "  ", "inicio_iso": "2026-12-05T20:00:00-03:00", "fim_iso": "2026-12-05T22:00:00-03:00"}, "título"),
        ({"titulo": "Jantar", "fim_iso": "2026-12-05T22:00:00-03:00"}, "início"),
        ({"titulo": "Jantar", "inicio_iso": "2026-12-05T20:00:00-03:00"}, "fim"),
        ({"titulo": "Jantar", "inicio_iso": "sábado 20h", "fim_iso": "2026-12-05T22:00:00-03:00"}, "não é uma data"),
        ({"titulo": "Jantar", "inicio_iso": "2026-12-05T22:00:00-03:00", "fim_iso": "2026-12-05T20:00:00-03:00"}, "antes"),
        ({"titulo": "Jantar", "inicio_iso": "2026-12-05T20:00:00-03:00", "fim_iso": "2026-12-05T20:00:00-03:00"}, "antes"),
        ({"titulo": "Jantar", "inicio_iso": "2026-12-05T20:00:00-03:00", "fim_iso": "2027-12-05T22:00:00-03:00"}, "24 horas"),
        ({"titulo": 123, "inicio_iso": "2026-12-05T20:00:00-03:00", "fim_iso": "2026-12-05T22:00:00-03:00"}, "título"),
    ])
    def test_invalido(self, payload, motivo):
        with pytest.raises(PropostaInvalida, match=motivo):
            validar("criar_evento", payload, _obter())

    @pytest.mark.parametrize("acao, payload", [(None, {}), ("apagar_tudo", {}), ("criar_evento", None), ("criar_evento", "texto")])
    def test_tipo_ou_formato_desconhecido(self, acao, payload):
        with pytest.raises(PropostaInvalida):
            validar(acao, payload, _obter())


class TestValidarMoverECancelar:
    def test_mover_pega_titulo_e_horario_atual_do_google(self):
        obter = _obter()
        limpo = validar("mover_evento", {
            "evento_id": "ev1", "novo_inicio_iso": "2026-12-04T09:00:00-03:00", "novo_fim_iso": "2026-12-04T10:00:00-03:00",
            "titulo": "Reunião com o presidente",  # o LLM escreveu outro título: não vale
        }, obter)
        obter.assert_called_once_with("ev1")
        assert limpo["evento_atual"] == {"titulo": "Dentista", "inicio_iso": "2026-12-03T09:00:00-03:00", "fim_iso": "2026-12-03T10:00:00-03:00"}
        assert "titulo" not in limpo

    @pytest.mark.parametrize("payload, motivo", [
        ({"novo_inicio_iso": "2026-12-04T09:00:00-03:00", "novo_fim_iso": "2026-12-04T10:00:00-03:00"}, "evento_id"),
        ({"evento_id": "ev1", "novo_fim_iso": "2026-12-04T10:00:00-03:00"}, "início"),
        ({"evento_id": "ev1", "novo_inicio_iso": "2026-12-04T11:00:00-03:00", "novo_fim_iso": "2026-12-04T10:00:00-03:00"}, "antes"),
    ])
    def test_mover_invalido(self, payload, motivo):
        with pytest.raises(PropostaInvalida, match=motivo):
            validar("mover_evento", payload, _obter())

    def test_evento_que_nao_existe_e_invalido(self):
        payload = {"evento_id": "inventado", "novo_inicio_iso": "2026-12-04T09:00:00-03:00", "novo_fim_iso": "2026-12-04T10:00:00-03:00"}
        with pytest.raises(PropostaInvalida, match="não achei o evento"):
            validar("mover_evento", payload, _sem_evento())
        with pytest.raises(PropostaInvalida, match="não existe mais"):
            validar("cancelar_evento", {"evento_id": "ev1"}, _obter({**EVENTO_NO_GOOGLE, "status": "cancelled"}))

    def test_cancelar_so_precisa_do_id(self):
        limpo = validar("cancelar_evento", {"evento_id": "ev1"}, _obter())
        assert limpo == {"evento_id": "ev1", "evento_atual": {"titulo": "Dentista", "inicio_iso": "2026-12-03T09:00:00-03:00", "fim_iso": "2026-12-03T10:00:00-03:00"}}
        with pytest.raises(PropostaInvalida, match="evento_id"):
            validar("cancelar_evento", {}, _obter())


class TestCartao:
    def test_criar_mover_cancelar(self):
        assert cartao("criar_evento", {"titulo": "Jantar", "inicio_iso": "a", "fim_iso": "b"}) == {
            "acao": "criar", "titulo": "Jantar", "inicio_iso": "a", "fim_iso": "b"}
        mover = validar("mover_evento", {"evento_id": "ev1", "novo_inicio_iso": "2026-12-04T09:00:00-03:00",
                                         "novo_fim_iso": "2026-12-04T10:00:00-03:00"}, _obter())
        assert cartao("mover_evento", mover) == {
            "acao": "mover", "titulo": "Dentista",
            "inicio_iso": "2026-12-04T09:00:00-03:00", "fim_iso": "2026-12-04T10:00:00-03:00",
            "de_inicio_iso": "2026-12-03T09:00:00-03:00", "de_fim_iso": "2026-12-03T10:00:00-03:00"}
        assert cartao("cancelar_evento", validar("cancelar_evento", {"evento_id": "ev1"}, _obter()))["acao"] == "cancelar"

    def test_payload_antigo_sem_validacao_nao_tem_cartao(self):
        assert cartao("mover_evento", {"evento_id": "ev1", "novo_inicio_iso": "a", "novo_fim_iso": "b"}) is None
        assert cartao("criar_evento", {"titulo": "x"}) is None


class _Decisao:
    def __init__(self, acao, payload, mensagem="Marquei o jantar sábado às 20h. Confirma?"):
        self.tipo, self.acao, self.payload, self.mensagem = "proposta", acao, payload, mensagem


class TestNoFluxoDaAgenda:
    async def test_proposta_valida_devolve_cartao_do_payload_e_nao_da_frase(self, agente_agenda_id):
        # a frase diz "sábado às 20h", o payload diz sexta 19h: o cartão mostra o que vai ser executado
        decisao = _Decisao("criar_evento", {"titulo": "Jantar", "inicio_iso": "2026-12-04T19:00:00-03:00", "fim_iso": "2026-12-04T21:00:00-03:00"})
        with patch("resolvers.agenda.decidir", new=AsyncMock(return_value=decisao)):
            r = await agenda.processar_mensagem("marca um jantar")
        assert r["aguardando_confirmacao"] is True
        assert r["cartao"] == {"acao": "criar", "titulo": "Jantar", "inicio_iso": "2026-12-04T19:00:00-03:00", "fim_iso": "2026-12-04T21:00:00-03:00"}
        fala = [f for f in agenda.obter_conversa()["falas"] if f["acao_pendente_id"]][0]
        assert fala["cartao"] == r["cartao"]
        assert executar_query("acoes_pendentes:buscar_por_id", params=(r["acao_pendente_id"],))[0]["payload"]["pedido_original"] == "marca um jantar"

    async def test_payload_invalido_nao_vira_pendencia_e_o_chefe_ve_o_motivo(self, agente_agenda_id, caplog):
        decisao = _Decisao("criar_evento", {"titulo": "Jantar", "fim_iso": "2026-12-04T21:00:00-03:00"})
        with patch("resolvers.agenda.decidir", new=AsyncMock(return_value=decisao)) as llm, \
             patch("resolvers.agenda.google_calendar.criar_evento_real") as escrever:
            r = await agenda.processar_mensagem("marca um jantar")
            # "sim" depois não executa nada: não ficou pendência para confirmar
            await agenda.processar_mensagem("sim")
        assert r["acao_pendente_id"] is None and r["aguardando_confirmacao"] is False
        assert "faltou o horário de início" in r["mensagem"] and r["erro_proposta"]
        assert "proposta recusada" in caplog.text
        assert escrever.call_count == 0
        assert llm.call_count == 2  # uma por mensagem do chefe; nenhuma tentativa extra sozinha
        from utils.db import Database
        with Database() as conn:
            conn.execute("SELECT count(*) AS n FROM acoes_pendentes WHERE tipo <> 'aguardando_info'")
            assert conn.fetchall()[0]["n"] == 0
        falas = agenda.obter_conversa()["falas"]
        assert any("Não montei a proposta" in f["texto"] for f in falas)

    async def test_mover_evento_inexistente_nao_vira_pendencia(self, agente_agenda_id):
        decisao = _Decisao("mover_evento", {"evento_id": "x", "novo_inicio_iso": "2026-12-04T09:00:00-03:00", "novo_fim_iso": "2026-12-04T10:00:00-03:00"})
        with patch("resolvers.agenda.decidir", new=AsyncMock(return_value=decisao)), \
             patch("resolvers.agenda.google_calendar.obter_evento", side_effect=RuntimeError("404")):
            r = await agenda.processar_mensagem("muda o dentista para quinta")
        assert r["acao_pendente_id"] is None and "não achei o evento" in r["mensagem"]

    async def test_executa_exatamente_o_payload_validado(self, agente_agenda_id):
        decisao = _Decisao("criar_evento", {"titulo": "Jantar", "inicio_iso": "2026-12-04T19:00:00", "fim_iso": "2026-12-04T21:00:00", "lixo": 1})
        with patch("resolvers.agenda.decidir", new=AsyncMock(return_value=decisao)):
            r = await agenda.processar_mensagem("marca um jantar")
        with patch("resolvers.agenda.google_calendar.criar_evento_real", return_value={"id": "e1"}) as escrever:
            agenda.confirmar_acao(r["acao_pendente_id"])
        escrever.assert_called_once_with(titulo="Jantar", inicio_iso="2026-12-04T19:00:00-03:00",
                                         fim_iso="2026-12-04T21:00:00-03:00", descricao=None)

    async def test_acao_antiga_sem_payload_valido_nao_executa(self, agente_agenda_id):
        # gravada antes desta validação: sem cartão, o chefe não viu o que seria feito
        rows = executar_query("acoes_pendentes:inserir", returning=True,
                              params=(agente_agenda_id, "criar_evento", "Jantar? Confirma?", '{"titulo": "Jantar"}'))
        with patch("resolvers.agenda.google_calendar.criar_evento_real") as escrever:
            r = agenda.confirmar_acao(rows[0]["id"])
        assert escrever.call_count == 0 and "Não executei" in r["mensagem"]

    def test_endpoint_da_conversa_traz_o_cartao(self, client, agente_agenda_id):
        rows = executar_query("acoes_pendentes:inserir", returning=True, params=(
            agente_agenda_id, "criar_evento", "Jantar? Confirma?",
            '{"titulo": "Jantar", "inicio_iso": "2026-12-04T19:00:00-03:00", "fim_iso": "2026-12-04T21:00:00-03:00"}'))
        executar_query("conversa_agenda:inserir", commit=True, params=("agente", "Jantar? Confirma?", rows[0]["id"]))
        fala = client.get("/agenda/conversa").json()["falas"][0]
        assert fala["cartao"]["acao"] == "criar" and fala["cartao"]["titulo"] == "Jantar"
