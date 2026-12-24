// Termo e nome de arquivo de uma busca do `pnpm media search` (puro, com teste).
import { fnv1a } from "../../src/core/timeline.ts";

/** Termo da busca: `--q` ou as palavras soltas; vazio vira null (o comando para com a dica). */
export const searchQuery = (q: string | undefined, words: string[]): string | null => {
  const t = (q ?? words.join(" ")).trim();
  return t ? t : null;
};

/**
 * Pedaço do nome dos arquivos da busca (`out/_search/<tipo>-<slug>.json` e miniaturas).
 * Acento sai sem perder a letra ("açaí" -> "acai"); termo sem letra latina ("咖啡") ganha um hash,
 * para duas buscas diferentes não gravarem no mesmo arquivo (o `get` procura o item nesses arquivos).
 */
export const querySlug = (q: string) => {
  const s = q.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40).replace(/-+$/, "");
  return s || `q-${fnv1a(q.trim()).toString(16)}`;
};
