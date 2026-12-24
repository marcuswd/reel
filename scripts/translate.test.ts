// pnpm video translate: tradução de um original que mudou depois é avisada (build e check) até ser retraduzida ou aceita.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { p } from "./lib/env.ts";

const root = mkdtempSync(join(tmpdir(), "reel-translate-"));
after(() => rmSync(root, { recursive: true, force: true }));
const job = join(root, "promo");
const env = { ...process.env, DEEPL_API_KEY: "", ANTHROPIC_API_KEY: "", OPENAI_API_KEY: "" }; // sem tradução automática
const video = (args: string[]) => {
  const r = spawnSync(process.execPath, ["--import", "tsx", p("scripts", "video.ts"), ...args], { cwd: p(), encoding: "utf8", env, timeout: 120000 });
  return { code: r.status, out: `${r.stdout}${r.stderr}` };
};
const readJ = (f: string) => JSON.parse(readFileSync(join(job, f), "utf8")) as Record<string, unknown>;
const writeJ = (f: string, v: unknown) => writeFileSync(join(job, f), JSON.stringify(v, null, 2));

test("original editado depois da tradução: aviso, a tradução fica, --accept resolve", () => {
  writeFileSync(join(root, "brand.json"), JSON.stringify({
    slug: "cliente", name: "Cliente",
    colors: { bg: "#101418", bg2: "#1d2733", surface: "#ffffff", text: "#ffffff", textOnSurface: "#101418", muted: "#a8b3c2", primary: "#2563eb", accent: "#f59e0b", highlight: "#f59e0b", palette: ["#2563eb", "#f59e0b"] },
    fonts: { heading: { family: "Inter" }, body: { family: "Inter" } },
  }));
  mkdirSync(job);
  assert.equal(video(["new", job, "--brand", "cliente", "--format", "9:16"]).code, 0);
  const j = readJ("job.json") as { music: unknown; scenes: { id: string; title?: string }[] };
  j.music = { mode: "none" };
  j.scenes = j.scenes.filter((s) => typeof s.title === "string").slice(0, 1);
  const id = j.scenes[0].id;
  writeJ("job.json", j);

  // 1ª tradução (à mão): o comando cria as chaves vazias, a pessoa preenche
  assert.equal(video(["translate", job, "--to", "en"]).code, 0);
  writeJ("i18n/en.json", { ...readJ("i18n/en.json"), [`${id}.title`]: "Old title in English" });
  assert.doesNotMatch(video(["check", job]).out, /original que mudou/);

  // o original muda: build e check avisam; a tradução não é apagada
  j.scenes[0].title = "Título novo depois da tradução";
  writeJ("job.json", j);
  const t = video(["translate", job, "--to", "en"]);
  assert.equal(t.code, 0, t.out);
  assert.match(t.out, new RegExp(`en: 1 tradução\\(ões\\) de um original que mudou depois.*${id}\\.title`));
  assert.equal(readJ("i18n/en.json")[`${id}.title`], "Old title in English");
  assert.match(video(["check", job]).out, new RegExp(`! en: 1 tradução\\(ões\\).*${id}\\.title`));

  // chave que não está desatualizada: erro, nada muda
  const bad = video(["translate", job, "--to", "en", "--accept", "_title"]);
  assert.equal(bad.code, 1);
  assert.match(bad.out, /não estão desatualizadas em en: _title/);

  // --accept com --auto, ou chaves separadas por espaço: erro, nada muda
  assert.match(video(["translate", job, "--to", "en", "--accept", "--auto"]).out, /use --accept ou --auto, não os dois/);
  const spaced = video(["translate", job, "--to", "en", "--accept", `${id}.title`, "_title"]);
  assert.equal(spaced.code, 1);
  assert.match(spaced.out, /separadas por vírgula, sem espaço: --accept .*\.title,_title/);

  // corrigida à mão e aceita: o aviso some
  writeJ("i18n/en.json", { ...readJ("i18n/en.json"), [`${id}.title`]: "New title" });
  const ok = video(["translate", job, "--to", "en", "--accept"]);
  assert.equal(ok.code, 0, ok.out);
  assert.match(ok.out, new RegExp(`1 tradução\\(ões\\) aceita\\(s\\).*${id}\\.title`));
  assert.equal(readJ("i18n/en.source.json")[`${id}.title`], "Título novo depois da tradução");
  assert.doesNotMatch(video(["check", job]).out, /original que mudou/);
});
