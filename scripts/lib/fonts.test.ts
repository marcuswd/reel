import assert from "node:assert/strict";
import { test } from "node:test";
import { outlinesFile } from "./fonts.ts";

test("contorno do título 3D: .woff do peso mais forte, só no heading e se o pacote tiver", () => {
  const all = () => true;
  assert.equal(outlinesFile("inter", "heading", ["700", "900", "800"], all), "inter-latin-900-normal.woff");
  assert.equal(outlinesFile("inter", "body", ["400", "700"], all), undefined);
  assert.equal(outlinesFile("inter", "heading", ["700"], () => false), undefined);
  assert.equal(outlinesFile("inter", "heading", [], all), undefined);
});
