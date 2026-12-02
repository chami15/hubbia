"""Métricas de uso de UM banco (um testador): por dia, só números. Nunca texto (política de privacidade, seção 1).

Uso (de backend/, com DATABASE_URL apontando para o banco do testador):
    python -m scripts.metricas                      # tabela legível
    python -m scripts.metricas --csv --rotulo ana   # CSV com a coluna do testador (o deploy/metricas.sh junta todos)
    python -m scripts.metricas --desde 2026-12-01

A métrica que decide o teste (docs/produto-comercial.md, "Como medir"): a pessoa ainda usa depois de 2 semanas?
Por isso o último dia de uso sai em toda linha do CSV.
"""
import argparse
import csv
import sys
from datetime import date

from config import settings
from utils.query_executor import executar_query

COLUNAS = ("dia", "textos", "rodadas_organizar", "tarefas_criadas", "tarefas_concluidas")


def por_dia(desde: date = date(2000, 1, 1)) -> list[dict]:
    rows = executar_query("metricas:por_dia", params={"fuso": settings.timezone_padrao, "desde": desde})
    return [{c: r[c] for c in COLUNAS} for r in rows]


def ultimo_dia_de_uso() -> date | None:
    return executar_query("metricas:ultimo_dia_de_uso", params={"fuso": settings.timezone_padrao})[0]["dia"]


def main(argv=None) -> None:
    p = argparse.ArgumentParser(description="Métricas de uso de um banco do hubbia (só números).")
    p.add_argument("--csv", action="store_true", help="CSV sem cabeçalho repetido (o deploy/metricas.sh junta vários)")
    p.add_argument("--cabecalho", action="store_true", help="com --csv: imprime o cabeçalho também")
    p.add_argument("--rotulo", default="", help="nome do testador na primeira coluna do CSV")
    p.add_argument("--desde", type=date.fromisoformat, default=date(2000, 1, 1))
    args = p.parse_args(argv)

    linhas = por_dia(args.desde)
    ultimo = ultimo_dia_de_uso()
    if args.csv:
        w = csv.writer(sys.stdout)
        if args.cabecalho:
            w.writerow(("testador", *COLUNAS, "ultimo_dia_de_uso"))
        for linha in linhas:
            w.writerow((args.rotulo, *(linha[c] for c in COLUNAS), ultimo or ""))
        if not linhas:
            w.writerow((args.rotulo, "", 0, 0, 0, 0, ultimo or ""))  # testador sem uso ainda também aparece
        return
    print(f"último dia de uso: {ultimo or 'nunca'}")
    print("  ".join(f"{c:>18}" for c in COLUNAS))
    for linha in linhas:
        print("  ".join(f"{str(linha[c]):>18}" for c in COLUNAS))


if __name__ == "__main__":
    try:
        main()
    finally:
        from utils.connection import close_pool
        close_pool()
