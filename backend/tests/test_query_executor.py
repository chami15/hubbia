"""executar_query: só leitura é repetida após erro de conexão (issue #48)."""
import psycopg
import pytest

from utils import query_executor


class _BancoQueCai:
    """Executa (conta) e então cai, como quando o Postgres já gravou e a resposta se perdeu."""

    execucoes = 0

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False

    def execute(self, sql, params):
        type(self).execucoes += 1
        raise psycopg.OperationalError("server closed the connection unexpectedly")


@pytest.fixture
def banco_que_cai(monkeypatch):
    _BancoQueCai.execucoes = 0
    monkeypatch.setattr(query_executor, "Database", _BancoQueCai)
    return _BancoQueCai


class TestRegressoes:
    @pytest.mark.parametrize("flags", [{"commit": True}, {"returning": True}])
    def test_regressao_escrita_repetida_duplicava_registro(self, banco_que_cai, monkeypatch, flags):
        # Toda query era repetida uma vez em OperationalError. Com autocommit, se a conexão caía DEPOIS de o Postgres
        # gravar, a 2ª tentativa gravava de novo: mensagem, tarefa ou gasto em tick_execucoes duplicado em silêncio.
        monkeypatch.setattr(query_executor.sql_manager, "load_query", lambda nome, **kw: "INSERT INTO x VALUES (1)")
        with pytest.raises(psycopg.OperationalError):
            query_executor.executar_query("x:inserir", params=(), **flags)
        assert banco_que_cai.execucoes == 1

    def test_escrita_sem_flag_tambem_nao_repete(self, banco_que_cai, monkeypatch):
        monkeypatch.setattr(query_executor.sql_manager, "load_query", lambda nome, **kw: "-- comentário\nUPDATE x SET a=1")
        with pytest.raises(psycopg.OperationalError):
            query_executor.executar_query("x:atualizar")
        assert banco_que_cai.execucoes == 1

    @pytest.mark.parametrize("sql", ["SELECT 1", "-- lista\n  with t as (select 1) select * from t"])
    def test_leitura_continua_com_uma_retentativa(self, banco_que_cai, monkeypatch, sql):
        # A retentativa existe para a conexão ociosa do pool que caiu entre uma query e outra; na leitura é seguro.
        monkeypatch.setattr(query_executor.sql_manager, "load_query", lambda nome, **kw: sql)
        with pytest.raises(psycopg.OperationalError):
            query_executor.executar_query("x:listar")
        assert banco_que_cai.execucoes == 2
