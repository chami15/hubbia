"""Testes do Safra, S3: leitura da Cifra (só leitura), projeção das 12 faturas com o limite, teto ideal com o
investimento mínimo de 20%, plano com a reserva primeiro, e os avisos do painel. Postgres real para a Cifra."""
from datetime import date
from decimal import Decimal as D
from itertools import count

import pytest

import resolvers.safra as safra
import resolvers.safra_cifra as cifra
import resolvers.safra_planejamento as planejamento
import resolvers.safra_regras as regras
from utils.query_executor import executar_query

HOJE = date(2026, 11, 27)
_seq = count()


def lancar(data: date, valor: str, tipo: str, descricao: str) -> None:
    """Uma linha de extrato na tabela da Cifra (como o import dela faria)."""
    executar_query("transacoes:inserir", returning=True, params=(
        "nubank", data, D(valor), tipo, descricao, descricao, None, f"teste-{next(_seq)}", None))


def comp(descricao, tipo, valor, primeiro_mes, parcelas=None, ativo=True):
    return {"descricao": descricao, "tipo": tipo, "valor_parcela": D(valor), "primeiro_mes": primeiro_mes,
            "parcelas_total": parcelas, "ativo": ativo}


class TestClassificacao:
    @pytest.mark.parametrize("descricao,tipo,esperado", [
        ("Pagamento de fatura", "saida", "fatura"),
        ("PAG FATURA CARTAO", "saida", "fatura"),
        ("Aplicação RDB", "saida", "caixinha"),
        ("Resgate RDB", "entrada", "caixinha"),
        ("Dinheiro guardado", "saida", "caixinha"),
        ("Transferência recebida pelo Pix - Empresa X", "entrada", "normal"),
        ("Ifood", "saida", "normal"),
        # "fatura" numa entrada (estorno, por exemplo) não é pagamento de fatura
        ("Estorno fatura", "entrada", "normal"),
    ])
    def test_classifica(self, descricao, tipo, esperado):
        assert cifra.classificar(descricao, tipo) == esperado


class TestMediasDaCifra:
    def test_tres_meses_completos_sem_caixinha_e_com_fatura_separada(self):
        for mes in (8, 9, 10):
            lancar(date(2026, mes, 5), "3000", "entrada", "Transferência recebida pelo Pix - Empresa X")
            lancar(date(2026, mes, 6), "1000", "saida", "Aluguel")
            lancar(date(2026, mes, 10), "500", "saida", "Pagamento de fatura")
            lancar(date(2026, mes, 11), "600", "saida", "Aplicação RDB")
        # o mês corrente (pela metade) e o de 4 meses atrás ficam de fora
        lancar(date(2026, 11, 5), "9999", "entrada", "Salário")
        lancar(date(2026, 7, 5), "9999", "entrada", "Salário")
        m = cifra.medias(HOJE)
        assert (m.meses_com_dado, m.renda, m.gastos_fora_do_cartao, m.fatura) == (3, D("3000.00"), D("1000.00"), D("500.00"))

    def test_media_so_dos_meses_com_dado(self):
        lancar(date(2026, 10, 5), "2000", "entrada", "Salário")
        assert cifra.medias(HOJE).renda == D("2000.00")  # um mês de extrato: média de um, não 2000/3

    def test_sem_extrato(self):
        assert cifra.medias(HOJE) == cifra.Medias(0, None, None, None)

    def test_nao_escreve_na_cifra(self):
        lancar(date(2026, 10, 5), "2000", "entrada", "Salário")
        antes = executar_query("transacoes:resumo_mensal", params=(date(2026, 10, 1), date(2026, 10, 1)))
        cifra.medias(HOJE)
        planejamento.planejamento(hoje=HOJE)
        assert executar_query("transacoes:resumo_mensal", params=(date(2026, 10, 1), date(2026, 10, 1))) == antes


class TestFaturas:
    def test_soma_fixo_e_parcelas_mes_a_mes(self):
        compromissos = [
            comp("Streaming", "fixo", "40", date(2026, 1, 1)),
            comp("Jogo", "parcelada", "62.50", date(2026, 12, 1), 4),
            comp("Tênis", "parcelada", "100", date(2026, 9, 1), 3),  # última em novembro
        ]
        f = regras.projetar_faturas(compromissos, HOJE, D("3000"), D("500"))
        assert len(f) == 12
        assert [(x["mes"], x["fatura"]) for x in f[:6]] == [
            (date(2026, 11, 1), D("140.00")), (date(2026, 12, 1), D("102.50")), (date(2027, 1, 1), D("102.50")),
            (date(2027, 2, 1), D("102.50")), (date(2027, 3, 1), D("102.50")), (date(2027, 4, 1), D("40.00")),
        ]
        assert [i["parcela"] for i in f[1]["itens"] if i["descricao"] == "Jogo"] == ["1/4"]

    def test_limite_prende_o_parcelado_inteiro_e_vai_soltando(self):
        # geladeira 12x de 250 começando em dezembro: em novembro já prende os 3.000 todos
        f = regras.projetar_faturas([comp("Geladeira", "parcelada", "250", date(2026, 12, 1), 12)], HOJE, D("5000"), None)
        assert [x["limite_livre"] for x in f[:4]] == [D("2000.00"), D("2000.00"), D("2250.00"), D("2500.00")]

    def test_fixo_prende_so_o_mes_dele(self):
        f = regras.projetar_faturas([comp("Academia", "fixo", "100", date(2026, 1, 1))], HOJE, D("1000"), None)
        assert {x["limite_livre"] for x in f} == {D("900.00")}

    def test_acima_do_teto_e_desligado_nao_conta(self):
        compromissos = [comp("Viagem", "parcelada", "600", date(2026, 11, 1), 2), comp("Antigo", "fixo", "999", date(2026, 1, 1), ativo=False)]
        f = regras.projetar_faturas(compromissos, HOJE, D("3000"), D("500"))
        assert [x["acima_do_teto"] for x in f[:3]] == [True, True, False]
        assert f[0]["fatura"] == D("600.00")


class TestTetoIdeal:
    def test_conta_com_os_20_por_cento(self):
        t = regras.teto_ideal(None, D("3000"), D("1000"), D("20"))
        assert (t.valor, t.investimento_minimo, t.fonte_renda) == (D("1400.00"), D("600.00"), "cifra")
        assert t.conta == "renda R$ 3.000,00 − gastos fora do cartão R$ 1.000,00 − investir 20% (R$ 600,00) = R$ 1.400,00"

    def test_renda_digitada_vale_mais_que_a_da_cifra(self):
        assert regras.teto_ideal(D("2000"), D("3000"), D("1000"), D("20")).valor == D("600.00")

    def test_sem_renda_nao_chuta(self):
        t = regras.teto_ideal(None, None, None, D("20"))
        assert t.valor is None and "digite sua renda" in t.conta

    def test_sem_extrato_avisa_que_nao_descontou_gastos(self):
        t = regras.teto_ideal(D("2000"), None, None, D("20"))
        assert t.valor == D("1600.00") and "não foram descontados" in t.conta

    def test_teto_de_sobra_pequena_continua_valendo(self):
        assert regras.teto_ideal(D("2000"), None, D("1550"), D("20")).valor == D("50.00")


class TestPlano:
    def test_reserva_de_6_vezes_a_renda_vem_primeiro(self):
        # exemplo do chefe: renda de 2.000 → reserva de 12.000
        p = regras.plano(D("2000"), D("20"), 6, D("4000"), D("0"), [], HOJE)
        assert (p["reserva"]["alvo"], p["reserva"]["falta"], p["aporte_mensal"]) == (D("12000.00"), D("8000.00"), D("400.00"))
        assert p["reserva"]["meses_para_completar"] == 20 and not p["reserva"]["completa"]

    def test_objetivo_espera_a_reserva(self):
        objetivos = [{"id": 1, "nome": "Viagem", "valor_alvo": D("2000"), "prazo": date(2027, 11, 1)}]
        p = regras.plano(D("2000"), D("20"), 6, D("10000"), D("0"), objetivos, HOJE)
        # 5 meses para a reserva (2.000 / 400) e mais 5 para a viagem: 10 meses, dentro dos 12 do prazo
        [o] = p["objetivos"]
        assert (o["meses_no_ritmo"], o["por_mes_no_prazo"], o["chega_no_prazo"]) == (10, D("166.67"), True)

    def test_objetivos_enchem_na_ordem_pelo_saldo_investido(self):
        objetivos = [{"id": 1, "nome": "A", "valor_alvo": D("1000"), "prazo": None},
                     {"id": 2, "nome": "B", "valor_alvo": D("1000"), "prazo": None}]
        p = regras.plano(D("2000"), D("20"), 6, D("12000"), D("1500"), objetivos, HOJE)
        a, b = p["objetivos"]
        assert (a["guardado"], a["concluivel"], b["guardado"], b["falta"]) == (D("1000.00"), True, D("500.00"), D("500.00"))
        assert b["meses_no_ritmo"] == 2  # reserva completa: 500 / 400 → 2 meses

    def test_prazo_que_nao_fecha(self):
        objetivos = [{"id": 1, "nome": "Carro", "valor_alvo": D("30000"), "prazo": date(2027, 5, 1)}]
        p = regras.plano(D("2000"), D("20"), 6, D("12000"), D("0"), objetivos, HOJE)
        assert p["objetivos"][0]["chega_no_prazo"] is False

    def test_sem_renda(self):
        assert regras.plano(None, D("20"), 6, D("0"), D("0"), [], HOJE)["reserva"] is None


class TestAvisos:
    def test_teto_acima_do_ideal_reserva_e_vencimento(self):
        ideal = regras.teto_ideal(D("2000"), None, D("1000"), D("20"))  # 600
        reserva = regras.plano(D("2000"), D("20"), 6, D("0"), D("0"), [], HOJE)["reserva"]
        caixinhas = [{"nome": "CDB 2026", "vencimento": date(2026, 12, 10)}, {"nome": "Turbo", "vencimento": None}]
        lista = regras.avisos([], None, D("800"), ideal, reserva, caixinhas, HOJE)
        assert any("passa do ideal" in a for a in lista)
        assert any("Reserva de emergência incompleta" in a for a in lista)
        assert any("CDB 2026" in a for a in lista)

    def test_limite_livre_baixo(self):
        f = regras.projetar_faturas([comp("TV", "parcelada", "450", date(2026, 12, 1), 10)], HOJE, D("5000"), None)
        assert any("Limite livre baixo" in a for a in regras.avisos(f, D("5000"), None, regras.teto_ideal(None, None, None, D("20")), None, [], HOJE))


class TestPlanejamentoCompleto:
    def test_tudo_junto_pela_api(self, client, monkeypatch):
        monkeypatch.setattr(safra, "_hoje", lambda: HOJE)
        for mes in (8, 9, 10):
            lancar(date(2026, mes, 5), "3000", "entrada", "Salário")
            lancar(date(2026, mes, 6), "1000", "saida", "Aluguel")
        cartao = safra.criar_cartao("Nubank", D("3000"), 3, 10, teto_fatura=D("500"))
        safra.criar_compromisso(cartao["id"], "Jogo", "parcelada", D("62.50"), date(2026, 12, 1), 4)
        safra.criar_caixinha("Reserva", D("100"), D("6000"), papel="reserva")
        r = client.get("/safra/planejamento").json()
        assert r["teto"]["ideal"] in ("1400.00", 1400.0)
        assert r["renda"] == {"valor": r["renda"]["valor"], "fonte": "cifra"}
        assert len(r["faturas"]) == 12
        assert r["plano"]["reserva"]["falta"] in ("12000.00", 12000.0)  # 6 × 3.000 − 6.000
        assert any("Reserva" in a for a in r["avisos"])

    def test_sem_cartao_nem_extrato(self, client):
        r = client.get("/safra/planejamento").json()
        assert r["faturas"] == [] and r["teto"]["ideal"] is None and r["plano"]["reserva"] is None

    def test_cartao_inexistente(self, client):
        assert client.get("/safra/planejamento?cartao_id=999").status_code == 404


class TestRegressoes:
    def test_regressao_mes_so_com_caixinha_diluia_a_media(self):
        # O mês entrava na conta antes de ignorar as linhas de caixinha: um mês só com "Aplicação RDB" dividia a
        # renda por 2 em vez de 1.
        lancar(date(2026, 10, 5), "3000", "entrada", "Salário")
        lancar(date(2026, 9, 5), "500", "saida", "Aplicação RDB")
        assert cifra.medias(HOJE).renda == D("3000.00")

    def test_regressao_nome_com_cdb_no_meio_virava_caixinha(self):
        # Substring: "Lacdbar Ltda" ou "Pix - Fulano Rdbson" viravam aplicação e sumiam da média
        assert cifra.classificar("Pix - Lacdbar Ltda", "saida") == "normal"
        assert cifra.classificar("Aplicação CDB", "saida") == "caixinha"

    def test_regressao_teto_ideal_zero_virava_teto(self):
        # Renda que não cobre gastos e investimento mínimo dava teto "ideal" de R$ 0,00, e toda parcela "pesava mais
        # que 15% do teto (R$ 0,00)", sem dizer por quê.
        t = regras.teto_ideal(D("2000"), None, D("3000"), D("20"))
        assert t.valor is None and "não cobre" in t.conta
