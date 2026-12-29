"""Único ponto de entrada para rodar queries — todo o resto do app passa por aqui.

params    -> tupla de valores para os placeholders %s (seguro contra SQL injection)
kwargs    -> variáveis {var} interpoladas no template (só para identificadores
             internos e confiáveis, nunca para dado vindo de fora)
returning -> faz commit e retorna as linhas do RETURNING (INSERT/UPDATE/DELETE)
commit    -> faz commit e retorna o número de linhas afetadas (sem RETURNING)
"""
import re

import psycopg

from utils.db import Database
from utils.sql_manager import sql_manager


_COMENTARIO_INICIAL = re.compile(r"^(\s*--[^\n]*\n)*\s*")


def _e_leitura(sql: str, commit: bool, returning: bool) -> bool:
    if commit or returning:
        return False
    return _COMENTARIO_INICIAL.sub("", sql, count=1).lower().startswith(("select", "with"))


def executar_query(
    query_name: str,
    commit: bool = False,
    returning: bool = False,
    params=None,
    **kwargs,
):
    query_sql = sql_manager.load_query(query_name, **kwargs)

    # Uma retentativa com conexão nova, SÓ para leitura: uma conexão ociosa do pool pode cair (timeout do lado do
    # servidor) entre uma query e outra. Escrita não se repete (issue #48): com autocommit, a conexão pode cair DEPOIS de
    # o Postgres gravar, e repetir duplicava o registro em silêncio. Falhou a escrita, o erro sobe e quem decide é a pessoa.
    tentativas = 2 if _e_leitura(query_sql, commit, returning) else 1
    for tentativa in range(tentativas):
        try:
            with Database() as conn:
                conn.execute(query_sql, params)

                if returning:
                    rows = conn.fetchall()
                    conn.commit()
                    return rows

                if commit:
                    linhas_afetadas = conn.get_cur().rowcount
                    conn.commit()
                    return linhas_afetadas

                return conn.fetchall()
        except (psycopg.OperationalError, psycopg.InterfaceError):
            if tentativa == tentativas - 1:
                raise
