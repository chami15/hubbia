"""Testes do Safra, S2: o motor de cálculo (puro), o CDI do Banco Central (cache, uma busca por dia, plano B) e a
carteira/calculadora (Postgres real). A API do Banco Central é sempre simulada: a rede da nuvem a bloqueia e teste
não depende de internet."""
from datetime import date
from decimal import Decimal as D

import pytest

import resolvers.safra as safra
import resolvers.safra_calculo as calc
import resolvers.safra_carteira as carteira
from agents.safra import banco_central

HOJE = date(2026, 11, 27)


class TestFormato:
    @pytest.mark.parametrize("valor,texto", [("1400", "R$ 1.400,00"), ("2806.444", "R$ 2.806,44"), ("0.5", "R$ 0,50"),
                                             ("1234567.89", "R$ 1.234.567,89"), ("-43.56", "-R$ 43,56")])
    def test_reais(self, valor, texto):
        assert calc.reais(D(valor)) == texto

    @pytest.mark.parametrize("valor,texto", [("20", "20%"), ("20.00", "20%"), ("6.5", "6,5%"), ("15.50", "15,5%")])
    def test_pct_sem_notacao_cientifica(self, valor, texto):
        # regressão: `Decimal("20").normalize()` vira "2E+1" e a conta do teto saía "investir 2E+1%"
        assert calc.pct(D(valor)) == texto


class TestImposto:
    @pytest.mark.parametrize("dias,aliquota", [(1, "0.225"), (180, "0.225"), (181, "0.20"), (360, "0.20"), (361, "0.175"),
                                               (720, "0.175"), (721, "0.15")])
    def test_ir_vira_nos_limites(self, dias, aliquota):
        assert calc.aliquota_ir(dias) == D(aliquota)

    @pytest.mark.parametrize("dias,aliquota", [(1, "0.96"), (7, "0.76"), (15, "0.50"), (29, "0.03"), (30, "0"), (400, "0")])
    def test_iof_so_nos_primeiros_29_dias(self, dias, aliquota):
        assert calc.aliquota_iof(dias) == D(aliquota)

    def test_iof_tem_29_degraus_decrescentes(self):
        valores = [calc.aliquota_iof(d) for d in range(1, 30)]
        assert valores == sorted(valores, reverse=True) and len(set(valores)) == 29


class TestRendimento:
    def test_um_ano_a_100_do_cdi_rende_o_cdi(self):
        # 252 dias úteis em 365 corridos: 14% ao ano dá exatamente 14% bruto, e o IR de mais de 360 dias é 17,5%
        p = calc.projetar_caixinha(D("10000"), D("14"), D("100"))
        assert p["ano"] == {"bruto": D("1400.00"), "imposto": D("245.00"), "liquido": D("1155.00")}

    def test_mes_e_seis_meses(self):
        p = calc.projetar_caixinha(D("10000"), D("14"), D("100"))
        assert p["mes"] == {"bruto": D("109.79"), "imposto": D("24.70"), "liquido": D("85.09")}
        assert p["seis_meses"]["liquido"] == D("516.14")

    def test_120_rende_mais_que_100(self):
        a = calc.projetar_caixinha(D("10000"), D("14"), D("100"))["mes"]["liquido"]
        b = calc.projetar_caixinha(D("10000"), D("14"), D("120"))["mes"]["liquido"]
        assert b > a and b - a == D("17.12")  # uns 20% a mais, como esperado

    def test_resgate_na_primeira_semana_quase_tudo_vira_iof(self):
        r = calc.rendimento(D("10000"), D("14"), D("100"), 7)
        assert r.iof / r.bruto == D("0.76")
        assert calc.centavos(r.liquido) == D("4.84")


class TestAvistaOuParcelado:
    def test_geladeira_parcelado_ganha_na_caixinha_de_120(self):
        # exemplo do desenho: R$ 3.000 em 12x de R$ 250 ou R$ 2.850 à vista, CDI 14%
        r = calc.comparar_avista_parcelado(D("2850"), 12, D("250"), D("14"), D("120"))
        assert (r.vencedor, r.valor_presente, r.vantagem, r.desconto_empate_pct) == ("parcelado", D("2806.44"), D("43.56"), D("6.5"))

    def test_mesma_geladeira_na_caixinha_de_100_ganha_menos(self):
        r = calc.comparar_avista_parcelado(D("2850"), 12, D("250"), D("14"), D("100"))
        assert (r.vencedor, r.vantagem, r.desconto_empate_pct) == ("parcelado", D("12.19"), D("5.4"))

    def test_desconto_de_10_por_cento_faz_o_avista_ganhar(self):
        r = calc.comparar_avista_parcelado(D("1080"), 10, D("120"), D("14"), D("100"))
        assert (r.vencedor, r.vantagem) == ("avista", D("65.07"))

    def test_sem_desconto_parcelado_sem_juros_sempre_ganha(self):
        r = calc.comparar_avista_parcelado(D("1200"), 10, D("120"), D("14"), D("100"))
        assert r.vencedor == "parcelado"

    def test_no_ponto_de_empate_vira_empate(self):
        r = calc.comparar_avista_parcelado(D("1200"), 10, D("120"), D("14"), D("100"))
        empate = calc.comparar_avista_parcelado(r.valor_presente, 10, D("120"), D("14"), D("100"))
        assert empate.vencedor == "empate" and empate.vantagem == 0

    def test_parcelado_com_juros_perde(self):
        # 10x de R$ 135 (R$ 1.350) contra R$ 1.200 à vista: juros de 12,5% no total
        assert calc.comparar_avista_parcelado(D("1200"), 10, D("135"), D("14"), D("120")).vencedor == "avista"

    def test_confere_com_conta_independente_em_float(self):
        # a mesma conta feita de outro jeito (float, laço explícito): pega erro de fórmula, não só de arredondamento
        cdi, pct = 0.14, 1.2
        dia = ((1 + cdi) ** (1 / 252) - 1) * pct
        vp = 0.0
        for k in range(12):
            d = 30 + 30 * k
            ir = 0.225 if d <= 180 else 0.20 if d <= 360 else 0.175
            vp += 250 / (1 + ((1 + dia) ** round(d * 252 / 365) - 1) * (1 - ir))
        r = calc.comparar_avista_parcelado(D("2850"), 12, D("250"), D("14"), D("120"))
        assert abs(float(r.valor_presente) - vp) < 0.01


class TestBancoCentral:
    def test_anualiza_o_cdi_do_dia(self):
        assert banco_central.anualizar(D("0.055131")) == D("14.900")

    def test_interpreta_a_resposta(self):
        assert banco_central.interpretar([{"data": "26/11/2026", "valor": "0.055131"}]) == (D("14.900"), date(2026, 11, 26))

    def test_resposta_real_da_api(self):
        # copiada da API em 2026-11-27 (série 12, os dois últimos dias): o parser lê a forma de verdade, não a imaginada
        real = [{"data": "25/11/2026", "valor": "0.050788"}, {"data": "26/11/2026", "valor": "0.050788"}]
        assert banco_central.interpretar(real) == (D("13.650"), date(2026, 11, 26))

    @pytest.mark.parametrize("corpo", [[], [{"data": "x", "valor": "1"}], [{"data": "26/11/2026", "valor": "9"}], {"erro": 1}])
    def test_resposta_estranha_e_recusada(self, corpo):
        with pytest.raises(ValueError):
            banco_central.interpretar(corpo)


@pytest.fixture
def bc(monkeypatch):
    """Banco Central simulado: conta as chamadas e responde o que o teste mandar (valor ou exceção)."""
    estado = {"chamadas": 0, "resposta": (D("14.900"), date(2026, 11, 26))}

    def buscar():
        estado["chamadas"] += 1
        if isinstance(estado["resposta"], Exception):
            raise estado["resposta"]
        return estado["resposta"]

    monkeypatch.setattr(banco_central, "buscar_cdi", buscar)
    return estado


class TestCdiAtual:
    def test_busca_uma_vez_por_dia(self, bc):
        assert carteira.cdi_atual(HOJE)["cdi_aa"] == D("14.900")
        carteira.cdi_atual(HOJE)
        carteira.cdi_atual(HOJE)
        assert bc["chamadas"] == 1
        carteira.cdi_atual(date(2026, 11, 28))
        assert bc["chamadas"] == 2

    def test_falha_tambem_conta_como_a_busca_do_dia(self, bc):
        # sem isso, um Banco Central fora do ar seria chamado a cada abertura do painel
        bc["resposta"] = RuntimeError("fora do ar")
        carteira.cdi_atual(HOJE)
        carteira.cdi_atual(HOJE)
        assert bc["chamadas"] == 1

    def test_falha_usa_o_digitado(self, bc):
        safra.atualizar_config(cdi_manual_aa=D("13.5"))
        bc["resposta"] = RuntimeError("fora do ar")
        assert carteira.cdi_atual(HOJE) == {"cdi_aa": D("13.500"), "fonte": "manual", "data": None, "aviso": None}

    def test_banco_central_recente_ganha_do_digitado(self, bc):
        safra.atualizar_config(cdi_manual_aa=D("13.5"))
        assert carteira.cdi_atual(HOJE)["fonte"] == "banco_central"

    def test_valor_antigo_vale_com_aviso_da_data(self, bc):
        carteira.cdi_atual(HOJE)
        bc["resposta"] = RuntimeError("fora do ar")
        r = carteira.cdi_atual(date(2026, 12, 20))
        assert r["fonte"] == "banco_central_antigo" and r["cdi_aa"] == D("14.900")
        assert "26/11/2026" in r["aviso"]

    def test_sem_nada_nao_chuta(self, bc):
        bc["resposta"] = RuntimeError("fora do ar")
        r = carteira.cdi_atual(HOJE)
        assert r["cdi_aa"] is None and "Digite o CDI" in r["aviso"]


class TestCarteiraECalculadora:
    def test_carteira_com_as_duas_caixinhas(self, bc):
        safra.criar_caixinha("Reserva", D("100"), D("10000"), papel="reserva")
        safra.criar_caixinha("Turbo", D("120"), D("10000"))
        r = carteira.carteira(HOJE)
        reserva, turbo = r["caixinhas"]
        assert reserva["rendimento"]["mes"]["liquido"] < turbo["rendimento"]["mes"]["liquido"]
        assert reserva["a_mais_na_melhor"]["caixinha"] == "Turbo"
        assert reserva["a_mais_na_melhor"]["por_mes"] > 0
        assert turbo["a_mais_na_melhor"] is None

    def test_carteira_sem_cdi_mostra_as_caixinhas_sem_conta(self, bc):
        bc["resposta"] = RuntimeError("fora do ar")
        safra.criar_caixinha("Reserva", D("100"), D("10000"))
        r = carteira.carteira(HOJE)
        assert r["caixinhas"][0]["rendimento"] is None and r["cdi"]["aviso"]

    def test_calculadora_usa_a_melhor_caixinha_por_padrao(self, bc):
        safra.criar_caixinha("Reserva", D("100"), D("10000"))
        safra.criar_caixinha("Turbo", D("120"), D("1000"))
        r = carteira.comparar(D("2850"), 12, D("250"), hoje=HOJE)
        assert r["caixinha"]["nome"] == "Turbo"
        assert r["vencedor"] == "parcelado"
        # CDI simulado de 14,9% (fixture `bc`), não os 14% dos vetores acima: por isso o número difere do exemplo do desenho
        assert r["frase"] == "Parcelado ganha: basta deixar R$ 2.795,23 na caixinha Turbo para pagar as parcelas, R$ 54,77 a menos que os R$ 2.850,00 à vista."

    def test_calculadora_sem_cdi_recusa_com_a_frase_do_aviso(self, bc):
        bc["resposta"] = RuntimeError("fora do ar")
        safra.criar_caixinha("Reserva", D("100"), D("10000"))
        with pytest.raises(ValueError, match="Digite o CDI"):
            carteira.comparar(D("1000"), 10, D("100"), hoje=HOJE)

    def test_calculadora_sem_caixinha(self, bc):
        with pytest.raises(ValueError, match="Cadastre ao menos uma caixinha"):
            carteira.comparar(D("1000"), 10, D("100"), hoje=HOJE)

    def test_http(self, client, bc, monkeypatch):
        # Regressão (issue #20): a rota lê o dia real, mas a fixture `bc`
        # responde com data fixa (2026-11-26); sem injetar o relógio, o
        # teste quebrava sozinho quando o CDI simulado passava de 7 dias.
        monkeypatch.setattr(safra, "_hoje", lambda: HOJE)
        client.post("/safra/caixinhas", json={"nome": "Turbo", "percentual_cdi": "120", "saldo": "1000"})
        r = client.post("/safra/calcular/avista-ou-parcelado", json={"valor_avista": "2850", "parcelas": 12, "valor_parcela": "250"})
        assert r.status_code == 200 and r.json()["vencedor"] in ("parcelado", "avista", "empate")
        assert client.post("/safra/calcular/avista-ou-parcelado",
                           json={"valor_avista": "2850", "parcelas": 30, "valor_parcela": "250"}).status_code == 422
        assert client.get("/safra/carteira").status_code == 200
        assert client.get("/safra/cdi").json()["fonte"] == "banco_central"
