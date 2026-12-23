// Geração pura e determinística para a cena `dark3d`: PRNG com semente, posições e limites.
// Nada aqui lê relógio, Math.random ou estado: mesma semente, mesmas posições, em qualquer quadro.

/** Teto de partículas por cena (o contrato da cena exige menos de 20 mil). */
export const MAX_PARTICLES = 19000;
/** Teto de luzes por cena (o contrato exige menos de 4; a cena usa ambiente + 2 pontuais). */
export const MAX_LIGHTS = 3;

export const DARK_DEFAULTS = {
  bg: "#07090d",
  light: "#5fa8b8",
  text: "#e8edf2",
  muted: "#aab4be",
  seed: 7,
  corredor: { fog: 0.09, speed: 1.2, depth: 60, ribs: 24, width: 3.2, height: 2.6 },
  poeira: { fog: 0.035, speed: 0.6, count: 4000, size: 0.035, drift: 0.25, spread: [16, 10, 24] as const },
  vazio: { fog: 0.12, speed: 0.4, count: 320, size: 0.03, drift: 0.12 },
  monolitos: { fog: 0.06, speed: 0.5, count: 24, heightRange: [2, 6] as const, spacing: 3.2 },
  "linha-do-tempo": { fog: 0.05, speed: 0.5, spacing: 3, marks: 5 },
  planeta: { fog: 0.006, speed: 0.4, radius: 2.4, atmosphere: "#6fb6d0", rim: 3, rotation: 0.06, moons: 1, stars: 1400 },
} as const;

/** PRNG mulberry32: devolve números em [0, 1). */
export const mulberry32 = (seed: number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

/** Contagem de partículas dentro de [0, MAX_PARTICLES] (inteiro; inválido vira o padrão). */
export const clampCount = (n: number | undefined, fallback: number) => {
  const v = n === undefined || !Number.isFinite(n) ? fallback : Math.round(n);
  return Math.max(0, Math.min(MAX_PARTICLES, v));
};

/** Posições (x,y,z em sequência) de `count` pontos numa caixa centrada em x,y e com z em [-spread[2], 0]. */
export const particlePositions = (seed: number, count: number, spread: readonly [number, number, number]): Float32Array => {
  const n = clampCount(count, 0);
  const rnd = mulberry32(seed);
  const out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    out[i * 3] = (rnd() - 0.5) * spread[0];
    out[i * 3 + 1] = (rnd() - 0.5) * spread[1];
    out[i * 3 + 2] = -rnd() * spread[2];
  }
  return out;
};

export type Bar = { x: number; y: number; z: number; sx: number; sy: number; sz: number };

/**
 * Barras das nervuras do corredor: 4 por nervura (esquerda, direita, teto, chão), uma a cada `depth / ribs`
 * em z, com variação pequena de espessura e de largura por semente.
 */
export const ribBars = (seed: number, ribs: number, depth: number, width: number, height: number): Bar[] => {
  const n = Math.max(1, Math.min(200, Math.round(ribs)));
  const step = depth / n;
  const rnd = mulberry32(seed);
  const bars: Bar[] = [];
  for (let i = 0; i < n; i++) {
    const z = -i * step;
    const th = 0.1 + rnd() * 0.12;
    const w = width * (0.94 + rnd() * 0.12);
    const h = height * (0.94 + rnd() * 0.12);
    const len = 0.18 + rnd() * 0.2;
    bars.push({ x: -w, y: 0, z, sx: th, sy: h * 2 + th, sz: len });
    bars.push({ x: w, y: 0, z, sx: th, sy: h * 2 + th, sz: len });
    bars.push({ x: 0, y: h, z, sx: w * 2 + th, sy: th, sz: len });
    bars.push({ x: 0, y: -h, z, sx: w * 2 + th, sy: th, sz: len });
  }
  return bars;
};

/** Cintilação de luz por seno, em torno de 1 (amplitude `amp`), só em função do quadro. */
export const flicker = (frame: number, fps: number, seed: number, amp = 0.18) => {
  const t = frame / fps;
  const ph = (seed % 97) * 0.37;
  return 1 + amp * (0.6 * Math.sin(t * 7.3 + ph) + 0.4 * Math.sin(t * 17.1 + ph * 2.1));
};

/** Avanço da câmera em unidades de mundo no quadro, linear no tempo. */
export const travel = (frame: number, fps: number, speed: number) => (frame / fps) * speed * 4;

/** Caixa onde as partículas dão a volta: canto mínimo e tamanho por eixo. */
export type WrapBox = { lo: readonly [number, number, number]; size: readonly [number, number, number] };

/** Caixa que `particlePositions` usa para `spread` (z em [-spread[2] + zShift, zShift]). */
export const spreadBox = (spread: readonly [number, number, number], zShift = 0): WrapBox => ({
  lo: [-spread[0] / 2, -spread[1] / 2, -spread[2] + zShift],
  size: [spread[0], spread[1], spread[2]],
});

const wrap1 = (v: number, lo: number, size: number) => (size > 0 ? lo + ((((v - lo) % size) + size) % size) : v);
const smooth = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

/**
 * Posições deslocadas por `shift` e devolvidas para dentro da caixa (dão a volta), mais um brilho por ponto
 * (0 a 1) que apaga o ponto perto das faces da caixa, para a volta não aparecer como um salto.
 * Só os eixos marcados em `axes` dão a volta e apagam nas faces; nos outros o deslocamento é aplicado direto
 * (para movimento limitado, como uma oscilação, que não precisa de volta). `fade` é a fração do tamanho do eixo
 * usada para apagar. Puro: mesmo quadro, mesmo resultado.
 */
export const wrapParticles = (base: Float32Array, shift: readonly [number, number, number], box: WrapBox, axes: readonly [boolean, boolean, boolean] = [true, true, true], fade = 0.04) => {
  const n = Math.floor(base.length / 3);
  const positions = new Float32Array(n * 3);
  const brightness = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let b = 1;
    for (let k = 0; k < 3; k++) {
      const lo = box.lo[k];
      const size = box.size[k];
      const moved = base[i * 3 + k] + shift[k];
      if (!axes[k]) {
        positions[i * 3 + k] = moved;
        continue;
      }
      const v = wrap1(moved, lo, size);
      positions[i * 3 + k] = v;
      if (fade > 0 && size > 0) b *= smooth(Math.min(v - lo, lo + size - v) / (size * fade));
    }
    brightness[i] = b;
  }
  return { positions, brightness };
};

/**
 * Superfície do planeta (RGBA, `w` x `h`, equiretangular): faixas de latitude com ruído de valor por semente,
 * em tons escuros do `base` (cinza azulado). Puro: mesma semente, mesmos bytes.
 */
export const planetSurface = (seed: number, w: number, h: number): Uint8ClampedArray => {
  const rnd = mulberry32(seed);
  const G = 16; // grade do ruído (repete em x para a textura fechar na emenda)
  const grid = Array.from({ length: G * G }, () => rnd());
  const at = (x: number, y: number) => grid[(((y % G) + G) % G) * G + (((x % G) + G) % G)];
  // ruído de valor: periódico em x (a grade repete a cada G), contínuo em y (sem `% 1`, que criaria emenda)
  const noise = (u: number, v: number, scale = 1) => {
    const x = u * G * scale, y = v * (G - 1) * scale;
    const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const a = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * sx;
    const b = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * sx;
    return a + (b - a) * sy;
  };
  const bands = 3 + Math.floor(rnd() * 4);
  const phase = rnd() * Math.PI * 2;
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    const v = y / (h - 1);
    // nos polos todo u cai no mesmo ponto: o ruído some para não beliscar
    const pole = Math.sin(Math.PI * v);
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const raw = 0.55 * noise(u, v) + 0.3 * noise(u, v, 2) + 0.15 * Math.sin(v * Math.PI * bands * 2 + phase + noise(u, v) * 3);
      const n = 0.45 + (raw - 0.45) * pole;
      const k = 0.18 + 0.32 * Math.max(0, Math.min(1, n));
      const i = (y * w + x) * 4;
      out[i] = Math.round(255 * k * 0.82);
      out[i + 1] = Math.round(255 * k * 0.9);
      out[i + 2] = Math.round(255 * k);
      out[i + 3] = 255;
    }
  }
  return out;
};

/** Distância do planeta à câmera: longe o bastante para o halo (1,14 do raio) e a órbita mais larga (2,6 do raio) não chegarem nela. */
export const planetDistance = (radius: number) => Math.max(9, 2.6 * radius + 2.5);

export type Moon = { x: number; y: number; z: number; r: number };

/** Luas em órbita inclinada em volta do centro do planeta, só em função do quadro (até 4). */
export const moonPositions = (frame: number, fps: number, count: number, seed: number, radius: number): Moon[] => {
  const n = Math.max(0, Math.min(4, Math.round(count)));
  const rnd = mulberry32(seed + 7);
  const t = frame / fps;
  return Array.from({ length: n }, (_, i) => {
    const orbit = radius * (1.4 + i * 0.35 + rnd() * 0.15);
    const speed = (0.12 + rnd() * 0.08) / (1 + i * 0.5);
    const tilt = 0.3 + rnd() * 0.3;
    const a = rnd() * Math.PI * 2 + t * speed;
    // círculo inclinado: a distância ao centro é sempre `orbit` (a lua nunca entra no planeta)
    return { x: Math.cos(a) * orbit, y: Math.sin(a) * orbit * Math.sin(tilt), z: Math.sin(a) * orbit * Math.cos(tilt), r: radius * (0.08 + rnd() * 0.06) };
  });
};

export type Monolith = { x: number; z: number; w: number; d: number; h: number };

/** Profundidade mínima do caminho dos monolitos: a volta acontece longe, dentro da névoa padrão. */
export const MONOLITH_MIN_DEPTH = 36;
const monolithCount = (count: number) => Math.max(1, Math.min(200, Math.round(count)));
/** Passo em z entre fileiras: `spacing`, ou mais, para as fileiras ocuparem ao menos a profundidade mínima. */
export const monolithStep = (count: number, spacing: number) => Math.max(spacing, MONOLITH_MIN_DEPTH / Math.ceil(monolithCount(count) / 2));
/** Profundidade do caminho (onde os blocos dão a volta). */
export const monolithDepth = (count: number, spacing: number) => Math.ceil(monolithCount(count) / 2) * monolithStep(count, spacing);

/**
 * Monolitos em duas fileiras (um corredor no meio), um a cada `spacing` em z, com altura em `heightRange` e pequena
 * variação de largura e recuo lateral por semente. Fileiras a cada `monolithStep` (no mínimo `spacing`).
 */
export const monolithLayout = (seed: number, count: number, heightRange: readonly [number, number], spacing: number): Monolith[] => {
  const n = monolithCount(count);
  const step = monolithStep(count, spacing);
  const rnd = mulberry32(seed + 55);
  const [lo, hi] = heightRange[0] <= heightRange[1] ? heightRange : [heightRange[1], heightRange[0]];
  return Array.from({ length: n }, (_, i) => {
    const side = i % 2 === 0 ? -1 : 1;
    const row = Math.floor(i / 2);
    return {
      x: side * (spacing * 0.75 + rnd() * spacing * 0.5),
      z: -row * step - (side > 0 ? step * 0.5 : 0) - rnd() * step * 0.3,
      w: 0.5 + rnd() * 0.5,
      d: 0.35 + rnd() * 0.3,
      h: lo + rnd() * (hi - lo),
    };
  });
};

/**
 * Altura relativa (0 a 1) do bloco que acabou de dar a volta: ele sobe do chão no primeiro trecho do caminho,
 * para a volta não aparecer como um bloco surgindo do nada quando a névoa é fraca.
 */
export const monolithRise = (z: number, depth: number) => {
  const x = (z - (-depth + 2)) / (depth * 0.15);
  return x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
};

/** z de cada monolito depois de andar `travel` para a câmera, dando a volta na profundidade `depth` (atrás da câmera volta lá no fundo). */
export const monolithZ = (z: number, travel: number, depth: number) => {
  const lo = -depth + 2;
  const v = z + travel - lo;
  return lo + (((v % depth) + depth) % depth);
};

// ── linha do tempo ──
/** Marcos da linha do tempo: os do job, ou `D.marks` sem rótulo; até 24. */
export const MAX_MARKS = 24;
export const timelineMarks = (marks: readonly { label?: string }[] | undefined, fallback: number) =>
  (marks?.length ? marks : Array.from({ length: fallback }, () => ({}))).slice(0, MAX_MARKS) as { label?: string }[];
/** Marco em foco: `focusIndex` dentro da lista; sem valor, o último (a cronologia chega nele). */
export const timelineFocus = (count: number, focusIndex: number | undefined) =>
  Math.max(0, Math.min(count - 1, Math.round(focusIndex ?? count - 1)));

/**
 * Posição da câmera na linha, em marcos (fracionário): sai do marco anterior ao foco e chega nele com suavização, num
 * trecho que dura `1 / (0,8 * speed)` s (2,5 s no padrão); depois para. `speed` 0 começa já no foco.
 */
export const timelineCursor = (frame: number, fps: number, speed: number, focus: number) => {
  if (speed <= 0) return focus;
  const x = Math.max(0, Math.min(1, (frame / fps) * speed * 0.8));
  return focus - 1 + x * x * (3 - 2 * x);
};

/** Ângulo da linha (rad): ela entra em diagonal no fundo para dar profundidade. */
export const TIMELINE_ANGLE = 0.42;
/** Altura e profundidade da linha (abaixo do texto, a meia distância). */
export const timelineRail = (vertical: boolean) => ({ y: vertical ? -2.6 : -1.9, z: vertical ? -9 : -8 });

/**
 * Ponto do marco `i` no mundo com a câmera em `cursor`: a linha corre em x, girada `TIMELINE_ANGLE` em torno de y
 * (pivô no ponto da câmera), então o marco em foco fica no centro e os seguintes somem para o fundo à direita.
 */
export const timelinePoint = (i: number, cursor: number, spacing: number, vertical: boolean): [number, number, number] => {
  const { y, z } = timelineRail(vertical);
  const s = (i - cursor) * spacing * (vertical ? 0.7 : 1);
  return [s * Math.cos(TIMELINE_ANGLE), y, z - s * Math.sin(TIMELINE_ANGLE)];
};

/**
 * Projeção de um ponto (câmera na origem olhando para -z, `fov` vertical em graus) para pixels da tela.
 * `visible` é falso atrás da câmera ou fora do quadro com margem.
 */
export const projectPoint = (p: readonly [number, number, number], fov: number, width: number, height: number) => {
  const depth = -p[2];
  const f = height / 2 / Math.tan((fov * Math.PI) / 360);
  if (depth <= 0.1) return { x: 0, y: 0, depth, visible: false };
  const x = width / 2 + (p[0] / depth) * f;
  const y = height / 2 - (p[1] / depth) * f;
  return { x, y, depth, visible: x > -width * 0.2 && x < width * 1.2 && y > -height * 0.2 && y < height * 1.2 };
};

/** Opacidade do rótulo pela posição x na tela: inteiro no miolo, some até a borda (não aparece cortado). */
export const edgeFade = (x: number, width: number, margin = 0.14) => {
  const d = Math.min(x, width - x) / (width * margin);
  return d <= 0 ? 0 : d >= 1 ? 1 : d;
};
