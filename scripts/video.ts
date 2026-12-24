#!/usr/bin/env tsx
// CLI do gerador de vídeos.  pnpm video <comando> <pasta do job> [...]
// Tudo do vídeo fica na pasta do job (fora deste repositório); veja scripts/lib/workspace.ts.
//
//   new <pasta> --brand <marca|brand.json> [--modelo loja|restaurante|imovel|servico|lancamento] [--recipe dark/noir-frio+curiosidades] [--format 9:16,16:9] [--lang pt-BR]
//   modelos                    catálogo de referências por segmento (roteiros prontos para pequenas e médias empresas)
//   recipes                             lista as receitas (padrões de estilo + narração; --brand vira só cta/logo)
//   dark-plan <pasta> [--force]         cria as cenas do job a partir da tabela do roteiro.md (| id | cena | fala | tela | fonte |)
//   scene <pasta> <n|id> [campo=valor ...] [--slower|--faster]   ajusta uma cena (valor em JSON; campo=null apaga)
//   build <pasta>                       valida, aplica idiomas/locução e gera a trilha
//   voice <pasta> [--lang x] [--force]  gera a locução (TTS) das cenas com "voice"
//   music <pasta> [--lang x] [--force]  (re)gera a trilha sincronizada aos cortes
//   translate <pasta> --to en [--auto|--accept [chave,chave]]  cria/completa <pasta>/i18n/<lang>.json (--accept: tradução corrigida à mão vale para o original atual)
//   stills <pasta> [--lang x] [--format 9:16]   um quadro por cena + folha de contato em <pasta>/out
//   render <pasta> [--lang x|all] [--format x|all] [--draft] [--dest pasta]   entrega em <pasta>/entregas/<data> (ou direto em --dest)
//   plan <pasta> [--lang x]             mostra a timeline (cenas, durações, transições, efeitos)
//   check <pasta>                       valida job, marca, material, traduções e locução sem renderizar
//   qc <pasta> [--file x.mp4|--dest pasta]   revisa a última entrega (também roda no fim do render)
//   studio <pasta>                      abre o Studio com o job
//   doctor                              confere ffmpeg, python, chaves e rede
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { basename, dirname, extname, join, relative, resolve } from "node:path";
import { brandSchema, FORMATS, type FormatKey, type VideoProps } from "../src/core/schema.ts";
import { applyToJob, buildBrand, deepMerge, fontPlan, insideDir, mergeRecipes, parseRecipeSpec, stripWeights, type Recipe } from "./lib/recipe.ts";
import { musicBrief, speechSeconds } from "../src/core/timeline.ts";
import { kineticPopStillFrames, kineticWordFrames, parseMarks } from "../src/core/kinetic.ts";
import { toSrt, toVtt } from "../src/core/srt.ts";
import { parseFont } from "../src/core/text3d.ts";
import { browserExecutable, die, fmtId, has, hash, langId, log, p, parseArgs, parseFormats, python, readJson, run, spawnPlan, today, userPath, writeJson } from "./lib/env.ts";
import { sheetArgs } from "./lib/sheet.ts";
import { exampleScenes, isSkeleton, parseRoteiro, planFromRoteiro } from "./lib/darkplan.ts";
import { applyAssigns, findScene, retime } from "./lib/scene-edit.ts";
import { cube, lutFilter } from "./lib/lut.ts";
import { entranceWindows, parseBlack, sceneSpans, parseFrozen, parseLufs, parseSilence, parseYmax, review, renderSide, samplePoints } from "./lib/qc.ts";
import { applyFilter, measureFilter, parseLoudnorm, TARGET, withinTarget } from "./lib/loudness.ts";
import { buildCredits } from "./lib/credits.ts";
import { buildPublish, creditsFile, publishFile } from "./lib/publish.ts";
import { freeStem, lastDeliveryDay, latestMp4 } from "./lib/stem.ts";
import { applyI18n, buildFile, extractStrings, i18nFile, langsOf, loadBrand, matchLangs, loadJob, loadVoice, musicFile, planOf, resolveProps, writeIndex, writeResolved } from "./lib/resolve.ts";
import { checkJob } from "./lib/check.ts";
import { acceptedSource, acceptKeys, applyAuto, nextSource, staleKeys, staleWarning } from "./lib/i18n-stale.ts";
import { MODELOS, modelo } from "../src/template/modelos.ts";
import { jobSchema, sceneSchema } from "../src/core/schema.ts";
import { brandCandidates, fileOf, stage, studioPublic, useWorkspace, ws } from "./lib/workspace.ts";

const [cmd, ...rest] = process.argv.slice(2);
const { pos, opt } = parseArgs(rest);
const str = (k: string) => (typeof opt[k] === "string" ? (opt[k] as string) : undefined);

const pickLangs = (_slug: string) => {
  const job = loadJob();
  const l = str("lang");
  if (!l) return [job.lang];
  if (l === "all") return langsOf(job);
  const { langs, bad } = matchLangs(l, [...new Set([job.lang, ...langsOf(job)])]); // o idioma base vale mesmo fora de `langs`
  if (bad.length || !langs.length) die(`idioma ${bad.length ? bad.map((b) => `"${b}"`).join(", ") : "vazio"} não está no job; idiomas: ${langsOf(job).join(", ")} (para um novo: pnpm video translate <pasta> --to <idioma>)`);
  return langs;
};
const pickFormats = (_slug: string): FormatKey[] => {
  const job = loadJob();
  const f = str("format");
  return !f ? [job.formats[0]] : f === "all" ? job.formats : formatsOf(f);
};
/** `--format` lido e conferido: formato desconhecido para o comando com a lista dos válidos. */
const formatsOf = (spec: string): FormatKey[] => {
  const { formats, bad } = parseFormats(spec);
  if (bad.length || !formats.length) die(`formato ${bad.length ? bad.map((b) => `"${b}"`).join(", ") : "vazio"} não existe; use ${Object.keys(FORMATS).join(", ")} (separados por vírgula)`);
  return formats;
};

// ── trilha gerada ──
const ensureMusic = (props: VideoProps, force = false) => {
  const { job } = props;
  if (job.music.mode !== "generate") return props;
  const plan = planOf(props);
  const brief = musicBrief(props, plan);
  const rel = musicFile(job.slug, props.langCode);
  const out = fileOf(rel);
  const stamp = `${out}.json`;
  const h = hash(brief);
  if (!force && existsSync(out) && existsSync(stamp) && readJson<{ hash: string }>(stamp).hash === h) return { ...props, musicSrc: rel };
  const briefFile = join(ws().dir, "_build", `music-${langId(props.langCode)}.json`);
  writeJson(briefFile, brief);
  log(`trilha (${brief.mood}, ${brief.bpm} BPM, ${(brief.totalFrames / brief.fps).toFixed(1)} s)`);
  run(python(), [p("scripts", "music.py"), briefFile, out]);
  writeJson(stamp, { hash: h });
  return { ...props, musicSrc: rel };
};

/** JSON Schema do job e da marca (autocomplete e validação no VS Code). */
const writeSchemas = async () => {
  const { z } = await import("zod");
  const { jobSchema, brandSchema } = await import("../src/core/schema.ts");
  writeJson(p("schemas", "job.schema.json"), z.toJSONSchema(jobSchema, { io: "input", unrepresentable: "any" }));
  writeJson(p("schemas", "brand.schema.json"), z.toJSONSchema(brandSchema, { io: "input", unrepresentable: "any" }));
};

const build = (slug: string, opts: { music?: boolean } = {}) => {
  const job = loadJob();
  loadBrand();
  const all: Record<string, VideoProps> = {};
  for (const lang of langsOf(job)) {
    let { props, missing } = resolveProps(slug, lang);
    if (lang !== job.lang && existsSync(i18nFile(`${lang}.source`)) && existsSync(i18nFile(lang))) {
      const stale = staleKeys(extractStrings(job), readJson(i18nFile(`${lang}.source`)), readJson(i18nFile(lang)));
      if (stale.length) log(staleWarning(lang, stale));
    }
    if (missing.length && lang !== job.lang) log(`${lang}: ${missing.length} texto(s) sem tradução (usando o original): ${missing.slice(0, 6).join(", ")}${missing.length > 6 ? "…" : ""}`);
    const withVoice = job.scenes.filter((s) => s.voice).length;
    if (job.voice.provider !== "none" && withVoice && Object.keys(props.voice).length < withVoice) log(`${lang}: locução faltando em ${withVoice - Object.keys(props.voice).length} cena(s). Rode: pnpm video voice "${ws().dir}" --lang ${lang}`);
    if (opts.music !== false) props = ensureMusic(props, opt.force === true);
    writeResolved(slug, lang, props);
    all[lang] = props;
  }
  log(`build ok: ${slug} (${Object.keys(all).join(", ")})`);
  return all;
};

// ── render ──
/** WebGL (3D, mapa) precisa do ANGLE no Chromium headless. */
const GL = { gl: (process.env.REEL_GL ?? (process.platform === "linux" ? "swangle" : "angle")) as "angle" | "swangle" | "egl" | "vulkan" | "swiftshader" };
const bundleOnce = (() => {
  let url: Promise<string> | null = null;
  return () => {
    if (!url) {
      url = (async () => {
        const { bundle } = await import("@remotion/bundler");
        log("empacotando o projeto…");
        const url = await bundle({ entryPoint: p("src", "index.ts"), publicDir: p("public") });
        stage(join(url, "public"), "copy"); // material do job e da marca entram só no bundle temporário
        return url;
      })();
    }
    return url;
  };
})();

/** .cube do look da marca (gerado ou o arquivo próprio), ou null sem look. */
const lutOf = (props: VideoProps): string | null => {
  const g = props.brand.grade;
  if (!g || g === "none") return null;
  if (typeof g === "object") return fileOf(g.lut);
  const f = join(ws().dir, "out", `look-${g}.cube`);
  mkdirSync(join(ws().dir, "out"), { recursive: true });
  writeFileSync(f, cube(g));
  return f;
};
/** Aplica o look a um vídeo ou imagem (ffmpeg lut3d). */
const applyLut = (lut: string, input: string, output: string, opts: { draft?: boolean } = {}) => {
  const video = /\.(mp4|mov|webm)$/i.test(input);
  run("ffmpeg", ["-y", "-loglevel", "error", "-i", input, "-vf", lutFilter(lut),
    ...(video ? ["-c:v", "libx264", "-crf", opts.draft ? "28" : "16", "-preset", opts.draft ? "veryfast" : "medium", "-pix_fmt", "yuv420p", "-c:a", "copy", "-movflags", "+faststart"] : ["-frames:v", "1", "-q:v", "2"]),
    output], { quiet: true });
};

/** Normaliza o áudio da entrega para o alvo das redes (loudnorm em duas passadas; o vídeo é copiado, sem recodificar). */
const normalizeAudio = (file: string, work: string) => {
  const m1 = spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-i", file, "-vn", "-af", measureFilter(), "-f", "null", "-"], { windowsHide: true, encoding: "utf8" });
  const m = parseLoudnorm(m1.stderr ?? "");
  if (!m) return log("loudness: sem medição (sem áudio ou silêncio), pulei");
  if (withinTarget(m)) return log(`loudness: ${m.input_i} LUFS, já no alvo`);
  const out = join(work, `${basename(file, ".mp4")}-loud.mp4`);
  run("ffmpeg", ["-y", "-loglevel", "error", "-i", file, "-map", "0:v", "-map", "0:a", "-c:v", "copy", "-af", applyFilter(m), "-ar", "48000", "-ac", "2", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", out], { quiet: true });
  copyFileSync(out, file);
  log(`loudness: ${m.input_i} → ${TARGET.I} LUFS`);
};

/** Entrega: <pasta do job>/entregas/<data>, ou direto na pasta de --dest (quem passa --dest escolheu o lugar). */
const outDir = (_props: VideoProps) => (str("dest") ? resolve(userPath(str("dest")!)) : resolve(join(ws().dir, "entregas"), today()));
/** Em --dest a pasta pode ser de vários jobs: o slug entra no nome do CREDITOS/PUBLICAR. */
const destSlug = (props: VideoProps) => (str("dest") ? props.job.slug : undefined);

const renderOne = async (props: VideoProps, format: FormatKey) => {
  const { renderMedia, renderStill, selectComposition } = await import("@remotion/renderer");
  const serveUrl = await bundleOnce();
  const inputProps = { ...props, format } as unknown as Record<string, unknown>;
  const browser = browserExecutable();
  const composition = await selectComposition({ serveUrl, id: "Video", inputProps, browserExecutable: browser ?? undefined, logLevel: "error", chromiumOptions: GL });
  const plan = planOf({ ...props, format });
  const name = `${props.job.slug}-${fmtId(format)}-${langId(props.langCode)}`;
  const work = join(ws().dir, "out");
  const tmp = join(work, `${name}.mp4`);
  mkdirSync(work, { recursive: true });
  const draft = opt.draft === true;
  log(`render ${name} · ${composition.width}x${composition.height} · ${(composition.durationInFrames / composition.fps).toFixed(1)} s${draft ? " (rascunho)" : ""}`);
  let last = -1;
  await renderMedia({
    composition,
    serveUrl,
    codec: "h264",
    outputLocation: tmp,
    inputProps,
    browserExecutable: browser ?? undefined,
    crf: draft ? 30 : 18,
    scale: draft ? 0.5 : 1,
    concurrency: str("concurrency") ? Number(str("concurrency")) : null,
    chromiumOptions: GL,
    timeoutInMilliseconds: 120000,
    logLevel: "error",
    onProgress: ({ progress }) => {
      const pc = Math.floor(progress * 10);
      if (pc !== last) { last = pc; process.stdout.write(`  ${pc * 10}%`); }
    },
  });
  process.stdout.write("\n");
  const lut = has("ffmpeg") ? lutOf(props) : null;
  if (lut) {
    log(`look de cor: ${typeof props.brand.grade === "string" ? props.brand.grade : basename(lut)}`);
    const graded = join(work, `${name}-look.mp4`);
    applyLut(lut, tmp, graded, { draft });
    copyFileSync(graded, tmp);
  }
  if (has("ffmpeg")) normalizeAudio(tmp, work);
  // thumbnail: quadro da capa já assentada
  const first = plan.scenes[0];
  const thumbFrame = Math.min(composition.durationInFrames - 1, first.land + Math.round(first.frames * 0.55));
  const thumb = join(work, `${name}-thumb.png`);
  await renderStill({ composition, serveUrl, output: thumb, frame: thumbFrame, inputProps, browserExecutable: browser ?? undefined, imageFormat: "png", logLevel: "error", chromiumOptions: GL, timeoutInMilliseconds: 120000 });

  if (lut) applyLut(lut, thumb, thumb.replace(/\.png$/, "-look.png")), copyFileSync(thumb.replace(/\.png$/, "-look.png"), thumb);
  // exporta
  const dir = outDir(props);
  mkdirSync(dir, { recursive: true });
  // mesmo sufixo -vN para mp4, thumb e legendas desta rodada
  const stem = freeStem(dir, name, existsSync);
  const mp4 = join(dir, `${stem}.mp4`);
  copyFileSync(tmp, mp4);
  copyFileSync(thumb, join(dir, `${stem}-thumb.png`));
  const mode = props.job.captions.mode;
  if (plan.captions.length && (mode === "file" || mode === "both")) {
    writeFileSync(join(dir, `${stem}.srt`), toSrt(plan.captions));
    writeFileSync(join(dir, `${stem}.vtt`), toVtt(plan.captions));
  }
  // créditos (áudio e mídia de terceiros)
  const credits = buildCredits(props.job, (rel) => (existsSync(join(ws().dir, rel)) ? readFileSync(join(ws().dir, rel), "utf8") : null), ws().slug);
  if (credits) writeFileSync(join(dir, creditsFile(destSlug(props))), credits);
  log(`ok → ${mp4} (${(statSync(mp4).size / 1048576).toFixed(1)} MB)`);
  return mp4;
};

// ── QC do vídeo renderizado ──
/** Confere o mp4: resolução, duração, áudio, tela preta, imagem parada, silêncio, loudness; extrai 4 quadros. */
const qc = (file: string, props: VideoProps, format: FormatKey, draft = false) => {
  if (!has("ffmpeg") || !has("ffprobe")) return log("QC: ffmpeg/ffprobe ausentes, pulei");
  const pr = spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration:stream=codec_type,width,height", "-of", "json", file], { windowsHide: true, encoding: "utf8" });
  const info = JSON.parse(pr.stdout || "{}") as { format?: { duration?: string }; streams?: { codec_type: string; width?: number; height?: number }[] };
  const v = info.streams?.find((x) => x.codec_type === "video");
  const audio = !!info.streams?.some((x) => x.codec_type === "audio");
  const duration = Number(info.format?.duration ?? 0);
  const plan = planOf({ ...props, format });
  const [fw, fh] = FORMATS[format];
  // rascunho (--draft) sai com metade da resolução; o qc avulso reconhece pelo tamanho
  const k = draft || (v?.width === renderSide(fw, 0.5) && v?.height === renderSide(fh, 0.5)) ? 0.5 : 1;
  const expectAudio = props.musicSrc !== null || Object.keys(props.voice).length > 0 || (props.job.sfx.enabled && plan.sfx.length > 0);
  const ff = spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-i", file, "-vf", "blackdetect=d=0.4:pix_th=0.08,freezedetect=n=0.002:d=3", ...(audio ? ["-af", "silencedetect=n=-45dB:d=1.5,ebur128"] : ["-an"]), "-f", "null", "-"], { windowsHide: true, encoding: "utf8" });
  const err = ff.stderr as string;
  const r = review({
    probe: { duration, width: v?.width ?? 0, height: v?.height ?? 0, audio },
    expect: { duration: plan.total / plan.fps, width: renderSide(fw, k), height: renderSide(fh, k), audio: expectAudio, continuous: props.musicSrc !== null || Object.keys(props.voice).length > 0 },
    black: parseBlack(err).map((b) => {
      // um quadro do meio do trecho: se tem algo claro (texto, logo), é fundo escuro, não tela preta
      const at = (b.start + Math.min(b.end, duration)) / 2;
      const s = spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-ss", at.toFixed(2), "-i", file, "-frames:v", "1", "-vf", "signalstats,metadata=print", "-f", "null", "-"], { windowsHide: true, encoding: "utf8" });
      return { ...b, ymax: parseYmax(s.stderr ?? "") };
    }), frozen: parseFrozen(err), silent: parseSilence(err), lufs: audio ? parseLufs(err) : undefined,
    entrances: entranceWindows(plan.scenes, plan.fps), scenes: sceneSpans(plan.scenes, plan.fps),
  });
  // quatro quadros numa folha, para olhar
  const dir = join(ws().dir, "out", "qc");
  mkdirSync(dir, { recursive: true });
  const base = basename(file, extname(file));
  const shots = samplePoints(duration).map((t, i) => {
    const out = join(dir, `${base}-${i + 1}.jpg`);
    run("ffmpeg", ["-y", "-loglevel", "error", "-ss", String(t), "-i", file, "-frames:v", "1", "-vf", `scale=${format === "9:16" ? 270 : 480}:-2`, "-q:v", "3", out], { quiet: true });
    return out;
  });
  const sheet = join(dir, `${base}-qc.jpg`);
  try { run("ffmpeg", sheetArgs(shots, sheet, { w: format === "9:16" ? 270 : 480, h: Math.round(((format === "9:16" ? 270 : 480) * fh) / fw / 2) * 2, cols: 4 }), { quiet: true }); } catch { /* a folha é só conferência */ }
  const lufs = audio ? parseLufs(err) : undefined;
  log(`QC ${basename(file)}: ${duration.toFixed(1)} s · ${v?.width}x${v?.height}${lufs !== undefined ? ` · ${lufs} LUFS` : ""} · quadros em ${sheet}`);
  for (const p of r.problems) console.log(`  ✗ ${p}`);
  for (const w of r.warnings) console.log(`  ! ${w}`);
  if (!r.problems.length && !r.warnings.length) console.log("  ✓ sem problemas");
  return r;
};

// ── stills de conferência ──
const stills = async (slug: string) => {
  const { renderStill, selectComposition } = await import("@remotion/renderer");
  const serveUrl = await bundleOnce();
  const browser = browserExecutable() ?? undefined;
  const dir = join(ws().dir, "out", "stills");
  mkdirSync(dir, { recursive: true });
  const files: string[] = [];
  for (const lang of pickLangs(slug)) {
    const props = readJson<VideoProps>(buildFile(lang));
    for (const format of pickFormats(slug)) {
      const inputProps = { ...props, format } as unknown as Record<string, unknown>;
      const composition = await selectComposition({ serveUrl, id: "Video", inputProps, browserExecutable: browser, logLevel: "error", chromiumOptions: GL });
      const plan = planOf({ ...props, format });
      const still = (frame: number, output: string) =>
        renderStill({ composition, serveUrl, output, frame: Math.min(composition.durationInFrames - 1, frame), inputProps, browserExecutable: browser, imageFormat: "jpeg", jpegQuality: 80, scale: 0.5, logLevel: "error", chromiumOptions: GL, timeoutInMilliseconds: 120000 });
      for (const s of plan.scenes) {
        const at = str("at") ? Number(str("at")) : 0.7;
        const out = join(dir, `${fmtId(format)}-${langId(lang)}-${String(s.index + 1).padStart(2, "0")}-${s.id}.jpg`);
        // kinetic "pop" mostra uma palavra por vez: o still vira uma grade com um quadro real por palavra
        if (s.scene.type === "kinetic" && (s.scene.style ?? "pop") === "pop" && !str("at")) {
          const words = parseMarks(s.scene.text);
          const starts = kineticWordFrames(words.length, { landLocal: s.land - s.start, frames: s.frames - s.pause, fps: plan.fps, beat: plan.beat });
          const picks = kineticPopStillFrames(starts, { frames: s.frames, fps: plan.fps, T: plan.T });
          if (picks.length < words.length) log(`${s.id}: ${words.length - picks.length} palavra(s) da kinetic não cabem na cena (${words.slice(picks.length).map((w) => w.word).join(" ")}); aumente duration ou encurte o texto`);
          const parts = picks.length === 1 ? [out] : picks.map((_, i) => out.replace(/\.jpg$/, `-p${i + 1}.jpg`));
          for (let i = 0; i < picks.length; i++) await still(s.start + picks[i], parts[i]);
          if (parts.length > 1 && has("ffmpeg")) {
            const [fw, fh] = FORMATS[format];
            const cols = Math.ceil(Math.sqrt(parts.length));
            const w = Math.round(fw / 2 / cols / 2) * 2;
            run("ffmpeg", sheetArgs(parts, out, { w, h: Math.round((w * fh) / fw / 2) * 2, cols }), { quiet: true });
            for (const f of parts) unlinkSync(f);
            files.push(out);
          } else files.push(...parts); // sem ffmpeg (ou uma palavra só): quadros soltos
          continue;
        }
        await still(s.start + Math.round(s.frames * at), out);
        files.push(out);
      }
    }
  }
  // look de cor da marca também nos stills (a folha mostra a cor final)
  if (has("ffmpeg") && files.length) {
    const lut = lutOf(readJson<VideoProps>(buildFile(pickLangs(slug)[0])));
    if (lut) for (const f of files) { applyLut(lut, f, f + ".look.jpg"); copyFileSync(f + ".look.jpg", f); unlinkSync(f + ".look.jpg"); }
  }
  // folha de contato
  if (has("ffmpeg") && files.length) {
    for (const lang of pickLangs(slug)) for (const format of pickFormats(slug)) {
      const pre = `${fmtId(format)}-${langId(lang)}-`;
      const list = files.filter((f) => basename(f).startsWith(pre));
      const [fw, fh] = FORMATS[format];
      const w = format === "9:16" ? 270 : 480;
      const sheet = join(ws().dir, "out", `sheet-${fmtId(format)}-${langId(lang)}.jpg`);
      try {
        run("ffmpeg", sheetArgs(list, sheet, { w, h: Math.round((w * fh) / fw / 2) * 2, cols: format === "9:16" ? 6 : 3 }), { quiet: true });
        log(`folha de contato → ${sheet}`);
      } catch (e) {
        log(`folha de contato falhou: ${String(e).slice(0, 200)}`);
      }
    }
  }
  log(`${files.length} quadro(s) em ${dir}`);
};

// ── validação sem renderizar ──
const check = (print: boolean) => {
  const w = ws();
  const rawJob = readJson(join(w.dir, "job.json"));
  const at = (base: string) => (rel: string) => existsSync(join(base, rel));
  const r = checkJob(rawJob, readJson(w.brandFile), {
    job: at(w.dir),
    brand: at(w.brandDir),
    engine: at(p("public")),
    i18n: (lang) => (existsSync(i18nFile(lang)) ? readJson(i18nFile(lang)) : null),
    i18nSource: (lang) => (existsSync(i18nFile(`${lang}.source`)) ? readJson(i18nFile(`${lang}.source`)) : null),
    voiced: (lang) => Object.keys(loadVoice(applyI18n(jobSchema.parse(rawJob), lang).job, lang)),
    read: (rel) => (existsSync(join(w.dir, rel)) ? readFileSync(join(w.dir, rel), "utf8") : null),
    outlineFont: (rel) => {
      try { const b = readFileSync(join(w.brandDir, rel)); return parseFont(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer); } catch { return null; }
    },
  }, w.slug);
  if (print) {
    for (const e of r.errors) console.log(`  ✗ ${e}`);
    for (const x of r.warnings) console.log(`  ! ${x}`);
  }
  return r;
};
/** Antes de stills/render: erro de job, marca ou material para aqui, com o campo, em vez de falhar no meio do render. */
const preflight = () => {
  const r = check(false);
  if (r.errors.length) {
    for (const e of r.errors) console.log(`  ✗ ${e}`);
    die(`${r.errors.length} erro(s) no job; nada foi renderizado`);
  }
};

// ── comandos ──
/** Abre a pasta do job (1º argumento) e devolve o slug. */
const open = () => useWorkspace(pos[0] ?? die(`informe a pasta do job: pnpm video ${cmd} <pasta>`)).slug;

const main = async () => {
  switch (cmd) {
    case "modelos": {
      for (const m of MODELOS) log(`${m.id.padEnd(12)} ${m.nome} · ${m.duracao} · ${m.formatos.join(", ")} · ${m.para}`);
      log('\nUso: pnpm video new <pasta> --brand <marca> --modelo <id>');
      break;
    }
    case "new": {
      const dir = userPath(pos[0] ?? die('informe a pasta: pnpm video new "C:\\sites\\cliente\\videos\\promo" --brand <marca>'));
      const f = join(dir, "job.json");
      if (existsSync(f)) die(`${f} já existe`);
      const slug = str("slug") ?? basename(dir).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      if (!/^[a-z0-9-]+$/.test(slug)) die("slug só com a-z, 0-9 e hífen (use --slug)");
      // --recipe dark/noir-frio+curiosidades: padrões de estilo e narração (recipes/*.json); a marca do cliente
      // (--brand, opcional) entra só com nome, logo e contato (nunca as cores), para o cta e o logo finais.
      let recipe: ReturnType<typeof mergeRecipes> | undefined;
      const recipeSpec = str("recipe");
      if (recipeSpec) {
        try {
          recipe = mergeRecipes(parseRecipeSpec(recipeSpec).map((n) => {
            const rf = p("recipes", `${n}.json`);
            return existsSync(rf) ? readJson<Recipe>(rf) : die(`receita "${n}" não encontrada em ${rf}. Veja: pnpm video recipes`);
          }));
        } catch (e) { die((e as Error).message); }
      }
      const brandOpt = str("brand");
      if (!brandOpt && !recipe) die("informe a marca: --brand <nome> (procura brand.json na pasta ou acima) ou --brand caminho/brand.json (ou --recipe dark/noir-frio+curiosidades)");
      let brand = "brand";
      let clientBrand: { file: string; data: Record<string, unknown> } | undefined;
      if (brandOpt) {
        const found = brandCandidates(dir, brandOpt).find((c) => existsSync(c));
        if (!found) die(`marca "${brandOpt}" não encontrada. Procurei:\n${brandCandidates(dir, brandOpt).map((c) => `  ${c}`).join("\n")}\nCrie com: pnpm brand new <pasta> --from https://site.com`);
        if (recipe) clientBrand = { file: found!, data: readJson<Record<string, unknown>>(found!) };
        else brand = brandOpt;
      }
      const ref = str("modelo") ? (modelo(str("modelo")!) ?? die(`modelo "${str("modelo")}" não existe. Modelos: ${MODELOS.map((m) => m.id).join(", ")} (pnpm video modelos)`)) : undefined;
      const formats = formatsOf(str("format") ?? ref?.formatos.join(",") ?? "16:9");
      const baseJob = {
        $schema: relative(dir, p("schemas", "job.schema.json")).replace(/\\/g, "/"),
        slug,
        title: str("title") ?? slug,
        brand,
        lang: str("lang") ?? "pt-BR",
        formats,
        ...(ref ? { pace: ref.pace } : {}),
        music: ref ? { mode: "generate", mood: ref.mood } : { mode: "generate" },
        voice: { provider: "none" },
        captions: { mode: "both", style: "pop" },
        scenes: ref ? ref.cenas : exampleScenes(!recipe),
      };
      if (recipe) {
        const bf = join(dir, "brand.json");
        if (existsSync(bf)) die(`${bf} já existe: a receita gera a marca do job nessa pasta`);
        const title = str("title") ?? slug;
        const merged = buildBrand(recipe.brand, clientBrand?.data, { slug, name: title });
        mkdirSync(dir, { recursive: true });
        // logo e arquivos do cliente: caminhos relativos à pasta da marca dele, copiados para a do job
        if (clientBrand && merged.logo && typeof merged.logo === "object") {
          for (const v of Object.values(merged.logo as Record<string, unknown>)) {
            if (typeof v !== "string") continue;
            const dest = insideDir(dir, v);
            if (!dest) { log(`logo "${v}" ignorado: o caminho sai da pasta do job`); continue; }
            const src = resolve(dirname(clientBrand.file), v);
            if (existsSync(src) && statSync(src).isFile()) { mkdirSync(dirname(dest), { recursive: true }); copyFileSync(src, dest); }
          }
        }
        const plan = fontPlan(merged);
        writeJson(bf, stripWeights(merged));
        for (const fp of opt["no-fonts"] ? [] : plan) {
          try {
            run(process.execPath, ["--import", "tsx", p("scripts", "brand.ts"), "font", dir, fp.role, fp.family, fp.weights.join(",") || "400,700"], { quiet: true });
          } catch (e) { log(`aviso: fonte ${fp.family} não baixada: ${(e as Error).message.split(/\r?\n/)[0]} (sem rede?). Rode à mão: pnpm brand font "${dir}" ${fp.role} "${fp.family}" ${fp.weights.join(",") || "400,700"}`); }
        }
        // escala e caixa alta valem as da receita (o `brand font` mantém as da marca; aqui a receita manda)
        const keepFont: Record<string, unknown> = {};
        for (const [role, fv] of Object.entries((recipe.brand.fonts ?? {}) as Record<string, Record<string, unknown>>)) keepFont[role] = { ...(fv.scale !== undefined && { scale: fv.scale }), ...(fv.uppercase !== undefined && { uppercase: fv.uppercase }) };
        const withFonts = deepMerge(readJson<Record<string, unknown>>(bf), { fonts: keepFont });
        const checked = brandSchema.safeParse(withFonts);
        if (!checked.success) die(`marca da receita inválida: ${checked.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`);
        writeJson(bf, withFonts);
        writeJson(join(dir, "recipe.json"), { recipes: recipe.names, notes: recipe.notes, licenses: recipe.licenses });
        log(`receita ${recipe.names.join(" + ")}: marca em ${bf}; licenças em recipe.json (para o CREDITOS.md)`);
      }
      writeJson(f, recipe ? applyToJob(baseJob, recipe) : baseJob);
      log(`criado ${f}${ref ? ` a partir do modelo "${ref.nome}" (${ref.duracao})` : ""} (coloque o material na mesma pasta; caminhos no job são relativos a ela)`);
      if (ref) log(`material a pedir ao cliente ou buscar em banco gratuito:\n${ref.material.map((x) => `  - ${x}`).join("\n")}`);
      useWorkspace(dir);
      build(slug, { music: false }); // valida; a trilha sai no build/render, com as cenas de verdade
      break;
    }
    case "recipes": {
      const root = p("recipes");
      for (const fam of existsSync(root) ? readdirSync(root) : []) {
        if (!statSync(join(root, fam)).isDirectory()) continue;
        for (const rf of readdirSync(join(root, fam)).filter((x) => x.endsWith(".json"))) {
          const r = readJson<Recipe>(join(root, fam, rf));
          log(`${fam}/${rf.replace(/\.json$/, "")} (${r.kind}): ${r.description ?? ""}`);
        }
      }
      log('uso: pnpm video new <pasta> [--brand <marca>] --recipe <estilo>+<narração>, ex.: --recipe dark/noir-frio+curiosidades');
      break;
    }
    case "index": {
      // Índice vazio para o Studio (src/jobs.generated.ts, não versionado). Roda no postinstall.
      writeIndex();
      log("índice do Studio recriado (vazio)");
      break;
    }
    case "schemas": {
      await writeSchemas();
      log("schemas/job.schema.json e schemas/brand.schema.json atualizados");
      break;
    }
    case "build": {
      const slug = open();
      await writeSchemas();
      build(slug);
      break;
    }
    case "check": {
      const slug = open();
      const r = check(true);
      log(`${slug}: ${r.errors.length} erro(s), ${r.warnings.length} aviso(s) · marca ${ws().brandFile}`);
      process.exit(r.errors.length ? 1 : 0);
    }
    case "qc": {
      // pnpm video qc <pasta> [--file entregas/<data>/x.mp4]: revisa a última entrega (ou o arquivo dado)
      const slug = open();
      let files: string[] = [];
      if (str("file")) files = [userPath(str("file")!)];
      else if (str("dest")) {
        // entrega em --dest: a pasta pode ter mp4 de outros jobs
        const root = resolve(userPath(str("dest")!));
        // só os deste job (`<slug>-<formato>-<idioma>[-vN].mp4`) e, de cada formato e idioma, a versão mais nova
        const own = new RegExp(`^${loadJob().slug}-\\d+x\\d+-[a-z0-9-]+?(?:-v\\d+)?\\.mp4$`);
        files = latestMp4(root, (x) => own.test(x));
      } else {
        // última pasta de data e, de cada formato e idioma, a versão mais nova (a v1 corrigida no mesmo dia não reprova)
        const root = join(ws().dir, "entregas");
        const day = lastDeliveryDay(root);
        if (day) files = latestMp4(join(root, day));
      }
      if (!files.length) die(`nenhum mp4 ${str("dest") ? "deste job em --dest" : "em <pasta>/entregas"}; renderize antes ou passe --file (entrega em outra pasta: --dest <pasta>)`);
      let bad = 0;
      for (const f of files) {
        const m = basename(f).match(/-(\d+x\d+)-([a-z0-9-]+?)(?:-v\d+)?\.mp4$/);
        const format = (m ? m[1].replace("x", ":") : loadJob().formats[0]) as FormatKey;
        const lang = m ? (langsOf(loadJob()).find((l) => langId(l) === m[2]) ?? loadJob().lang) : loadJob().lang;
        bad += qc(f, readJson<VideoProps>(buildFile(lang)), format)?.problems.length ?? 0;
      }
      process.exit(bad ? 1 : 0);
    }
    case "studio": {
      const slug = open();
      build(slug);
      const n = writeIndex(ws());
      const pub = studioPublic();
      log(`Studio com ${slug} (${n} composição(ões)); material servido de ${ws().dir}`);
      // Ctrl+C fecha o Studio; este processo espera e depois esvazia o índice (nada do cliente fica no repositório)
      for (const sig of ["SIGINT", "SIGTERM", "SIGBREAK"] as const) process.on(sig, () => {});
      const sp = spawnPlan(process.platform === "win32" ? "pnpm.cmd" : "pnpm", ["exec", "remotion", "studio", "--public-dir", pub]);
      const s = spawnSync(sp.cmd, sp.args, { windowsHide: true, cwd: p(), stdio: "inherit", shell: sp.shell });
      writeIndex();
      process.exit(s.status ?? 0);
    }
    case "music": {
      const slug = open();
      for (const lang of pickLangs(slug)) ensureMusic(resolveProps(slug, lang).props, true);
      build(slug);
      break;
    }
    case "voice": {
      const slug = open();
      const { generateVoice } = await import("./voice.ts");
      for (const lang of pickLangs(slug)) await generateVoice(slug, lang, opt.force === true);
      build(slug);
      break;
    }
    case "translate": {
      const slug = open();
      const to = str("to") ?? die("--to <idioma>");
      const job = loadJob();
      const src = extractStrings(job);
      const f = i18nFile(to);
      const sf = i18nFile(`${to}.source`);
      const cur: Record<string, string> = existsSync(f) ? readJson(f) : {};
      // original que cada tradução traduz: o que mudou desde então está desatualizado
      const prev: Record<string, string> | null = existsSync(sf) ? readJson(sf) : null;
      const stale = staleKeys(src, prev, cur);
      if (opt.accept !== undefined) {
        // --accept [chave,chave]: a tradução (corrigida à mão) vale para o original atual
        if (opt.auto) die("use --accept ou --auto, não os dois");
        if (pos.length > 1) die(`chaves do --accept separadas por vírgula, sem espaço: --accept ${[opt.accept, ...pos.slice(1)].filter((x) => typeof x === "string").join(",")}`);
        if (opt.accept === "") die("--accept com lista vazia; sem valor aceita todas as desatualizadas");
        const asked = typeof opt.accept === "string" ? opt.accept.split(",").map((k) => k.trim()).filter(Boolean) : [];
        const { keys, bad } = acceptKeys(stale, asked);
        if (bad.length) die(`não estão desatualizadas em ${to}: ${bad.join(", ")}${stale.length ? `; desatualizadas: ${stale.join(", ")}` : ""}`);
        writeJson(sf, acceptedSource(src, prev, stale, keys));
        log(keys.length ? `${to}: ${keys.length} tradução(ões) aceita(s) para o original atual: ${keys.join(", ")}` : `${to}: nenhuma tradução desatualizada`);
        build(slug);
        break;
      }
      const empty = Object.keys(src).filter((k) => !cur[k]);
      let fresh = new Set<string>();
      if (opt.auto) {
        // vazias e desatualizadas: o --auto retraduz as duas
        const todo = [...empty, ...stale];
        const { translate } = await import("./translate.ts");
        const done = await translate(Object.fromEntries(todo.map((k) => [k, src[k]])), job.lang, to);
        fresh = applyAuto(cur, todo, done);
        if (stale.length) log(`${to}: retraduzida(s) ${stale.filter((k) => fresh.has(k)).length} de ${stale.length} com o original mudado: ${stale.join(", ")}`);
      } else {
        for (const k of empty) cur[k] = ""; // desatualizadas ficam como estão; o build abaixo avisa
      }
      const ordered = Object.fromEntries(Object.keys(src).map((k) => [k, cur[k] ?? ""]));
      writeJson(f, ordered);
      writeJson(sf, nextSource(src, prev, stale, fresh));
      if (!job.langs?.includes(to)) {
        const jf = join(ws().dir, "job.json");
        const raw = readJson<Record<string, unknown>>(jf);
        raw.langs = [...new Set([job.lang, ...(job.langs ?? []), to])];
        writeJson(jf, raw);
      }
      const left = Object.values(ordered).filter((v) => !v).length;
      log(`${f}: ${Object.keys(ordered).length} textos, ${left} a traduzir (original em ${to}.source.json)`);
      build(slug);
      break;
    }
    case "dark-plan": {
      // roteiro aprovado -> cenas do job (uso único: depois, o job.json é a fonte)
      const slug = open();
      const rf = join(ws().dir, "roteiro.md");
      const jf = join(ws().dir, "job.json");
      if (!existsSync(rf)) die(`${rf} não existe`);
      if (!existsSync(jf)) die(`${jf} não existe: crie o job antes com pnpm video new "${ws().dir}" --recipe dark/noir-frio+curiosidades`);
      const raw = readJson<Record<string, unknown>>(jf);
      const cur = Array.isArray(raw.scenes) ? (raw.scenes as { id: string }[]) : [];
      if (cur.length && !isSkeleton(cur) && opt.force !== true) die(`job.json já tem cenas editadas (${cur.map((s) => s.id).join(", ")}); o dark-plan só substitui as cenas de exemplo do video new, sem mudança. Use --force para trocar tudo (as edições se perdem)`);
      const plan = planFromRoteiro(parseRoteiro(readFileSync(rf, "utf8")));
      if (plan.errors.length) die(`roteiro.md com ${plan.errors.length} erro(s), nada gravado:\n  ${plan.errors.join("\n  ")}`);
      if (!plan.scenes.length) die("roteiro.md sem cenas na tabela");
      raw.scenes = plan.scenes;
      if (plan.sources.length) raw.publish = { ...((raw.publish as Record<string, unknown>) ?? {}), sources: plan.sources };
      const whole = jobSchema.safeParse(raw);
      if (!whole.success) die(`job.json não ficaria válido, nada gravado:\n  ${whole.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("\n  ")}`);
      writeJson(jf, raw);
      log(`${plan.scenes.length} cena(s) em ${jf}${plan.sources.length ? `; ${plan.sources.length} fonte(s) em publish.sources` : ""}. Agora: pnpm video check "${ws().dir}"`);
      build(slug, { music: false });
      break;
    }
    case "scene": {
      // ajuste de uma cena: campo=valor e/ou --slower/--faster; grava o JSON cru (sem os padrões do schema)
      const slug = open();
      const jf = join(ws().dir, "job.json");
      const raw = readJson<Record<string, unknown>>(jf);
      const scenes = (Array.isArray(raw.scenes) ? raw.scenes : []) as Record<string, unknown>[];
      const found = findScene(scenes as { id: string }[], pos[1] ?? die(`informe a cena: pnpm video scene <pasta> <n|id> [campo=valor ...] [--slower|--faster]`));
      if (typeof found === "string") die(found);
      const i = found as number;
      // --slower campo=valor: o parseArgs guarda o valor na flag; devolve para as atribuições
      const assigns = [...pos.slice(2), ...[opt.slower, opt.faster].filter((v): v is string => typeof v === "string")];
      if (opt.slower && opt.faster) die("use --slower ou --faster, não os dois");
      const edit = applyAssigns(scenes[i], assigns);
      if (edit.errors.length) die(`nada gravado:\n  ${edit.errors.join("\n  ")}`);
      let next = edit.scene;
      const valid = sceneSchema.safeParse(next);
      if (!valid.success) die(`nada gravado, a cena ficaria inválida:\n  ${valid.error.issues.map((x) => `${x.path.join(".")}: ${x.message}`).join("\n  ")}`);
      // tempo da cena no plano (com a locução já gerada), para mostrar antes e depois e para o --slower/--faster
      const { props } = resolveProps(slug, loadJob().lang);
      const framesOf = (s: Record<string, unknown>) => {
        const sc = sceneSchema.safeParse(s);
        if (!sc.success) return -1;
        const job = { ...props.job, scenes: props.job.scenes.map((x, j) => (j === i ? { ...sc.data, ...("media" in x ? { media: x.media } : {}) } as typeof x : x)) };
        // fala trocada: o áudio gerado é do texto antigo; o tempo sai da leitura até rodar video voice
        const voice = s.voice === scenes[i].voice ? props.voice : Object.fromEntries(Object.entries(props.voice).filter(([k]) => k !== s.id));
        return planOf({ ...props, job, voice }).scenes[i].frames;
      };
      // fala gerada (e não trocada nesta edição), a mais longa entre os idiomas (`duration` vale para todos):
      // abaixo dela a locução invade a cena seguinte. Arredondada para cima em 0,01 s (vai para o job.json)
      const spokenSec = next.voice === scenes[i].voice ? Math.max(0, ...langsOf(props.job).map((l) => (l === loadJob().lang ? props : resolveProps(slug, l).props).voice[String(next.id)]?.seconds ?? 0)) : 0;
      const floor = spokenSec ? Math.ceil(speechSeconds(spokenSec, props.job.fps) * 100) / 100 : 0;
      if (opt.slower || opt.faster) {
        const r = retime(next, opt.slower ? 1 : -1, framesOf, floor);
        if ("error" in r) die(r.error);
        else next = r.scene;
      }
      const whole = jobSchema.safeParse({ ...raw, scenes: scenes.map((s, j) => (j === i ? next : s)) });
      if (!whole.success) die(`nada gravado, o job ficaria inválido:\n  ${whole.error.issues.map((x) => `${x.path.join(".")}: ${x.message}`).join("\n  ")}`);
      const changed = [...new Set([...Object.keys(scenes[i]), ...Object.keys(next)])].filter((k) => JSON.stringify(scenes[i][k]) !== JSON.stringify(next[k]));
      if (!changed.length) die("nada mudou");
      raw.scenes = scenes.map((s, j) => (j === i ? next : s));
      writeJson(jf, raw);
      const sec = (f: number) => (f < 0 ? "?" : `${(f / props.job.fps).toFixed(1).replace(".", ",")} s`);
      if (floor && typeof next.duration === "number" && next.duration < floor)
        log(`atenção: duration ${String(next.duration).replace(".", ",")} s é menor que a fala gerada (${String(floor).replace(".", ",")} s com entrada e respiro); a locução pode invadir a cena seguinte`);
      if (edit.dropped.length) log(`campos que o tipo ${String(next.type)} não tem, removidos: ${edit.dropped.join(", ")}`);
      if (next.voice !== scenes[i].voice && props.voice[String(next.id)]) log(`a fala mudou: rode pnpm video voice "${ws().dir}" (o tempo abaixo é estimado pela leitura)`);
      log(`cena ${i + 1} (${String(next.id)}): ${changed.map((k) => `${k} ${JSON.stringify(scenes[i][k]) ?? "(sem)"} → ${JSON.stringify(next[k]) ?? "(sem)"}`).join("; ")} · tempo ${sec(framesOf(scenes[i]))} → ${sec(framesOf(next))}`);
      break;
    }
    case "plan": {
      const slug = open();
      for (const lang of pickLangs(slug)) {
        const { props } = resolveProps(slug, lang);
        const plan = planOf(props);
        console.log(`\n${slug} [${lang}] ${(plan.total / plan.fps).toFixed(1)} s · ${plan.bpm ?? "-"} BPM · transição ${plan.T} f`);
        for (const s of plan.scenes)
          console.log(`  ${String(s.index + 1).padStart(2)}. ${s.id.padEnd(16)} ${s.scene.type.padEnd(9)} ${(s.start / plan.fps).toFixed(2).padStart(6)}s  ${((s.frames - plan.T) / plan.fps).toFixed(2).padStart(5)}s  ${s.transition.padEnd(7)} ${s.camera.padEnd(8)} ${props.voice[s.id] ? `voz ${props.voice[s.id].seconds.toFixed(1)}s` : ""}`);
        console.log(`  efeitos: ${plan.sfx.map((e) => `${e.file ?? e.name}@${(e.frame / plan.fps).toFixed(1)}`).join(" ")}`);
        console.log(`  legendas: ${plan.captions.length} palavra(s), ${plan.burn.length} queimada(s)`);
      }
      break;
    }
    case "stills": {
      const slug = open();
      preflight();
      build(slug, { music: false });
      await stills(slug);
      break;
    }
    case "render": {
      const slug = open();
      preflight();
      const all = build(slug);
      const done: string[] = [];
      for (const lang of pickLangs(slug)) for (const format of pickFormats(slug)) done.push(await renderOne(all[lang], format));
      // PUBLICAR.md: um por idioma, com os formatos desta rodada juntos
      for (const [li, lang] of pickLangs(slug).entries()) {
        const pr = all[lang];
        // a pasta do mp4 deste idioma (outDir recalcularia a data e erraria se o render cruzou a meia-noite)
        const dir = dirname(done[li * pickFormats(slug).length]);
        const plan = planOf({ ...pr, format: pickFormats(slug)[0] });
        const mode = pr.job.captions.mode;
        // capítulos: onde cada cena com `chapter` assenta no 16:9 (a duração segue a fala, igual em todos os formatos)
        const long = planOf({ ...pr, format: "16:9" });
        const chapters = long.scenes.filter((s) => s.scene.chapter).map((s) => ({ title: s.scene.chapter!, seconds: s.land / long.fps }));
        const text = buildPublish({
          job: pr.job, formats: pickFormats(slug), recipe: existsSync(join(ws().dir, "recipe.json")), voiced: Object.keys(pr.voice).length > 0,
          // só o que esta rodada gravou: um CREDITOS antigo que sobrou na pasta não conta
          credits: !!buildCredits(pr.job, (rel) => (existsSync(join(ws().dir, rel)) ? readFileSync(join(ws().dir, rel), "utf8") : null), ws().slug) && creditsFile(destSlug(pr)), subtitles: plan.captions.length > 0 && (mode === "file" || mode === "both"),
          untranslated: applyI18n(loadJob(), lang).missing.filter((k) => k.startsWith("_publish.") || (pickFormats(slug).includes("16:9") && k.endsWith(".chapter"))),
          chapters, total: long.total / long.fps,
        });
        if (text) {
          const f = join(dir, publishFile(loadJob().lang, lang, langId, destSlug(pr)));
          writeFileSync(f, text);
          log(`publicação → ${f}${text.includes("## Pendências") ? " (com pendências)" : ""}`);
        }
      }
      let bad = 0;
      for (const [i, f] of done.entries()) bad += qc(f, all[pickLangs(slug)[Math.floor(i / pickFormats(slug).length)]], pickFormats(slug)[i % pickFormats(slug).length], opt.draft === true)?.problems.length ?? 0;
      if (bad) die(`QC encontrou ${bad} problema(s): confira antes de entregar`);
      break;
    }
    case "doctor": {
      const { doctor } = await import("./doctor.ts");
      await doctor();
      break;
    }
    default:
      console.log(readFileSync(new URL(import.meta.url), "utf8").split("\n").filter((l) => l.startsWith("//")).slice(0, 19).map((l) => l.slice(3)).join("\n"));
  }
};

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

