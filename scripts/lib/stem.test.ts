import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { after, describe, test } from "node:test";
import { freeStem, lastDeliveryDay, latestMp4 } from "./stem.ts";

const has = (...names: string[]) => (f: string) => names.some((n) => f === join("/d", n));

describe("freeStem", () => {
  test("pasta vazia: o nome como está", () => {
    assert.equal(freeStem("/d", "promo-9x16-pt-br", has()), "promo-9x16-pt-br");
  });
  test("render anterior sem legenda: o novo ganha -v2 em tudo (antes o .srt novo ficava sem sufixo, pareado com o mp4 antigo)", () => {
    assert.equal(freeStem("/d", "promo-9x16-pt-br", has("promo-9x16-pt-br.mp4", "promo-9x16-pt-br-thumb.png")), "promo-9x16-pt-br-v2");
  });
  test("qualquer arquivo da entrega ocupa o nome; pula versões já usadas", () => {
    assert.equal(freeStem("/d", "a", has("a.vtt")), "a-v2");
    assert.equal(freeStem("/d", "a", has("a.mp4", "a-v2.mp4", "a-v3.srt")), "a-v4");
  });
});

describe("video qc: qual entrega revisar", () => {
  const root = mkdtempSync(join(tmpdir(), "reel entregas "));
  after(() => rmSync(root, { recursive: true, force: true }));
  const put = (f: string, age = 0) => {
    mkdirSync(join(f, ".."), { recursive: true });
    writeFileSync(f, "x");
    const t = Date.now() / 1000 - age;
    utimesSync(f, t, t);
  };
  test("última pasta de data; arquivo solto em entregas/ não conta (antes: ENOTDIR)", () => {
    assert.equal(lastDeliveryDay(join(root, "nada")), undefined);
    put(join(root, "2026-12-01", "a.mp4"));
    put(join(root, "2026-12-23", "a.mp4"));
    put(join(root, "desktop.ini"));
    put(join(root, "notas.txt"));
    mkdirSync(join(root, "rascunhos"));
    assert.equal(lastDeliveryDay(root), "2026-12-23");
  });
  test("de cada formato e idioma, só o mp4 mais novo (antes a v1 com defeito reprovava o qc)", () => {
    const day = join(root, "2026-12-24");
    put(join(day, "job-16x9-pt-br.mp4"), 300);
    put(join(day, "job-16x9-pt-br-v2.mp4"), 100);
    put(join(day, "job-9x16-pt-br.mp4"), 200);
    put(join(day, "job-16x9-pt-br.srt"));
    assert.deepEqual(latestMp4(day).map((f) => basename(f)).sort(), ["job-16x9-pt-br-v2.mp4", "job-9x16-pt-br.mp4"]);
    assert.deepEqual(latestMp4(day, (x) => x.startsWith("job-9x16")).map((f) => basename(f)), ["job-9x16-pt-br.mp4"]);
    // o freeStem reusa o menor nome livre: apagado o x.*, o render seguinte sai x.mp4, mais novo que o x-v2.mp4
    const re = join(root, "2026-12-25");
    put(join(re, "job-1x1-en.mp4"), 10);
    put(join(re, "job-1x1-en-v2.mp4"), 500);
    assert.deepEqual(latestMp4(re).map((f) => basename(f)), ["job-1x1-en.mp4"]);
  });
});
