import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { edgeFade, MAX_MARKS, MAX_PARTICLES, MONOLITH_MIN_DEPTH, projectPoint, timelineCursor, timelineFocus, timelineMarks, timelinePoint, clampCount, flicker, monolithDepth, monolithLayout, monolithRise, monolithZ, moonPositions, mulberry32, particlePositions, planetDistance, planetSurface, ribBars, spreadBox, travel, wrapParticles } from "./dark3d";
import * as THREE from "three";
import { jobSchema } from "./schema";
import { props } from "./testing";
import { planTimeline, readingSeconds, sceneTexts, sceneWords } from "./timeline";

const job = (scene: Record<string, unknown>) => ({ slug: "t", brand: "t", scenes: [{ id: "d", type: "dark3d", ...scene }] });

describe("dark3d: schema", () => {
  test("aceita os três ambientes e os campos opcionais", () => {
    for (const env of ["corredor", "poeira", "vazio"]) assert.equal(jobSchema.safeParse(job({ env })).success, true);
    const r = jobSchema.safeParse(job({ env: "poeira", seed: 3, lightColor: "#5fa8b8", fogDensity: 0.1, speed: 1, depth: 50, ribs: 10, count: 5000, size: 0.04, drift: 0.2, title: "x" }));
    assert.equal(r.success, true);
  });
  test("env é obrigatório e fechado; cor e limites são validados", () => {
    assert.equal(jobSchema.safeParse(job({})).success, false);
    assert.equal(jobSchema.safeParse(job({ env: "oceano" })).success, false);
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

describe("dark3d: planeta", () => {
  test("schema aceita o ambiente e os campos; limites validados", () => {
    assert.equal(jobSchema.safeParse(job({ env: "planeta", radius: 3, atmosphereColor: "#ff8844", rim: 2, rotation: -0.2, moons: 3, count: 800 })).success, true);
    assert.equal(jobSchema.safeParse(job({ env: "planeta", moons: 5 })).success, false);
    assert.equal(jobSchema.safeParse(job({ env: "planeta", radius: 0.1 })).success, false);
    assert.equal(jobSchema.safeParse(job({ env: "planeta", radius: 4.5 })).success, false);
    assert.equal(jobSchema.safeParse(job({ env: "planeta", atmosphereColor: "azul" })).success, false);
  });
  test("superfície: mesma semente, mesmos bytes; outra semente, outra; tons escuros e opacos", () => {
    const a = planetSurface(3, 64, 32), b = planetSurface(3, 64, 32), c = planetSurface(4, 64, 32);
    assert.deepEqual(a, b);
    assert.notDeepEqual(a, c);
    assert.equal(a.length, 64 * 32 * 4);
    let max = 0;
    for (let i = 0; i < a.length; i += 4) { max = Math.max(max, a[i], a[i + 1], a[i + 2]); assert.equal(a[i + 3], 255); }
    assert.ok(max <= 130, `máximo ${max}`);
  });
  test("superfície fecha na emenda (coluna 0 parecida com a última)", () => {
    const w = 128, h = 16, s = planetSurface(9, w, h);
    let diff = 0;
    for (let y = 0; y < h; y++) diff += Math.abs(s[(y * w) * 4 + 2] - s[(y * w + w - 1) * 4 + 2]);
    assert.ok(diff / h < 6, `diferença média ${diff / h}`);
  });
  test("sem emenda horizontal: linhas vizinhas variam pouco em toda a altura", () => {
    const w = 256, h = 128, s = planetSurface(11, w, h);
    let worst = 0;
    for (let y = 1; y < h; y++) {
      let d = 0;
      for (let x = 0; x < w; x++) d += Math.abs(s[(y * w + x) * 4 + 2] - s[((y - 1) * w + x) * 4 + 2]);
      worst = Math.max(worst, d / w);
    }
    // com a emenda antiga o equador dava 6 a 8 de média; sem ela, a variação é suave (pico de uns 4)
    assert.ok(worst < 5.5, `pior média entre linhas vizinhas: ${worst}`);
  });
  test("distância: câmera fora do halo e das órbitas em qualquer raio", () => {
    for (const r of [0.5, 1, 2.4, 3, 4]) {
      const dist = planetDistance(r);
      assert.ok(dist > 1.14 * r + 1, `halo r=${r}`);
      for (let f = 0; f < 2000; f += 50) for (const m of moonPositions(f, 30, 4, 3, r)) assert.ok(m.z + m.r < dist - 1.5, `lua r=${r} z=${m.z}`);
    }
  });
  test("luas: até 4, determinísticas, andam com o quadro e ficam perto do planeta", () => {
    assert.equal(moonPositions(0, 30, 9, 1, 2).length, 4);
    assert.equal(moonPositions(0, 30, -1, 1, 2).length, 0);
    assert.deepEqual(moonPositions(120, 30, 2, 5, 2), moonPositions(120, 30, 2, 5, 2));
    assert.notDeepEqual(moonPositions(0, 30, 2, 5, 2), moonPositions(120, 30, 2, 5, 2));
    for (let f = 0; f < 3000; f += 97)
      for (const m of moonPositions(f, 30, 4, 5, 2)) {
        const d = Math.hypot(m.x, m.y, m.z);
        assert.ok(d > 2 * 1.3 && d < 2 * 3, `distância ${d}`);
      }
  });
});

describe("dark3d: monolitos", () => {
  test("schema aceita o ambiente e os campos; limites validados", () => {
    assert.equal(jobSchema.safeParse(job({ env: "monolitos", count: 30, heightRange: [1, 8], spacing: 4, emissiveEdge: "#ff6633" })).success, true);
    assert.equal(jobSchema.safeParse(job({ env: "monolitos", heightRange: [1] })).success, false);
    assert.equal(jobSchema.safeParse(job({ env: "monolitos", spacing: 0.5 })).success, false);
    assert.equal(jobSchema.safeParse(job({ env: "monolitos", emissiveEdge: "azul" })).success, false);
  });
  test("disposição: determinística, duas fileiras com corredor, alturas na faixa, até 200", () => {
    const a = monolithLayout(3, 24, [2, 6], 3);
    assert.deepEqual(a, monolithLayout(3, 24, [2, 6], 3));
    assert.notDeepEqual(a, monolithLayout(4, 24, [2, 6], 3));
    assert.equal(a.filter((m) => m.x < 0).length, 12);
    for (const m of a) {
      assert.ok(Math.abs(m.x) >= 3 * 0.75 && Math.abs(m.x) <= 3 * 1.25, `x ${m.x}`);
      assert.ok(m.h >= 2 && m.h <= 6, `h ${m.h}`);
      assert.ok(m.z <= 0 && m.z >= -monolithDepth(24, 3), `z ${m.z}`);
    }
    assert.equal(monolithLayout(1, 5000, [2, 6], 3).length, 200);
    // faixa invertida é aceita
    for (const m of monolithLayout(1, 10, [6, 2], 3)) assert.ok(m.h >= 2 && m.h <= 6);
  });
  test("poucos blocos ou espaçamento curto: o caminho ainda tem a profundidade mínima e a volta fica longe", () => {
    for (const [count, spacing] of [[2, 3.2], [8, 3.2], [24, 1], [1, 1], [200, 20]]) {
      const depth = monolithDepth(count, spacing);
      assert.ok(depth >= MONOLITH_MIN_DEPTH - 1e-9, `${count}/${spacing}: ${depth}`);
      for (const m of monolithLayout(5, count, [2, 6], spacing)) assert.ok(m.z <= 0 && m.z >= -depth, `${count}/${spacing}: z ${m.z}`);
    }
  });
  test("bloco que acabou de dar a volta sobe do chão; no resto do caminho fica inteiro", () => {
    const depth = 36;
    assert.equal(monolithRise(-depth + 2, depth), 0);
    assert.ok(monolithRise(-depth + 3, depth) < 0.3);
    assert.equal(monolithRise(-10, depth), 1);
    assert.equal(monolithRise(1, depth), 1);
  });
  test("andar dá a volta: z sempre dentro da profundidade, laço contínuo", () => {
    const depth = 36;
    for (const t of [0, 5, 50, 500, 5000]) {
      const z = monolithZ(-10, t, depth);
      assert.ok(z >= -depth + 2 && z < 2, `t=${t}: ${z}`);
    }
    assert.ok(Math.abs(monolithZ(-10, 0, depth) - monolithZ(-10, depth, depth)) < 1e-9);
    assert.ok(Math.abs(monolithZ(-10, 0, depth) - -10) < 1e-9);
  });
});

describe("dark3d: linha-do-tempo", () => {
  test("schema aceita marcos e foco; limites validados", () => {
    const marks = [{ label: "1969" }, { label: "1991" }, {}];
    assert.equal(jobSchema.safeParse(job({ env: "linha-do-tempo", marks, focusIndex: 1, spacing: 4 })).success, true);
    assert.equal(jobSchema.safeParse(job({ env: "linha-do-tempo" })).success, true);
    assert.equal(jobSchema.safeParse(job({ env: "linha-do-tempo", marks: [] })).success, false);
    assert.equal(jobSchema.safeParse(job({ env: "linha-do-tempo", marks: Array.from({ length: 25 }, () => ({})) })).success, false);
    assert.equal(jobSchema.safeParse(job({ env: "linha-do-tempo", focusIndex: -1 })).success, false);
  });
  test("marcos: os do job (até 24) ou o padrão sem rótulo; foco padrão é o último, fora da lista cai nas pontas", () => {
    assert.equal(timelineMarks(undefined, 5).length, 5);
    assert.equal(timelineMarks([{ label: "a" }], 5).length, 1);
    assert.equal(timelineMarks(Array.from({ length: 40 }, () => ({})), 5).length, MAX_MARKS);
    assert.equal(timelineFocus(5, undefined), 4);
    assert.equal(timelineFocus(5, 2), 2);
    assert.equal(timelineFocus(5, 9), 4);
    assert.equal(timelineFocus(1, undefined), 0);
  });
  test("cursor sai do marco anterior e chega no foco em 1/(0,8*speed) s, sem voltar", () => {
    const fps = 30;
    assert.equal(timelineCursor(0, fps, 0.5, 3), 2);
    assert.equal(timelineCursor(fps * 2.5, fps, 0.5, 3), 3);
    assert.equal(timelineCursor(fps * 10, fps, 0.5, 3), 3);
    assert.equal(timelineCursor(10, fps, 0, 3), 3);
    let prev = -Infinity;
    for (let f = 0; f <= 90; f++) {
      const c = timelineCursor(f, fps, 0.5, 3);
      assert.ok(c >= prev - 1e-12, `quadro ${f}`);
      prev = c;
    }
  });
  test("marco no cursor fica no centro horizontal da tela; os seguintes vão para a direita e para o fundo", () => {
    for (const [w, h, vertical] of [[1920, 1080, false], [1080, 1920, true]] as const) {
      const on = projectPoint(timelinePoint(3, 3, 3, vertical), 62, w, h);
      assert.ok(on.visible);
      assert.ok(Math.abs(on.x - w / 2) < 1e-6, `${w}x${h}: ${on.x}`);
      assert.ok(on.y > h / 2, "abaixo do centro (o texto fica no meio)");
      const next = timelinePoint(4, 3, 3, vertical);
      const here = timelinePoint(3, 3, 3, vertical);
      assert.ok(next[0] > here[0] && next[2] < here[2]);
      assert.ok(projectPoint(next, 62, w, h).x > on.x);
    }
  });
  test("projeção: atrás da câmera não aparece; ponto no eixo cai no centro", () => {
    assert.equal(projectPoint([0, 0, 1], 62, 1920, 1080).visible, false);
    const c = projectPoint([0, 0, -5], 62, 1920, 1080);
    assert.deepEqual([c.x, c.y, c.visible], [960, 540, true]);
  });
  test("projeção bate com a PerspectiveCamera do three em ponto fora do eixo", () => {
    for (const [w, h] of [[1920, 1080], [1080, 1920]]) {
      const cam = new THREE.PerspectiveCamera(62, w / h, 0.1, 400);
      cam.updateMatrixWorld();
      for (const p of [[2.3, -1.9, -8], [-4, 1.2, -12.5]] as const) {
        const v = new THREE.Vector3(...p).project(cam);
        const r = projectPoint(p, 62, w, h);
        assert.ok(Math.abs(r.x - (v.x + 1) * w / 2) < 1e-6 && Math.abs(r.y - (1 - v.y) * h / 2) < 1e-6, `${w}x${h} ${p}`);
      }
    }
  });
  test("rótulo some perto da borda em vez de aparecer cortado", () => {
    assert.equal(edgeFade(960, 1920), 1);
    assert.equal(edgeFade(0, 1920), 0);
    assert.equal(edgeFade(-50, 1920), 0);
    assert.equal(edgeFade(1920, 1920), 0);
    assert.ok(edgeFade(100, 1920) > 0 && edgeFade(100, 1920) < 1);
  });
  test("rótulos contam no tempo de leitura", () => {
    const s = jobSchema.parse(job({ env: "linha-do-tempo", title: "x", marks: [{ label: "Ideia" }, { label: "Protótipo" }] })).scenes[0];
    assert.deepEqual(sceneTexts(s).filter(Boolean), ["x", "Ideia", "Protótipo"]);
  });
});
