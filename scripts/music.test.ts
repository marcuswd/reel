import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const py = spawnSync("python", ["-c", "import numpy, scipy"]);
const ff = spawnSync("ffmpeg", ["-version"]);
const ready = py.status === 0 && ff.status === 0;

const brief = { fps: 30, bpm: 70, offsetFrames: 0, totalFrames: 240, mood: "drone", hasVoice: true, scenes: [{ type: "cover", land: 0 }, { type: "statement", land: 120 }] };

function run(dir: string, name: string): string {
  const b = join(dir, "brief.json");
  writeFileSync(b, JSON.stringify(brief));
  const out = join(dir, name);
  const r = spawnSync("python", ["scripts/music.py", b, out], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  return out;
}

test("mood drone: aceito pelo gerador, duração certa, sem clipping, não silencioso, determinístico", { skip: !ready }, () => {
  const dir = mkdtempSync(join(tmpdir(), "drone-"));
  const a = run(dir, "a.mp3");
  const m = spawnSync("ffmpeg", ["-hide_banner", "-i", a, "-af", "volumedetect", "-f", "null", "-"], { encoding: "utf8" }).stderr;
  const max = Number(/max_volume: (-?[\d.]+) dB/.exec(m)?.[1]);
  const mean = Number(/mean_volume: (-?[\d.]+) dB/.exec(m)?.[1]);
  const dur = /Duration: (\d+):(\d+):([\d.]+)/.exec(m)!;
  const secs = Number(dur[1]) * 3600 + Number(dur[2]) * 60 + Number(dur[3]);
  assert.ok(Math.abs(secs - 8) < 0.3, `duração ${secs}`);
  assert.ok(max < 0, `pico ${max}`);
  assert.ok(mean > -50, `silêncio: média ${mean}`);
  assert.ok(statSync(a).size > 1000);
  const b = run(dir, "b.mp3");
  assert.deepEqual(readFileSync(a), readFileSync(b));
});

const briefOf = (mood: string, seed: number) => ({ fps: 30, bpm: 110, offsetFrames: 15, totalFrames: 240, mood, hasVoice: false, seed, scenes: [{ type: "cover", land: 15 }, { type: "list", land: 120 }] });
function gen(dir: string, mood: string, seed: number): { file: string; pattern: number } {
  const b = join(dir, `b-${mood}-${seed}.json`);
  writeFileSync(b, JSON.stringify(briefOf(mood, seed)));
  const out = join(dir, `${mood}-${seed}.mp3`);
  const r = spawnSync("python", ["scripts/music.py", b, out], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  return { file: out, pattern: Number(/padrão (\d)/.exec(r.stdout)?.[1]) };
}
const compare = (a: string, b: string) => {
  const r = spawnSync("python", ["scripts/lib/music-compare.py", a, b], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  const [corr, chroma] = r.stdout.trim().split(" ").map(Number);
  return { corr, chroma };
};

test("cada clima tem 3 padrões escolhidos pela semente; padrões diferentes soam diferentes; mesma semente, mesma trilha", { skip: !ready }, (t) => {
  const dir = mkdtempSync(join(tmpdir(), "music-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const mood of ["upbeat", "corporate", "tech", "calm", "epic", "drone"]) {
    const tr = [0, 4, 5].map((s) => gen(dir, mood, s));
    assert.deepEqual(tr.map((x) => x.pattern), [0, 1, 2], mood);
    for (const [i, j] of [[0, 1], [1, 2], [0, 2]]) {
      const c = compare(tr[i].file, tr[j].file);
      // mesmo padrão com outra melodia fica acima de 0,89 de correlação e 0 de distância nas notas (medido)
      assert.ok(c.corr < 0.95 && c.chroma > 0.004, `${mood} ${i}x${j}: corr ${c.corr}, notas ${c.chroma}`);
    }
    if (mood === "corporate") {
      // antes desta mudança só o drone era determinístico (os outros usavam hash() do Python, que muda por processo)
      const again = gen(mkdirSync(join(dir, "de-novo"), { recursive: true }) ?? join(dir, "de-novo"), mood, 4);
      assert.deepEqual(readFileSync(again.file), readFileSync(tr[1].file), `${mood}: não determinística`);
    }
  }
});
