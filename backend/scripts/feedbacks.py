"""Feedbacks novos de UM banco (um testador), para o deploy/feedbacks.sh juntar todos.

Uso (de backend/, com DATABASE_URL do testador):
    python -m scripts.feedbacks --rotulo ana            # CSV dos não lidos
    python -m scripts.feedbacks --rotulo ana --marcar   # e marca como lidos depois de imprimir
"""
import argparse
import csv
import sys

from resolvers import feedback

COLUNAS = ("id", "criado_em", "tipo", "titulo", "descricao", "painel", "versao_app")


def main(argv=None) -> None:
    p = argparse.ArgumentParser(description="Feedbacks novos de um banco do hubbia.")
    p.add_argument("--rotulo", default="")
    p.add_argument("--cabecalho", action="store_true")
    p.add_argument("--marcar", action="store_true", help="marca como lidos os que foram impressos")
    args = p.parse_args(argv)
    novos = feedback.listar_novos()
    w = csv.writer(sys.stdout)
    if args.cabecalho:
        w.writerow(("testador", *COLUNAS))
    for f in novos:
        w.writerow((args.rotulo, *(f[c] for c in COLUNAS)))
    if args.marcar:
        feedback.marcar_lidos([f["id"] for f in novos])


if __name__ == "__main__":
    try:
        main()
    finally:
        from utils.connection import close_pool
        close_pool()
