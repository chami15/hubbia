"""Quais agentes estão ligados nesta instalação (`AGENTES_ATIVOS` no .env). Produto de teste: docs/produto-comercial.md.

O hubbia do chefe roda com todos (`todos`, o padrão). Um testador roda com `AGENTES_ATIVOS=pauta`. Agente desligado:
  * o router dele não é montado (`main.py`): a URL dá 404, então nenhum botão do painel dele gasta LLM;
  * não entra na rodada do tick, nem no tick automático, nem no papo social (`resolvers/interacao.py`);
  * o frontend lê a lista de `GET /agentes/ativos` (nada de VITE_ duplicado que pode divergir do backend).

A chave é a `especialidade` do banco (a mesma que o frontend usa para achar o personagem). Os nomes dos personagens
também valem (`cifra`, `vita`, `motriz`), porque é assim que o chefe os chama. Nome desconhecido derruba a subida
do backend: errar `pauta` por `pautas` e subir sem nenhum agente seria pior que não subir.

Lido a cada chamada (não em cache) para os testes poderem trocar `settings.agentes_ativos`."""
from config import settings

# especialidade -> personagem. A ordem é a do prédio.
AGENTES_CONHECIDOS = {
    "financeiro": "Cifra",
    "agenda": "Agenda",
    "saude": "Vita",
    "norte": "Norte",
    "infra": "Motriz",
    "pauta": "Pauta",
    "safra": "Safra",
}
_APELIDOS = {nome.lower(): esp for esp, nome in AGENTES_CONHECIDOS.items()}
TODOS = "todos"


def _ler(valor: str) -> list[str]:
    valor = (valor or "").strip().lower()
    if valor in ("", TODOS):
        return list(AGENTES_CONHECIDOS)
    escolhidos: list[str] = []
    for parte in valor.split(","):
        parte = parte.strip()
        if not parte:
            continue
        esp = parte if parte in AGENTES_CONHECIDOS else _APELIDOS.get(parte)
        if esp is None:
            validos = ", ".join(AGENTES_CONHECIDOS)
            raise ValueError(f"AGENTES_ATIVOS tem um agente desconhecido: {parte!r}. Use '{TODOS}' ou alguns de: {validos}.")
        if esp not in escolhidos:
            escolhidos.append(esp)
    if not escolhidos:
        raise ValueError(f"AGENTES_ATIVOS está vazio. Use '{TODOS}' ou pelo menos um agente.")
    return [esp for esp in AGENTES_CONHECIDOS if esp in escolhidos]  # ordem estável, a do prédio


def apelido(nome: str) -> str | None:
    """Nome do personagem ("cifra") -> especialidade ("financeiro"); None se não conhece."""
    return _APELIDOS.get(nome.strip().lower())


def ativos() -> list[str]:
    return _ler(settings.agentes_ativos)


def esta_ativo(especialidade: str) -> bool:
    """`chefe` sempre está. Especialidade fora da lista conhecida (agente de teste) só passa no modo `todos`."""
    if especialidade == "chefe":
        return True
    if (settings.agentes_ativos or "").strip().lower() in ("", TODOS):
        return True
    return especialidade in ativos()


def modo_produto() -> bool:
    return set(ativos()) != set(AGENTES_CONHECIDOS)
