import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { props, words } from "./testing";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { kineticWordFrames } from "./kinetic";
import { SFX_VARIANTS, countWords, fnv1a, musicBrief, onScreenShare, pickSfxFiles, planTimeline, readingSeconds, sfxCandidates, sfxFile, sfxSeed, speechSeconds, stripMarks, endsSentence } from "./timeline";

const onBeat = (frame: number, T: number, beat: number) => {
  const k = (frame - T) / beat;
  return Math.abs(k - Math.round(k)) * beat <= 0.5 + 1e-9; // arredondado ao frame mais próximo do tempo
};

describe("texto", () => {
  test("colchetes de destaque não contam", () => {
    assert.equal(stripMarks("Fale com a [gente]"), "Fale com a gente");
    assert.equal(countWords("Fale com a [gente]", undefined, "  de novo "), 6);
  });
});

describe("duração por cena", () => {
  test("texto mais longo dura mais; nunca abaixo do mínimo do tipo", () => {
    const curto = readingSeconds({ id: "a", type: "statement", text: "Oi" }, "normal");
    const longo = readingSeconds({ id: "a", type: "statement", text: "uma frase bem mais longa com muitas palavras para ler com calma" }, "normal");
    assert.ok(longo > curto);
    assert.equal(readingSeconds({ id: "a", type: "screen", src: "x.png", title: "Oi" }, "fast"), 4.5);
  });
  test("ritmo calm alonga e fast encurta", () => {
    const s = { id: "a", type: "statement" as const, text: "uma frase com várias palavras para medir o ritmo de leitura" };
    assert.ok(readingSeconds(s, "calm") > readingSeconds(s, "normal"));
    assert.ok(readingSeconds(s, "fast") < readingSeconds(s, "normal"));
  });
  test("duration força a duração, arredondada para cima ao tempo", () => {
    // 120 bpm a 30 fps: 15 frames por tempo; 4 s = 120 frames = 8 tempos
    const p = planTimeline(props({ job: { music: { mode: "generate", bpm: 120, volume: 0.9 }, scenes: [{ id: "a", type: "statement", text: "x", duration: 4 }, { id: "b", type: "logo" }] } }));
    assert.equal(p.beat, 15);
    assert.equal(p.scenes[1].land - p.scenes[0].land, 120);
  });
  test("cena com locução cobre a fala com respiro", () => {
    const voice = { ideia: { src: "v.mp3", seconds: 6, words: words("um dois três") } };
    const p = planTimeline(props({ voice }));
    const s = p.scenes[1];
    const util = p.scenes[2].land - s.land;
    assert.ok(util >= (s.voiceAt - p.T) + 6 * p.fps, `útil ${util} < fala`);
  });
});

describe("cortes no tempo da música", () => {
  for (const [nome, music, brandBpm] of [
    ["bpm do job", { mode: "generate" as const, bpm: 128, volume: 0.9 }, undefined],
    ["bpm da marca", { mode: "generate" as const, volume: 0.9 }, 96],
  ] as const) {
    test(nome, () => {
      const p = planTimeline(props({ job: { music }, brand: brandBpm ? { audio: { mood: "calm", bpm: brandBpm } } : {} }));
      assert.equal(p.bpm, music.bpm ?? brandBpm);
      for (const s of p.scenes) assert.ok(onBeat(s.land, p.T, p.beat), `${s.id} assenta em ${s.land}, fora do tempo`);
      assert.ok(onBeat(p.total, p.T, p.beat), "fim fora do tempo");
    });
  }
  test("sem música: meio segundo por tempo e bpm nulo", () => {
    const p = planTimeline(props({ job: { music: { mode: "none", volume: 0.9 } } }));
    assert.equal(p.bpm, null);
    assert.equal(p.beat, p.fps / 2);
  });
  test("cenas encadeadas: cada uma começa T frames antes da anterior terminar", () => {
    const p = planTimeline(props());
    assert.equal(p.scenes[0].start, 0);
    for (let i = 1; i < p.scenes.length; i++) assert.equal(p.scenes[i - 1].start + p.scenes[i - 1].frames, p.scenes[i].start + p.T);
    const last = p.scenes.at(-1)!;
    assert.equal(p.total, last.start + last.frames);
  });
  test("primeira cena sem transição; transição de job é respeitada", () => {
    const p = planTimeline(props({ job: { defaults: { transition: "wipe" } } }));
    assert.equal(p.scenes[0].transition, "none");
    assert.ok(p.scenes.slice(1).every((s) => s.transition === "wipe"));
  });
});

describe("efeitos", () => {
  test("no máximo um a cada 0,25 s (exceto o riser)", () => {
    const p = planTimeline(props({ job: { scenes: [
      { id: "a", type: "cover", title: "x", logo: true },
      { id: "b", type: "list", title: "x", items: ["1", "2", "3", "4", "5", "6", "7", "8"] },
      { id: "c", type: "stats", items: [{ value: 1, label: "a" }, { value: 2, label: "b" }, { value: 3, label: "c" }] },
      { id: "d", type: "logo" },
    ] } }));
    const gap = Math.round(p.fps * 0.25);
    const fx = p.sfx.filter((s) => s.name !== "riser");
    for (let i = 1; i < fx.length; i++) assert.ok(fx[i].frame - fx[i - 1].frame >= gap, `${fx[i - 1].name}@${fx[i - 1].frame} e ${fx[i].name}@${fx[i].frame}`);
    assert.ok(p.sfx.some((s) => s.name === "riser"), "fecho com logo pede riser");
  });
  test("candidatos contêm todo efeito do plano (antes do corte por proximidade)", () => {
    const p = planTimeline(props());
    const all = sfxCandidates(p.scenes, p.T);
    assert.ok(all.length >= p.sfx.length);
    for (const e of p.sfx) assert.ok(all.some((c) => c.frame === e.frame && c.name === e.name), `${e.name}@${e.frame}`);
  });
  test("sfx desligado: nenhum efeito", () => {
    assert.equal(planTimeline(props({ job: { sfx: { enabled: false, pack: "_lib/sfx", volume: 1 } } })).sfx.length, 0);
  });
});

describe("variações de efeitos", () => {
  const many = { scenes: Array.from({ length: 10 }, (_, i) => ({ id: `s${i}`, type: "list" as const, title: "x", items: ["1", "2", "3"] })) };
  const files = (over: Record<string, unknown>) => planTimeline(props({ job: { ...many, ...over } as never })).sfx.map((e) => e.file ?? e.name);
  test("cada nome do pack padrão tem 3 arquivos diferentes em public/_lib/sfx", () => {
    const dir = join(import.meta.dirname, "..", "..", "public", "_lib", "sfx");
    for (const [name, n] of Object.entries(SFX_VARIANTS)) {
      assert.ok(n >= 3, name);
      const all = [name, ...Array.from({ length: n - 1 }, (_, k) => `${name}.${k + 2}`)].map((f) => join(dir, `${f}.mp3`));
      for (const f of all) assert.ok(existsSync(f), f);
      assert.equal(new Set(all.map((f) => readFileSync(f).toString("base64"))).size, n, `${name}: variações iguais`);
    }
  });
  test("os arquivos do pack abrem no ffprobe sem forçar o formato", (t) => {
    if (spawnSync("ffprobe", ["-version"]).status !== 0) return t.skip("ffprobe ausente");
    const dir = join(import.meta.dirname, "..", "..", "public", "_lib", "sfx");
    for (const [name, n] of Object.entries(SFX_VARIANTS))
      for (const f of [name, ...Array.from({ length: n - 1 }, (_, k) => `${name}.${k + 2}`)]) {
        const r = spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", join(dir, `${f}.mp3`)], { encoding: "utf8" });
        assert.ok(r.status === 0 && Number(r.stdout) > 0, `${f}.mp3: ${r.stderr}`);
      }
  });
  test("mesma semente, mesma escolha; semente diferente, outra; usa as 3 variações", () => {
    const a = files({ sfx: { enabled: true, pack: "_lib/sfx", volume: 1, seed: 7 } });
    assert.deepEqual(a, files({ sfx: { enabled: true, pack: "_lib/sfx", volume: 1, seed: 7 } }));
    assert.notDeepEqual(a, files({ sfx: { enabled: true, pack: "_lib/sfx", volume: 1, seed: 8 } }));
    assert.ok(a.some((f) => !f.includes(".")) && a.some((f) => f.endsWith(".2")) && a.some((f) => f.endsWith(".3")), a.join(" "));
  });
  test("sem seed sai do slug; seed 0 só usa os arquivos base", () => {
    assert.equal(sfxSeed({ slug: "abc", sfx: {} }), fnv1a("abc"));
    assert.deepEqual(files({ slug: "abc" }), files({ slug: "abc", sfx: { enabled: true, pack: "_lib/sfx", volume: 1, seed: fnv1a("abc") } }));
    assert.ok(files({ sfx: { enabled: true, pack: "_lib/sfx", volume: 1, seed: 0 } }).every((f) => !f.includes(".")));
  });
  test("pack próprio, scene.sfx e nome fora do pack tocam literal", () => {
    assert.ok(files({ sfx: { enabled: true, pack: "meu/sfx", volume: 1, seed: 7 } }).every((f) => !f.includes(".")));
    const ev = [{ frame: 1, name: "whoosh", volume: 1, scene: "a", own: true }, { frame: 2, name: "boom", volume: 1, scene: "a" }];
    assert.deepEqual(pickSfxFiles(ev, { slug: "x", sfx: { pack: "_lib/sfx", seed: 5 } }), ev);
  });
  test("escolha é por cena: mudar uma cena não muda os efeitos das outras", () => {
    const seed = 3;
    assert.equal(sfxFile("pop", seed, "s4", 0), sfxFile("pop", seed, "s4", 0));
    const base = planTimeline(props({ job: { ...many, sfx: { enabled: true, pack: "_lib/sfx", volume: 1, seed } } as never })).sfx;
    const changed = { scenes: [{ id: "novo", type: "statement" as const, text: "outra" }, ...many.scenes.slice(1)] };
    const other = planTimeline(props({ job: { ...changed, sfx: { enabled: true, pack: "_lib/sfx", volume: 1, seed } } as never })).sfx;
    const of = (l: typeof base, id: string) => l.filter((e) => e.scene === id).map((e) => `${e.name}:${e.file}`);
    for (const id of ["s3", "s6", "s9"]) assert.deepEqual(of(other, id), of(base, id), id);
  });
});

describe("pausa por cena", () => {
  const scenes = (pause?: number, extra: Record<string, unknown> = {}) => [
    { id: "a", type: "statement", text: "Uma frase curta", ...(pause !== undefined ? { pause } : {}), ...extra },
    { id: "b", type: "statement", text: "Outra frase" },
  ];
  const len = (j: Record<string, unknown>, voice = {}) => {
    const p = planTimeline(props({ job: j as never, voice }));
    return { a: p.scenes[0].frames, b: p.scenes[1].frames, fps: p.fps, beat: p.beat, total: p.total };
  };
  test("soma cerca de N s à cena, arredondado em tempos; a cena seguinte não muda", () => {
    const base = len({ scenes: scenes() });
    const longer = len({ scenes: scenes(2) });
    const added = (longer.a - base.a) / longer.fps;
    assert.ok(added >= 2 - longer.beat / longer.fps && added <= 2 + longer.beat / longer.fps, `somou ${added} s`);
    assert.equal(longer.b, base.b);
    assert.equal(longer.total - base.total, longer.a - base.a);
  });
  test("com locução, soma depois do piso da fala; locução continua no mesmo ponto", () => {
    const voice = { a: { src: "v.mp3", seconds: 6, words: [] } };
    const p0 = planTimeline(props({ job: { scenes: scenes() } as never, voice }));
    const p1 = planTimeline(props({ job: { scenes: scenes(3) } as never, voice }));
    const added = (p1.scenes[0].frames - p0.scenes[0].frames) / p1.fps;
    assert.ok(added >= 3 - p1.beat / p1.fps, `somou ${added} s`);
    assert.equal(p1.scenes[0].voiceAt, p0.scenes[0].voiceAt);
    assert.deepEqual(p1.speech[0], p0.speech[0]);
  });
  test("kinetic: as palavras entram nos mesmos quadros com ou sem pausa (a pausa fica no fim)", () => {
    for (const n of [8, 9, 15]) {
    const text = Array.from({ length: n }, (_, i) => `p${i}`).join(" ");
    const plan = (pause?: number) => planTimeline(props({ job: { scenes: [{ id: "k", type: "kinetic", text, ...(pause !== undefined ? { pause } : {}) }, { id: "b", type: "statement", text: "fim" }] } as never }));
    const starts = (pause?: number) => {
      const p = plan(pause).scenes[0];
      return { at: kineticWordFrames(n, { landLocal: p.land - p.start, frames: p.frames - p.pause, fps: 30, beat: plan(pause).beat }), p };
    };
    const a = starts();
    assert.equal(a.p.pause, 0);
    for (const pause of [0.2, 0.5, 1, 2, 3, 7.5]) {
      const b = starts(pause);
      assert.equal(b.p.frames - b.p.pause, a.p.frames, `pause ${pause}: sem a pausa a cena é a de antes`);
      assert.deepEqual(b.at, a.at, `pause ${pause}`);
      assert.ok(b.p.frames - b.at[n - 1] >= a.p.frames - a.at[n - 1], `pause ${pause}`);
    }
    }
  });
  test("duration explícita manda: pausa ignorada", () => {
    assert.equal(len({ scenes: scenes(4, { duration: 5 }) }).a, len({ scenes: scenes(undefined, { duration: 5 }) }).a);
  });
});

describe("brief da trilha", () => {
  test("semente: music.seed do job ou o hash do slug", () => {
    const a = props({ job: { slug: "abc" } });
    assert.equal(musicBrief(a, planTimeline(a)).seed, fnv1a("abc"));
    const b = props({ job: { slug: "abc", music: { mode: "generate", volume: 0.9, seed: 0 } } });
    assert.equal(musicBrief(b, planTimeline(b)).seed, 0);
  });
});

describe("legendas", () => {
  test("palavras da locução ganham o deslocamento da cena", () => {
    const voice = { ideia: { src: "v.mp3", seconds: 1.5, words: words("olá mundo", 0, 500) } };
    const p = planTimeline(props({ voice }));
    const s = p.scenes[1];
    const from = ((s.start + s.voiceAt) / p.fps) * 1000;
    assert.deepEqual(p.captions.map((c) => [c.text, c.startMs]), [["olá", from], ["mundo", from + 500]]);
    assert.deepEqual(p.speech, [{ from: s.start + s.voiceAt, to: s.start + s.voiceAt + 45 }]);
  });
  test("vídeo falado: aplica o trim e corta o que passa da cena", () => {
    const scenes = [{ id: "fala", type: "media" as const, media: { src: "v.mp4", trim: 1, muted: false }, duration: 2 }, { id: "fim", type: "logo" as const }];
    const clip = words("a b c d e f g h", 0, 500); // 0 a 4 s no clipe
    const p = planTimeline(props({ job: { scenes }, clipCaptions: { fala: clip } }));
    const s = p.scenes[0];
    const end = ((s.start + s.frames) / p.fps) * 1000;
    assert.ok(p.captions.length > 0 && p.captions.length < clip.length);
    assert.equal(p.captions[0].text, "c"); // começa em 1 s do clipe (trim)
    assert.ok(p.captions.every((c) => c.startMs >= 0 && c.startMs < end));
  });
});

describe("legenda queimada", () => {
  // cena "ideia": texto na tela "Uma frase curta"
  const repete = { ideia: { src: "v.mp3", seconds: 1.5, words: words("Uma frase curta.") } };
  const nova = { ideia: { src: "v.mp3", seconds: 2, words: words("Isto é dito, não escrito") } };
  test("fala que repete a tela não é queimada, mas fica no .srt", () => {
    const p = planTimeline(props({ voice: repete }));
    assert.equal(p.captions.length, 3);
    assert.equal(p.burn.length, 0);
  });
  test("fala com texto novo é queimada", () => {
    assert.equal(planTimeline(props({ voice: nova })).burn.length, 5);
  });
  test("whenOnScreen show queima sempre; mode file nunca queima", () => {
    assert.equal(planTimeline(props({ voice: repete, job: { captions: { mode: "both", style: "pop", whenOnScreen: "show" } } })).burn.length, 3);
    assert.equal(planTimeline(props({ voice: nova, job: { captions: { mode: "file", style: "pop", whenOnScreen: "hide" } } })).burn.length, 0);
  });
  test("comparação ignora acento, caixa, pontuação e colchetes", () => {
    const s = { id: "a", type: "statement" as const, text: "Vídeos que [vendem], gerados por código" };
    assert.equal(onScreenShare(["videos", "QUE", "vendem!", "gerados", "por", "codigo."], s), 1);
    assert.equal(onScreenShare(["outra", "coisa"], s), 0);
  });
});

describe("speechSeconds", () => {
  test("entrada da voz em quadros inteiros + fala + respiro", () => {
    assert.equal(speechSeconds(5, 30), 8 / 30 + 5 + 0.55); // 7,5 quadros arredondam para 8
    assert.equal(speechSeconds(2, 24), 0.25 + 2 + 0.55);
  });
});

test("endsSentence: pontuação final, mesmo com aspas ou parêntese de fecho", () => {
  for (const w of ["fim.", "fim!", "fim?", "fim…", '"fim."', "(fim!)", "fim.”", "fim?»", "fim.' "]) assert.ok(endsSentence(w), w);
  for (const w of ["fim", "fim,", "R$ 1.5", '"fim"', "fim:"]) assert.ok(!endsSentence(w), w);
});
