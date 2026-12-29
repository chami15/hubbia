"""O juiz dos casos de qualidade da Pauta (scripts/avaliar_pauta.py, issue #23): checagem em código, sem LLM."""
from agents.pauta.agente import DecisaoTexto
from scripts import avaliar_pauta as av


def _d(**kw) -> DecisaoTexto:
    base = {"texto_id": 901, "destino": "existente", "tarefa_id": 11, "termos": [], "confianca": "certa", "candidatos": [],
            "prazo": None, "itens": []}
    return DecisaoTexto(**{**base, **kw})


def _caso(nome: str) -> av.Caso:
    return next(c for c in av.CASOS if c.nome == nome)


def test_acerto_passa():
    assert av.avaliar(_caso("vai para a tarefa óbvia"), [_d()]) == []


def test_tarefa_inventada_e_tarefa_errada():
    falhas = av.avaliar(_caso("vai para a tarefa óbvia"), [_d(tarefa_id=99)])
    assert any("inventou" in f for f in falhas) and any("esperava 11" in f for f in falhas)


def test_prazo_inventado_ou_errado():
    assert av.avaliar(_caso("sem prazo não inventa prazo"), [_d(tarefa_id=12, prazo="2027-01-10")])
    assert av.avaliar(_caso("prazo relativo vira data"), [_d(tarefa_id=21, prazo="2027-01-08")]) == []


def test_ambiguo_tem_de_perguntar():
    caso = _caso("ambíguo pergunta em vez de chutar")
    assert av.avaliar(caso, [_d(tarefa_id=12, confianca="duvida", candidatos=[12, 11])]) == []
    assert av.avaliar(caso, [_d(tarefa_id=12)])


def test_tarefa_nova_confere_frente_e_titulo():
    caso = _caso("assunto novo vira tarefa nova na frente certa")
    ok = _d(destino="nova", tarefa_id=None, nova_titulo="Marcar dentista", nova_frente="pessoal")
    assert av.avaliar(caso, [ok]) == []
    assert av.avaliar(caso, [_d(destino="nova", tarefa_id=None, nova_titulo="Limpeza", nova_frente="trabalho")])


def test_checklist_com_item_a_mais():
    caso = _caso("lista vira checklist sem inventar item")
    assert av.avaliar(caso, [_d(tarefa_id=31, itens=["a", "b", "c", "d"])])


def test_sem_chamar_nao_gasta(monkeypatch, capsys):
    # Regra de custo: sem --chamar, nada de LLM (o script só lista os casos).
    import agents.pauta.agente as agente

    monkeypatch.setattr(agente, "organizar_lote", lambda *_: (_ for _ in ()).throw(AssertionError("chamou o LLM")))
    monkeypatch.setattr("sys.argv", ["avaliar_pauta"])
    assert av.main() == 0
    assert "Rode com --chamar" in capsys.readouterr().out


def test_regressao_caso_ambiguo_com_uma_tarefa_so_reprovava_o_modelo_certo():
    # O caso "o servidor caiu de novo" tinha UMA tarefa com o termo "servidor". O prompt manda perguntar só quando há
    # mais de uma tarefa possível, então o modelo acertou ao decidir e o caso o reprovou (rodada na VPS, 29/12).
    # Caso de dúvida tem de ter um termo do texto em pelo menos duas tarefas.
    for caso in (c for c in av.CASOS if c.duvida):
        texto = caso.texto.lower()
        possiveis = [t for t in av.TAREFAS if any(termo.lower() in texto for termo in t["termos"])]
        assert len(possiveis) >= 2, f"{caso.nome}: só {len(possiveis)} tarefa possível, não é ambíguo"


def test_regressao_script_saia_sem_fechar_o_banco(monkeypatch):
    # Com --chamar, o pool de conexões ficava aberto: no fim, ~10 s parado e "couldn't stop thread pool-1-worker".
    fechou = []

    async def rodar_falso():
        return 0

    monkeypatch.setattr(av, "_rodar", rodar_falso)
    monkeypatch.setattr("utils.connection.close_pool", lambda: fechou.append(1))
    monkeypatch.setattr("sys.argv", ["avaliar_pauta", "--chamar"])
    assert av.main() == 0
    assert fechou == [1]
