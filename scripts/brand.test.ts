// brand new --from: site que responde 429 ganha uma nova tentativa; se persistir, sai o brand.json padrão com aviso.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, test } from "node:test";
import { p } from "./lib/env.ts";

const brand = (args: string[]) =>
  new Promise<{ code: number | null; out: string }>((done) => {
    const c = spawn(process.execPath, ["--import", "tsx", p("scripts", "brand.ts"), ...args], { cwd: p(), env: { ...process.env, NO_FETCH_PROXY: "1" } }); // servidor local: sem proxy
    let out = "";
    c.stdout.on("data", (d) => (out += d));
    c.stderr.on("data", (d) => (out += d));
    c.on("close", (code) => done({ code, out }));
  });

const serve = (handler: (n: number) => { status: number; body?: string; headers?: Record<string, string> }) =>
  new Promise<{ url: string; server: Server; hits: () => number }>((ok) => {
    let n = 0;
    const server = createServer((_req, res) => {
      const r = handler(++n);
      res.writeHead(r.status, { "content-type": "text/html", ...r.headers });
      res.end(r.body ?? "");
    }).listen(0, "127.0.0.1", () => {
      const a = server.address() as { port: number };
      ok({ url: `http://127.0.0.1:${a.port}/`, server, hits: () => n });
    });
  });

describe("brand new --from", () => {
  const dir = mkdtempSync(join(tmpdir(), "reel brand "));
  after(() => rmSync(dir, { recursive: true, force: true }));
  const site = `<html><head><title>Loja Azul | Início</title><style>.a{color:#1d4ed8}.b{color:#1d4ed8}.c{color:#f97316}</style></head><body></body></html>`;

  test("429 com Retry-After e depois 200: usa o site", async () => {
    const s = await serve((n) => (n === 1 ? { status: 429, headers: { "retry-after": "0" } } : { status: 200, body: site }));
    try {
      const r = await brand(["new", join(dir, "a"), "--from", s.url]);
      assert.equal(r.code, 0, r.out);
      assert.match(r.out, /429 em .*nova tentativa/);
      const b = JSON.parse(readFileSync(join(dir, "a", "brand.json"), "utf8"));
      assert.equal(b.name, "Loja Azul");
      assert.equal(b.colors.primary, "#1d4ed8");
    } finally { s.server.close(); }
  });
  test("429 persistente: brand.json padrão e aviso que diz o que fazer", async () => {
    const s = await serve(() => ({ status: 429, headers: { "retry-after": "0" } }));
    try {
      const r = await brand(["new", join(dir, "b"), "--from", s.url, "--name", "Cliente B"]);
      assert.equal(r.code, 0, r.out);
      assert.match(r.out, /não deu para ler .*429.*marca padrão.*--force/s);
      assert.equal(s.hits(), 2);
      const b = JSON.parse(readFileSync(join(dir, "b", "brand.json"), "utf8"));
      assert.equal(b.name, "Cliente B");
      assert.equal(b.colors.primary, "#3b5bff");
    } finally { s.server.close(); }
  });
  test("--force sobre marca existente com o site em 429: não troca a marca pelo padrão", async () => {
    const s = await serve(() => ({ status: 429, headers: { "retry-after": "0" } }));
    try {
      const r = await brand(["new", join(dir, "a"), "--from", s.url, "--force"]);
      assert.notEqual(r.code, 0);
      assert.match(r.out, /ficou como estava/);
      assert.equal(JSON.parse(readFileSync(join(dir, "a", "brand.json"), "utf8")).name, "Loja Azul");
    } finally { s.server.close(); }
  });
  test("404 e endereço sem http: param com erro claro, sem brand.json", async () => {
    const s = await serve(() => ({ status: 404 }));
    try {
      const r = await brand(["new", join(dir, "c"), "--from", s.url]);
      assert.notEqual(r.code, 0);
      assert.match(r.out, /404.*Confira o endereço/);
      assert.equal(existsSync(join(dir, "c", "brand.json")), false);
    } finally { s.server.close(); }
    const r = await brand(["new", join(dir, "d"), "--from", "site.com.br"]);
    assert.notEqual(r.code, 0);
    assert.match(r.out, /endereço inválido "site\.com\.br"/);
    assert.equal(existsSync(join(dir, "d", "brand.json")), false);
  });
});

describe("brand new sem --name", () => {
  const dir = mkdtempSync(join(tmpdir(), "reel brand nome "));
  after(() => rmSync(dir, { recursive: true, force: true }));
  test("em <cliente>/videos o nome vem da pasta do cliente, não de \"videos\"", async () => {
    const r = await brand(["new", join(dir, "Loja Azul", "videos")]);
    assert.equal(r.code, 0, r.out);
    const b = JSON.parse(readFileSync(join(dir, "Loja Azul", "videos", "brand.json"), "utf8"));
    assert.equal(b.name, "Loja Azul");
    assert.equal(b.slug, "loja-azul");
    assert.match(r.out, /pasta do cliente/);
  });
  test("pasta de cima genérica: pede --name e não grava nada", async () => {
    const r = await brand(["new", join(dir, "clientes", "videos")]);
    assert.notEqual(r.code, 0);
    assert.match(r.out, /--name/);
    assert.equal(existsSync(join(dir, "clientes", "videos", "brand.json")), false);
  });
  test("pasta de cima genérica com --from: o nome vem do título do site", async () => {
    const s = await serve(() => ({ status: 200, body: "<html><head><title>Loja Verde | Início</title></head></html>" }));
    try {
      const r = await brand(["new", join(dir, "clientes2", "clientes", "videos"), "--from", s.url]);
      assert.equal(r.code, 0, r.out);
      const b = JSON.parse(readFileSync(join(dir, "clientes2", "clientes", "videos", "brand.json"), "utf8"));
      assert.equal(b.name, "Loja Verde");
      assert.equal(b.slug, "loja-verde");
    } finally { s.server.close(); }
  });
  test("título com hífen no nome e entidade HTML: nome inteiro e decodificado", async () => {
    const s = await serve(() => ({ status: 200, body: "<html><head><title>Auto-Pe&ccedil;as Silva &amp; Filhos | In&iacute;cio</title></head></html>" }));
    try {
      const r = await brand(["new", join(dir, "clientes3", "clientes", "videos"), "--from", s.url]);
      assert.equal(r.code, 0, r.out);
      const b = JSON.parse(readFileSync(join(dir, "clientes3", "clientes", "videos", "brand.json"), "utf8"));
      assert.deepEqual([b.name, b.slug], ["Auto-Peças Silva & Filhos", "auto-pecas-silva-filhos"]);
    } finally { s.server.close(); }
  });
  test("og:site_name com apóstrofo vale inteiro e passa na frente do título", async () => {
    const s = await serve(() => ({ status: 200, body: `<html><head><title>Início | Loja</title><meta property="og:site_name" content="Sant'Ana Móveis"></head></html>` }));
    try {
      const r = await brand(["new", join(dir, "clientes4", "clientes", "videos"), "--from", s.url]);
      assert.equal(r.code, 0, r.out);
      assert.equal(JSON.parse(readFileSync(join(dir, "clientes4", "clientes", "videos", "brand.json"), "utf8")).name, "Sant'Ana Móveis");
    } finally { s.server.close(); }
  });
});
