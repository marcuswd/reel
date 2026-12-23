import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, test } from "node:test";
import { p } from "./lib/env.ts";
// @ts-expect-error módulo .mjs sem tipos
import { getJson, openverseQuery, retryWait } from "./audio.mjs";

const res = (status: number, body: unknown = {}, headers: Record<string, string> = {}) => new Response(JSON.stringify(body), { status, headers });

describe("audio:search", () => {
  test("Openverse: efeitos sem category (sound_effect devolvia vazio); música com category=music", () => {
    const sfx = openverseQuery({ q: "whoosh", type: "sfx", limit: 8 });
    assert.equal(sfx.get("category"), null);
    assert.equal(sfx.get("q"), "whoosh");
    assert.equal(sfx.get("page_size"), "16");
    assert.equal(openverseQuery({ q: "x", type: "music", limit: 30 }).get("category"), "music");
    assert.equal(openverseQuery({ q: "x", type: "music", limit: 30 }).get("page_size"), "40");
  });
  test("retryWait: Retry-After em segundos, limitado entre 1 e 20 s", () => {
    assert.equal(retryWait("3"), 3000);
    assert.equal(retryWait("0"), 1000);
    assert.equal(retryWait("600"), 20000);
    assert.equal(retryWait(null), 5000);
  });
  test("429 e depois 200: tenta de novo uma vez", async () => {
    const seq = [res(429, {}, { "retry-after": "2" }), res(200, { results: [1] })];
    const waits: number[] = [];
    const j = await getJson("https://api.openverse.org/v1/audio/?q=x", { fetch: async () => seq.shift()!, sleep: async (ms: number) => void waits.push(ms) });
    assert.deepEqual(j, { results: [1] });
    assert.deepEqual(waits, [2000]);
  });
  test("429 persistente: erro diz o que fazer e esconde o token", async () => {
    await assert.rejects(
      getJson("https://freesound.org/apiv2/search/text/?token=SEGREDO&q=x", { fetch: async () => res(429), sleep: async () => {} }),
      (e: Error) => /limite de pedidos/.test(e.message) && /FREESOUND_TOKEN/.test(e.message) && !e.message.includes("SEGREDO"),
    );
  });
  test("chamado por symlink (como numa cópia com link) ainda roda como comando; importado, fica quieto", () => {
    const dir = mkdtempSync(join(tmpdir(), "audio-link-"));
    try {
      const link = join(dir, "audio.mjs");
      try { symlinkSync(p("scripts", "audio.mjs"), link); } catch { return; } // Windows sem permissão de symlink
      const r = spawnSync(process.execPath, [link], { encoding: "utf8" });
      assert.equal(r.status, 1);
      assert.match(r.stderr, /comandos: search \| get/);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
});
