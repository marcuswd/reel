// pnpm transcribe: --srt relativo à pasta de onde o comando foi chamado (pnpm --dir <motor>) e --model conferido.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { p } from "./lib/env.ts";

const dir = mkdtempSync(join(tmpdir(), "reel-transcribe-"));
after(() => rmSync(dir, { recursive: true, force: true }));

const transcribe = (args: string[]) =>
  new Promise<{ code: number | null; out: string }>((done) => {
    // cwd no motor e INIT_CWD na pasta do cliente, como faz o `pnpm --dir <motor> transcribe ...`
    const c = spawn(process.execPath, ["--import", "tsx", p("scripts", "transcribe.ts"), ...args], { cwd: p(), env: { ...process.env, INIT_CWD: dir } });
    const kill = setTimeout(() => c.kill(), 60000); // se o --model passar adiante, não fica baixando o whisper.cpp
    let out = "";
    c.stdout.on("data", (d) => (out += d));
    c.stderr.on("data", (d) => (out += d));
    c.on("close", (code) => (clearTimeout(kill), done({ code, out })));
  });

test("--srt relativo: lido da pasta do cliente e convertido em palavras", async () => {
  writeFileSync(join(dir, "fala-en.srt"), "1\n00:00:01,000 --> 00:00:02,000\nHello world\n\n2\n00:00:02,500 --> 00:00:03,000\nbye\n");
  const r = await transcribe(["--srt", "fala-en.srt"]);
  assert.equal(r.code, 0, r.out);
  const words = JSON.parse(readFileSync(join(dir, "fala-en.captions.json"), "utf8")) as { text: string; startMs: number }[];
  assert.deepEqual(words.map((w) => w.text), [" Hello", " world", " bye"]);
  assert.equal(words[2].startMs, 2500);
});

test("--model desconhecido para antes de instalar o whisper.cpp", async () => {
  writeFileSync(join(dir, "a.mp4"), "");
  const r = await transcribe(["a.mp4", "--model", "large"]);
  assert.equal(r.code, 1);
  assert.match(r.out, /modelo "large" não existe; use tiny/);
});
