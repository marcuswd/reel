import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, test } from "node:test";
import { brand as brandOf, job as jobOf } from "../../src/core/testing.ts";
import { checkJob, type Disk } from "./check.ts";
import { buildCredits } from "./credits.ts";
import { buildPublish, chapterLines, creditsFile, normalizeHashtags, publishFile, publishPending, timestamp } from "./publish.ts";
import { applyI18n, extractStrings } from "./resolve.ts";
import { useWorkspace } from "./workspace.ts";

const full = { title: "Por que o oceano é escuro", description: "A luz some em poucas centenas de metros.", sources: ["https://noaa.gov/a", "https://nasa.gov/b"], hashtags: ["Oceano", "#ciência", "oceano", "fundo do mar"] };
const kokoro = { provider: "kokoro" as const, voiceId: "pm_alex", volume: 1 };
const base = { formats: ["9:16" as const], recipe: true, voiced: true, credits: true, subtitles: true };

describe("PUBLICAR.md", () => {
  test("trilha gerada sem efeitos: a descrição não cita efeitos sonoros", () => {
    const md = buildPublish({ ...base, job: jobOf({ publish: full, sfx: { enabled: false } } as never) })!;
    assert.match(md, /\nTrilha produzida por código\.\n/);
    assert.ok(!md.includes("efeitos sonoros"), md);
    const pack = buildPublish({ ...base, job: jobOf({ publish: full, sfx: { pack: "meu-pack" } } as never) })!;
    assert.ok(!pack.includes("produzid"), "pack de terceiros: sem a frase");
  });
  test("sem publish e sem receita: não gera", () => {
    assert.equal(buildPublish({ ...base, recipe: false, job: jobOf() }), null);
  });
  test("completo: título, descrição com voz sintética, fontes e trilha própria; hashtags; checklist do 9:16", () => {
    const md = buildPublish({ ...base, job: jobOf({ publish: full, voice: kokoro }) })!;
    assert.ok(!md.includes("Pendências"), md);
    assert.match(md, /## Título\n\nPor que o oceano é escuro\n/);
    assert.match(md, /A luz some em poucas centenas de metros\.\n\nNarração em voz sintética \(Kokoro, gerada por computador\)\.\nFontes: https:\/\/noaa\.gov\/a · https:\/\/nasa\.gov\/b\nTrilha e efeitos sonoros produzidos por código\./);
    assert.match(md, /#oceano #ciência #fundodomar\n/);
    assert.match(md, /YouTube Shorts, TikTok, Instagram Reels/);
    assert.match(md, /- \[ \] Marcar o rótulo de conteúdo gerado ou alterado por IA/);
    assert.match(md, /- \[ \] YouTube: enviar o \.srt/);
    assert.ok(!md.includes("CREDITOS.md\n\n## Hashtags"), "CREDITOS.md não vai na descrição");
  });
  test("faltas viram bloco de pendências no topo, nunca texto na descrição", () => {
    const md = buildPublish({ ...base, job: jobOf({ voice: kokoro }) })!;
    assert.match(md, /^# Publicar\n\n## Pendências\n/);
    assert.match(md, /- descrição/);
    assert.match(md, /- fontes dos fatos/);
    assert.ok(!/preencher/i.test(md.split("## Descrição")[1]));
    assert.deepEqual(publishPending(jobOf({ publish: full }), true), []);
    // sem receita, fontes não são exigidas (anúncio de cliente)
    assert.ok(!publishPending(jobOf({ publish: { title: "x", description: "y", hashtags: ["a"] } }), false).length);
  });
  test("sem voz: sem aviso de voz sintética nem item de rótulo; trilha em arquivo leva o crédito; idioma inglês", () => {
    const j = jobOf({ lang: "en", publish: full, music: { mode: "file", file: "audio/t.mp3", volume: 0.9, credit: "\"Song\" by Ana, CC BY 4.0, https://x" } });
    const md = buildPublish({ ...base, voiced: false, formats: ["16:9", "1:1"], job: j })!;
    assert.ok(!/sintética|synthetic|rótulo/.test(md), md);
    assert.match(md, /Sources: https:\/\/noaa/);
    assert.match(md, /"Song" by Ana, CC BY 4.0/);
    assert.ok(!md.includes("produced by code"));
    assert.match(md, /YouTube, Instagram \(feed\)\./);
  });
  test("título vazio no publish cai no title do job; tradução que falta vira pendência", () => {
    const md = buildPublish({ ...base, job: jobOf({ title: "Do job", lang: "en", publish: { ...full, title: " " } }), untranslated: ["_publish.description"] })!;
    assert.match(md, /## Título\n\nDo job\n/);
    assert.match(md, /- tradução de `_publish\.description` \(i18n\/en\.json\)/);
  });
  test("hashtags e nome do arquivo por idioma", () => {
    assert.deepEqual(normalizeHashtags([" #A b ", "ab", "", "#"]), ["#ab"]);
    assert.equal(publishFile("pt-BR", "pt-BR", (l) => l.toLowerCase()), "PUBLICAR.md");
    assert.equal(publishFile("pt-BR", "en", (l) => l.toLowerCase()), "PUBLICAR-en.md");
  });
  test("entrega em --dest: slug no nome dos .md (outros jobs dividem a pasta)", () => {
    const id = (l: string) => l.toLowerCase();
    assert.equal(publishFile("pt-BR", "pt-BR", id, "promo"), "PUBLICAR-promo.md");
    assert.equal(publishFile("pt-BR", "en", id, "promo"), "PUBLICAR-promo-en.md");
    assert.equal(creditsFile(), "CREDITOS.md");
    assert.equal(creditsFile("promo"), "CREDITOS-promo.md");
    const md = buildPublish({ job: jobOf({ publish: full }), formats: ["9:16"], recipe: false, voiced: false, credits: "CREDITOS-promo.md", subtitles: false, chapters: [], total: 10 })!;
    assert.match(md, /Conferir o CREDITOS-promo\.md/);
  });
  test("fontes entram no CREDITOS.md (o render regrava o arquivo)", () => {
    const c = buildCredits(jobOf({ publish: full }), () => null)!;
    assert.match(c, /\*\*Fontes dos fatos\*\*:\n {2}- https:\/\/noaa\.gov\/a\n {2}- https:\/\/nasa\.gov\/b/);
  });
  test("check avisa o que falta com receita", () => {
    const disk: Disk = { job: (r) => r === "recipe.json", brand: () => true, engine: () => true, i18n: () => null, voiced: () => [] };
    const r = checkJob({ slug: "d", brand: "x", scenes: [{ id: "a", type: "statement", text: "x" }] }, brandOf(), disk, "d");
    assert.ok(r.warnings.some((w) => w.startsWith("PUBLICAR.md incompleto: falta ") && w.includes("fontes")), r.warnings.join("\n"));
  });
});

describe("i18n: rótulos da linha do tempo", () => {
  test("marks.N.label entra no i18n; marco sem rótulo não", () => {
    const j = jobOf({ scenes: [{ id: "tl", type: "dark3d", env: "linha-do-tempo", marks: [{ label: "Ideia" }, {}, { label: "Fim" }] }] });
    const keys = Object.keys(extractStrings(j)).filter((k) => k.startsWith("tl."));
    assert.deepEqual(keys, ["tl.marks.0.label", "tl.marks.2.label"]);
    const dir = mkdtempSync(join(tmpdir(), "reel tl "));
    try {
      mkdirSync(join(dir, "i18n"));
      writeFileSync(join(dir, "brand.json"), "{}");
      writeFileSync(join(dir, "job.json"), JSON.stringify({ slug: "teste", brand: "x" }));
      writeFileSync(join(dir, "i18n", "en.json"), JSON.stringify({ "tl.marks.0.label": "Idea" }));
      useWorkspace(dir);
      const { job: en, missing } = applyI18n(j, "en");
      const sc = en.scenes[0] as { marks?: { label?: string }[] };
      assert.deepEqual(sc.marks, [{ label: "Idea" }, {}, { label: "Fim" }]);
      assert.deepEqual(missing, ["tl.marks.2.label"]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("PUBLICAR.md: tradução", () => {
  const root = mkdtempSync(join(tmpdir(), "reel publish "));
  after(() => rmSync(root, { recursive: true, force: true }));
  test("título, descrição e hashtags vão para o i18n; fontes não", () => {
    const j = jobOf({ publish: full });
    const keys = Object.keys(extractStrings(j)).filter((k) => k.startsWith("_publish"));
    assert.deepEqual(keys, ["_publish.title", "_publish.description", "_publish.hashtags.0", "_publish.hashtags.1", "_publish.hashtags.2", "_publish.hashtags.3"]);
    const dir = join(root, "job");
    mkdirSync(join(dir, "i18n"), { recursive: true });
    writeFileSync(join(dir, "brand.json"), "{}");
    writeFileSync(join(dir, "job.json"), JSON.stringify({ slug: "teste", brand: "x" }));
    writeFileSync(join(dir, "i18n", "en.json"), JSON.stringify({ "_publish.title": "Why the ocean is dark", "_publish.hashtags.0": "ocean" }));
    useWorkspace(dir);
    const { job: en, missing } = applyI18n(j, "en");
    assert.equal(en.publish?.title, "Why the ocean is dark");
    assert.deepEqual(en.publish?.hashtags, ["ocean", "#ciência", "oceano", "fundo do mar"]);
    assert.deepEqual(en.publish?.sources, full.sources);
    assert.ok(missing.includes("_publish.description"));
  });
});

describe("capítulos do vídeo longo (16:9)", () => {
  test("marcação de tempo no formato do YouTube", () => {
    assert.deepEqual([timestamp(0), timestamp(65.9), timestamp(600), timestamp(3723)], ["0:00", "1:05", "10:00", "1:02:03"]);
  });
  test("primeira em 0:00 (abertura quando o vídeo não começa num capítulo), ordem e mínimos do YouTube", () => {
    const ok = chapterLines([{ title: "Luz", seconds: 12.4 }, { title: "Fundo", seconds: 40 }, { title: "Vida", seconds: 70 }], "Abertura", 120);
    assert.deepEqual(ok, { lines: ["0:00 Abertura", "0:12 Luz", "0:40 Fundo", "1:10 Vida"], problems: [] });
    // capítulo na primeira cena (assenta em 0,5 s): vira 0:00 sem abertura
    assert.deepEqual(chapterLines([{ title: "A", seconds: 0.5 }, { title: "B", seconds: 20 }, { title: "C", seconds: 40 }], "Abertura", 60).lines, ["0:00 A", "0:20 B", "0:40 C"]);
    const few = chapterLines([{ title: "A", seconds: 0 }, { title: "B", seconds: 30 }], "Abertura", 60);
    assert.match(few.problems[0], /3 ou mais \(há 2\)/);
    const short = chapterLines([{ title: "A", seconds: 0 }, { title: "B", seconds: 5 }, { title: "C", seconds: 30 }, { title: "D", seconds: 55 }], "Abertura", 60);
    assert.match(short.problems[0], /menos de 10 s.*"A".*"D"/);
    assert.deepEqual(chapterLines([], "Abertura"), { lines: [], problems: [] });
    // destaque [colchetes] da tela não vai para a descrição
    assert.deepEqual(chapterLines([{ title: "A [luz] acaba", seconds: 0 }, { title: "B", seconds: 20 }, { title: "C", seconds: 40 }], "Abertura", 60).lines[0], "0:00 A luz acaba");
  });
  test("PUBLICAR.md: capítulos na descrição só com 16:9; pendência quando o YouTube não aceitaria", () => {
    const chapters = [{ title: "Luz", seconds: 12 }, { title: "Fundo", seconds: 40 }, { title: "Vida", seconds: 70 }];
    const md = buildPublish({ ...base, formats: ["16:9", "9:16"], job: jobOf({ publish: full, voice: kokoro }), chapters, total: 120 })!;
    assert.match(md, /Capítulos:\n0:00 Abertura\n0:12 Luz\n0:40 Fundo\n1:10 Vida/);
    assert.doesNotMatch(md, /## Pendências/);
    assert.doesNotMatch(buildPublish({ ...base, job: jobOf({ publish: full, voice: kokoro }), chapters, total: 120 })!, /Capítulos/);
    const bad = buildPublish({ ...base, formats: ["16:9"], job: jobOf({ publish: full, voice: kokoro }), chapters: chapters.slice(0, 1), total: 120 })!;
    assert.match(bad, /## Pendências[\s\S]*capítulos: o YouTube pede 3 ou mais/);
  });
  test("check avisa capítulo sem 16:9; chapter entra no i18n", () => {
    const disk: Disk = { job: () => false, brand: () => true, engine: () => true, i18n: () => null, voiced: () => [] };
    const scenes = [{ id: "a", type: "statement", text: "x", chapter: "Luz" }, { id: "b", type: "statement", text: "y" }];
    assert.ok(checkJob({ slug: "d", brand: "x", formats: ["9:16"], scenes }, brandOf(), disk, "d").warnings.some((w) => /capítulos: 1 cena/.test(w)));
    assert.ok(!checkJob({ slug: "d", brand: "x", formats: ["16:9"], scenes }, brandOf(), disk, "d").warnings.some((w) => /capítulos:/.test(w)));
    assert.equal(extractStrings(jobOf({ scenes: scenes as never }))["a.chapter"], "Luz");
  });
});
