// Validação de um job e da marca sem renderizar (pnpm video check <pasta>). Puro: o acesso ao disco é injetado.
import { brandSchema, jobSchema, propsSchema, type Brand, type Job, type MediaInput } from "../../src/core/schema.ts";
import { planTimeline, sfxCandidates } from "../../src/core/timeline.ts";
import { AA, contrast } from "../../src/core/color.ts";
import { missingGlyphs, type OutlineFont } from "../../src/core/text3d.ts";
import { musicCredited, musicTrack, type ReadText } from "./credits.ts";
import { publishPending } from "./publish.ts";
import { extractStrings } from "./resolve.ts";
import { staleKeys, staleWarning } from "./i18n-stale.ts";

export type Report = { errors: string[]; warnings: string[] };
export type Disk = {
  /** existe um arquivo (ou pasta) neste caminho relativo à pasta do job? */
  job: (rel: string) => boolean;
  /** idem, relativo à pasta da marca */
  brand: (rel: string) => boolean;
  /** idem, na public do motor (_lib/…) */
  engine: (rel: string) => boolean;
  /** traduções do idioma, ou null se o arquivo não existe */
  i18n: (lang: string) => Record<string, string> | null;
  /** `i18n/<lang>.source.json`: original que cada tradução traduz (sem ele, não há como saber se está em dia) */
  i18nSource?: (lang: string) => Record<string, string> | null;
  /** cenas com locução gerada para o idioma */
  voiced: (lang: string) => string[];
  /** texto de um arquivo relativo à pasta do job (créditos); null se não existe */
  read?: ReadText;
  /** fonte de contorno (relativa à pasta da marca) lida, para conferir os glifos do título 3D; null se não lê */
  outlineFont?: (rel: string) => OutlineFont | null;
};

const isUrl = (s: string) => /^(https?:|data:|blob:)/.test(s);
const issues = (e: { issues: { path: PropertyKey[]; message: string }[] }, prefix: string) =>
  e.issues.map((i) => `${prefix}${i.path.join(".") || "(raiz)"}: ${i.message}`);

/** Caminhos de mídia citados pelo job, com o campo de onde vieram. */
export const jobMedia = (job: Job): { field: string; path: string }[] => {
  const out: { field: string; path: string }[] = [];
  const media = (field: string, m: MediaInput | undefined) => {
    if (!m) return;
    if (typeof m === "string") out.push({ field, path: m });
    else {
      out.push({ field: `${field}.src`, path: m.src });
      if (m.captions) out.push({ field: `${field}.captions`, path: m.captions });
    }
  };
  const background = (field: string, b: unknown) => {
    if (b && typeof b === "object" && "media" in b) media(`${field}.media`, (b as { media?: MediaInput }).media);
  };
  background("defaults.background", job.defaults.background);
  if (job.music.mode === "file" && job.music.file) out.push({ field: "music.file", path: job.music.file });
  job.scenes.forEach((s, i) => {
    const f = `scenes.${i} (${s.id})`;
    background(`${f}.background`, s.background);
    if ("media" in s) media(`${f}.media`, s.media);
    if (s.type === "screen") out.push({ field: `${f}.src`, path: s.src });
    if (s.type === "gallery") s.items.forEach((m, k) => media(`${f}.items.${k}`, m));
    if (s.type === "quote" && s.avatar) out.push({ field: `${f}.avatar`, path: s.avatar });
    if (s.type === "lottie") out.push({ field: `${f}.src`, path: s.src });
    if (s.type === "object3d" && s.media) out.push({ field: `${f}.media`, path: s.media });
  });
  return out;
};

/** Caminhos de arquivo citados pela marca (fontes e logos). */
export const brandMedia = (b: Brand) => [
  ...(["heading", "body"] as const).flatMap((r) => Object.entries(b.fonts[r].files).map(([w, path]) => ({ field: `fonts.${r}.files.${w}`, path }))),
  ...(b.fonts.heading.outlines ? [{ field: "fonts.heading.outlines", path: b.fonts.heading.outlines }] : []),
  ...(["light", "dark", "mark"] as const).flatMap((k) => (b.logo[k] ? [{ field: `logo.${k}`, path: b.logo[k]! }] : [])),
  ...(typeof b.grade === "object" ? [{ field: "grade.lut", path: b.grade.lut }] : []),
];

/** Nomes de efeito que o plano usa em algum dos formatos do job (o pack precisa de um .mp3 para cada). */
export const planSfxNames = (job: Job, brand: Brand): Set<string> => {
  const names = new Set<string>();
  for (const format of job.formats.length ? job.formats : (["16:9"] as const)) {
    const plan = planTimeline(propsSchema.parse({ job, brand, langCode: job.lang, format }));
    // antes do corte por proximidade: com voz ou tradução as durações mudam e outro efeito pode sobrar
    for (const e of sfxCandidates(plan.scenes, plan.T)) names.add(e.name);
  }
  return names;
};

export const checkJob = (rawJob: unknown, rawBrand: unknown, disk: Disk, slug: string): Report => {
  const errors: string[] = [];
  const warnings: string[] = [];

  const j = jobSchema.safeParse(rawJob);
  if (!j.success) errors.push(...issues(j.error, "job.json: "));
  const b = brandSchema.safeParse(rawBrand);
  if (!b.success) errors.push(...issues(b.error, "brand.json: "));

  if (j.success) {
    const job = j.data;
    // ids repetidos quebram locução, traduções e legendas
    const seen = new Set<string>();
    for (const s of job.scenes) {
      if (seen.has(s.id)) errors.push(`job.json: scenes: id "${s.id}" repetido`);
      seen.add(s.id);
    }
    const langs = job.langs?.length ? job.langs : [job.lang];
    const inJob = (p: string) => disk.job(p) || (p.startsWith(`${slug}/`) && disk.job(p.slice(slug.length + 1))) || disk.engine(p);
    for (const { field, path } of jobMedia(job)) {
      if (isUrl(path)) continue;
      const variants = path.includes("{lang}") ? langs.map((l) => path.replace("{lang}", l.toLowerCase())) : [path];
      for (const v of variants) if (!inJob(v)) errors.push(`job.json: ${field}: arquivo não encontrado: ${v}`);
    }
    // efeitos: pack e nomes avulsos por cena
    if (job.sfx.enabled) {
      if (!inJob(job.sfx.pack)) errors.push(`job.json: sfx.pack: pasta não encontrada: ${job.sfx.pack}`);
      else {
        job.scenes.forEach((s, i) => s.sfx && !inJob(`${job.sfx.pack}/${s.sfx}.mp3`) && errors.push(`job.json: scenes.${i} (${s.id}).sfx: efeito não encontrado: ${job.sfx.pack}/${s.sfx}.mp3`));
        // efeitos automáticos do plano (transições, itens, CTA): um pack próprio precisa ter todos (o padrão vem do motor)
        if (b.success && job.sfx.pack !== "_lib/sfx") {
          const own = new Set(job.scenes.map((s) => s.sfx).filter(Boolean));
          const missing = [...planSfxNames(job, b.data)].filter((n) => !own.has(n) && !inJob(`${job.sfx.pack}/${n}.mp3`));
          if (missing.length) errors.push(`job.json: sfx.pack: faltam efeitos que o plano usa em ${job.sfx.pack}: ${missing.map((n) => `${n}.mp3`).join(", ")} (copie de public/_lib/sfx ou use o pack padrão)`);
        }
      }
    }
    // contraste: cores de fundo passadas no job (mesh/aurora não são ajustadas) e o bg2 da marca, sob o texto
    if (b.success) {
      const text = b.data.colors.text;
      const low = (c: string) => contrast(text, c) < AA;
      const bgs: [string, unknown][] = [["defaults.background", job.defaults.background], ...job.scenes.map((s, i) => [`scenes.${i} (${s.id}).background`, s.background] as [string, unknown])];
      for (const [field, bg] of bgs) {
        if (!bg || typeof bg !== "object" || !("colors" in bg) || !Array.isArray(bg.colors)) continue;
        // só fundos que espalham as cores atrás do texto (partículas, grade e formas ficam nas bordas/pequenas)
        const t = (bg as { type?: string }).type;
        if (t !== "mesh" && t !== "aurora" && t !== "solid" && t !== "gradient") continue;
        const bad = (bg.colors as string[]).slice(0, t === "solid" ? 1 : t === "gradient" ? 2 : undefined).filter(low);
        if (bad.length) warnings.push(`contraste: ${field}.colors ${bad.join(", ")} fica abaixo de 4,5 com o texto (${text}); escureça ou tire as cores e deixe o motor escolher`);
      }
      if (low(b.data.colors.bg2)) warnings.push(`contraste: brand.colors.bg2 (${b.data.colors.bg2}) fica abaixo de 4,5 com o texto (${text}); fundos alternam bg e bg2`);
    }
    // trilha em arquivo sem arquivo: o vídeo sairia mudo, sem aviso
    if (job.music.mode === "file" && !job.music.file?.trim()) errors.push(`job.json: music.file: obrigatório com music.mode "file" (caminho do áudio, ex.: "audio/trilha.mp3")`);
    // trilha em arquivo sem crédito: CC BY e afins exigem crédito na entrega
    const track = musicTrack(job);
    if (track && disk.read && !musicCredited(job, disk.read)) warnings.push(`trilha sem crédito: ${track} (preencha music.credit com autor, título, licença e link, ou baixe com audio:get, que grava o credits.json)`);
    // pausa: ignorada com duration; em vídeo com áudio próprio, estende o clipe
    job.scenes.forEach((sc, i) => {
      if (!sc.pause) return;
      if (sc.duration !== undefined) warnings.push(`job.json: scenes.${i} (${sc.id}).pause: ignorada porque a cena tem duration`);
      else if (sc.type === "media" && typeof sc.media !== "string" && sc.media.muted === false) warnings.push(`job.json: scenes.${i} (${sc.id}).pause: a cena toca o áudio do vídeo; a pausa estende o clipe (confira se ele dura isso)`);
    });
    // capítulos só aparecem no PUBLICAR.md do 16:9 (YouTube)
    const chapters = job.scenes.filter((s) => s.chapter).length;
    if (chapters && !job.formats.includes("16:9")) warnings.push(`capítulos: ${chapters} cena(s) com chapter, mas o job não tem o formato 16:9 (as marcações de tempo só saem no PUBLICAR.md do 16:9)`);
    // linha do tempo: marco em foco fora da lista cai no último
    job.scenes.forEach((sc, i) => {
      if (sc.type !== "dark3d" || sc.env !== "linha-do-tempo") return;
      const n = sc.marks?.length ?? 0;
      if (!n) warnings.push(`job.json: scenes.${i} (${sc.id}).marks: linha do tempo sem marcos; saem 5 marcos sem rótulo`);
      else if (sc.focusIndex !== undefined && sc.focusIndex >= n) warnings.push(`job.json: scenes.${i} (${sc.id}).focusIndex: ${sc.focusIndex} passa do último marco (${n - 1}); vai o último`);
    });
    // título 3D: precisa de título, da fonte de contorno (.woff) da marca e de todos os glifos nela (senão sai 2D)
    const text3d = job.scenes.map((sc, i) => ({ sc, i })).filter(({ sc }) => sc.type === "dark3d" && sc.text3d);
    if (text3d.length && b.success) {
      const out = b.data.fonts.heading.outlines;
      const font = out && /\.(woff|ttf|otf)$/i.test(out) ? disk.outlineFont?.(out) : undefined;
      for (const { sc, i } of text3d) {
        const at = `job.json: scenes.${i} (${sc.id}).text3d`;
        if (sc.type !== "dark3d") continue;
        if (!sc.title) warnings.push(`${at}: cena sem title; o 3D vale só para o título`);
        else if (!out) warnings.push(`${at}: a marca não tem fonts.heading.outlines (.woff do heading); o título sai 2D. Rode de novo: pnpm brand font <pasta da marca> heading "${b.data.fonts.heading.family}"`);
        else if (!/\.(woff|ttf|otf)$/i.test(out)) warnings.push(`${at}: fonts.heading.outlines precisa ser .woff, .ttf ou .otf (woff2 não lê); o título sai 2D`);
        else if (font === null) warnings.push(`${at}: não deu para ler ${out}; o título sai 2D`);
        else if (font) {
          const dicts = langs.filter((l) => l !== job.lang).map((l) => disk.i18n(l)?.[`${sc.id}.title`]).filter((x): x is string => !!x);
          for (const t of [sc.title, ...dicts]) {
            const miss = missingGlyphs(font, b.data.fonts.heading.uppercase ? t.toUpperCase() : t);
            if (miss.length) warnings.push(`${at}: a fonte de contorno não tem ${miss.join(" ")} ("${t}"); esse título sai 2D`);
          }
        }
      }
    }
    // PUBLICAR.md (job com publish ou de receita): o que falta preencher
    const recipe = disk.job("recipe.json");
    if (job.publish || recipe) {
      const pending = publishPending(job, recipe);
      if (pending.length) warnings.push(`PUBLICAR.md incompleto: falta ${pending.join(", ")}`);
    }
    // cara de slideshow (ideia do OpenMontage): texto atrás de texto, pouca imagem ou movimento
    const textOnly = (sc: Job["scenes"][number]) =>
      (sc.type === "statement" || sc.type === "list" || sc.type === "quote" || (sc.type === "cover" && !sc.media)) &&
      !(sc.background && typeof sc.background === "object" && "media" in sc.background && sc.background.media);
    let run: string[] = [];
    const flush = () => { if (run.length >= 3) warnings.push(`cara de slideshow: ${run.length} cenas seguidas só de texto (${run.join(", ")}); intercale mídia, gráfico, 3D, mapa, Lottie ou tipografia cinética`); run = []; };
    for (const sc of job.scenes) { if (textOnly(sc)) run.push(sc.id); else flush(); }
    flush();
    const visual = job.scenes.filter((sc) => !textOnly(sc) && sc.type !== "cta" && sc.type !== "logo").length;
    if (job.scenes.length >= 5 && visual / job.scenes.length < 0.3) warnings.push(`cara de slideshow: só ${visual} de ${job.scenes.length} cenas têm visual além de texto`);
    // idiomas e locução: avisos (o build usa o original e segue sem a fala)
    for (const lang of langs) {
      if (lang !== job.lang) {
        const dict = disk.i18n(lang);
        if (!dict) warnings.push(`${lang}: i18n/${lang}.json não existe (pnpm video translate <pasta> --to ${lang})`);
        else {
          // textos do job sem tradução: chave vazia no arquivo ou ausente (cena ou campo criados depois do translate)
          // (texto vazio no próprio job não tem o que traduzir)
          const missing = Object.entries(extractStrings(job)).filter(([k, v]) => v.trim() && !dict[k]?.trim()).map(([k]) => k);
          if (missing.length) warnings.push(`${lang}: ${missing.length} texto(s) sem tradução em i18n/${lang}.json, saem no idioma original: ${missing.slice(0, 6).join(", ")}${missing.length > 6 ? ", …" : ""} (pnpm video translate <pasta> --to ${lang})`);
          const stale = staleKeys(extractStrings(job), disk.i18nSource?.(lang) ?? null, dict);
          if (stale.length) warnings.push(staleWarning(lang, stale));
        }
      }
      if (job.voice.provider !== "none") {
        const voiced = new Set(disk.voiced(lang));
        const missing = job.scenes.filter((s) => s.voice && !voiced.has(s.id)).map((s) => s.id);
        if (missing.length) warnings.push(`${lang}: locução faltando em ${missing.join(", ")} (pnpm video voice <pasta> --lang ${lang})`);
      }
    }
  }

  if (b.success) for (const { field, path } of brandMedia(b.data)) if (!isUrl(path) && !disk.brand(path) && !disk.engine(path)) errors.push(`brand.json: ${field}: arquivo não encontrado: ${path}`);

  return { errors, warnings };
};
