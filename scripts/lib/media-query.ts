// Termo e nome de arquivo de uma busca do `pnpm media search` (puro, com teste).
import { fnv1a } from "../../src/core/timeline.ts";

/** Termo da busca: `--q` ou as palavras soltas; vazio vira null (o comando para com a dica). */
export const searchQuery = (q: string | undefined, words: string[]): string | null => {
  const t = (q ?? words.join(" ")).trim();
  return t ? t : null;
};

/**
 * Pedaço do nome dos arquivos da busca (`out/_search/<tipo>-<slug>.json` e miniaturas).
 * Termo simples ("acai bowl") fica legível como antes ("acai-bowl"). Quando o nome perde informação (acento,
 * letra não latina, pontuação, corte em 40), ganha o hash do termo: duas buscas diferentes nunca gravam no
 * mesmo arquivo (o `get` procura o item nesses arquivos).
 */
export const querySlug = (q: string) => {
  const term = q.trim().toLowerCase().normalize("NFC").replace(/\s+/g, " ");
  const s = term.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40).replace(/-+$/, "");
  if (s && s.replace(/-/g, " ") === term) return s;
  const h = fnv1a(term).toString(16).padStart(8, "0");
  return s ? `${s}-${h}` : `q-${h}`;
};
