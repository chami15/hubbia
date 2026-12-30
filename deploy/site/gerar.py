"""Gera as páginas públicas da política de privacidade (sem senha, em hubbia.ia.br) a partir dos docs:

    docs/politica-de-privacidade.md     -> saida/privacidade.html  (/privacidade)
    docs/politica-de-privacidade.en.md  -> saida/privacy.html      (/privacy)

Usa só o texto ABAIXO da primeira linha "---" (acima fica o recado interno), sem mudar uma palavra. Converte o pedaço
de Markdown que a política usa (títulos ##, parágrafos, listas "- ", tabelas e **negrito**), só com a biblioteca padrão:
sem dependência nova na VPS. Todo texto é escapado antes (nada do .md vira HTML cru).

Avisa (sem bloquear) se ainda há campo entre colchetes por preencher, como [NOME COMPLETO].

Uso:  python3 deploy/site/gerar.py [pasta_de_saida]     (padrão: deploy/site/saida)
"""
import html
import pathlib
import re
import sys

RAIZ = pathlib.Path(__file__).resolve().parents[2]
PAGINAS = [
    ("politica-de-privacidade.md", "privacidade.html", "pt-BR", "Política de privacidade do hubbia", "/privacy", "English version"),
    ("politica-de-privacidade.en.md", "privacy.html", "en", "hubbia privacy policy", "/privacidade", "Versão em português"),
]
_CAMPO = re.compile(r"\[[A-ZÀ-Ü][A-ZÀ-Ü0-9 ÇÃÕÉÊÍÓÚ-]+\]")


def texto_publico(md: str) -> str:
    """O que vem depois da primeira linha que é só '---'."""
    linhas = md.splitlines()
    for i, linha in enumerate(linhas):
        if linha.strip() == "---":
            return "\n".join(linhas[i + 1:]).strip() + "\n"
    raise ValueError("O doc da política precisa da linha '---' separando o recado interno do texto público.")


def campos_por_preencher(texto: str) -> list[str]:
    return sorted(set(_CAMPO.findall(texto)))


def _inline(t: str) -> str:
    t = html.escape(t, quote=False)
    return re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", t)


def para_html(md: str) -> str:
    blocos: list[str] = []
    paragrafo: list[str] = []
    lista: list[str] = []
    tabela: list[list[str]] = []

    def fechar():
        if paragrafo:
            blocos.append(f"<p>{_inline(' '.join(paragrafo))}</p>")
            paragrafo.clear()
        if lista:
            blocos.append("<ul>" + "".join(f"<li>{_inline(i)}</li>" for i in lista) + "</ul>")
            lista.clear()
        if tabela:
            cab, *corpo = tabela
            linhas = "".join("<tr>" + "".join(f"<td>{_inline(c)}</td>" for c in l) + "</tr>" for l in corpo)
            blocos.append("<table><thead><tr>" + "".join(f"<th>{_inline(c)}</th>" for c in cab) + f"</tr></thead><tbody>{linhas}</tbody></table>")
            tabela.clear()

    for linha in md.splitlines():
        s = linha.strip()
        if not s:
            fechar()
        elif s.startswith("## "):
            fechar()
            blocos.append(f"<h2>{_inline(s[3:])}</h2>")
        elif s.startswith("# "):
            fechar()
            blocos.append(f"<h1>{_inline(s[2:])}</h1>")
        elif s.startswith("|"):
            if paragrafo or lista:
                fechar()
            celulas = [c.strip() for c in s.strip("|").split("|")]
            if not all(re.fullmatch(r":?-{3,}:?", c) for c in celulas):  # a linha |---|---| não é dado
                tabela.append(celulas)
        elif s.startswith("- "):
            if paragrafo or tabela:
                fechar()
            lista.append(s[2:])
        elif lista and linha.startswith("  "):
            lista[-1] += " " + s  # continuação do item da lista
        else:
            if lista or tabela:
                fechar()
            paragrafo.append(s)
    fechar()
    return "\n".join(blocos)


def pagina(corpo: str, lang: str, titulo: str, outro_href: str, outro_rotulo: str) -> str:
    return f"""<!doctype html>
<html lang="{lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="index, follow">
<title>{html.escape(titulo)}</title>
<style>
  :root {{ color-scheme: light dark; --fundo: #fbfaf7; --tinta: #1c1b19; --suave: #5c5a55; --linha: #e2ded5; --destaque: #a16207; }}
  @media (prefers-color-scheme: dark) {{ :root {{ --fundo: #13141a; --tinta: #ebe7dd; --suave: #a39f95; --linha: #2c2e38; --destaque: #eab308; }} }}
  body {{ margin: 0; background: var(--fundo); color: var(--tinta); font: 16px/1.65 system-ui, -apple-system, "Segoe UI", sans-serif; }}
  main {{ max-width: 760px; margin: 0 auto; padding: 32px 16px 64px; }}
  header {{ display: flex; justify-content: space-between; align-items: baseline; gap: 12px; flex-wrap: wrap; border-bottom: 1px solid var(--linha); padding-bottom: 12px; }}
  header strong {{ font-size: 18px; letter-spacing: .02em; }}
  a {{ color: var(--destaque); }}
  h1 {{ font-size: 26px; margin: 28px 0 8px; }}
  h2 {{ font-size: 19px; margin: 32px 0 8px; }}
  table {{ width: 100%; border-collapse: collapse; margin: 12px 0; font-size: 15px; display: block; overflow-x: auto; }}
  th, td {{ text-align: left; vertical-align: top; padding: 8px 10px; border-bottom: 1px solid var(--linha); }}
  th {{ color: var(--suave); font-weight: 600; }}
  ul {{ padding-left: 22px; }}
</style>
</head>
<body>
<main>
<header><strong>hubbia</strong><a href="{outro_href}" hreflang="{'en' if lang != 'en' else 'pt-BR'}">{html.escape(outro_rotulo)}</a></header>
<h1>{html.escape(titulo)}</h1>
{corpo}
</main>
</body>
</html>
"""


def gerar(saida: pathlib.Path) -> list[str]:
    """Escreve as páginas e o índice. Devolve os avisos (campos por preencher)."""
    saida.mkdir(parents=True, exist_ok=True)
    avisos = []
    for origem, destino, lang, titulo, outro, rotulo in PAGINAS:
        texto = texto_publico((RAIZ / "docs" / origem).read_text(encoding="utf-8"))
        faltam = campos_por_preencher(texto)
        if faltam:
            avisos.append(f"{origem}: ainda por preencher: {', '.join(faltam)}")
        (saida / destino).write_text(pagina(para_html(texto), lang, titulo, outro, rotulo), encoding="utf-8")
    # Índice provisório só se a pasta ainda não tem a landing (site/, que o atualizar.sh compila antes de chamar isto).
    if not (saida / "index.html").exists():
        (saida / "index.html").write_text(
            pagina('<p>Projeto em fase de testes. / Project in testing.</p><ul><li><a href="/privacidade">Política de privacidade</a></li>'
                   '<li><a href="/privacy">Privacy policy</a></li></ul>', "pt-BR", "hubbia", "/privacy", "English"),
            encoding="utf-8",
        )
    return avisos


if __name__ == "__main__":
    destino = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path(__file__).resolve().parent / "saida"
    for aviso in gerar(destino):
        print(f"AVISO: {aviso}", file=sys.stderr)
    print(f"Páginas geradas em {destino}")
