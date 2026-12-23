// CREDITOS.md da entrega: junta os créditos do material de terceiros e da trilha. Puro: a leitura do disco é injetada.
import type { Job } from "../../src/core/schema.ts";

/** Lê um arquivo de texto relativo à pasta do job; null se não existe. */
export type ReadText = (rel: string) => string | null;

const dirOf = (p: string) => (p.includes("/") ? p.slice(0, p.lastIndexOf("/")) : ".");
const baseOf = (p: string) => p.slice(p.lastIndexOf("/") + 1);
const norm = (p: string) => p.replace(/\\/g, "/").replace(/^\.\//, "");

const isUrl = (p: string) => /^(https?:|data:|blob:)/.test(p);

/**
 * Arquivo de trilha do job (modo file), relativo à pasta do job e com barras normais; null se o job não usa arquivo
 * local. `slug`: o job já relocado (props do render) cita o material como "<slug>/…"; o prefixo sai aqui.
 */
export const musicTrack = (job: Job, slug?: string): string | null => {
  const file = job.music.mode === "file" ? job.music.file : undefined;
  if (!file || isUrl(file)) return null;
  const f = norm(file);
  return slug && f.startsWith(`${slug}/`) ? norm(f.slice(slug.length + 1)) : f;
};

/** O nome do arquivo aparece como nome inteiro no texto (não como pedaço de outro nome). */
const mentions = (text: string, name: string) =>
  new RegExp(`(^|[\\s\`'"/(\\[*])${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[\\s\`'"):,;.!?*\\]])`, "m").test(text);

/** A trilha em arquivo tem crédito: `music.credit` no job, ou entrada no credits.json / CREDITS.md da pasta dela. */
export const musicCredited = (job: Job, read: ReadText, slug?: string): boolean => {
  const f = musicTrack(job, slug);
  if (!f || job.music.credit) return true;
  const dir = dirOf(f);
  const json = read(`${dir}/credits.json`);
  if (json) {
    try {
      const list = JSON.parse(json) as { file?: string }[];
      if (Array.isArray(list) && list.some((x) => x?.file === baseOf(f))) return true;
    } catch { /* credits.json inválido: tenta o .md */ }
  }
  return mentions(read(`${dir}/CREDITS.md`) ?? "", baseOf(f));
};

/** Texto do CREDITOS.md, ou null se não há crédito a dar. */
export const buildCredits = (job: Job, read: ReadText, slug?: string): string | null => {
  const parts: string[] = [];
  const f = musicTrack(job, slug);
  const file = job.music.mode === "file" ? job.music.file : undefined;
  // crédito vale também para trilha por URL
  if (file && job.music.credit) {
    const name = file.startsWith("data:") ? "" : baseOf(norm(file).split(/[?#]/)[0]);
    parts.push(`- Trilha${name ? ` (\`${name}\`)` : ""}: ${job.music.credit.trim()}\n`);
  }
  const dirs = ["audio", "stock", ...(f ? [dirOf(f)] : [])];
  for (const d of [...new Set(dirs)]) {
    const md = read(`${d}/CREDITS.md`);
    if (md?.trim()) parts.push(md);
  }
  return parts.length ? parts.join("\n\n") : null;
};
