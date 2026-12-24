import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, test } from "node:test";
import { jobSchema } from "../../src/core/schema.ts";
import { p } from "./env.ts";
import { exampleScenes, findUrl, isSkeleton, parseRoteiro, parseStat, planFromRoteiro, seedOf, splitRefs, titleText } from "./darkplan.ts";

const ROTEIRO = `# Por que o oceano é escuro

Gancho: abaixo de mil metros não há luz.

| id | cena | fala | tela | fonte |
| --- | --- | --- | --- | --- |
| gancho | dark3d vazio | Abaixo de mil metros, o oceano não recebe luz do sol. | Abaixo de [mil metros], não há luz | F1 |
| contexto | dark3d corredor | A luz azul some aos duzentos metros. | Descer é entrar no escuro // Zona batial | F1 |
| fato1 | stats | Passando de mil metros, a luz já não chega. | 1000 m = fim da luz do sol; 3,5 °C = temperatura | F1, F2 |
| fundo | dark3d | O que ilumina o fundo é a neve marinha. | [Neve marinha] cai o tempo todo | |
| datas | dark3d linha-do-tempo | Em mil novecentos e sessenta, o Trieste chegou ao fundo. | Mergulhos: 1934; *1960; 2012 | F2 |
| lista | list | Muitos animais fabricam a própria luz. | Quem brilha: Peixes-lanterna; Águas-vivas; Camarões | |
| loop | statement | E o escuro, lá embaixo, é só o começo. | E se o [escuro] for só o começo? | |
| fecho | cta | | Siga para mais | |

## Fontes dos fatos

- F1: NOAA, How far does light travel in the ocean? https://oceanservice.noaa.gov/facts/light_travel.html (acesso em 2026-12-23)
- F2: [Britannica, Trieste](https://www.britannica.com/topic/Trieste-bathyscaphe), acesso em 2026-12-23
`;

describe("dark-plan: leitura do roteiro", () => {
  test("tabela e fontes", () => {
    const r = parseRoteiro(ROTEIRO);
    assert.deepEqual(r.errors, []);
    assert.deepEqual(r.rows.map((x) => x.id), ["gancho", "contexto", "fato1", "fundo", "datas", "lista", "loop", "fecho"]);
    assert.equal(r.rows[0].line, 7);
    assert.equal(r.sources.F1, "https://oceanservice.noaa.gov/facts/light_travel.html");
    assert.equal(r.sources.F2, "https://www.britannica.com/topic/Trieste-bathyscaphe");
  });
  test("sem a tabela, com coluna a mais e com fonte sem URL: erro com a linha", () => {
    assert.match(parseRoteiro("# nada").errors[0], /tabela de cenas não encontrada/);
    const bad = parseRoteiro("| id | cena | fala | tela | fonte |\n|---|---|---|---|---|\n| a | statement | x | y | | z |\n\n- F1: sem link");
    assert.match(bad.errors[0], /roteiro\.md:3: a linha tem 6 colunas/);
    assert.match(bad.errors[1], /roteiro\.md:5: fonte F1 sem URL/);
  });
  test("linha em branco no meio da tabela: a linha seguinte dá erro, não some", () => {
    const r = parseRoteiro("| id | cena | fala | tela | fonte |\n|---|---|---|---|---|\n| a | statement | x | y | |\n\n| b | statement | x | z | |");
    assert.equal(r.rows.length, 1);
    assert.match(r.errors[0], /roteiro\.md:5: linha de tabela fora da tabela de cenas/);
    // com outro número de colunas, também
    assert.match(parseRoteiro("| id | cena | fala | tela | fonte |\n|---|---|---|---|---|\n| a | statement | x | y | |\n\n| b | statement | x |").errors[0], /roteiro\.md:5:/);
    // última linha sem a barra inicial continua na tabela
    assert.equal(parseRoteiro("| id | cena | fala | tela | fonte |\n|---|---|---|---|---|\n| a | statement | x | y | |\nb | statement | x | z | |").rows.length, 2);
    assert.match(parseRoteiro("| id | cena | fala | tela | fonte |\n|-|-|-|-|-|\n\n| id | cena | fala | tela | fonte |").errors[0], /segunda tabela/);
  });
  test("separador com um traço, CRLF e cabeçalho com maiúscula e acento", () => {
    const r = parseRoteiro("| ID | Cena | Fala | Tela | Fonte |\r\n|-|:-|-|-:|-|\r\n| a | statement | x | y | |\r\n");
    assert.deepEqual(r.errors, []);
    assert.equal(r.rows.length, 1);
  });
  test("fontes: link Markdown com parênteses, pontuação no fim, negrito e lista numerada", () => {
    assert.equal(findUrl("[W](https://pt.wikipedia.org/wiki/Trieste_(batiscafo)), acesso"), "https://pt.wikipedia.org/wiki/Trieste_(batiscafo)");
    assert.equal(findUrl("veja https://a.com/x, e mais"), "https://a.com/x");
    assert.equal(findUrl("(https://a.com/y)."), "https://a.com/y");
    assert.equal(findUrl("https://en.wikipedia.org/wiki/Foo_(bar)"), "https://en.wikipedia.org/wiki/Foo_(bar)");
    assert.equal(findUrl("**https://a.com/x**"), "https://a.com/x");
    assert.equal(findUrl("`https://a.com/x`"), "https://a.com/x");
    assert.equal(findUrl('[a](https://a.com/x "título")'), "https://a.com/x");
    const t = parseRoteiro("| id | cena | fala | tela | fonte |\n|-|-|-|-|-|\n| a | statement | x | y | F1 |\n\n- F1: Light in the ocean | NOAA | Ocean Service https://noaa.gov/a");
    assert.deepEqual([t.errors, t.sources.F1], [[], "https://noaa.gov/a"]);
    const r = parseRoteiro("- **F1**: NOAA https://noaa.gov/a\n1. F2: Brit https://b.com/c\n2) [F3] x https://c.com/d");
    assert.deepEqual(r.sources, { F1: "https://noaa.gov/a", F2: "https://b.com/c", F3: "https://c.com/d" });
  });
  test("barra escapada fica no texto", () => {
    const r = parseRoteiro("| id | cena | fala | tela | fonte |\n|---|---|---|---|---|\n| a | statement | x | antes \\| depois | |");
    assert.equal(r.rows[0].tela, "antes | depois");
  });
});

describe("dark-plan: cenas", () => {
  const plan = planFromRoteiro(parseRoteiro(ROTEIRO));
  test("o roteiro de exemplo vira cenas válidas, sem erro", () => {
    assert.deepEqual(plan.errors, []);
    const job = jobSchema.safeParse({ slug: "x", brand: "b", scenes: plan.scenes });
    assert.ok(job.success, job.success ? "" : JSON.stringify(job.error.issues));
    assert.deepEqual(plan.sources, ["https://oceanservice.noaa.gov/facts/light_travel.html", "https://www.britannica.com/topic/Trieste-bathyscaphe"]);
  });
  test("cada tipo lê a tela do jeito certo", () => {
    const by = Object.fromEntries(plan.scenes.map((s) => [s.id, s as Record<string, unknown>]));
    assert.deepEqual([by.gancho.env, by.gancho.text, by.gancho.title], ["vazio", "Abaixo de [mil metros], não há luz", undefined]);
    assert.deepEqual([by.contexto.title, by.contexto.text], ["Descer é entrar no escuro", "Zona batial"]);
    assert.deepEqual(by.fato1.items, [{ value: 1000, suffix: " m", label: "fim da luz do sol" }, { value: 3.5, suffix: " °C", decimals: 1, label: "temperatura" }]);
    assert.equal(by.fundo.env, "poeira", "env omitido: o próximo da ordem que não repete o anterior (corredor) nem usa vazio fora da abertura");
    assert.deepEqual([by.datas.title, by.datas.marks, by.datas.focusIndex], ["Mergulhos", [{ label: "1934" }, { label: "1960" }, { label: "2012" }], 1]);
    assert.deepEqual([by.lista.title, by.lista.items], ["Quem brilha", ["Peixes-lanterna", "Águas-vivas", "Camarões"]]);
    assert.equal(by.loop.text, "E se o [escuro] for só o começo?");
    assert.deepEqual([by.fecho.title, by.fecho.logo, by.fecho.voice], ["Siga para mais", true, undefined]);
    assert.equal(by.gancho.voice, "Abaixo de mil metros, o oceano não recebe luz do sol.");
    assert.equal(by.gancho.seed, seedOf("gancho"));
  });
  test("virada: a penúltima cena de conteúdo ganha push e zoomblur", () => {
    const v = plan.scenes.find((s) => s.id === "lista")!;
    assert.deepEqual([v.camera, v.transition], ["push", "zoomblur"]);
    assert.equal(plan.scenes.filter((s) => s.transition === "zoomblur").length, 1);
  });
  test("dark3d sem env: vazio na abertura, depois rodízio pelos quatro, sem repetir o vizinho explícito", () => {
    const md = (rows: string[]) => `| id | cena | fala | tela | fonte |\n|---|---|---|---|---|\n${rows.join("\n")}`;
    const envs = (rows: string[]) => planFromRoteiro(parseRoteiro(md(rows))).scenes.map((s) => (s as { env?: string }).env);
    const auto = (n: number) => Array.from({ length: n }, (_, i) => `| s${i} | dark3d | x | Título ${i} | |`);
    assert.deepEqual(envs(auto(6)), ["vazio", "corredor", "poeira", "monolitos", "planeta", "corredor"]);
    // a próxima cena 3D é poeira explícita: a automática não usa poeira
    assert.deepEqual(envs(["| a | dark3d corredor | x | A | |", "| b | dark3d | x | B | |", "| c | statement | x | C | |", "| d | dark3d poeira | x | D | |"]), ["corredor", "monolitos", undefined, "poeira"]);
  });
  test("capitulo: dark3d vazio com Capítulo N e chapter; fora da virada", () => {
    const md = `| id | cena | fala | tela | fonte |\n|---|---|---|---|---|\n| gancho | dark3d | x | Gancho | |\n| c1 | capitulo | x | A luz // Onde ela acaba | |\n| f1 | statement | x | Um | |\n| c2 | capitulo | x | O fundo | |\n| f2 | statement | x | Dois | |\n| f3 | statement | x | Três | |\n| fim | cta | | Siga | |`;
    const p = planFromRoteiro(parseRoteiro(md));
    assert.deepEqual(p.errors, []);
    const c1 = p.scenes[1] as Record<string, unknown>;
    assert.deepEqual([c1.type, c1.env, c1.eyebrow, c1.title, c1.text, c1.chapter], ["dark3d", "vazio", "Capítulo 1", "A luz", "Onde ela acaba", "A luz"]);
    assert.equal((p.scenes[3] as Record<string, unknown>).eyebrow, "Capítulo 2");
    assert.equal(p.scenes.find((s) => s.transition === "zoomblur")?.id, "f2");
    assert.match(planFromRoteiro(parseRoteiro(md.replace("| c2 | capitulo | x | O fundo |", "| c2 | capitulo planeta | x | O fundo |"))).errors[0], /não leva ambiente/);
  });
  test("semente vem do id: mesma cena, mesma semente, em qualquer posição", () => {
    assert.equal(seedOf("fundo"), seedOf("fundo"));
    assert.notEqual(seedOf("fundo"), seedOf("fundo2"));
    assert.ok(seedOf("x") >= 1 && seedOf("x") <= 9999);
  });
  test("erros com linha e sem cena provisória", () => {
    const md = (rows: string) => `| id | cena | fala | tela | fonte |\n|---|---|---|---|---|\n${rows}\n\n- F1: x https://a.b/c`;
    const errs = (rows: string) => planFromRoteiro(parseRoteiro(md(rows))).errors;
    assert.match(errs("| a | map | x | y | |")[0], /roteiro\.md:3 \(a\): tipo "map" não suportado/);
    assert.match(errs("| a | dark3d oceano | x | y | |")[0], /ambiente "oceano" não existe/);
    assert.match(errs("| a | list | x | sem dois pontos | |")[0], /list: tela "Título: item/);
    assert.match(errs("| a | stats | x | 1.000 m = fim | |")[0], /sem ponto no número/);
    assert.match(errs("| a | stats | x | muitos = fim | |")[0], /número não encontrado/);
    assert.match(errs("| a | statement | x | y | F9 |")[0], /fonte F9 não está/);
    assert.match(errs("| a | statement | x | y | |\n| a | statement | x | z | |")[0], /id repetido/);
    assert.match(errs("| A b | statement | x | y | |")[0], /id vazio ou inválido/);
    assert.match(errs("| a | statement | x |  | |")[0], /tela vazia/);
    assert.match(errs("| a | statement corredor | x | y | |")[0], /não leva ambiente/);
    assert.match(errs("| a | cta | x |  | |")[0], /tela vazia/);
    assert.match(errs("| a | cta | x | // só sub | |")[0], /título vazio/);
    assert.match(errs("| a | dark3d corredor | x | // só sub | |")[0], /título vazio/);
    assert.match(errs("| a | stats | x | 1,000 m = fim | |")[0], /parece milhar/);
    assert.equal(planFromRoteiro(parseRoteiro(md("| a | statement | x | y | https://u.v/w |"))).sources[0], "https://u.v/w");
  });
  test("número de stats: prefixo, sufixo e decimal com vírgula", () => {
    assert.deepEqual(parseStat("R$ 2,50 = preço"), { value: 2.5, prefix: "R$ ", decimals: 2, label: "preço" });
    assert.deepEqual(parseStat("11000 m = fundo"), { value: 11000, suffix: " m", label: "fundo" });
    assert.match(String(parseStat("1 a 2 = faixa")), /um número só/);
  });
  test("esqueleto do video new: só as cenas de exemplo sem nenhuma edição", () => {
    assert.ok(isSkeleton(exampleScenes(true)));
    assert.ok(isSkeleton(exampleScenes(false)));
    const edited: Record<string, unknown>[] = exampleScenes(false);
    edited[0] = { ...edited[0], title: "Meu título" };
    assert.ok(!isSkeleton(edited));
    assert.ok(!isSkeleton([{ id: "gancho" }]));
  });
});

describe("video dark-plan (pasta temporária)", () => {
  const root = mkdtempSync(join(tmpdir(), "reel darkplan "));
  after(() => rmSync(root, { recursive: true, force: true }));
  const cli = (args: string[]) => spawnSync(process.execPath, ["--import", "tsx", p("scripts", "video.ts"), ...args], { cwd: p(), encoding: "utf8" });
  test("troca as cenas de exemplo e grava as fontes; recusa sobrescrever sem --force; roteiro com erro não grava", () => {
    const dir = join(root, "oceano");
    assert.equal(cli(["new", dir, "--recipe", "dark/noir-frio+curiosidades", "--format", "9:16", "--no-fonts"]).status, 0);
    writeFileSync(join(dir, "roteiro.md"), ROTEIRO);
    const r = cli(["dark-plan", dir]);
    assert.equal(r.status, 0, `${r.stdout}\n${r.stderr}`);
    const job = JSON.parse(readFileSync(join(dir, "job.json"), "utf8"));
    assert.equal(job.scenes.length, 8);
    assert.equal(job.publish.sources.length, 2);
    assert.equal(job.voice.provider, "kokoro", "o resto do job (receita) fica");
    assert.notEqual(cli(["dark-plan", dir]).status, 0);
    // capa editada num job novo: também recusa sem --force
    const dir2 = join(root, "editado");
    assert.equal(cli(["new", dir2, "--recipe", "dark/noir-frio", "--no-fonts"]).status, 0);
    const j2 = JSON.parse(readFileSync(join(dir2, "job.json"), "utf8"));
    j2.scenes[0].title = "Minha capa";
    writeFileSync(join(dir2, "job.json"), JSON.stringify(j2));
    writeFileSync(join(dir2, "roteiro.md"), ROTEIRO);
    assert.notEqual(cli(["dark-plan", dir2]).status, 0);
    assert.equal(JSON.parse(readFileSync(join(dir2, "job.json"), "utf8")).scenes[0].title, "Minha capa");
    writeFileSync(join(dir, "roteiro.md"), ROTEIRO.replace("| dark3d corredor |", "| dark3d oceano |"));
    const bad = cli(["dark-plan", dir, "--force"]);
    assert.notEqual(bad.status, 0);
    assert.match(bad.stderr + bad.stdout, /oceano/);
    assert.equal(JSON.parse(readFileSync(join(dir, "job.json"), "utf8")).scenes[1].env, "corredor", "nada gravado");
  });
});

describe("dark-plan: título // texto", () => {
  test("o // de um endereço não separa (antes saía \"Acesse https:\" + \"marca.com.br\")", () => {
    assert.deepEqual(titleText("Acesse https://marca.com.br"), { title: "Acesse https://marca.com.br", text: undefined });
    assert.deepEqual(titleText("Saiba mais // em https://marca.com.br/x"), { title: "Saiba mais", text: "em https://marca.com.br/x" });
    assert.deepEqual(titleText("Descer é entrar no escuro // Zona batial"), { title: "Descer é entrar no escuro", text: "Zona batial" });
    assert.deepEqual(titleText("a//b // c"), { title: "a", text: "b // c" });
    assert.deepEqual(titleText("Capítulo 1: // O início"), { title: "Capítulo 1:", text: "O início" });
  });
});


describe("dark-plan: horário no título e URL com vírgula", () => {
  const T = "| id | cena | fala | tela | fonte |\n|-|-|-|-|-|\n";
  test("o \":\" de 10:30 não separa o título da lista", () => {
    const plan = planFromRoteiro(parseRoteiro(`${T}| a | list | x | Às 10:30: Abertura; Almoço | |\n| b | list | x | Quem:Peixes; Águas | |`));
    assert.deepEqual(plan.errors, []);
    const [a, b] = plan.scenes as unknown as { title: string; items: string[] }[];
    assert.deepEqual([a.title, a.items], ["Às 10:30", ["Abertura", "Almoço"]]);
    assert.deepEqual([b.title, b.items], ["Quem", ["Peixes", "Águas"]], "sem espaço depois do \":\" ainda separa");
  });
  test("URL com vírgula na coluna fonte fica inteira; referências seguem separadas", () => {
    const url = "https://www.ibge.gov.br/cidades/rio,sp/panorama";
    const plan = planFromRoteiro(parseRoteiro(`${T}| a | statement | x | y | ${url}, F1;F2 |\n\n- F1: a https://a.com/1\n- F2: b https://b.com/2`));
    assert.deepEqual(plan.errors, []);
    assert.deepEqual(plan.sources, [url, "https://a.com/1", "https://b.com/2"]);
  });
  test("separadores colados na URL ainda separam (URL;F2, URL,F2, URL,URL)", () => {
    const u = "https://a.com/x,y";
    assert.deepEqual(splitRefs(`${u};F2`), [u, "F2"]);
    assert.deepEqual(splitRefs(`${u},F2`), [u, "F2"]);
    assert.deepEqual(splitRefs(`${u},https://b.com/z`), [u, "https://b.com/z"]);
    assert.deepEqual(splitRefs(`F1,f2; F3 ${u}, F4`), ["F1", "f2", "F3", u, "F4"]);
    assert.deepEqual(splitRefs("https://a.com/F1,F2x"), ["https://a.com/F1,F2x"], "F2x não é referência");
  });
});

describe("video new --format (pasta temporária)", () => {
  const root = mkdtempSync(join(tmpdir(), "reel new "));
  after(() => rmSync(root, { recursive: true, force: true }));
  const cli = (args: string[]) => spawnSync(process.execPath, ["--import", "tsx", p("scripts", "video.ts"), ...args], { cwd: p(), encoding: "utf8" });
  test("formato inválido recusa sem gravar job.json (antes gravava e o comando certo dava 'já existe'); 9x16 vale", () => {
    const dir = join(root, "promo");
    const bad = cli(["new", dir, "--recipe", "dark/noir-frio", "--format", "9:16,21:9", "--no-fonts"]);
    assert.notEqual(bad.status, 0);
    assert.match(bad.stderr + bad.stdout, /formato "21:9" não existe/);
    assert.ok(!existsSync(join(dir, "job.json")));
    assert.equal(cli(["new", dir, "--recipe", "dark/noir-frio", "--format", "9x16", "--no-fonts"]).status, 0);
    assert.deepEqual(JSON.parse(readFileSync(join(dir, "job.json"), "utf8")).formats, ["9:16"]);
  });
});
