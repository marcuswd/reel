import assert from "node:assert/strict";
import { join } from "node:path";
import { describe, test } from "node:test";
import { freeStem } from "./stem.ts";

const has = (...names: string[]) => (f: string) => names.some((n) => f === join("/d", n));

describe("freeStem", () => {
  test("pasta vazia: o nome como está", () => {
    assert.equal(freeStem("/d", "promo-9x16-pt-br", has()), "promo-9x16-pt-br");
  });
  test("render anterior sem legenda: o novo ganha -v2 em tudo (antes o .srt novo ficava sem sufixo, pareado com o mp4 antigo)", () => {
    assert.equal(freeStem("/d", "promo-9x16-pt-br", has("promo-9x16-pt-br.mp4", "promo-9x16-pt-br-thumb.png")), "promo-9x16-pt-br-v2");
  });
  test("qualquer arquivo da entrega ocupa o nome; pula versões já usadas", () => {
    assert.equal(freeStem("/d", "a", has("a.vtt")), "a-v2");
    assert.equal(freeStem("/d", "a", has("a.mp4", "a-v2.mp4", "a-v3.srt")), "a-v4");
  });
});
