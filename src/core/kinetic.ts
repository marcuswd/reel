// Tempo das palavras da cena kinetic (puro): a cena e o `video stills` usam a mesma conta.

export type Seg = { word: string; hl: boolean };
/** "texto com [destaque]" -> palavras marcadas */
export const parseMarks = (text: string): Seg[] => {
  const out: Seg[] = [];
  // texto colado no destaque (sem espaço) fica na mesma palavra, que sai toda destacada:
  // "[vendem]," -> "vendem,"; '"[melhor]"' -> '"melhor"'; "[vende]u" -> "vendeu"
  const re = /([^\s[\]]*)\[([^\]]+)\]([^\s[\]]*)|([^\s[\]]+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m[2] !== undefined) {
      const ws = m[2].trim().split(/\s+/).filter(Boolean);
      if (!ws.length) { if (m[1] || m[3]) out.push({ word: m[1] + m[3], hl: false }); continue; }
      ws[0] = m[1] + ws[0];
      ws[ws.length - 1] += m[3];
      ws.forEach((w) => out.push({ word: w, hl: true }));
    } else out.push({ word: m[4], hl: false });
  }
  return out;
};

/**
 * Quadro LOCAL (relativo ao início da cena) em que cada palavra entra.
 * Uma palavra por tempo da música; se não couber na cena, meio tempo (mínimo 4 quadros).
 */
export const kineticWordFrames = (words: number, o: { landLocal: number; frames: number; fps: number; beat: number }): number[] => {
  const room = o.frames - o.landLocal - o.fps * 0.6;
  const step = Math.max(4, o.beat * words <= room ? o.beat : o.beat / 2);
  return Array.from({ length: words }, (_, i) => Math.round(o.landLocal * 0.5 + i * step));
};

/**
 * Quadros locais para o still do estilo `pop` (uma palavra por vez): o último quadro de cada palavra antes da
 * próxima entrar, e a última já assentada. Palavras que não chegam a aparecer antes do fim da cena ficam de fora.
 */
export const kineticPopStillFrames = (at: number[], o: { frames: number; fps: number; T: number }): number[] => {
  const end = o.frames - o.T - 1; // antes da transição de saída
  const out: number[] = [];
  const SHOWN = 3; // a palavra leva 3 quadros para aparecer (opacidade)
  at.forEach((f, i) => {
    if (f + SHOWN > end) return;
    const next = i + 1 < at.length ? at[i + 1] - 1 : f + Math.round(o.fps * 0.5);
    out.push(Math.max(f + SHOWN, Math.min(next, end)));
  });
  return out;
};
