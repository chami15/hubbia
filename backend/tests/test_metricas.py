"""Métricas de uso (scripts/metricas.py) e saída dos feedbacks (scripts/feedbacks.py), com Postgres real.

O que se prova: contagem por dia no fuso do chefe (texto às 23h de São Paulo é do mesmo dia, não do seguinte em UTC),
rodada = lote lido, exemplo não conta, último dia de uso, e que nenhum texto sai na saída (só números)."""
from datetime import date

from resolvers import feedback, pauta
from resolvers import pauta_exemplos as exemplos
from scripts import feedbacks as script_feedbacks
from scripts import metricas


def _sql(consulta: str, params=None) -> None:
    from utils.db import Database
    with Database() as conn:
        conn.execute(consulta, params)
        conn.commit()


def _texto(texto: str, quando: str, lote: str | None = None) -> int:
    t = pauta.registrar_texto(texto)
    _sql("UPDATE anotacoes SET recebida_em = %s, lida_em = %s WHERE id = %s", (quando, lote, t["id"]))
    return t["id"]


class TestPorDia:
    def test_conta_textos_rodadas_e_tarefas_por_dia(self):
        # dia 1: três textos, lidos em DUAS rodadas; uma tarefa criada. Dia 2: um texto ainda não lido; a tarefa concluída
        _texto("a", "2026-12-01T10:00:00-03:00", "2026-12-01T10:05:00-03:00")
        _texto("b", "2026-12-01T10:01:00-03:00", "2026-12-01T10:05:00-03:00")
        _texto("c", "2026-12-01T15:00:00-03:00", "2026-12-01T15:05:00-03:00")
        _texto("d", "2026-12-02T09:00:00-03:00")
        t = pauta.criar_tarefa(1, "Tarefa")
        _sql("UPDATE tarefas SET criada_em = '2026-12-01T11:00:00-03:00' WHERE id = %s", (t["id"],))
        pauta.mudar_status_tarefa(t["id"], "feita")
        _sql("UPDATE tarefas SET concluida_em = '2026-12-02T18:00:00-03:00' WHERE id = %s", (t["id"],))

        assert metricas.por_dia() == [
            {"dia": date(2026, 12, 1), "textos": 3, "rodadas_organizar": 2, "tarefas_criadas": 1, "tarefas_concluidas": 0},
            {"dia": date(2026, 12, 2), "textos": 1, "rodadas_organizar": 0, "tarefas_criadas": 0, "tarefas_concluidas": 1},
        ]
        assert metricas.por_dia(desde=date(2026, 12, 2))[0]["dia"] == date(2026, 12, 2)

    def test_dia_no_fuso_do_chefe(self):
        # 23h30 em São Paulo é 02h30 UTC do dia seguinte: conta no dia de São Paulo
        _texto("noite", "2026-12-01T23:30:00-03:00")
        assert metricas.por_dia()[0]["dia"] == date(2026, 12, 1)

    def test_texto_escrito_dentro_da_tarefa_nao_e_rodada(self):
        t = pauta.criar_tarefa(1, "Tarefa")
        pauta.registrar_texto("anotado dentro", t["id"])
        [hoje] = metricas.por_dia()
        assert hoje["textos"] == 1 and hoje["rodadas_organizar"] == 0

    def test_exemplo_nao_conta(self):
        exemplos.criar()
        assert metricas.por_dia() == [] and metricas.ultimo_dia_de_uso() is None


class TestUltimoDia:
    def test_qualquer_movimento_conta(self):
        assert metricas.ultimo_dia_de_uso() is None
        _texto("a", "2026-11-20T10:00:00-03:00")
        assert metricas.ultimo_dia_de_uso() == date(2026, 11, 20)
        feedback.registrar("bug", "x", "", None, None)
        assert metricas.ultimo_dia_de_uso() >= date(2026, 12, 1)


class TestSaida:
    def test_csv_so_numeros_nunca_texto(self, capsys):
        _texto("segredo da pessoa", "2026-12-01T10:00:00-03:00", "2026-12-01T10:05:00-03:00")
        pauta.criar_tarefa(1, "Título secreto")
        metricas.main(["--csv", "--cabecalho", "--rotulo", "ana"])
        saida = capsys.readouterr().out
        assert saida.splitlines()[0] == "testador,dia,textos,rodadas_organizar,tarefas_criadas,tarefas_concluidas,ultimo_dia_de_uso"
        assert saida.splitlines()[1].startswith("ana,2026-12-01,1,1,")
        assert "segredo" not in saida and "secreto" not in saida.lower()

    def test_testador_sem_uso_aparece_com_zeros(self, capsys):
        metricas.main(["--csv", "--rotulo", "joao"])
        assert capsys.readouterr().out.strip() == "joao,,0,0,0,0,"

    def test_feedbacks_novos_e_marcar(self, capsys):
        feedback.registrar("bug", "botão some", "detalhe", "pauta", "0.6.0")
        script_feedbacks.main(["--rotulo", "ana", "--marcar"])
        assert "ana,1," in capsys.readouterr().out
        script_feedbacks.main(["--rotulo", "ana"])
        assert capsys.readouterr().out == ""  # já lido
