"""Página pública da política de privacidade (deploy/site/gerar.py). O que se prova: o texto publicado é o do doc,
sem uma palavra mudada (só o que está abaixo da linha '---'); o recado interno não vaza; tabelas e listas viram HTML;
texto do .md nunca vira HTML cru; e os campos por preencher são avisados."""
import html
import importlib.util
import pathlib
import re

RAIZ = pathlib.Path(__file__).resolve().parents[2]
_spec = importlib.util.spec_from_file_location("gerar_site", RAIZ / "deploy" / "site" / "gerar.py")
gerar = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(gerar)


def _so_texto(pagina: str) -> str:
    corpo = pagina.split("<main>", 1)[1]
    corpo = re.sub(r"</?strong>", "", corpo)  # negrito é dentro da frase: sem espaço
    sem_tags = re.sub(r"<[^>]+>", " ", corpo)
    return " ".join(html.unescape(sem_tags).split())


def _texto_do_md(md: str) -> str:
    t = md.replace("**", "")
    t = "\n".join(l for l in t.splitlines() if not re.fullmatch(r"\s*\|?\s*:?-{3,}.*", l))  # linha |---| da tabela
    t = re.sub(r"^\s*(#+|-)\s+", "", t, flags=re.M)
    t = t.replace("|", " ")
    return " ".join(t.split())


def test_publica_o_texto_do_doc_sem_mudar_nada(tmp_path):
    gerar.gerar(tmp_path)
    for origem, destino, *_ in gerar.PAGINAS:
        md = (RAIZ / "docs" / origem).read_text(encoding="utf-8")
        publico = gerar.texto_publico(md)
        pagina = (tmp_path / destino).read_text(encoding="utf-8")
        assert _texto_do_md(publico) in _so_texto(pagina), destino
        # o recado interno (acima da linha) não vai para a página pública
        assert "Rascunho para o chefe" not in pagina and "Faithful translation" not in pagina


def test_tabelas_listas_e_negrito(tmp_path):
    gerar.gerar(tmp_path)
    pagina = (tmp_path / "privacidade.html").read_text(encoding="utf-8")
    assert pagina.count("<table>") == 3 and "<th>Uso</th>" in pagina and "<li>" in pagina
    assert "<strong>não</strong>" in pagina and "|---" not in pagina
    assert 'lang="pt-BR"' in pagina and 'href="/privacy"' in pagina
    assert 'lang="en"' in (tmp_path / "privacy.html").read_text(encoding="utf-8")


def test_texto_nunca_vira_html_cru():
    assert gerar.para_html("um <script>alert(1)</script> e **ok**") == "<p>um &lt;script&gt;alert(1)&lt;/script&gt; e <strong>ok</strong></p>"


def test_avisa_campo_por_preencher():
    # Antes o teste usava o doc real, que tinha os campos em branco; preenchido (29/12), ele quebrou sem bug nenhum.
    assert "[NOME COMPLETO]" in gerar.campos_por_preencher("mantido por **[NOME COMPLETO]**, contato [E-MAIL DE CONTATO]")
    assert gerar.campos_por_preencher("Versão de 01/12/2026, contato a@b.c") == []


def test_politica_publicada_sem_campo_por_preencher(tmp_path):
    # O doc já está no ar em hubbia.ia.br/privacidade: um campo em branco voltando seria visto por todo mundo.
    assert gerar.gerar(tmp_path) == []


def test_doc_sem_separador_e_recusado():
    import pytest
    with pytest.raises(ValueError, match="---"):
        gerar.texto_publico("# só título\ntexto")


def test_regressao_politica_apagava_a_landing(tmp_path):
    # Desde a landing (site/), o atualizar.sh gera a política DENTRO do build do site. O gerar.py escrevia um
    # index.html provisório por cima, e hubbia.ia.br voltaria a ser a página "Projeto em fase de testes".
    (tmp_path / "index.html").write_text("<h1>landing</h1>", encoding="utf-8")
    gerar.gerar(tmp_path)
    assert (tmp_path / "index.html").read_text(encoding="utf-8") == "<h1>landing</h1>"
    assert (tmp_path / "privacidade.html").exists() and (tmp_path / "privacy.html").exists()


def test_sem_landing_ainda_escreve_o_indice_provisorio(tmp_path):
    gerar.gerar(tmp_path)
    assert 'href="/privacidade"' in (tmp_path / "index.html").read_text(encoding="utf-8")
