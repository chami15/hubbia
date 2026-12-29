"""Criação dos modelos de LLM: um lugar só (agents/_shared/modelo.py), sem retry escondido e sem modelo deprecado.

Issues #32 (modelos padrão saem da API da OpenAI) e #33 (retry automático herdado do SDK).
"""
import pathlib
import re

import pytest

from config import Settings

RAIZ = pathlib.Path(__file__).resolve().parents[1]
AGENTES = RAIZ / "agents"

# Deprecados pela OpenAI (anúncio de 14/10/2026, substituto recomendado: gpt-6-luna). developers.openai.com/api/docs/deprecations
DEPRECADOS = {"gpt-4o", "gpt-4o-mini", "gpt-4.1", "gpt-4.1-mini"}


def test_regressao_retry_escondido_do_sdk_nenhum_agente_cria_modelo_por_conta():
    # #33: cada agente chamava init_chat_model(...) direto, sem max_retries. O cliente da OpenAI repete sozinho 2 vezes
    # em erro de rede/429/5xx: até 3 chamadas pagas por clique, contra a regra "nunca retry automático" do AGENTS.md,
    # e sem tempo limite (uma chamada pendurada segurava o request). Agora só _shared/modelo.py cria modelo.
    diretos = [
        str(p.relative_to(RAIZ))
        for p in AGENTES.rglob("*.py")
        if p.name != "modelo.py" and re.search(r"\binit_chat_model\s*\(", p.read_text(encoding="utf-8"))
    ]
    assert diretos == [], f"criam modelo sem passar por agents/_shared/modelo.py: {diretos}"


def test_criar_modelo_desliga_retry_e_poe_tempo_limite(monkeypatch):
    from agents._shared import modelo

    chamadas = []
    monkeypatch.setattr(modelo, "init_chat_model", lambda nome, **kw: chamadas.append((nome, kw)) or object())
    modelo.criar_modelo("gpt-6-luna", 0.2)

    nome, kw = chamadas[0]
    assert nome == "openai:gpt-6-luna"
    assert kw["max_retries"] == 0
    assert kw["timeout"] > 0
    assert kw["temperature"] == 0.2
    assert kw["reasoning_effort"] == "none"


def test_sem_reasoning_effort_nao_manda_o_parametro(monkeypatch):
    # Para quem põe por .env um modelo sem raciocínio, que recusaria o parâmetro.
    from agents._shared import modelo

    chamadas = []
    monkeypatch.setattr(modelo, "init_chat_model", lambda nome, **kw: chamadas.append(kw) or object())
    monkeypatch.setattr(modelo.settings, "llm_reasoning_effort", "")
    modelo.criar_modelo("outro", 0.3)
    assert "reasoning_effort" not in chamadas[0]


def test_regressao_cliente_real_sem_retry_do_sdk(monkeypatch):
    # Prova no objeto de verdade (sem mock): o ChatOpenAI padrão tem max_retries=None, que o SDK lê como 2.
    from agents._shared.modelo import criar_modelo

    monkeypatch.setenv("OPENAI_API_KEY", "sk-falsa-so-para-montar-o-cliente")  # nada é chamado
    m = criar_modelo("gpt-6-luna", 0.2)
    assert m.max_retries == 0
    assert m.request_timeout and m.request_timeout > 0


@pytest.mark.parametrize("campo", ["llm_model_cheap", "llm_model_strong"])
def test_regressao_modelo_padrao_nao_e_deprecado(campo):
    # #32: os padrões eram gpt-4o-mini/gpt-4o, que a OpenAI desliga. Depois do corte, todo agente pararia sem aviso.
    assert Settings.model_fields[campo].default not in DEPRECADOS


def test_env_example_nao_aponta_para_modelo_deprecado():
    texto = (RAIZ / ".env.example").read_text(encoding="utf-8")
    citados = set(re.findall(r"^LLM_MODEL_\w+=([\w.\-]+)", texto, flags=re.M))
    assert citados, "o .env.example deveria mostrar os modelos"
    assert not (citados & DEPRECADOS)
