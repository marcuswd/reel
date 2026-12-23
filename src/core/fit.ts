// Tamanhos que se ajustam ao espaço útil (puro, em px de design: multiplique por u).

/**
 * Corpo dos itens da cena `list`. Em 9:16 cresce até ocupar a largura útil pela linha mais longa e encolhe
 * se a altura não comportar os itens; no horizontal mantém o tamanho fixo de antes. `scale` multiplica no fim.
 * `width`/`height`: área útil em px de design (sem margens, faixa de legenda e `job.safe`); padrão 9:16 limpo.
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
  // piso de 46, salvo quando a altura não comporta (4:5, legendas queimadas): aí a altura manda, até 28
  return Math.max(Math.min(46, Math.max(28, byHeight)), Math.min(84, byWidth, byHeight)) * scale;
};

/** Título da `list` em formato vertical: 112 na altura útil do 9:16, menor quando a altura útil é menor (4:5, legendas). */
export const listTitleBase = (height = 1620) => 112 * Math.min(1, Math.max(0.7, height / 1620));

/**
 * Número da cena `stats`: encolhe para caber numa linha da coluna (texto final formatado, com prefixo e sufixo).
 * Dígitos tabulares e peso 900 dão ~0,62 em por caractere (pontuação e espaço ~0,3); `base` é o tamanho de antes, que vira teto.
 */
export const statValueSize = (text: string, base: number, colWidth: number): number => {
  // ponto, vírgula e espaço são estreitos (~0,3 em); %, +, M e W largos (~0,85); o resto ~0,62 em
  const ems = [...text].reduce((a, ch) => a + (/[.,\s]/.test(ch) ? 0.3 : /[%+MW@]/.test(ch) ? 0.85 : 0.62), 0);
  return Math.min(base, (colWidth * 0.95) / Math.max(0.62, ems));
};

/** Tamanho base do número na cena stats: um item só é o herói do quadro; grades usam o tamanho de sempre. */
export const statBase = (n: number, vertical: boolean, cols: number): number =>
  n === 1 ? (vertical ? 220 : 240) : vertical ? (cols === 1 ? 150 : 110) : n > 3 ? 110 : 140;
