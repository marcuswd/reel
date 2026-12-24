import assert from "node:assert/strict";
import { test } from "node:test";
import { querySlug, searchQuery } from "./media-query.ts";

test("searchQuery: --q, palavras soltas ou nada", () => {
  assert.equal(searchQuery("acai bowl", []), "acai bowl");
  assert.equal(searchQuery(undefined, ["pão", "de", "queijo"]), "pão de queijo");
  assert.equal(searchQuery(undefined, []), null);
  assert.equal(searchQuery("   ", []), null);
});

test("querySlug: termo simples fica como antes", () => {
  assert.equal(querySlug("acai bowl"), "acai-bowl");
  assert.equal(querySlug("  Praia   4K "), "praia-4k");
});

test("querySlug: acento mantém a letra e ganha hash", () => {
  assert.match(querySlug("Açaí na tigela"), /^acai-na-tigela-[0-9a-f]{8}$/);
  assert.match(querySlug("pão de queijo"), /^pao-de-queijo-[0-9a-f]{8}$/);
});

test("querySlug: buscas diferentes nunca dividem o arquivo", () => {
  const pairs = [
    ["café", "cafú"], // antes: os dois "caf-"
    ["açaí", "acai"],
    ["Москва 2024", "Казань 2024"], // os dois davam "2024"
    ["咖啡 4k", "寿司 4k"],
    ["咖啡", "寿司"],
    ["a".repeat(40) + " praia", "a".repeat(40) + " campo"], // mesmos 40 primeiros
    ["praia!", "praia?"],
  ];
  for (const [a, b] of pairs) assert.notEqual(querySlug(a), querySlug(b), `${a} x ${b}`);
});

test("querySlug: estável, sem hífen nas pontas e sem depender de NFC/NFD", () => {
  assert.equal(querySlug("咖啡"), querySlug("咖啡"));
  assert.match(querySlug("咖啡"), /^q-[0-9a-f]{8}$/);
  assert.equal(querySlug("café".normalize("NFD")), querySlug("café".normalize("NFC")));
  const long = querySlug("a".repeat(39) + " bbbb");
  assert.ok(!long.includes("--") && !long.startsWith("-"), long);
});
