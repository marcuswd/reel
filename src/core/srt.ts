import type { CaptionItem } from "./schema";
import { endsSentence } from "./timeline";

type Cue = { start: number; end: number; text: string };

/** Junta palavras em blocos: quebra no limite de caracteres, em pausa longa (> 700 ms) e no fim da frase. */
const cuesOf = (captions: CaptionItem[], maxChars: number) => {
  const blocks: Cue[] = [];
  let cur = null as Cue | null;
  for (const c of captions) {
    const w = c.text.trim();
    if (!w) continue;
    if (cur && (cur.text.length + w.length + 1 > maxChars || c.startMs - cur.end > 700 || endsSentence(cur.text))) {
      blocks.push(cur);
      cur = null;
    }
    cur = cur === null ? { start: c.startMs, end: c.endMs, text: w } : { start: cur.start, end: c.endMs, text: `${cur.text} ${w}` };
  }
  if (cur) blocks.push(cur);
  return blocks;
};

/** hh:mm:ss + separador dos milissegundos ("," no SRT, "." no VTT). */
const clock = (ms: number, sep: "," | ".") => {
  const t = Math.max(0, Math.round(ms));
  const hh = String(Math.floor(t / 3600000)).padStart(2, "0");
  const mm = String(Math.floor((t % 3600000) / 60000)).padStart(2, "0");
  const ss = String(Math.floor((t % 60000) / 1000)).padStart(2, "0");
  return `${hh}:${mm}:${ss}${sep}${String(t % 1000).padStart(3, "0")}`;
};

/** Legendas -> SRT e WebVTT (usado pelo script de render). */
export const toSrt = (captions: CaptionItem[], maxChars = 42) =>
  cuesOf(captions, maxChars).map((b, i) => `${i + 1}\n${clock(b.start, ",")} --> ${clock(b.end, ",")}\n${b.text}\n`).join("\n");

/** Texto de uma deixa do WebVTT: `&`, `<` e `>` viram entidades (senão "P&D" ou "<3" quebram o arquivo e "-->" vira tempo). */
const vttText = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** WebVTT sem numeração (montado dos blocos: uma fala que é só um número, como "2026", não some). */
export const toVtt = (captions: CaptionItem[], maxChars = 42) =>
  "WEBVTT\n\n" + cuesOf(captions, maxChars).map((b) => `${clock(b.start, ".")} --> ${clock(b.end, ".")}\n${vttText(b.text)}\n`).join("\n");
