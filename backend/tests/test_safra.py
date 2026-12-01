"""Testes do Safra (gerente do dinheiro), fase S1: o cadastro. Postgres real, nada de LLM.
O que se prova: validações com a frase certa (422), 404 do que não existe, dinheiro exato em centavos, e que
compromisso terminado sai da lista sem sumir do banco. Desenho: docs/safra-desenho.md."""
from datetime import date
from decimal import Decimal

import pytest

import resolvers.safra as safra


@pytest.fixture
def cartao() -> dict:
    return safra.criar_cartao("Nubank", Decimal("3000"), dia_fechamento=3, dia_vencimento=10, teto_fatura=Decimal("800"))


class TestCaixinhas:
    def test_as_duas_caixinhas_do_chefe(self):
        safra.criar_caixinha("Reserva", Decimal("100"), Decimal("12000"), papel="reserva")
        safra.criar_caixinha("Turbo", Decimal("120"), Decimal("3500.50"))
        lista = safra.listar_caixinhas()
        # a reserva vem primeiro: é o objetivo 1 do plano
        assert [(c["nome"], c["percentual_cdi"], c["saldo"], c["papel"]) for c in lista] == [
            ("Reserva", Decimal("100.00"), Decimal("12000.00"), "reserva"),
            ("Turbo", Decimal("120.00"), Decimal("3500.50"), "investimento"),
        ]

    def test_saldo_atualizado_a_mao_e_arredondado_no_centavo(self):
        c = safra.criar_caixinha("Turbo", Decimal("120"))
        c = safra.atualizar_caixinha(c["id"], saldo=Decimal("1234.567"))
        assert c["saldo"] == Decimal("1234.57")
        assert c["percentual_cdi"] == Decimal("120.00")  # o que não veio não muda

    @pytest.mark.parametrize("pct", [Decimal("0"), Decimal("-5"), Decimal("301")])
    def test_percentual_do_cdi_fora_da_faixa(self, pct):
        with pytest.raises(ValueError, match="Percentual do CDI"):
            safra.criar_caixinha("X", pct)

    def test_saldo_negativo(self):
        with pytest.raises(ValueError, match="não pode ser negativo"):
            safra.criar_caixinha("X", Decimal("100"), Decimal("-1"))

    def test_liquidez_no_vencimento_exige_data(self):
        with pytest.raises(ValueError, match="data de vencimento"):
            safra.criar_caixinha("CDB 2027", Decimal("110"), liquidez="vencimento")
        c = safra.criar_caixinha("CDB 2027", Decimal("110"), liquidez="vencimento", vencimento=date(2027, 6, 1))
        assert c["vencimento"] == date(2027, 6, 1)

    def test_liquidez_diaria_ignora_vencimento(self):
        c = safra.criar_caixinha("Turbo", Decimal("120"), vencimento=date(2030, 1, 1))
        assert c["vencimento"] is None

    def test_desligada_sai_da_lista_mas_fica_no_banco(self):
        c = safra.criar_caixinha("Antiga", Decimal("90"))
        safra.atualizar_caixinha(c["id"], ativa=False)
        assert safra.listar_caixinhas() == []
        assert [x["nome"] for x in safra.listar_caixinhas(incluir_inativas=True)] == ["Antiga"]

    def test_inexistente(self):
        with pytest.raises(LookupError):
            safra.atualizar_caixinha(999, saldo=Decimal("1"))


class TestCartao:
    def test_teto_nao_passa_do_limite(self):
        with pytest.raises(ValueError, match="não pode passar do limite"):
            safra.criar_cartao("Nubank", Decimal("1000"), 3, 10, teto_fatura=Decimal("1500"))

    def test_dia_invalido(self):
        with pytest.raises(ValueError, match="Dia do fechamento"):
            safra.criar_cartao("Nubank", Decimal("1000"), 0, 10)

    def test_tirar_o_teto_volta_a_nulo(self, cartao):
        assert safra.atualizar_cartao(cartao["id"], teto_fatura=None)["teto_fatura"] is None

    def test_baixar_o_limite_abaixo_do_teto_e_recusado(self, cartao):
        with pytest.raises(ValueError, match="não pode passar do limite"):
            safra.atualizar_cartao(cartao["id"], limite=Decimal("500"))


class TestCompromissos:
    def test_parcela_do_mes_e_conta_nao_coluna(self, cartao):
        # comprou em 10x, primeira parcela na fatura de setembro de 2026
        safra.criar_compromisso(cartao["id"], "Fone", "parcelada", Decimal("59.90"), date(2026, 9, 15), 10)
        [c] = safra.listar_compromissos(mes=date(2026, 11, 20))
        assert c["primeiro_mes"] == date(2026, 9, 1)  # sempre o dia 1 do mês
        assert c["ultimo_mes"] == date(2027, 6, 1)
        assert c["parcela_do_mes"] == 3
        assert c["em_andamento"] is True

    def test_parcelado_terminado_sai_da_lista_mas_fica_no_banco(self, cartao):
        safra.criar_compromisso(cartao["id"], "Tênis", "parcelada", Decimal("100"), date(2026, 8, 1), 3)
        safra.criar_compromisso(cartao["id"], "Streaming", "fixo", Decimal("39.90"), date(2025, 1, 1))
        # outubro é a última parcela do tênis; em novembro ele já terminou
        assert {c["descricao"] for c in safra.listar_compromissos(mes=date(2026, 10, 1))} == {"Tênis", "Streaming"}
        assert {c["descricao"] for c in safra.listar_compromissos(mes=date(2026, 11, 1))} == {"Streaming"}
        todos = safra.listar_compromissos(mes=date(2026, 11, 1), incluir_encerrados=True)
        assert {c["descricao"]: c["em_andamento"] for c in todos} == {"Tênis": False, "Streaming": True}

    def test_fixo_nao_tem_fim_e_ignora_parcelas(self, cartao):
        c = safra.criar_compromisso(cartao["id"], "Academia", "fixo", Decimal("99.90"), date(2026, 1, 1), parcelas_total=12)
        assert c["parcelas_total"] is None
        [lista] = safra.listar_compromissos(mes=date(2030, 1, 1))
        assert lista["descricao"] == "Academia"

    def test_parcelado_exige_parcelas(self, cartao):
        with pytest.raises(ValueError, match="número de parcelas"):
            safra.criar_compromisso(cartao["id"], "Geladeira", "parcelada", Decimal("250"), date(2026, 12, 1))
        with pytest.raises(ValueError, match="número de parcelas"):
            safra.criar_compromisso(cartao["id"], "Geladeira", "parcelada", Decimal("250"), date(2026, 12, 1), 49)

    def test_encerrar_antes_da_hora(self, cartao):
        c = safra.criar_compromisso(cartao["id"], "Curso", "parcelada", Decimal("80"), date(2026, 11, 1), 6)
        safra.atualizar_compromisso(c["id"], ativo=False)
        assert safra.listar_compromissos(mes=date(2026, 11, 1)) == []

    def test_tipo_nao_muda(self, cartao):
        c = safra.criar_compromisso(cartao["id"], "Curso", "parcelada", Decimal("80"), date(2026, 11, 1), 6)
        with pytest.raises(ValueError, match="Tipo e cartão não mudam"):
            safra.atualizar_compromisso(c["id"], tipo="fixo")

    def test_cartao_inexistente_ou_desligado(self, cartao):
        with pytest.raises(LookupError):
            safra.criar_compromisso(999, "X", "fixo", Decimal("10"), date(2026, 11, 1))
        safra.atualizar_cartao(cartao["id"], ativo=False)
        with pytest.raises(ValueError, match="desligado"):
            safra.criar_compromisso(cartao["id"], "X", "fixo", Decimal("10"), date(2026, 11, 1))

    def test_filtra_por_cartao(self, cartao):
        outro = safra.criar_cartao("Itaú", Decimal("2000"), 5, 12)
        safra.criar_compromisso(cartao["id"], "A", "fixo", Decimal("10"), date(2026, 1, 1))
        safra.criar_compromisso(outro["id"], "B", "fixo", Decimal("10"), date(2026, 1, 1))
        assert [c["descricao"] for c in safra.listar_compromissos(outro["id"], mes=date(2026, 11, 1))] == ["B"]


class TestObjetivos:
    def test_entram_no_fim_da_fila(self, monkeypatch):
        monkeypatch.setattr(safra, "_hoje", lambda: date(2026, 11, 27))
        safra.criar_objetivo("Viagem", Decimal("6000"), date(2027, 7, 1))
        safra.criar_objetivo("Notebook", Decimal("5000"))
        assert [(o["nome"], o["ordem"]) for o in safra.listar_objetivos()] == [("Viagem", 1), ("Notebook", 2)]

    def test_prazo_no_passado_e_recusado(self, monkeypatch):
        monkeypatch.setattr(safra, "_hoje", lambda: date(2026, 11, 27))
        with pytest.raises(ValueError, match="no futuro"):
            safra.criar_objetivo("Viagem", Decimal("6000"), date(2026, 11, 27))

    def test_concluido_sai_da_lista(self):
        o = safra.criar_objetivo("Notebook", Decimal("5000"))
        safra.atualizar_objetivo(o["id"], concluido=True)
        assert safra.listar_objetivos() == []
        assert len(safra.listar_objetivos(incluir_concluidos=True)) == 1

    def test_mexer_no_nome_nao_exige_prazo_futuro(self, monkeypatch):
        # um objetivo cujo prazo passou continua editável (o prazo velho é histórico, não erro)
        monkeypatch.setattr(safra, "_hoje", lambda: date(2026, 1, 1))
        o = safra.criar_objetivo("Viagem", Decimal("6000"), date(2026, 6, 1))
        monkeypatch.setattr(safra, "_hoje", lambda: date(2026, 11, 27))
        assert safra.atualizar_objetivo(o["id"], nome="Viagem ao Chile")["nome"] == "Viagem ao Chile"


class TestConfig:
    def test_padroes_do_desenho(self):
        c = safra.obter_config()
        assert (c["investimento_min_pct"], c["reserva_meses"], c["peso_max_parcela_pct"]) == (Decimal("20.00"), 6, Decimal("15.00"))
        assert c["renda_manual"] is None and c["cdi_manual_aa"] is None

    def test_muda_so_o_que_veio_e_apaga_com_none(self):
        safra.atualizar_config(investimento_min_pct=Decimal("30"), renda_manual=Decimal("2000"))
        c = safra.atualizar_config(renda_manual=None)
        assert c["investimento_min_pct"] == Decimal("30.00")
        assert c["renda_manual"] is None

    @pytest.mark.parametrize("campo,valor,trecho", [
        ("investimento_min_pct", Decimal("101"), "Investimento mínimo"),
        ("reserva_meses", 0, "Meses de reserva"),
        ("peso_max_parcela_pct", Decimal("0"), "Peso máximo"),
        ("renda_manual", Decimal("0"), "Renda"),
        ("cdi_manual_aa", Decimal("0"), "CDI"),
    ])
    def test_valores_fora_da_faixa(self, campo, valor, trecho):
        with pytest.raises(ValueError, match=trecho):
            safra.atualizar_config(**{campo: valor})

    def test_chave_desconhecida(self):
        with pytest.raises(ValueError, match="desconhecida"):
            safra.atualizar_config(cdi_bc_aa=Decimal("14"))  # o do Banco Central é cache, não se digita


class TestHttp:
    def test_cadastro_completo_pela_api(self, client):
        r = client.post("/safra/caixinhas", json={"nome": "Reserva", "percentual_cdi": "100", "saldo": "12000", "papel": "reserva"})
        assert r.status_code == 201
        r = client.post("/safra/cartoes", json={"nome": "Nubank", "limite": "3000", "dia_fechamento": 3, "dia_vencimento": 10})
        assert r.status_code == 201
        cartao_id = r.json()["id"]
        r = client.post("/safra/compromissos", json={
            "cartao_id": cartao_id, "descricao": "Jogo", "tipo": "parcelada", "valor_parcela": "62.50",
            "primeiro_mes": "2099-01-01", "parcelas_total": 4,
        })
        assert r.status_code == 201
        # o jogo ainda não começou, mas já pesa nas faturas futuras: aparece na lista, sem parcela no mês atual
        [jogo] = client.get("/safra/compromissos").json()
        assert jogo["descricao"] == "Jogo" and jogo["parcela_do_mes"] is None
        assert client.patch("/safra/config", json={"renda_manual": "2000"}).json()["renda_manual"] in ("2000.00", 2000.0)

    def test_erros_viram_status_certos(self, client):
        assert client.patch("/safra/caixinhas/999", json={"saldo": "1"}).status_code == 404
        r = client.post("/safra/caixinhas", json={"nome": "X", "percentual_cdi": "500"})
        assert r.status_code == 422 and "Percentual do CDI" in r.json()["detail"]
        assert client.post("/safra/caixinhas", json={"nome": "X", "percentual_cdi": "100", "papel": "aposta"}).status_code == 422

    def test_patch_com_null_so_apaga_o_que_pode(self, client):
        cartao = client.post("/safra/cartoes", json={"nome": "Nubank", "limite": "3000", "dia_fechamento": 3,
                                                     "dia_vencimento": 10, "teto_fatura": "800"}).json()
        # `limite: null` não apaga o limite (não é anulável); `teto_fatura: null` tira o teto
        r = client.patch(f"/safra/cartoes/{cartao['id']}", json={"limite": None, "teto_fatura": None})
        assert r.status_code == 200
        assert r.json()["teto_fatura"] is None
        assert r.json()["limite"] in ("3000.00", 3000.0)
