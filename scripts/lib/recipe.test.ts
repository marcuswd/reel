import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, test } from "node:test";
import { contrast } from "../../src/core/color.ts";
import { CAMERA_MOVES, TRANSITIONS, brandSchema, jobSchema } from "../../src/core/schema.ts";
import { p } from "./env.ts";
import { applyToJob, buildBrand, deepMerge, fontPlan, insideDir, mergeRecipes, parseRecipeSpec, stripWeights, type Recipe } from "./recipe.ts";

const load = (name: string) => JSON.parse(readFileSync(p("recipes", `${name}.json`), "utf8")) as Recipe;
const base = { slug: "x", brand: "brand", lang: "pt-BR", formats: ["16:9"], music: { mode: "generate" }, voice: { provider: "none" }, captions: { mode: "both", style: "pop" }, scenes: [{ id: "a", type: "statement", text: "Oi" }] };

describe("receitas: merge puro", () => {
  test("deepMerge não muta e substitui listas", () => {
    const a = { x: { y: 1, z: [1, 2] }, k: 1 };
    const r = deepMerge(a, { x: { z: [3] }, k: undefined });
    assert.deepEqual(r, { x: { y: 1, z: [3] }, k: 1 });
    assert.deepEqual(a, { x: { y: 1, z: [1, 2] }, k: 1 });
  });
  test("sintaxe com + herda a pasta do primeiro", () => {
    assert.deepEqual(parseRecipeSpec("dark/noir-frio+curiosidades"), ["dark/noir-frio", "dark/curiosidades"]);
    assert.deepEqual(parseRecipeSpec("dark/a+other/b"), ["dark/a", "other/b"]);
  });
  test("recusa nome que sai da pasta", () => {
    assert.throws(() => parseRecipeSpec("../x"));
    assert.throws(() => parseRecipeSpec("dark/a/b"));
    assert.throws(() => parseRecipeSpec(""));
  });
  test("a flag do usuário vence a receita, a receita vence o base", () => {
    const m = mergeRecipes([{ name: "a", kind: "style", job: { pace: "calm", voice: { provider: "kokoro" } } }]);
    const job = applyToJob(base, m, { voice: { provider: "piper" } });
    assert.equal((job.voice as { provider: string }).provider, "piper");
    assert.equal(job.pace, "calm");
  });
  test("última receita vence e licenças não repetem", () => {
    const l = { kind: "font", name: "F", license: "OFL", url: "u" };
    const m = mergeRecipes([
      { name: "a", kind: "style", job: { pace: "calm" }, licenses: [l] },
      { name: "b", kind: "narration", job: { pace: "fast" }, licenses: [l, { ...l, name: "G" }] },
    ]);
    assert.equal(m.job.pace, "fast");
    assert.equal(m.licenses.length, 2);
  });
  test("marca do cliente entra só com identidade, nunca a cor", () => {
    const client = { slug: "acme", name: "Acme", colors: { primary: "#ff0000", bg: "#ffffff" }, logo: { light: "logo.svg", plate: "none" }, contact: { site: "acme.com" }, fonts: { heading: { family: "Comic" } } };
    const b = buildBrand({ colors: { bg: "#07090d", primary: "#4f9fb2" }, fonts: { heading: { family: "Barlow Condensed" } } }, client, { slug: "s", name: "S" }) as {
      name: string; colors: { bg: string; primary: string }; fonts: { heading: { family: string } }; logo: { light: string };
    };
    assert.equal(b.name, "Acme");
    assert.equal(b.colors.bg, "#07090d");
    assert.equal(b.colors.primary, "#4f9fb2");
    assert.equal(b.fonts.heading.family, "Barlow Condensed");
    assert.equal(b.logo.light, "logo.svg");
  });
});

describe("receitas dark em disco", () => {
  const files = readdirSync(p("recipes", "dark")).filter((f) => f.endsWith(".json"));
  test("existem as duas do plano", () => assert.ok(files.includes("noir-frio.json") && files.includes("curiosidades.json")));
  const m = mergeRecipes(["dark/noir-frio", "dark/curiosidades"].map(load));
  test("job resultante passa no schema do job", () => {
    const r = jobSchema.safeParse(applyToJob(base, m));
    assert.ok(r.success, r.success ? "" : JSON.stringify(r.error.issues));
    if (r.success) {
      assert.equal(r.data.music.mood, "drone");
      assert.equal(r.data.voice.provider, "kokoro");
      assert.equal(r.data.voice.voiceId, "pm_alex");
      assert.equal(r.data.captions.style, "pop");
      assert.equal(r.data.pace, "calm");
      assert.equal(r.data.defaults.camera, "dolly");
    }
  });
  test("marca resultante passa no schema e usa fundo #07090d", () => {
    const r = brandSchema.safeParse(stripWeights(buildBrand(m.brand, undefined, { slug: "x", name: "X" })));
    assert.ok(r.success, r.success ? "" : JSON.stringify(r.error.issues));
    if (r.success) {
      assert.equal(r.data.colors.bg, "#07090d");
      assert.equal(r.data.fonts.heading.uppercase, true);
    }
  });
  test("plano de fontes e licenças (OFL e Apache)", () => {
    assert.deepEqual(fontPlan(m.brand).map((f) => f.family), ["Barlow Condensed", "Barlow Condensed"]);
    const ls = m.licenses.map((l) => l.license).join("|");
    assert.match(ls, /OFL/);
    assert.match(ls, /Apache/);
    assert.ok(m.licenses.every((l) => l.url.startsWith("https://")));
  });
});

// climas que o scripts/music.py gera (fora deles cai em corporate sem avisar)
const MOODS = (readFileSync(p("scripts", "music.py"), "utf8").match(/if MOOD not in \(([^)]*)\)/)?.[1] ?? "").match(/"[a-z]+"/g)?.map((x) => x.slice(1, -1)) ?? [];

describe("receitas dark: todas as combinações de estilo e narração", () => {
  test("lista de climas lida do music.py", () => assert.ok(MOODS.includes("drone") && MOODS.length >= 5, MOODS.join(",")));
  const all = readdirSync(p("recipes", "dark")).filter((f) => f.endsWith(".json")).map((f) => load(`dark/${f.replace(/\.json$/, "")}`));
  const styles = all.filter((r) => r.kind === "style");
  const narrations = all.filter((r) => r.kind === "narration");
  test("existem as receitas do plano e o nome bate com o arquivo", () => {
    assert.deepEqual(styles.map((r) => r.name).sort(), ["dark/brasa", "dark/neon-vazio", "dark/noir-frio"]);
    assert.deepEqual(narrations.map((r) => r.name).sort(), ["dark/curiosidades", "dark/explicacao", "dark/misterio"]);
  });
  for (const s of styles)
    for (const n of narrations)
      test(`${s.name}+${n.name.split("/")[1]}: job e marca passam no schema, texto com contraste AA`, () => {
        const m = mergeRecipes([s, n]);
        const j = jobSchema.safeParse(applyToJob(base, m));
        assert.ok(j.success, j.success ? "" : JSON.stringify(j.error.issues));
        if (j.success) {
          assert.equal(j.data.voice.provider, "kokoro");
          assert.ok(j.data.voice.voiceId);
          // o schema aceita qualquer texto em mood e em motion.transitions; o motor não
          assert.ok(MOODS.includes(String(j.data.music.mood)), `mood ${j.data.music.mood}`);
          if (j.data.defaults.camera) assert.ok(CAMERA_MOVES.includes(j.data.defaults.camera));
          if (j.data.defaults.transition) assert.ok(TRANSITIONS.includes(j.data.defaults.transition));
        }
        const b = brandSchema.safeParse(stripWeights(buildBrand(m.brand, undefined, { slug: "x", name: "X" })));
        assert.ok(b.success, b.success ? "" : JSON.stringify(b.error.issues));
        if (b.success) {
          const c = b.data.colors;
          for (const [nome, cor] of [["text", c.text], ["highlight", c.highlight], ["muted", c.muted]] as const) {
            assert.ok(contrast(cor, c.bg) >= 4.5, `${nome} sobre bg: ${contrast(cor, c.bg).toFixed(2)}`);
            assert.ok(contrast(cor, c.bg2) >= 4.5, `${nome} sobre bg2: ${contrast(cor, c.bg2).toFixed(2)}`);
          }
          assert.ok(contrast(c.textOnSurface, c.surface) >= 4.5);
          assert.ok(MOODS.includes(b.data.audio.mood), `audio.mood ${b.data.audio.mood}`);
          for (const t of b.data.motion.transitions) assert.ok((TRANSITIONS as readonly string[]).includes(t), `transição ${t}`);
          // com defaults.transition fixo, a lista da marca nunca é usada: só faz sentido se for igual
          if (j.success && j.data.defaults.transition) assert.deepEqual(b.data.motion.transitions, [j.data.defaults.transition], "defaults.transition anula motion.transitions");
        }
        const fams = fontPlan(m.brand).map((f) => f.family);
        assert.equal(fams.length, 2);
        for (const f of fams) assert.ok(m.licenses.some((l) => l.kind === "font" && l.name === f), `licença da fonte ${f}`);
        assert.ok(m.licenses.some((l) => l.kind === "voice" && l.name.startsWith(String(j.success && j.data.voice.voiceId))), "licença da voz");
        assert.ok(m.licenses.every((l) => l.url.startsWith("https://")));
      });
});

describe("receitas: segurança do merge e do caminho", () => {
  test("deepMerge ignora __proto__, constructor e prototype", () => {
    const o = deepMerge({}, JSON.parse('{"__proto__":{"x":1},"constructor":{"y":1},"ok":2}'));
    assert.equal(Object.getPrototypeOf(o), Object.prototype);
    assert.deepEqual(Object.keys(o), ["ok"]);
  });
  test("insideDir recusa .., absoluto e a própria pasta", () => {
    const d = join(tmpdir(), "job");
    assert.ok(insideDir(d, "logo.svg"));
    assert.ok(insideDir(d, "img/logo.svg"));
    assert.equal(insideDir(d, "../fora.svg"), undefined);
    assert.equal(insideDir(d, "a/../../fora.svg"), undefined);
    assert.equal(insideDir(d, join(tmpdir(), "x.svg")), undefined);
    assert.equal(insideDir(d, "."), undefined);
  });
});

describe("video new --recipe (pasta temporária, sem baixar fontes)", () => {
  const root = mkdtempSync(join(tmpdir(), "reel recipe "));
  after(() => rmSync(root, { recursive: true, force: true }));
  const cli = (args: string[]) => spawnSync(process.execPath, ["--import", "tsx", p("scripts", "video.ts"), ...args], { cwd: p(), encoding: "utf8" });

  test("gera job e marca da receita, copia o logo, não herda a cor e recusa brand.json existente", () => {
    const cliente = join(root, "cliente");
    mkdirSync(cliente);
    writeFileSync(join(cliente, "logo.svg"), "<svg xmlns='http://www.w3.org/2000/svg'/>");
    writeFileSync(join(cliente, "brand.json"), JSON.stringify({ slug: "acme", name: "Acme", colors: { primary: "#ff0000" }, logo: { light: "logo.svg", plate: "none" }, contact: { site: "acme.com" } }));
    const dir = join(cliente, "promo");
    const r = cli(["new", dir, "--brand", join(cliente, "brand.json"), "--recipe", "dark/noir-frio+curiosidades", "--no-fonts"]);
    assert.equal(r.status, 0, `${r.stdout}
${r.stderr}`);
    const brand = JSON.parse(readFileSync(join(dir, "brand.json"), "utf8"));
    assert.equal(brand.name, "Acme");
    assert.notEqual(brand.colors.primary, "#ff0000");
    assert.ok(existsSync(join(dir, "logo.svg")));
    assert.ok(existsSync(join(dir, "recipe.json")));
    const job = JSON.parse(readFileSync(join(dir, "job.json"), "utf8"));
    assert.notEqual(job.scenes[0].logo, true);
    const again = cli(["new", join(cliente, "promo2"), "--recipe", "dark/noir-frio", "--no-fonts"]);
    assert.equal(again.status, 0, again.stderr);
    mkdirSync(join(cliente, "promo3"));
    writeFileSync(join(cliente, "promo3", "brand.json"), "{}");
    assert.notEqual(cli(["new", join(cliente, "promo3"), "--recipe", "dark/noir-frio", "--no-fonts"]).status, 0);
  });
});
