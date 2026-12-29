"""Retenção do texto em tick_execucoes (issue #34): linha velha perde prompt/saída e mantém os números."""
from datetime import date, datetime, timedelta, timezone

from agents._shared import execucoes
from utils.db import Database
from utils.query_executor import executar_query


def _sql(q, p=()):
    with Database() as conn:
        conn.execute(q, p)
        rows = conn.fetchall() if conn.get_cur().description else []
        conn.commit()
        return rows


def _execucao(dias_atras: int) -> int:
    executar_query("agentes:upsert", returning=True, params=("Pauta", "colaborador", "pauta", None, "{}", 5, 4))
    execucoes.registrar_execucao(
        especialidade="pauta", modelo="gpt-6-luna", tokens_in=100, tokens_out=50, custo_usd=0.001,
        contexto_prompt="comprar remédio da minha mãe", saida_bruta="{...}", duracao_ms=900,
    )
    linha = _sql("SELECT id FROM tick_execucoes ORDER BY id DESC LIMIT 1")[0]
    _sql("UPDATE tick_execucoes SET criado_em = %s WHERE id = %s",
         (datetime.now(timezone.utc) - timedelta(days=dias_atras), linha["id"]))
    return linha["id"]


class TestRegressoes:
    def test_regressao_prompt_com_dado_pessoal_ficava_para_sempre(self):
        # Não havia expurgo: o texto que a pessoa escreveu (Pauta, finanças, saúde) ficava em tick_execucoes sem prazo
        # e entrava em todo backup. Agora, passados 30 dias, some o texto e ficam custo, tokens, duração e erro.
        velha, nova = _execucao(31), _execucao(2)
        assert execucoes.expurgar_textos_vencidos() == 1
        linhas = {r["id"]: r for r in _sql("SELECT * FROM tick_execucoes WHERE id IN (%s, %s)", (velha, nova))}
        assert linhas[velha]["contexto_prompt"] is None and linhas[velha]["saida_bruta"] is None
        assert float(linhas[velha]["custo_usd"]) == 0.001 and linhas[velha]["tokens_in"] == 100
        assert linhas[velha]["duracao_ms"] == 900
        assert linhas[nova]["contexto_prompt"] == "comprar remédio da minha mãe"


def test_roda_sozinho_uma_vez_por_dia(monkeypatch):
    chamadas = []
    monkeypatch.setattr(execucoes, "expurgar_textos_vencidos", lambda: chamadas.append(1) or 0)
    monkeypatch.setattr(execucoes, "_ultimo_expurgo", None)
    execucoes.expurgar_se_preciso(date(2027, 1, 2))
    execucoes.expurgar_se_preciso(date(2027, 1, 2))
    execucoes.expurgar_se_preciso(date(2027, 1, 3))
    assert len(chamadas) == 2


def test_observabilidade_aguenta_linha_expurgada(client):
    _execucao(40)
    execucoes.expurgar_textos_vencidos()
    assert client.get("/infra/observabilidade").status_code == 200
