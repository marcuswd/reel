import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, test } from "node:test";
import { job as jobOf } from "../../src/core/testing.ts";
import { applyI18n, extractStrings, loadVoice, matchLangs, sceneIdOf, voiceKey } from "./resolve.ts";
import { useWorkspace } from "./workspace.ts";

/** Aplica um dicionário de tradução num job dentro de uma pasta temporária. */
const translate = (j: ReturnType<typeof jobOf>, dict: Record<string, string>) => {
  const dir = mkdtempSync(join(tmpdir(), "reel i18n "));
  try {
    mkdirSync(join(dir, "i18n"));
    writeFileSync(join(dir, "brand.json"), "{}");
    writeFileSync(join(dir, "job.json"), JSON.stringify({ slug: "teste", brand: "x" }));
    writeFileSync(join(dir, "i18n", "en.json"), JSON.stringify(dict));
    useWorkspace(dir);
    return applyI18n(j, "en");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};

describe("i18n", () => {
  test("prefixo e sufixo do chart entram e se traduzem", () => {
    const j = jobOf({ scenes: [{ id: "g", type: "chart", title: "Vendas", prefix: "R$ ", suffix: " mil", items: [{ label: "Jan", value: 1 }] }] });
    const s = extractStrings(j);
    assert.equal(s["g.prefix"], "R$ ");
    assert.equal(s["g.suffix"], " mil");
    const { job: en, missing } = translate(j, { "g.title": "Sales", "g.prefix": "$", "g.suffix": "k", "g.items.0.label": "Jan" });
    const sc = en.scenes[0] as { title?: string; prefix?: string; suffix?: string };
    assert.deepEqual([sc.title, sc.prefix, sc.suffix], ["Sales", "$", "k"]);
    assert.deepEqual(missing, []);
  });
  test("id de cena com ponto: a tradução chega na cena certa", () => {
    const j = jobOf({ scenes: [{ id: "cap", type: "statement", text: "Início" }, { id: "cap.1", type: "statement", text: "Primeiro" }] });
    assert.deepEqual(Object.keys(extractStrings(j)).filter((k) => k.startsWith("cap")), ["cap.text", "cap.1.text"]);
    const { job: en, missing } = translate(j, { "cap.text": "Start", "cap.1.text": "First" });
    assert.deepEqual(en.scenes.map((s) => (s as { text?: string }).text), ["Start", "First"]);
    assert.deepEqual(missing, []);
  });
  test("dono da chave: id mais longo; sem dono, nada", () => {
    assert.equal(sceneIdOf("a.b.title", ["a", "a.b"]), "a.b");
    assert.equal(sceneIdOf("a.title", ["a", "a.b"]), "a");
    assert.equal(sceneIdOf("ab.title", ["a"]), undefined);
  });
  test("chave vazia cai no original e conta como faltando", () => {
    const j = jobOf({ scenes: [{ id: "a", type: "statement", text: "Olá" }] });
    const { job: en, missing } = translate(j, { "a.text": "" });
    assert.equal((en.scenes[0] as { text: string }).text, "Olá");
    assert.deepEqual(missing, ["a.text"]);
    assert.equal(en.lang, "en");
  });
});

test("--lang: casa com os idiomas do job sem caixa (pt-br = pt-BR) e devolve os que o job não tem", () => {
  assert.deepEqual(matchLangs("pt-br", ["pt-BR", "en"]), { langs: ["pt-BR"], bad: [] });
  assert.deepEqual(matchLangs(" EN , pt-BR,en", ["pt-BR", "en"]), { langs: ["en", "pt-BR"], bad: [] });
  assert.deepEqual(matchLangs("fr,en", ["pt-BR", "en"]), { langs: ["en"], bad: ["fr"] });
  assert.deepEqual(matchLangs("", ["pt-BR"]), { langs: [], bad: [] });
});

test("locução: o caminho sai do slug atual (job copiado e renomeado guardava o slug antigo no manifest)", () => {
  const dir = mkdtempSync(join(tmpdir(), "reel voz "));
  try {
    const j = jobOf({ slug: "novo", voice: { provider: "piper" }, scenes: [{ id: "a", type: "statement", text: "Oi", voice: "Olá" }] });
    writeFileSync(join(dir, "brand.json"), "{}");
    writeFileSync(join(dir, "job.json"), JSON.stringify({ slug: "novo", brand: "brand.json" }));
    mkdirSync(join(dir, "voice", "pt-br"), { recursive: true });
    writeFileSync(join(dir, "voice", "pt-br", "a.mp3"), "x");
    const clip = { key: voiceKey(j, j.scenes[0]), src: "antigo/voice/pt-br/a.mp3", seconds: 1.2, words: [] };
    writeFileSync(join(dir, "voice", "pt-br", "manifest.json"), JSON.stringify({ a: clip }));
    useWorkspace(dir);
    assert.deepEqual(loadVoice(j, "pt-BR"), { a: { src: "novo/voice/pt-br/a.mp3", seconds: 1.2, words: [] } });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
