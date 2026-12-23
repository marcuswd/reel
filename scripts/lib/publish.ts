// PUBLICAR.md da entrega: título, descrição pronta para colar, hashtags e checklist por plataforma. Puro.
// Texto de plataforma muda com o tempo: o checklist é genérico, sem nomes de botão nem limites, numa tabela só.
import type { FormatKey, Job } from "../../src/core/schema.ts";
import { stripMarks } from "../../src/core/timeline.ts";

export type PublishInput = {
  job: Job;
  /** formatos entregues nesta rodada */
  formats: FormatKey[];
  /** o job veio de receita (recipe.json): fontes dos fatos são obrigatórias */
  recipe: boolean;
  /** há locução sintética neste idioma */
  voiced: boolean;
  /** a entrega tem CREDITOS.md; string = nome do arquivo (ex.: `CREDITOS-promo.md` com --dest) */
  credits: boolean | string;
  /** a entrega tem legenda em arquivo (.srt/.vtt) */
  subtitles: boolean;
  /** chaves `_publish.*` (e `<id>.chapter` no 16:9) sem tradução neste idioma (saem no idioma original) */
  untranslated?: string[];
  /** capítulos (cenas com `chapter`) e onde começam no 16:9, em segundos */
  chapters?: Chapter[];
  /** duração do 16:9 em segundos (confere o último capítulo) */
  total?: number;
};

export type Chapter = { title: string; seconds: number };

/** Frases fixas da descrição, no idioma do vídeo (cai no inglês fora destes). */
const PHRASES: Record<string, { voice: (engine: string) => string; sources: string; music: string; musicOnly: string; chapters: string; intro: string }> = {
  pt: { voice: (e) => `Narração em voz sintética (${e}, gerada por computador).`, sources: "Fontes", music: "Trilha e efeitos sonoros produzidos por código.", musicOnly: "Trilha produzida por código.", chapters: "Capítulos", intro: "Abertura" },
  en: { voice: (e) => `Narrated with a synthetic voice (${e}, computer-generated).`, sources: "Sources", music: "Music and sound effects produced by code.", musicOnly: "Music produced by code.", chapters: "Chapters", intro: "Intro" },
  es: { voice: (e) => `Narración con voz sintética (${e}, generada por computadora).`, sources: "Fuentes", music: "Música y efectos de sonido producidos por código.", musicOnly: "Música producida por código.", chapters: "Capítulos", intro: "Introducción" },
};

/** 0:00, 4:05, 1:02:03 (o formato de marcação de tempo que o YouTube lê na descrição). */
export const timestamp = (seconds: number) => {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}` : `${m}:${String(r).padStart(2, "0")}`;
};

/** Mínimos do YouTube para os capítulos aparecerem: 3 ou mais, o primeiro em 0:00, 10 s ou mais cada. */
export const CHAPTER_MIN = { count: 3, seconds: 10 } as const;

/**
 * Linhas de capítulo para a descrição: a primeira sempre em 0:00 (se o vídeo não abre com capítulo, entra a
 * `intro`), em ordem, e o que falta para o YouTube aceitar (`problems`).
 */
export const chapterLines = (chapters: Chapter[], intro: string, total?: number) => {
  const list = [...chapters].sort((a, b) => a.seconds - b.seconds).map((c) => ({ title: stripMarks(c.title).trim(), seconds: Math.floor(c.seconds) }));
  if (!list.length) return { lines: [] as string[], problems: [] as string[] };
  if (list[0].seconds >= 1) list.unshift({ title: intro, seconds: 0 });
  list[0].seconds = 0;
  const problems: string[] = [];
  if (list.length < CHAPTER_MIN.count) problems.push(`capítulos: o YouTube pede ${CHAPTER_MIN.count} ou mais (há ${list.length})`);
  const short = list.filter((c, i) => (i + 1 < list.length ? list[i + 1].seconds : total ?? Infinity) - c.seconds < CHAPTER_MIN.seconds).map((c) => `"${c.title}"`);
  if (short.length) problems.push(`capítulos com menos de ${CHAPTER_MIN.seconds} s (o YouTube não mostra os capítulos): ${short.join(", ")}`);
  return { lines: list.map((c) => `${timestamp(c.seconds)} ${c.title}`), problems };
};
const ENGINE: Record<string, string> = { kokoro: "Kokoro", piper: "Piper", openai: "OpenAI", elevenlabs: "ElevenLabs" };

/** Plataformas por formato (entregues juntos viram uma lista só, sem repetição). */
const PLATFORMS: Record<FormatKey, string[]> = {
  "9:16": ["YouTube Shorts", "TikTok", "Instagram Reels"],
  "16:9": ["YouTube"],
  "1:1": ["Instagram (feed)"],
  "4:5": ["Instagram (feed)"],
};

/** Hashtags em minúsculas, com #, sem espaço nem repetição. */
export const normalizeHashtags = (tags: string[]) => {
  const out: string[] = [];
  for (const t of tags) {
    const h = `#${t.trim().replace(/^#+/, "").replace(/\s+/g, "").toLowerCase()}`;
    if (h.length > 1 && !out.includes(h)) out.push(h);
  }
  return out;
};

/** O que ainda falta preencher em `publish` (vazio = pronto). */
export const publishPending = (job: Job, recipe: boolean): string[] => {
  const p = job.publish;
  const out: string[] = [];
  if (!p?.title?.trim() && !job.title?.trim()) out.push("título (`publish.title` ou `title` no job)");
  if (!p?.description?.trim()) out.push("descrição (`publish.description`)");
  if (recipe && !p?.sources?.length) out.push("fontes dos fatos (`publish.sources`)");
  if (!p?.hashtags?.length) out.push("hashtags (`publish.hashtags`)");
  return out;
};

/** Gera o PUBLICAR.md quando o job tem `publish` ou veio de receita; senão null. */
export const buildPublish = (i: PublishInput): string | null => {
  const { job } = i;
  if (!job.publish && !i.recipe) return null;
  const p = job.publish ?? {};
  const ph = PHRASES[job.lang.slice(0, 2).toLowerCase()] ?? PHRASES.en;
  const pending = publishPending(job, i.recipe);
  const long = i.formats.includes("16:9");
  const ch = long ? chapterLines(i.chapters ?? [], ph.intro, i.total) : { lines: [], problems: [] };
  pending.push(...ch.problems);
  if (i.untranslated?.length) pending.push(`tradução de ${i.untranslated.map((k) => `\`${k}\``).join(", ")} (i18n/${job.lang}.json): saem no idioma original`);
  const lines: string[] = ["# Publicar", ""];
  if (pending.length) lines.push("## Pendências", "", "Preencha no job e renderize de novo (nada daqui vai para a plataforma):", "", ...pending.map((x) => `- ${x}`), "");

  lines.push("## Título", "", p.title?.trim() || job.title?.trim() || "", "");

  const desc: string[] = [];
  if (p.description?.trim()) desc.push(p.description.trim(), "");
  if (i.voiced && job.voice.provider !== "none") desc.push(ph.voice(ENGINE[job.voice.provider] ?? job.voice.provider));
  if (p.sources?.length) desc.push(`${ph.sources}: ${p.sources.join(" · ")}`);
  if (job.music.mode === "file" && job.music.credit) desc.push(job.music.credit.trim());
  // efeitos de pack próprio (de terceiros) não são "produzidos por código": aí a frase sai inteira só sem efeitos
  if (job.music.mode === "generate" && !job.sfx.enabled) desc.push(ph.musicOnly);
  else if (job.music.mode === "generate" && job.sfx.pack === "_lib/sfx") desc.push(ph.music);
  // capítulos (YouTube 16:9): marcações de tempo na descrição
  if (ch.lines.length) desc.push(...(desc.length ? [""] : []), `${ph.chapters}:`, ...ch.lines);
  while (desc.length && desc[desc.length - 1] === "") desc.pop();
  lines.push("## Descrição", "", ...desc, "");

  const tags = normalizeHashtags(p.hashtags ?? []);
  lines.push("## Hashtags", "", tags.join(" "), "");

  const platforms = [...new Set(i.formats.flatMap((f) => PLATFORMS[f]))];
  lines.push("## Antes de postar", "");
  lines.push(`Plataformas destes formatos (${i.formats.join(", ")}): ${platforms.join(", ")}.`, "");
  const check: string[] = [];
  if (i.voiced) check.push("Marcar o rótulo de conteúdo gerado ou alterado por IA onde a plataforma pedir (a narração é sintética).");
  if (p.sources?.length || i.recipe) check.push("Conferir os fatos contra as fontes listadas.");
  if (i.credits) check.push(`Conferir o ${typeof i.credits === "string" ? i.credits : "CREDITOS.md"}; atribuição exigida pela licença (CC BY, por exemplo) vai também na descrição.`);
  if (i.subtitles && platforms.some((x) => x.startsWith("YouTube"))) check.push("YouTube: enviar o .srt como legenda.");
  check.push("Usar o `-thumb.png` como capa onde a plataforma aceitar.");
  lines.push(...check.map((c) => `- [ ] ${c}`), "");
  return lines.join("\n");
};

/**
 * Nome do arquivo por idioma: o idioma original do job (`mainLang`) fica com PUBLICAR.md. Com `slug` (entrega em
 * `--dest`, pasta que outros jobs podem dividir), o slug entra no nome: `PUBLICAR-<slug>.md`, `PUBLICAR-<slug>-en.md`.
 */
export const publishFile = (mainLang: string, lang: string, id: (l: string) => string, slug?: string) =>
  ["PUBLICAR", slug, lang === mainLang ? undefined : id(lang)].filter(Boolean).join("-") + ".md";

/** CREDITOS.md da entrega; com `slug` (entrega em `--dest`), `CREDITOS-<slug>.md`. */
export const creditsFile = (slug?: string) => (slug ? `CREDITOS-${slug}.md` : "CREDITOS.md");
