import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { describe, test } from "node:test";
import { layoutTitle, missingGlyphs, parseFont, title3dPlacement, toShapes, wrapWords } from "./text3d";

// fonte real: Inter 800 em .woff (o mesmo formato que `brand font` copia para o contorno)
const require = createRequire(import.meta.url);
const buf = readFileSync(join(dirname(require.resolve("@fontsource/inter/package.json")), "files", "inter-latin-800-normal.woff"));
const font = parseFont(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer);

const bounds = (cmds: ReturnType<typeof layoutTitle>["base"]) => {
  const xs: number[] = [], ys: number[] = [];
  for (const c of cmds) if (c.type !== "Z") { xs.push(c.x); ys.push(c.y); }
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
};

describe("título 3D: contorno pela fonte", () => {
  test("furos casam com a letra: A, O e Ã com um furo, 8 com dois, sem forma solta", () => {
    const holes = (t: string) => toShapes(layoutTitle(font, t, { size: 100, maxWidth: 2000 }).base).map((s) => s.holes.length);
    assert.deepEqual(holes("A"), [1]);
    assert.deepEqual(holes("O"), [1]);
    assert.deepEqual(holes("8"), [2]);
    // Ã: letra com furo + til
    assert.deepEqual(holes("Ã").sort(), [0, 1]);
    // Ç: letra sem furo (cedilha junto ou separada)
    assert.ok(holes("Ç").every((h) => h === 0));
  });
  test("bloco centrado na origem, y para cima", () => {
    const t = layoutTitle(font, "Vazio", { size: 100, maxWidth: 2000 });
    const b = bounds(t.base);
    assert.ok(Math.abs((b.minX + b.maxX) / 2) < 3, "centro em x");
    assert.ok(b.maxY > 0 && b.minY < 0, "atravessa y = 0");
    assert.ok(b.maxY <= t.height / 2 + 1 && b.minY >= -t.height / 2 - 1, "dentro da altura do bloco");
  });
  test("quebra na largura, colchetes viram destaque", () => {
    const t = layoutTitle(font, "O fundo do [mar profundo] guarda segredos", { size: 100, maxWidth: 900 });
    assert.ok(t.lines.length >= 2);
    // largura da linha com o vão do 2D (0,25 em entre palavras)
    for (const l of t.lines) {
      const ws = l.split(" ");
      assert.ok(ws.reduce((a, w) => a + font.getAdvanceWidth(w, 100), 0) + (ws.length - 1) * 25 <= 900 || ws.length === 1);
    }
    assert.ok(t.hl.length > 0 && t.base.length > 0);
    assert.ok(!t.lines.join(" ").includes("["));
    assert.ok(Math.abs(t.height - t.lines.length * 108) < 1e-6);
  });
  test("caixa alta da marca", () => assert.deepEqual(layoutTitle(font, "mar", { size: 50, maxWidth: 999, uppercase: true }).lines, ["MAR"]));
  test("palavra maior que a largura fica sozinha", () => {
    const lines = wrapWords(font, [{ word: "Anticonstitucionalissimamente", hl: false }, { word: "sim", hl: false }], 100, 300);
    assert.equal(lines.length, 2);
  });
  test("glifos ausentes no subset latin", () => {
    assert.deepEqual(missingGlyphs(font, "Ação, já! [8]"), []);
    assert.deepEqual(missingGlyphs(font, "Ωmega"), ["Ω"]);
  });
});

describe("título 3D: posição", () => {
  test("um px do layout vira um px na tela, na distância do título", () => {
    const pl = title3dPlacement({ fov: 62, height: 1920, centerY: 960 });
    const screenH = 2 * pl.dist * Math.tan((62 * Math.PI) / 360);
    assert.ok(Math.abs((300 * pl.perPx) / screenH * 1920 - 300) < 1e-9);
    assert.equal(pl.y, 0);
  });
  test("centro acima do meio da tela sobe no mundo", () => {
    const pl = title3dPlacement({ fov: 62, height: 1080, centerY: 440 });
    assert.ok(Math.abs(pl.y - 100 * pl.perPx) < 1e-9);
  });
});
