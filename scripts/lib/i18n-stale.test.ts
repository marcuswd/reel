import assert from "node:assert/strict";
import { test } from "node:test";
import { acceptedSource, acceptKeys, applyAuto, nextSource, staleKeys, staleWarning } from "./i18n-stale.ts";

const src = { "c.title": "Promoção de verão", "l.items.0": "Frete grátis", "l.items.1": "Parcele em 10x", "n.text": "Novo" };

test("staleKeys: só tradução preenchida com original registrado e diferente", () => {
  const source = { "c.title": "Promoção de inverno", "l.items.0": "Parcele em 10x", "l.items.1": "Parcele em 10x" };
  const dict = { "c.title": "Winter sale", "l.items.0": "10 installments", "l.items.1": "10 installments", "n.text": "" };
  // c.title editado; l.items.0 mudou (lista reordenada); l.items.1 igual; n.text sem tradução nem registro
  assert.deepEqual(staleKeys(src, source, dict), ["c.title", "l.items.0"]);
});

test("staleKeys: sem source.json (job antigo) ou sem tradução não acusa nada", () => {
  assert.deepEqual(staleKeys(src, null, { "c.title": "x" }), []);
  assert.deepEqual(staleKeys(src, { "c.title": "outro" }, null), []);
  assert.deepEqual(staleKeys(src, { "c.title": "outro" }, { "c.title": "  " }), []);
  // chave nova, sem registro: não há com o que comparar
  assert.deepEqual(staleKeys(src, {}, { "n.text": "New" }), []);
});

test("nextSource: desatualizada mantida guarda o original antigo; traduzida agora avança", () => {
  const source = { "c.title": "Promoção de inverno", "l.items.0": "Parcele em 10x" };
  const stale = ["c.title", "l.items.0"];
  assert.deepEqual(nextSource(src, source, stale, []), { ...src, "c.title": "Promoção de inverno", "l.items.0": "Parcele em 10x" });
  assert.deepEqual(nextSource(src, source, stale, ["c.title"]), { ...src, "l.items.0": "Parcele em 10x" });
  assert.deepEqual(nextSource(src, source, stale, stale), src);
  // chave que saiu do job sai do registro
  assert.ok(!("velha" in nextSource(src, { ...source, velha: "x" }, [], [])));
});

test("acceptKeys: tudo, só as pedidas, ou erro na que não está desatualizada", () => {
  assert.deepEqual(acceptKeys(["a", "b"], []), { keys: ["a", "b"], bad: [] });
  assert.deepEqual(acceptKeys(["a", "b"], ["b"]), { keys: ["b"], bad: [] });
  assert.deepEqual(acceptKeys(["a"], ["a", "z"]), { keys: ["a"], bad: ["z"] });
});

test("staleWarning: diz o idioma, as chaves e o que fazer", () => {
  const w = staleWarning("en", ["c.title"]);
  assert.match(w, /^en: 1 tradução\(ões\) .*c\.title .*--to en --auto.*--accept/);
});

test("applyAuto: --auto parcial ou com vazio não avança a chave (o source fica com o original antigo)", () => {
  const dict: Record<string, string> = { "c.title": "Winter sale", "l.items.0": "10 installments" };
  const fresh = applyAuto(dict, ["c.title", "l.items.0", "n.text"], { "c.title": "Summer sale", "l.items.0": "  ", extra: "x", "n.text": 3 });
  assert.deepEqual([...fresh], ["c.title"]);
  assert.deepEqual(dict, { "c.title": "Summer sale", "l.items.0": "10 installments" });
  const source = { "c.title": "Promoção de inverno", "l.items.0": "Parcele em 10x" };
  const next = nextSource(src, source, ["c.title", "l.items.0"], fresh);
  assert.equal(next["c.title"], src["c.title"]);
  assert.equal(next["l.items.0"], "Parcele em 10x");
});

test("acceptedSource: chave que saiu do job fica no registro (a tradução dela continua no <lang>.json)", () => {
  // item 2 removido, aceito; depois outro item volta no mesmo índice: tem que acusar
  const before = { "l.items.0": "Frete grátis", "l.items.2": "Brinde" };
  const now = { "l.items.0": "Frete grátis" };
  const rec = acceptedSource(now, before, [], []);
  assert.equal(rec["l.items.2"], "Brinde");
  assert.deepEqual(staleKeys({ ...now, "l.items.2": "Cupom" }, rec, { "l.items.0": "Free shipping", "l.items.2": "Gift" }), ["l.items.2"]);
});
