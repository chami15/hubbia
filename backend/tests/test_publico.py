"""Site público (hubbia.ia.br): lista de espera e demo da Pauta, no backend em MODO_PUBLICO.

O que se prova:
  * o modo público só expõe /publico e /health (nada do escritório), e o backend normal não expõe /publico;
  * lista de espera: consentimento obrigatório, e-mail validado, repetido não revela nada, robô não grava, limite por hora;
  * demo: toda trava que não gasta vem antes da IA (call_count == 0), limite de 3 por dia e 30 s entre testes,
    teto do dia, falha da IA devolve a tentativa, e o texto do visitante não fica gravado em lugar nenhum;
  * o IP nunca é guardado: só o HMAC do dia;
  * a lista de tarefas de exemplo é a mesma no backend e no site.
"""
import pathlib
from datetime import date
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi.testclient import TestClient

from agents.pauta.agente import DecisaoTexto, OrganizacaoLote
from config import settings
from tests.helpers import registrar_gasto, resultado_agente, resultado_llm
from utils.query_executor import executar_query

RAIZ = pathlib.Path(__file__).resolve().parents[2]
TEXTO = "preciso levar o carro na oficina essa semana, tá fazendo um barulho estranho"


@pytest.fixture
def publico(monkeypatch):
    # Importa o main ANTES de ligar o modo: o `app` do módulo nasce no primeiro import, e nascer público aqui deixaria
    # o `client` dos outros testes da sessão sem as rotas do escritório.
    from main import criar_app
    monkeypatch.setattr(settings, "modo_publico", True)
    monkeypatch.setattr(settings, "publico_segredo", "segredo-de-teste")
    monkeypatch.setattr(settings, "agentes_ativos", "pauta")
    monkeypatch.setattr(settings, "orcamento_diario_usd", 0.30)
    executar_query("agentes:upsert", returning=True, params=("Pauta", "colaborador", "pauta", None, "{}", 5, 4))
    return TestClient(criar_app())


def _decisao(**kw) -> DecisaoTexto:
    padrao = {"texto_id": 100, "destino": "existente", "tarefa_id": 3, "confianca": "certa", "termos": [], "itens": []}
    return DecisaoTexto(**{**padrao, **kw})


def _llm(*decisoes):
    return AsyncMock(return_value=resultado_agente(OrganizacaoLote(decisoes=list(decisoes or [_decisao()]))))


def _usos(tipo="demo") -> int:
    return _sql("SELECT count(*) AS n FROM publico_usos WHERE tipo = %s", (tipo,))[0]["n"]


def _sql(consulta: str, params=None) -> list[dict]:
    from utils.db import Database
    with Database() as conn:
        conn.execute(consulta, params)
        linhas = conn.fetchall() if conn.get_cur().description else []
        conn.commit()
        return linhas


def _envelhecer_usos(segundos: int):
    _sql("UPDATE publico_usos SET criado_em = criado_em - make_interval(secs => %s)", (segundos,))


class TestRotas:
    def test_modo_publico_so_tem_publico_e_health(self, publico):
        assert publico.get("/health").status_code == 200
        for rota in ("/agentes", "/tick/estado", "/pauta/tarefas", "/docs", "/openapi.json"):
            assert publico.get(rota).status_code == 404, rota

    def test_backend_normal_nao_expoe_o_publico(self, client):
        assert client.post("/publico/lista-espera", json={"email": "a@b.com", "consentimento": True}).status_code == 404

    def test_sem_segredo_o_modo_publico_nao_sobe(self, monkeypatch):
        from main import criar_app
        monkeypatch.setattr(settings, "modo_publico", True)
        monkeypatch.setattr(settings, "publico_segredo", "")
        with pytest.raises(RuntimeError, match="PUBLICO_SEGREDO"):
            criar_app()


class TestListaDeEspera:
    def _entrar(self, c, **kw):
        corpo = {"email": "ana@exemplo.com", "idioma": "pt", "consentimento": True, **kw}
        return c.post("/publico/lista-espera", json=corpo)

    def test_inscreve_com_prova_de_consentimento(self, publico):
        assert self._entrar(publico, idioma="en").status_code == 201
        linha = _sql("SELECT email, idioma, versao_politica, consentiu_em FROM lista_espera")[0]
        assert linha["email"] == "ana@exemplo.com" and linha["idioma"] == "en"
        assert linha["versao_politica"] == settings.versao_politica and linha["consentiu_em"] is not None

    def test_sem_consentimento_nao_grava(self, publico):
        r = self._entrar(publico, consentimento=False)
        assert (r.status_code, r.json()["detail"]) == (422, "sem_consentimento")
        assert _sql("SELECT count(*) AS n FROM lista_espera")[0]["n"] == 0

    @pytest.mark.parametrize("email", ["", "ana", "ana@", "@x.com", "ana@x", "a b@x.com", "a@" + "x" * 300 + ".com"])
    def test_email_invalido(self, publico, email):
        r = self._entrar(publico, email=email)
        assert r.status_code == 422

    def test_repetido_nao_revela_e_nao_duplica(self, publico):
        assert self._entrar(publico).status_code == 201
        assert self._entrar(publico, email="  ANA@Exemplo.com ").status_code == 201  # mesma resposta: não dá para sondar
        assert _sql("SELECT count(*) AS n FROM lista_espera")[0]["n"] == 1

    def test_robo_que_preenche_a_armadilha_nao_grava(self, publico):
        assert self._entrar(publico, site="http://spam").status_code == 201
        assert _sql("SELECT count(*) AS n FROM lista_espera")[0]["n"] == 0

    def test_limite_de_5_por_hora_por_visitante(self, publico):
        for i in range(5):
            assert self._entrar(publico, email=f"p{i}@exemplo.com").status_code == 201
        r = self._entrar(publico, email="p6@exemplo.com")
        assert (r.status_code, r.json()["detail"]) == (429, "muitas_tentativas")
        # outro visitante (outro IP) segue entrando
        assert publico.post("/publico/lista-espera", headers={"X-Forwarded-For": "200.1.1.1"},
                            json={"email": "outra@exemplo.com", "consentimento": True}).status_code == 201


class TestIp:
    def test_ip_nunca_e_guardado(self, publico):
        publico.post("/publico/lista-espera", headers={"X-Forwarded-For": "187.10.20.30"},
                     json={"email": "a@exemplo.com", "consentimento": True})
        linhas = _sql("SELECT ip_hash FROM publico_usos")
        assert linhas and all("187.10.20.30" not in l["ip_hash"] for l in linhas)
        assert len(linhas[0]["ip_hash"]) == 64

    def test_hash_muda_todo_dia(self, publico):
        from resolvers.publico import hash_ip
        assert hash_ip("1.2.3.4", date(2027, 1, 1)) != hash_ip("1.2.3.4", date(2027, 1, 2))
        assert hash_ip("1.2.3.4", date(2027, 1, 1)) == hash_ip("1.2.3.4", date(2027, 1, 1))

    def test_usa_o_ultimo_x_forwarded_for(self):
        # O Traefik escreve o IP real no FIM; o que vem antes veio do cliente e pode ser inventado para fugir do limite.
        from routers.publico import ip_do_visitante
        pedido = MagicMock(headers={"x-forwarded-for": "6.6.6.6, 187.1.2.3"})
        assert ip_do_visitante(pedido) == "187.1.2.3"

    def test_uso_com_mais_de_24h_some(self, publico):
        publico.post("/publico/lista-espera", json={"email": "a@exemplo.com", "consentimento": True})
        _envelhecer_usos(25 * 3600)
        publico.post("/publico/lista-espera", json={"email": "b@exemplo.com", "consentimento": True})
        assert _usos("lista") == 1


class TestDemo:
    def _testar(self, c, texto=TEXTO, **kw):
        return c.post("/publico/demo", json={"texto": texto, "idioma": "pt", **kw})

    def test_organiza_com_o_escritorio_de_exemplo(self, publico):
        llm = _llm(_decisao(texto_id=100, tarefa_id=3, itens=["Ligar para a oficina"], prazo="2027-01-08"))
        with patch("agents.pauta.agente.organizar_lote", new=llm):
            r = self._testar(publico)
        assert r.status_code == 200
        item = r.json()["resultado"][0]
        assert item == {"texto": TEXTO, "prazo": "2027-01-08", "itens": ["Ligar para a oficina"],
                        "tipo": "existente", "tarefa": "Consertar o carro", "frente": "pessoal"}
        assert llm.call_args.kwargs == {"guardar_texto": False}
        assert "Consertar o carro" in llm.call_args.args[0]

    def test_cada_linha_e_um_texto(self, publico):
        llm = _llm(_decisao(texto_id=100), _decisao(texto_id=101, destino="nova", tarefa_id=None,
                                                    nova_titulo="Marcar dentista", nova_frente="pessoal"))
        with patch("agents.pauta.agente.organizar_lote", new=llm):
            r = self._testar(publico, texto="levar o carro na oficina, barulho estranho\nmarcar dentista pra limpeza esse mês")
        tipos = [i["tipo"] for i in r.json()["resultado"]]
        assert tipos == ["existente", "nova"]
        assert r.json()["resultado"][1]["tarefa"] == "Marcar dentista"

    def test_duvida_mostra_os_candidatos(self, publico):
        llm = _llm(_decisao(confianca="duvida", candidatos=[1, 2, 99]))
        with patch("agents.pauta.agente.organizar_lote", new=llm):
            item = self._testar(publico).json()["resultado"][0]
        assert item["tipo"] == "duvida"
        assert item["candidatos"] == ["Apresentação para o cliente", "Fechar o orçamento do mês"]  # 99 não existe

    def test_id_inventado_vira_tarefa_nova_e_nao_quebra(self, publico):
        with patch("agents.pauta.agente.organizar_lote", new=_llm(_decisao(tarefa_id=77))):
            item = self._testar(publico).json()["resultado"][0]
        assert item["tipo"] == "nova"

    @pytest.mark.parametrize("texto,codigo", [("curto demais", "texto_curto"), ("x" * 601, "texto_longo")])
    def test_tamanho_barrado_antes_de_gastar(self, publico, texto, codigo):
        llm = _llm()
        with patch("agents.pauta.agente.organizar_lote", new=llm):
            r = self._testar(publico, texto=texto)
        assert (r.status_code, r.json()["detail"]) == (422, codigo)
        assert llm.call_count == 0 and _usos() == 0  # nem gasta nem conta como tentativa

    def test_robo_barrado_antes_de_gastar(self, publico):
        llm = _llm()
        with patch("agents.pauta.agente.organizar_lote", new=llm):
            assert self._testar(publico, site="x").status_code == 422
        assert llm.call_count == 0

    def test_30_segundos_entre_testes(self, publico):
        llm = _llm()
        with patch("agents.pauta.agente.organizar_lote", new=llm):
            assert self._testar(publico).status_code == 200
            r = self._testar(publico)
        assert (r.status_code, r.json()["detail"]) == (429, "espere")
        assert llm.call_count == 1 and _usos() == 1

    def test_3_por_dia(self, publico):
        llm = _llm()
        with patch("agents.pauta.agente.organizar_lote", new=llm):
            for _ in range(3):
                assert self._testar(publico).status_code == 200
                _envelhecer_usos(31)
            r = self._testar(publico)
        assert (r.status_code, r.json()["detail"]) == (429, "limite_diario")
        assert llm.call_count == 3

    def test_teto_do_dia_barra_antes_de_gastar(self, publico):
        agente = _sql("SELECT id FROM agentes WHERE especialidade = 'pauta'")[0]["id"]
        registrar_gasto(agente, 0.31)
        llm = _llm()
        with patch("agents.pauta.agente.organizar_lote", new=llm):
            r = self._testar(publico)
        assert (r.status_code, r.json()["detail"]) == (429, "esgotado_hoje")
        assert llm.call_count == 0 and _usos() == 0

    def test_falha_da_ia_devolve_a_tentativa(self, publico):
        llm = AsyncMock(side_effect=RuntimeError("Não consegui organizar: o serviço de IA não respondeu agora."))
        with patch("agents.pauta.agente.organizar_lote", new=llm):
            r = self._testar(publico)
        assert (r.status_code, r.json()["detail"]) == (502, "erro_ia")
        assert _usos() == 0

    def test_texto_do_visitante_nao_fica_gravado(self, publico):
        # Sem mock da função do agente: roda o _chamar de verdade (só o modelo é falso) e olha o que foi para o banco.
        modelo = MagicMock()
        modelo.ainvoke = AsyncMock(return_value=resultado_llm(OrganizacaoLote(decisoes=[_decisao()]), 800, 120))
        with patch("agents.pauta.agente._get_model", return_value=modelo):
            assert self._testar(publico).status_code == 200
        registro = _sql("SELECT contexto_prompt, saida_bruta, custo_usd FROM tick_execucoes")
        assert len(registro) == 1
        assert registro[0]["contexto_prompt"] is None and registro[0]["saida_bruta"] is None
        assert float(registro[0]["custo_usd"]) > 0  # o custo continua registrado (princípio 2)


class TestSiteEBackendBatem:
    # O texto das duas páginas mora em site/src/conteudo.ts (as páginas são geradas dele no build).
    @pytest.mark.parametrize("idioma", ["pt", "en"])
    def test_tarefas_de_exemplo_aparecem_no_site(self, idioma):
        from resolvers.publico import TAREFAS_DEMO
        conteudo = (RAIZ / "site/src/conteudo.ts").read_text(encoding="utf-8")
        for t in TAREFAS_DEMO[idioma]["tarefas"]:
            assert t["titulo"] in conteudo, f"o site não mostra a tarefa de exemplo {t['titulo']!r} ({idioma})"


class TestPoliticaEVersao:
    # Cada inscrição grava versao_politica: se a política mudar e o config não, a prova do consentimento aponta
    # para um texto que não é o que a pessoa leu.
    _MESES = {"janeiro": 1, "fevereiro": 2, "março": 3, "abril": 4, "maio": 5, "junho": 6, "julho": 7, "agosto": 8,
              "setembro": 9, "outubro": 10, "novembro": 11, "dezembro": 12}

    def test_versao_gravada_e_a_data_da_politica_publicada(self):
        import re
        from datetime import date
        texto = (RAIZ / "docs/politica-de-privacidade.md").read_text(encoding="utf-8")
        d, mes, a = re.search(r"\*\*Versão de (\d{1,2}) de (\w+) de (\d{4})\.\*\*", texto).groups()
        assert settings.versao_politica == date(int(a), self._MESES[mes], int(d)).isoformat()
