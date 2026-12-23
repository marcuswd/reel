// PUBLICAR.md da entrega: título, descrição pronta para colar, hashtags e checklist por plataforma. Puro.
// Texto de plataforma muda com o tempo: o checklist é genérico, sem nomes de botão nem limites, numa tabela só.
import type { FormatKey, Job } from "../../src/core/schema.ts";

export type PublishInput = {
  job: Job;
  /** formatos entregues nesta rodada */
  formats: FormatKey[];
  /** o job veio de receita (recipe.json): fontes dos fatos são obrigatórias */
  recipe: boolean;
  /** há locução sintética neste idioma */
  voiced: boolean;
  /** a entrega tem CREDITOS.md */
  credits: boolean;
  /** a entrega tem legenda em arquivo (.srt/.vtt) */
  subtitles: boolean;
  /** chaves `_publish.*` sem tradução neste idioma (saem no idioma original) */
  untranslated?: string[];
};

/** Frases fixas da descrição, no idioma do vídeo (cai no inglês fora destes). */
const PHRASES: Record<string, { voice: (engine: string) => string; sources: string; music: string }> = {
  pt: { voice: (e) => `Narração em voz sintética (${e}, gerada por computador).`, sources: "Fontes", music: "Trilha e efeitos sonoros produzidos por código." },
  en: { voice: (e) => `Narrated with a synthetic voice (${e}, computer-generated).`, sources: "Sources", music: "Music and sound effects produced by code." },
  es: { voice: (e) => `Narración con voz sintética (${e}, generada por computadora).`, sources: "Fuentes", music: "Música y efectos de sonido producidos por código." },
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
  if (i.untranslated?.length) pending.push(`tradução de ${i.untranslated.map((k) => `\`${k}\``).join(", ")} (i18n/${job.lang}.json): saem no idioma original`);
  const lines: string[] = ["# Publicar", ""];
  if (pending.length) lines.push("## Pendências", "", "Preencha no job e renderize de novo (nada daqui vai para a plataforma):", "", ...pending.map((x) => `- ${x}`), "");

  lines.push("## Título", "", p.title?.trim() || job.title?.trim() || "", "");

  const desc: string[] = [];
  if (p.description?.trim()) desc.push(p.description.trim(), "");
  if (i.voiced && job.voice.provider !== "none") desc.push(ph.voice(ENGINE[job.voice.provider] ?? job.voice.provider));
  if (p.sources?.length) desc.push(`${ph.sources}: ${p.sources.join(" · ")}`);
  if (job.music.mode === "file" && job.music.credit) desc.push(job.music.credit.trim());
  if (job.music.mode === "generate" && (!job.sfx.enabled || job.sfx.pack === "_lib/sfx")) desc.push(ph.music);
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
  if (i.credits) check.push("Conferir o CREDITOS.md; atribuição exigida pela licença (CC BY, por exemplo) vai também na descrição.");
  if (i.subtitles && platforms.some((x) => x.startsWith("YouTube"))) check.push("YouTube: enviar o .srt como legenda.");
  check.push("Usar o `-thumb.png` como capa onde a plataforma aceitar.");
  lines.push(...check.map((c) => `- [ ] ${c}`), "");
  return lines.join("\n");
};

/** Nome do arquivo por idioma: o idioma original do job (`mainLang`) fica com PUBLICAR.md. */
export const publishFile = (mainLang: string, lang: string, id: (l: string) => string) => (lang === mainLang ? "PUBLICAR.md" : `PUBLICAR-${id(lang)}.md`);
