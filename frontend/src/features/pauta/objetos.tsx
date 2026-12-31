// Os objetos da Pauta: cada área é uma coisa em cima da prateleira, não um quadrado com ícone (pedido do chefe). Grade
// 16x16 desenhada à mão, uma linha por linha. Área criada pela pessoa vira uma pasta, com a cor dela.
import { memo } from 'react'
import { CONTORNO } from './estilos'
import { normalizarNome } from './logica'

// 'o' contorno, '#' cor do objeto; o resto é cor fixa
const TINTAS: Record<string, string> = { o: CONTORNO, k: '#f6cf4a', r: '#d9534f', b: '#7fb8de', p: '#fff3b0', h: '#7a4a20', y: '#f6cf4a', c: '#2f55a3' }

const DESENHOS = {
  trabalho: [
    '................',
    '.....hhhhhh.....',
    '....hh....hh....',
    '....h......h....',
    '.oooooooooooooo.',
    'o++++++++++++++o',
    'o##############o',
    'o##############o',
    'o######kk######o',
    'oooooookkooooooo',
    'o######kk######o',
    'o##############o',
    'o##############o',
    'o##############o',
    'o##############o',
    '.oooooooooooooo.',
  ],
  faculdade: [
    '................',
    '.......oo.......',
    '.....oo##oo.....',
    '...oo######oo...',
    '.oo####kk####oo.',
    'o######kkkk####o',
    '.oo#######kk#oo.',
    '...oo####ookkk..',
    '..occoo##oocck..',
    '..occccooccock..',
    '..occccccccock..',
    '..occccccccokkk.',
    '..occccccccokkk.',
    '..ooccccccookkk.',
    '....oooooo..k.k.',
    '................',
  ],
  pessoal: [
    '.......oo.......',
    '......orro......',
    '.....orrrroooo..',
    '....orrrrrroro..',
    '...orrrrrrrroo..',
    '..orrrrrrrrrro..',
    '.orrrrrrrrrrrro.',
    'orrrrrrrrrrrrrro',
    'oooooooooooooooo',
    '.o############o.',
    '.o#oooo##oooo#o.',
    '.o#obbo##okko#o.',
    '.o#obbo##okko#o.',
    '.o#oooo##okko#o.',
    '.o#######okko#o.',
    '.oooooooooooooo.',
  ],
  pasta: [
    '................',
    '................',
    '.oooooo.........',
    'o######o........',
    'o#######ooooooo.',
    'o##pppppppppp##o',
    'o##pppppppppp##o',
    'o##############o',
    'o++++++++++++++o',
    'o##############o',
    'o##############o',
    'o##############o',
    'o##############o',
    'o##############o',
    'o##############o',
    '.oooooooooooooo.',
  ],
  mais: [
    '................',
    '................',
    '.oooooo.........',
    'o######o........',
    'o#######ooooooo.',
    'o######oo######o',
    'o######oo######o',
    'o######oo######o',
    'o###oooooooo###o',
    'o###oooooooo###o',
    'o######oo######o',
    'o######oo######o',
    'o######oo######o',
    'o##############o',
    'o##############o',
    '.oooooooooooooo.',
  ],
  oculos: [
    '................',
    '................',
    '................',
    '................',
    'yy............yy',
    '.y............y.',
    '.yyyyyy..yyyyyy.',
    '.y####yyyy####y.',
    '.y+###y..y+###y.',
    '.y####y..y####y.',
    '.yyyyyy..yyyyyy.',
    '................',
    '................',
    '................',
    '................',
    '................',
  ],
} as const satisfies Record<string, readonly string[]>

type NomeObjeto = keyof typeof DESENHOS
const COR_DO_OBJETO: Record<NomeObjeto, string> = {
  trabalho: '#a8682f', faculdade: '#4f7fd9', pessoal: '#efe3c8', pasta: '#5fae7d', mais: '#b3ad9f', oculos: '#7fb8de',
}
const CORES_DE_PASTA = ['#5fae7d', '#c06fb0', '#e08a3c', '#4fa3b8', '#9b7fe0', '#b9b04a']

export const Objeto = memo(function Objeto({ nome, cor = COR_DO_OBJETO[nome], tamanho = 80 }: { nome: NomeObjeto; cor?: string; tamanho?: number }) {
  return (
    <svg aria-hidden width={tamanho} height={tamanho} viewBox="0 0 16 16" shapeRendering="crispEdges" style={{ display: 'block', flexShrink: 0 }}>
      {DESENHOS[nome].flatMap((linha, y) =>
        [...linha].map((c, x) => {
          if (c === '.') return null
          // '+' é a própria cor do objeto com um brilho por cima
          return (
            <g key={`${x}-${y}`}>
              <rect x={x} y={y} width={1} height={1} fill={TINTAS[c] ?? cor} />
              {c === '+' && <rect x={x} y={y} width={1} height={1} fill="#ffffff44" />}
            </g>
          )
        }),
      )}
    </svg>
  )
})

/** O objeto da área. A cor da pasta sai do id, não da posição: reordenar não troca a cor de ninguém. */
export function ObjetoDaArea({ area, tamanho }: { area: { id: number; nome: string }; tamanho?: number }) {
  const n = normalizarNome(area.nome) // renomear "trabalho" para "Trabalho" não pode trocar o desenho
  if (n === 'trabalho' || n === 'faculdade' || n === 'pessoal') return <Objeto nome={n} tamanho={tamanho} />
  return <Objeto nome="pasta" cor={CORES_DE_PASTA[area.id % CORES_DE_PASTA.length]} tamanho={tamanho} />
}
