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

type License = { kind?: string; name?: string; license?: string; url?: string };
const KIND: Record<string, string> = { font: "Fonte tipográfica", "voice-engine": "Motor de voz", voice: "Voz", music: "Trilha", sfx: "Efeitos", image: "Imagem" };

/** A licença de voz da receita se aplica: há fala, o motor tem o nome do provider e a voz começa pelo voiceId. */
const voiceApplies = (job: Job, l: License): boolean => {
  const p = job.voice.provider;
  if (p === "none" || !job.scenes.some((s) => s.voice)) return false;
  const name = (l.name ?? "").toLowerCase();
  if (l.kind === "voice-engine") return name.includes(p);
  // voiceId simples ("pm_alex") ou por idioma ("pt-BR=pm_alex,en=am_adam"): vale se alguma das vozes casar
  const ids = (job.voice.voiceId ?? "").split(",").map((x) => x.split("=").pop()!.trim().toLowerCase()).filter(Boolean);
  return ids.some((id) => name.startsWith(id));
};

/**
 * Base do CREDITOS.md a partir do recipe.json (licenças da receita: fonte, voz…) e do próprio job (trilha gerada,
 * pack de efeitos do motor). Só quando o job veio de receita: sem recipe.json, null.
 */
export const recipeCredits = (job: Job, recipeJson: string | null): string | null => {
  if (!recipeJson) return null;
  let licenses: License[] = [];
  try {
    const r = JSON.parse(recipeJson) as { licenses?: License[] };
    licenses = Array.isArray(r.licenses) ? r.licenses : [];
  } catch { return null; }
  const lines = licenses
    .filter((l) => l && (l.name || l.license))
    // licenças de voz da receita só valem se o job fala com aquele motor e aquela voz
    .filter((l) => (l.kind !== "voice" && l.kind !== "voice-engine") || voiceApplies(job, l))
    .map((l) => `- **${KIND[l.kind ?? ""] ?? l.kind ?? "Licença"}**: ${[l.name, l.license, l.url].filter(Boolean).join(", ")}.`);
  if (job.music.mode === "generate") lines.push(`- **Trilha**: própria, gerada por código do motor${job.music.mood ? ` (mood \`${job.music.mood}\`)` : ""}, sem licença de terceiros.`);
  if (job.sfx.enabled && job.sfx.pack === "_lib/sfx") lines.push("- **Efeitos**: pack próprio do motor.");
  return lines.length ? lines.join("\n") + "\n" : null;
};

/** Texto do CREDITOS.md, ou null se não há crédito a dar. */
export const buildCredits = (job: Job, read: ReadText, slug?: string): string | null => {
  const parts: string[] = [];
  const base = recipeCredits(job, read("recipe.json"));
  if (base) parts.push(base);
  // fontes dos fatos (publish.sources): o render regrava o CREDITOS.md, então elas vêm do job, não de edição à mão
  if (job.publish?.sources?.length) parts.push(`- **Fontes dos fatos**:\n${job.publish.sources.map((x) => `  - ${x}`).join("\n")}\n`);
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

/** Crédito de um arquivo baixado do banco (`media get`), gravado ao lado dele. */
export type StockCredit = { file: string; source: string; id: string; author: string; authorUrl?: string; page: string; license: string; date: string };
const STOCK_LABEL: Record<string, string> = { pixabay: "Pixabay", unsplash: "Unsplash", pexels: "Pexels", openverse: "Openverse" };
export const stockLabel = (source: string) => STOCK_LABEL[source] ?? source;
/**
 * Entrada do credits.json e linha do CREDITS.md. `file` é só o nome do arquivo (a pasta é a do crédito): o caminho
 * absoluto expunha a pasta da máquina (`C:\Users\...\clientes\...`) no CREDITOS.md entregue ao cliente.
 * Baixar de novo o mesmo nome troca a entrada (no json e a linha do md) em vez de repetir.
 */
export const stockCredit = (list: StockCredit[], c: Omit<StockCredit, "file"> & { path: string }, type: "photo" | "video", md = "") => {
  const { path, ...rest } = c;
  const entry: StockCredit = { file: baseOf(norm(path)), ...rest };
  const label = stockLabel(c.source);
  const line = `- ${entry.file}: ${type === "video" ? "Vídeo" : "Foto"} de ${c.author} no ${label} (${c.page}) · ${c.license}\n`;
  return { list: [...list.filter((x) => x.file !== entry.file), entry], line, md: withCreditLine(md, entry.file, line) };
};

/** CREDITS.md com a linha de `file` trocada (ou acrescentada); o resto (outras linhas, títulos, linhas em branco) fica. */
export const withCreditLine = (md: string, file: string, line: string) => {
  const kept = md.replace(/\n+$/, "").split("\n").filter((l, i, a) => !l.startsWith(`- ${file}: `) && !(a.length === 1 && l === ""));
  return [...kept, line.trimEnd()].join("\n") + "\n";
};

