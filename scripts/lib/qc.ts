// Revisão automática do vídeo renderizado (pnpm video qc / fim do render). Leitura da saída do ffmpeg é pura.
export type Span = { start: number; end: number };
/** Trecho "preto" com o brilho máximo de um quadro do meio (signalstats YMAX, 0 a 255): texto claro sobre fundo escuro não é tela preta. */
export type BlackSpan = Span & { ymax?: number };
/** Acima disso há conteúdo visível no quadro (texto, logo), não é tela preta. */
export const CONTENT_YMAX = 100;
export type QcInput = {
  /** duração, tamanho e se há áudio (ffprobe) */
  probe: { duration: number; width: number; height: number; audio: boolean };
  /** continuous: há trilha ou locução (só então silêncio e loudness contam; efeitos soltos têm pausas naturais) */
  expect: { duration: number; width: number; height: number; audio: boolean; continuous?: boolean };
  black: BlackSpan[];
  frozen: Span[];
  silent: Span[];
  /** loudness integrada (LUFS), se houver áudio */
  lufs?: number;
  /** janelas de entrada das cenas (s): transição + entrada do conteúdo; escuro com conteúdo dentro delas é esperado */
  entrances?: Span[];
  /** cenas do plano (s), para dizer onde cai o aviso: número como na folha de contato (índice + 1) */
  scenes?: SceneSpan[];
};
export type SceneSpan = Span & { id: string; type: string };
/**
 * Lado do mp4 com a escala do render: o Remotion (h264) desce o lado até `round(lado * escala)` ser par.
 * 1350 a 0,5 sai 674, não 675 (rascunho 4:5). Mesma conta de validateEvenDimensionsWithCodec do @remotion/renderer.
 */
export const renderSide = (side: number, scale: number) => {
  let n = side;
  while (Math.round(n * scale) % 2 !== 0) n--;
  return Math.round(n * scale);
};
/** Cenas do plano em segundos. */
export const sceneSpans = (scenes: { id: string; start: number; frames: number; scene: { type: string } }[], fps: number): SceneSpan[] =>
  scenes.map((p) => ({ id: p.id, type: p.scene.type, start: p.start / fps, end: (p.start + p.frames) / fps }));
/** Cena no meio do trecho (as transições se sobrepõem; o meio evita pegar a vizinha). Com cenas sobrepostas, a que começou depois. */
export const sceneAt = (b: Span, scenes: SceneSpan[], total: number) => {
  const mid = (b.start + Math.min(b.end, total)) / 2;
  let hit: { n: number; s: SceneSpan } | undefined;
  scenes.forEach((s, i) => { if (mid >= s.start && mid < s.end) hit = { n: i + 1, s }; });
  return hit;
};

/** Folga depois do fim da transição em que o conteúdo da cena ainda está entrando (s). */
export const ENTRANCE_TAIL = 1.2;
/** Preto no começo ou no fim até este tanto (s) é a entrada da primeira cena ou a saída da última. */
export const EDGE_BLACK = 2;
/** Janelas de entrada a partir do plano (frames globais de início e de pouso de cada cena, exceto a primeira). */
export const entranceWindows = (scenes: { index: number; start: number; land: number }[], fps: number): Span[] =>
  scenes.filter((p) => p.index > 0).map((p) => ({ start: Math.max(0, p.start / fps - 0.1), end: p.land / fps + ENTRANCE_TAIL }));
const inside = (b: Span, w: Span[], total: number) => w.some((x) => b.start >= x.start && Math.min(b.end, total) <= x.end);

const spans = (text: string, startKey: string, endKey: string): Span[] => {
  const out: Span[] = [];
  let start: number | null = null;
  for (const m of text.matchAll(new RegExp(`(${startKey}|${endKey})[:=]\\s*(-?[\\d.]+(?:[eE][-+]?\\d+)?)`, "g"))) {
    const v = Number(m[2]);
    if (m[1] === startKey) start = v;
    else if (start !== null) { out.push({ start, end: v }); start = null; }
  }
  if (start !== null) out.push({ start, end: Infinity });
  return out;
};
/** blackdetect: "black_start:1.2 black_end:2.0" */
export const parseBlack = (stderr: string) => spans(stderr, "black_start", "black_end");
/** freezedetect: "lavfi.freezedetect.freeze_start: 3.1" … "freeze_end: 6" */
export const parseFrozen = (stderr: string) => spans(stderr, "freeze_start", "freeze_end");
/** silencedetect: "silence_start: 1.5" … "silence_end: 4 | silence_duration: 2.5" (perto de 0 o ffmpeg escreve "2.08333e-05") */
export const parseSilence = (stderr: string) => spans(stderr, "silence_start", "silence_end");
/** ebur128: último "I: -14.3 LUFS" (o resumo) */
export const parseLufs = (stderr: string) => {
  const all = [...stderr.matchAll(/I:\s+(-?[\d.]+) LUFS/g)];
  return all.length ? Number(all.at(-1)![1]) : undefined;
};

const fmt = (s: number) => `${s.toFixed(1)} s`;
const span = (s: Span, total: number) => `${fmt(s.start)} a ${fmt(Math.min(s.end, total))}`;

/** Problemas (bloqueiam a entrega) e avisos (vale olhar). */
export const review = (q: QcInput) => {
  const problems: string[] = [];
  const warnings: string[] = [];
  const { probe, expect } = q;
  if (probe.width !== expect.width || probe.height !== expect.height) problems.push(`resolução ${probe.width}x${probe.height}, esperada ${expect.width}x${expect.height}`);
  if (Math.abs(probe.duration - expect.duration) > 0.25) problems.push(`duração ${fmt(probe.duration)}, esperada ${fmt(expect.duration)}`);
  if (expect.audio && !probe.audio) problems.push("sem trilha de áudio");
  // preto: tolera o fade do início e do fim, desde que curto (vídeo todo preto ou abertura de 8 s preta é problema)
  for (const b of q.black) {
    const edge = b.start <= 0.3 || Math.min(b.end, probe.duration) >= probe.duration - 0.3;
    if (edge && Math.min(b.end, probe.duration) - b.start <= EDGE_BLACK) continue;
    // fundo escuro com texto ou logo: não é preto, mas o quadro está quase vazio
    // ...e se o trecho cabe na entrada de uma cena (fade pelo preto, texto aparecendo), é a própria entrada
    if (b.ymax !== undefined && b.ymax >= CONTENT_YMAX) {
      if (!inside(b, q.entrances ?? [], probe.duration)) {
        const at = sceneAt(b, q.scenes ?? [], probe.duration);
        const where = at ? ` (cena ${at.n} '${at.s.id}', ${at.s.type}; se não for intencional, dê título ou fundo com mídia)` : "";
        warnings.push(`quadro escuro e quase vazio de ${span(b, probe.duration)}${where}`);
      }
    } else problems.push(`tela preta de ${span(b, probe.duration)}`);
  }
  // quadro parado por muito tempo = cara de slideshow ou mídia que não carregou
  for (const f of q.frozen) warnings.push(`imagem parada de ${span(f, probe.duration)} (${fmt(Math.min(f.end, probe.duration) - f.start)})`);
  if (expect.continuous) {
    for (const s of q.silent) if (Math.min(s.end, probe.duration) - s.start >= 2) warnings.push(`silêncio de ${span(s, probe.duration)}`);
    if (q.lufs !== undefined && (q.lufs > -13 || q.lufs < -17)) warnings.push(`loudness ${q.lufs} LUFS (alvo -14 a -16)`);
  }
  return { problems, warnings };
};

/** Quatro pontos para extrair quadros (início, dois meios, fim). */
/** signalstats: último "lavfi.signalstats.YMAX=235" */
export const parseYmax = (stderr: string) => {
  const all = [...stderr.matchAll(/signalstats\.YMAX=(\d+(?:\.\d+)?)/g)];
  return all.length ? Number(all.at(-1)![1]) : undefined;
};

export const samplePoints = (duration: number) => [0.1, 0.37, 0.63, 0.9].map((f) => Number((duration * f).toFixed(2)));
