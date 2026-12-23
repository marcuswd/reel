// Escolhas de arquivo de fonte do `brand font` (puras, com teste).

/** .woff do peso mais forte para o contorno do título 3D (só no heading; sem o arquivo no pacote, nada). */
export const outlinesFile = (id: string, role: string, weights: string[], exists: (name: string) => boolean): string | undefined => {
  if (role !== "heading") return undefined;
  const w = [...weights].sort((a, b) => Number(b) - Number(a))[0];
  const name = `${id}-latin-${w}-normal.woff`;
  return w && exists(name) ? name : undefined;
};
