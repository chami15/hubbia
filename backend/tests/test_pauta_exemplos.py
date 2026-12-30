"""Exemplos da Pauta no banco novo do testador: criados sem LLM, marcados, idempotentes, nunca misturados com o que a
pessoa escreveu, e apagados de uma vez sem levar nada dela junto."""
from datetime import date
from unittest.mock import AsyncMock, patch

from agents.pauta.agente import DecisaoTexto, OrganizacaoLote
from resolvers import pauta, pauta_organizar
from resolvers import pauta_exemplos as exemplos
from tests.helpers import resultado_agente
from utils.query_executor import executar_query


def _sql(consulta: str) -> list[dict]:
    from utils.db import Database
    with Database() as conn:
        conn.execute(consulta)
        return conn.fetchall()


class TestCriar:
    def test_tres_exemplos_organizados_com_checklist_e_contexto(self):
        with patch("agents._shared.modelo.init_chat_model") as llm:
            assert exemplos.criar(date(2026, 12, 2)) == 3
        assert llm.call_count == 0
        frentes = {f["nome"]: f for f in pauta.listar_frentes()}
        assert frentes["trabalho"]["abertas"] == 0  # exemplo não conta: a pessoa ainda não tem nada para fazer
        [trabalho] = executar_query("tarefas:listar_da_frente", params=(frentes["trabalho"]["id"], False))
        assert trabalho["exemplo"] is True and trabalho["itens_feitos"] == 1 and trabalho["prazo"] == date(2026, 12, 5)
        t = pauta.obter_tarefa(trabalho["id"])
        assert t["exemplo"] is True and len(t["checklist"]) == 3 and len(t["contexto"]) == 2
        assert t["textos"][0]["status"] == "organizada"  # o "antes" aparece em "textos originais"
        # já lidos e organizados: nada entra na fila da Pauta (não gastaria LLM com exemplo)
        assert pauta.contar_textos()["novas"] == 0

    def test_idempotente(self):
        assert exemplos.criar() == 3
        assert exemplos.criar() == 0
        assert exemplos.contar() == 3

    def test_nao_mistura_com_o_que_a_pessoa_ja_escreveu(self):
        pauta.registrar_texto("meu texto de verdade")
        assert exemplos.criar() == 0 and exemplos.contar() == 0

    def test_frente_inicial_que_sumiu_e_pulada(self):
        pauta.renomear_frente(2, "Mestrado")
        assert exemplos.criar() == 2


class TestApagar:
    def test_apaga_so_exemplo_e_tudo_que_pende_dele(self, client):
        exemplos.criar()
        minha = pauta.criar_tarefa(1, "Tarefa minha")
        pauta.adicionar_item(minha["id"], "item meu")
        pauta.registrar_texto("texto meu", minha["id"])
        assert client.get("/pauta/exemplos").json() == {"total": 3}
        assert client.delete("/pauta/exemplos").status_code == 204
        assert client.get("/pauta/exemplos").json() == {"total": 0}
        assert [r["titulo"] for r in _sql("SELECT titulo FROM tarefas")] == ["Tarefa minha"]
        assert [r["texto"] for r in _sql("SELECT texto FROM anotacoes")] == ["texto meu"]
        assert _sql("SELECT count(*) AS n FROM checklist_itens")[0]["n"] == 1
        assert _sql("SELECT count(*) AS n FROM contexto_topicos")[0]["n"] == 0

    def test_apagar_sem_exemplo_nao_quebra(self, client):
        assert client.delete("/pauta/exemplos").status_code == 204


class TestExemploNaoSeMisturaComAPessoa:
    """Regressão (teste de uso, 30/12): a Pauta encaixava o texto da pessoa DENTRO de uma tarefa de exemplo ("marcar o
    dentista" caía no exemplo "Marcar dentista") e o "apagar exemplos" apagava o que ela escreveu junto, sem volta."""

    async def test_regressao_exemplo_era_oferecido_como_destino(self):
        exemplos.criar()
        t = pauta.registrar_texto("ligar pro dentista e ver o preço da limpeza")
        llm = AsyncMock(return_value=resultado_agente(OrganizacaoLote(decisoes=[
            DecisaoTexto(texto_id=t["id"], destino="nova", nova_titulo="Marcar dentista", nova_frente="pessoal", confianca="certa")])))
        with patch("resolvers.pauta_organizar.agente_pauta.organizar_lote", new=llm):
            resumo = await pauta_organizar.organizar()
        assert "Trabalho de estatística em grupo" not in llm.call_args.args[0]
        assert resumo["organizados"] == 1  # nem pergunta se é "a mesma" que o exemplo
        assert exemplos.apagar() == 3
        assert [r["titulo"] for r in _sql("SELECT titulo FROM tarefas")] == ["Marcar dentista"]

    def test_regressao_apagar_exemplos_levava_o_que_a_pessoa_escreveu(self):
        exemplos.criar()
        com_texto, com_item, _ = [r["id"] for r in _sql("SELECT id FROM tarefas ORDER BY id")]
        pauta.registrar_texto("anotação minha", com_texto)
        pauta.adicionar_item(com_item, "item meu")
        assert exemplos.apagar() == 1  # só o que ela não tocou
        assert exemplos.contar() == 0  # e o que ficou é dela: não aparece mais como exemplo
        assert {r["id"] for r in _sql("SELECT id FROM tarefas")} == {com_texto, com_item}
        assert [r["texto"] for r in _sql("SELECT texto FROM anotacoes")] == ["anotação minha"]

    def test_revisao_olha_so_as_da_pessoa_quando_ela_ja_tem(self):
        exemplos.criar()
        assert len(executar_query("revisoes:tarefas_abertas_resumo")) == 3  # ainda sem nada dela: dá para experimentar
        pauta.criar_tarefa(1, "Tarefa minha")
        assert [t["titulo"] for t in executar_query("revisoes:tarefas_abertas_resumo")] == ["Tarefa minha"]

    def test_regressao_exemplo_prendia_a_area_que_a_pessoa_queria_apagar(self, client):
        # teste de uso (30/12): "Faculdade" vinha com 1 tarefa aberta (o exemplo) e não deixava apagar a área
        exemplos.criar()
        faculdade = next(f for f in client.get("/pauta/frentes").json() if f["nome"] == "faculdade")
        assert faculdade["abertas"] == 0
        assert client.delete(f"/pauta/frentes/{faculdade['id']}").status_code in (200, 204)
