// `video scene`: ajuste de uma cena do job sem abrir o JSON. Puro (o CLI lê, grava e calcula o plano).
//   pnpm video scene <pasta> <n|id> [campo=valor ...] [--slower|--faster]
// n começa em 1, como na folha de contato e no `video plan`. valor é JSON quando dá (2, true, [1,2], {"a":1}),
// senão texto; `campo=null` apaga o campo. A linguagem natural ("cena 3 mais lenta") fica com a skill.

import { sceneSchema } from "../../src/core/schema.ts";

type Obj = Record<string, unknown>;

/** Índice (0-based) da cena por número (1-based) ou id; mensagem de erro se não achar. */
export const findScene = (scenes: { id: string }[], ref: string): number | string => {
  if (/^\d+$/.test(ref)) {
    const n = Number(ref);
    return n >= 1 && n <= scenes.length ? n - 1 : `cena ${ref} não existe (o job tem ${scenes.length}; a numeração começa em 1)`;
  }
  const i = scenes.findIndex((s) => s.id === ref);
  return i >= 0 ? i : `cena "${ref}" não existe (ids: ${scenes.map((s) => s.id).join(", ")})`;
};

const shapeOf = (type: string): Obj | undefined => {
  for (const o of sceneSchema.options) {
    const shape = (o as unknown as { shape: Obj }).shape;
    const lit = shape.type as { value?: unknown; def?: { values?: unknown[] } };
    if ((lit.value ?? lit.def?.values?.[0]) === type) return shape;
  }
  return undefined;
};
/** Campos aceitos pelo tipo de cena (o zod descarta chave desconhecida calado: aqui ela é recusada). */
export const sceneKeys = (type: string): string[] | undefined => {
  const s = shapeOf(type);
  return s ? Object.keys(s) : undefined;
};
/** O campo é texto (com ou sem optional): `title=1960` fica "1960", não vira número. */
const isText = (type: string, key: string) => {
  type Z = { _zod?: { def?: { type?: string; innerType?: Z } } };
  let f = shapeOf(type)?.[key] as Z | undefined;
  while (f?._zod?.def?.type === "optional") f = f._zod.def.innerType;
  return f?._zod?.def?.type === "string";
};

const parseValue = (raw: string): unknown => {
  try { return JSON.parse(raw); } catch { return raw; }
};

/** Aplica `campo=valor` na cena crua (sem os padrões do schema); erros por atribuição. */
export const applyAssigns = (scene: Obj, assigns: string[]): { scene: Obj; errors: string[]; dropped: string[] } => {
  const out: Obj = { ...scene };
  const errors: string[] = [];
  const pairs = assigns.map((a) => {
    const k = a.indexOf("=");
    return k <= 0 ? { bad: a } : { key: a.slice(0, k).trim(), raw: a.slice(k + 1), value: parseValue(a.slice(k + 1)) };
  });
  // troca de tipo primeiro: os outros campos são conferidos contra o tipo novo
  for (const p of pairs) if ("key" in p && p.key === "type") out.type = p.raw;
  const keys = sceneKeys(String(out.type));
  if (!keys) return { scene: out, errors: [`tipo "${String(out.type)}" não existe`], dropped: [] };
  // campos do tipo antigo que o novo não tem saem (o schema os descartaria calado e o texto sumiria sem aviso)
  const dropped = Object.keys(out).filter((k) => !keys.includes(k));
  for (const k of dropped) delete out[k];
  for (const p of pairs) {
    if ("bad" in p) { errors.push(`"${p.bad}": use campo=valor`); continue; }
    if (p.key === "type") continue;
    if (p.key === "id") { errors.push("id não se troca por aqui (o i18n e a locução usam o id)"); continue; }
    if (!keys.includes(p.key!)) { errors.push(`campo "${p.key}" não existe em ${String(out.type)} (campos: ${keys.filter((k) => k !== "type" && k !== "id").join(", ")})`); continue; }
    if (p.value === null) delete out[p.key!];
    else out[p.key!] = isText(String(out.type), p.key!) ? p.raw : p.value;
  }
  return { scene: out, errors, dropped };
};

/** Passo de "mais lenta/mais rápida" (s) e o máximo de passos até o corte mudar de tempo da música. */
export const RETIME_STEP = 0.5;
const MAX_STEPS = 8;

/**
 * Mais lenta: a cena fica mais tempo na tela (`pause` +0,5 s; com `duration`, a própria duração, porque nela a pausa é
 * ignorada). Mais rápida: tira `pause` (até 0) ou `duration`. O corte cai em tempos da música, então sobe ou desce de
 * 0,5 em 0,5 até a duração da cena (`framesOf`) mudar. Não mexe em `speed` (movimento do 3D) nem em `pace` (o job todo).
 * `floor` (s): piso de `duration` no --faster, o tempo da fala gerada (`duration` explícita manda no plano, e abaixo
 * da fala a locução invade a cena seguinte).
 */
export const retime = (scene: Obj, dir: 1 | -1, framesOf: (s: Obj) => number, floor = 0): { scene: Obj } | { error: string } => {
  const field = scene.duration !== undefined ? "duration" : "pause";
  const cur = Number(scene[field] ?? 0);
  if (dir < 0 && field === "pause" && cur <= 0) return { error: "a cena não tem pausa nem duration para tirar: encurte a fala (voice) ou o texto" };
  const before = framesOf(scene);
  const lo = field === "duration" ? Math.max(Math.min(RETIME_STEP, cur), Math.min(floor, cur)) : 0;
  const hi = field === "duration" ? 600 : 10;
  for (let k = 1; k <= MAX_STEPS; k++) {
    const v = Math.min(hi, Math.max(lo, Math.round((cur + dir * RETIME_STEP * k) * 100) / 100));
    if (k > 1 && v === Math.min(hi, Math.max(lo, Math.round((cur + dir * RETIME_STEP * (k - 1)) * 100) / 100))) break; // bateu no limite
    const next = { ...scene, [field]: v };
    if (field === "pause" && v === 0) delete next.pause;
    if (framesOf(next) !== before) return { scene: next };
  }
  if (dir < 0 && field === "duration" && floor > 0 && cur <= floor + RETIME_STEP)
    return { error: `a cena já está no mínimo: a fala gerada dura ${floor.toFixed(1).replace(".", ",")} s com a entrada e o respiro (encurte a fala)` };
  return { error: dir > 0 ? "não deu para alongar mais a cena" : "a cena já está no mínimo (a fala ou a leitura seguram o tempo)" };
};
