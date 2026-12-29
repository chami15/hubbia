"""O único lugar que cria modelo de LLM (issues #32 e #33; prova em tests/test_modelos_llm.py).

Por que um lugar só: o cliente da OpenAI repete SOZINHO 2 vezes em erro de rede, 429 e 5xx. Chamado direto, cada agente
herdava isso: até 3 chamadas pagas por clique, contra a regra "nunca retry automático" do AGENTS.md, e sem tempo limite
(uma chamada pendurada segurava o request do chefe). Aqui o retry fica em 0 e há teto de tempo; falhou, o agente levanta
erro claro e quem decide tentar de novo é a pessoa.
"""
from langchain.chat_models import init_chat_model

from config import settings


def criar_modelo(modelo: str, temperatura: float):
    """`modelo` é `settings.llm_model_cheap` ou `settings.llm_model_strong` (troca por .env, sem mexer aqui)."""
    extra = {"reasoning_effort": settings.llm_reasoning_effort} if settings.llm_reasoning_effort else {}
    return init_chat_model(
        f"openai:{modelo}",
        temperature=temperatura,
        max_retries=0,
        timeout=settings.llm_timeout_segundos,
        **extra,
    )
