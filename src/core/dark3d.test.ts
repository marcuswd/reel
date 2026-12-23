import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { MAX_PARTICLES, clampCount, flicker, mulberry32, particlePositions, ribBars, spreadBox, travel, wrapParticles } from "./dark3d";
import { jobSchema } from "./schema";
import { props } from "./testing";
import { planTimeline, readingSeconds, sceneWords } from "./timeline";

const job = (scene: Record<string, unknown>) => ({ slug: "t", brand: "t", scenes: [{ id: "d", type: "dark3d", ...scene }] });

describe("dark3d: schema", () => {
  test("aceita os três ambientes e os campos opcionais", () => {
    for (const env of ["corredor", "poeira", "vazio"]) assert.equal(jobSchema.safeParse(job({ env })).success, true);
    const r = jobSchema.safeParse(job({ env: "poeira", seed: 3, lightColor: "#5fa8b8", fogDensity: 0.1, speed: 1, depth: 50, ribs: 10, count: 5000, size: 0.04, drift: 0.2, title: "x" }));
    assert.equal(r.success, true);
  });
  test("env é obrigatório e fechado; cor e limites são validados", () => {
    assert.equal(jobSchema.safeParse(job({})).success, false);
    assert.equal(jobSchema.safeParse(job({ env: "planeta" })).success, false);
    assert.equal(jobSchema.safeParse(job({ env: "vazio", lightColor: "ciano" })).success, false);
    assert.equal(jobSchema.safeParse(job({ env: "vazio", ribs: 0 })).success, false);
    assert.equal(jobSchema.safeParse(job({ env: "vazio", count: -1 })).success, false);
  });
});

describe("dark3d: PRNG e posições", () => {
  test("mesma semente, mesmas posições; semente diferente, outras", () => {
    const a = particlePositions(5, 500, [10, 6, 20]);
    const b = particlePositions(5, 500, [10, 6, 20]);
    const c = particlePositions(6, 500, [10, 6, 20]);
    assert.deepEqual(Array.from(a), Array.from(b));
    assert.notDeepEqual(Array.from(a), Array.from(c));
    assert.equal(a.length, 1500);
  });
  test("mulberry32 em [0,1) e reproduzível", () => {
    const r1 = mulberry32(1), r2 = mulberry32(1);
    for (let i = 0; i < 100; i++) { const v = r1(); assert.equal(v, r2()); assert.ok(v >= 0 && v < 1); }
  });
  test("posições ficam dentro da caixa", () => {
    const p = particlePositions(2, 1000, [10, 6, 20]);
    for (let i = 0; i < p.length; i += 3) assert.ok(Math.abs(p[i]) <= 5 && Math.abs(p[i + 1]) <= 3 && p[i + 2] <= 0 && p[i + 2] >= -20);
  });
  test("nervuras: 4 barras por nervura, determinísticas", () => {
    const a = ribBars(1, 10, 50, 3, 2.5);
    assert.equal(a.length, 40);
    assert.deepEqual(a, ribBars(1, 10, 50, 3, 2.5));
  });
});

describe("dark3d: limites e tempo", () => {
  test("contagem sob 20 mil, inteira, nunca negativa", () => {
    assert.equal(clampCount(1e9, 100), MAX_PARTICLES);
    assert.ok(MAX_PARTICLES < 20000);
    assert.equal(clampCount(-5, 100), 0);
    assert.equal(clampCount(undefined, 100), 100);
    assert.equal(clampCount(Number.NaN, 100), 100);
    assert.equal(particlePositions(1, 1e9, [1, 1, 1]).length, MAX_PARTICLES * 3);
  });
  test("cintilação e avanço dependem só do quadro", () => {
    assert.equal(flicker(10, 30, 7), flicker(10, 30, 7));
    assert.ok(flicker(10, 30, 7) > 0.5 && flicker(10, 30, 7) < 1.5);
    assert.equal(travel(60, 30, 1), 2 * 4);
  });
  test("timeline: duração mínima de 4 s, câmera estática, texto conta", () => {
    const p = props({ job: { scenes: [{ id: "d", type: "dark3d", env: "vazio" }, { id: "e", type: "dark3d", env: "vazio", title: "Uma frase curta" }] } });
    assert.equal(readingSeconds(p.job.scenes[0], "normal"), 4);
    assert.equal(sceneWords(p.job.scenes[1]), 3);
    const plan = planTimeline(p);
    assert.equal(plan.scenes[0].camera, "static");
    assert.ok(plan.scenes[0].frames >= 4 * 30 - 1);
  });
});

describe("dark3d: poeira dá a volta", () => {
  const spread = [16, 10, 24] as const;
  const box = spreadBox(spread);
  const base = particlePositions(9, 2000, spread);
  const inside = (p: Float32Array, b = box) => {
    for (let i = 0; i < p.length; i += 3)
      for (let k = 0; k < 3; k++) assert.ok(p[i + k] >= b.lo[k] - 1e-4 && p[i + k] <= b.lo[k] + b.size[k] + 1e-4, `eixo ${k}: ${p[i + k]}`);
  };
  test("sem deslocamento, as posições não mudam", () => {
    const w = wrapParticles(base, [0, 0, 0], box);
    assert.deepEqual(Array.from(w.positions), Array.from(base));
  });
  test("deslocamento grande (cena de 2 min) mantém todos os pontos na caixa", () => {
    // poeira padrão: z sobe 0,48/s e y 0,15/s; em 120 s a caixa inteira já teria saído da tela sem a volta
    for (const s of [20, 60, 120]) inside(wrapParticles(base, [Math.sin(s * 0.3) * 0.5, s * 0.15, s * 0.48], box).positions);
    // camada de trás (z deslocado em -6)
    const box2 = spreadBox(spread, -6);
    const back = base.map((v, i) => (i % 3 === 2 ? v - 6 : v));
    inside(wrapParticles(back, [0, 30, 200], box2).positions, box2);
  });
  test("a densidade se mantém: metade de frente da caixa tem cerca de metade dos pontos", () => {
    for (const s of [0, 45, 90]) {
      const p = wrapParticles(base, [0, s * 0.15, s * 1.8], box).positions;
      let front = 0;
      for (let i = 2; i < p.length; i += 3) if (p[i] > -12) front++;
      assert.ok(front > 850 && front < 1150, `t=${s}: ${front}`);
    }
  });
  test("deslocar pelo tamanho da caixa volta ao começo (laço contínuo)", () => {
    const a = wrapParticles(base, [0, 0, 0], box).positions;
    const b = wrapParticles(base, [16, 10, 24], box).positions;
    for (let i = 0; i < a.length; i++) assert.ok(Math.abs(a[i] - b[i]) < 1e-3);
  });
  test("brilho apaga perto das faces e é 1 no miolo", () => {
    const pts = new Float32Array([0, 0, -12, 0, 4.99, -12, 0, 0, -0.01, 7.99, 0, -12]);
    const { brightness } = wrapParticles(pts, [0, 0, 0], box);
    assert.equal(brightness[0], 1);
    for (const i of [1, 2, 3]) assert.ok(brightness[i] < 0.05, `${i}: ${brightness[i]}`);
    for (const v of wrapParticles(base, [1, 2, 3], box).brightness) assert.ok(v >= 0 && v <= 1);
  });
  test("eixo sem volta: deslocamento direto e sem apagar", () => {
    const pts = new Float32Array([7.99, 0, -12]);
    const w = wrapParticles(pts, [1, 0, 0], box, [false, true, true]);
    assert.ok(Math.abs(w.positions[0] - 8.99) < 1e-4);
    assert.equal(w.brightness[0], 1);
  });
  test("no quadro 0 o brilho médio quase não muda (só os eixos que andam apagam nas faces)", () => {
    const b = wrapParticles(base, [0, 0, 0], box, [false, true, true]).brightness;
    const mean = b.reduce((a, v) => a + v, 0) / b.length;
    assert.ok(mean > 0.9, `média ${mean}`);
    const still = wrapParticles(base, [0, 0, 0], box, [false, false, false]).brightness;
    assert.ok(still.every((v) => v === 1));
  });
  test("mesmo quadro, mesmo resultado", () => {
    assert.deepEqual(Array.from(wrapParticles(base, [1, 2, 30], box).positions), Array.from(wrapParticles(base, [1, 2, 30], box).positions));
  });
});
