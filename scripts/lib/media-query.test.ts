import assert from "node:assert/strict";
import { test } from "node:test";
import { querySlug, searchQuery } from "./media-query.ts";

test("searchQuery: --q, palavras soltas ou nada", () => {
  assert.equal(searchQuery("acai bowl", []), "acai bowl");
  assert.equal(searchQuery(undefined, ["pão", "de", "queijo"]), "pão de queijo");
  assert.equal(searchQuery(undefined, []), null);
  assert.equal(searchQuery("   ", []), null);
});

test("querySlug: acento sai sem levar a letra junto", () => {
  assert.equal(querySlug("Açaí na tigela"), "acai-na-tigela");
  assert.equal(querySlug("pão de queijo"), "pao-de-queijo");
  // antes: "café" e "cafú" davam os dois "caf-" e uma busca apagava a outra
  assert.notEqual(querySlug("café"), querySlug("cafú"));
});

test("querySlug: sem hífen nas pontas, nem depois do corte em 40", () => {
  assert.equal(querySlug("  -- praia! "), "praia");
  const long = querySlug("a".repeat(39) + " bbbb");
  assert.ok(long.length <= 40 && !long.endsWith("-"), long);
});

test("querySlug: termo sem letra latina ganha hash estável e distinto", () => {
  const a = querySlug("咖啡");
  assert.match(a, /^q-[0-9a-f]+$/);
  assert.equal(querySlug("咖啡"), a);
  assert.notEqual(querySlug("寿司"), a);
});
