// Nome dos arquivos de uma entrega. O mp4, a thumb e as legendas de um render saem com o MESMO nome base:
// se qualquer um deles já existe na pasta (render anterior no mesmo dia ou no mesmo --dest), todos ganham o
// mesmo sufixo -vN, para a legenda nunca ficar pareada com o mp4 de outra rodada.
import { existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

/** Sufixos dos arquivos de uma entrega, depois do nome base. */
export const DELIVERY_SUFFIXES = [".mp4", "-thumb.png", ".srt", ".vtt"] as const;

/** `name`, ou `name-vN` com o menor N >= 2 em que nenhum arquivo da entrega existe em `dir`. */
export const freeStem = (dir: string, name: string, exists: (f: string) => boolean) => {
  const taken = (stem: string) => DELIVERY_SUFFIXES.some((s) => exists(join(dir, stem + s)));
  if (!taken(name)) return name;
  for (let i = 2; ; i++) if (!taken(`${name}-v${i}`)) return `${name}-v${i}`;
};

/** De cada `<base>[-vN].mp4` da pasta, o mais recente (data de modificação); `keep` filtra pelo nome. */
export const latestMp4 = (dir: string, keep: (name: string) => boolean = (x) => x.endsWith(".mp4")): string[] => {
  const latest = new Map<string, { f: string; t: number }>();
  for (const x of existsSync(dir) ? readdirSync(dir).filter((x) => x.endsWith(".mp4") && keep(x)) : []) {
    const key = x.replace(/(?:-v\d+)?\.mp4$/, "");
    const t = statSync(join(dir, x)).mtimeMs;
    if (!latest.has(key) || t > latest.get(key)!.t) latest.set(key, { f: join(dir, x), t });
  }
  return [...latest.values()].map((v) => v.f);
};

/** Pasta de data (`AAAA-MM-DD`) mais recente de `entregas/`; arquivo solto (desktop.ini, notas) não conta. */
export const lastDeliveryDay = (root: string): string | undefined =>
  existsSync(root)
    ? readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory() && /^\d{4}-\d{2}-\d{2}$/.test(d.name)).map((d) => d.name).sort().at(-1)
    : undefined;
