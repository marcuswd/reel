import assert from "node:assert/strict";
import { test } from "node:test";
import { fmtId, langId, parseArgs } from "./env.ts";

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
