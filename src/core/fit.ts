// Tamanhos que se ajustam ao espaço útil (puro, em px de design: multiplique por u).

/**
 * Corpo dos itens da cena `list`. Em 9:16 cresce até ocupar a largura útil pela linha mais longa e encolhe
 * se a altura não comportar os itens; no horizontal mantém o tamanho fixo de antes. `scale` multiplica no fim.
 */
export const listItemSize = (o: { vertical: boolean; items: string[]; scale?: number; width?: number; height?: number }): number => {
  const scale = o.scale ?? 1;
  if (!o.vertical) return 40 * (o.items.length > 5 ? 0.82 : 1) * scale;
  const width = o.width ?? 920; // 1080 menos as margens laterais da área segura
  const height = o.height ?? 1620; // 1920 menos as margens de cima e de baixo
  const longest = Math.max(1, ...o.items.map((s) => s.replace(/[[\]]/g, "").length));
  // linha: ícone (1,15) + vão (0,55) + texto (~0,55 por caractere em peso 600); folga de 8%
  const byWidth = (width * 0.92) / (1.7 + 0.55 * longest);
  // itens ocupam até 55% da altura útil (o resto é título e respiro): cada linha ~1,25 + vão 0,55
  const byHeight = (height * 0.55) / (o.items.length * 1.8);
  return Math.max(46, Math.min(84, byWidth, byHeight)) * scale;
};
