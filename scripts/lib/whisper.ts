// Opções e conversões do `pnpm transcribe` (puras, com teste).
import type { CaptionItem } from "../../src/core/schema.ts";

/** Modelos que o @remotion/install-whisper-cpp baixa. */
export const WHISPER_MODELS = ["tiny", "tiny.en", "base", "base.en", "small", "small.en", "medium", "medium.en", "large-v1", "large-v2", "large-v3", "large-v3-turbo"] as const;
export type WhisperModelName = (typeof WHISPER_MODELS)[number];

/**
 * Idioma para o whisper.cpp, que só conhece o código curto ("pt") ou o nome ("portuguese").
 * O job usa "pt-BR"; passado cru, o whisper.cpp para com "unknown language". Região sai: "pt-BR" -> "pt", "en_US" -> "en".
 */
export const whisperLang = (lang: string) => {
  const l = lang.trim().toLowerCase();
  const m = /^([a-z]{2,3})[-_][a-z0-9_-]+$/.exec(l);
  const code = m ? m[1] : l;
  return WHISPER_ALIAS[code] ?? code;
};
/** Códigos BCP 47 que o Whisper conhece por outro nome. */
const WHISPER_ALIAS: Record<string, string> = { nb: "no", fil: "tl" };

/** Destino padrão do `--srt`: ao lado, com `.captions.json` no lugar da extensão (nunca o próprio arquivo). */
export const srtDest = (file: string) => file.replace(/\.[^.\\/]*$/, "") + ".captions.json";

export const isWhisperModel = (m: string): m is WhisperModelName => (WHISPER_MODELS as readonly string[]).includes(m);

/** Blocos de um .srt em palavras com tempo proporcional ao tamanho (para o destaque palavra a palavra). Bloco vazio não vira palavra. */
export const srtWords = (blocks: { text: string; startMs: number; endMs: number }[]): CaptionItem[] => {
  const out: CaptionItem[] = [];
  for (const c of blocks) {
    const words = c.text.split(/\s+/).filter(Boolean);
    if (!words.length) continue;
    const total = words.reduce((n, w) => n + w.length + 1, 0);
    let t = c.startMs;
    for (const w of words) {
      const d = ((w.length + 1) / total) * (c.endMs - c.startMs);
      out.push({ text: ` ${w}`, startMs: Math.round(t), endMs: Math.round(t + d), timestampMs: Math.round(t + d / 2), confidence: null });
      t += d;
    }
  }
  return out;
};
