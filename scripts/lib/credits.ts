// CREDITOS.md da entrega: junta os créditos do material de terceiros e da trilha. Puro: a leitura do disco é injetada.
import type { Job } from "../../src/core/schema.ts";

/** Lê um arquivo de texto relativo à pasta do job; null se não existe. */
export type ReadText = (rel: string) => string | null;

const dirOf = (p: string) => (p.includes("/") ? p.slice(0, p.lastIndexOf("/")) : ".");
const baseOf = (p: string) => p.slice(p.lastIndexOf("/") + 1);
const norm = (p: string) => p.replace(/\\/g, "/").replace(/^\.\//, "");

/** Arquivo de trilha do job (modo file), com barras normais; null se o job não usa arquivo. */
export const musicTrack = (job: Job): string | null => (job.music.mode === "file" && job.music.file && !/^(https?:|data:)/.test(job.music.file) ? norm(job.music.file) : null);

/** A trilha em arquivo tem crédito: `music.credit` no job, ou entrada no credits.json / CREDITS.md da pasta dela. */
export const musicCredited = (job: Job, read: ReadText): boolean => {
  const f = musicTrack(job);
  if (!f || job.music.credit) return true;
  const dir = dirOf(f);
  const json = read(`${dir}/credits.json`);
  if (json) {
    try {
      const list = JSON.parse(json) as { file?: string }[];
      if (Array.isArray(list) && list.some((x) => x?.file === baseOf(f))) return true;
    } catch { /* credits.json inválido: tenta o .md */ }
  }
  return (read(`${dir}/CREDITS.md`) ?? "").includes(baseOf(f));
};

/** Texto do CREDITOS.md, ou null se não há crédito a dar. */
export const buildCredits = (job: Job, read: ReadText): string | null => {
  const parts: string[] = [];
  const f = musicTrack(job);
  if (f && job.music.credit) parts.push(`- Trilha (\`${baseOf(f)}\`): ${job.music.credit.trim()}\n`);
  const dirs = ["audio", "stock", ...(f ? [dirOf(f)] : [])];
  for (const d of [...new Set(dirs)]) {
    const md = read(`${d}/CREDITS.md`);
    if (md?.trim()) parts.push(md);
  }
  return parts.length ? parts.join("\n\n") : null;
};
