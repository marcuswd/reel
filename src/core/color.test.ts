import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { AA, BG_INKS, CAPTION_PLATE, calmFor, contrast, inkOn, over } from "./color";

describe("contraste", () => {
  test("valores de referência do WCAG", () => {
    assert.equal(contrast("#000", "#fff"), 21);
    assert.equal(contrast("#777", "#777"), 1);
    assert.ok(Math.abs(contrast("#767676", "#ffffff") - 4.54) < 0.01);
  });
  test("placa da legenda: branco passa no AA sobre qualquer fundo", () => {
    for (const fundo of ["#ffffff", "#ffff00", "#808080", "#000000"]) {
      assert.ok(contrast("#ffffff", over("#000000", CAPTION_PLATE, fundo)) >= AA, fundo);
    }
  });
  test("texto da palavra ativa passa no AA sobre qualquer cor de destaque", () => {
    for (let r = 0; r < 256; r += 51) for (let g = 0; g < 256; g += 51) for (let b = 0; b < 256; b += 51) {
      const h = "#" + [r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("");
      assert.ok(contrast(inkOn(h), h) >= AA, h);
    }
  });
  test("inkOn escolhe preto em cor clara e branco em cor escura", () => {
    assert.equal(inkOn("#f97316"), "#000000");
    assert.equal(inkOn("#1d4ed8"), "#ffffff");
  });
});

describe("calmFor (fundo generativo)", () => {
  const inks = BG_INKS({ text: "#ffffff", highlight: "#f97316" });
  test("cor clara da paleta é escurecida até o texto passar no AA e o destaque em 3:1", () => {
    for (const c of ["#e5e7eb", "#fde68a", "#bfdbfe", "#2563eb"]) {
      const x = calmFor(c, "#1a1a1a", inks);
      assert.ok(contrast("#ffffff", x) >= AA, `${c} -> ${x}`);
      assert.ok(contrast("#f97316", x) >= 3, `${c} -> ${x}`);
    }
  });
  test("cor que já contrasta volta igual; azul vivo continua azul (não vira o bg)", () => {
    assert.equal(calmFor("#1e3a8a", "#101418", inks), "#1e3a8a");
    const blue = calmFor("#2563eb", "#101418", inks);
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(blue.slice(i, i + 2), 16));
    assert.ok(b > r + 40 && b > g + 20, blue);
  });
  test("nunca pede mais do que a tinta já tem sobre o bg", () => {
    // destaque quase da cor do bg: não dá para exigir 3:1, então a cor só não pode piorar em relação ao bg
    const x = calmFor("#ffffff", "#333333", BG_INKS({ text: "#ffffff", highlight: "#444444" }));
    assert.ok(contrast("#444444", x) >= contrast("#444444", "#333333") - 1e-9);
  });
});
