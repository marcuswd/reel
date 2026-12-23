import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { fetchRetry, HttpError, isTransient, retryAfterMs } from "./http.ts";

const res = (status: number, headers: Record<string, string> = {}) => new Response(status === 200 ? "ok" : null, { status, headers });

describe("retryAfterMs", () => {
  test("segundos, data HTTP, ausente e limite", () => {
    assert.equal(retryAfterMs("3", 5000, 15000), 3000);
    assert.equal(retryAfterMs(null, 5000, 15000), 5000);
    assert.equal(retryAfterMs("120", 5000, 15000), 15000);
    assert.equal(retryAfterMs(new Date(10_000).toUTCString(), 5000, 15000, 4_000), 6000);
    assert.equal(retryAfterMs("lixo", 5000, 15000), 5000);
  });
});

describe("fetchRetry", () => {
  test("429 e depois 200: tenta de novo após esperar o Retry-After", async () => {
    const seq = [res(429, { "retry-after": "2" }), res(200)];
    const waits: number[] = [];
    const r = await fetchRetry("http://x", {}, { fetch: async () => seq.shift()!, sleep: async (ms) => void waits.push(ms) });
    assert.equal(r.status, 200);
    assert.deepEqual(waits, [2000]);
  });
  test("429 persistente: devolve o 429 depois das tentativas, sem laço infinito", async () => {
    let calls = 0;
    const r = await fetchRetry("http://x", {}, { tries: 3, fetch: async () => (calls++, res(429)), sleep: async () => {} });
    assert.equal(r.status, 429);
    assert.equal(calls, 3);
  });
  test("404 não é repetido; tries 1 nunca repete", async () => {
    let calls = 0;
    assert.equal((await fetchRetry("http://x", {}, { fetch: async () => (calls++, res(404)), sleep: async () => {} })).status, 404);
    assert.equal((await fetchRetry("http://x", {}, { tries: 1, fetch: async () => (calls++, res(503)), sleep: async () => {} })).status, 503);
    assert.equal(calls, 2);
  });
  test("cada tentativa ganha um prazo novo", async () => {
    const signals: (AbortSignal | null | undefined)[] = [];
    const seq = [res(503), res(200)];
    await fetchRetry("http://x", {}, { timeoutMs: 1000, fetch: async (_u, init) => (signals.push(init?.signal), seq.shift()!), sleep: async () => {} });
    assert.equal(signals.length, 2);
    assert.ok(signals[0] && signals[1] && signals[0] !== signals[1]);
  });
});

describe("isTransient", () => {
  test("429, 503 e tempo esgotado sim; 404 e erro de rede não", () => {
    assert.equal(isTransient(new HttpError(429, "u")), true);
    assert.equal(isTransient(new HttpError(503, "u")), true);
    assert.equal(isTransient(Object.assign(new Error("t"), { name: "TimeoutError" })), true);
    assert.equal(isTransient(new HttpError(404, "u")), false);
    assert.equal(isTransient(new TypeError("fetch failed")), false);
  });
});
