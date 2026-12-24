// `video dark-plan`: converte a tabela do roteiro.md aprovado nas cenas do job. Tudo aqui é puro (sem disco).
// Formato (cabeçalho fixo, nesta ordem): | id | cena | fala | tela | fonte |
//   cena:  dark3d [env] | statement | kinetic | list | stats | cta | capitulo (abre capítulo do vídeo longo: dark3d vazio
//          com "Capítulo N" e o título; vira marcação de tempo no PUBLICAR.md do 16:9)
//   tela:  texto da tela. dark3d e cta: "Título // subtítulo" (o subtítulo é opcional);
//          list: "Título: item; item; item"; stats: "1000 m = rótulo; 3 = outro" (prefixo e sufixo em volta do número,
//          decimal com vírgula, sem ponto de milhar); dark3d linha-do-tempo: "Título: 1914; *1929; 1945" (* = foco).
//   fonte: ids da seção "Fontes dos fatos" (F1, F2) ou URL.
// Uso único: depois de gerado, o job.json é a fonte (o comando recusa sobrescrever cenas editadas sem --force).

import { DARK_ENVS, sceneSchema, type Scene } from "../../src/core/schema.ts";

export type Row = { line: number; id: string; cena: string; fala: string; tela: string; fonte: string };
export type Roteiro = { rows: Row[]; sources: Record<string, string>; errors: string[] };

const HEADER = ["id", "cena", "fala", "tela", "fonte"];
const norm = (s: string) => s.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const cells = (line: string) => {
  const t = line.trim();
  // linha de tabela: começa com | ou tem ao menos duas barras não escapadas (o Markdown aceita sem a barra inicial)
  // (item de lista, como uma fonte com | no título, não é tabela)
  if (!t.startsWith("|") && (/^(?:[-*+]|\d+[.)])\s/.test(t) || (t.match(/(?<!\\)\|/g) ?? []).length < 2)) return null;
  // barra escapada (\|) fica dentro da célula
  return t.replace(/^\|/, "").replace(/\|$/, "").split(/(?<!\\)\|/).map((c) => c.replace(/\\\|/g, "|").trim());
};
const URL_RE = /^https?:\/\//;
/** URL de uma linha: dentro de link Markdown ](...) com parênteses balanceados, ou solta, sem pontuação no fim. */
export const findUrl = (s: string): string | undefined => {
  const md = s.indexOf("](http");
  if (md >= 0) {
    let depth = 0;
    for (let i = md + 1; i < s.length; i++) {
      if (s[i] === "(") depth++;
      else if (s[i] === ")" && --depth === 0) return s.slice(md + 2, i).split(/\s/)[0]; // [a](url "título")
    }
  }
  const m = s.match(/https?:\/\/[^\s<>\]]+/);
  if (!m) return undefined;
  let u = m[0].replace(/[.,;:!?*_`'"]+$/, "");
  // ")" no fim só fica se abrir dentro da URL
  while (u.endsWith(")") && (u.match(/\(/g) ?? []).length < (u.match(/\)/g) ?? []).length) u = u.slice(0, -1).replace(/[.,;:!?*_`'"]+$/, "");
  return u;
};
const SOURCE_RE = /^\s*(?:[-*+]|\d+[.)])\s*(?:\*\*|__|\[)?(F\d+)(?:\*\*|__|\])?\s*[:.)-]?\s*(.*)$/i;

/** Lê a tabela de cenas e as fontes (`- F1: descrição https://...`) do roteiro.md. */
export const parseRoteiro = (md: string): Roteiro => {
  const lines = md.split(/\r?\n/);
  const rows: Row[] = [];
  const errors: string[] = [];
  const sources: Record<string, string> = {};
  let inTable = false;
  let found = false;
  lines.forEach((raw, i) => {
    const line = i + 1;
    const c = cells(raw);
    if (!c) {
      inTable = false;
      const f = raw.match(SOURCE_RE);
      if (f) {
        const url = findUrl(f[2]);
        if (url) sources[f[1].toUpperCase()] = url;
        else errors.push(`roteiro.md:${line}: fonte ${f[1].toUpperCase()} sem URL`);
      }
      return;
    }
    if (!inTable) {
      if (c.length === HEADER.length && c.every((x, k) => norm(x) === HEADER[k])) {
        if (found) errors.push(`roteiro.md:${line}: segunda tabela de cenas; use uma só`);
        inTable = found = true;
        return;
      }
      // linha de tabela depois que a tabela de cenas acabou (linha em branco ou texto no meio dela): não some calada
      if (found && !c.every((x) => /^:?-+:?$/.test(x))) errors.push(`roteiro.md:${line}: linha de tabela fora da tabela de cenas (linha em branco ou texto no meio da tabela?)`);
      return;
    }
    if (c.every((x) => /^:?-+:?$/.test(x))) return; // linha separadora
    if (c.length !== HEADER.length) {
      errors.push(`roteiro.md:${line}: a linha tem ${c.length} colunas, o cabeçalho tem ${HEADER.length} (escape | dentro do texto com \\|)`);
      return;
    }
    const [id, cena, fala, tela, fonte] = c;
    rows.push({ line, id, cena, fala, tela, fonte });
  });
  if (!found) errors.push(`roteiro.md: tabela de cenas não encontrada (cabeçalho: | ${HEADER.join(" | ")} |)`);
  return { rows, sources, errors };
};

/** Semente estável a partir do id (reordenar as cenas não muda o visual). */
export const seedOf = (id: string) => {
  let h = 2166136261;
  for (const ch of id) h = Math.imul(h ^ ch.codePointAt(0)!, 16777619) >>> 0;
  return 1 + (h % 9999);
};

/** Ambientes em rodízio quando a cena não diz qual (`vazio` só na abertura); não repete a cena 3D vizinha. */
const AUTO_ENVS = ["corredor", "poeira", "monolitos", "planeta"] as const;

/** "Título // texto". O `//` de um endereço (`https://`, logo depois de ":") não separa. */
export const titleText = (tela: string) => {
  const [title, ...rest] = tela.split(/(?<!:)\/\//);
  const text = rest.join("//").trim();
  return { title: title.trim(), text: text || undefined };
};
/** "Título: a; b; c". Separa no primeiro ":" seguido de espaço (o de "10:30" não conta); sem ele, no primeiro ":". */
const splitTitle = (tela: string) => {
  const sp = tela.search(/:(?=\s|$)/);
  const k = sp >= 0 ? sp : tela.indexOf(":");
  return k < 0 ? null : { title: tela.slice(0, k).trim(), items: tela.slice(k + 1).split(";").map((s) => s.trim()).filter(Boolean) };
};

/**
 * Referências da coluna `fonte`: separa em espaço, em ";" e na vírgula seguida de espaço, de outra referência (F2)
 * ou de outra URL. Vírgula dentro de URL (".../rio,sp/panorama") não separa.
 */
export const splitRefs = (fonte: string) => fonte.split(/\s+|;|,(?=\s|$|F\d+(?![^,;\s])|https?:\/\/)/i).filter(Boolean);

/** "R$ 1,5 mi = rótulo" -> item de stats; erro em texto se não der para ler o número sem ambiguidade. */
export const parseStat = (part: string): { value: number; prefix?: string; suffix?: string; decimals?: number; label: string } | string => {
  const eq = part.indexOf("=");
  if (eq < 0) return `"${part}": falta "= rótulo"`;
  const left = part.slice(0, eq).trim();
  const label = part.slice(eq + 1).trim();
  if (!label) return `"${part}": rótulo vazio`;
  if (/\d\.\d/.test(left)) return `"${left}": sem ponto no número (escreva 1000, não 1.000; decimal com vírgula: 1,5)`;
  const m = left.match(/^(\D*?)(\d+(?:,\d+)?)(.*)$/);
  if (!m) return `"${left}": número não encontrado`;
  if (/\d/.test(m[3])) return `"${left}": um número só por item`;
  const [int, dec] = m[2].split(",");
  if (dec && dec.length >= 3) return `"${left}": vírgula com 3 casas parece milhar; sem separador de milhar (1000) e decimal com até 2 casas (1,5)`;
  const value = Number(dec ? `${int}.${dec}` : int);
  return { value, ...(m[1] ? { prefix: m[1] } : {}), ...(m[3] ? { suffix: m[3] } : {}), ...(dec ? { decimals: dec.length } : {}), label };
};

export type Plan = { scenes: Scene[]; sources: string[]; errors: string[] };

/** Cenas do job a partir das linhas do roteiro. Erros vêm com a linha; nada de cena provisória. */
export const planFromRoteiro = (r: Roteiro): Plan => {
  const errors = [...r.errors];
  const scenes: Scene[] = [];
  const sources: string[] = [];
  const ids = new Set<string>();
  let lastEnv: string | undefined;
  let turn = 0;
  let chapterNo = 0;
  // ambiente explícito da próxima cena 3D (para o rodízio não repetir o vizinho de depois)
  const envOf = (row: Row) => { const [t, e] = row.cena.trim().split(/\s+/); return t === "dark3d" ? e ?? null : undefined; };
  const nextEnv = (k: number) => { for (const x of r.rows.slice(k + 1)) { const e = envOf(x); if (e !== undefined) return e; } return undefined; };
  for (const [k, row] of r.rows.entries()) {
    const at = `roteiro.md:${row.line}`;
    const err = (m: string) => errors.push(`${at} (${row.id || "sem id"}): ${m}`);
    if (!/^[a-z0-9][a-z0-9-]*$/.test(row.id)) { err("id vazio ou inválido (use a-z, 0-9 e hífen)"); continue; }
    if (ids.has(row.id)) { err("id repetido"); continue; }
    ids.add(row.id);
    for (const ref of splitRefs(row.fonte)) {
      const url = URL_RE.test(ref) ? findUrl(ref) : r.sources[ref.toUpperCase()];
      if (!url) err(`fonte ${ref} não está em "Fontes dos fatos"`);
      else if (!sources.includes(url)) sources.push(url);
    }
    const [type, env, ...extra] = row.cena.trim().split(/\s+/);
    const voice = row.fala ? { voice: row.fala } : {};
    if (!row.tela.trim()) { err("tela vazia"); continue; }
    let scene: Record<string, unknown> | undefined;
    if (extra.length) { err(`cena "${row.cena}": só o tipo e, no dark3d, o ambiente`); continue; }
    switch (type) {
      case "dark3d": {
        let e = env;
        if (e && !(DARK_ENVS as readonly string[]).includes(e)) { err(`ambiente "${e}" não existe (${DARK_ENVS.join(", ")})`); continue; }
        if (!e) {
          if (!scenes.length) e = "vazio";
          else {
            const after = nextEnv(k);
            for (let j = 0; j < AUTO_ENVS.length && !e; j++) {
              const x = AUTO_ENVS[(turn + j) % AUTO_ENVS.length];
              if (x !== lastEnv && x !== after) { e = x; turn += j + 1; }
            }
          }
        }
        lastEnv = e;
        if (e === "linha-do-tempo") {
          const s = splitTitle(row.tela);
          if (!s || !s.items.length) { err('linha do tempo: tela "Título: 1914; *1929; 1945"'); continue; }
          const focus = s.items.findIndex((x) => x.startsWith("*"));
          scene = { type, env: e, seed: seedOf(row.id), ...(s.title ? { title: s.title } : {}), marks: s.items.map((x) => ({ label: x.replace(/^\*\s*/, "") })), ...(focus >= 0 ? { focusIndex: focus } : {}) };
        } else {
          const { title, text } = titleText(row.tela);
          // vazio sem subtítulo: frase grande (text); nos outros, título e subtítulo
          scene = { type, env: e, seed: seedOf(row.id), ...(e === "vazio" && !text ? { text: title } : { title, ...(text ? { text } : {}) }) };
        }
        break;
      }
      case "capitulo": {
        if (env) { err('"capitulo" não leva ambiente (é sempre o vazio)'); continue; }
        const { title, text } = titleText(row.tela);
        chapterNo++;
        lastEnv = "vazio";
        scene = { type: "dark3d", env: "vazio", seed: seedOf(row.id), eyebrow: `Capítulo ${chapterNo}`, title, ...(text ? { text } : {}), ...(title ? { chapter: title } : {}) };
        break;
      }
      case "statement":
      case "kinetic":
        if (env) { err(`"${type}" não leva ambiente`); continue; }
        scene = { type, text: row.tela };
        break;
      case "list": {
        const s = splitTitle(row.tela);
        if (!s || !s.title || !s.items.length) { err('list: tela "Título: item; item; item"'); continue; }
        scene = { type, title: s.title, items: s.items };
        break;
      }
      case "stats": {
        const items = row.tela.split(";").map((x) => x.trim()).filter(Boolean).map(parseStat);
        const bad = items.filter((x): x is string => typeof x === "string");
        if (bad.length || !items.length) { err(`stats: ${bad.join("; ") || 'tela "1000 m = rótulo"'}`); continue; }
        scene = { type, items };
        break;
      }
      case "cta": {
        const { title, text } = titleText(row.tela);
        scene = { type, title, ...(text ? { text } : {}), logo: true };
        break;
      }
      default:
        err(`tipo "${type ?? ""}" não suportado no roteiro (dark3d, capitulo, statement, kinetic, list, stats, cta); outros tipos entram editando o job.json depois`);
        continue;
    }
    const parsed = sceneSchema.safeParse({ id: row.id, ...scene, ...voice });
    if (!parsed.success) { err(parsed.error.issues.map((i) => `${i.path.join(".") || "cena"}: ${i.message}`).join("; ")); continue; }
    const head = (scene as { title?: string; text?: string }) ?? {};
    if (["dark3d", "cta", "capitulo"].includes(type) && !(head.title ?? head.text ?? "").trim() && !(scene as { marks?: unknown }).marks) { err('título vazio (a tela é "Título // subtítulo")'); continue; }
    scenes.push(parsed.data);
  }
  // virada: a penúltima cena de conteúdo (antes do fecho) ganha câmera push e transição zoomblur
  const content = scenes.filter((s) => s.type !== "cta" && !s.chapter);
  if (content.length >= 4) {
    const v = content[content.length - 2];
    v.camera ??= "push";
    v.transition ??= "zoomblur";
  }
  return { scenes, sources, errors };
};

/** Cenas de exemplo que o `video new` grava sem `--modelo` (com receita, a capa sai sem logo). */
export const exampleScenes = (withLogo: boolean) => [
  { id: "capa", type: "cover", ...(withLogo ? { logo: true } : {}), title: "Título com [destaque]", subtitle: "Subtítulo curto" },
  { id: "ideia", type: "statement", text: "Uma frase de [impacto] sobre o produto" },
  { id: "lista", type: "list", title: "O que você [ganha]", items: ["Primeiro benefício", "Segundo benefício", "Terceiro benefício"] },
  { id: "cta", type: "cta", title: "Fale com a [gente]", button: "Saiba mais" },
];

/** O job ainda tem exatamente as cenas de exemplo do `video new` (o dark-plan troca sem --force; qualquer edição pede --force). */
export const isSkeleton = (scenes: unknown) => {
  const s = JSON.stringify(scenes);
  return s === JSON.stringify(exampleScenes(true)) || s === JSON.stringify(exampleScenes(false));
};
