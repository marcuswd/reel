import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { jobSchema } from "./schema";
import { listItemSize, listTitleBase, statBase, statValueSize } from "./fit";

describe("listItemSize", () => {
  test("horizontal: tamanho de antes (40, ou 82% com mais de 5 itens)", () => {
    assert.equal(listItemSize({ vertical: false, items: ["a", "b"] }), 40);
    assert.equal(listItemSize({ vertical: false, items: ["1", "2", "3", "4", "5", "6"] }), 40 * 0.82);
  });
  test("9:16: itens curtos crescem até o teto; maiores que o 46 fixo de antes", () => {
    assert.equal(listItemSize({ vertical: true, items: ["Alfa", "Beta"] }), 84);
    assert.ok(listItemSize({ vertical: true, items: ["Primeiro benefício", "Segundo benefício", "Terceiro benefício"] }) > 60);
  });
  test("9:16: a linha mais longa cabe na largura útil (estimativa de 0,55 em por caractere)", () => {
    const items = ["Relatórios mensais de desempenho", "Backup"];
    const s = listItemSize({ vertical: true, items });
    assert.ok(s * (1.7 + 0.55 * items[0].length) <= 920);
  });
  test("9:16: muitos itens encolhem pela altura; scale multiplica no fim", () => {
    assert.equal(listItemSize({ vertical: true, items: Array.from({ length: 9 }, (_, i) => `Item ${i}`) }), 1620 * 0.55 / (9 * 1.8));
    assert.equal(listItemSize({ vertical: true, items: Array.from({ length: 12 }, (_, i) => `Item ${i}`) }), 1620 * 0.55 / (12 * 1.8));
    assert.equal(listItemSize({ vertical: true, items: ["Alfa"], scale: 0.5 }), 42);
  });
  test("4:5 e legendas queimadas: a altura útil menor manda, abaixo do piso de 46 se preciso", () => {
    const eight = Array.from({ length: 8 }, (_, i) => `Item ${i}`);
    // altura útil curta (4:5 é 1050, ou 780 com legendas queimadas)
    const s45 = listItemSize({ vertical: true, items: eight, width: 900, height: 1170 });
    assert.ok(s45 < 46 && s45 >= 28);
    assert.ok(eight.length * 1.8 * s45 <= 1170 * 0.55 + 1e-9);
    assert.equal(listItemSize({ vertical: true, items: eight, width: 900, height: 600 }), 28);
    assert.ok(listTitleBase(1170) < listTitleBase(1620) && listTitleBase(1620) === 112 && listTitleBase(500) === 112 * 0.7);
  });
  test("schema: scale entre 0,5 e 2", () => {
    const job = (scale: number) => ({ slug: "a", brand: "b", scenes: [{ id: "l", type: "list", title: "t", items: ["x"], scale }] });
    assert.equal(jobSchema.safeParse(job(1.2)).success, true);
    assert.equal(jobSchema.safeParse(job(3)).success, false);
    assert.equal(jobSchema.safeParse(job(0.2)).success, false);
  });
});

describe("statValueSize", () => {
  test("número curto mantém o tamanho de antes; longo encolhe para caber numa linha da coluna", () => {
    assert.equal(statValueSize("98%", 150, 920), 150);
    const s = statValueSize("R$ 1.200.000", 150, 920);
    assert.ok(s < 150 && s * (0.62 * 9 + 0.3 * 3) <= 920 * 0.95 + 1e-9);
    assert.ok(statValueSize("1.200", 140, 300) < statValueSize("1.200", 140, 600));
    // caracteres largos pesam mais: "+100%" encolhe mais que "1000"
    assert.ok(statValueSize("+100%", 140, 362) < statValueSize("1000", 140, 362));
  });
});

describe("statBase", () => {
  test("um item só é herói; grades mantêm o tamanho de antes", () => {
    assert.equal(statBase(1, false, 1), 240);
    assert.equal(statBase(1, true, 1), 220);
    assert.equal(statBase(3, false, 3), 140);
    assert.equal(statBase(4, false, 4), 110);
    assert.equal(statBase(2, true, 1), 150);
    assert.equal(statBase(4, true, 2), 110);
  });
  test("herói longo em 9:16 continua limitado pela largura", () => {
    // 1080 - 2 * pad, em unidades de design: coluna de ~900
    assert.ok(statValueSize("R$ 1.250.000", statBase(1, true, 1), 900) < 220);
    assert.equal(statValueSize("7", statBase(1, true, 1), 900), 220);
  });
});
