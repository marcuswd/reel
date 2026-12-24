// Traduções desatualizadas: o original mudou depois da tradução (puro, com teste).
// `i18n/<lang>.source.json` guarda, por chave, o original que a tradução de `i18n/<lang>.json` traduz.
// Ele só avança numa chave quando ela é traduzida agora, aceita (`--accept`) ou ainda não tem registro.

type Dict = Record<string, string>;
const filled = (v: string | undefined) => !!v && !!v.trim();

/** Chaves com tradução cujo original registrado é diferente do atual (ex.: título editado, item de lista reordenado). */
export const staleKeys = (src: Dict, source: Dict | null, dict: Dict | null) =>
  !source || !dict ? [] : Object.keys(src).filter((k) => filled(dict[k]) && k in source && source[k] !== src[k]);

/**
 * Novo `<lang>.source.json`: o original atual nas chaves em dia, traduzidas agora (`fresh`) ou aceitas;
 * nas desatualizadas que ficaram como estavam, o original antigo (o aviso continua até alguém resolver).
 */
export const nextSource = (src: Dict, source: Dict | null, stale: string[], fresh: Iterable<string>) => {
  const keep = new Set(stale);
  for (const k of fresh) keep.delete(k);
  return Object.fromEntries(Object.keys(src).map((k) => [k, keep.has(k) && source && k in source ? source[k] : src[k]]));
};

/** Resultado do `--auto` aplicado em `dict`: só texto não vazio das chaves pedidas entra; devolve as que foram traduzidas agora. */
export const applyAuto = (dict: Dict, todo: string[], done: Record<string, unknown>) => {
  const fresh = new Set<string>();
  for (const k of todo) {
    const v = done[k];
    if (typeof v === "string" && v.trim()) { dict[k] = v; fresh.add(k); }
  }
  return fresh;
};

/**
 * `source.json` do `--accept`: como o `--accept` não regrava o `<lang>.json`, a tradução de uma chave que saiu do job
 * continua lá; o registro dela fica, para acusar se a chave voltar com outro texto (outro item no mesmo índice).
 */
export const acceptedSource = (src: Dict, source: Dict | null, stale: string[], keys: string[]) => ({ ...(source ?? {}), ...nextSource(src, source, stale, keys) });

/** `--accept` sem chaves aceita todas as desatualizadas; com chaves, só essas (chave que não está desatualizada é erro). */
export const acceptKeys = (stale: string[], asked: string[]): { keys: string[]; bad: string[] } => {
  if (!asked.length) return { keys: stale, bad: [] };
  const set = new Set(stale);
  return { keys: asked.filter((k) => set.has(k)), bad: asked.filter((k) => !set.has(k)) };
};

/** Linha de aviso (check e build). */
export const staleWarning = (lang: string, keys: string[]) =>
  `${lang}: ${keys.length} tradução(ões) de um original que mudou depois, o vídeo sai com o texto antigo: ${keys.slice(0, 6).join(", ")}${keys.length > 6 ? ", …" : ""} (retraduza com pnpm video translate <pasta> --to ${lang} --auto, ou corrija i18n/${lang}.json e rode --accept)`;
