"""Gera a logo do hubbia (o H em pixel art) e todos os ícones do site a partir de UMA grade 16x16.

    python3 site/scripts/icones.py        # escreve em site/public/ e copia o favicon para frontend/public/

A grade é a fonte da verdade: editar um PNG à mão some na próxima geração. Desenho aprovado pelo chefe em 30/12/2026:
  - degrau no topo da haste direita (telhado de prédio): o corte que faz a silhueta ser do hubbia, não um H qualquer;
  - porta de elevador no meio do travessão (duas folhas de aço, as cores da porta do elevador do prédio,
    frontend/src/features/predio/habblaud/art/furniture/wall.ts): o escritório escondido na letra;
  - 2 tons de teal (face e sombra) e contorno preto de 1 pixel: em 16 px brilho fino vira sujeira.
Versão monocromática (branca com o meio preto) guardada também, para usos de uma cor só.

Precisa de Pillow só para os PNGs (pip install pillow); o SVG sai com a biblioteca padrão.
"""
import pathlib
import sys

RAIZ = pathlib.Path(__file__).resolve().parents[2]
SAIDA = RAIZ / "site" / "public"

GRADE = """
................
.ooooo.......oo.
.offso......ofo.
.offso.....ofso.
.offso....offso.
.offso....offso.
.offsooooooffso.
.offfffabffffso.
.offsssabssffso.
.offsooooooffso.
.offso....offso.
.offso....offso.
.offso....offso.
.ossso....ossso.
.ooooo....ooooo.
................
""".strip("\n").splitlines()

CORES = {"o": "#08090c", "f": "#5eead4", "s": "#1f9e8c", "a": "#c9d0d9", "b": "#8f98a6"}
MONO = {"o": "#000000", "f": "#ffffff", "s": "#bdbdbd", "a": "#000000", "b": "#000000"}
FUNDO_APP = "#14161b"  # ícone de celular não aceita transparência (o iOS pinta de preto): placa só nele


def svg(cores: dict[str, str]) -> str:
    # Um retângulo por pixel, sem antisserrilhado (crispEdges): nítido em qualquer tamanho.
    rects = "".join(
        f'<rect x="{x}" y="{y}" width="1" height="1" fill="{cores[c]}"/>'
        for y, linha in enumerate(GRADE) for x, c in enumerate(linha) if c in cores
    )
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" shape-rendering="crispEdges">{rects}</svg>\n'


def png(cores: dict[str, str], tamanho: int, fundo: str | None = None, margem: int = 0):
    from PIL import Image

    hx = lambda c: tuple(int(c[i:i + 2], 16) for i in (1, 3, 5)) + (255,)
    img = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
    for y, linha in enumerate(GRADE):
        for x, c in enumerate(linha):
            if c in cores:
                img.putpixel((x, y), hx(cores[c]))
    if not fundo:
        return img.resize((tamanho, tamanho), Image.NEAREST)
    miolo = tamanho - 2 * margem
    placa = Image.new("RGBA", (tamanho, tamanho), hx(fundo))
    placa.alpha_composite(img.resize((miolo, miolo), Image.NEAREST), (margem, margem))
    return placa


def main() -> int:
    assert len(GRADE) == 16 and all(len(l) == 16 for l in GRADE), "a grade tem de ser 16x16"
    SAIDA.mkdir(parents=True, exist_ok=True)
    (SAIDA / "favicon.svg").write_text(svg(CORES))
    (SAIDA / "logo-mono.svg").write_text(svg(MONO))
    (RAIZ / "frontend" / "public" / "favicon.svg").write_text(svg(CORES))  # o app usa o mesmo ícone
    png(CORES, 32).save(SAIDA / "favicon-32.png")
    png(CORES, 180, FUNDO_APP, 20).save(SAIDA / "apple-touch-icon.png")
    png(CORES, 192, FUNDO_APP, 16).save(SAIDA / "icone-192.png")
    png(CORES, 512, FUNDO_APP, 48).save(SAIDA / "icone-512.png")
    png(MONO, 512).save(SAIDA / "logo-mono-512.png")
    print("ícones gerados em", SAIDA)
    return 0


if __name__ == "__main__":
    sys.exit(main())
