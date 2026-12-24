import assert from "node:assert/strict";
import { test } from "node:test";
import { fmtId, langId, parseArgs, parseEnv, parseFormats } from "./env.ts";

test("argumentos: posicionais, --chave valor, --chave=valor e --flag", () => {
  assert.deepEqual(parseArgs(["render", "C:\\clientes\\x\\job", "--format", "all", "--draft", "--lang=en", "--dest=C:\\out=1"]), {
    pos: ["render", "C:\\clientes\\x\\job"],
    opt: { format: "all", draft: true, lang: "en", dest: "C:\\out=1" },
  });
  // valor vazio depois do igual vale como texto vazio; flag seguida de outra flag fica true
  assert.deepEqual(parseArgs(["--q=", "--a", "--b", "x"]).opt, { q: "", a: true, b: "x" });
  // booleanos por extenso: true liga, false desliga
  assert.deepEqual(parseArgs(["--draft=true", "--force=false", "--auto=false"]).opt, { draft: true });
  // campo=valor sem -- continua posicional (video scene)
  assert.deepEqual(parseArgs(["scene", "job", "3", "speed=1.5"]).pos, ["scene", "job", "3", "speed=1.5"]);
});

test("ids de idioma e formato para nomes de arquivo", () => {
  assert.equal(langId("pt-BR"), "pt-br");
  assert.equal(fmtId("9:16"), "9x16");
});

test(".env: espaços no fim e aspas saem do valor (antes \"abc   \" e 'abc\"  ')", () => {
  const env = parseEnv('\uFEFFA=abc   \r\nB="abc"  \n  C = \'x y\' \nD=\nE="a=b"\n# F=comentario\nG="sem fim\nH=a"b"\nminuscula=1');
  assert.deepEqual(env, { A: "abc", B: "abc", C: "x y", D: "", E: "a=b", G: '"sem fim', H: 'a"b"' });
});
test(".env: chave repetida vale a primeira não vazia (como antes)", () => {
  assert.deepEqual(parseEnv("K=novo\nK=velho\nV=\nV=x\nW=\nW="), { K: "novo", V: "x", W: "" });
});

test("--format: aceita 9x16 como 9:16, tira repetidos e devolve os desconhecidos", () => {
  assert.deepEqual(parseFormats("9:16,16:9"), { formats: ["9:16", "16:9"], bad: [] });
  assert.deepEqual(parseFormats(" 9x16 , 4X5,9:16"), { formats: ["9:16", "4:5"], bad: [] });
  assert.deepEqual(parseFormats("9x16,21:9,vertical"), { formats: ["9:16"], bad: ["21:9", "vertical"] });
  assert.deepEqual(parseFormats(""), { formats: [], bad: [] });
  assert.deepEqual(parseFormats("constructor,__proto__"), { formats: [], bad: ["constructor", "__proto__"] });
});
