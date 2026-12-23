// Ponta a ponta: uma pasta de cliente temporária vira vídeo, sem gravar nada no repositório.
// Lento (abre o Chromium): só roda com REEL_E2E=1 (o CI liga).
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { after, describe, test } from "node:test";
import { p } from "./lib/env.ts";

const tsx = (args: string[]) => {
  const r = spawnSync(process.execPath, ["--import", "tsx", p("scripts", "video.ts"), ...args], { cwd: p(), encoding: "utf8" });
  assert.equal(r.status, 0, `${args.join(" ")}\n${r.stdout}\n${r.stderr}`);
  return r.stdout;
};
const repoState = () => ["public", "jobs", "brands", "out", "clientes"].map((d) => `${d}:${existsSync(p(d)) ? readdirSync(p(d)).sort().join(",") : "-"}`).join(" ");

describe("pasta do cliente → vídeo", { skip: process.env.REEL_E2E !== "1" && "defina REEL_E2E=1" }, () => {
  const videos = mkdtempSync(join(tmpdir(), "reel e2e "));
  after(() => rmSync(videos, { recursive: true, force: true }));
  const promo = join(videos, "promo");
  const before = repoState();
  // marca da pasta do cliente, usada pelos dois testes
  writeFileSync(join(videos, "brand.json"), JSON.stringify({
    slug: "cliente", name: "Cliente",
    colors: { bg: "#101418", bg2: "#1d2733", surface: "#ffffff", text: "#ffffff", textOnSurface: "#101418", muted: "#a8b3c2", primary: "#2563eb", accent: "#f59e0b", highlight: "#f59e0b", palette: ["#2563eb", "#f59e0b"] },
    fonts: { heading: { family: "Inter" }, body: { family: "Inter" } },
  }));

  test("new, stills e render --draft", () => {
    mkdirSync(promo);
    tsx(["new", promo, "--brand", "cliente", "--format", "9:16"]);
    const job = JSON.parse(readFileSync(join(promo, "job.json"), "utf8"));
    job.music = { mode: "none" }; // sem python no teste
    job.scenes = job.scenes.slice(0, 2);
    writeFileSync(join(promo, "job.json"), JSON.stringify(job));

    assert.match(tsx(["check", promo]), /0 erro\(s\)/);
    tsx(["stills", promo]);
    assert.ok(existsSync(join(promo, "out", "sheet-9x16-pt-br.jpg")), "folha de contato");
    assert.equal(readdirSync(join(promo, "out", "stills")).length, 2);

    tsx(["render", promo, "--draft"]);
    const [day] = readdirSync(join(promo, "entregas"));
    assert.ok(readdirSync(join(promo, "entregas", day)).includes("promo-9x16-pt-br.mp4"));

    // --dest: grava direto na pasta dada (sem subpasta da data), com o slug no nome dos .md (pasta dividida entre jobs)
    writeFileSync(join(promo, "job.json"), JSON.stringify({ ...job, publish: { title: "Promo", description: "Teste.", sources: ["https://exemplo.org/fonte"], hashtags: ["#teste"] } }));
    const dest = join(videos, "entrega final");
    tsx(["render", promo, "--draft", "--dest", dest]);
    assert.deepEqual(readdirSync(dest).sort(), ["CREDITOS-promo.md", "PUBLICAR-promo.md", "promo-9x16-pt-br-thumb.png", "promo-9x16-pt-br.mp4"]);
    assert.match(readFileSync(join(dest, "PUBLICAR-promo.md"), "utf8"), /Conferir o CREDITOS-promo\.md/);
    // segunda rodada na mesma pasta: mp4 e thumb com o mesmo -v2
    tsx(["render", promo, "--draft", "--dest", dest]);
    for (const f of ["promo-9x16-pt-br-v2.mp4", "promo-9x16-pt-br-v2-thumb.png"]) assert.ok(existsSync(join(dest, f)), f);
    writeFileSync(join(dest, "promo-verao-9x16-pt-br.mp4"), ""); // de outro job: o qc não pode pegar
    const qcOut = tsx(["qc", promo, "--dest", dest, "--draft"]); // só a versão mais nova deste job
    assert.match(qcOut, /QC promo-9x16-pt-br-v2\.mp4/);
    assert.doesNotMatch(qcOut, /verao|pt-br\.mp4/);

    assert.equal(repoState(), before, "nada do cliente no repositório");
  });

  test("kinetic pop: o still é uma grade com todas as palavras, sem quadros soltos sobrando", () => {
    const kin = join(videos, "kin");
    mkdirSync(kin);
    tsx(["new", kin, "--brand", "cliente", "--format", "16:9"]);
    const job = JSON.parse(readFileSync(join(kin, "job.json"), "utf8"));
    job.music = { mode: "none" };
    job.scenes = [{ id: "k", type: "kinetic", text: "Tudo que o seu [negócio] precisa" }];
    writeFileSync(join(kin, "job.json"), JSON.stringify(job));
    tsx(["stills", kin]);
    assert.deepEqual(readdirSync(join(kin, "out", "stills")), ["16x9-pt-br-01-k.jpg"]);
    // 6 palavras: grade 3x2 de células 320x180 (still a meia escala, 960 de largura)
    const r = spawnSync("ffprobe", ["-v", "error", "-select_streams", "v", "-show_entries", "stream=width,height", "-of", "csv=p=0", join(kin, "out", "stills", "16x9-pt-br-01-k.jpg")], { encoding: "utf8" });
    assert.equal(r.stdout.trim(), "960,360");
  });

  test("cta em 9:16: botão com texto longo fica dentro da zona segura lateral", () => {
    const cta = join(videos, "cta");
    mkdirSync(cta);
    tsx(["new", cta, "--brand", "cliente", "--format", "9:16"]);
    const job = JSON.parse(readFileSync(join(cta, "job.json"), "utf8"));
    job.music = { mode: "none" };
    job.overlays = { grain: false, vignette: false };
    job.scenes = [{ id: "fim", type: "cta", title: "Fale", button: "Chamar no WhatsApp agora mesmo sem compromisso", contact: [{ kind: "whatsapp", value: "(61) 99999-0000" }], background: { type: "solid", colors: ["#000000"] } }];
    writeFileSync(join(cta, "job.json"), JSON.stringify(job));
    tsx(["stills", cta]);
    const [still] = readdirSync(join(cta, "out", "stills"));
    // faixas de 6% de cada lado: nenhum pixel do azul do botão (#2563eb) sobre o fundo preto
    for (const x of ["0", "iw*0.94"]) {
      const r = spawnSync("ffmpeg", ["-v", "error", "-i", join(cta, "out", "stills", still), "-vf", `crop=iw*0.06:ih:${x}:0`, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], { maxBuffer: 64 << 20 });
      assert.equal(r.status, 0, String(r.stderr));
      let blue = 0;
      for (let i = 0; i + 2 < r.stdout.length; i += 3) if (r.stdout[i + 2] > 120 && r.stdout[i + 2] - r.stdout[i] > 60) blue++;
      assert.equal(blue, 0, `faixa ${x}: ${blue} pixels azuis`);
    }
  });
});
