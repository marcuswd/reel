# Referência do job

Detalhes para escrever o `job.json` e o `brand.json`. O schema completo está no `$schema` de cada arquivo.

## Tipos de cena (campo "type")

cover, statement, media (foto/vídeo tela cheia), split (texto + mídia), screen (print em browser/celular com push-in
e pan), list (`icon` check | number | dot; em 9:16 centraliza e cresce até a largura útil; `scale` 0,5 a 2 ajusta, depois dos limites: valor alto pode quebrar linha), stats (números contando), gallery (grid, carousel, stack), quote, cta (botão + contatos), logo, e as cenas
que fogem do visual de slide:

- **chart**: gráfico animado. `kind` bar | column | line | donut, `items: [{ label, value }]`, `prefix`, `suffix`,
  `decimals`, `eyebrow`, `title`. O maior valor ganha a cor de destaque.
- **kinetic**: tipografia cinética, uma palavra por tempo da música. `text` (com [destaque]), `style` pop (uma palavra
  gigante por vez) | stack (empilha) | slide (desliza em linha). Ótima para gancho e virada de ritmo. No `video stills`,
  o pop vira uma grade com um quadro real por palavra (e avisa palavra que não cabe na cena).
- **lottie**: animação Lottie (`src`: .json na pasta do job ou URL). `loop`, `speed`, `eyebrow`, `title`, `text`
  (com texto, a animação vai para o lado). Animações grátis do LottieFiles têm uso comercial permitido.
- **object3d**: objeto 3D com luz nas cores da marca. `object` card | phone | box (com `media`: a imagem vira textura)
  ou logo (extruda o logo SVG da marca; o SVG precisa ter o texto convertido em contorno, `<text>` não vira 3D).
- **map**: mapa grátis (OpenFreeMap/OpenStreetMap, sem chave) com marcadores e rota animada.
  `points: [{ lat, lng, label }]`, `route` (padrão true), `zoom`, `eyebrow`, `title`. Precisa de internet no render.
- **dark3d**: fundo 3D escuro do modo dark, com texto 2D por cima. `env` obrigatório: `corredor` (nervuras de luz em
  profundidade, `depth` 5 a 300, `ribs` 1 a 200) | `poeira` (partículas à deriva, `count`, `size` 0,005 a 1, `drift` 0 a 5)
  | `vazio` (névoa que respira, foco de luz atrás do texto) | `planeta` (esfera com luz de lado, halo de atmosfera, luas e
  estrelas; `radius` 0,5 a 4 (raio maior afasta o planeta para as luas caberem), `atmosphereColor` (padrão `lightColor`), `rim` 0,5 a 10 (borda mais fina com valor maior),
  `rotation` -2 a 2 rad/s, `moons` 0 a 4, `count` = estrelas; ignora `speed`, `size` e `drift`) | `monolitos` (duas fileiras de blocos escuros com
  aresta de luz voltada para o corredor, andando para a câmera e dando a volta; `count` 1 a 200 blocos (padrão 24),
  `heightRange` [mín, máx] (padrão [2, 6]), `spacing` 1 a 20 (padrão 3,2), `emissiveEdge` (cor da aresta, padrão
  `lightColor`), `speed`; ignora `size` e `drift`) | `linha-do-tempo` (trilho de luz em diagonal com um marco por item,
  abaixo do texto; a câmera sai do marco anterior e para no marco em foco, que acende; `marks` [{ `label` }] 1 a 24
  (sem `marks`, 5 marcos sem rótulo), `focusIndex` (padrão o último), `spacing` 1 a 20 (padrão 3), `speed` (chega no foco
  em 1/(0,8 x speed) s, 2,5 s no padrão; 0 já começa no foco); rótulos curtos (datas, até uns 14 caracteres em 9:16, senão
  encostam no vizinho), em 2D na fonte do corpo, somem perto da borda, traduzíveis em
  `<id>.marks.N.label`). Comuns: `seed` (inteiro, mesmo valor dá o mesmo quadro),
  `lightColor`, `fogDensity` 0 a 1, `speed` 0 a 10. `count` vai até 19000 (acima é cortado); a poeira
  dá a volta, então serve para cena longa. **Texto:** `eyebrow` (linha pequena), `title`
  (destaque) e `text`. Com `title`, o `text` vira subtítulo menor e mais apagado; só com `text` (sem `title`), ele
  vira o destaque grande. Em 9:16 prefira poucas palavras por cena. `text3d: true` troca o `title` por letras 3D
  extrudadas na fonte do heading da marca (entram vindo de trás e balançam pouco; `[colchetes]` na cor de destaque);
  sobretítulo e texto seguem 2D acima e abaixo. Precisa de `fonts.heading.outlines` (.woff do peso mais forte, gravado
  por `pnpm brand font <pasta> heading "Família"`); sem ele, com glifo fora da fonte (também na tradução) ou sem
  `title`, o título sai 2D e o `video check` avisa. Use em uma ou duas cenas (abertura, capítulo), não em todas.

Campos comuns: `id`, `voice`, `duration`, `pause`, `transition`, `camera`, `background`, `sfx`.
`pause` (0 a 10 s): pausa dramática depois da locução (ou da leitura), somada à cena antes do corte e arredondada
em tempos (cerca de N s). A locução não atrasa; trilha e efeitos seguem tocando, e a trilha volta a subir na pausa (em vídeo com fala
transcrita, `clipCaptions`, ela segue abaixada). Na `kinetic` as palavras terminam antes da pausa; movimentos de
câmera e o rolar da `screen` se espalham pela cena toda e ficam mais lentos.
Com `duration`, a pausa é ignorada (o `check` avisa).
O `check` avisa quando o roteiro tem cara de slideshow (3 ou mais cenas seguidas só de texto, ou pouco visual):
intercale mídia, gráfico, 3D, mapa, Lottie ou tipografia cinética.

- **Câmera:** auto, static, in, out, left, right, up, down, push, pull, orbit, tilt, handheld, dolly, whip.
- **Transições:** auto, none, fade, slide, push, wipe, zoom, whip, lift, dive, iris, bands, bubble, leak, glitch, flip,
  rgb (separação de canais), zoomblur (zoom com desfoque radial), pixelate, clock (relógio), checker (tabuleiro).
  A câmera `whip` ganha desfoque de movimento de verdade (subquadros).
  "auto" usa `brand.motion.transitions` ou a energia da marca (calm, normal, playful).
- **Fundos:** auto, solid, gradient, mesh, particles, grid, shapes, aurora, ou `{ "type": "media", "media": ..., "dim": 0.5 }`.
- **Look de cor** (`brand.json`, `"grade"`): warm, cool, teal-orange, film, mono, ou `{ "lut": "luts/x.cube" }` (LUT
  próprio ao lado do brand.json). Aplicado no render, na thumb e nos stills.
- **Imagens por IA** (sem pessoas: fundos, objetos, texturas, ilustrações): `media gen --prompt "..." --out
  <job>/img/x.jpg [--variants 4] [--style "3d render"]`. FLUX schnell no Cloudflare (grátis, ~170 imagens/dia, uso
  comercial); usa a paleta do brand.json; com `--variants` gera opções lado a lado para escolher.
- **Mídia:** caminho relativo à pasta do job ou `{ src, focus: {x,y}, fit, trim, muted: false, captions }`. Vídeo de banco ou
  de celular: converta para h264 1080 sem áudio (o `pnpm media get` já faz; arquivos do cliente, faça com ffmpeg).

**Receitas** (`recipes/`): padrões de estilo e narração aplicados ao job. `pnpm video new <pasta> --recipe
dark/noir-frio+curiosidades` (receitas somadas com `+`; `--brand` opcional, vira só cta/logo) grava marca, fontes,
trilha e voz Kokoro, e as licenças e notas em `recipe.json` (base do CREDITOS.md). Estilos: `noir-frio` (preto azulado,
ciano, drone), `brasa` (preto quente, âmbar, serifa IBM Plex Serif, trilha calm), `neon-vazio` (violeta, magenta, grade,
glitch, Space Grotesk e Space Mono, trilha tech). Narração: `curiosidades` (pm_alex), `misterio` (pm_santa, revelação no
último terço), `explicacao` (pf_dora, problema, causa, consequência). `pnpm video recipes` lista.
`pnpm video dark-plan <pasta> [--force]` cria as cenas a partir da tabela `| id | cena | fala | tela | fonte |` do
`roteiro.md` (formato na skill `reel:dark`).
`pnpm video scene <pasta> <n|id> [campo=valor ...] [--slower|--faster]` ajusta uma cena: n como na folha de contato
(começa em 1); valor em JSON quando dá (`speed=2`, `marks=[{"label":"1960"}]`), senão texto; `campo=null` apaga; campo
que não existe no tipo é recusado. `--slower` soma `pause` (ou `duration`, se a cena tiver) de 0,5 em 0,5 até a cena
ganhar um tempo da música; `--faster` tira. Valida o job inteiro antes de gravar e mostra o tempo antes e depois.
**Capítulos** (vídeo longo): `chapter: "Título"` em qualquer cena marca o início de um capítulo; o `PUBLICAR.md` do 16:9
lista as marcações de tempo para a descrição do YouTube (0:00 primeiro; pendência se houver menos de 3 ou algum com
menos de 10 s). Traduzível em `<id>.chapter`.

## Catálogo de referências

`pnpm video modelos` lista roteiros prontos por segmento (loja, restaurante, imovel, servico, lancamento): cenas, ritmo, trilha e
formatos pensados para pequenas e médias empresas, e o material a pedir. `video new <pasta> --brand <marca> --modelo <id>` cria
o job a partir de um deles; troque os textos pelos do cliente e mantenha o ritmo. Os modelos ficam em `src/template/modelos.ts`
(um teste garante que cada um vira um job válido); o laboratório da Produtora acrescenta um por semana.

## Tempo, música e efeitos

- Duração por cena = tempo de leitura (ritmo `pace`) ou locução + respiro, arredondada aos tempos da música
  (`music.bpm` ou `brand.audio.bpm`). Todo corte cai no tempo. `src/core/timeline.ts` é a fonte única.
- `publish` (opcional): `title`, `description`, `sources` (URLs das fontes dos fatos) e `hashtags`. Com ele, ou com
  `recipe.json`, o render grava `PUBLICAR.md` na entrega (um por idioma: `PUBLICAR-en.md`...): título, descrição pronta
  para colar (com o aviso de voz sintética quando há locução, as fontes e o crédito da trilha em arquivo), hashtags e
  checklist por plataforma do formato. O que faltar vai num bloco "Pendências" no topo, e o `video check` avisa.
  Título, descrição e hashtags entram no i18n (`_publish.title`...); as fontes também vão para o CREDITOS.md.
- `music.mode`: `generate` (trilha original por código, sincronizada, climas upbeat/corporate/tech/calm/epic/drone (drone: cama grave sem bateria nem melodia, para voz); cada clima tem 3 padrões, escolhidos com a melodia por `music.seed` (sem ela, sai do `slug`; `0` = padrão de antes): troque a semente se a trilha ficou parecida com a de outro vídeo),
  `file` (arquivo na pasta do job, ex.: baixado com `pnpm audio:get`) ou `none`. Com `file`, o crédito vai para o
  CREDITOS.md da entrega: `music.credit` ("Título" por Autor, licença, link) ou o credits.json/CREDITS.md da pasta da
  trilha (o `audio:get` grava); sem nenhum dos dois o `video check` avisa.
- Efeitos automáticos do pack `public/_lib/sfx` (whoosh nas transições, impact na logo, pop em listas, tick em números,
  chime no CTA, riser antes do fecho). No máximo 1 a cada 0,25 s. Para usar efeitos de banco, crie outro pack com os
  mesmos nomes e aponte `sfx.pack`; o `video check` lista os efeitos que o plano usa e faltam no pack.
- O pack padrão tem 3 variações por nome (`whoosh.mp3`, `whoosh.2.mp3`, `whoosh.3.mp3`); o plano escolhe uma por
  efeito, por cena, com `sfx.seed` (sem ela, a semente sai do `slug`; `0` usa só os arquivos base). Mesma semente, mesmo
  som. Pack próprio e o `sfx` de uma cena tocam o nome literal. `video plan` mostra o arquivo escolhido.
- Áudio de banco: `pnpm --dir "<motor>" audio:search` / `audio:get --out <job>/audio/<nome>.mp3` (só CC0, CC-BY, PD; créditos em CREDITS.md).

## Locução, legendas e idiomas

- `voice.provider`: `kokoro` (local, grátis, mais natural; pt-BR pf_dora, pm_alex, pm_santa; requer
  `pip install kokoro-onnx soundfile`), `piper` (local, grátis; pt_BR-faber, pt_PT-tugão, en_US-lessac...; para
  Portugal e Angola use pt_PT-tugão, o Kokoro só tem pt-BR), `elevenlabs` (melhor, tempos exatos por palavra), `openai`. `voiceId` pode ser `"pt-BR=x,en=y"`.
- Legendas saem da locução (ou de `pnpm transcribe` para vídeo falado). `captions.mode` burn/file/both/none;
  `style` pop/line/box. Com legenda queimada, o layout reserva uma faixa embaixo (conteúdo nunca fica sob ela).
  A legenda da locução não é queimada quando repete o texto da tela (`captions.whenOnScreen: "show"` força);
  toda legenda fica sobre placa escura com contraste AA e a palavra falada vira pílula na cor de destaque.
- Idiomas: `langs` no job + `<job>/i18n/<lang>.json`. `video translate <job> --to en` cria as chaves;
  preencha você mesmo (no chat) ou use `--auto` (DeepL/Claude/OpenAI se houver chave). Depois rode `voice --lang en`.
  Chaves `<id>.<campo>` (o id pode ter ponto); entram textos, rótulos e `prefix`/`suffix` de `stats` e `chart`
  (moeda e unidade mudam com o idioma).
  Original editado depois da tradução: `build` e `check` avisam a chave (o vídeo sairia com o texto antigo).
  `--auto` retraduz; à mão, corrija `i18n/<lang>.json` e rode `translate --to <lang> --accept [chave,chave]`.

## QC

O render termina com uma revisão automática (também `video qc <job>`): resolução, duração, áudio, tela preta,
imagem parada por 3 s ou mais, silêncio e loudness (com trilha ou locução), e quatro quadros numa folha em
`<job>/out/qc/`. Problema (✗) faz o render sair com erro; aviso (!) é para olhar. Trecho escuro com texto ou logo
que cabe na entrada de uma cena (transição + 1,2 s) não gera aviso; tela preta sem conteúdo é sempre problema.
Antes do QC o render normaliza o áudio para -15 LUFS (loudnorm em duas passadas, vídeo copiado sem recodificar).
Trecho escuro que tem texto ou logo claro não conta como tela preta: vira aviso de quadro quase vazio.

## Rede e chaves

- Chaves no `.env` do motor (vêm da configuração do plugin; na 1ª preparação, o `.env` de uma instalação antiga do reel
  é aproveitado). Nunca leia nem imprima esse arquivo; `video doctor` mostra só a presença.
- 3D e mapa usam WebGL: no Windows e no Mac o render usa a GPU (`angle`); sem GPU (Linux, nuvem) usa software
  (`swangle`). `REEL_GL` troca, se precisar.
- Pexels está com emissão de chaves pausada: use Pixabay (fotos e vídeos) e Unsplash (fotos).
- Sites bloqueados por proxy: não contorne; peça ao Marcus para liberar o domínio ou use outra fonte.
