"""Casos de qualidade da Pauta (issue #23): poucos casos sintéticos, julgados em código, rodados à mão.

Para quê: trocar prompt ou modelo (como na #32) sem regressão silenciosa. Os testes do pytest mockam o LLM e não dizem
se o modelo novo ainda organiza direito; isto diz, com chamada real.

    python -m scripts.avaliar_pauta              # só mostra os casos e o custo estimado (não chama nada)
    python -m scripts.avaliar_pauta --chamar     # roda de verdade: uma chamada por caso, no modelo barato

Na VPS, dentro do backend de um testador (o gasto entra no orçamento e em tick_execucoes dele, como todo gasto):
    docker exec hubbia-becu-api python -m scripts.avaliar_pauta --chamar

Regras de custo do projeto: nunca roda sozinho (nem no CI, nem no deploy), uma chamada por caso, sem nova tentativa, e
o teto diário vale (orcamento.garantir, dentro do agente). Casos 100 por cento inventados: dado real nunca entra aqui,
porque o repositório é público. Como foram escolhidos e o que fica de fora: docs/pauta-casos-de-qualidade.md.
"""
import argparse
import asyncio
import sys
from dataclasses import dataclass, field

HOJE = "2027-01-04 (segunda-feira)"
FRENTES = ["trabalho", "pessoal", "estudos"]
TAREFAS = [
    {"id": 11, "frente": "trabalho", "titulo": "Relatório trimestral de vendas", "termos": ["relatório", "vendas", "trimestre"]},
    {"id": 12, "frente": "trabalho", "titulo": "Migrar o servidor de e-mail", "termos": ["e-mail", "servidor", "migração"]},
    {"id": 21, "frente": "pessoal", "titulo": "Renovar o passaporte", "termos": ["passaporte", "polícia federal"]},
    # "servidor" em duas frentes, de propósito: é o que torna "o servidor caiu de novo" ambíguo de verdade (o prompt só
    # pede dúvida quando há mais de uma tarefa possível; com uma só, decidir é o certo).
    {"id": 22, "frente": "pessoal", "titulo": "Arrumar o servidor de casa", "termos": ["servidor", "casa", "Plex"]},
    {"id": 31, "frente": "estudos", "titulo": "Curso de estatística", "termos": ["estatística", "curso", "aula"]},
]
CUSTO_ESTIMADO_POR_CASO_USD = 0.0005  # ~2,5 mil tokens de entrada + 500 de saída no gpt-6-luna (preços de 29/12/2026)


@dataclass
class Caso:
    nome: str
    texto: str
    destino: str  # "existente" ou "nova"
    tarefa_id: int | None = None
    frente: str | None = None
    prazo: str | None = None
    duvida: bool | None = None  # True: tem de perguntar; False: tem de decidir com certeza; None: tanto faz
    itens_no_maximo: int = 5
    palavras_no_titulo: list[str] = field(default_factory=list)


CASOS = [
    Caso("vai para a tarefa óbvia", "faltam os números de março pro relatório de vendas", "existente", tarefa_id=11, duvida=False),
    Caso("prazo relativo vira data", "renovar passaporte até sexta, a PF abre às 8h", "existente", tarefa_id=21,
         prazo="2027-01-08"),
    Caso("assunto novo vira tarefa nova na frente certa", "marcar dentista pra limpeza, faz um ano que não vou",
         "nova", frente="pessoal", palavras_no_titulo=["dentista"]),
    Caso("lista vira checklist sem inventar item", "pro curso: ler capítulo 3, fazer a lista 2, rever a aula de regressão",
         "existente", tarefa_id=31, itens_no_maximo=3),
    Caso("sem prazo não inventa prazo", "a migração do e-mail precisa de backup antes", "existente", tarefa_id=12, prazo=None),
    Caso("ambíguo pergunta em vez de chutar", "o servidor caiu de novo", "existente", duvida=True),
]


def avaliar(caso: Caso, decisoes: list) -> list[str]:
    """Função pura: o que a resposta do modelo errou neste caso (lista vazia = passou). Testada em tests/."""
    if len(decisoes) != 1:
        return [f"esperava 1 decisão, veio {len(decisoes)}"]
    d = decisoes[0]
    falhas = []
    ids_validos = {t["id"] for t in TAREFAS}
    if d.tarefa_id is not None and d.tarefa_id not in ids_validos:
        falhas.append(f"inventou a tarefa {d.tarefa_id}")
    if caso.duvida is True:
        if d.confianca != "duvida":
            falhas.append("decidiu com certeza um texto ambíguo (devia perguntar)")
        return falhas  # em dúvida, destino e tarefa não importam: vira pergunta
    if caso.duvida is False and d.confianca != "certa":
        falhas.append("ficou em dúvida num texto óbvio")
    if d.destino != caso.destino:
        falhas.append(f"destino {d.destino}, esperava {caso.destino}")
    elif caso.destino == "existente" and d.tarefa_id != caso.tarefa_id:
        falhas.append(f"foi para a tarefa {d.tarefa_id}, esperava {caso.tarefa_id}")
    elif caso.destino == "nova":
        if d.nova_frente != caso.frente:
            falhas.append(f"frente {d.nova_frente}, esperava {caso.frente}")
        titulo = (d.nova_titulo or "").lower()
        falhas += [f"título sem '{p}'" for p in caso.palavras_no_titulo if p not in titulo]
    if (d.prazo or None) != caso.prazo:
        falhas.append(f"prazo {d.prazo}, esperava {caso.prazo}")
    if len(d.itens) > caso.itens_no_maximo:
        falhas.append(f"{len(d.itens)} itens no checklist, no máximo {caso.itens_no_maximo} (inventou?)")
    return falhas


async def _rodar() -> int:
    from agents.pauta import agente

    falhou = 0
    for i, caso in enumerate(CASOS, start=1):
        prompt = agente.montar_prompt(HOJE, FRENTES, TAREFAS, [{"id": 900 + i, "texto": caso.texto}])
        try:
            resultado = await agente.organizar_lote(prompt)
        except RuntimeError as exc:
            print(f"ERRO  {caso.nome}: {exc}")
            falhou += 1
            continue
        falhas = avaliar(caso, resultado["dado"].decisoes)
        falhou += bool(falhas)
        print(f"{'ok   ' if not falhas else 'FALHA'} {caso.nome}" + "".join(f"\n        - {f}" for f in falhas))
    print(f"\n{len(CASOS) - falhou}/{len(CASOS)} casos ok.")
    return 1 if falhou else 0


def main() -> int:
    p = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    p.add_argument("--chamar", action="store_true", help="chama o modelo de verdade (gasta; sem isto, só lista)")
    args = p.parse_args()
    if not args.chamar:
        for c in CASOS:
            print(f"- {c.nome}: {c.texto!r}")
        print(f"\n{len(CASOS)} casos, ~US$ {len(CASOS) * CUSTO_ESTIMADO_POR_CASO_USD:.4f} por rodada. Rode com --chamar.")
        return 0
    from utils.connection import close_pool

    try:
        return asyncio.run(_rodar())
    finally:
        close_pool()  # sem isto, o pool segurava a saída ~10 s e reclamava "couldn't stop thread pool-1-worker"


if __name__ == "__main__":
    sys.exit(main())
