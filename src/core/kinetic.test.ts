import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { kineticPopStillFrames, kineticWordFrames, parseMarks } from "./kinetic";

describe("kinetic", () => {
  test("parseMarks: destaque e pontuação grudada", () => {
    assert.deepEqual(parseMarks("Tudo que [vendem], já"), [{ word: "Tudo", hl: false }, { word: "que", hl: false }, { word: "vendem,", hl: true }, { word: "já", hl: false }]);
  });
  test("parseMarks: texto colado antes ou depois do destaque fica na mesma palavra (antes virava palavra solta)", () => {
    assert.deepEqual(parseMarks('O "[melhor]" preço, [vende]u'), [
      { word: "O", hl: false }, { word: '"melhor"', hl: true }, { word: "preço,", hl: false }, { word: "vendeu", hl: true },
    ]);
    assert.deepEqual(parseMarks("(as [duas coisas])."), [{ word: "(as", hl: false }, { word: "duas", hl: true }, { word: "coisas).", hl: true }]);
    assert.deepEqual(parseMarks("a [ ] b [  x  ]"), [{ word: "a", hl: false }, { word: "b", hl: false }, { word: "x", hl: true }]);
  });
  test("uma palavra por tempo; meio tempo quando não cabe; nunca abaixo de 4 quadros", () => {
    assert.deepEqual(kineticWordFrames(3, { landLocal: 20, frames: 200, fps: 30, beat: 15 }), [10, 25, 40]);
    assert.deepEqual(kineticWordFrames(3, { landLocal: 20, frames: 60, fps: 30, beat: 15 }), [10, 18, 25]); // 7,5 por palavra
    assert.deepEqual(kineticWordFrames(2, { landLocal: 0, frames: 10, fps: 30, beat: 4 }), [0, 4]);
  });
  test("still do pop: um quadro por palavra, antes da próxima entrar e antes da transição de saída", () => {
    const at = [10, 25, 40];
    const picks = kineticPopStillFrames(at, { frames: 120, fps: 30, T: 16 });
    assert.deepEqual(picks, [24, 39, 55]);
    picks.forEach((f, i) => assert.ok(f >= at[i] && (i + 1 === at.length || f < at[i + 1])));
  });
  test("palavra que entraria depois do fim da cena fica de fora; a última é cortada no fim", () => {
    assert.deepEqual(kineticPopStillFrames([10, 25, 40, 70], { frames: 60, fps: 30, T: 16 }), [24, 39, 43]);
    // entra a 2 quadros do fim: ainda invisível (opacidade), conta como fora
    assert.deepEqual(kineticPopStillFrames([10, 41], { frames: 60, fps: 30, T: 16 }), [40]);
  });
});
