import assert from "node:assert/strict";
import { join } from "node:path";
import { describe, test } from "node:test";
import { brandIdentity, decodeEntities, siteNameOf, slugify } from "./brand-name.ts";

const root = join("/", "x", "clientes");
const home = join("/", "home", "marcu");

describe("brandIdentity", () => {
  test("pasta videos: nome e slug vêm do cliente (pasta de cima)", () => {
    assert.deepEqual(brandIdentity(join(root, "Loja Azul", "videos"), { home }), { name: "Loja Azul", slug: "loja-azul", from: "pasta de cima" });
    assert.deepEqual(brandIdentity(join(root, "acme", "Videos") + "/", { home }), { name: "acme", slug: "acme", from: "pasta de cima" });
  });
  test("pasta com nome próprio: usa ela", () => {
    assert.deepEqual(brandIdentity(join("/", "x", "brands", "acme"), { home }), { name: "acme", slug: "acme", from: "pasta" });
  });
  test("--name manda no nome e no slug; --slug só no slug", () => {
    assert.deepEqual(brandIdentity(join(root, "acme", "videos"), { name: "Açaí do Zé" }), { name: "Açaí do Zé", slug: "acai-do-ze", from: "opção" });
    assert.deepEqual(brandIdentity(join(root, "acme", "videos"), { name: "Acme", slug: "acme-2" }), { name: "Acme", slug: "acme-2", from: "opção" });
    assert.deepEqual(brandIdentity(join(root, "Acme SA", "videos"), { slug: "acme-2", home }), { name: "Acme SA", slug: "acme-2", from: "pasta de cima" });
  });
  test("--name só com espaços conta como ausente", () => {
    assert.deepEqual(brandIdentity(join(root, "acme", "videos"), { name: "   ", home }), { name: "acme", slug: "acme", from: "pasta de cima" });
  });
  test("título do site: vira o nome; o slug segue a pasta do cliente", () => {
    assert.deepEqual(brandIdentity(join(root, "acme", "videos"), { siteName: "Acme Ltda ", home }), { name: "Acme Ltda", slug: "acme", from: "site" });
  });
  test("pasta não diz o cliente, mas o site diz: nome e slug do site", () => {
    assert.deepEqual(brandIdentity(join(root, "videos"), { siteName: "Loja Azul", home }), { name: "Loja Azul", slug: "loja-azul", from: "site" });
  });
  test("pasta de cima genérica, raiz ou a pasta do usuário: pede --name", () => {
    assert.match(brandIdentity(join(root, "videos"), { home }) as string, /--name/);
    assert.match(brandIdentity(join("/", "Desktop", "videos"), { home }) as string, /--name/);
    assert.match(brandIdentity(join("/", "videos"), { home }) as string, /--name/);
    assert.match(brandIdentity(join(home, "Videos"), { home }) as string, /--name/);
  });
  test("slug vazio vira erro", () => {
    assert.match(brandIdentity(join(root, "acme"), { name: "***" }) as string, /--slug/);
  });
  test("slugify tira acento e espaço", () => {
    assert.equal(slugify("  São João & Cia "), "sao-joao-cia");
  });
});

describe("brand new --from: nome tirado do site", () => {
  test("hífen do nome não corta; traço com espaço, | e · separam (antes \"Auto-Peças\" virava \"Auto\")", () => {
    assert.equal(siteNameOf("Auto-Peças Silva | Início"), "Auto-Peças Silva");
    assert.equal(siteNameOf("Padaria Pão Quente - Pães e doces"), "Padaria Pão Quente");
    assert.equal(siteNameOf("Clínica Vida – Saúde"), "Clínica Vida");
    assert.equal(siteNameOf("Loja · Home"), "Loja");
    assert.equal(siteNameOf(" | Início"), "Início");
    assert.equal(siteNameOf(undefined), undefined);
  });
  test("entidades HTML viram texto; og:site_name tem preferência", () => {
    assert.equal(siteNameOf("Silva &amp; Filhos"), "Silva & Filhos");
    assert.equal(siteNameOf("D&#39;Ávila &#x2013; Advocacia"), "D'Ávila");
    assert.equal(siteNameOf("Home | X", "A&ccedil;a&iacute; do Z&Eacute;"), "Açaí do ZÉ");
    assert.equal(decodeEntities("&foo; &#0; &lt;b&gt; &Constructor; &rsquo;"), "&foo; &#0; <b> &Constructor; ’");
    assert.equal(siteNameOf("Müller &raquo; Início"), "Müller");
    assert.equal(siteNameOf("M&uuml;ller &raquo; Início"), "Müller");
  });
});
