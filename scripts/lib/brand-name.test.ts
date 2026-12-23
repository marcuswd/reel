import assert from "node:assert/strict";
import { join } from "node:path";
import { describe, test } from "node:test";
import { brandIdentity, slugify } from "./brand-name.ts";

const root = join("/", "x", "clientes");

describe("brandIdentity", () => {
  test("pasta videos: nome e slug vêm do cliente (pasta de cima)", () => {
    assert.deepEqual(brandIdentity(join(root, "Loja Azul", "videos"), {}), { name: "Loja Azul", slug: "loja-azul", from: "pasta de cima" });
    assert.deepEqual(brandIdentity(join(root, "acme", "Videos") + "/", {}), { name: "acme", slug: "acme", from: "pasta de cima" });
  });
  test("pasta com nome próprio: usa ela", () => {
    assert.deepEqual(brandIdentity(join("/", "x", "brands", "acme"), {}), { name: "acme", slug: "acme", from: "pasta" });
  });
  test("--name manda no nome e no slug; --slug só no slug", () => {
    assert.deepEqual(brandIdentity(join(root, "acme", "videos"), { name: "Açaí do Zé" }), { name: "Açaí do Zé", slug: "acai-do-ze", from: "opção" });
    assert.deepEqual(brandIdentity(join(root, "acme", "videos"), { name: "Acme", slug: "acme-2" }), { name: "Acme", slug: "acme-2", from: "opção" });
  });
  test("pasta de cima também genérica ou raiz: pede --name", () => {
    assert.match(brandIdentity(join(root, "videos"), {}) as string, /--name/);
    assert.match(brandIdentity(join("/", "Desktop", "videos"), {}) as string, /--name/);
    assert.match(brandIdentity(join("/", "videos"), {}) as string, /--name/);
  });
  test("slug vazio vira erro", () => {
    assert.match(brandIdentity(join(root, "acme"), { name: "***" }) as string, /--slug/);
  });
  test("slugify tira acento e espaço", () => {
    assert.equal(slugify("  São João & Cia "), "sao-joao-cia");
  });
});
