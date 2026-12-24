// Voz padrão por idioma (Piper e Kokoro). Puro, para o teste; scripts/voice.ts usa.
import { langId } from "./env.ts";

export const PIPER_VOICES: Record<string, string> = {
  pt: "pt_BR-faber-medium",
  "pt-br": "pt_BR-faber-medium",
  "pt-pt": "pt_PT-tugão-medium",
  "pt-ao": "pt_PT-tugão-medium",
  en: "en_US-lessac-medium",
  "en-us": "en_US-lessac-medium",
  "en-gb": "en_GB-alan-medium",
  es: "es_ES-davefx-medium",
  fr: "fr_FR-siwis-medium",
  it: "it_IT-paola-medium",
  de: "de_DE-thorsten-medium",
};

// Kokoro: voz e código de idioma por língua (pt-PT e pt-AO caem na voz brasileira; para eles o Piper soa mais certo)
export const KOKORO: Record<string, [voice: string, lang: string]> = {
  pt: ["pf_dora", "pt-br"], en: ["af_heart", "en-us"], "en-gb": ["bf_emma", "en-gb"], es: ["ef_dora", "es"], fr: ["ff_siwis", "fr-fr"], it: ["if_sara", "it"],
};

/** Entrada do idioma (`pt-BR`, depois `pt`); sem nenhuma, a de `en` com `fallback: true` (quem chama avisa). */
export const voiceOf = <T>(table: Record<string, T>, lang: string): { value: T; fallback: boolean } => {
  const id = langId(lang);
  const hit = table[id] ?? table[id.split("-")[0]];
  return hit !== undefined ? { value: hit, fallback: false } : { value: table.en, fallback: true };
};
