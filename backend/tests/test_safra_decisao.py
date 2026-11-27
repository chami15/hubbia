"""Testes do Safra, S4: "posso comprar?" (melhor forma e parcelamento) e "posso tirar?" (retirada da reserva).
Os casos são os exemplos do chefe (jogo de R$ 250 numa fatura de R$ 500, geladeira, viagem, iFood) e as regras do
docs/safra-desenho.md (R1, R4, R7). Puro primeiro; depois o fluxo com Postgres real e o Banco Central simulado."""
from datetime import date
from decimal import Decimal as D

import pytest

import resolvers.safra as safra
import resolvers.safra_simulacao as simulacao
from agents.safra import banco_central
from resolvers.safra_decisao import analisar_retirada, melhor_forma, sugerir_natureza

HOJE = date(2026, 11, 27)


def forma(**kw):
    base = dict(descricao="Compra", natureza="lazer", valor_total=D("250"), valor_avista=D("250"), parcelas_sem_juros=12,
                meses_proveito=None, data_evento=None, hoje=HOJE, compromissos=[], limite=D("3000"), teto=D("500"),
                peso_max_pct=D("15"), cdi_aa=D("14"), percentual_cdi=D("120"), caixinha_nome="Turbo")
    base.update(kw)
    return melhor_forma(**base)


class TestNatureza:
    @pytest.mark.parametrize("descricao,natureza", [
        ("iFood pizza", "consumo"), ("Uber pro trabalho", "consumo"), ("Geladeira Brastemp", "duravel"),
        ("PS5", "duravel"), ("Jogo de PS5", "lazer"), ("Jogo de tabuleiro", "lazer"), ("Viagem pro Chile", "evento"),
        ("Tênis de corrida", "dura_pouco"), ("Coisa qualquer", None),
    ])
    def test_pre_selecao(self, descricao, natureza):
        assert sugerir_natureza(descricao) == natureza


class TestMelhorParcelamento:
    def test_jogo_de_250_que_dura_4_meses_numa_fatura_de_500_vai_em_4x(self):
        # exemplo do chefe: 12x passa do proveito, 1x a 3x pesam demais (15% de 500 = 75), 4x de 62,50 é a escolha
        r = forma(meses_proveito=4)
        assert r["veredito"] == {"forma": "credito", "parcelas": 4, "valor_parcela": D("62.50")}
        por_que = {a["parcelas"]: a["por_que"] for a in r["alternativas"]}
        assert "pesa mais que 15%" in por_que[2] and "pesa mais que 15%" in por_que[3]
        assert por_que[5] == "passa do tempo de proveito" and por_que[12] == "passa do tempo de proveito"

    def test_lazer_de_3_meses_que_pesa_demais_manda_juntar(self):
        # proveito padrão de lazer (3 meses): 3x de 83,34 passa dos 75 de peso e 4x passa do proveito
        r = forma()
        assert r["veredito"]["forma"] == "juntar"
        assert "vale juntar antes" in r["motivos"][0]

    def test_jogo_barato_vai_em_1x_no_credito(self):
        r = forma(valor_total=D("60"), valor_avista=D("60"))
        assert r["veredito"] == {"forma": "credito", "parcelas": 1, "valor_parcela": D("60.00")}

    def test_geladeira_usa_o_maximo_sem_juros(self):
        r = forma(descricao="Geladeira", natureza="duravel", valor_total=D("3000"), valor_avista=D("3000"), teto=D("2000"))
        assert r["veredito"] == {"forma": "credito", "parcelas": 12, "valor_parcela": D("250.00")}

    def test_geladeira_com_desconto_grande_vai_no_pix(self):
        r = forma(natureza="duravel", valor_total=D("3000"), valor_avista=D("2600"), teto=D("2000"))
        assert r["veredito"]["forma"] == "pix" and r["comparacao"]["vencedor"] == "avista"

    def test_geladeira_com_desconto_pequeno_continua_no_credito(self):
        r = forma(natureza="duravel", valor_total=D("3000"), valor_avista=D("2900"), teto=D("2000"))
        assert r["veredito"]["forma"] == "credito" and r["comparacao"]["vencedor"] == "parcelado"
        assert any("desconto à vista não compensa" in m for m in r["motivos"])

    def test_viagem_nenhuma_parcela_depois_do_evento(self):
        # viagem em março de 2027, loja oferece 10x: a primeira parcela cai em dezembro → no máximo 4 (dez a mar)
        r = forma(descricao="Viagem", natureza="evento", valor_total=D("2000"), valor_avista=D("2000"), parcelas_sem_juros=10,
                  data_evento=date(2027, 3, 20), teto=D("4000"))
        assert r["max_parcelas_proveito"] == 4
        assert r["veredito"] == {"forma": "credito", "parcelas": 4, "valor_parcela": D("500.00")}

    def test_viagem_que_pesa_demais_ate_a_data_manda_juntar(self):
        # mesma viagem com teto de 2.000: a parcela pode ter até 300, e até março só cabem 4 parcelas de 500
        r = forma(descricao="Viagem", natureza="evento", valor_total=D("2000"), valor_avista=D("2000"), parcelas_sem_juros=10,
                  data_evento=date(2027, 3, 20), teto=D("2000"))
        assert r["veredito"]["forma"] == "juntar" and "a data do evento" in r["motivos"][0]

    def test_ifood_nunca_parcela_e_vai_no_credito_se_tem_folga(self):
        r = forma(descricao="iFood", natureza="consumo", valor_total=D("45"), valor_avista=D("45"))
        assert r["veredito"] == {"forma": "credito", "parcelas": 1, "valor_parcela": D("45.00")}
        assert all(a["por_que"] == "passa do tempo de proveito" for a in r["alternativas"] if a["parcelas"] > 1)

    def test_consumo_que_pesa_na_fatura_vai_no_pix(self):
        r = forma(descricao="Mercado do mês", natureza="consumo", valor_total=D("400"), valor_avista=D("400"))
        assert r["veredito"]["forma"] == "pix"

    def test_nao_cabe_no_limite(self):
        r = forma(natureza="duravel", valor_total=D("3000"), valor_avista=D("3000"), limite=D("2000"), teto=D("2000"))
        assert not any(a["cabe"] for a in r["alternativas"])
        # as de parcela leve (10x a 12x) caem pelo limite: o parcelado prende os 3.000 inteiros
        assert {a["por_que"] for a in r["alternativas"] if a["parcelas"] >= 10} == {"não cabe no limite"}
        assert r["veredito"]["forma"] == "juntar"

    def test_fatura_que_ja_esta_cheia_empurra_para_menos_peso(self):
        # já tem 450 de fixo numa fatura de teto 500: só cabe parcela de até 50
        fixo = {"descricao": "Fixos", "tipo": "fixo", "valor_parcela": D("450"), "primeiro_mes": date(2026, 1, 1),
                "parcelas_total": None, "ativo": True}
        r = forma(natureza="duravel", valor_total=D("480"), valor_avista=D("480"), compromissos=[fixo])
        assert r["veredito"] == {"forma": "credito", "parcelas": 12, "valor_parcela": D("40.00")}
        # 330 em até 6x: 5x e 6x passam no peso (66 e 55), mas a fatura passaria de 500
        r = forma(natureza="duravel", valor_total=D("330"), valor_avista=D("330"), parcelas_sem_juros=6, compromissos=[fixo])
        assert r["veredito"]["forma"] == "juntar"
        assert any("passa do teto" in (a["por_que"] or "") for a in r["alternativas"])

    def test_sem_teto_nao_pesa_mas_avisa(self):
        r = forma(teto=None, meses_proveito=4)
        assert r["veredito"]["parcelas"] == 1  # sem teto, o menor parcelamento: 1x
        assert any("Sem teto da fatura" in m for m in r["motivos"])

    def test_preco_avista_maior_que_parcelado_e_erro(self):
        with pytest.raises(ValueError, match="não pode ser maior"):
            forma(valor_avista=D("300"))


def caixa(nome, pct, saldo, papel):
    return {"nome": nome, "percentual_cdi": D(pct), "saldo": D(saldo), "papel": papel}


class TestRetirada:
    caixinhas = [caixa("Reserva", "100", "8000", "reserva"), caixa("Reserva 2", "110", "4000", "reserva"),
                 caixa("Turbo", "120", "3000", "investimento")]

    def test_emergencia_retira_da_reserva_que_rende_menos(self):
        r = analisar_retirada(valor=D("9000"), motivo="saude", aporte_recente=False, caixinhas=self.caixinhas,
                              aporte_mensal=D("400"), cdi_aa=D("14"))
        assert r["veredito"] == "retirar"
        assert r["de_onde"] == [{"caixinha": "Reserva", "valor": D("8000.00")}, {"caixinha": "Reserva 2", "valor": D("1000.00")}]
        assert (r["reserva_depois"], r["meses_para_repor"]) == (D("3000.00"), 23)

    def test_emergencia_maior_que_a_reserva(self):
        r = analisar_retirada(valor=D("15000"), motivo="perda_renda", aporte_recente=False, caixinhas=self.caixinhas,
                              aporte_mensal=D("400"), cdi_aa=D("14"))
        assert any("faltam R$ 3.000,00" in m for m in r["motivos"])

    def test_compra_nao_sai_da_reserva(self):
        r = analisar_retirada(valor=D("2000"), motivo="compra", aporte_recente=False, caixinhas=self.caixinhas,
                              aporte_mensal=D("400"), cdi_aa=D("14"))
        assert r["veredito"] == "nao_da_reserva" and r["de_onde"] == []
        assert [o["opcao"] for o in r["opcoes"]] == ["investimento", "credito", "juntar"]
        assert "uns 5 meses" in r["opcoes"][2]["texto"]

    def test_aporte_recente_avisa_do_iof(self):
        r = analisar_retirada(valor=D("500"), motivo="conserto", aporte_recente=True, caixinhas=self.caixinhas,
                              aporte_mensal=D("400"), cdi_aa=D("14"))
        assert any("IOF" in m for m in r["motivos"])

    def test_emergencia_sem_reserva(self):
        r = analisar_retirada(valor=D("500"), motivo="saude", aporte_recente=False, caixinhas=[caixa("Turbo", "120", "100", "investimento")],
                              aporte_mensal=None, cdi_aa=None)
        assert r["veredito"] == "sem_reserva"


@pytest.fixture
def bc(monkeypatch):
    monkeypatch.setattr(banco_central, "buscar_cdi", lambda: (D("14"), date(2026, 11, 26)))
    monkeypatch.setattr(safra, "_hoje", lambda: HOJE)


class TestFluxoComBanco:
    def _cenario(self):
        cartao = safra.criar_cartao("Nubank", D("3000"), 3, 10, teto_fatura=D("500"))
        safra.criar_caixinha("Turbo", D("120"), D("5000"))
        return cartao

    def test_simular_guardar_e_decidir_no_credito_vira_compromisso(self, bc):
        cartao = self._cenario()
        s = simulacao.simular("Jogo de PS5", D("250"), parcelas_sem_juros=12, meses_proveito=4, hoje=HOJE)
        assert s["natureza"] == "lazer"  # pré-selecionado pela descrição
        assert s["resultado"]["veredito"]["parcelas"] == 4
        s = simulacao.decidir_simulacao(s["id"], "credito")
        assert (s["decisao"], s["parcelas_escolhidas"]) == ("credito", 4)
        [c] = safra.listar_compromissos(cartao["id"], mes=HOJE)
        assert (c["descricao"], c["valor_parcela"], c["parcelas_total"], c["primeiro_mes"], c["origem"]) == (
            "Jogo de PS5", D("62.50"), 4, date(2026, 12, 1), "simulacao")

    def test_decidir_duas_vezes_e_conflito(self, bc):
        self._cenario()
        s = simulacao.simular("Geladeira", D("3000"), parcelas_sem_juros=12, hoje=HOJE)
        simulacao.decidir_simulacao(s["id"], "pix")
        with pytest.raises(simulacao.ConflitoDeEstado):
            simulacao.decidir_simulacao(s["id"], "credito")
        assert safra.listar_compromissos(mes=HOJE) == []  # pix não vira compromisso

    def test_nova_compra_entra_na_proxima_simulacao(self, bc):
        cartao = self._cenario()
        safra.criar_compromisso(cartao["id"], "Fixos", "fixo", D("430"), date(2026, 1, 1))
        primeira = simulacao.simular("Fone", D("360"), natureza="duravel", parcelas_sem_juros=6, hoje=HOJE)
        assert primeira["resultado"]["veredito"]["parcelas"] == 6  # 430 + 60 = 490, dentro dos 500
        simulacao.decidir_simulacao(primeira["id"], "credito")
        # a primeira compra agora pesa nas faturas: a mesma compra de novo passaria de 500
        segunda = simulacao.simular("Outro fone", D("360"), natureza="duravel", parcelas_sem_juros=6, hoje=HOJE)
        assert segunda["resultado"]["veredito"]["forma"] == "juntar"

    def test_sem_natureza_e_sem_pista_na_descricao(self, bc):
        self._cenario()
        with pytest.raises(ValueError, match="que tipo de compra"):
            simulacao.simular("Coisa", D("100"), hoje=HOJE)

    def test_evento_exige_data_futura(self, bc):
        self._cenario()
        with pytest.raises(ValueError, match="data dele"):
            simulacao.simular("Viagem", D("2000"), natureza="evento", hoje=HOJE)

    def test_sem_cartao_e_sem_caixinha_ainda_responde_com_avisos(self, bc):
        s = simulacao.simular("Livro", D("50"), natureza="lazer", hoje=HOJE)
        motivos = " ".join(s["resultado"]["motivos"])
        assert "Sem cartão" in motivos and "Sem teto" in motivos

    def test_retirada_pela_api(self, client, bc):
        safra.criar_caixinha("Reserva", D("100"), D("12000"), papel="reserva")
        safra.atualizar_config(renda_manual=D("2000"))
        r = client.post("/safra/retiradas", json={"valor": "1500", "para_que": "dentista", "motivo": "saude"})
        assert r.status_code == 201
        corpo = r.json()
        assert corpo["resultado"]["veredito"] == "retirar"
        assert client.post(f"/safra/retiradas/{corpo['id']}/decisao", json={"decisao": "retirei"}).status_code == 200
        assert client.post(f"/safra/retiradas/{corpo['id']}/decisao", json={"decisao": "desisti"}).status_code == 409
        # registro só: o saldo não mudou sozinho
        assert safra.listar_caixinhas()[0]["saldo"] == D("12000.00")

    def test_simulacao_pela_api(self, client, bc):
        self._cenario()
        r = client.post("/safra/simulacoes", json={"descricao": "iFood", "valor_total": "45"})
        assert r.status_code == 201 and r.json()["resultado"]["veredito"]["forma"] == "credito"
        assert client.get("/safra/natureza", params={"descricao": "geladeira nova"}).json() == {"natureza": "duravel"}
        assert len(client.get("/safra/simulacoes").json()) == 1
        assert client.post("/safra/simulacoes/999/decisao", json={"decisao": "pix"}).status_code == 404


class TestRegressoes:
    """Achados da revisão do backend (2026-11-27). Cada um: o que acontecia e por quê."""

    def test_regressao_decidir_credito_sem_compromisso_travava_a_compra(self, bc, monkeypatch):
        # A decisão e o compromisso eram duas queries soltas: se o INSERT do compromisso falhasse, a simulação ficava
        # "decidida" sem compromisso, e o WHERE decisao IS NULL impedia decidir de novo (compra sumida da fatura).
        safra.criar_cartao("Nubank", D("3000"), 3, 10, teto_fatura=D("500"))
        s = simulacao.simular("Jogo de PS5", D("250"), parcelas_sem_juros=12, meses_proveito=4, hoje=HOJE)
        import utils.sql_manager as sm
        original = sm.sql_manager.load_query

        def quebra(nome, **kw):
            if nome == "safra:inserir_compromisso_da_simulacao":
                return "INSERT INTO tabela_que_nao_existe VALUES (1)"
            return original(nome, **kw)

        monkeypatch.setattr(sm.sql_manager, "load_query", quebra)
        with pytest.raises(Exception):
            simulacao.decidir_simulacao(s["id"], "credito")
        monkeypatch.setattr(sm.sql_manager, "load_query", original)
        assert simulacao.obter_simulacao(s["id"])["decisao"] is None
        assert simulacao.decidir_simulacao(s["id"], "credito")["decisao"] == "credito"

    def test_regressao_parcelas_zero_viravam_o_padrao_em_silencio(self, bc):
        # `parcelas or padrão`: 0 virava as parcelas do veredito em vez de erro
        safra.criar_cartao("Nubank", D("3000"), 3, 10, teto_fatura=D("500"))
        s = simulacao.simular("Jogo de PS5", D("250"), parcelas_sem_juros=12, meses_proveito=4, hoje=HOJE)
        with pytest.raises(ValueError, match="Parcelas"):
            simulacao.decidir_simulacao(s["id"], "credito", 0)
        with pytest.raises(ValueError, match="Parcelas"):
            simulacao.decidir_simulacao(s["id"], "credito", 13)

    def test_regressao_reserva_com_vencimento_entrava_como_disponivel(self):
        # Um CDB da reserva que só libera no vencimento era o primeiro de onde "retirar" (rendia menos),
        # mas aquele dinheiro não está disponível hoje.
        caixinhas = [{**caixa("CDB 2027", "90", "5000", "reserva"), "liquidez": "vencimento", "vencimento": date(2027, 8, 1)},
                     {**caixa("Reserva", "100", "8000", "reserva"), "liquidez": "diaria", "vencimento": None}]
        r = analisar_retirada(valor=D("3000"), motivo="saude", aporte_recente=False, caixinhas=caixinhas,
                              aporte_mensal=D("400"), cdi_aa=D("14"))
        assert r["de_onde"] == [{"caixinha": "Reserva", "valor": D("3000.00")}]

    def test_regressao_perda_do_investimento_calculada_so_na_primeira_caixinha(self):
        # Somava o saldo de todas as caixinhas de investimento para dizer "dá", mas calculava a perda só sobre a
        # primeira (min(saldo, valor)): R$ 500 de uma e R$ 5.000 de outra, tirando 2.000, a perda saía sobre 500.
        caixinhas = [caixa("A", "100", "500", "investimento"), caixa("B", "120", "5000", "investimento")]
        r = analisar_retirada(valor=D("2000"), motivo="compra", aporte_recente=False, caixinhas=caixinhas,
                              aporte_mensal=D("400"), cdi_aa=D("14"))
        texto = next(o["texto"] for o in r["opcoes"] if o["opcao"] == "investimento")
        from resolvers.safra_calculo import projetar_caixinha, reais
        esperado = projetar_caixinha(D("500"), D("14"), D("100"))["ano"]["liquido"] + projetar_caixinha(D("1500"), D("14"), D("120"))["ano"]["liquido"]
        assert reais(esperado) in texto

    def test_regressao_sem_cdi_sumia_a_opcao_de_tirar_do_investimento(self):
        caixinhas = [caixa("B", "120", "5000", "investimento")]
        r = analisar_retirada(valor=D("2000"), motivo="compra", aporte_recente=False, caixinhas=caixinhas,
                              aporte_mensal=D("400"), cdi_aa=None)
        assert any(o["opcao"] == "investimento" for o in r["opcoes"])

    def test_regressao_ultima_parcela_ficava_fora_da_projecao(self):
        # Projetava os meses 0..11, mas a parcela 12 de uma compra em 12x cai no mês 12: um fixo que começa no
        # mês 12 e estoura o teto não era visto.
        fixo_futuro = {"descricao": "Academia", "tipo": "fixo", "valor_parcela": D("480"), "primeiro_mes": date(2027, 11, 1),
                       "parcelas_total": None, "ativo": True}
        r = forma(natureza="duravel", valor_total=D("600"), valor_avista=D("600"), compromissos=[fixo_futuro])
        assert next(a for a in r["alternativas"] if a["parcelas"] == 12)["cabe"] is False

    def test_regressao_compra_nova_reconhecida_pelo_nome(self):
        # A compra nova era achada na fatura pela descrição: um compromisso antigo com o mesmo nome ("Fone") que
        # estourava o teto reprovava a compra nova sem culpa dela.
        antigo = {"descricao": "Fone", "tipo": "parcelada", "valor_parcela": D("600"), "primeiro_mes": date(2027, 6, 1),
                  "parcelas_total": 1, "ativo": True}
        r = forma(descricao="Fone", natureza="duravel", valor_total=D("120"), valor_avista=D("120"), parcelas_sem_juros=3,
                  compromissos=[antigo])
        assert r["veredito"]["forma"] == "credito"

    def test_regressao_frase_de_folga_no_teto_sem_teto(self):
        r = forma(teto=None, meses_proveito=4)
        assert not any("folga no teto" in m for m in r["motivos"])

    def test_regressao_aviso_de_iof_quando_nada_sai_da_reserva(self):
        r = analisar_retirada(valor=D("500"), motivo="compra", aporte_recente=True, caixinhas=TestRetirada.caixinhas,
                              aporte_mensal=D("400"), cdi_aa=D("14"))
        assert not any("IOF" in m for m in r["motivos"])
