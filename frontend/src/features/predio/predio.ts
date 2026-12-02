// O prédio do hubbia, montado a partir dos agentes que a pessoa escolheu.
//
// A ideia veio do habblaud (cada projeto numa sala de um prédio), trocada para o nosso contexto: cada AGENTE tem a
// sua sala (modelo em salas.ts) e o térreo comum (recepção e copa) fica fixo à esquerda. As salas entram em VAGAS,
// duas por coluna (uma acima e uma abaixo do corredor); quando as vagas acabam, o prédio ganha mais uma coluna à
// direita. As colunas só crescem para a direita: assim ninguém muda de lugar quando chega um agente novo.
//
//   linhas 0-1    faces das paredes de cima          | recepção | vaga 0 | vaga 2 | ...
//   linhas 2-9    piso das salas de cima
//   linha  10     parede sul com as portas
//   linhas 11-14  corredor
//   linhas 15-16  faces das paredes de baixo (com as portas)
//   linhas 17-24  piso das salas de baixo            |  copa    | vaga 1 | vaga 3 | ...
//   linha  25     parede externa
import * as art from './habblaud/art/index';
import { pixelText, pixelTextWidth } from './habblaud/art/pixelfont';
import { FURNITURE, TILE, type Dir, type HeldItem, type Pose, type ScreenMode, type Sprite } from './habblaud/art/api';
import { agentePorId, type AgenteId } from './agentes';
import { SALAS, VAGA, anexoDe, type ModeloSala, type MovelModelo } from './salas';
import { TERREO, type AndarDef } from './andares';
import { VAGA_DE_SEMPRE, desenharContrataSe, type VagaDoPredio } from './contrataSe';

export const ROWS = 26;
export const H = ROWS * TILE;
const CORE_W = 12;
const SALA_W = 14;
/** Salas de agente do térreo (6: 3 colunas). Os outros andares dizem o seu em `andares.ts`. */
export const MAX_VAGAS = TERREO.maxVagas;
/** Duração da obra e da desmontagem (as do habblaud). */
export const OBRA_MS = 2600;
export const DESMONTE_MS = 2200;

const SEAT_FOOT_DY = 3;
const WALK_FOOT_DY = 11;

const ANDAR_CIMA = { face: 0, piso: 2, linhas: 8 } as const;
const ANDAR_BAIXO = { face: 15, piso: 17, linhas: 8 } as const;
const CORREDOR = { linha: 11, linhas: 4 } as const;

export type AreaId = string;

export interface Area {
  id: AreaId;
  x0: number;
  w: number;
  andar: 'cima' | 'baixo';
  modelo: ModeloSala;
  /** Colunas LOCAIS da porta. */
  porta: [number, number];
  dono?: AgenteId;
  /** Índice da vaga (salas de agente e vagas livres). */
  vaga?: number;
  livre?: boolean;
  /** Vaga livre do modo produto: "vaga para contratar" (faixa CONTRATA-SE no lugar do "+"; ver contrataSe.ts). */
  contratando?: boolean;
  /** Texto da placa. */
  placa?: string;
  /** Parte do núcleo do andar (hall do elevador ou copa), em vez de sala de agente. */
  nucleo?: 'hall' | 'copa';
  /** Metade nova de uma sala ampliada: o id da sala original (agente ou 'copa'). Sem porta e sem divisória com ela. */
  anexoDe?: AreaId;
}

/**
 * Salas ampliadas de um andar: vaga absorvida → de quem é a ampliação (id do agente ou 'copa'). A vaga absorvida deixa
 * de ser vaga livre; a sala ocupa as duas, sem parede no meio e com uma porta só (decisão do chefe, 2026-11-13).
 */
export type Ampliacoes = Record<number, AgenteId | 'copa'>;

/** Um móvel já posicionado no mundo. */
export interface Movel extends MovelModelo {
  area: Area;
  /** Ordem na obra (os móveis aparecem um a um). */
  ordem: number;
  /** Índice do elevador no andar (só nos elevadores): é a porta que abre quando alguém chega ou sai por ele. */
  elevador?: number;
}

/** Um elevador do andar: onde se espera (tile na frente da porta) e o retângulo da porta (px), para o clique. */
export interface Elevador {
  tile: [number, number];
  area: AreaId;
  rect: { x: number; y: number; w: number; h: number };
}

export interface Lugar {
  id: string;
  area: AreaId;
  tile: [number, number];
  x: number;
  y: number;
  dir: Dir;
  pose: Pose;
  held?: HeldItem;
  seated?: boolean;
  sortY: number;
  mesa?: AgenteId;
  /** Onde o dono da sala dorme (ver `LugarModelo.descanso`). */
  descanso?: boolean;
  rotulo: string;
}

export interface Predio {
  andar: AndarDef;
  /** Na ordem em que aparecem no hall (da esquerda para a direita). */
  elevadores: Elevador[];
  cols: number;
  W: number;
  areas: Area[];
  naParede: Movel[];
  chao: Movel[];
  lugares: Lugar[];
  andavel: boolean[][];
  divisorias: Set<string>;
}

const andarDe = (a: Area) => (a.andar === 'cima' ? ANDAR_CIMA : ANDAR_BAIXO);
const mundo = (a: Area, lx: number, ly: number): [number, number] => [a.x0 + lx, andarDe(a).piso + ly];

/** Pés no centro de um tile (altura de quem anda). */
export const pesNoTile = (c: number, r: number): [number, number] => [c * TILE + 8, r * TILE + WALK_FOOT_DY];

/**
 * Quantas colunas de salas o andar tem: fixas pelo `maxVagas` (todo andar com o mesmo desenho, decisão do chefe). As
 * vagas a mais que alguém passe (dado antigo) não somem: o andar estica para caber, em vez de esconder um agente.
 */
function colunasDeSalas(vagas: readonly unknown[], andar: AndarDef): number {
  return Math.max(Math.ceil(andar.maxVagas / 2), Math.ceil(vagas.length / 2));
}

/** Coluna inicial e lado do corredor de uma vaga ("andar" aqui é cima/baixo do corredor, não o andar do prédio). */
export function posicaoDaVaga(i: number, andar: AndarDef = TERREO): { x0: number; andar: 'cima' | 'baixo' } {
  const inicio = andar.nucleo.lado === 'esquerda' ? CORE_W : 0;
  return { x0: inicio + Math.floor(i / 2) * SALA_W, andar: i % 2 === 0 ? 'cima' : 'baixo' };
}

/**
 * Monta o prédio para as vagas dadas (`vagas[i]` = id do agente ou null). Puro: o mesmo `vagas` dá o mesmo prédio,
 * então dá para remontar a cada mudança sem perder nada (lugares e móveis têm ids estáveis).
 */
export function montarPredio(
  vagas: readonly (AgenteId | null)[], def: AndarDef = TERREO, ampliadas: Ampliacoes = {}, emObra: ReadonlySet<number> = new Set(),
  vaga: VagaDoPredio = VAGA_DE_SEMPRE,
): Predio {
  const nCols = colunasDeSalas(vagas, def);
  const cols = CORE_W + nCols * SALA_W;
  const { nucleo } = def;
  const xNucleo = nucleo.lado === 'esquerda' ? 0 : nCols * SALA_W;
  const outroLado = nucleo.hall === 'cima' ? 'baixo' : 'cima';
  // o térreo mantém os ids de sempre ('recepcao'); os outros andares têm 'hall'. Ids só precisam ser únicos no andar.
  const areas: Area[] = [
    { id: def.id === TERREO.id ? 'recepcao' : 'hall', x0: xNucleo, w: CORE_W, andar: nucleo.hall, modelo: nucleo.modeloHall,
      porta: nucleo.modeloHall.porta ?? [6, 8], placa: def.placa, nucleo: 'hall' },
  ];
  if (nucleo.copa) areas.push({ id: 'copa', x0: xNucleo, w: CORE_W, andar: outroLado, modelo: nucleo.copa, porta: nucleo.copa.porta ?? [6, 8], nucleo: 'copa' });
  for (let i = 0; i < nCols * 2; i++) {
    const { x0, andar } = posicaoDaVaga(i, def);
    const dono = vagas[i] ?? null;
    const ampliacao = vagas[i] ? undefined : ampliadas[i];
    if (ampliacao && vagaDaAmpliacao(vagas, def, ampliacao, ampliadas) === i) {
      const base = ampliacao === 'copa' ? nucleo.copa : SALAS[ampliacao];
      if (base) {
        // piso e parede da sala original (parece um ambiente só); móveis e lugares, os da ampliação
        const ax = anexoDe(ampliacao);
        const modelo: ModeloSala = { ...base, naParede: ax.naParede, chao: ax.chao, lugares: emObra.has(i) ? [] : ax.lugares, tapetes: ax.tapetes, porta: undefined };
        // porta vazia: entra-se pela sala original
        areas.push({ id: `${ampliacao}:anexo`, x0, w: SALA_W, andar, modelo, porta: [0, 0], dono: ampliacao === 'copa' ? undefined : ampliacao, vaga: i, anexoDe: ampliacao });
        continue;
      }
    }
    if (dono) areas.push({ id: dono, x0, w: SALA_W, andar, modelo: SALAS[dono], porta: [6, 8], dono, vaga: i, placa: (agentePorId(dono)?.nome ?? dono).toLowerCase() });
    else areas.push({ id: `vaga-${i}`, x0, w: SALA_W, andar, modelo: vaga.modelo, porta: [6, 8], vaga: i, livre: true, placa: 'vaga', contratando: vaga.contratando || undefined });
  }

  const naParede: Movel[] = [];
  const chao: Movel[] = [];
  const lugares: Lugar[] = [];
  const elevadores: Elevador[] = [];
  for (const a of areas) {
    a.modelo.chao.forEach((mm, i) => chao.push({ ...mm, area: a, ordem: i }));
    a.modelo.naParede.forEach((mm, i) => {
      const mv: Movel = { ...mm, area: a, ordem: i };
      if (mm.kind === 'elevator') {
        // espera-se na frente da metade direita da porta (2 tiles), na primeira linha de piso
        const an = andarDe(a);
        mv.elevador = elevadores.length;
        elevadores.push({
          tile: [a.x0 + mm.lx + 1, an.piso], area: a.id,
          rect: { x: (a.x0 + mm.lx) * TILE, y: an.face * TILE, w: 2 * TILE, h: (an.piso - an.face) * TILE },
        });
      }
      naParede.push(mv);
    });
    for (const l of a.modelo.lugares) {
      const [c, r] = mundo(a, l.lx, l.ly);
      if (l.sentado) {
        const baseY = (r + 1) * TILE;
        lugares.push({
          id: `${a.id}:${l.lx},${l.ly}:${l.dx ?? 0}`, area: a.id, tile: [c, r], x: c * TILE + 8 + (l.dx ?? 0), y: baseY - SEAT_FOOT_DY,
          dir: l.dir, pose: l.pose, held: l.held, seated: true, sortY: baseY + 0.25, mesa: l.mesa ? a.dono : undefined, descanso: l.descanso, rotulo: l.rotulo,
        });
      } else {
        const y = r * TILE + WALK_FOOT_DY;
        lugares.push({ id: `${a.id}:${l.lx},${l.ly}:${l.pose}`, area: a.id, tile: [c, r], x: c * TILE + 8, y, dir: l.dir, pose: l.pose, held: l.held, sortY: y, rotulo: l.rotulo });
      }
    }
  }

  // Grade de caminhada: piso das áreas, corredor e vãos das portas; vaga livre fica fechada; móveis tiram tiles.
  const andavel = Array.from({ length: ROWS }, () => Array<boolean>(cols).fill(false));
  for (const a of areas) {
    if (a.livre) continue;
    const an = andarDe(a);
    for (let r = an.piso; r < an.piso + an.linhas; r++) for (let c = a.x0; c < a.x0 + a.w; c++) andavel[r][c] = true;
    const [p0, p1] = a.porta;
    if (a.andar === 'cima') for (let c = a.x0 + p0; c < a.x0 + p1; c++) andavel[an.piso + an.linhas][c] = true;
    else for (let r = an.face; r < an.piso; r++) for (let c = a.x0 + p0; c < a.x0 + p1; c++) andavel[r][c] = true;
  }
  for (let r = CORREDOR.linha; r < CORREDOR.linha + CORREDOR.linhas; r++) for (let c = 0; c < cols; c++) andavel[r][c] = true;
  for (const mv of chao) {
    const def = FURNITURE[mv.kind];
    if (!def.blocks) continue;
    const [c0, r0] = mundo(mv.area, mv.lx, mv.ly);
    for (let r = r0; r < r0 + def.footprint.h; r++) for (let c = c0; c < c0 + def.footprint.w; c++) andavel[r][c] = false;
  }

  // Divisórias entre áreas vizinhas do mesmo andar (chave: "coluna da direita,linha").
  const divisorias = new Set<string>();
  for (const a of areas) {
    if (a.x0 === 0 || juntaDeAmpliacao(areas, a)) continue; // borda esquerda = parede externa; sala ampliada = sem parede no meio
    const an = andarDe(a);
    for (let r = an.face; r <= an.piso + an.linhas; r++) divisorias.add(`${a.x0},${r}`);
  }
  return { andar: def, elevadores, cols, W: cols * TILE, areas, naParede, chao, lugares, andavel, divisorias };
}

/**
 * Qual vaga uma ampliação ocupa, ou -1 se ela não cabe (vizinha ocupada, sala original fora do andar). Ampliação é só
 * para os lados, do mesmo lado do corredor: a de um agente na coluna vizinha à sala dele; a da copa na coluna de salas
 * encostada no núcleo. Guardada em `ampliadas`, a vaga só vale se continua coerente (dado salvo velho não quebra nada).
 */
export function vagaDaAmpliacao(vagas: readonly (AgenteId | null)[], def: AndarDef, dono: AgenteId | 'copa', ampliadas: Ampliacoes): number {
  const salvo = Object.entries(ampliadas).find(([, d]) => d === dono);
  if (!salvo) return -1;
  const i = Number(salvo[0]);
  return vizinhasPossiveis(vagas, def, dono).includes(i) && vagas[i] == null ? i : -1;
}

/** Vagas onde a ampliação de `dono` pode ficar (ignorando se estão livres). */
export function vizinhasPossiveis(vagas: readonly (AgenteId | null)[], def: AndarDef, dono: AgenteId | 'copa'): number[] {
  const nCols = colunasDeSalas(vagas, def);
  if (dono === 'copa') {
    if (!def.nucleo.copa) return [];
    const col = def.nucleo.lado === 'esquerda' ? 0 : nCols - 1;
    return [col * 2 + (def.nucleo.hall === 'cima' ? 1 : 0)];
  }
  const k = vagas.indexOf(dono);
  if (k < 0) return [];
  return [k - 2, k + 2].filter((i) => i >= 0 && i < nCols * 2);
}

/** A divisória à esquerda de `a` some quando `a` e a área à esquerda dele são as duas metades da mesma sala. */
function juntaDeAmpliacao(areas: readonly Area[], a: Area): boolean {
  const esq = areas.find((b) => b.andar === a.andar && b.x0 + b.w === a.x0);
  if (!esq) return false;
  const original = (x: Area) => x.anexoDe ?? (x.nucleo === 'copa' ? 'copa' : x.dono);
  return (!!a.anexoDe || !!esq.anexoDe) && original(a) === original(esq);
}

/** Dá para ir do tile (c1, r1) ao vizinho (c2, r2) sem atravessar uma divisória? */
export function passagem(p: Predio, c1: number, r1: number, c2: number, r2: number): boolean {
  return r1 !== r2 || !p.divisorias.has(`${Math.max(c1, c2)},${r1}`);
}

/** Área em que fica um ponto de mundo (px), ou undefined no corredor. */
export function areaEm(p: Predio, x: number, y: number): Area | undefined {
  const c = Math.floor(x / TILE);
  const r = Math.floor(y / TILE);
  return p.areas.find((a) => {
    const an = andarDe(a);
    return c >= a.x0 && c < a.x0 + a.w && r >= an.face && r < an.piso + an.linhas + (a.andar === 'cima' ? 1 : 0);
  });
}

/** Retângulo (px de mundo) da sala de um agente no andar desenhado: o mesmo recorte que `areaEm` usa para o clique
 *  (da face da parede até o fim do piso). O tutorial destaca a sala por aqui, não por posição de tela. */
export function retanguloDaSala(p: Predio, dono: AgenteId): { x: number; y: number; w: number; h: number } | null {
  const a = p.areas.find((x) => x.dono === dono);
  if (!a) return null;
  const an = andarDe(a);
  const fim = an.piso + an.linhas + (a.andar === 'cima' ? 1 : 0);
  return { x: a.x0 * TILE, y: an.face * TILE, w: a.w * TILE, h: (fim - an.face) * TILE };
}

export const mesaDe = (p: Predio, id: AgenteId): Lugar | undefined => p.lugares.find((l) => l.mesa === id);

/** Âncora de mundo (px) de um móvel: centro inferior do footprint (chão) ou do trecho de parede. */
function ancora(mv: Movel): { x: number; y: number } {
  const a = mv.area;
  const def = FURNITURE[mv.kind];
  if (def.mount === 'wall') return { x: (a.x0 + mv.lx) * TILE + (def.footprint.w * TILE) / 2, y: andarDe(a).piso * TILE };
  const [c, r] = mundo(a, mv.lx, mv.ly);
  return { x: c * TILE + (def.footprint.w * TILE) / 2 + (mv.dx ?? 0), y: (r + def.footprint.h) * TILE };
}

// ------------------------------------------------------------------ desenho

export interface Figura {
  x: number;
  y: number;
  sortY: number;
  dir: Dir;
  pose: Pose;
  frame: number;
  held?: HeldItem;
  seated?: boolean;
  appearance: ReturnType<typeof art.appearanceFromSeed>;
}

/** Obra em andamento numa vaga: construindo (0 → 1) ou desmontando (1 → 0). */
export interface Obra {
  inicio: number;
  tipo: 'construir' | 'desmontar';
}

export interface EstadoCena {
  t: number;
  hora: number;
  agora: Date;
  telas: Record<AreaId, ScreenMode>;
  luz: Record<AreaId, number>;
  /** Estado da porta de cada elevador do andar (na ordem de `Predio.elevadores`). */
  elevadores: number[];
  obras: Map<number, Obra>;
  /** Vaga livre sob o cursor (destaque). */
  vagaSob?: number;
}

type Item = { y: number; draw: () => void };

function blit(ctx: CanvasRenderingContext2D, s: Sprite, x: number, y: number, dy = 0): void {
  ctx.drawImage(s.canvas, Math.round(x - s.ax), Math.round(y - s.ay + dy));
}

/** Progresso da montagem da área (1 = pronta). Na desmontagem a sala some de trás para frente. */
function progresso(a: Area, e: EstadoCena): number {
  const o = a.vaga !== undefined ? e.obras.get(a.vaga) : undefined;
  if (!o) return 1;
  const u = (e.t - o.inicio) / (o.tipo === 'construir' ? OBRA_MS : DESMONTE_MS);
  return o.tipo === 'construir' ? Math.min(1, Math.max(0, u)) : Math.max(0, 1 - u);
}

/** O móvel já apareceu? Retorna o deslocamento da "queda" (0 = no lugar) ou null se ainda não. */
function quedaDoMovel(mv: Movel, total: number, p: number): number | null {
  if (p >= 1) return 0;
  const vez = (mv.ordem + 1) / (total + 1);
  const u = (p - vez * 0.85) / 0.12;
  if (u < 0) return null;
  return u >= 1 ? 0 : -Math.round((1 - u) * (1 - u) * 10);
}

function desenharItemParede(ctx: CanvasRenderingContext2D, mv: Movel, e: EstadoCena, dy: number): void {
  const elev = mv.elevador !== undefined ? (e.elevadores[mv.elevador] ?? 0) : 0;
  const sp = art.furnitureSprites(mv.kind, mv.variant, elev, { seed: mv.seed }).base;
  const { x, y } = ancora(mv);
  const ox = x - sp.ax;
  const oy = y - sp.ay + dy;
  const r = sp.rects;
  const a = mv.area;
  if (mv.extra === 'janela' && r?.glass) art.drawWindowView(ctx, { x: ox + r.glass.x, y: oy + r.glass.y, w: r.glass.w, h: r.glass.h }, e.hora, e.t, a.x0 + mv.lx);
  blit(ctx, sp, x, y, dy);
  if (mv.extra === 'quadro' && r?.board) art.drawBoard(ctx, { x: ox + r.board.x, y: oy + r.board.y, w: r.board.w, h: r.board.h }, a.modelo.quadro ?? [], e.t);
  if (mv.extra === 'relogio' && r?.face) art.drawClock(ctx, { x: ox + r.face.x, y: oy + r.face.y, w: r.face.w, h: r.face.h }, e.agora);
  if (mv.extra === 'tv' && r?.tv) art.drawScreen(ctx, { x: ox + r.tv.x, y: oy + r.tv.y, w: r.tv.w, h: r.tv.h }, e.telas[a.anexoDe ?? a.id] ?? 'off', e.t, 7);
  if (mv.extra === 'placa' && r?.sign && a.placa) {
    const txt = a.livre && e.obras.has(a.vaga as number) ? 'em obra' : a.placa;
    const tw = pixelTextWidth(txt);
    pixelText(ctx, txt, Math.round(ox + r.sign.x + (r.sign.w - tw) / 2), Math.round(oy + r.sign.y + (r.sign.h - 5) / 2), a.livre ? '#7a8394' : '#2b3142');
  }
}

/** A segunda mesa mostra outra coisa que a TV: terminal no Norte e na sala de máquinas, documento nas outras. */
function telaDaMesa(mv: Movel, e: EstadoCena): ScreenMode {
  // na metade nova de uma sala ampliada, a tela é a do dono
  const id = mv.area.anexoDe ?? mv.area.id;
  const modo = e.telas[id];
  if (!modo || modo === 'off' || modo === 'standby') return modo ?? 'off';
  return id === 'norte' || id === 'motriz' ? 'terminal' : 'docs';
}

/** Fita de obra e poeira sobre a sala em construção ou desmontagem. */
function desenharObra(ctx: CanvasRenderingContext2D, a: Area, p: number, t: number): void {
  const an = andarDe(a);
  const x = a.x0 * TILE;
  const y = an.piso * TILE;
  const w = a.w * TILE;
  const h = an.linhas * TILE;
  for (let i = 0; i < w; i += 4) {
    ctx.fillStyle = (i / 4 + Math.floor(t / 150)) % 2 === 0 ? '#f2c14e' : '#2b3142';
    ctx.fillRect(x + i, y + 1, 4, 2);
    ctx.fillRect(x + i, y + h - 3, 4, 2);
  }
  const n = 14;
  for (let i = 0; i < n; i++) {
    const s = (i * 9301 + 49297) % 233280;
    const px = x + 8 + ((s % 1000) / 1000) * (w - 16);
    const fase = (t / 900 + i / n) % 1;
    const py = y + h - 8 - fase * (h - 16);
    ctx.fillStyle = `rgba(230, 222, 205, ${(0.55 * (1 - fase) * Math.min(1, (1 - p) * 4 + 0.2)).toFixed(3)})`;
    ctx.fillRect(Math.round(px), Math.round(py), 2, 2);
  }
}

/** Divisória (pilar de 4 px) entre duas salas vizinhas. */
export interface Divisoria {
  x: number;
  y: number;
  h: number;
  parede: ModeloSala['parede'];
  /**
   * Só nas salas de cima: o pedaço do pilar que fica na linha da parede sul. Ele entra na ordenação por profundidade
   * (junto com a parede sul) em vez de ir por cima de tudo, senão cobria a cabeça de quem andava no corredor logo
   * abaixo da quina. O resto do pilar continua desenhado por cima, como sempre foi.
   */
  sul?: { y: number; h: number; sortY: number };
}

export function divisorias(p: Predio): Divisoria[] {
  const sulY = (ANDAR_CIMA.piso + ANDAR_CIMA.linhas) * TILE;
  return p.areas
    .filter((a) => a.x0 > 0 && !juntaDeAmpliacao(p.areas, a))
    .map((a) => {
      const an = andarDe(a);
      const y = an.face * TILE;
      const h = (a.andar === 'cima' ? an.piso + an.linhas + 1 : an.piso + an.linhas) * TILE - y;
      return { x: a.x0 * TILE - 2, y, h, parede: a.modelo.parede, sul: a.andar === 'cima' ? { y: sulY, h: TILE, sortY: sulY + TILE } : undefined };
    });
}

/**
 * Desenha a divisória inteira, mas só dentro de uma faixa vertical. Duas faixas somam o pilar idêntico ao desenhado
 * de uma vez: `drawWallTop` põe realce em cima e sombra embaixo, e cortar a altura em duas chamadas deixaria uma
 * emenda no meio. Por isso é o recorte (clip) que divide, não a altura.
 */
function desenharDivisoria(ctx: CanvasRenderingContext2D, d: Divisoria, faixa: { y: number; h: number }): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(d.x, faixa.y, 4, faixa.h);
  ctx.clip();
  art.drawWallTop(ctx, d.x, d.y, 4, d.h, d.parede);
  ctx.restore();
}

/**
 * Desenha o prédio em `ctx` (1x; o CSS amplia). Ordem: pisos, faces das paredes com os itens de parede, tudo que tem
 * profundidade ordenado pelo y (móveis, encostos, pessoas, parede sul), luz das salas, obras, divisórias, céu, extra.
 */
export function desenharPredio(ctx: CanvasRenderingContext2D, p: Predio, e: EstadoCena, figuras: readonly Figura[], extra: (ctx: CanvasRenderingContext2D) => void): void {
  const W = p.W;
  ctx.fillStyle = '#1b1f2a';
  ctx.fillRect(0, 0, W, H);

  art.drawFloor(ctx, 'concrete', 0, CORREDOR.linha * TILE, W, CORREDOR.linhas * TILE, { seed: 9 });
  const prog = new Map(p.areas.map((a) => [a.id, progresso(a, e)]));
  // Durante a obra o piso e a parede ainda são os da vaga; viram os da sala no primeiro terço.
  const modeloVisivel = (a: Area) => ((prog.get(a.id) as number) < 0.35 ? VAGA : a.modelo);
  p.areas.forEach((a, i) => {
    const an = andarDe(a);
    const md = modeloVisivel(a);
    const o = { seed: i + 1, tint: md.tint, tint2: md.tint2 };
    art.drawFloor(ctx, md.piso, a.x0 * TILE, an.piso * TILE, a.w * TILE, an.linhas * TILE, o);
    if (a.livre || a.anexoDe) return;
    const [p0, p1] = a.porta;
    if (a.andar === 'cima') art.drawFloor(ctx, md.piso, (a.x0 + p0) * TILE, (an.piso + an.linhas) * TILE, (p1 - p0) * TILE, TILE, o);
    else art.drawFloor(ctx, md.piso, (a.x0 + p0) * TILE, an.face * TILE, (p1 - p0) * TILE, (an.piso - an.face) * TILE, o);
  });
  for (const a of p.areas) {
    if ((prog.get(a.id) as number) < 0.5) continue;
    for (const t of a.modelo.tapetes ?? []) art.drawRug(ctx, (a.x0 + t.lx) * TILE, (andarDe(a).piso + t.ly) * TILE, t.w * TILE, t.h * TILE, t.cor, a.x0 + 1);
  }

  // Faces das paredes: em cima sem passagem (a porta é na parede sul); embaixo com o vão da porta (menos na vaga).
  for (const a of p.areas) {
    const an = andarDe(a);
    const doorways = a.andar === 'baixo' && !a.livre && !a.anexoDe ? [{ x: (a.x0 + a.porta[0]) * TILE, w: (a.porta[1] - a.porta[0]) * TILE }] : [];
    art.drawWallFace(ctx, a.x0 * TILE, an.face * TILE, a.w * TILE, modeloVisivel(a).parede, { doorways });
  }
  for (const mv of p.naParede) {
    const dy = quedaDoMovel(mv, mv.area.modelo.naParede.length, prog.get(mv.area.id) as number);
    if (dy !== null) desenharItemParede(ctx, mv, e, dy);
  }

  const itens: Item[] = [];
  for (const mv of p.chao) {
    const dy = quedaDoMovel(mv, mv.area.modelo.chao.length, prog.get(mv.area.id) as number);
    if (dy === null) continue;
    const f = art.furnitureSprites(mv.kind, mv.variant, mv.kind === 'coffee_machine' ? Math.floor(e.t / 2500) % 2 : 0, { seed: mv.seed });
    const { x, y } = ancora(mv);
    itens.push({
      y,
      draw: () => {
        blit(ctx, f.base, x, y, dy);
        const r = f.base.rects?.screen;
        if (mv.extra === 'tela' && r) art.drawScreen(ctx, { x: x - f.base.ax + r.x, y: y - f.base.ay + r.y + dy, w: r.w, h: r.h }, telaDaMesa(mv, e), e.t, 11);
      },
    });
    if (f.front) {
      const front = f.front;
      itens.push({ y: y + 0.5, draw: () => blit(ctx, front, x, y, dy) });
    }
  }
  for (const fg of figuras) {
    itens.push({
      y: fg.sortY,
      draw: () => blit(ctx, art.characterSprite({ appearance: fg.appearance, dir: fg.dir, pose: fg.pose, frame: fg.frame, held: fg.held, seated: fg.seated }), fg.x, fg.y),
    });
  }
  const sulY = (ANDAR_CIMA.piso + ANDAR_CIMA.linhas) * TILE;
  for (const a of p.areas.filter((x) => x.andar === 'cima')) {
    const doorways = a.livre || a.anexoDe ? [] : [{ x: (a.x0 + a.porta[0]) * TILE, w: (a.porta[1] - a.porta[0]) * TILE }];
    const parede = modeloVisivel(a).parede;
    itens.push({ y: sulY + TILE, draw: () => art.drawSouthWall(ctx, a.x0 * TILE, sulY, a.w * TILE, parede, { doorways }) });
  }
  const pilares = divisorias(p);
  for (const d of pilares) {
    if (d.sul) {
      const { sul } = d;
      // empurrado depois da parede sul (mesmo y, ordenação estável): o pilar fica por cima dela, mas por baixo de quem está à frente
      itens.push({ y: sul.sortY, draw: () => desenharDivisoria(ctx, d, sul) });
    }
  }
  itens.sort((a, b) => a.y - b.y);
  for (const it of itens) it.draw();

  for (const a of p.areas) {
    const an = andarDe(a);
    const apagado = 1 - (e.luz[a.id] ?? 1);
    if (apagado > 0.01) {
      ctx.fillStyle = `rgba(16, 20, 40, ${(0.38 * apagado).toFixed(3)})`;
      ctx.fillRect(a.x0 * TILE, an.face * TILE, a.w * TILE, (an.piso + an.linhas - an.face) * TILE);
    }
    const emObra = a.vaga !== undefined && e.obras.has(a.vaga);
    if (emObra) desenharObra(ctx, a, prog.get(a.id) as number, e.t);
    if (a.livre && !emObra) {
      const sob = e.vagaSob === a.vaga;
      if (sob) {
        ctx.strokeStyle = 'rgba(94, 234, 212, 0.9)';
        ctx.setLineDash([3, 2]);
        ctx.strokeRect(a.x0 * TILE + 3.5, an.piso * TILE + 2.5, a.w * TILE - 7, an.linhas * TILE - 5);
        ctx.setLineDash([]);
      }
      // modo produto: a faixa CONTRATA-SE ocupa o meio da sala no lugar do "+" (o contorno acima continua dizendo "clicável")
      if (a.contratando) {
        desenharContrataSe(ctx, a.x0 * TILE, an.piso * TILE, a.w * TILE, an.linhas * TILE);
        continue;
      }
      // "+" pulsando no meio da vaga: dá para clicar e escolher um agente.
      const cx = Math.round((a.x0 + a.w / 2) * TILE);
      const cy = Math.round((an.piso + an.linhas / 2) * TILE);
      const s = 5 + (Math.floor(e.t / 500) % 2);
      ctx.fillStyle = sob ? '#5eead4' : 'rgba(122, 131, 148, 0.8)';
      ctx.fillRect(cx - s, cy - 1, s * 2, 2);
      ctx.fillRect(cx - 1, cy - s, 2, s * 2);
    }
  }

  // o resto do pilar (tudo acima da parede sul) vai por cima, como sempre; a parte da parede sul já foi na ordenação
  for (const d of pilares) desenharDivisoria(ctx, d, { y: d.y, h: d.sul ? d.sul.y - d.y : d.h });
  // paredes externas na cor de quem encosta nelas (o núcleo pode estar de qualquer lado)
  const naBorda = (x: number) => (p.areas.find((a) => a.x0 === x && a.andar === 'cima') ?? p.areas[0]).modelo.parede;
  art.drawWallTop(ctx, 0, 0, 3, H, naBorda(0));
  art.drawWallTop(ctx, W - 3, 0, 3, H, naBorda(Math.max(...p.areas.map((a) => a.x0))));
  art.drawSouthWall(ctx, 0, (ROWS - 1) * TILE, W, { base: '#cfd3da', trim: '#8a919c', pattern: 'brick', exterior: true });

  ceu(ctx, W, e.hora);
  extra(ctx);
}

/** Céu do dia sobre o prédio: azul-escuro à noite, alaranjado no fim da tarde, nada de dia. */
function ceu(ctx: CanvasRenderingContext2D, W: number, hora: number): void {
  const h = ((hora % 24) + 24) % 24;
  let a = 0;
  let cor = '20, 26, 70';
  if (h < 5.5 || h >= 20) a = 0.42;
  else if (h < 7.5) a = 0.42 * (1 - (h - 5.5) / 2);
  else if (h >= 17.5) {
    const u = (h - 17.5) / 2.5;
    a = u < 0.5 ? 0.16 * (u / 0.5) : 0.16 + 0.26 * ((u - 0.5) / 0.5);
    cor = u < 0.5 ? '160, 80, 40' : '20, 26, 70';
  }
  if (a <= 0) return;
  ctx.fillStyle = `rgba(${cor}, ${a.toFixed(3)})`;
  ctx.fillRect(0, 0, W, H);
}

/** Lugares que ninguém alcança a partir do corredor (erro num modelo de sala). Vai para o console do protótipo. */
export function lugaresInalcancaveis(p: Predio): Lugar[] {
  const vis = Array.from({ length: ROWS }, () => Array<boolean>(p.cols).fill(false));
  const fila: [number, number][] = [[0, CORREDOR.linha]];
  vis[CORREDOR.linha][0] = true;
  while (fila.length) {
    const [c, r] = fila.shift() as [number, number];
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nc = c + dc;
      const nr = r + dr;
      if (nr < 0 || nr >= ROWS || nc < 0 || nc >= p.cols || vis[nr][nc] || !p.andavel[nr][nc] || !passagem(p, c, r, nc, nr)) continue;
      vis[nr][nc] = true;
      fila.push([nc, nr]);
    }
  }
  return p.lugares.filter(({ tile: [c, r] }) => !vis[r][c]);
}
