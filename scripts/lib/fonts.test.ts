import assert from "node:assert/strict";
import { test } from "node:test";
import { fontEntry, outlinesFile } from "./fonts.ts";

test("contorno do título 3D: .woff do peso mais forte, só no heading e se o pacote tiver", () => {
  const all = () => true;
  assert.equal(outlinesFile("inter", "heading", ["700", "900", "800"], all), "inter-latin-900-normal.woff");
  assert.equal(outlinesFile("inter", "body", ["400", "700"], all), undefined);
  assert.equal(outlinesFile("inter", "heading", ["700"], () => false), undefined);
  assert.equal(outlinesFile("inter", "heading", [], all), undefined);
});

test("brand font mantém scale e uppercase da marca (antes regravava só família e arquivos)", () => {
  const prev = { family: "Anton", files: { 400: "fonts/anton-latin-400-normal.woff2" }, scale: 1.3, uppercase: true, outlines: "fonts/anton-latin-400-normal.woff" };
  assert.deepEqual(fontEntry(prev, "Anton", { 400: "fonts/a.woff2" }, "fonts/a.woff"), { family: "Anton", files: { 400: "fonts/a.woff2" }, scale: 1.3, uppercase: true, outlines: "fonts/a.woff" });
  assert.deepEqual(fontEntry(prev, "Inter", { 400: "fonts/i.woff2" }), { family: "Inter", files: { 400: "fonts/i.woff2" }, scale: 1.3, uppercase: true }, "sem contorno novo, o antigo sai");
  assert.deepEqual(fontEntry(undefined, "Inter", {}), { family: "Inter", files: {} });
});
