// Título 3D extrudado (cena dark3d com `text3d`): contorno das letras pela fonte da marca (.woff lido pelo opentype.js),
// quebra de linha e centralização em px, e a conversão para formas do three. Puro: a fonte entra já lida.
import * as opentype from "opentype.js";
import * as THREE from "three";
import { parseMarks } from "./kinetic";

/** Comando de contorno do opentype.js (y para baixo, como na tela). */
export type PathCmd =
  | { type: "M" | "L"; x: number; y: number }
  | { type: "Q"; x1: number; y1: number; x: number; y: number }
  | { type: "C"; x1: number; y1: number; x2: number; y2: number; x: number; y: number }
  | { type: "Z" };
/** O que usamos de uma fonte do opentype.js. */
export type OutlineFont = {
  unitsPerEm: number;
  ascender: number;
  descender: number;
  charToGlyph: (c: string) => { index: number };
  getAdvanceWidth: (text: string, size: number) => number;
  getPath: (text: string, x: number, y: number, size: number) => { commands: PathCmd[] };
};

/** Lê a fonte (.woff, .ttf ou .otf; .woff2 não). O pacote vem como ESM no bundle e como UMD no Node: aceita os dois. */
export const parseFont = (data: ArrayBuffer): OutlineFont => {
  const ot = opentype as unknown as { parse?: (b: ArrayBuffer) => unknown; default?: { parse: (b: ArrayBuffer) => unknown } };
  return (ot.parse ?? ot.default!.parse)(data) as OutlineFont;
};

/** Caracteres (fora espaço) que a fonte não tem: viram o glifo vazio; com algum, a cena cai no texto 2D. */
export const missingGlyphs = (font: OutlineFont, text: string): string[] =>
  [...new Set([...text.replace(/[[\]\s]/g, "")])].filter((c) => font.charToGlyph(c).index === 0);

type Word = { word: string; hl: boolean };
/** Vão entre palavras, em em: o mesmo `columnGap` do texto 2D (`Words`), para a quebra sair igual. */
export const WORD_GAP = 0.25;
const lineWidth = (font: OutlineFont, words: Word[], size: number) =>
  words.reduce((a, w) => a + font.getAdvanceWidth(w.word, size), 0) + Math.max(0, words.length - 1) * WORD_GAP * size;
/** Quebra gulosa por palavra na largura dada (px); palavra maior que a largura fica sozinha na linha. */
export const wrapWords = (font: OutlineFont, words: Word[], size: number, maxWidth: number): Word[][] => {
  const lines: Word[][] = [];
  let cur: Word[] = [];
  for (const w of words) {
    if (cur.length && lineWidth(font, [...cur, w], size) > maxWidth) { lines.push(cur); cur = [w]; }
    else cur.push(w);
  }
  if (cur.length) lines.push(cur);
  return lines;
};

export type Title3d = {
  /** contornos em px, y para cima, bloco centrado em (0, 0): texto normal e destaque ([colchetes]) */
  base: PathCmd[];
  hl: PathCmd[];
  lines: string[];
  width: number;
  height: number;
};

/** Contorno do título: linhas centradas, bloco centrado na origem, y para cima (como no three). */
export const layoutTitle = (font: OutlineFont, text: string, o: { size: number; maxWidth: number; lineHeight?: number; uppercase?: boolean }): Title3d => {
  const lh = o.size * (o.lineHeight ?? 1.08);
  const words = parseMarks(o.uppercase ? text.toUpperCase() : text);
  const lines = wrapWords(font, words, o.size, o.maxWidth);
  const height = lines.length * lh;
  // linha base dentro da caixa da linha: divide a sobra pela proporção ascendente/descendente
  const asc = font.ascender / (font.ascender - font.descender);
  const base: PathCmd[] = [];
  const hl: PathCmd[] = [];
  const space = WORD_GAP * o.size;
  let width = 0;
  lines.forEach((line, i) => {
    const lineW = lineWidth(font, line, o.size);
    width = Math.max(width, lineW);
    let x = -lineW / 2;
    const yDown = -height / 2 + i * lh + lh * asc;
    for (const w of line) {
      const cmds = font.getPath(w.word, x, yDown, o.size).commands;
      (w.hl ? hl : base).push(...cmds.map(flipY));
      x += font.getAdvanceWidth(w.word, o.size) + space;
    }
  });
  return { base, hl, lines: lines.map((l) => l.map((w) => w.word).join(" ")), width, height };
};

const flipY = (c: PathCmd): PathCmd => {
  switch (c.type) {
    case "Z": return c;
    case "M": case "L": return { type: c.type, x: c.x, y: -c.y };
    case "Q": return { type: "Q", x1: c.x1, y1: -c.y1, x: c.x, y: -c.y };
    case "C": return { type: "C", x1: c.x1, y1: -c.y1, x2: c.x2, y2: -c.y2, x: c.x, y: -c.y };
  }
};

/**
 * Formas do three a partir do contorno (y para cima). O `toShapes` do three 0.187 usa a regra nonzero e acha o
 * contorno que contém cada um: furos (A, O, 8) casam com a letra e contornos sobrepostos (comuns em fonte derivada de
 * variável) não furam a letra.
 */
export const toShapes = (cmds: PathCmd[]): THREE.Shape[] => {
  const sp = new THREE.ShapePath();
  for (const c of cmds) {
    if (c.type === "M") sp.moveTo(c.x, c.y);
    else if (c.type === "L") sp.lineTo(c.x, c.y);
    else if (c.type === "Q") sp.quadraticCurveTo(c.x1, c.y1, c.x, c.y);
    else if (c.type === "C") sp.bezierCurveTo(c.x1, c.y1, c.x2, c.y2, c.x, c.y);
  }
  return sp.toShapes();
};

/** Distância do título 3D à câmera (unidades do mundo). Perto o bastante para nada do cenário passar na frente. */
export const TITLE3D_DIST = 6;
/**
 * Escala px → mundo para o título ficar, na distância dada, do mesmo tamanho em tela que o texto 2D (câmera na origem
 * olhando para -z, fov vertical em graus), e o y do mundo que põe o centro do bloco na altura `centerY` (px, de cima).
 */
export const title3dPlacement = (o: { fov: number; height: number; centerY: number; dist?: number }) => {
  const dist = o.dist ?? TITLE3D_DIST;
  const perPx = (2 * dist * Math.tan((o.fov * Math.PI) / 360)) / o.height;
  return { dist, perPx, y: (o.height / 2 - o.centerY) * perPx };
};
