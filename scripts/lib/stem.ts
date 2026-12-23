// Nome dos arquivos de uma entrega. O mp4, a thumb e as legendas de um render saem com o MESMO nome base:
// se qualquer um deles já existe na pasta (render anterior no mesmo dia ou no mesmo --dest), todos ganham o
// mesmo sufixo -vN, para a legenda nunca ficar pareada com o mp4 de outra rodada.
import { join } from "node:path";

/** Sufixos dos arquivos de uma entrega, depois do nome base. */
export const DELIVERY_SUFFIXES = [".mp4", "-thumb.png", ".srt", ".vtt"] as const;

/** `name`, ou `name-vN` com o menor N >= 2 em que nenhum arquivo da entrega existe em `dir`. */
export const freeStem = (dir: string, name: string, exists: (f: string) => boolean) => {
  const taken = (stem: string) => DELIVERY_SUFFIXES.some((s) => exists(join(dir, stem + s)));
  if (!taken(name)) return name;
  for (let i = 2; ; i++) if (!taken(`${name}-v${i}`)) return `${name}-v${i}`;
};
