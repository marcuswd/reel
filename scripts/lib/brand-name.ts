// Nome e slug de uma marca nova (`brand new`). A convenção guarda a marca em `<cliente>/videos/brand.json`:
// sem --name, o nome da pasta "videos" não diz nada, então vale a pasta de cima (o cliente).
import { basename, dirname, resolve } from "node:path";

/** Pastas que não dizem o nome do cliente: a marca mora dentro delas. */
const GENERIC = new Set(["videos", "video", "vídeos", "vídeo"]);
/** Pastas de cima que também não servem de nome (ex.: `Desktop/videos`, `clientes/videos`). */
const NOT_A_CLIENT = new Set([...GENERIC, "clientes", "cliente", "desktop", "documents", "documentos", "downloads", "home", "users", "sites", "marcuswd"]);

/** "Açaí do Zé" → "acai-do-ze" (vazio se não sobrar letra nem número). */
export const slugify = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export type BrandIdentity = { name: string; slug: string; from: "opção" | "pasta" | "pasta de cima" };

/**
 * Nome e slug para `brand new`. Precedência: --slug/--name > pasta da marca > pasta de cima (quando a da marca é
 * genérica, como "videos"). Com só --name, o slug sai dele. Devolve string com o erro quando não dá para adivinhar.
 */
export const brandIdentity = (brandDir: string, o: { name?: string; slug?: string }): BrandIdentity | string => {
  const dir = resolve(brandDir);
  const own = basename(dir);
  let base = own;
  let from: BrandIdentity["from"] = "pasta";
  if (o.name || o.slug) from = "opção";
  else if (GENERIC.has(own.toLowerCase())) {
    const up = dirname(dir);
    base = basename(up);
    from = "pasta de cima";
    if (up === dir || !base || NOT_A_CLIENT.has(base.toLowerCase()))
      return `a pasta "${own}" não diz o nome do cliente; informe --name "Nome do cliente"`;
  }
  const name = o.name?.trim() || (o.slug ? o.slug : base);
  const slug = slugify(o.slug ?? name);
  if (!slug) return `não deu para tirar um slug de "${o.slug ?? name}"; informe --slug (letras e números)`;
  return { name, slug, from };
};
