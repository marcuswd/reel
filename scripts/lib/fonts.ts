// Escolhas de arquivo de fonte do `brand font` (puras, com teste).

/** .woff do peso mais forte para o contorno do título 3D (só no heading; sem o arquivo no pacote, nada). */
export const outlinesFile = (id: string, role: string, weights: string[], exists: (name: string) => boolean): string | undefined => {
  if (role !== "heading") return undefined;
  const w = [...weights].sort((a, b) => Number(b) - Number(a))[0];
  const name = `${id}-latin-${w}-normal.woff`;
  return w && exists(name) ? name : undefined;
};

/**
 * Entrada da fonte depois do `brand font`: troca família, arquivos e contorno e mantém o resto (`scale`,
 * `uppercase` e o que mais a marca tiver). Sem contorno novo, o antigo sai (era de outra família ou peso).
 */
export const fontEntry = (prev: Record<string, unknown> | undefined, family: string, files: Record<string, string>, outlines?: string) => {
  const { outlines: _old, ...rest } = prev ?? {};
  return { ...rest, family, files, ...(outlines && { outlines }) };
};
