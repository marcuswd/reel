# Changelog

## 0.10.66 (2026-12-24)

- Tradução desatualizada passava calada: se o texto original de uma cena mudava depois do `video translate`, o `i18n/<lang>.json` guardava a tradução antiga, o `translate --auto` pulava a chave (já preenchida) e o vídeo no outro idioma saía com o texto velho, sem aviso. O `i18n/<lang>.source.json` era regravado a cada rodada, então nem dava para comparar. Agora ele guarda, por chave, o original que a tradução traduz; `build` e `check` avisam as chaves desatualizadas, o `--auto` retraduz essas junto com as vazias e, sem `--auto`, a tradução fica como estava até alguém resolver. Corrigida à mão, `translate --to <lang> --accept [chave,chave]` diz que ela vale para o original atual. Vale também para item de lista reordenado. Job antigo: o `source.json` que já existe é o original da última rodada do `translate`, então o que mudou desde ela já é acusado; o que mudou antes dela não dá mais para saber. `--accept` com `--auto` ou com chaves separadas por espaço é erro. Funções em `scripts/lib/i18n-stale.ts`, testes em `scripts/lib/i18n-stale.test.ts`, `scripts/lib/check.test.ts` e `scripts/translate.test.ts`.

## 0.10.65 (2026-12-24)

- `transcribe --lang pt-BR` (o código de idioma do job): ia cru para o whisper.cpp, que só conhece "pt" ou "portuguese" e parava com "unknown language". Agora a região sai (`pt-BR` vira `pt`, `en_US` vira `en`), e `nb` e `fil` viram os códigos do Whisper (`no`, `tl`).
- `transcribe --srt arquivo.srt` com caminho relativo: era procurado na pasta do motor, e o `pnpm --dir <motor> transcribe --srt ...` da skill falhava com `ENOENT`. Agora vale a pasta de onde o comando foi chamado, como no resto.
- `transcribe --model` desconhecido (`large`): passava adiante e falhava no download do modelo. Agora para antes de instalar o whisper.cpp, com a lista dos modelos. No `--srt`, bloco vazio não vira mais uma palavra vazia, e um arquivo sem a extensão `.srt` não é mais sobrescrito pelo JSON (o destino era o próprio arquivo). Funções em `scripts/lib/whisper.ts`, testes em `scripts/lib/whisper.test.ts` e `scripts/transcribe.test.ts`.

## 0.10.64 (2026-12-24)

- `media search` com termo acentuado: o nome do arquivo da busca trocava cada letra acentuada por hífen ("açaí" virava `a-a-`, "café" e "cafú" davam os dois `caf-`). Duas buscas diferentes gravavam no mesmo `out/_search/<tipo>-<termo>.json`, a segunda apagava a primeira e o `media get` de um item da primeira dizia "não encontrado". Agora o acento sai sem levar a letra (`acai`), e todo termo cujo nome perderia informação (acento, letra não latina, pontuação, corte em 40 caracteres) ganha o hash do termo no fim: termos diferentes nunca dividem o arquivo. Termo simples ("acai bowl") fica com o nome de antes.
- `media search` sem termo (`pnpm media search --type photo`): o aviso de `--q` obrigatório nunca aparecia e a busca seguia com termo vazio. Agora para com a dica. Funções `searchQuery` e `querySlug` em `scripts/lib/media-query.ts`, teste em `scripts/lib/media-query.test.ts`.

## 0.10.63 (2026-12-24)

- `media gen` de novo com o mesmo `--out`: a imagem era trocada, mas o `CREDITS.md` da pasta ganhava outra linha para o mesmo arquivo, com a seed e o prompt antigos ao lado dos novos. Agora a linha do arquivo é trocada, como o `media get` já faz (`withCreditLine` em `scripts/lib/credits.ts`). Teste em `scripts/lib/credits.test.ts`.

## 0.10.61 (2026-12-23)

- `brand new --from`: o nome da marca saía do `<title>` cortado no primeiro hífen ("Auto-Peças Silva | Início" virava "Auto") e com as entidades HTML cruas ("Silva &amp; Filhos"). Agora usa o `og:site_name` quando o site tem; senão o título até o primeiro `|`, `·`, `•`, `»` ou traço com espaço dos dois lados, com as entidades decodificadas. O hífen dentro do nome fica. Funções `siteNameOf` e `decodeEntities` em `scripts/lib/brand-name.ts`, testes em `scripts/lib/brand-name.test.ts` e `scripts/brand.test.ts`.

## 0.10.60 (2026-12-23)

- Locução Piper com idioma `pt` (sem região): caía na voz em inglês (`en_US-lessac-medium`) sem aviso e lia o português com sotaque americano. Agora `pt` usa a voz brasileira, como no Kokoro. Locução `pt` já gerada em inglês é reaproveitada (a chave da fala não muda): rode `pnpm video voice <job> --force`.
- Piper e Kokoro com idioma sem voz padrão (`ja`, `de` no Kokoro): continuam em inglês, mas avisam e dizem o que fazer (escolher `voice.voiceId` ou outro provedor). Tabelas e escolha em `scripts/lib/voices.ts`, teste em `scripts/lib/voices.test.ts`.

## 0.10.59 (2026-12-23)

- Locução de um job copiado e com o `slug` trocado: o `voice/<lang>/manifest.json` guardava o caminho com o slug antigo (`antigo/voice/pt-br/a.mp3`), o `video voice` pulava a cena (mesma fala, arquivo presente) e o render procurava um áudio que não existe. Agora o caminho sai do slug atual ao carregar a locução, e o `video voice` corrige o manifest quando pula a cena. Teste em `scripts/lib/resolve.test.ts`.

## 0.10.58 (2026-12-23)

- `--lang` com idioma que o job não tem (`--lang fr`) ou em outra caixa (`--lang pt-br` num job `pt-BR`) passava adiante e quebrava depois do empacotamento com erro de JavaScript (`ENOENT ... _build/fr.json`, `Cannot read properties of undefined`). Agora `pt-br` casa com `pt-BR`, e idioma fora do job para na hora com a lista dos idiomas e a dica do `translate`. Vale para `render`, `stills`, `voice`, `build`, `plan` e os outros que aceitam `--lang`. Função `matchLangs` em `scripts/lib/resolve.ts`, teste em `scripts/lib/resolve.test.ts`.

## 0.10.57 (2026-12-23)

- `brand font`: regravava a fonte só com família, arquivos e contorno, e apagava `scale` e `uppercase` da marca. Rodar o comando à mão (o que o `video new` sugere quando a fonte não baixa, ou para trocar o peso) mudava o tamanho do título e tirava a caixa alta sem aviso. Agora mantém os outros campos; o contorno antigo sai quando o novo pacote não tem um. Trocando de família com `scale` diferente de 1, avisa para conferir no still. Função `fontEntry` em `scripts/lib/fonts.ts`, teste em `scripts/lib/fonts.test.ts`.

## 0.10.56 (2026-12-23)

- `video new --format` com formato inválido (`9x16`, `21:9`) gravava o `job.json` e só depois falhava na validação; repetir com o formato certo dava "job.json já existe". Agora recusa antes de gravar e lista os formatos válidos. `--format` também aceita `9x16` como `9:16` (como no nome dos arquivos), no `new` e nos comandos que escolhem formato (`render`, `stills`). Função `parseFormats` em `scripts/lib/env.ts`, testes em `scripts/lib/env.test.ts` e `scripts/lib/darkplan.test.ts`.

## 0.10.55 (2026-12-23)

- `video qc` sem `--file`: revisava todos os mp4 da última pasta de data, inclusive a versão com defeito que um render seguinte no mesmo dia já tinha substituído (`x.mp4` ao lado de `x-v2.mp4`), e saía com erro por causa dela. Agora revisa só o mais novo de cada formato e idioma, como o `--dest` já fazia.
- `video qc`: um arquivo solto em `entregas/` (`desktop.ini`, `Thumbs.db`, notas) que ordenasse depois das datas derrubava o comando com `ENOTDIR`. Agora só contam pastas `AAAA-MM-DD`. Funções `latestMp4` e `lastDeliveryDay` em `scripts/lib/stem.ts`, testes em `scripts/lib/stem.test.ts`.

## 0.10.54 (2026-12-23)

- QC: tela preta encostada no começo ou no fim era ignorada de qualquer tamanho (a tolerância era para o fade), então um vídeo todo preto ou com os primeiros 8 s pretos passava sem problema. Agora só o preto de até 2 s nas pontas é tolerado (`EDGE_BLACK` em `scripts/lib/qc.ts`); acima disso segue a regra do meio: sem conteúdo é problema, escuro com texto é aviso. Testes em `scripts/lib/qc.test.ts`.

## 0.10.53 (2026-12-23)

- `video render --draft` em 4:5 sempre falhava no QC ("resolução 540x674, esperada 540x675"): o Remotion deixa o lado do mp4 par e 1350 pela metade dá 675. O QC passa a esperar o tamanho com a mesma conta do Remotion (`renderSide` em `scripts/lib/qc.ts`, conferida contra a função do renderer em todos os lados de 100 a 4000), e o `video qc` avulso volta a reconhecer o rascunho 4:5. Teste em `scripts/lib/qc.test.ts`.

## 0.10.52 (2026-12-23)

- Legendas: fim de frase seguido de aspas ou parêntese de fecho (`"não."`, `(quase!)`, `acabou…»`) não contava como fim de frase. A legenda queimada juntava duas frases na mesma página, o `.srt`/`.vtt` juntava na mesma deixa, e a voz sem tempos por palavra não ganhava a pausa de fim de frase na estimativa. Agora as três usam a mesma regra (`endsSentence` em `src/core/timeline.ts`), que também aceita reticências `…`. Testes em `src/core/captions.test.ts`, `srt.test.ts` e `timeline.test.ts`.

## 0.10.51 (2026-12-23)

- `.env`: espaços no fim da linha ficavam no valor (`PEXELS_API_KEY=abc   ` virava `"abc   "`), e com aspas e espaço depois (`KEY="abc"  `) a aspa final sobrava; a chave ia errada para a API e o erro aparecia como "chave inválida". Agora o valor sai sem os espaços das pontas e sem as aspas que o envolvem inteiro; aspas só de um lado ficam. Vale para os scripts em TypeScript (`parseEnv` em `scripts/lib/env.ts`) e para o `audio:search`/`audio:get` (`scripts/audio.mjs`, que tinha a mesma leitura). Teste em `scripts/lib/env.test.ts`.

## 0.10.50 (2026-12-23)

- `video dark-plan`: a tela `Às 10:30: Abertura; Almoço` de uma `list` ou linha do tempo virava o título "Às 10" com o item "30: Abertura", sem erro. Agora o título termina no primeiro `:` seguido de espaço (sem espaço, continua no primeiro `:`).
- `video dark-plan`: uma URL com vírgula na coluna `fonte` (`.../rio,sp/panorama`) era partida em duas e dava erro "fonte ... não está em Fontes dos fatos". Agora a URL fica inteira; as referências (`F1, F2`, `F1;F2`) seguem separadas. Testes em `scripts/lib/darkplan.test.ts`.

## 0.10.49 (2026-12-23)

- Legenda `.vtt`: o texto ia sem escape, então uma fala com `&` ou `<` ("P&D", "<3") gerava um WebVTT inválido (o player some com a deixa ou para de ler o arquivo) e `-->` no texto parecia uma linha de tempo. Agora `&`, `<` e `>` saem como entidades. O `.srt` continua com o texto literal. Teste em `src/core/srt.test.ts`.

## 0.10.48 (2026-12-23)

- Job cuja pasta tem o nome de uma pasta de material (`video`, `img`, `stock`, `clips`, `audio`): o caminho `video/a.mp4` no job não ganhava o prefixo do slug porque já começava com `video/`, o `check` passava e a composição procurava o arquivo em `<job>/a.mp4` (mídia ausente no render). Agora todo caminho que existe na pasta do job ganha o prefixo. Teste em `scripts/lib/workspace.test.ts`.

## 0.10.47 (2026-12-23)

- `video check`: o aviso de tradução só contava chaves vazias que já estavam no `i18n/<lang>.json`; uma cena ou um campo criados depois do `translate` saíam no idioma original sem aviso. Agora conta os textos do job sem tradução (ausentes ou vazios) e lista as chaves; chave velha de cena que não existe mais não conta.
- `video check`: `music.mode: "file"` sem `music.file` passava sem erro e o vídeo saía sem trilha. Agora é erro.
- Testes em `scripts/lib/check.test.ts`.

## 0.10.46 (2026-12-23)

- `media get`: o crédito em `credits.json` e `CREDITS.md` levava o caminho absoluto do arquivo (`C:\Users\...\clientes\...\stock\foto.jpg`), e esse `CREDITS.md` vai para o `CREDITOS.md` entregue ao cliente. Agora leva só o nome do arquivo, como o `audio:get` já fazia; baixar de novo o mesmo nome troca a entrada do `credits.json` e a linha do `CREDITS.md` em vez de acumular o autor antigo. Créditos já gravados não mudam: confira o `stock/CREDITS.md` de jobs antigos antes de entregar. Teste em `scripts/lib/credits.test.ts`.

## 0.10.45 (2026-12-23)

- `video scene --faster` em cena com `duration` e locução gerada: a duração descia até 0,5 s, abaixo da fala, e a voz invadia a cena seguinte (duas falas ao mesmo tempo, legendas sobrepostas), sem aviso. Agora para no tempo da fala (entrada, fala e respiro, a mesma conta do plano, `speechSeconds` em `src/core/timeline.ts`) e diz quanto a fala dura (a mais longa entre os idiomas do job, porque a `duration` vale para todos). Pôr à mão uma `duration` menor que a fala (`video scene <job> <n> duration=3`) grava, mas avisa. Testes em `scripts/lib/scene-edit.test.ts` e `src/core/timeline.test.ts`.

## 0.10.44 (2026-12-23)

- Render: o mp4, a thumb e as legendas de uma rodada saem com o mesmo nome base. Antes cada arquivo escolhia o próprio sufixo: renderizar sem legenda e depois com legenda no mesmo dia dava `x-v2.mp4` ao lado de `x.srt` (a legenda nova pareada com o mp4 antigo, e o v2 sem legenda). Agora, se qualquer arquivo da entrega já existe, todos ganham o mesmo `-vN`. A thumb de uma segunda rodada passa de `x-thumb-v2.png` para `x-v2-thumb.png`. Teste em `scripts/lib/stem.test.ts`.

## 0.10.43 (2026-12-23)

- `PUBLICAR.md`: com trilha gerada e efeitos desligados (`sfx.enabled: false`), a descrição dizia "Trilha e efeitos sonoros produzidos por código". Agora diz só "Trilha produzida por código" (pt, en, es). Teste em `scripts/lib/publish.test.ts`.

## 0.10.42 (2026-12-23)

- Destaque `[colchetes]` (títulos, kinetic, texto 3D): texto colado antes ou depois do destaque virava palavra solta. `O "[melhor]" preço` saía com aspas sozinhas e `[vende]u` saía "vende u". Agora o texto colado fica na mesma palavra, que sai toda destacada (como já acontecia com a pontuação depois do destaque). Colchetes vazios ou com espaços sobrando não geram mais palavras vazias, e a cena `kinetic` sem nenhuma palavra mostra só o fundo em vez de quebrar o render. Teste em `src/core/kinetic.test.ts`.

## 0.10.41 (2026-12-23)

- `video dark-plan`: na coluna `tela`, um endereço (`Acesse https://marca.com.br`) era partido no `//` como se fosse o separador "título // texto", e a cena saía com título "Acesse https:" e texto "marca.com.br", sem aviso. O `//` logo depois de ":" não separa mais. Teste em `scripts/lib/darkplan.test.ts`.

## 0.10.40 (2026-12-23)

- QC: tempos do ffmpeg em notação científica (`silence_start: 2.08333e-05`, como o ffmpeg 6.1 escreve perto de 0) eram lidos como `2.08333` s. Um silêncio desde o início do vídeo parecia mais curto e podia não gerar aviso. Vale para silêncio, tela preta e imagem parada. Teste em `scripts/lib/qc.test.ts`.

## 0.10.39 (2026-12-23)

- Legenda `.vtt`: um bloco cujo texto era só um número (ex.: "42", um ano dito sozinho depois de pausa) sumia do arquivo, porque a numeração do SRT era tirada por regex e levava a linha junto. O VTT agora é montado direto dos blocos, como o SRT. Teste em `src/core/srt.test.ts`.

## 0.10.38 (2026-12-23)

- `video render --dest <pasta>`: grava direto na pasta dada, sem a subpasta com a data (sem `--dest`, segue `<job>/entregas/<data>/`). Como a pasta pode ser de vários jobs, o slug entra no nome dos `.md`: `CREDITOS-<slug>.md`, `PUBLICAR-<slug>.md` (e `PUBLICAR-<slug>-en.md`); antes dois jobs com o mesmo `--dest` no mesmo dia sobrescreviam o CREDITOS e o PUBLICAR um do outro. O mp4, a thumb e as legendas já levavam o slug e não sobrescrevem (ganham sufixo). `video qc <job> --dest <pasta>` revisa os mp4 deste job nessa pasta (antes só olhava `entregas/`). O PUBLICAR só manda conferir o CREDITOS quando esta rodada tem crédito (um arquivo antigo que sobrou na pasta não conta). Testes em `scripts/lib/publish.test.ts` e no ponta a ponta (`scripts/e2e.test.ts`).

## 0.10.37 (2026-12-23)

- `brand new` sem `--name`: em `<cliente>/videos` o nome e o slug vêm da pasta do cliente (antes a marca saía chamada "videos"). Se a pasta de cima também não diz o cliente (`clientes/videos`, `Desktop/videos`, a pasta do usuário, raiz) e não há `--from`, para e pede `--name`, sem gravar nada; com `--from`, nome e slug saem do título do site. Com só `--name`, o slug sai dele (antes vinha da pasta); com só `--slug`, o nome segue a pasta; o slug tira acentos (`Açaí do Zé` vira `acai-do-ze`). Com `--from`, o nome continua vindo do título do site e o slug, da pasta do cliente. Marcas já criadas como "videos" não mudam. Testes em `scripts/lib/brand-name.test.ts` e `scripts/brand.test.ts`.

## 0.10.36 (2026-12-23)

- CLI: opções também no formato `--chave=valor` (`--format=9:16`, `--lang=en`, `--dest=C:\pasta`). Antes viravam uma flag chamada `format=9:16` e eram ignoradas sem aviso (o render saía no formato padrão). `--flag=true` liga e `--flag=false` desliga. Teste em `scripts/lib/env.test.ts`.

## 0.10.35 (2026-12-23)

- i18n: `prefix` e `suffix` da cena `chart` entram nas traduções (`<id>.prefix`, `<id>.suffix`), como já acontecia por item na `stats`; antes um gráfico em "R$" ou " mil" ficava assim no vídeo em inglês.
- i18n: cena com ponto no id (ex.: `cap.1`) recebia a tradução em lugar nenhum (a chave era cortada no primeiro ponto) e o texto saía no idioma original sem aviso. Agora a chave vai para o id mais longo que a prefixa (`sceneIdOf`). Testes em `scripts/lib/resolve.test.ts`.

## 0.10.34 (2026-12-23)

- Cena `dark3d`, campo `text3d`: o `title` sai em letras 3D extrudadas na fonte do heading da marca, dentro da cena three (mesmo canvas, sem contexto WebGL novo). Frente sem luz, sem névoa e sem tone mapping (cor exata do texto; `[colchetes]` na cor de destaque); lateral escura que pega a luz da cena; entra vindo de trás e balança pouco. Mesmo tamanho, largura e vão entre palavras do título 2D (o 2D ainda aperta as letras em 0,015 em, então perto do limite a quebra pode sair diferente); sobretítulo e texto ficam 2D acima e abaixo do bloco. Contorno lido no navegador pelo `opentype.js` (o render espera a leitura e só então monta o canvas 3D: o canvas só redesenha quando o quadro muda, e um título que chegasse depois sumiria; conferido com 2,5 s de atraso artificial) 2.0.2 (dependência nova, MIT, sem vulnerabilidade no audit) a partir de um `.woff` (o `opentype.js` não lê woff2): `fonts.heading.outlines` na marca, gravado por `pnpm brand font <pasta> heading` (copia o .woff do peso mais forte do @fontsource). Sem esse arquivo, com glifo fora da fonte ou sem `title`, o título sai 2D e o `video check` avisa (confere também os títulos traduzidos). A marca neutra do motor ganha o contorno da Inter 800 (`public/fonts/Inter-800.woff`, copiado no postinstall). Contas em `src/core/text3d.ts` (quebra, centralização, furos das letras pela regra nonzero do three, escala px para mundo), com teste sobre a Inter real. Render de rascunho de um job de 10 s em 9:16 levou o mesmo tempo com e sem `text3d`. Brilho real (EffectComposer) fica para depois.

## 0.10.33 (2026-12-23)

- Cena `stats` com um item só vira número herói, em qualquer marca e formato: base 240 (16:9) e 220 (9:16), ainda limitada pela largura (`statBase` em `src/core/fit.ts`, com teste), traço e rótulo maiores. Grades de 2 ou mais itens não mudam. Muda o visual de jobs existentes com stats de um item.
- QC: o aviso "quadro escuro e quase vazio" diz em qual cena cai (número como na folha de contato, id e tipo, pela cena no meio do trecho) e sugere título ou fundo com mídia. Decisão do backlog: o aviso fica (o quadro escuro com um número pequeno está mesmo vazio); um número curto como "7" sobre fundo noir ainda pode avisar, e isso é esperado.

## 0.10.32 (2026-12-23)

- Comando `video scene <pasta> <n|id> [campo=valor ...] [--slower|--faster]`: ajusta uma cena sem abrir o JSON. Cena pelo número (como na folha de contato e no `video plan`) ou pelo id; valor em JSON quando dá, senão texto; `campo=null` apaga; troca de `type` confere os campos do tipo novo; campo que não existe no tipo é recusado (o schema o descartaria sem avisar); `id` não se troca. `--slower` soma `pause` (ou `duration`, quando a cena tem) de 0,5 em 0,5 até o corte ganhar um tempo da música; `--faster` tira, e sem pausa nem duração pede fala mais curta. Não mexe em `speed` nem em `pace`. Valida o job inteiro antes de gravar, grava o JSON cru (sem os padrões do schema) e mostra o que mudou com o tempo da cena antes e depois. A skill `reel:dark` usa o comando nos ajustes da revisão 2.

## 0.10.31 (2026-12-23)

- Vídeo longo 16:9 com capítulos. Campo `chapter` em qualquer cena marca o início de um capítulo (traduzível em `<id>.chapter`). No `PUBLICAR.md` de entrega com 16:9, a descrição ganha as marcações de tempo dos capítulos no formato do YouTube (0:00 primeiro, com "Abertura" se o vídeo não começa num capítulo), tiradas de onde cada cena assenta no plano; pendência quando há menos de 3 capítulos ou algum com menos de 10 s (mínimos do YouTube). `video check` avisa capítulo num job sem 16:9. `dark-plan` ganhou o tipo `capitulo` (cena `dark3d` `vazio` com "Capítulo N", título e `chapter`; fica fora da escolha da virada). A skill `reel:dark` aceita o longo, com o esqueleto de capítulos aprovado antes do texto completo.

## 0.10.30 (2026-12-23)

- Comando `video dark-plan <pasta> [--force]`: lê a tabela `| id | cena | fala | tela | fonte |` do `roteiro.md` e troca as cenas de exemplo do `video new` pelas do roteiro, com as fontes (`- F1: ... https://...`) em `publish.sources`. Tipos `dark3d [env]` (sem env: `vazio` se abrir o vídeo, depois rodízio entre corredor, poeira, monolitos e planeta sem repetir a cena 3D vizinha), `statement`, `kinetic`, `list` (`Título: a; b`), `stats` (`1000 m = rótulo`, decimal com vírgula, ponto de milhar recusado), `cta` (`Título // subtítulo`) e `dark3d linha-do-tempo` (`Título: 1914; *1960`). Semente pelo id; a penúltima cena de conteúdo ganha `push` e `zoomblur` (virada). Erro sai com a linha do roteiro e nada é gravado (o job inteiro é validado antes); qualquer edição nas cenas de exemplo pede `--force`. Fontes em lista com `-`, `*` ou numerada, com link Markdown ou URL solta. Skill `reel:dark` passa a escrever a tabela nesse formato e a chamar o comando. Testes em `scripts/lib/darkplan.test.ts` (leitura, cada tipo, erros e o comando numa pasta temporária).

## 0.10.29 (2026-12-23)

- CI: limite de 30 min no job e de 8 min na instalação do ffmpeg, com novas tentativas e tempo limite por pedido no `apt-get` e sem pacotes recomendados. Uma execução do PR #28 ficou 20 min parada no `apt-get` (o padrão do GitHub é 6 h); agora um travamento falha rápido e dá para repetir.

## 0.10.28 (2026-12-23)

- Cena `dark3d`, ambiente novo `linha-do-tempo`: trilho de luz em diagonal (entra no fundo à direita) abaixo do texto, um marco por item (coluna fina e nó); a câmera sai do marco anterior e para no marco em foco, que acende com brilho. Os já passados ficam meio acesos, os seguintes apagados. Campos `marks` ([{ `label` }], 1 a 24; sem eles, 5 marcos sem rótulo), `focusIndex` (padrão o último) e `spacing` (padrão 3); `speed` regula a chegada (2,5 s no padrão). Rótulos em 2D na fonte do corpo, posicionados pela projeção do ponto 3D, entram no tempo de leitura e no i18n (`<id>.marks.N.label`). Rótulo perto da borda esmaece em vez de aparecer cortado. `video check` avisa linha sem marcos e foco fora da lista. Conta em `timelineCursor`, `timelinePoint` e `projectPoint` (`src/core/dark3d.ts`), com teste.

## 0.10.27 (2026-12-23)

- Receitas novas do modo dark. Estilo `dark/brasa` (preto quente #0b0605, âmbar e vermelho queimado, gradiente escuro, câmera `in` (aproximação lenta), fade alternando com leak, IBM Plex Serif, trilha `calm` (pad e piano) a 72 BPM, look `warm`) e `dark/neon-vazio` (#05030a, magenta e violeta, grade no chão, órbita, glitch, Space Grotesk com Space Mono, trilha `tech` a 84 BPM, look `film`); as duas com legenda em placa (`box`). Narração `dark/misterio` (Kokoro `pm_santa`, frases curtas com uma longa, revelação no último terço, `pause`) e `dark/explicacao` (Kokoro `pf_dora`, problema, causa, consequência, uma analogia por conceito). Licenças das fontes (OFL-1.1, conferidas no pacote do @fontsource 5.3.1) e das vozes no `recipe.json`. Teste cobre as 9 combinações estilo + narração: job e marca passam no schema, texto, destaque e apagado com contraste 4,5 sobre `bg` e `bg2`, cada fonte e voz tem licença, e clima, câmera e transições existem no motor (o schema aceita qualquer texto em `mood` e em `motion.transitions`).

## 0.10.26 (2026-12-23)

- Transição `glitch`: fora da transição a cena aparece uma vez só. O `TransitionSeries` mantém a apresentação montada a cena inteira (progresso 1 depois da entrada, 0 antes da saída), e o glitch desenhava as 7 fatias o tempo todo: sete cópias da cena em cada quadro (49 numa cena com glitch na entrada e na saída). Numa cena 3D (`dark3d`, `object3d`) isso esgotava os contextos WebGL e o quadro saía branco. Agora as fatias só existem enquanto a transição corre e no lado visível; fora dela e no lado ainda escondido, uma cópia, com a mesma chave da primeira fatia (a cena não remonta nas bordas da transição). Teste em `src/core/transitions.test.ts` cobre todas as apresentações próprias do motor.

## 0.10.25 (2026-12-23)

- Cena `dark3d`, ambiente novo `monolitos`: duas fileiras de blocos escuros (um corredor no meio) sobre piso refletivo, com um filete de luz na aresta que dá para o corredor e um brilho no fundo. Os blocos andam para a câmera (`speed`) e dão a volta um a um, longe (o caminho tem no mínimo 36 de profundidade: com poucos blocos ou `spacing` curto as fileiras se espalham), e sobem do chão logo depois da volta, para ela não aparecer mesmo com névoa fraca. Campos `count` (1 a 200), `heightRange`, `spacing` e `emissiveEdge`. Usa as luzes de sempre (ambiente e 2 pontuais). Conta em `monolithLayout` e `monolithZ` (`src/core/dark3d.ts`), com teste.

## 0.10.24 (2026-12-23)

- Cena `dark3d`, ambiente novo `planeta`: esfera com superfície gerada por semente (faixas e ruído, escura), luz de lado, halo de atmosfera (fresnel aditivo pela direção de vista, colado no limbo e mais forte do lado da luz), até 4 luas em órbita inclinada e estrelas paradas. Campos `radius` (até 4; raio maior afasta o planeta para o halo e as órbitas não chegarem na câmera), `atmosphereColor`, `rim`, `rotation`, `moons` (e `count` para as estrelas). Duas luzes só (ambiente e direcional). Em 9:16 o planeta fica 20% menor. Tudo pelo quadro e pela semente, sem relógio. Conta em `planetSurface` e `moonPositions` (`src/core/dark3d.ts`), com teste.

## 0.10.23 (2026-12-23)

- Campo `pause` por cena (0 a 10 s): pausa dramática depois da locução ou da leitura, somada por último ao tempo da cena (depois dos pisos da fala e do vídeo com áudio) e arredondada em tempos. A locução não atrasa e legendas não mudam. Com `duration`, é ignorada e o `video check` avisa; em vídeo com áudio próprio, o check lembra que a pausa estende o clipe. Velocidade para vozes pagas segue no backlog (depende de conta). Testes em `timeline.test.ts` e `check.test.ts`.

## 0.10.22 (2026-12-23)

- `PUBLICAR.md` na entrega: campo novo `publish` no job (`title`, `description`, `sources`, `hashtags`). Com ele, ou com `recipe.json`, o `render` grava um `PUBLICAR.md` por idioma (`PUBLICAR-en.md`...), com os formatos da rodada juntos: título, descrição pronta para colar (aviso de voz sintética quando há locução, fontes, crédito da trilha em arquivo, trilha e efeitos próprios), hashtags normalizadas e checklist genérico das plataformas do formato. O que falta vai num bloco "Pendências" no topo (nunca dentro da descrição) e o `video check` avisa; fontes só são exigidas em job de receita. Título, descrição e hashtags entram no i18n. As fontes vão também para o `CREDITOS.md`, que o render regrava. A skill `reel:dark` passa a preencher `publish` em vez de escrever o arquivo. Doc da `dark3d` atualizada (a poeira dá a volta desde 0.10.17). Código em `scripts/lib/publish.ts`, com teste.

## 0.10.21 (2026-12-23)

- CI: instala Python 3.12 com numpy e scipy, para os testes da trilha gerada (`scripts/music.test.ts`) rodarem em vez de serem pulados.

## 0.10.20 (2026-12-23)

- Trilha gerada: cada clima tem 3 padrões (progressão de acordes, tom, ritmo do chimbal, do bumbo ou do ukulele, ordem do arpejo e instrumento da melodia; no `drone`, nota do sub e pulso). O padrão e a melodia saem de `music.seed` (novo, opcional; sem ele, do hash do `slug`; `0` = o padrão de antes). Como a semente entra no brief, a trilha de um job existente é regerada no próximo build e pode mudar. Correção junto: fora do `drone`, a trilha não era reproduzível (a semente usava `hash()` do Python, que muda a cada processo); agora todos os climas usam CRC32. Medição em `scripts/lib/music-compare.py` (correlação de espectrograma e perfil de notas), com teste.

## 0.10.19 (2026-12-23)

- Efeitos: o pack padrão `public/_lib/sfx` ganha 3 variações por nome (`<nome>.2.mp3` e `<nome>.3.mp3`, mesmo pico e duração, outro ruído e outra afinação; os 13 arquivos base não mudam). O plano escolhe a variação de cada efeito por cena com `sfx.seed` (novo, opcional; sem ele a semente sai do `slug`, então re-renderizar um vídeo já entregue pode trocar os efeitos; `sfx.seed: 0` volta a usar só os arquivos base). Pack próprio e o `sfx` de uma cena tocam o nome literal. `scripts/sfx.py` não regrava arquivo que já existe (`--force` regrava). Conta em `pickSfxFiles` (`src/core/timeline.ts`), com teste.

## 0.10.18 (2026-12-23)

- QC: trecho escuro com conteúdo (texto, logo) que cabe na entrada de uma cena (da transição até 1,2 s depois do pouso) não vira mais o aviso "quadro escuro e quase vazio". Era o falso positivo de texto entrando depois de um fade pelo fundo escuro; reproduzido num job da receita `dark/noir-frio` (dois avisos em 10,0 s e 17,5 s, que somem). Tela preta de verdade (sem conteúdo) continua problema em qualquer ponto. Janelas em `entranceWindows` (`scripts/lib/qc.ts`), com teste.

## 0.10.17 (2026-12-23)

- Cena `dark3d`: a poeira dá a volta. Antes o grupo de partículas andava inteiro e saía da tela (corredor em uns 17 s, poeira em uns 30 s), deixando a cena vazia. Agora cada ponto é deslocado dentro da caixa de origem e volta pelo outro lado, com alfa por vértice que apaga o ponto perto das faces dos eixos que andam, para a volta não aparecer como salto. A oscilação lateral segue sem volta. No começo da cena as posições são as mesmas; o brilho médio cai menos de 10% (pontos perto das faces). Conta em `wrapParticles` (`src/core/dark3d.ts`), com teste.

## 0.10.16 (2026-12-23)

- CREDITOS.md da entrega com a base da receita: quando o job tem `recipe.json` (`video new --recipe`), o render abre o arquivo com as licenças da receita (fonte, motor de voz, voz), a trilha gerada pelo motor (com o mood) e o pack de efeitos do motor (licenças de voz só quando o job fala com o mesmo motor e a mesma voz da receita). Antes a skill `reel:dark` escrevia isso à mão. Sem `recipe.json`, nada muda.

## 0.10.15 (2026-12-23)

- `audio:search --type sfx`: o Openverse não recebe mais `category=sound_effect`, que devolvia sempre zero resultados (conferido na API: "whoosh" com a categoria dá 0, sem ela dá efeitos CC0). Busca e consulta dos detalhes (antes do download) ganham uma nova tentativa em 429/503 com o `Retry-After`; se o limite persistir, o erro diz o que fazer (esperar ou usar Freesound com `FREESOUND_TOKEN`), sem mostrar o token. Testes em `scripts/audio.test.ts`.

## 0.10.14 (2026-12-23)

- Cena `stats`: número longo (ex.: "R$ 1.250.000") encolhe para caber numa linha da coluna em vez de quebrar ou invadir a vizinha, com um tamanho só para todos os números da cena (grade alinhada). Rótulos maiores em 9:16 (38 para 44). Conferida em 9:16: já ficava centralizada, então a dívida "pequena e colada no topo" sai do backlog. Conta em `statValueSize` (`src/core/fit.ts`), com teste.

## 0.10.13 (2026-12-23)

- Fundos `mesh` e `aurora` sem `colors`: cor da paleta que derrubaria o contraste é aproximada do `bg` da marca até o texto ter 4,5:1 e o destaque 3:1 (título grande), ignorando a tinta que já fica abaixo do mínimo sobre o próprio `bg` (e o destaque no estilo `marker`), para o fundo não achatar no `bg`. Cor que já contrasta não muda. `video check` avisa cores de fundo passadas no job (mesh, aurora, solid, gradient) e `bg2` da marca abaixo de 4,5 com o texto. Conta em `calmFor` (`src/core/color.ts`), com teste.

## 0.10.12 (2026-12-23)

- Cena `list` em 9:16: bloco centralizado, título maior e centralizado, itens que crescem até a largura útil pela linha mais longa (46 a 84 px de design) e encolhem quando muitos itens não cabem na altura útil real (margens, legendas queimadas e `job.safe`; em 4:5 o título também diminui). Campo novo `scale` (0,5 a 2) multiplica título e itens, em qualquer formato. 16:9 sem `scale` fica igual. Conta em `src/core/fit.ts`, com teste.

## 0.10.11 (2026-12-23)

- `video stills`: a cena `kinetic` no estilo `pop` (uma palavra por vez) vira uma grade com um quadro real por palavra, no fim de cada uma, em vez de um quadro com só a última. Avisa palavra que entraria depois do fim da cena. O tempo das palavras saiu para `src/core/kinetic.ts` (puro, com teste), usado pela cena e pelo comando. Com `--at`, segue o quadro único de antes. O vídeo não muda.

## 0.10.10 (2026-12-23)

- Cena `cta`: o botão não passa mais da zona segura lateral. Texto longo quebra em linhas equilibradas, centralizado, e o botão fica dentro da largura útil mesmo com o pulso; o ícone do WhatsApp não encolhe. Botão curto e o 16:9 ficam como antes.

## 0.10.9 (2026-12-23)

- `brand new --from <site>`: com 429 ou 503 o site ganha uma nova tentativa, esperando o `Retry-After` (até 15 s); se continuar falhando (ou estourar o tempo), o comando não para: grava o brand.json padrão e avisa o que fazer (preencher à mão ou rodar de novo com `--force`). Com `--force` sobre uma marca existente, nada é sobrescrito. 404, DNS e endereço sem `http(s)://` param com erro claro. CSS e logo do site também passam pelo mesmo fetch (CSS sem esperar). Novo `scripts/lib/http.ts` com testes, e teste do comando contra um servidor local.

## 0.10.8 (2026-12-23)

- `brand font` no Windows: o `.tgz` do @fontsource é extraído com o `tar` rodando dentro da pasta temporária e só com o nome do arquivo. O tar do Git Bash lia `C:\...` como host remoto ("Cannot connect to C"); assim funciona com ele e com o do Windows, sem depender de qual vem primeiro no PATH.

## 0.10.7 (2026-12-23)

- Trilha em arquivo (`music.mode: file`) com crédito na entrega: campo novo `music.credit`, que abre o CREDITOS.md, e o CREDITS.md da pasta da trilha entra mesmo fora de `audio/` e `stock/`. O `video check` avisa quando a trilha em arquivo não tem crédito em lugar nenhum (CC BY exige). Montagem do CREDITOS.md extraída para `scripts/lib/credits.ts`, com testes.

## 0.10.6 (2026-12-23)

- `video check`: com um `sfx.pack` próprio, lista os efeitos que o plano usa (transições, itens, CTA, riser do fecho) e faltam no pack, em todos os formatos do job. Antes o render falhava ou ficava mudo nesses pontos.

## 0.10.5 (2026-12-23)

- Dependências transitivas do Remotion atualizadas via `overrides` no `pnpm-workspace.yaml`: `cross-spawn` para 7.1.1 ou mais nova, `ws` para 8.23 ou mais nova, `terser` para 5.51.3 ou mais nova, `semver` para 6.3.2 e 7.8.6 ou mais novas e `postcss-selector-parser` para 7.1.8 ou mais nova. `pnpm audit --prod` volta a ficar limpo (com o Remotion 4.0.548 ele acusava 8 alertas, 1 crítico).

## 0.10.4 (2026-12-23)

- CI: `actions/checkout`, `actions/setup-node` e `pnpm/action-setup` na v5, que rodam em Node 24. O GitHub avisava que as v4 (Node 20) estão obsoletas e já eram forçadas a rodar em Node 24.

## 0.10.3 (2026-12-02)

- Remotion 4.0.534 para 4.0.548 (todos os `@remotion/*` na mesma versão). O `zod` continua numa cópia só, em 4.6.7, e o `pnpm audit --prod` segue limpo. Conferido com typecheck, testes com o ponta a ponta de render e o still da composição padrão.

## 0.10.2 (2026-11-15)

- Dependências: `zod` 4.5.4 para 4.6.7 (a mesma versão usada pelo Remotion 4.0.543) e `fast-uri` 3.1.8 para 3.1.9 ou mais nova, via `overrides` no `pnpm-workspace.yaml`. `pnpm audit --prod` volta a ficar limpo.

## 0.10.1 (2026-11-09)

- No Windows, os processos que o motor abre (pnpm na preparação do plugin, ffmpeg, ffprobe, Python) rodam escondidos (`windowsHide`): sem janelas de terminal piscando quando o Claude Code está aberto pelo app.

## 0.10.0 (2026-11-08)

Dark mode, slice 1: a 9:16 short from one theme, with one recipe and three environments.

- New `dark3d` scene (Three.js, deterministic, seeded) with three environments: `corredor` (corridor), `poeira` (dust) and `vazio` (void). Text is always 2D on top; fake glow by additive sprites.
- Recipes `dark/noir-frio` and `dark/curiosidades`: style and narration defaults applied to the job. `pnpm video new <dir> --recipe dark/noir-frio+curiosidades` loads them (the client brand shrinks to cta/logo) and `pnpm video recipes` lists them. The narration recipe defaults to the Kokoro voice (`pm_alex`, pt-BR); licenses are kept in `recipe.json`.
- Barlow Condensed for the noir-frio look, fetched through `@fontsource`.
- Music mood `drone` in the generator (low, slow, around 60 bpm).
- Skill `reel:dark`: asks the questions, writes `roteiro.md`, stops for review and builds `job.json` by hand.

## 0.9.1 (2026-11-08)

- Pastas novas da empresa nos exemplos e na documentação: os vídeos de um cliente moram em `C:\Users\marcu\MARCUSWD\clientes\<cliente>\videos` e o motor em `projetos\mwd-ai-video`. Na primeira instalação, o plugin também aproveita o `.env` dessa pasta nova.

## 0.9.0 (2026-11-07)

- Catálogo de referências por segmento para pequenas e médias empresas: `pnpm video modelos` lista e `pnpm video new <pasta> --brand <marca> --modelo <id>` cria o job a partir do roteiro (loja, restaurante, imovel, servico, lancamento), com ritmo, trilha e formatos do segmento, e diz o material a pedir ao cliente. Os modelos moram em `src/template/modelos.ts` e um teste garante que cada um vira um job válido terminando na chamada.

## 0.8.1 (2026-11-01)

Correções vindas do primeiro vídeo completo renderizado com a 0.8.0.

- O render normaliza o áudio da entrega para -15 LUFS e pico de -1,5 dBTP (ffmpeg loudnorm em duas passadas, linear quando possível, vídeo copiado sem recodificar). Antes a mixagem de trilha e locução saía perto de -19 LUFS e o QC reclamava.
- QC: trecho que o `blackdetect` acusa como preto, mas tem texto ou logo claro (brilho máximo de um quadro do meio, via `signalstats`), deixa de ser problema e vira aviso de "quadro escuro e quase vazio". Marcas de fundo escuro não travam mais a entrega por alarme falso.
- `schemas/job.schema.json` e `schemas/brand.schema.json` regenerados: a 0.8.0 subiu sem as cenas e campos novos (`grade` da marca, `chart`, `kinetic`, `lottie`, `object3d`, `map` e as transições novas). Um teste agora falha se os schemas ficarem para trás do zod.

## 0.8.0 (2026-11-01)

Melhorias a partir da pesquisa de ferramentas parecidas (OpenMontage, claude-code-video-toolkit, APIs de vídeo por JSON e geradores por IA), todas sem custo.

- Cenas novas: `chart` (barra, coluna, linha, rosca, com contagem), `kinetic` (tipografia cinética no tempo da música: pop, stack, slide), `lottie` (animações do LottieFiles), `object3d` (cartão, celular ou caixa com a imagem como textura, ou o logo SVG extrudado, com Three.js) e `map` (MapLibre + OpenFreeMap, sem chave, com marcadores e rota animada).
- Transições novas: `rgb`, `zoomblur`, `pixelate`, `clock`, `checker`; câmera `whip` com motion blur de verdade (`@remotion/motion-blur`).
- Look de cor por marca (`brand.grade`: warm, cool, teal-orange, film, mono ou um `.cube` próprio), gerado por código e aplicado pelo ffmpeg no render, na thumb e nos stills.
- `pnpm media gen`: imagens por IA grátis (FLUX schnell no Cloudflare Workers AI, ~170/dia, uso comercial), com a paleta da marca no prompt, nunca pessoas, variações com folha para escolher e registro em CREDITS.md. Chaves `CF_ACCOUNT_ID` e `CF_API_TOKEN` (também nas opções do plugin).
- QC automático no fim do render e `pnpm video qc`: resolução, duração, áudio, tela preta, imagem parada, silêncio e loudness (com trilha ou locução), quatro quadros numa folha; problema faz o render sair com erro.
- `check` avisa cara de slideshow (3+ cenas seguidas só de texto, ou pouco visual) e confere o `.json` do Lottie, a imagem do 3D e o `.cube` da marca.
- Locução local `kokoro` (kokoro-onnx, CPU, modelo de ~120 MB baixado na 1ª vez): pt-BR pf_dora, pm_alex, pm_santa; `doctor` confere.
- WebGL nos stills e no render: GPU (`angle`) no Windows e Mac, software (`swangle`) no Linux; `REEL_GL` troca.
- O worker do MapLibre vai no bundle (copiado no `postinstall` para `public/vendor`), sem depender de CDN.

## 0.7.0 (2026-11-01)

- O repositório é um plugin do Claude Code: `claude plugin marketplace add marcuswd/reel` e `claude plugin install reel@reel`; atualiza com `claude plugin marketplace update reel` e `claude plugin update reel@reel`.
- Skill `/reel:video`: fluxo completo de um vídeo (preparar o motor, briefing, material, marca, job, check, stills, render, QC, entrega), com a referência do job em `skills/video/referencia.md`. As 12 skills oficiais do Remotion vão junto (`reel:remotion-*`).
- `scripts/plugin/setup.mjs` prepara o motor em `${CLAUDE_PLUGIN_DATA}/motor`, que sobrevive às atualizações: copia o código quando a versão muda, roda `pnpm install` só quando dependências ou lock mudam (senão refaz só o `postinstall`), trava contra duas preparações ao mesmo tempo e ignora `--data` vazio ou não substituído (nunca usa a pasta atual). Roda em segundo plano no `SessionStart` e como passo 0 da skill.
- Chaves de API como opções do plugin (pedidas ao habilitar; sensíveis no cofre de credenciais), gravadas no `.env` do motor; na 1ª preparação, o `.env` de `C:\sites\remotion-base` (ou `REEL_DIR`) é aproveitado.
- O fluxo e a referência de uso saem do `CLAUDE.md` (que fica para quem desenvolve o motor) e passam a morar na skill. Ícone do plugin.

## 0.6.1 (2026-10-31)

- Caminhos passados pelo usuário (pasta do job, `brand new|font|show`, `--dest`, `transcribe`, `media get --out`, `audio:get --out`) são resolvidos a partir da pasta de onde o comando foi chamado. Assim a skill roda `pnpm --dir <motor> video stills ./videos/promo` de dentro do projeto do cliente (o pnpm muda para a pasta do motor, mas guarda a original em `INIT_CWD`).
- README: instalação e atualização do motor e uso a partir do projeto do cliente.

## 0.6.0 (2026-10-31)

- `pnpm video check <pasta>`: valida job e marca sem renderizar. Erros (saída 1): campo inválido do schema com o caminho exato, id de cena repetido, arquivo de mídia, legenda (por idioma), música, efeito ou fonte/logo da marca que não existe. Avisos: tradução ausente ou incompleta, locução faltando.
- `stills` e `render` rodam o check antes e param com a lista de erros, em vez de falhar no meio do render.
- `scripts/lib/check.ts` é puro (disco injetado) e tem testes; o ponta a ponta também roda o check.

## 0.5.0 (2026-10-31)

- Tudo de um vídeo mora na pasta do cliente. Todo comando recebe a pasta do job: `pnpm video new|build|voice|music|translate|plan|stills|render|studio <pasta>`. Lá ficam `job.json`, `i18n/`, material, locução, trilha, `_build/`, `out/` (stills e folhas) e `entregas/<data>/` (ou `--dest`). Nada é gravado no repositório.
- Marca: `brand.json` na pasta do job, na de cima (compartilhada pelos vídeos do cliente) ou em `../brands/<nome>.json`; ou `"brand": "caminho/brand.json"`. Fontes e logo ficam ao lado dela. `pnpm brand new|font|show <pasta>`.
- Caminhos de mídia no job e na marca são relativos às suas pastas (`img/foto.jpg`, `fonts/x.woff2`); `scripts/lib/workspace.ts` os traduz para a `public` do bundle. No render o material é copiado só para o bundle temporário (da pasta da marca, só os arquivos que o `brand.json` usa); no Studio entra por junction, sem cópia e sem exigir admin no Windows.
- `pnpm video studio <pasta>` abre o job no Studio e, ao fechar, esvazia de novo o `src/jobs.generated.ts`.
- `pnpm video new` não gera a trilha (sai no build/render, com as cenas de verdade).
- Saem `EXPORT_DIR`, `scripts/export.mjs` e `pnpm export`: a entrega já sai na pasta do job.
- Testes da pasta do job e teste de ponta a ponta (`REEL_E2E=1`, ligado no CI): pasta temporária de cliente → new, stills e render, conferindo que o repositório não muda.

## 0.4.0 (2026-10-31)

- O repositório passa a levar só o motor. Saem todas as marcas (`brands/*.json`), todos os jobs (`jobs/*`, inclusive os exemplos `demo-30s` e `showcase`) e o material versionado (`public/brands/marcuswd`, `public/demo-30s`, `public/showcase`). O `.gitignore` exclui `jobs/`, `brands/` e `public/*` (menos `_lib`).
- A composição padrão do Studio (`src/template/demo.ts`) usa uma marca neutra embutida em vez da marca MARCUSWD.
- `pnpm video new` exige `--brand`.
- CI: typecheck e testes (sem build de exemplos).
- Documentação: entrega na pasta do cliente com `render --dest`; verificação visual do motor pelo still da composição padrão.

## 0.3.0 (2026-10-31)

- Legenda queimada só quando acrescenta: a legenda da locução não é queimada nas cenas em que 60% ou mais das palavras faladas já estão escritas na tela (`captions.whenOnScreen`, padrão `"hide"`; `"show"` volta ao comportamento anterior). O `.srt`/`.vtt` continua completo; vídeo falado é sempre queimado. Sem nada para queimar, a faixa reservada embaixo some.
- Contraste AA em todo estilo de legenda: placa preta a 62% (branco passa no AA até sobre fundo branco) e palavra falada em pílula na cor de destaque, com texto preto ou branco escolhido por contraste. Medido nos stills do showcase sobre foto clara: 5,4:1 (16:9) e 9,4:1 (9:16).
- A legenda entra sem fade de opacidade (nenhum quadro sai apagado) e a última palavra da frase não fica sozinha numa página.
- `src/core/color.ts` (luminância, contraste, composição) com testes, incluindo a cor de destaque de todas as marcas.
- `pnpm video plan` mostra quantas palavras são queimadas.

## 0.2.2 (2026-10-31)

- Testes do motor puro em `src/core/*.test.ts` (timeline, srt, schema): duração por cena, ritmo, `duration` forçada, locução, cortes no tempo da música (bpm do job e da marca), encadeamento das cenas, espaçamento dos efeitos, legendas da locução e de vídeo falado (com trim), SRT/VTT e mensagens de erro do schema por campo.
- Todo `jobs/*/job.json` e `brands/*.json` do repositório é validado pelo schema no `pnpm test`.
- `src/core/testing.ts`: fábricas de marca, job e props para os testes.

## 0.2.1 (2026-10-31)

- Folha de contato: no Windows o ffmpeg era chamado pelo cmd.exe e o `|` do layout do xstack virava pipe. `run` e `has` agora chamam executáveis sem shell em qualquer sistema; só atalhos `.cmd`/`.bat` passam pelo shell, com aspas.
- Folha de contato em `scripts/lib/sheet.ts`, usada por `pnpm video stills` e `pnpm media search --sheet`: posição por pixel e job de uma cena só (antes o xstack exigia 2 entradas).
- `pnpm video doctor`: a checagem de numpy/scipy e piper também passava pelo cmd.exe e falhava no Windows.
- `pnpm test` (runner do Node via tsx), com teste da folha rodando o ffmpeg de verdade numa pasta com espaço; roda no CI.

## 0.2.0 (2026-10-31)

- Repositório próprio: github.com/marcuswd/reel (privado). Material e entregas de clientes ficam fora do git.
- Composições antigas feitas à mão (CmsTis, CmsTisV2/V4/V5, AcaiMg, Intro, cenas de exemplo) saem do motor; ficam no ramo `legado`.
- `src/jobs.generated.ts` deixa de ser versionado; `pnpm video index` recria e roda no `pnpm install`.
- `pnpm-workspace.yaml` com `esbuild` liberado (o valor era um marcador sem efeito).
- CI: typecheck e build dos jobs de exemplo a cada push.

## 0.1.0 (2026-10-31)

- Versão inicial importada do `C:\sites\remotion-base`.
