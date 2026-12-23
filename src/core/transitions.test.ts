import assert from "node:assert/strict";
import { describe, test } from "node:test";
import React from "react";
import { brand } from "./testing";
import { presentation } from "./transitions";
import type { Transition } from "./timeline";

/** Quantas vezes o elemento `alvo` aparece na árvore devolvida (sem montar: as apresentações próprias não usam hooks). */
const conta = (node: React.ReactNode, alvo: React.ReactElement): number => {
  if (node === alvo) return 1;
  if (Array.isArray(node)) return node.reduce((n: number, x) => n + conta(x, alvo), 0);
  if (React.isValidElement(node)) {
    return conta((node as React.ReactElement<{ children?: React.ReactNode }>).props.children, alvo);
  }
  return 0;
};

// apresentações próprias do motor (as do @remotion/transitions usam hooks e ficam de fora)
const PROPRIAS: Transition[] = ["none", "lift", "dive", "zoom", "whip", "iris", "bands", "bubble", "leak", "glitch", "rgb", "zoomblur", "pixelate", "checker"];

describe("transições: fora da transição a cena aparece uma vez só", () => {
  const b = brand();
  const cena = React.createElement("div", { id: "cena" });
  for (const name of PROPRIAS)
    test(name, () => {
      const p = presentation(name, b, 3, { width: 1080, height: 1920 });
      const C = p.component as unknown as (x: Record<string, unknown>) => React.ReactNode;
      const base = { children: cena, passedProps: p.props, presentationDurationInFrames: 20 };
      // o TransitionSeries mantém a apresentação montada a cena toda: progresso 1 depois da entrada, 0 antes da saída
      assert.equal(conta(C({ ...base, presentationDirection: "entering", presentationProgress: 1 }), cena), 1, "entrando, progresso 1");
      assert.equal(conta(C({ ...base, presentationDirection: "exiting", presentationProgress: 0 }), cena), 1, "saindo, progresso 0");
      assert.equal(conta(C({ ...base, presentationDirection: "entering", presentationProgress: 0 }), cena), 1, "entrando, progresso 0");
      assert.equal(conta(C({ ...base, presentationDirection: "exiting", presentationProgress: 1 }), cena), 1, "saindo, progresso 1");
    });
  test("glitch ainda fatia a cena no meio da transição", () => {
    const p = presentation("glitch", b, 3);
    const C = p.component as unknown as (x: Record<string, unknown>) => React.ReactNode;
    const base = { children: cena, passedProps: p.props, presentationDurationInFrames: 20 };
    assert.equal(conta(C({ ...base, presentationDirection: "entering", presentationProgress: 0.6 }), cena), 7);
    assert.equal(conta(C({ ...base, presentationDirection: "exiting", presentationProgress: 0.4 }), cena), 7);
    // o lado ainda invisível vai uma vez só (menos contextos WebGL entre duas cenas 3D)
    assert.equal(conta(C({ ...base, presentationDirection: "entering", presentationProgress: 0.3 }), cena), 1);
    assert.equal(conta(C({ ...base, presentationDirection: "exiting", presentationProgress: 0.7 }), cena), 1);
  });
  test("glitch: a primeira cópia tem a mesma chave em repouso e na transição (a cena não remonta na borda)", () => {
    const p = presentation("glitch", b, 3);
    const C = p.component as unknown as (x: Record<string, unknown>) => React.ReactElement<{ children: React.ReactElement[][] }>;
    const base = { children: cena, passedProps: p.props, presentationDurationInFrames: 20, presentationDirection: "entering" };
    const first = (prog: number) => C({ ...base, presentationProgress: prog }).props.children[0][0];
    assert.equal(first(1).key, first(0.6).key);
    assert.equal(first(1).type, first(0.6).type);
  });
});
