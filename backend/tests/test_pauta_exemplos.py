"""Exemplos da Pauta no banco novo do testador: criados sem LLM, marcados, idempotentes, nunca misturados com o que a
pessoa escreveu, e apagados de uma vez sem levar nada dela junto."""
from datetime import date
from unittest.mock import patch

from resolvers import pauta
from resolvers import pauta_exemplos as exemplos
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
        assert frentes["trabalho"]["abertas"] == 1 and frentes["pessoal"]["abertas"] == 1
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
