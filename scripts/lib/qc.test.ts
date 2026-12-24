import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { planTimeline } from "../../src/core/timeline.ts";
import { props } from "../../src/core/testing.ts";
import { ENTRANCE_TAIL, entranceWindows, parseBlack, parseFrozen, parseLufs, parseSilence, parseYmax, renderSide, review, samplePoints, sceneAt, sceneSpans } from "./qc.ts";

// trechos reais da saída do ffmpeg
const black = "[blackdetect @ 0x1] black_start:0 black_end:0.2 black_duration:0.2\n[blackdetect @ 0x1] black_start:5.4 black_end:6.1 black_duration:0.7";
const freeze = "[freezedetect @ 0x2] lavfi.freezedetect.freeze_start: 8.033\n[freezedetect @ 0x2] lavfi.freezedetect.freeze_duration: 3.5\n[freezedetect @ 0x2] lavfi.freezedetect.freeze_end: 11.533";
const silence = "[silencedetect @ 0x3] silence_start: 2\n[silencedetect @ 0x3] silence_end: 4.5 | silence_duration: 2.5\n[silencedetect @ 0x3] silence_start: 19.2";
const ebu = "[Parsed_ebur128_1] t: 1 TARGET:-23 LUFS M: -20 S: -21 I: -19.0 LUFS\n  Integrated loudness:\n    I:         -14.6 LUFS";

describe("QC: leitura do ffmpeg", () => {
  test("trechos de preto, parado e silêncio; loudness do resumo", () => {
    assert.deepEqual(parseBlack(black), [{ start: 0, end: 0.2 }, { start: 5.4, end: 6.1 }]);
    assert.deepEqual(parseFrozen(freeze), [{ start: 8.033, end: 11.533 }]);
    assert.deepEqual(parseSilence(silence), [{ start: 2, end: 4.5 }, { start: 19.2, end: Infinity }]);
    // perto de 0 o ffmpeg usa notação científica (visto no ffmpeg 6.1); antes virava 2.08333 s e o silêncio do início sumia
    assert.deepEqual(parseSilence("silence_start: 2.08333e-05\nsilence_end: 3.5 | silence_duration: 3.49998"), [{ start: 2.08333e-5, end: 3.5 }]);
    assert.deepEqual(parseBlack("black_start:1E+01 black_end:12"), [{ start: 10, end: 12 }]);
    assert.equal(parseLufs(ebu), -14.6);
    assert.equal(parseLufs("sem áudio"), undefined);
  });
  test("revisão: preto no meio é problema; preto do início não", () => {
    const ok = { duration: 20, width: 1920, height: 1080, audio: true };
    const r = review({ probe: ok, expect: { ...ok, continuous: true }, black: parseBlack(black), frozen: parseFrozen(freeze), silent: parseSilence(silence), lufs: -14.6 });
    assert.deepEqual(r.problems, ["tela preta de 5.4 s a 6.1 s"]);
    assert.deepEqual(r.warnings, ["imagem parada de 8.0 s a 11.5 s (3.5 s)", "silêncio de 2.0 s a 4.5 s"]);
  });
  test("resolução, duração, áudio e loudness fora do alvo", () => {
    const r = review({ probe: { duration: 18, width: 960, height: 540, audio: false }, expect: { duration: 20, width: 1920, height: 1080, audio: true }, black: [], frozen: [], silent: [], lufs: -20 });
    assert.equal(r.problems.length, 3);
    const l = review({ probe: { duration: 20, width: 1, height: 1, audio: true }, expect: { duration: 20, width: 1, height: 1, audio: true, continuous: true }, black: [], frozen: [], silent: [], lufs: -20 });
    assert.deepEqual(l.warnings, ["loudness -20 LUFS (alvo -14 a -16)"]);
  });
  test("só efeitos sonoros: silêncio entre eles não é aviso", () => {
    const a = { duration: 20, width: 1, height: 1, audio: true };
    assert.deepEqual(review({ probe: a, expect: a, black: [], frozen: [], silent: parseSilence(silence), lufs: -22 }).warnings, []);
  });
  test("quatro pontos de amostra", () => assert.deepEqual(samplePoints(10), [1, 3.7, 6.3, 9]));
  test("fundo escuro com texto não é tela preta, só aviso", () => {
    const a = { duration: 80, width: 1, height: 1, audio: false };
    const dark = review({ probe: a, expect: a, black: [{ start: 59.1, end: 59.5, ymax: 235 }], frozen: [], silent: [] });
    assert.deepEqual(dark.problems, []);
    assert.deepEqual(dark.warnings, ["quadro escuro e quase vazio de 59.1 s a 59.5 s"]);
    const black = review({ probe: a, expect: a, black: [{ start: 30, end: 31, ymax: 18 }], frozen: [], silent: [] });
    assert.deepEqual(black.problems, ["tela preta de 30.0 s a 31.0 s"]);
  });
  test("lê o YMAX do signalstats", () => {
    assert.equal(parseYmax("[Parsed_metadata_1] frame:0 pts:0\nlavfi.signalstats.YMIN=16\nlavfi.signalstats.YMAX=235\n"), 235);
    assert.equal(parseYmax("nada"), undefined);
  });
  test("escuro com conteúdo na entrada de uma cena não é aviso; fora dela, é", () => {
    const a = { duration: 30, width: 1, height: 1, audio: false };
    const entrances = [{ start: 9.9, end: 11.7 }];
    const base = { probe: a, expect: a, frozen: [], silent: [], entrances };
    assert.deepEqual(review({ ...base, black: [{ start: 10.0, end: 10.9, ymax: 220 }] }).warnings, []);
    assert.deepEqual(review({ ...base, black: [{ start: 10.0, end: 13.0, ymax: 220 }] }).warnings, ["quadro escuro e quase vazio de 10.0 s a 13.0 s"]);
    assert.deepEqual(review({ ...base, black: [{ start: 20, end: 21, ymax: 220 }] }).warnings, ["quadro escuro e quase vazio de 20.0 s a 21.0 s"]);
    // começa antes da janela: avisa
    assert.equal(review({ ...base, black: [{ start: 9.5, end: 10.5, ymax: 220 }] }).warnings.length, 1);
    // tela preta de verdade continua problema mesmo na entrada
    assert.deepEqual(review({ ...base, black: [{ start: 10.0, end: 10.9, ymax: 16 }] }).problems, ["tela preta de 10.0 s a 10.9 s"]);
  });
  test("janelas de entrada vêm do plano: uma por cena depois da primeira", () => {
    const plan = planTimeline(props());
    const w = entranceWindows(plan.scenes, plan.fps);
    assert.equal(w.length, plan.scenes.length - 1);
    const s1 = plan.scenes[1];
    assert.ok(Math.abs(w[0].start - (s1.start / plan.fps - 0.1)) < 1e-9);
    assert.ok(Math.abs(w[0].end - (s1.land / plan.fps + ENTRANCE_TAIL)) < 1e-9);
    assert.deepEqual(entranceWindows([{ index: 1, start: 0, land: 15 }], 30), [{ start: 0, end: 0.5 + ENTRANCE_TAIL }]);
  });
  test("aviso de quadro escuro diz a cena (número como na folha de contato)", () => {
    const a = { duration: 30, width: 1, height: 1, audio: false };
    const scenes = sceneSpans([
      { id: "abre", start: 0, frames: 300, scene: { type: "dark3d" } },
      { id: "numero", start: 285, frames: 300, scene: { type: "stats" } },
      { id: "fim", start: 570, frames: 330, scene: { type: "cta" } },
    ], 30);
    const r = review({ probe: a, expect: a, frozen: [], silent: [], scenes, black: [{ start: 12, end: 13, ymax: 230 }] });
    assert.deepEqual(r.warnings, ["quadro escuro e quase vazio de 12.0 s a 13.0 s (cena 2 'numero', stats; se não for intencional, dê título ou fundo com mídia)"]);
    // trecho na sobreposição de duas cenas: vale o meio do trecho; no meio da sobreposição, a que começou depois
    assert.equal(sceneAt({ start: 9.2, end: 9.8 }, scenes, 30)?.s.id, "numero");
    assert.equal(sceneAt({ start: 8, end: 9.4 }, scenes, 30)?.s.id, "abre");
    // fim em aberto (Infinity) usa a duração
    assert.equal(sceneAt({ start: 28, end: Infinity }, scenes, 30)?.n, 3);
    // sem cenas, o texto de sempre
    assert.deepEqual(review({ probe: a, expect: a, frozen: [], silent: [], black: [{ start: 12, end: 13, ymax: 230 }] }).warnings, ["quadro escuro e quase vazio de 12.0 s a 13.0 s"]);
  });
});

describe("QC: tamanho esperado do mp4", () => {
  test("rascunho 4:5 sai 540x674 (o Remotion deixa o lado par), não 540x675", () => {
    assert.deepEqual([renderSide(1080, 0.5), renderSide(1350, 0.5)], [540, 674]);
    assert.deepEqual([renderSide(1920, 0.5), renderSide(1080, 0.5)], [960, 540]);
    assert.deepEqual([renderSide(1080, 1), renderSide(1350, 1), renderSide(1920, 1)], [1080, 1350, 1920]);
  });
});

describe("QC: preto nas pontas", () => {
  const ok = { duration: 20, width: 1920, height: 1080, audio: true };
  const run = (black: { start: number; end: number; ymax?: number }[]) => review({ probe: ok, expect: ok, black, frozen: [], silent: [] });
  test("fade curto no início e no fim não conta", () => {
    assert.deepEqual(run([{ start: 0, end: 1.2, ymax: 10 }, { start: 18.6, end: 20, ymax: 10 }]).problems, []);
  });
  test("vídeo todo preto e abertura longa preta são problema (antes passavam)", () => {
    assert.deepEqual(run([{ start: 0, end: 20, ymax: 16 }]).problems, ["tela preta de 0.0 s a 20.0 s"]);
    assert.deepEqual(run([{ start: 0, end: 8, ymax: 16 }]).problems, ["tela preta de 0.0 s a 8.0 s"]);
    assert.deepEqual(run([{ start: 15, end: 20.04, ymax: 16 }]).problems, ["tela preta de 15.0 s a 20.0 s"]);
  });
  test("abertura escura longa com texto é aviso, não problema", () => {
    const r = run([{ start: 0, end: 5, ymax: 200 }]);
    assert.deepEqual([r.problems, r.warnings.length], [[], 1]);
  });
});
