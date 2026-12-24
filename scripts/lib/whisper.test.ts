import assert from "node:assert/strict";
import { test } from "node:test";
import { isWhisperModel, srtDest, srtWords, whisperLang } from "./whisper.ts";

test("whisperLang: código do job vira o que o whisper.cpp conhece", () => {
  assert.equal(whisperLang("pt-BR"), "pt");
  assert.equal(whisperLang("pt-PT"), "pt");
  assert.equal(whisperLang("en_US"), "en");
  assert.equal(whisperLang("zh-Hant-TW"), "zh");
  assert.equal(whisperLang("zh_Hant_TW"), "zh");
  assert.equal(whisperLang("nb-NO"), "no");
  assert.equal(whisperLang("fil-PH"), "tl");
  assert.equal(whisperLang(" PT "), "pt");
  assert.equal(whisperLang("haw"), "haw");
  assert.equal(whisperLang("auto"), "auto");
  assert.equal(whisperLang("Portuguese"), "portuguese");
});

test("isWhisperModel: só os modelos que o instalador baixa", () => {
  assert.ok(isWhisperModel("small"));
  assert.ok(isWhisperModel("large-v3-turbo"));
  assert.ok(!isWhisperModel("large"));
  assert.ok(!isWhisperModel("Small"));
});

test("srtWords: divide o bloco pelo tamanho das palavras, sem passar do fim", () => {
  const w = srtWords([{ text: "Olá mundo\nbonito", startMs: 1000, endMs: 2000 }]);
  assert.deepEqual(w.map((x) => x.text), [" Olá", " mundo", " bonito"]);
  assert.equal(w[0].startMs, 1000);
  assert.equal(w[2].endMs, 2000);
  for (let i = 1; i < w.length; i++) assert.ok(w[i].startMs >= w[i - 1].startMs);
});

test("srtWords: bloco vazio ou só espaço não vira palavra vazia", () => {
  const w = srtWords([{ text: "  ", startMs: 0, endMs: 500 }, { text: "", startMs: 500, endMs: 900 }, { text: "fim", startMs: 900, endMs: 1200 }]);
  assert.deepEqual(w.map((x) => x.text), [" fim"]);
});

test("srtDest: nunca o próprio arquivo de entrada", () => {
  assert.equal(srtDest("clips/fala-en.srt"), "clips/fala-en.captions.json");
  assert.equal(srtDest("clips/fala-en.SRT"), "clips/fala-en.captions.json");
  assert.equal(srtDest("clips/legenda"), "clips/legenda.captions.json");
  assert.equal(srtDest("C:\\v.1\\legenda"), "C:\\v.1\\legenda.captions.json");
});
