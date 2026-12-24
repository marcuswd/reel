import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { toSrt, toVtt } from "./srt";
import { words } from "./testing";

describe("srt", () => {
  test("formato de tempo com horas e milissegundos", () => {
    const srt = toSrt([{ text: "oi", startMs: 3_723_004.6, endMs: 3_724_000, timestampMs: null, confidence: null }]);
    assert.equal(srt, "1\n01:02:03,005 --> 01:02:04,000\noi\n");
  });
  test("quebra no fim da frase, no limite de caracteres e em pausa longa", () => {
    const ws = [...words("Primeira frase.", 0), ...words("segunda parte", 600), ...words("depois da pausa", 3000)];
    const blocos = toSrt(ws).split("\n\n").map((b) => b.split("\n")[2]);
    assert.deepEqual(blocos, ["Primeira frase.", "segunda parte", "depois da pausa"]);
    const longas = toSrt(words("palavra ".repeat(12).trim()), 20).split("\n\n");
    assert.ok(longas.every((b) => b.split("\n")[2].length <= 20));
  });
  test("ignora palavras vazias e lista vazia vira texto vazio", () => {
    assert.equal(toSrt([]), "");
    assert.equal(toSrt([{ text: "  ", startMs: 0, endMs: 1, timestampMs: null, confidence: null }]), "");
  });
  test("vtt: cabeçalho, ponto nos milissegundos e sem numeração", () => {
    const vtt = toVtt(words("olá mundo", 1000));
    assert.equal(vtt, "WEBVTT\n\n00:00:01.000 --> 00:00:01.550\nolá mundo\n");
  });
  test("vtt: fala que é só um número continua na legenda (antes sumia com a numeração)", () => {
    const ws = [...words("Em", 0), ...words("2026.", 400), ...words("42", 3000)];
    assert.equal(toVtt(ws), "WEBVTT\n\n00:00:00.000 --> 00:00:00.650\nEm 2026.\n\n00:00:03.000 --> 00:00:03.250\n42\n");
    assert.match(toSrt(ws), /^2\n00:00:03,000 --> 00:00:03,250\n42\n$/m);
  });
  test("vtt: escapa &, < e > (P&D, <3 e --> não quebram o arquivo); srt fica literal", () => {
    const ws = [...words("P&D", 0), ...words("<3", 400), ...words("-->", 800)];
    assert.equal(toVtt(ws), "WEBVTT\n\n00:00:00.000 --> 00:00:01.050\nP&amp;D &lt;3 --&gt;\n");
    assert.match(toSrt(ws), /\nP&D <3 -->\n$/);
  });
  test("fim de frase com aspas de fecho separa a deixa", () => {
    assert.match(toSrt(words('Ele disse: "não." Depois saiu', 0)), /\nEle disse: "não\."\n\n2\n[^\n]+\nDepois saiu\n$/);
  });
});
