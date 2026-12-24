// Nome e slug de uma marca nova (`brand new`). A convenção guarda a marca em `<cliente>/videos/brand.json`:
// sem --name, o nome da pasta "videos" não diz nada, então vale a pasta de cima (o cliente).
import { homedir } from "node:os";
import { basename, dirname, resolve } from "node:path";

/** Pastas que não dizem o nome do cliente: a marca mora dentro delas. */
const GENERIC = new Set(["videos", "video", "vídeos", "vídeo"]);
/** Pastas de cima que também não servem de nome (ex.: `Desktop/videos`, `clientes/videos`). */
const NOT_A_CLIENT = new Set([...GENERIC, "clientes", "cliente", "desktop", "documents", "documentos", "downloads", "home", "users", "sites", "marcuswd"]);

/** "Açaí do Zé" → "acai-do-ze" (vazio se não sobrar letra nem número). */
export const slugify = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** No Windows o caminho não diferencia maiúsculas. */
const samePath = (a: string, b: string) =>
  process.platform === "win32" ? resolve(a).toLowerCase() === resolve(b).toLowerCase() : resolve(a) === resolve(b);

/** Nome que a pasta da marca sugere, ou undefined quando ela não diz o cliente. */
export const folderName = (brandDir: string, home = homedir()): { base: string; up: boolean } | undefined => {
  const dir = resolve(brandDir);
  const own = basename(dir);
  if (!GENERIC.has(own.toLowerCase())) return own ? { base: own, up: false } : undefined;
  const up = dirname(dir);
  const base = basename(up);
  if (up === dir || !base || samePath(up, home) || NOT_A_CLIENT.has(base.toLowerCase())) return undefined;
  return { base, up: true };
};

export type BrandIdentity = { name: string; slug: string; from: "opção" | "site" | "pasta" | "pasta de cima" };

/**
 * Nome e slug para `brand new`. Nome: --name > título do site > pasta (a de cima, quando a da marca é genérica
 * como "videos") > --slug. Slug: --slug > --name > pasta > nome. Devolve string com o erro quando não dá.
 */
export const brandIdentity = (
  brandDir: string,
  o: { name?: string; slug?: string; siteName?: string; home?: string },
): BrandIdentity | string => {
  const optName = o.name?.trim() || undefined;
  const optSlug = o.slug?.trim() || undefined;
  const siteName = o.siteName?.trim() || undefined;
  const folder = folderName(brandDir, o.home);
  const name = optName ?? siteName ?? folder?.base ?? optSlug;
  if (!name) return `a pasta "${basename(resolve(brandDir))}" não diz o nome do cliente; informe --name "Nome do cliente"`;
  const slug = slugify(optSlug ?? optName ?? folder?.base ?? name);
  if (!slug) return `não deu para tirar um slug de "${optSlug ?? name}"; informe --slug (letras e números)`;
  const from = optName ? "opção" : siteName ? "site" : folder ? (folder.up ? "pasta de cima" : "pasta") : "opção";
  return { name, slug, from };
};

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", middot: "·", raquo: "»", laquo: "«", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", bull: "•", uuml: "ü", ccedil: "ç", atilde: "ã", otilde: "õ", aacute: "á", eacute: "é", iacute: "í", oacute: "ó", uacute: "ú", acirc: "â", ecirc: "ê", ocirc: "ô", agrave: "à" };
/** Entidades HTML de um texto curto (título do site): `&amp;`, `&#39;`, `&#x2013;` e as de acento do português. */
export const decodeEntities = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : Number(e.slice(1));
      return Number.isFinite(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : m;
    }
    const lower = Object.hasOwn(ENTITIES, e.toLowerCase()) ? ENTITIES[e.toLowerCase()] : undefined;
    if (!lower) return m;
    return e[0] === e[0].toUpperCase() && e[0] !== e[0].toLowerCase() ? lower.toUpperCase() : lower;
  });

/**
 * Nome da marca a partir do site: `og:site_name` se houver; senão o `<title>` até o primeiro separador
 * ("|", "·", "•", "»" ou traço com espaço dos dois lados). O hífen de "Auto-Peças" não separa.
 */
export const siteNameOf = (title?: string, ogSiteName?: string) => {
  const og = ogSiteName && decodeEntities(ogSiteName).trim();
  if (og) return og;
  if (!title) return undefined;
  const first = decodeEntities(title).replace(/\s+/g, " ").split(/\s*[|·•»]\s*|\s+[-–—]\s+/).map((x) => x.trim()).find(Boolean);
  return first || undefined;
};
