import assert from "node:assert/strict";
import { test } from "node:test";
import { KOKORO, PIPER_VOICES, voiceOf } from "./voices.ts";

test("Piper: pt cai na voz brasileira (antes caía em inglês); pt-PT na portuguesa", () => {
  assert.deepEqual(voiceOf(PIPER_VOICES, "pt"), { value: "pt_BR-faber-medium", fallback: false });
  assert.deepEqual(voiceOf(PIPER_VOICES, "pt-BR"), { value: "pt_BR-faber-medium", fallback: false });
  assert.deepEqual(voiceOf(PIPER_VOICES, "pt-PT"), { value: "pt_PT-tugão-medium", fallback: false });
  assert.deepEqual(voiceOf(PIPER_VOICES, "es-MX"), { value: "es_ES-davefx-medium", fallback: false });
});
test("idioma sem voz: inglês com fallback, para o comando avisar", () => {
  assert.deepEqual(voiceOf(PIPER_VOICES, "ja"), { value: "en_US-lessac-medium", fallback: true });
  assert.deepEqual(voiceOf(KOKORO, "de"), { value: ["af_heart", "en-us"], fallback: true });
  assert.deepEqual(voiceOf(KOKORO, "pt-BR"), { value: ["pf_dora", "pt-br"], fallback: false });
});
