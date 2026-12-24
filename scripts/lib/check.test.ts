import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { brand as brandOf } from "../../src/core/testing.ts";
import { checkJob, type Disk } from "./check.ts";

const files = new Set(["img/foto.jpg", "clips/fala.pt-br.captions.json", "clips/fala.mp4"]);
const disk = (over: Partial<Disk> = {}): Disk => ({
  job: (r) => files.has(r), brand: (r) => r === "logo.svg", engine: (r) => r === "_lib/sfx" || r === "_lib/sfx/pop.mp3",
  i18n: () => null, voiced: () => [], ...over,
});
const brand = { ...brandOf(), logo: { light: "logo.svg", plate: "none" } };
const job = (scenes: unknown[], extra: Record<string, unknown> = {}) => ({ slug: "promo", brand: "x", scenes, ...extra });

describe("check", () => {
  test("job válido: sem erros", () => {
    const r = checkJob(job([{ id: "a", type: "split", title: "x", media: "img/foto.jpg" }, { id: "b", type: "media", media: { src: "clips/fala.mp4", captions: "clips/fala.{lang}.captions.json" } }]), brand, disk(), "promo");
    assert.deepEqual(r, { errors: [], warnings: [] });
  });
  test("schema: diz o campo", () => {
    const r = checkJob(job([{ id: "a", type: "logo", transition: "spin" }]), { ...brand, colors: { ...brand.colors, bg: "azul" } }, disk(), "promo");
    assert.equal(r.errors.length, 2);
    assert.match(r.errors[0], /^job\.json: scenes\.0\.transition: /);
    assert.match(r.errors[1], /^brand\.json: colors\.bg: /);
  });
  test("material, fonte, efeito e id repetido", () => {
    const b = { ...brand, fonts: { ...brand.fonts, heading: { ...brand.fonts.heading, files: { 800: "fonts/x.woff2" } } } };
    const r = checkJob(job([
      { id: "a", type: "gallery", items: ["img/foto.jpg", "img/b.jpg"] },
      { id: "a", type: "logo", sfx: "boom" },
      { id: "c", type: "quote", text: "x", author: "y", avatar: "https://site/a.jpg" },
    ]), b, disk(), "promo");
    assert.deepEqual(r.errors, [
      'job.json: scenes: id "a" repetido',
      "job.json: scenes.0 (a).items.1: arquivo não encontrado: img/b.jpg",
      "job.json: scenes.1 (a).sfx: efeito não encontrado: _lib/sfx/boom.mp3",
      "brand.json: fonts.heading.files.800: arquivo não encontrado: fonts/x.woff2",
    ]);
  });
  test("pack de efeitos próprio: lista os efeitos do plano que faltam", () => {
    const scenes = [{ id: "a", type: "cover", title: "x" }, { id: "b", type: "list", title: "y", items: ["1", "2"], transition: "slide" }, { id: "c", type: "cta", title: "z", sfx: "boom" }];
    const pack = new Set(["sfx", "sfx/hit-soft.mp3", "sfx/pop.mp3"]);
    const r = checkJob(job(scenes, { sfx: { pack: "sfx" } }), brand, disk({ job: (rel) => pack.has(rel) }), "promo");
    assert.equal(r.errors.length, 2);
    assert.equal(r.errors[0], "job.json: scenes.2 (c).sfx: efeito não encontrado: sfx/boom.mp3");
    assert.match(r.errors[1], /^job\.json: sfx\.pack: faltam efeitos que o plano usa em sfx: /);
    for (const n of ["whoosh.mp3", "chime.mp3", "riser.mp3"]) assert.ok(r.errors[1].includes(n), n);
    const listed = r.errors[1].split(": ").pop()!.split(" (")[0].split(", ");
    for (const n of ["pop.mp3", "hit-soft.mp3", "boom.mp3"]) assert.ok(!listed.includes(n), n);
    // pack completo: sem erro de efeito
    const all = new Set(["sfx", "sfx/boom.mp3", ...["hit-soft", "pop", "whoosh", "whoosh-soft", "whoosh-2", "swoosh", "glitch", "pop-soft", "chime", "riser", "impact", "tick", "click"].map((n) => `sfx/${n}.mp3`)]);
    assert.deepEqual(checkJob(job(scenes, { sfx: { pack: "sfx" } }), brand, disk({ job: (rel) => all.has(rel) }), "promo").errors, []);
  });
  test("pack próprio: cobra também o efeito que o corte de 0,25 s tirou desta duração", () => {
    // na capa sem logo, o sfx da cena (0,5) cai no mesmo quadro do hit-soft (0,4) e o tira do plano;
    // com voz ou tradução as durações mudam, então o pack precisa ter os dois
    const pack = new Set(["sfx", "sfx/boom.mp3"]);
    const r = checkJob(job([{ id: "a", type: "cover", title: "x", sfx: "boom" }], { sfx: { pack: "sfx" } }), brand, disk({ job: (rel) => pack.has(rel) }), "promo");
    assert.equal(r.errors.length, 1);
    assert.match(r.errors[0], /faltam efeitos que o plano usa em sfx: hit-soft\.mp3 /);
  });
  test("trilha em arquivo sem crédito: aviso", () => {
    const scenes = [{ id: "a", type: "split", title: "x", media: "img/foto.jpg" }];
    const d = disk({ job: (r) => files.has(r) || r === "audio/t.mp3", read: () => null });
    const r = checkJob(job(scenes, { music: { mode: "file", file: "audio/t.mp3" } }), brand, d, "promo");
    assert.deepEqual(r.errors, []);
    assert.match(r.warnings[0], /^trilha sem crédito: audio\/t\.mp3 /);
    assert.deepEqual(checkJob(job(scenes, { music: { mode: "file", file: "audio/t.mp3", credit: "x" } }), brand, d, "promo").warnings, []);
  });
  test("contraste: cores de fundo do job e bg2 da marca abaixo de 4,5 com o texto viram aviso", () => {
    const scenes = [{ id: "a", type: "split", title: "x", media: "img/foto.jpg", background: { type: "mesh", colors: ["#112233", "#e5e7eb"] } }];
    const r = checkJob(job(scenes), { ...brand, colors: { ...brand.colors, bg2: "#cccccc" } }, disk(), "promo");
    assert.deepEqual(r.errors, []);
    assert.match(r.warnings[0], /^contraste: scenes\.0 \(a\)\.background\.colors #e5e7eb fica abaixo de 4,5/);
    assert.match(r.warnings[1], /^contraste: brand\.colors\.bg2 \(#cccccc\)/);
    // partículas com cor clara não avisam (ficam pequenas, nas bordas)
    const p = checkJob(job([{ ...scenes[0], background: { type: "particles", colors: ["#112233", "#e5e7eb"] } }]), brand, disk(), "promo");
    assert.deepEqual(p.warnings, []);
  });
  test("efeitos desligados: pack não é conferido", () => {
    const r = checkJob(job([{ id: "a", type: "cover", title: "x" }], { sfx: { enabled: false, pack: "nao-existe" } }), brand, disk(), "promo");
    assert.deepEqual(r.errors, []);
  });
  test("legenda por idioma: cada idioma precisa do seu arquivo", () => {
    const r = checkJob(job([{ id: "b", type: "media", media: { src: "clips/fala.mp4", captions: "clips/fala.{lang}.captions.json" } }], { langs: ["pt-BR", "en"] }), brand, disk({ i18n: () => ({ "b.title": "" }) }), "promo");
    assert.deepEqual(r.errors, ["job.json: scenes.0 (b).media.captions: arquivo não encontrado: clips/fala.en.captions.json"]);
    assert.deepEqual(r.warnings, [], "chave vazia de um campo que o job não tem não conta");
  });
  test("tradução: cena criada depois do translate (chave ausente) e chave vazia contam; o resto não", () => {
    const scenes = [{ id: "l", type: "list", title: "Lista", items: ["Um", " "] }, { id: "a", type: "statement", text: "Olá" }, { id: "nova", type: "statement", text: "Cena adicionada depois" }, { id: "c", type: "cover", title: "Capa", subtitle: "Sub" }];
    const r = checkJob(job(scenes, { langs: ["pt-BR", "en"] }), brand, disk({ i18n: () => ({ "l.title": "List", "l.items.0": "One", "a.text": "Hello", "c.title": "Cover", "c.subtitle": " ", "velha.text": "" }) }), "promo");
    assert.deepEqual(r.warnings.filter((w) => w.startsWith("en:")), ["en: 2 texto(s) sem tradução em i18n/en.json, saem no idioma original: nova.text, c.subtitle (pnpm video translate <pasta> --to en)"]);
    const ok = checkJob(job(scenes, { langs: ["pt-BR", "en"] }), brand, disk({ i18n: () => ({ "l.title": "List", "l.items.0": "One", "a.text": "Hello", "nova.text": "Added later", "c.title": "Cover", "c.subtitle": "Sub" }) }), "promo");
    assert.deepEqual(ok.warnings.filter((w) => w.startsWith("en:")), []);
  });
  test("tradução de um original que mudou depois do translate é aviso; sem source.json não há como saber", () => {
    const scenes = [{ id: "a", type: "statement", text: "Olá de novo" }, { id: "c", type: "cover", title: "Capa" }];
    const i18n = () => ({ "a.text": "Hello", "c.title": "Cover" });
    const r = checkJob(job(scenes, { langs: ["pt-BR", "en"] }), brand, disk({ i18n, i18nSource: () => ({ "a.text": "Olá", "c.title": "Capa" }) }), "promo");
    assert.equal(r.warnings.filter((w) => w.startsWith("en:")).length, 1);
    assert.match(r.warnings.find((w) => w.startsWith("en:"))!, /^en: 1 tradução\(ões\) de um original que mudou depois.*: a\.text /);
    const old = checkJob(job(scenes, { langs: ["pt-BR", "en"] }), brand, disk({ i18n }), "promo");
    assert.deepEqual(old.warnings.filter((w) => w.startsWith("en:")), []);
  });
  test("trilha em arquivo sem music.file é erro (o vídeo sairia mudo)", () => {
    const r = checkJob(job([{ id: "a", type: "cover", title: "x" }], { music: { mode: "file" } }), brand, disk(), "promo");
    assert.deepEqual(r.errors, ['job.json: music.file: obrigatório com music.mode "file" (caminho do áudio, ex.: "audio/trilha.mp3")']);
  });
  test("locução faltando é aviso, não erro", () => {
    const r = checkJob(job([{ id: "a", type: "statement", text: "x", voice: "x" }], { voice: { provider: "piper" } }), brand, disk(), "promo");
    assert.deepEqual(r, { errors: [], warnings: ["pt-BR: locução faltando em a (pnpm video voice <pasta> --lang pt-BR)"] });
  });
  test("cara de slideshow: texto atrás de texto vira aviso", () => {
    const t = (id: string) => ({ id, type: "statement", text: "x" });
    const r = checkJob(job([t("a"), t("b"), t("c"), { id: "d", type: "chart", items: [{ label: "x", value: 1 }] }, t("e")]), brand, disk(), "promo");
    assert.equal(r.errors.length, 0);
    assert.match(r.warnings[0], /3 cenas seguidas só de texto \(a, b, c\)/);
    assert.match(r.warnings[1], /só 1 de 5 cenas têm visual/);
  });
  test("dark3d: cena válida passa; env inválido aponta o campo", () => {
    const ok = checkJob(job([{ id: "a", type: "dark3d", env: "corredor", title: "x" }]), brand, disk(), "promo");
    assert.deepEqual(ok.errors, []);
    const bad = checkJob(job([{ id: "a", type: "dark3d", env: "oceano" }]), brand, disk(), "promo");
    assert.match(bad.errors[0], /^job\.json: scenes\.0\.env: /);
  });
  test("linha do tempo: avisa sem marcos e com foco fora da lista", () => {
    const r = checkJob(job([
      { id: "a", type: "dark3d", env: "linha-do-tempo" },
      { id: "b", type: "dark3d", env: "linha-do-tempo", marks: [{ label: "x" }, { label: "y" }], focusIndex: 5 },
      { id: "c", type: "dark3d", env: "linha-do-tempo", marks: [{ label: "x" }], focusIndex: 0 },
    ]), brand, disk(), "promo");
    assert.deepEqual(r.errors, []);
    const tl = r.warnings.filter((w) => /marks|focusIndex/.test(w));
    assert.equal(tl.length, 2);
    assert.match(tl[0], /scenes\.0 \(a\)\.marks/);
    assert.match(tl[1], /scenes\.1 \(b\)\.focusIndex: 5 passa do último marco \(1\)/);
  });
  test("pausa: avisa com duration e em vídeo com áudio próprio", () => {
    const r = checkJob(job([
      { id: "a", type: "statement", text: "x", pause: 2, duration: 4 },
      { id: "b", type: "media", media: { src: "clips/fala.mp4", muted: false }, pause: 1 },
      { id: "c", type: "statement", text: "y", pause: 1 },
    ]), brand, disk(), "promo");
    assert.deepEqual(r.warnings.filter((w) => w.includes(".pause")), [
      "job.json: scenes.0 (a).pause: ignorada porque a cena tem duration",
      "job.json: scenes.1 (b).pause: a cena toca o áudio do vídeo; a pausa estende o clipe (confira se ele dura isso)",
    ]);
    assert.ok(checkJob(job([{ id: "a", type: "statement", text: "x", pause: 11 }]), brand, disk(), "promo").errors.some((e) => e.includes("scenes.0.pause")));
  });
  test("título 3D: sem título, marca sem contorno, woff2, arquivo ilegível e glifo ausente (também na tradução)", () => {
    const sc = (title?: string) => ({ id: "t", type: "dark3d", env: "vazio", text3d: true, ...(title && { title }) });
    const font = { unitsPerEm: 1000, ascender: 800, descender: -200, charToGlyph: (c: string) => ({ index: c === "Ω" ? 0 : 1 }), getAdvanceWidth: () => 0, getPath: () => ({ commands: [] }) };
    const withOut = (outlines: string) => ({ ...brand, fonts: { ...brand.fonts, heading: { ...brand.fonts.heading, outlines } } });
    const w = (scenes: unknown[], b: unknown, d: Partial<Disk> = {}, extra = {}) => checkJob(job(scenes, extra), b, disk({ brand: () => true, ...d }), "promo").warnings.filter((x) => x.includes("text3d"));
    assert.match(w([sc()], withOut("fonts/h.woff"), { outlineFont: () => font })[0], /cena sem title/);
    assert.match(w([sc("Mar")], brand)[0], /não tem fonts\.heading\.outlines/);
    assert.match(w([sc("Mar")], withOut("fonts/h.woff2"))[0], /woff2 não lê/);
    assert.match(w([sc("Mar")], withOut("fonts/h.woff"), { outlineFont: () => null })[0], /não deu para ler/);
    assert.deepEqual(w([sc("Mar")], withOut("fonts/h.woff"), { outlineFont: () => font }), []);
    const tr = w([sc("Mar")], withOut("fonts/h.woff"), { outlineFont: () => font, i18n: () => ({ "t.title": "Ωcean" }) }, { langs: ["pt-BR", "en"] });
    assert.equal(tr.length, 1);
    assert.match(tr[0], /não tem Ω \("Ωcean"\)/);
    // arquivo do contorno entra na conferência de material da marca
    const missing = checkJob(job([sc("Mar")]), withOut("fonts/h.woff"), disk({ outlineFont: () => font }), "promo").errors;
    assert.ok(missing.some((e) => e.includes("fonts.heading.outlines")));
  });
});
