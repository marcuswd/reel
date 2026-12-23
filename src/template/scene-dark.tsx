// Cena `dark3d` (canal dark): fundo 3D escuro sem IA de imagem. Tudo sai de useCurrentFrame()
// (nada de useFrame, Math.random ou relógio); posições por PRNG com semente; sem estado entre quadros.
// Brilho falso por sprites aditivos (sem pós-processamento); texto 2D por cima, ou título 3D extrudado com `text3d`.
import { ThreeCanvas } from "@remotion/three";
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AbsoluteFill, continueRender, delayRender, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import * as THREE from "three";
import { clamp, ease, fontStack, src, useBrand, useLayout } from "../core/context";
import { layoutTitle, missingGlyphs, parseFont, title3dPlacement, toShapes, type OutlineFont, type PathCmd, type Title3d } from "../core/text3d";
import { DARK_DEFAULTS as D, clampCount, flicker, monolithDepth, edgeFade, projectPoint, timelineCursor, timelineFocus, timelineMarks, timelinePoint, TIMELINE_ANGLE, monolithLayout, monolithRise, monolithZ, moonPositions, particlePositions, planetDistance, planetSurface, ribBars, spreadBox, travel, wrapParticles, type WrapBox } from "../core/dark3d";
import { Eyebrow, Words, autoSize } from "../core/text";
import { SceneBg, useIn, type Of } from "./scenes-extra";
import { Safe } from "./ui";

/** Textura de brilho radial (círculo suave), para sprites aditivos. */
const glowTexture = () => {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.25, "rgba(255,255,255,0.45)");
  grad.addColorStop(0.6, "rgba(255,255,255,0.1)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
};

/** Sprite de brilho aditivo (a névoa não o afeta). */
const Glow: React.FC<{ tex: THREE.Texture; color: string; position: [number, number, number]; scale: number; opacity: number }> = ({ tex, color, position, scale, opacity }) => (
  <sprite position={position} scale={[scale, scale, 1]}>
    <spriteMaterial map={tex} color={color} transparent opacity={opacity} blending={THREE.AdditiveBlending} depthWrite={false} fog={false} />
  </sprite>
);

/** Nervuras do corredor: 4 barras por nervura numa única InstancedMesh, fixas; o grupo anda e repete no passo. */
const Ribs: React.FC<{ bars: ReturnType<typeof ribBars>; offset: number }> = ({ bars, offset }) => {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    const o = new THREE.Object3D();
    bars.forEach((b, i) => {
      o.position.set(b.x, b.y, b.z);
      o.scale.set(b.sx, b.sy, b.sz);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  }, [bars]);
  return (
    <group position={[0, 0, offset]}>
      <instancedMesh ref={ref} args={[undefined, undefined, bars.length]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#2a3640" metalness={0.3} roughness={0.55} />
      </instancedMesh>
    </group>
  );
};

/**
 * Pontos de poeira (uma chamada de desenho só), brilho por sprite redondo aditivo. O deslocamento `shift` é
 * aplicado ponto a ponto dentro da caixa `box` nos eixos `axes` (dá a volta), então a poeira não acaba em cena
 * longa; o alfa por vértice (cor RGBA, RGB = 1) apaga o ponto perto das faces: com SRC_ALPHA na mistura aditiva
 * a cor cai junto, e o ponto apagado não escurece um `background` atrás do canvas transparente.
 */
const Dust: React.FC<{ positions: Float32Array; box: WrapBox; axes: readonly [boolean, boolean, boolean]; shift: readonly [number, number, number]; size: number; color: string; tex: THREE.Texture; opacity: number }> = ({ positions, box, axes, shift, size, color, tex, opacity }) => {
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(positions.length), 3));
    g.setAttribute("color", new THREE.BufferAttribute(new Float32Array((positions.length / 3) * 4), 4));
    return g;
  }, [positions]);
  useEffect(() => () => geo.dispose(), [geo]);
  // escreve no render (não em efeito) para o quadro sair já com as posições deste quadro
  const w = wrapParticles(positions, shift, box, axes);
  const pa = geo.getAttribute("position") as THREE.BufferAttribute;
  const ca = geo.getAttribute("color") as THREE.BufferAttribute;
  (pa.array as Float32Array).set(w.positions);
  const col = ca.array as Float32Array;
  for (let i = 0; i < w.brightness.length; i++) { col[i * 4] = col[i * 4 + 1] = col[i * 4 + 2] = 1; col[i * 4 + 3] = w.brightness[i]; }
  pa.needsUpdate = true;
  ca.needsUpdate = true;
  return (
    <points geometry={geo} frustumCulled={false}>
      <pointsMaterial map={tex} color={color} vertexColors size={size * 4} sizeAttenuation transparent opacity={opacity} blending={THREE.AdditiveBlending} depthWrite={false} />
    </points>
  );
};

/** Direção da luz do planeta (a câmera fica parada na origem olhando para -z: mundo e vista coincidem). */
const SUN: [number, number, number] = [-6, 3, 1];
const ATMO_VERT = `
varying vec3 vN;
varying vec3 vView;
void main() {
  vN = normalize(normalMatrix * normal);
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vView = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;
const ATMO_FRAG = `
uniform vec3 color;
uniform float rim;
uniform float strength;
uniform vec3 light;
uniform float back;
varying vec3 vN;
varying vec3 vView;
void main() {
  vec3 n = normalize(vN);
  float d = dot(n, normalize(vView));
  // de frente: borda fina no limbo; por trás (esfera 1,14 do raio, faces internas): cresce de fora (0) até o limbo
  // do planeta, onde -d vale cerca de 0,48
  float f = back > 0.5 ? pow(clamp(-d / 0.48, 0.0, 1.0), rim) : pow(1.0 - clamp(d, 0.0, 1.0), rim);
  // mais forte do lado da luz, sem sumir do lado escuro
  float lit = 0.18 + 0.82 * smoothstep(-0.3, 0.9, dot(n, light));
  gl_FragColor = vec4(color, f * strength * lit);
  #include <colorspace_fragment>
}`;

/** Halo de atmosfera (fresnel aditivo): `back` desenha a borda de fora, por trás do planeta. */
const Atmosphere: React.FC<{ radius: number; color: string; rim: number; strength: number; back?: boolean }> = ({ radius, color, rim, strength, back }) => {
  const uniforms = useMemo(() => ({ color: { value: new THREE.Color(color) }, rim: { value: rim }, strength: { value: strength }, light: { value: new THREE.Vector3(...SUN).normalize() }, back: { value: back ? 1 : 0 } }), [color, rim, strength, back]);
  return (
    <mesh scale={back ? 1.14 : 1.005}>
      <sphereGeometry args={[radius, 64, 48]} />
      <shaderMaterial uniforms={uniforms} vertexShader={ATMO_VERT} fragmentShader={ATMO_FRAG} transparent depthWrite={false} blending={THREE.AdditiveBlending} side={back ? THREE.BackSide : THREE.FrontSide} />
    </mesh>
  );
};

/** Planeta: esfera com superfície por semente, luz de lado, halo de atmosfera, luas e estrelas paradas. */
const Planet: React.FC<{ seed: number; radius: number; atmosphere: string; rim: number; spin: number; moons: number; stars: number; y: number; fadeIn: number; tex: THREE.Texture }> = ({ seed, radius, atmosphere, rim, spin, moons, stars, y, fadeIn, tex }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const surface = useMemo(() => {
    const w = 512, h = 256;
    const t = new THREE.DataTexture(planetSurface(seed, w, h), w, h, THREE.RGBAFormat);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    return t;
  }, [seed]);
  useEffect(() => () => surface.dispose(), [surface]);
  const starPos = useMemo(() => particlePositions(seed + 303, stars, [170, 110, 60]), [seed, stars]);
  const starBox = useMemo(() => spreadBox([170, 110, 60]), []);
  const t = frame / fps;
  const dist = planetDistance(radius);
  const center: [number, number, number] = [0, (y * dist) / 9, -dist];
  return (
    <>
      <group position={[0, 0, -60]}>
        <Dust positions={starPos} box={starBox} axes={[false, false, false]} shift={[0, 0, 0]} size={0.22} color="#cfe0ea" tex={tex} opacity={0.85 * fadeIn} />
      </group>
      <group position={center}>
        <Glow tex={tex} color={atmosphere} position={[0, 0, -radius * 0.6]} scale={radius * 4.2} opacity={0.22 * fadeIn} />
        <mesh rotation={[0.35, t * spin, 0.12]}>
          <sphereGeometry args={[radius, 96, 64]} />
          <meshStandardMaterial map={surface} roughness={0.95} metalness={0} />
        </mesh>
        <Atmosphere radius={radius} color={atmosphere} rim={rim} strength={0.75 * fadeIn} back />
        <Atmosphere radius={radius} color={atmosphere} rim={rim + 1.5} strength={0.6 * fadeIn} />
        {moonPositions(frame, fps, moons, seed, radius).map((m, i) => (
          <mesh key={i} position={[m.x, m.y, m.z]}>
            <sphereGeometry args={[m.r, 32, 24]} />
            <meshStandardMaterial color="#9aa6ae" roughness={1} />
          </mesh>
        ))}
      </group>
    </>
  );
};

/** Monolitos: duas fileiras de blocos escuros com aresta de luz voltada para o corredor; andam para a câmera e dão a volta. */
const FLOOR = -2;
const Monoliths: React.FC<{ seed: number; count: number; heightRange: readonly [number, number]; spacing: number; edge: string; travel: number; fadeIn: number }> = ({ seed, count, heightRange, spacing, edge, travel, fadeIn }) => {
  const blocks = useMemo(() => monolithLayout(seed, count, heightRange, spacing), [seed, count, heightRange[0], heightRange[1], spacing]);
  const depth = monolithDepth(count, spacing);
  const body = useRef<THREE.InstancedMesh>(null);
  const lit = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const b = body.current, l = lit.current;
    if (!b || !l) return;
    const o = new THREE.Object3D();
    blocks.forEach((m, i) => {
      const z = monolithZ(m.z, travel, depth);
      const h = Math.max(0.001, m.h * monolithRise(z, depth));
      o.position.set(m.x, FLOOR + h / 2, z);
      o.scale.set(m.w, h, m.d);
      o.updateMatrix();
      b.setMatrixAt(i, o.matrix);
      // aresta de luz: filete vertical na face que dá para o corredor
      o.position.set(m.x - Math.sign(m.x) * (m.w / 2 + 0.005), FLOOR + h / 2, z + m.d / 2 - 0.02);
      o.scale.set(0.035, h, 0.035);
      o.updateMatrix();
      l.setMatrixAt(i, o.matrix);
    });
    b.instanceMatrix.needsUpdate = true;
    l.instanceMatrix.needsUpdate = true;
  }, [blocks, travel, depth]);
  return (
    <>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, FLOOR, -depth / 2]}>
        <planeGeometry args={[400, depth + 400]} />
        <meshStandardMaterial color="#0b0f14" metalness={0.6} roughness={0.35} />
      </mesh>
      <instancedMesh ref={body} args={[undefined, undefined, blocks.length]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#1a222b" metalness={0.25} roughness={0.7} />
      </instancedMesh>
      <instancedMesh ref={lit} args={[undefined, undefined, blocks.length]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial color={edge} transparent opacity={0.85 * fadeIn} toneMapped={false} />
      </instancedMesh>
    </>
  );
};

/** Linha do tempo: trilho de luz em diagonal, um marco por item; o marco em foco acende, os outros ficam apagados. */
const FOV = 62;
const TimelineRail: React.FC<{ count: number; focus: number; cursor: number; spacing: number; vertical: boolean; color: string; tex: THREE.Texture; fadeIn: number; pulse: number }> = ({ count, focus, cursor, spacing, vertical, color, tex, fadeIn, pulse }) => {
  const a = timelinePoint(-1.5, cursor, spacing, vertical);
  const b = timelinePoint(count + 1.5, cursor, spacing, vertical);
  const mid: [number, number, number] = [(a[0] + b[0]) / 2, a[1], (a[2] + b[2]) / 2];
  const len = Math.hypot(b[0] - a[0], b[2] - a[2]);
  return (
    <>
      {/* trilho: filete de luz e um halo largo e fraco por baixo */}
      <mesh position={mid} rotation={[0, TIMELINE_ANGLE, 0]}>
        <boxGeometry args={[len, 0.03, 0.03]} />
        <meshBasicMaterial color={color} transparent opacity={0.7 * fadeIn} toneMapped={false} />
      </mesh>
      <group position={[mid[0], mid[1] - 0.01, mid[2]]} rotation={[0, TIMELINE_ANGLE, 0]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[len, 0.5]} />
          <meshBasicMaterial color={color} transparent opacity={0.08 * fadeIn} toneMapped={false} depthWrite={false} blending={THREE.AdditiveBlending} />
        </mesh>
      </group>
      {Array.from({ length: count }, (_, i) => {
        const p = timelinePoint(i, cursor, spacing, vertical);
        const on = i === focus ? Math.max(0, 1 - Math.abs(cursor - focus)) : 0;
        const past = i < focus;
        return (
          <group key={i} position={p}>
            {/* marco: coluna fina que sobe do trilho e um nó */}
            <mesh position={[0, 0.35, 0]}>
              <boxGeometry args={[0.025, 0.7, 0.025]} />
              <meshBasicMaterial color={color} transparent opacity={(past ? 0.45 : 0.25 + 0.6 * on) * fadeIn} toneMapped={false} />
            </mesh>
            <mesh>
              <octahedronGeometry args={[0.12 + 0.08 * on, 0]} />
              <meshStandardMaterial color="#1a222b" emissive={color} emissiveIntensity={past ? 0.6 : 0.3 + 1.7 * on} metalness={0.2} roughness={0.5} />
            </mesh>
            {on > 0.01 ? <Glow tex={tex} color={color} position={[0, 0, 0]} scale={(2.2 + 0.3 * pulse) * on} opacity={0.8 * on * fadeIn} /> : null}
          </group>
        );
      })}
    </>
  );
};

// ── Título 3D extrudado ──
/** Fontes de contorno por URL (uma leitura por arquivo, compartilhada entre cenas). */
const outlineFonts = new Map<string, Promise<OutlineFont | null>>();
const fetchOutlineFont = (url: string) => {
  if (!outlineFonts.has(url))
    outlineFonts.set(url, fetch(url).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`HTTP ${r.status}`)))).then(parseFont).catch((e) => { console.warn("contorno da fonte", url, e); return null; }));
  return outlineFonts.get(url)!;
};
/**
 * Fonte do contorno do heading: undefined enquanto lê, null se falhou (a cena fica no texto 2D). Segura o render até ler;
 * a cena só monta o canvas 3D depois disso (o canvas só redesenha quando o quadro muda: título que chegasse depois
 * do primeiro desenho sumiria). Muda a url (Studio): lê de novo.
 */
const useOutlineFont = (url: string | undefined) => {
  const [state, setState] = useState<{ url: string; font: OutlineFont | null } | null>(null);
  const held = useRef<number | null>(null);
  // layout effect: o pedido de espera sai antes da primeira pintura
  useLayoutEffect(() => {
    if (!url) return;
    let live = true;
    const handle = delayRender(`contorno da fonte ${url}`);
    held.current = handle;
    fetchOutlineFont(url).then((f) => { if (live) setState({ url, font: f }); });
    return () => { live = false; if (held.current === handle) { held.current = null; continueRender(handle); } };
  }, [url]);
  // libera só depois de a fonte entrar na árvore (o canvas 3D já montou com o título)
  useLayoutEffect(() => {
    if (state && state.url === url && held.current !== null) { continueRender(held.current); held.current = null; }
  }, [state, url]);
  if (!url) return null;
  return state?.url === url ? state.font : undefined;
};

/** Extrusão em px (o grupo escala para o mundo). Frente sem luz, sem névoa e sem tone mapping (cor exata, legível); lateral escura que pega a luz da cena. */
const Extruded: React.FC<{ cmds: PathCmd[]; size: number; front: string; side: string; light: string; opacity: number }> = ({ cmds, size, front, side, light, opacity }) => {
  const depth = size * 0.28;
  const geo = useMemo(() => {
    const g = new THREE.ExtrudeGeometry(toShapes(cmds), { depth, curveSegments: 5, bevelEnabled: true, bevelThickness: size * 0.025, bevelSize: size * 0.012, bevelSegments: 2 });
    g.translate(0, 0, -depth);
    return g;
  }, [cmds, depth, size]);
  useEffect(() => () => geo.dispose(), [geo]);
  if (!cmds.length) return null;
  return (
    <mesh geometry={geo}>
      <meshBasicMaterial attach="material-0" color={front} fog={false} toneMapped={false} transparent opacity={opacity} />
      <meshStandardMaterial attach="material-1" color={side} emissive={light} emissiveIntensity={0.1} roughness={0.55} metalness={0.25} fog={false} transparent opacity={opacity} />
    </mesh>
  );
};

const Title3D: React.FC<{ title: Title3d; size: number; perPx: number; dist: number; y: number; frame: number; fps: number; start: number; front: string; hl: string; light: string }> = ({ title, size, perPx, dist, y, frame, fps, start, front, hl, light }) => {
  // entra vindo de trás e acende; depois balança pouco (a frente continua legível)
  const p = interpolate(frame, [start, start + Math.round(fps * 0.9)], [0, 1], { ...clamp, easing: ease });
  const t = frame / fps;
  const side = "#0b0f14";
  return (
    <group position={[0, y, -dist - (1 - p) * 2.5]} rotation={[-0.05 + Math.sin(t * 0.27) * 0.025, Math.sin(t * 0.35) * 0.09, 0]} scale={[perPx, perPx, perPx]}>
      <Extruded cmds={title.base} size={size} front={front} side={side} light={light} opacity={p} />
      <Extruded cmds={title.hl} size={size} front={hl} side={side} light={light} opacity={p} />
    </group>
  );
};

export const Dark3DScene: React.FC<{ scene: Of<"dark3d"> }> = ({ scene }) => {
  const { width, height, fps } = useVideoConfig();
  const { u, vertical, pad } = useLayout();
  const frame = useCurrentFrame();
  const brand = useBrand();
  const t0 = useIn();
  const env = scene.env;
  const d = D[env];
  const seed = scene.seed ?? D.seed;
  const light = scene.lightColor ?? D.light;
  const fog = scene.fogDensity ?? d.fog;
  const speed = scene.speed ?? d.speed;
  const fl = flicker(frame, fps, seed);
  const tex = useMemo(() => glowTexture(), []);
  useEffect(() => () => tex.dispose(), [tex]);
  const fadeIn = interpolate(frame, [0, Math.round(fps * 0.5)], [0, 1], clamp);

  const corr = D.corredor;
  const depth = scene.depth ?? corr.depth;
  const ribs = scene.ribs ?? corr.ribs;
  const bars = useMemo(() => (env === "corredor" ? ribBars(seed, ribs, depth, corr.width, corr.height) : []), [env, seed, ribs, depth, corr.width, corr.height]);
  const step = depth / Math.max(1, Math.min(200, Math.round(ribs)));
  const offset = travel(frame, fps, speed) % step;

  const dust = D.poeira;
  const dustCount = env === "poeira" ? clampCount(scene.count, dust.count) : env === "vazio" ? clampCount(scene.count, D.vazio.count) : env === "planeta" || env === "monolitos" ? 0 : clampCount(scene.count, 600);
  const dustSize = scene.size ?? (env === "vazio" ? D.vazio.size : dust.size);
  const drift = scene.drift ?? (env === "vazio" ? D.vazio.drift : dust.drift);
  const spread = env === "corredor" ? ([corr.width * 1.7, corr.height * 1.7, depth * 0.5] as const) : dust.spread;
  const pos = useMemo(() => particlePositions(seed + 101, dustCount, spread), [seed, dustCount, spread[0], spread[1], spread[2]]);
  // poeira desenha 2 camadas: o teto (dustCount <= 19000) é repartido entre elas, nunca somado
  const layer1 = env === "poeira" ? Math.ceil(dustCount / 2) : dustCount;
  const pos1 = useMemo(() => (env === "poeira" ? pos.slice(0, layer1 * 3) : pos), [env, pos, layer1]);
  const pos2 = useMemo(() => (env === "poeira" ? pos.slice(layer1 * 3).map((v, i) => (i % 3 === 2 ? v - 6 : v)) : pos), [env, pos, layer1]);
  const box = spreadBox(spread);
  const box2 = spreadBox(spread, -6);
  const t = frame / fps;
  const TL = D["linha-do-tempo"];
  const tlMarks = env === "linha-do-tempo" ? timelineMarks(scene.marks, TL.marks) : [];
  const tlFocus = timelineFocus(Math.max(1, tlMarks.length), scene.focusIndex);
  const tlCursor = timelineCursor(frame, fps, speed, tlFocus);
  const tlSpacing = scene.spacing ?? TL.spacing;

  let world: React.ReactNode;
  if (env === "corredor") {
    world = (
      <>
        <Ribs bars={bars} offset={offset} />
        <Glow tex={tex} color={light} position={[0, 0, -depth * 0.55]} scale={14 + 2 * fl} opacity={0.9 * fadeIn} />
        <Glow tex={tex} color={light} position={[0, 0, -depth * 0.2]} scale={5} opacity={0.18 * fl * fadeIn} />
        <Dust positions={pos} box={box} axes={[false, false, true]} shift={[0, 0, t * speed * 1.5]} size={dustSize * 1.5} color="#b8d4dc" tex={tex} opacity={0.55} />
      </>
    );
  } else if (env === "poeira") {
    world = (
      <group rotation={[0, Math.sin(t * 0.2) * 0.12, t * drift * 0.02]}>
        <Dust positions={pos1} box={box} axes={[false, true, true]} shift={[Math.sin(t * 0.3) * drift * 2, t * drift * 0.6, t * speed * 0.8]} size={dustSize * 1.3} color={light} tex={tex} opacity={(0.8 + 0.15 * Math.sin(t * 1.3)) * fadeIn} />
        <Dust positions={pos2} box={box2} axes={[false, true, true]} shift={[Math.sin(t * 0.3) * drift * 2, t * drift * 0.6, t * speed * 0.8]} size={dustSize * 0.6} color="#d6e6ec" tex={tex} opacity={0.35 * fadeIn} />
      </group>
    );
  } else if (env === "monolitos") {
    const M = D.monolitos;
    world = (
      <>
        <Monoliths seed={seed} count={scene.count ?? M.count} heightRange={scene.heightRange ?? M.heightRange} spacing={scene.spacing ?? M.spacing}
          edge={scene.emissiveEdge ?? light} travel={travel(frame, fps, speed)} fadeIn={fadeIn} />
        <Glow tex={tex} color={light} position={[0, 0.5, -Math.min(60, monolithDepth(scene.count ?? M.count, scene.spacing ?? M.spacing) * 0.7)]} scale={10 + 1.5 * fl} opacity={0.55 * fadeIn} />
      </>
    );
  } else if (env === "linha-do-tempo") {
    world = (
      <>
        <TimelineRail count={tlMarks.length} focus={tlFocus} cursor={tlCursor} spacing={tlSpacing} vertical={vertical} color={light} tex={tex} fadeIn={fadeIn} pulse={fl} />
        <Glow tex={tex} color={light} position={[0, 0.5, -30]} scale={16 + 2 * fl} opacity={0.35 * fadeIn} />
      </>
    );
  } else if (env === "planeta") {
    const P = D.planeta;
    world = (
      <Planet seed={seed} radius={(scene.radius ?? P.radius) * (vertical ? 0.8 : 1)} atmosphere={scene.atmosphereColor ?? scene.lightColor ?? P.atmosphere} rim={scene.rim ?? P.rim}
        spin={scene.rotation ?? P.rotation} moons={scene.moons ?? P.moons} stars={clampCount(scene.count, P.stars)} y={vertical ? -2.4 : -2.1} fadeIn={fadeIn} tex={tex} />
    );
  } else {
    // vazio: névoa de manchas aditivas que respiram + poucas partículas, foco de luz atrás do texto
    const blobs = [0, 1, 2, 3, 4, 5].map((i) => {
      const a = t * 0.18 * (1 + i * 0.15) + i * 1.9 + seed;
      return { p: [Math.sin(a) * 3.2, Math.cos(a * 0.8) * 1.6, -5 - i * 1.4] as [number, number, number], s: 9 + i * 1.2, o: 0.1 + 0.02 * Math.sin(t * 0.7 + i) };
    });
    world = (
      <>
        {blobs.map((b, i) => <Glow key={i} tex={tex} color={light} position={b.p} scale={b.s} opacity={b.o * fadeIn} />)}
        <Glow tex={tex} color={light} position={[0, 0.2, -4]} scale={7 * fl} opacity={0.26 * fadeIn} />
        <Dust positions={pos} box={box} axes={[false, true, false]} shift={[Math.sin(t * 0.25) * drift, t * drift * 0.4, 0]} size={dustSize} color="#d6e6ec" tex={tex} opacity={0.5 * fadeIn} />
      </>
    );
  }

  const hasHead = !!(scene.eyebrow || scene.title || scene.text);
  const big = env === "vazio";
  const bigText = !scene.title && !!scene.text;
  const titleSize = (scene.title ? autoSize(scene.title, vertical ? (big ? 120 : 84) : (big ? 112 : 76), 24) : 0) * u;
  const boxRatio = vertical ? 1 : big ? 0.8 : 0.62;
  // título 3D: só com a fonte de contorno da marca e todos os glifos nela; senão, o 2D de sempre
  const head = brand.fonts.heading;
  const outline = useOutlineFont(scene.text3d && scene.title && head.outlines ? src(head.outlines) : undefined);
  const size3d = titleSize * (head.scale ?? 1);
  const title3d = useMemo(
    () => (outline && scene.title && !missingGlyphs(outline, head.uppercase ? scene.title.toUpperCase() : scene.title).length ? layoutTitle(outline, scene.title, { size: size3d, maxWidth: (width - 2 * pad.x) * boxRatio, uppercase: head.uppercase }) : null),
    [outline, scene.title, size3d, width, pad.x, boxRatio, head.uppercase],
  );
  const centerY = pad.top + (height - pad.top - pad.bottom) / 2;
  const place = title3dPlacement({ fov: FOV, height, centerY });
  return (
    <AbsoluteFill style={{ backgroundColor: D.bg }}>
      {scene.background ? <SceneBg scene={scene} /> : null}
      {outline === undefined ? null : (
      <ThreeCanvas width={width} height={height} camera={{ fov: FOV, position: [0, 0, 0], near: 0.1, far: 400 }} gl={{ antialias: true, preserveDrawingBuffer: true, alpha: true }}>
        <fogExp2 attach="fog" args={[D.bg, fog]} />
        {env === "planeta" ? (
          <>
            {/* planeta: luz de lado (o terminador dá a escala), ambiente quase nulo */}
            <ambientLight intensity={0.06} color="#8aa6b4" />
            <directionalLight position={SUN} intensity={2.4} color="#f2f5f8" />
          </>
        ) : (
          <>
            <ambientLight intensity={0.35} color="#8aa6b4" />
            <pointLight position={[0, 0.3, -3]} intensity={70 * fl} color={light} distance={40} decay={2} />
            <pointLight position={[0, 0, -depth * 0.3]} intensity={60 * fl} color={light} distance={80} decay={2} />
          </>
        )}
        {world}
        {title3d ? <Title3D title={title3d} size={size3d} perPx={place.perPx} dist={place.dist} y={place.y} frame={frame} fps={fps} start={t0 + 4} front={D.text} hl={brand.colors.highlight} light={light} /> : null}
      </ThreeCanvas>
      )}
      {/* vinheta: escurece as bordas para o texto e o brilho respirarem */}
      <AbsoluteFill style={{ background: "radial-gradient(ellipse at center, rgba(7,9,13,0) 45%, rgba(7,9,13,0.75) 100%)" }} />
      {env === "linha-do-tempo"
        ? tlMarks.map((m, i) => {
            if (!m.label) return null;
            const pt = timelinePoint(i, tlCursor, tlSpacing, vertical);
            const s = projectPoint(pt, FOV, width, height);
            const edge = edgeFade(s.x, width);
            if (!s.visible || edge <= 0) return null;
            const on = i === tlFocus ? Math.max(0, 1 - Math.abs(tlCursor - tlFocus)) : 0;
            const near = Math.max(0, 1 - Math.abs(i - tlCursor) / 2.5);
            const size = (vertical ? 40 : 34) * u * Math.max(0.75, 8 / s.depth) * (1 + 0.35 * on);
            return (
              <div key={i} style={{ position: "absolute", left: s.x, top: s.y + 22 * u, transform: "translateX(-50%)", whiteSpace: "nowrap", fontFamily: fontStack(brand.fonts.body.family), fontWeight: on > 0.5 ? 700 : 500, fontSize: size, color: on > 0.5 ? light : D.text, opacity: (0.35 + 0.65 * Math.max(on, near * 0.6)) * fadeIn * edge, textShadow: "0 2px 16px rgba(0,0,0,0.9)" }}>
                {m.label}
              </div>
            );
          })
        : null}
      {outline === undefined ? null : hasHead && title3d ? (
        <>
          {/* com o título 3D no centro, sobretítulo acima e texto abaixo, pela altura do bloco 3D */}
          {scene.eyebrow ? (
            <div style={{ position: "absolute", left: 0, right: 0, bottom: height - centerY + title3d.height / 2 + 26 * u, display: "flex", justifyContent: "center" }}>
              <Eyebrow label={scene.eyebrow} start={t0} color={light} align="center" />
            </div>
          ) : null}
          {scene.text ? (
            <div style={{ position: "absolute", left: pad.x, right: pad.x, top: centerY + title3d.height / 2 + 30 * u, display: "flex", justifyContent: "center" }}>
              <Words text={scene.text} start={t0 + 14} size={autoSize(scene.text, vertical ? 52 : 46, 28) * u} color={D.muted} align="center" style={{ width: `${boxRatio * 100}%`, textShadow: "0 2px 18px rgba(0,0,0,0.85)" }} />
            </div>
          ) : null}
        </>
      ) : hasHead ? (
        <Safe justify="center" align="center">
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", width: vertical ? "100%" : big ? "80%" : "62%" }}>
            {scene.eyebrow ? <Eyebrow label={scene.eyebrow} start={t0} color={light} align="center" style={{ marginBottom: 22 * u }} /> : null}
            {scene.title ? <Words text={scene.title} start={t0 + 4} size={titleSize} color={D.text} align="center" style={{ textShadow: "0 2px 24px rgba(0,0,0,0.85)" }} /> : null}
            {bigText ? (
              <Words text={scene.text!} start={t0 + 4} size={autoSize(scene.text!, vertical ? (big ? 110 : 96) : (big ? 104 : 88), 24) * u} color={D.text} align="center" style={{ textShadow: "0 2px 28px rgba(0,0,0,0.9)" }} />
            ) : scene.text ? (
              <Words text={scene.text} start={t0 + 14} size={autoSize(scene.text, vertical ? 52 : 46, 28) * u} color={D.muted} align="center" style={{ marginTop: 22 * u, textShadow: "0 2px 18px rgba(0,0,0,0.85)" }} />
            ) : null}
          </div>
        </Safe>
      ) : null}
    </AbsoluteFill>
  );
};
