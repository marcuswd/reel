import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, test } from "node:test";
import { jobSchema } from "../../src/core/schema.ts";
import { p } from "./env.ts";
import { voiceKey } from "./resolve.ts";
import { applyAssigns, findScene, retime, sceneKeys } from "./scene-edit.ts";

describe("video scene: puro", () => {
  const scenes = [{ id: "gancho" }, { id: "fato" }, { id: "fim" }];
  test("cena por número (1 em diante) ou id", () => {
    assert.equal(findScene(scenes, "1"), 0);
    assert.equal(findScene(scenes, "fim"), 2);
    assert.match(String(findScene(scenes, "0")), /não existe \(o job tem 3/);
    assert.match(String(findScene(scenes, "4")), /não existe/);
    assert.match(String(findScene(scenes, "outra")), /ids: gancho, fato, fim/);
  });
  test("campos por tipo", () => {
    assert.ok(sceneKeys("dark3d")!.includes("env"));
    assert.ok(!sceneKeys("statement")!.includes("env"));
    assert.equal(sceneKeys("nada"), undefined);
  });
  test("campo=valor: JSON quando dá, texto senão, null apaga; troca de tipo confere os campos do tipo novo", () => {
    const s = { id: "a", type: "dark3d", env: "corredor", title: "x", pause: 1 };
    assert.deepEqual(applyAssigns(s, ["env=planeta", "speed=2", "title=Outro título", "pause=null"]).scene, { id: "a", type: "dark3d", env: "planeta", title: "Outro título", speed: 2 });
    assert.deepEqual(applyAssigns(s, ['marks=[{"label":"1960"}]', "env=linha-do-tempo"]).scene.marks, [{ label: "1960" }]);
    assert.deepEqual(applyAssigns({ id: "a", type: "statement", text: "x" }, ["type=kinetic", "style=stack"]).scene, { id: "a", type: "kinetic", text: "x", style: "stack" });
    assert.equal(s.env, "corredor", "não muta");
    // campo de texto fica texto; troca de tipo tira os campos que o tipo novo não tem
    assert.equal(applyAssigns({ id: "a", type: "statement", text: "x" }, ["text=1960"]).scene.text, "1960");
    const t = applyAssigns(s, ["type=statement", "text=Novo"]);
    assert.deepEqual([t.scene, t.dropped], [{ id: "a", type: "statement", text: "Novo", pause: 1 }, ["env", "title"]]);
  });
  test("recusa campo fora do tipo (o zod descartaria calado), id e atribuição sem =", () => {
    const s = { id: "a", type: "statement", text: "x" };
    assert.match(applyAssigns(s, ["velocidade=2"]).errors[0], /campo "velocidade" não existe em statement/);
    assert.match(applyAssigns(s, ["env=planeta"]).errors[0], /campo "env" não existe/);
    assert.match(applyAssigns(s, ["id=b"]).errors[0], /id não se troca/);
    assert.match(applyAssigns(s, ["solto"]).errors[0], /use campo=valor/);
    assert.match(applyAssigns(s, ["type=nada"]).errors[0], /tipo "nada" não existe/);
  });
  // tempos de 0,8 s: o corte só muda quando a soma passa de um múltiplo
  const frames = (s: Record<string, unknown>) => Math.ceil(((Number(s.duration ?? 3)) + Number(s.duration === undefined ? s.pause ?? 0 : 0)) / 0.8);
  test("mais lenta: pause sobe de 0,5 em 0,5 até o corte mudar; com duration, mexe nela", () => {
    const r = retime({ id: "a", type: "statement", text: "x" }, 1, frames);
    assert.ok("scene" in r);
    if ("scene" in r) assert.equal(r.scene.pause, 0.5);
    const d = retime({ id: "a", type: "statement", text: "x", duration: 3.2, pause: 2 }, 1, frames);
    if ("scene" in d) assert.deepEqual([d.scene.duration, d.scene.pause], [3.7, 2]);
    else assert.fail(d.error);
  });
  test("--faster com locução: duration não desce abaixo da fala (antes sobrepunha duas vozes)", () => {
    const sec = (s: Record<string, unknown>) => Math.round(Number(s.duration) * 30);
    // fala de 5 s: piso 0,25 + 5 + 0,55 = 5,8 s
    const one = retime({ id: "a", type: "statement", text: "x", duration: 7 }, -1, sec, 5.8);
    if ("scene" in one) assert.equal(one.scene.duration, 6.5);
    else assert.fail(one.error);
    const two = retime({ id: "a", type: "statement", text: "x", duration: 6.2 }, -1, sec, 5.8);
    if ("scene" in two) assert.equal(two.scene.duration, 5.8); // para no piso, não em 5,7
    else assert.fail(two.error);
    assert.match((retime({ id: "a", type: "statement", text: "x", duration: 5.8 }, -1, sec, 5.8) as { error: string }).error, /fala gerada dura 5,8 s/);
    // duration já abaixo da fala (o usuário pôs): não desce mais
    assert.ok("error" in retime({ id: "a", type: "statement", text: "x", duration: 4 }, -1, sec, 5.8));
  });
  test("duration curta não cresce no --faster", () => {
    const r = retime({ id: "a", type: "statement", text: "x", duration: 0.3 }, -1, (s) => Math.ceil(Number(s.duration) / 0.1));
    if ("scene" in r) assert.ok(Number(r.scene.duration) <= 0.3);
  });
  test("mais rápida: tira pausa (até apagar) ou duration; sem as duas, pede fala mais curta", () => {
    const r = retime({ id: "a", type: "statement", text: "x", pause: 0.3 }, -1, frames);
    if ("scene" in r) assert.equal(r.scene.pause, undefined);
    else assert.fail(r.error);
    assert.match((retime({ id: "a", type: "statement", text: "x" }, -1, frames) as { error: string }).error, /encurte a fala/);
    // corte que não muda nunca (a fala segura): erro em vez de gravar à toa
    assert.match((retime({ id: "a", type: "statement", text: "x", pause: 1 }, -1, () => 90) as { error: string }).error, /no mínimo/);
    assert.match((retime({ id: "a", type: "statement", text: "x", pause: 10 }, 1, frames) as { error: string }).error, /alongar/);
  });
});

describe("video scene (pasta temporária)", () => {
  const root = mkdtempSync(join(tmpdir(), "reel scene "));
  after(() => rmSync(root, { recursive: true, force: true }));
  const cli = (args: string[]) => spawnSync(process.execPath, ["--import", "tsx", p("scripts", "video.ts"), ...args], { cwd: p(), encoding: "utf8" });
  test("troca o ambiente, alonga, recusa erro sem gravar e mantém o JSON cru", () => {
    const dir = join(root, "job");
    assert.equal(cli(["new", dir, "--recipe", "dark/noir-frio+curiosidades", "--format", "9:16", "--no-fonts"]).status, 0);
    const jf = join(dir, "job.json");
    const j = JSON.parse(readFileSync(jf, "utf8"));
    j.voice = { provider: "none" };
    j.scenes = [{ id: "gancho", type: "dark3d", env: "vazio", text: "Abaixo de mil metros" }, { id: "contexto", type: "dark3d", env: "corredor", title: "Descer" }, { id: "fim", type: "cta", title: "Siga" }];
    writeFileSync(jf, JSON.stringify(j, null, 2));
    const r = cli(["scene", dir, "2", "env=planeta"]);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout + r.stderr, /cena 2 \(contexto\): env "corredor" → "planeta"/);
    const s = cli(["scene", dir, "contexto", "--slower"]);
    assert.equal(s.status, 0, s.stderr);
    const after1 = JSON.parse(readFileSync(jf, "utf8"));
    assert.equal(after1.scenes[1].env, "planeta");
    assert.ok(after1.scenes[1].pause > 0);
    assert.equal(after1.sfx, undefined, "o JSON gravado é o cru, sem os padrões do schema");
    // flag antes da atribuição não engole o campo
    const both = cli(["scene", dir, "1", "--slower", "text=Abaixo de 1000 metros"]);
    assert.equal(both.status, 0, both.stderr);
    const after2 = JSON.parse(readFileSync(jf, "utf8"));
    assert.equal(after2.scenes[0].text, "Abaixo de 1000 metros");
    assert.ok(after2.scenes[0].pause > 0);
    const bad = cli(["scene", dir, "1", "velocidade=2"]);
    assert.notEqual(bad.status, 0);
    assert.notEqual(cli(["scene", dir, "9", "env=poeira"]).status, 0);
    assert.notEqual(cli(["scene", dir, "1", "fogDensity=5"]).status, 0, "fora do limite do schema");
    const nope = cli(["scene", dir, "1", "pause=abc", "--slower"]);
    assert.notEqual(nope.status, 0);
    assert.match(nope.stderr + nope.stdout, /cena ficaria inválida/);
    assert.deepEqual(JSON.parse(readFileSync(jf, "utf8")), after2, "erro não grava");
  });
  test("--faster com locução gerada: para no tempo da fala mais longa entre os idiomas", () => {
    const dir = join(root, "falado");
    assert.equal(cli(["new", dir, "--recipe", "dark/noir-frio+curiosidades", "--format", "9:16", "--no-fonts"]).status, 0);
    const jf = join(dir, "job.json");
    const j = JSON.parse(readFileSync(jf, "utf8"));
    j.voice = { provider: "kokoro", voiceId: "pf_dora" };
    j.langs = ["pt-BR", "en"];
    j.scenes = [{ id: "a", type: "statement", text: "Uma frase", voice: "Uma frase falada", duration: 7 }, { id: "b", type: "statement", text: "Outra" }];
    writeFileSync(jf, JSON.stringify(j, null, 2));
    const job = jobSchema.parse(j);
    // en com fala traduzida: a chave da locução sai do texto traduzido (como o video voice grava)
    mkdirSync(join(dir, "i18n"), { recursive: true });
    writeFileSync(join(dir, "i18n", "en.json"), JSON.stringify({ "a.voice": "A spoken sentence" }));
    const en = jobSchema.parse({ ...j, scenes: [{ ...j.scenes[0], voice: "A spoken sentence" }, j.scenes[1]] });
    const clip = (k: typeof job, seconds: number) => ({ a: { key: voiceKey(k, k.scenes[0]), src: "x.mp3", seconds, words: [] } });
    for (const [lang, k, sec] of [["pt-br", job, 4], ["en", en, 5]] as const) {
      mkdirSync(join(dir, "voice", lang), { recursive: true });
      writeFileSync(join(dir, "voice", lang, "manifest.json"), JSON.stringify(clip(k, sec)));
    }
    // fala mais longa (en): 5 s -> piso 0,27 + 5 + 0,55 = 5,82 s
    for (let k = 0; k < 4; k++) cli(["scene", dir, "a", "--faster"]);
    // o corte cai em tempos da música: para entre o piso e um passo acima dele, nunca abaixo
    const d = JSON.parse(readFileSync(jf, "utf8")).scenes[0].duration;
    assert.ok(d >= 5.82 && d < 6.32, String(d));
    const stuck = cli(["scene", dir, "a", "--faster"]);
    assert.notEqual(stuck.status, 0);
    assert.match(stuck.stderr + stuck.stdout, /fala gerada dura 5,82 s/);
    const hand = cli(["scene", dir, "a", "duration=3"]);
    assert.equal(hand.status, 0, hand.stderr);
    assert.match(hand.stdout + hand.stderr, /menor que a fala gerada \(5,82 s/);
  });
});

