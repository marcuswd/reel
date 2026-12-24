import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { job as jobOf } from "../../src/core/testing.ts";
import { buildCredits, musicCredited, musicTrack, recipeCredits, stockCredit, withCreditLine } from "./credits.ts";

const read = (files: Record<string, string>) => (rel: string) => files[rel.replace(/^\.\//, "")] ?? null;
const withMusic = (music: Record<string, unknown>) => jobOf({ music: { mode: "file", ...music } as never });

describe("créditos", () => {
  test("sem trilha em arquivo nem material de terceiros: nada", () => {
    assert.equal(buildCredits(jobOf(), read({})), null);
    assert.equal(musicTrack(jobOf()), null);
  });
  test("music.credit entra no CREDITOS.md, antes dos créditos de áudio e stock", () => {
    const j = withMusic({ file: "trilha/tema.mp3", credit: "\"Tema\" por Fulano, CC BY 4.0 https://exemplo.org/tema " });
    const out = buildCredits(j, read({ "stock/CREDITS.md": "- foto.jpg: Foto de X\n" }))!;
    assert.match(out, /^- Trilha \(`tema\.mp3`\): "Tema" por Fulano, CC BY 4\.0 https:\/\/exemplo\.org\/tema\n/);
    assert.ok(out.includes("- foto.jpg: Foto de X"));
  });
  test("CREDITS.md da pasta da trilha entra mesmo fora de audio/ e stock/, sem repetir audio/", () => {
    const files = { "musica/CREDITS.md": "- `t.mp3`: \"T\" por Y\n", "audio/CREDITS.md": "- `a.mp3`: \"A\" por Z\n" };
    const out = buildCredits(withMusic({ file: "musica/t.mp3" }), read(files))!;
    assert.ok(out.includes("\"T\" por Y") && out.includes("\"A\" por Z"));
    const once = buildCredits(withMusic({ file: "audio/a.mp3" }), read(files))!;
    assert.equal(once.split("\"A\" por Z").length, 2);
  });
  test("crédito da trilha: music.credit, credits.json ou CREDITS.md da pasta; barras do Windows", () => {
    assert.equal(musicCredited(withMusic({ file: "audio/t.mp3" }), read({})), false);
    assert.equal(musicCredited(withMusic({ file: "audio/t.mp3", credit: "x" }), read({})), true);
    assert.equal(musicCredited(withMusic({ file: "audio\\t.mp3" }), read({ "audio/credits.json": JSON.stringify([{ file: "t.mp3" }]) })), true);
    assert.equal(musicCredited(withMusic({ file: "audio/t.mp3" }), read({ "audio/credits.json": "{quebrado", "audio/CREDITS.md": "- `t.mp3`: ok" })), true);
    assert.equal(musicCredited(withMusic({ file: "t.mp3" }), read({ "CREDITS.md": "- `t.mp3`: ok" })), true);
    assert.equal(musicCredited(withMusic({ file: "https://x/t.mp3" }), read({})), true);
  });
  test("job relocado do render (\"<slug>/…\"): acha a pasta da trilha, inclusive na raiz", () => {
    const files = { "musica/CREDITS.md": "- `t.mp3`: \"T\" por Y\n", "CREDITS.md": "- `r.mp3`: \"R\" por W\n" };
    assert.equal(musicTrack(withMusic({ file: "teste/musica/t.mp3" }), "teste"), "musica/t.mp3");
    assert.ok(buildCredits(withMusic({ file: "teste/musica/t.mp3" }), read(files), "teste")!.includes("\"T\" por Y"));
    assert.ok(buildCredits(withMusic({ file: "teste/r.mp3" }), read(files), "teste")!.includes("\"R\" por W"));
    assert.equal(musicCredited(withMusic({ file: "teste/./musica/t.mp3" }), read(files), "teste"), true);
  });
  test("trilha por URL: music.credit ainda entra", () => {
    assert.match(buildCredits(withMusic({ file: "https://x.org/a/tema.mp3?dl=1", credit: "c" }), read({}))!, /^- Trilha \(`tema\.mp3`\): c/);
  });
  test("CREDITS.md que só cita outro arquivo com o mesmo final não conta como crédito", () => {
    assert.equal(musicCredited(withMusic({ file: "audio/a.mp3" }), read({ "audio/CREDITS.md": "- `data.mp3`: x\n" })), false);
    assert.equal(musicCredited(withMusic({ file: "audio/a.mp3" }), read({ "audio/CREDITS.md": "- a.mp3: x\n" })), true);
    for (const md of ["Trilha a.mp3.", "- **a.mp3**; x", "a.mp3"]) assert.equal(musicCredited(withMusic({ file: "audio/a.mp3" }), read({ "audio/CREDITS.md": md })), true, md);
    assert.match(buildCredits(withMusic({ file: "data:audio/mp3;base64,AAAA", credit: "c" }), read({}))!, /^- Trilha: c/);
  });
  test("recipe.json: base com fonte e voz da receita, trilha gerada e efeitos do motor, antes dos outros créditos", () => {
    const recipe = JSON.stringify({ recipes: ["dark/noir-frio"], licenses: [
      { kind: "font", name: "Barlow Condensed", license: "OFL-1.1", url: "https://fontsource.org/fonts/barlow-condensed" },
      { kind: "voice-engine", name: "Kokoro-82M (kokoro-onnx)", license: "Apache-2.0" },
      { kind: "voice", name: "pm_alex", license: "Apache-2.0" },
    ] });
    const j = jobOf({ music: { mode: "generate", mood: "drone" } as never, voice: { provider: "kokoro", voiceId: "pm_alex" } as never, scenes: [{ id: "a", type: "statement", text: "x", voice: "x" }] as never });
    const out = buildCredits(j, read({ "recipe.json": recipe, "stock/CREDITS.md": "- foto.jpg: Foto de X\n" }))!;
    assert.ok(out.startsWith("- **Fonte tipográfica**: Barlow Condensed, OFL-1.1, https://fontsource.org/fonts/barlow-condensed.\n- **Motor de voz**: Kokoro-82M (kokoro-onnx), Apache-2.0.\n- **Voz**: pm_alex, Apache-2.0.\n"), out);
    assert.match(out, /- \*\*Trilha\*\*: própria, gerada por código do motor \(mood `drone`\)/);
    assert.match(out, /- \*\*Efeitos\*\*: pack próprio do motor\./);
    assert.ok(out.indexOf("Efeitos") < out.indexOf("foto.jpg"));
  });
  test("sem recipe.json (ou inválido) nada muda; pack próprio e trilha em arquivo não viram linha de motor", () => {
    assert.equal(recipeCredits(jobOf(), null), null);
    assert.equal(recipeCredits(jobOf(), "{quebrado"), null);
    const j = jobOf({ music: { mode: "file", file: "a.mp3" } as never, sfx: { pack: "sfx" } as never });
    assert.equal(recipeCredits(j, JSON.stringify({ licenses: [] })), null);
    assert.equal(buildCredits(jobOf(), read({})), null);
    // voz da receita só com o mesmo motor, a mesma voz e alguma fala
    const lic = JSON.stringify({ licenses: [{ kind: "voice-engine", name: "Kokoro-82M", license: "Apache-2.0" }, { kind: "voice", name: "pm_alex (pt-BR)", license: "Apache-2.0" }] });
    const speak = [{ id: "a", type: "statement", text: "x", voice: "x" }] as never;
    assert.equal(recipeCredits(jobOf({ voice: { provider: "elevenlabs", voiceId: "abc" } as never, music: { mode: "none" } as never, scenes: speak }), lic), "- **Efeitos**: pack próprio do motor.\n");
    assert.ok(!recipeCredits(jobOf({ voice: { provider: "kokoro", voiceId: "pf_dora" } as never, scenes: speak }), lic)!.includes("pm_alex"));
    assert.ok(!recipeCredits(jobOf({ voice: { provider: "kokoro", voiceId: "pm_alex" } as never }), lic)!.includes("Kokoro")); // sem cena com fala
    assert.ok(recipeCredits(jobOf({ voice: { provider: "kokoro", voiceId: "pt-BR=pm_alex,en=am_adam" } as never, scenes: speak }), lic)!.includes("pm_alex")); // voz por idioma
    // sem locução, a voz da receita sai
    const noVoice = recipeCredits(jobOf(), JSON.stringify({ licenses: [{ kind: "voice", name: "pm_alex", license: "Apache-2.0" }, { kind: "font", name: "Inter", license: "OFL-1.1" }] }))!;
    assert.ok(!noVoice.includes("pm_alex") && noVoice.includes("Inter"));
  });
});

describe("media get: crédito do banco", () => {
  const base = { source: "pexels", id: "1", author: "Ana", page: "https://pexels.com/1", license: "Pexels License", date: "2026-12-23" };
  test("só o nome do arquivo, nunca o caminho da máquina (ia parar no CREDITOS.md do cliente)", () => {
    for (const path of ["C:\\Users\\marcu\\clientes\\acme\\videos\\promo\\stock\\foto.jpg", "/home/x/clientes/acme/videos/promo/stock/foto.jpg"]) {
      const c = stockCredit([], { ...base, path }, "photo");
      assert.equal(c.list[0].file, "foto.jpg");
      assert.equal(c.line, "- foto.jpg: Foto de Ana no Pexels (https://pexels.com/1) · Pexels License\n");
    }
  });
  test("baixar de novo o mesmo nome troca a entrada do json", () => {
    const first = stockCredit([], { ...base, path: "/x/stock/foto.jpg" }, "photo").list;
    const again = stockCredit(first, { ...base, id: "2", path: "/x/stock/foto.jpg" }, "video");
    assert.deepEqual(again.list.map((x) => x.id), ["2"]);
    // md: a linha antiga do mesmo arquivo sai; as dos outros (e a imagem por IA) ficam
    const md = "- outra.jpg: Foto de Bia no Pixabay (u) · CC0\n- foto.jpg: Foto de Ana no Pexels (https://pexels.com/1) · Pexels License\n- fundo.jpg: imagem gerada por IA\n";
    const m = stockCredit([], { ...base, author: "Caio", path: "/x/stock/foto.jpg" }, "photo", md).md;
    assert.equal(m, "- outra.jpg: Foto de Bia no Pixabay (u) · CC0\n- fundo.jpg: imagem gerada por IA\n- foto.jpg: Foto de Caio no Pexels (https://pexels.com/1) · Pexels License\n");
    assert.match(again.line, /^- foto\.jpg: Vídeo de Ana/);
  });
});

test("media gen de novo com o mesmo --out: troca a linha do CREDITS.md (antes ficavam duas, uma com seed antiga)", () => {
  const l1 = '- fundo.jpg: imagem gerada por IA (FLUX.1 schnell), seed 1: "mar"\n';
  const l2 = '- fundo.jpg: imagem gerada por IA (FLUX.1 schnell), seed 2: "mar à noite"\n';
  const outra = "- fundo-2.jpg: imagem gerada por IA, seed 3\n";
  let md = withCreditLine("", "fundo.jpg", l1);
  md = withCreditLine(md + outra, "fundo.jpg", l2);
  assert.equal(md, outra + l2);
  assert.equal(withCreditLine("# Créditos\n\n- b.jpg: y\n", "a.jpg", "- a.jpg: x\n"), "# Créditos\n\n- b.jpg: y\n- a.jpg: x\n");
});
