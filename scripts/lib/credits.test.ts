import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { job as jobOf } from "../../src/core/testing.ts";
import { buildCredits, musicCredited, musicTrack } from "./credits.ts";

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
});
