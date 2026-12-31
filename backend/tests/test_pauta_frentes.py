"""Pauta: frentes editáveis pelo chefe (criar, renomear, reordenar, apagar). Postgres real; só o LLM é simulado.

Regras (docs/produto-comercial.md): apagar é soft delete; frente com tarefa ABERTA não apaga (409, mover antes);
nome único entre as ativas sem diferenciar maiúscula, e não vazio; sempre fica pelo menos uma ativa. E a Pauta (LLM)
enxerga a mudança: o prompt sai das frentes ativas, e frente que não existe mais vinda do LLM não quebra nada."""
from unittest.mock import AsyncMock, patch

import psycopg
import pytest

from agents.pauta.agente import DecisaoTexto, OrganizacaoLote
from tests.helpers import resultado_agente
from utils.query_executor import executar_query


@pytest.fixture
def pauta():
    import resolvers.pauta as pauta
    return pauta


@pytest.fixture
def org():
    import resolvers.pauta_organizar as org
    return org


def _id(nome: str) -> int:
    return next(f["id"] for f in executar_query("frentes:listar_ativas") if f["nome"] == nome)


def _nomes(pauta) -> list[str]:
    return [f["nome"] for f in pauta.listar_frentes()]


def _llm(*decisoes):
    return AsyncMock(return_value=resultado_agente(OrganizacaoLote(decisoes=list(decisoes))))


def _decisao(texto_id, **kw) -> DecisaoTexto:
    padrao = {"destino": "nova", "confianca": "certa", "termos": [], "itens": []}
    return DecisaoTexto(texto_id=texto_id, **{**padrao, **kw})


class TestCriar:
    def test_iniciais_continuam_trabalho_faculdade_pessoal(self, pauta):
        assert _nomes(pauta) == ["trabalho", "faculdade", "pessoal"]

    def test_cria_no_fim_da_lista(self, client, pauta):
        r = client.post("/pauta/frentes", json={"nome": "  Saúde  "})
        assert r.status_code == 200 and r.json()["nome"] == "Saúde"
        assert _nomes(pauta) == ["trabalho", "faculdade", "pessoal", "Saúde"]

    @pytest.mark.parametrize("nome", ["", "   ", "!!!"])
    def test_nome_vazio_422(self, client, nome):
        assert client.post("/pauta/frentes", json={"nome": nome}).status_code == 422

    def test_nome_longo_demais_422(self, client):
        assert client.post("/pauta/frentes", json={"nome": "x" * 41}).status_code == 422

    @pytest.mark.parametrize("nome", ["Trabalho", "TRABALHO", " trabalho "])
    def test_nome_repetido_sem_diferenciar_maiuscula_409(self, client, pauta, nome):
        r = client.post("/pauta/frentes", json={"nome": nome})
        assert r.status_code == 409 and "trabalho" in r.json()["detail"]
        assert len(_nomes(pauta)) == 3

    def test_no_maximo_doze_e_apagar_uma_libera_a_vaga(self, client, pauta):
        for i in range(pauta.FRENTES_MAX - 3):
            assert client.post("/pauta/frentes", json={"nome": f"área {i}"}).status_code == 200
        r = client.post("/pauta/frentes", json={"nome": "a mais"})
        assert r.status_code == 409 and "12" in r.json()["detail"]
        assert len(_nomes(pauta)) == 12
        assert client.delete(f"/pauta/frentes/{_id('área 0')}").status_code == 204
        assert client.post("/pauta/frentes", json={"nome": "a mais"}).status_code == 200

    def test_quem_ja_passou_do_limite_nao_perde_nada(self, client, pauta):
        # banco de antes do limite: as áreas a mais continuam lá e dá para renomear; só não nasce outra
        for i in range(12):
            executar_query("frentes:inserir", returning=True, params=(f"área {i}",))
        assert len(_nomes(pauta)) == 15
        assert client.patch(f"/pauta/frentes/{_id('área 11')}", json={"nome": "outra"}).status_code == 200
        assert client.post("/pauta/frentes", json={"nome": "nova"}).status_code == 409

    def test_nome_de_frente_apagada_pode_ser_usado_de_novo(self, pauta):
        pauta.apagar_frente(_id("faculdade"))
        nova = pauta.criar_frente("faculdade")
        assert nova["id"] != 2 and "faculdade" in _nomes(pauta)

    def test_banco_tambem_barra_nome_repetido_entre_ativas(self):
        # a rede abaixo do resolver: o índice parcial da 024
        from utils.db import Database
        with pytest.raises(psycopg.errors.UniqueViolation):
            with Database() as conn:
                conn.execute("INSERT INTO frentes (nome) VALUES ('Pessoal')")
                conn.commit()


class TestRenomear:
    def test_renomeia_e_as_tarefas_acompanham(self, client, pauta):
        tarefa = pauta.criar_tarefa(_id("faculdade"), "TCC")
        r = client.patch(f"/pauta/frentes/{_id('faculdade')}", json={"nome": "Mestrado"})
        assert r.status_code == 200 and r.json()["nome"] == "Mestrado"
        assert pauta.obter_tarefa(tarefa["id"])["frente"] == "Mestrado"

    def test_mudar_so_maiuscula_da_propria_frente_pode(self, pauta):
        assert pauta.renomear_frente(_id("pessoal"), "Pessoal")["nome"] == "Pessoal"

    def test_nome_de_outra_ativa_409(self, client):
        assert client.patch(f"/pauta/frentes/{_id('pessoal')}", json={"nome": "Trabalho"}).status_code == 409

    def test_vazio_422_e_inexistente_404(self, client):
        assert client.patch(f"/pauta/frentes/{_id('pessoal')}", json={"nome": " "}).status_code == 422
        assert client.patch("/pauta/frentes/999", json={"nome": "x"}).status_code == 404

    def test_frente_apagada_nao_renomeia(self, client, pauta):
        fid = _id("pessoal")
        pauta.apagar_frente(fid)
        assert client.patch(f"/pauta/frentes/{fid}", json={"nome": "volta"}).status_code == 404


class TestReordenar:
    def test_ordem_nova(self, client, pauta):
        t, f, p = _id("trabalho"), _id("faculdade"), _id("pessoal")
        r = client.put("/pauta/frentes/ordem", json={"ids": [p, t, f]})
        assert r.status_code == 200 and [x["nome"] for x in r.json()] == ["pessoal", "trabalho", "faculdade"]
        assert _nomes(pauta) == ["pessoal", "trabalho", "faculdade"]

    @pytest.mark.parametrize("ids", [[1, 2], [1, 2, 3, 99], [1, 1, 2, 3], []])
    def test_lista_incompleta_repetida_ou_com_sobra_422(self, client, pauta, ids):
        assert client.put("/pauta/frentes/ordem", json={"ids": ids}).status_code == 422
        assert _nomes(pauta) == ["trabalho", "faculdade", "pessoal"]

    def test_frente_apagada_nao_entra_na_ordem(self, client, pauta):
        pauta.apagar_frente(3)
        assert client.put("/pauta/frentes/ordem", json={"ids": [2, 1, 3]}).status_code == 422
        assert client.put("/pauta/frentes/ordem", json={"ids": [2, 1]}).status_code == 200


class TestApagar:
    def test_sem_tarefas_some_da_lista_mas_fica_no_banco(self, client, pauta):
        fid = _id("faculdade")
        assert client.delete(f"/pauta/frentes/{fid}").status_code == 204
        assert _nomes(pauta) == ["trabalho", "pessoal"]
        assert executar_query("frentes:buscar_por_id", params=(fid,))[0]["ativa"] is False

    def test_com_tarefa_aberta_409_com_mensagem_de_mover(self, client, pauta):
        fid = _id("faculdade")
        pauta.criar_tarefa(fid, "TCC")
        pauta.criar_tarefa(fid, "Prova")
        r = client.delete(f"/pauta/frentes/{fid}")
        assert r.status_code == 409
        assert "2 tarefas abertas" in r.json()["detail"] and "Mova" in r.json()["detail"]
        assert "faculdade" in _nomes(pauta)

    def test_so_com_tarefas_fechadas_pode_e_elas_continuam_inteiras(self, pauta):
        fid = _id("faculdade")
        feita = pauta.criar_tarefa(fid, "TCC")
        arquivada = pauta.criar_tarefa(fid, "Optativa")
        pauta.mudar_status_tarefa(feita["id"], "feita")
        pauta.mudar_status_tarefa(arquivada["id"], "arquivada")
        pauta.apagar_frente(fid)
        assert pauta.obter_tarefa(feita["id"])["frente"] == "faculdade"  # histórico não quebra
        assert pauta.obter_tarefa(arquivada["id"])["status"] == "arquivada"

    def test_tarefa_movida_libera_apagar(self, pauta):
        fid = _id("faculdade")
        tarefa = pauta.criar_tarefa(fid, "TCC")
        pauta.atualizar_tarefa(tarefa["id"], frente_id=_id("pessoal"))
        pauta.apagar_frente(fid)
        assert "faculdade" not in _nomes(pauta)

    def test_ultima_ativa_nao_apaga(self, client, pauta):
        pauta.apagar_frente(_id("trabalho"))
        pauta.apagar_frente(_id("faculdade"))
        r = client.delete(f"/pauta/frentes/{_id('pessoal')}")
        assert r.status_code == 409 and "pelo menos uma" in r.json()["detail"]
        assert _nomes(pauta) == ["pessoal"]

    def test_inexistente_ou_ja_apagada_404(self, client, pauta):
        assert client.delete("/pauta/frentes/999").status_code == 404
        pauta.apagar_frente(3)
        assert client.delete("/pauta/frentes/3").status_code == 404

    def test_frente_apagada_nao_recebe_tarefa_nova(self, client, pauta):
        pauta.apagar_frente(3)
        assert client.post("/pauta/tarefas", json={"frente_id": 3, "titulo": "x"}).status_code == 404

    def test_tarefa_fechada_de_frente_apagada_nao_reabre_sem_mover(self, client, pauta):
        fid = _id("faculdade")
        tarefa = pauta.criar_tarefa(fid, "TCC")
        pauta.mudar_status_tarefa(tarefa["id"], "feita")
        pauta.apagar_frente(fid)
        r = client.post(f"/pauta/tarefas/{tarefa['id']}/status", json={"status": "aberta"})
        assert r.status_code == 409 and "Mova" in r.json()["detail"]
        pauta.atualizar_tarefa(tarefa["id"], frente_id=_id("pessoal"))
        assert pauta.mudar_status_tarefa(tarefa["id"], "aberta")["status"] == "aberta"


class TestPautaEnxergaAsFrentes:
    async def test_prompt_mostra_frente_renomeada_criada_e_nao_a_apagada(self, org, pauta):
        pauta.renomear_frente(_id("faculdade"), "Mestrado")
        pauta.apagar_frente(_id("pessoal"))
        pauta.criar_frente("Casa")
        t = pauta.registrar_texto("comprar lâmpada")
        llm = _llm(_decisao(t["id"], nova_titulo="Comprar lâmpada", nova_frente="Casa"))
        with patch("resolvers.pauta_organizar.agente_pauta.organizar_lote", new=llm):
            await org.organizar()
        prompt = llm.call_args.args[0]
        linha_das_frentes = prompt.split("== FRENTES ==")[1].strip().splitlines()[0]
        assert linha_das_frentes == "trabalho, Mestrado, Casa"
        assert executar_query("anotacoes:buscar_por_id", params=(t["id"],))[0]["status"] == "organizada"

    @pytest.mark.parametrize("nome_vindo_do_llm", ["pessoal", "faculdade", "Lazer"])
    async def test_frente_apagada_renomeada_ou_inventada_vira_falha_sem_quebrar(self, org, pauta, nome_vindo_do_llm):
        # o LLM pode devolver um nome que não está (mais) na lista: só aquele texto falha, com o motivo, e o resto anda
        pauta.renomear_frente(_id("faculdade"), "Mestrado")
        pauta.apagar_frente(_id("pessoal"))
        ruim = pauta.registrar_texto("texto que o LLM manda pra frente errada")
        bom = pauta.registrar_texto("texto que vai para o trabalho")
        llm = _llm(_decisao(ruim["id"], nova_titulo="Errado", nova_frente=nome_vindo_do_llm),
                   _decisao(bom["id"], nova_titulo="Certo", nova_frente="trabalho"))
        with patch("resolvers.pauta_organizar.agente_pauta.organizar_lote", new=llm):
            resumo = await org.organizar()
        assert resumo["falhas"] == 1 and resumo["organizados"] == 1
        falha = executar_query("anotacoes:buscar_por_id", params=(ruim["id"],))[0]
        assert falha["status"] == "falhou" and "área que não existe" in falha["erro"]
        assert executar_query("tarefas:listar_da_frente", params=(_id("trabalho"), False))[0]["titulo"] == "Certo"

    async def test_pergunta_esconde_frente_apagada_e_mostra_nome_novo(self, org, pauta, client):
        t = pauta.registrar_texto("ler sobre isso")
        with patch("resolvers.pauta_organizar.agente_pauta.organizar_lote",
                   new=_llm(_decisao(t["id"], confianca="duvida", nova_titulo="Ler", nova_frente="trabalho"))):
            await org.organizar()
        pergunta = client.get("/pauta/perguntas/atual").json()
        apagada = next(o for o in pergunta["opcoes"] if o["rotulo"] == "Pessoal")

        pauta.apagar_frente(_id("pessoal"))
        pauta.renomear_frente(_id("faculdade"), "Mestrado")
        rotulos = [o["rotulo"] for o in client.get("/pauta/perguntas/atual").json()["opcoes"]]
        assert "Pessoal" not in rotulos and "Mestrado" in rotulos

        # responder pela opção escondida (tela antiga aberta) não cria tarefa aberta em frente apagada
        r = client.post(f"/pauta/perguntas/{pergunta['id']}/resposta", json={"opcao": apagada["indice"]})
        assert r.status_code == 409 and "apagada" in r.json()["detail"]
        mestrado = next(o for o in client.get("/pauta/perguntas/atual").json()["opcoes"] if o["rotulo"] == "Mestrado")
        r = client.post(f"/pauta/perguntas/{pergunta['id']}/resposta", json={"opcao": mestrado["indice"]})
        assert r.status_code == 200 and r.json()["tarefa"]["frente"] == "Mestrado"
