# Backlog

Um item por linha, o primeiro não feito é o próximo. Critério de pronto em cada um.

- [x] Folha de contato automática falha no ffmpeg em alguns jobs (relatado no cms-tis-comercial). Pronto: `pnpm video stills` gera a folha para todos os jobs atuais, com teste do comando que falhava.
- [x] Testes do motor puro (`src/core/timeline.ts`, `srt.ts`, `schema.ts`) com o runner do Node. Pronto: `pnpm test` no CI cobrindo duração por cena, corte no tempo da música e legendas.
- [x] Legenda queimada repete o destaque da cena e às vezes fica com pouco contraste sobre o fundo. Pronto: regra clara de quando mostrar e contraste mínimo AA medido no still.
- [x] Trabalhar a partir da pasta do cliente: `job.json`, marca, material e entregas ficam na pasta do cliente (ex.: `C:\sites\<cliente>\videos\<slug>`), e o motor só lê dela e grava nela. Pronto: `pnpm video <comando> <pasta>` faz voice, build, stills e render sem criar nada em `jobs/`, `brands/`, `public/` ou `out/` deste repositório.
- [x] Validação de jobs e marcas sem renderizar (`pnpm video check <pasta>`), sobre a pasta do job. Pronto: job inválido falha com mensagem que diz o campo; material ausente é listado.
- [ ] Revisar `scripts/video.ts` (arquivo grande) só se um item acima exigir; não refatorar por refatorar.
- [x] Modo dark, fatia 1 (0.10.0): cena `dark3d` (corredor, poeira, vazio), receitas `noir-frio` e `curiosidades` com `video new --recipe`, mood `drone`, skill `reel:dark`. Desenho em `docs/equipa/propostas/modo-dark.md`.
- [x] Modo dark: ambiente `planeta` (0.10.24).
- [x] Modo dark: ambiente `monolitos` (0.10.25).
- [x] Modo dark: receitas `brasa`, `neon-vazio`, `misterio`, `explicacao` (0.10.27).
- [x] Modo dark: ambiente `linha-do-tempo` (0.10.28).
- [x] Modo dark: formato longo 16:9 com esqueleto de capítulos (0.10.31).
- [x] Modo dark: comando `video dark-plan` (roteiro para job sem passar pela skill) (0.10.30).
- [x] Modo dark: comandos de ajuste de cena ("cena 3 mais lenta", "troca a 5 por planeta") sem passar pela skill: `video scene` (0.10.32).
- [x] QC no modo dark: cena `stats` de um item só sobre o fundo noir sai como aviso "quadro escuro e quase vazio" (visto no render de teste do 0.10.31). Decidir se o aviso fica (o quadro está mesmo vazio) ou se a cena ganha mais conteúdo no dark. Origem: mutirão. Feito em 0.10.33: o aviso fica e diz a cena; stats de um item vira número herói.
- [x] Modo dark: `PUBLICAR.md` gerado com checklist por plataforma.
- [x] Modo dark: campo `pause` por cena.
- [ ] Modo dark: velocidade para vozes pagas (depende de conta paga; ver docs/dividas.md).
- [x] Modo dark: texto 3D extrudado com a fonte da marca (`text3d`, 0.10.34).
- [ ] Modo dark: brilho real (EffectComposer) se o falso não bastar. Antes, ver se vale: custa vários passes por quadro, briga com o canvas `alpha` e pede tomar o loop de render do R3F.
- [ ] Modo dark: amostra de voz para escolha e estimativa de custo antes da voz paga.
- [ ] Traduções desatualizadas (0.10.66), o que ficou de fora: (1) item de lista reordenado aparece como desatualizado e o `--auto` retraduz em vez de mover a tradução junto com o item; (2) tradução corrigida à mão em `i18n/<lang>.json` sem `--accept` é sobrescrita pelo próximo `--auto`; (3) chave nova traduzida à mão sem rodar `translate` não tem registro, e uma mudança do original nela não é acusada; (4) original que muda com a chave ainda vazia e é traduzido à mão aparece como desatualizado (resolve com `--accept`). Pronto: reordenar itens com correspondência única move a tradução, e o `--auto` não sobrescreve tradução editada à mão (só avisa). Origem: segunda opinião do PR #65.

## Dívidas conhecidas

- (0.10.8, a confirmar no Windows) `brand font` com o `tar` do Git Bash: agora o tar roda na pasta do pacote só com nomes relativos, sem `C:\`.

- [x] Cena list sai pequena e alinhada à esquerda em 9:16, sem campo de escala. Pronto: a cena list ocupa a largura e a altura úteis do 9:16, centralizada, com escala configurável por campo do schema, validada em still 1080x1920 legível a olho nu.

- [x] Cena cta em 9:16: o botão ocupa quase a largura toda (margem de uns 16 px em 540) e invade a zona segura lateral de Reels. Pronto: botão com largura máxima dentro da zona segura (cerca de 6% por lado), texto quebra em duas linhas se precisar.
- [x] Cena kinetic `pop` no still: o quadro mostra só a última palavra ("negócio") e a frase inteira não aparece; escolher o quadro do still onde o texto está completo. Pronto: still da kinetic mostra a frase inteira.
- [x] Fundos `mesh` e `aurora` sem `colors` clareiam o centro (cinza claro) e derrubam o contraste do texto laranja. Pronto: padrão do fundo respeita a luminosidade do `bg` da marca, ou aviso no check quando o contraste do texto cai abaixo de 4,5.

- [x] Render com `--dest <pasta>` cria subpasta com a data dentro do destino (`<dest>\2026-11-09\`), em vez de gravar direto em `<dest>`. Feito em 0.10.38: grava direto, com o slug no nome do CREDITOS/PUBLICAR. Os .srt/.vtt só saem com `captions.mode` `file` ou `both`, e o CREDITOS.md só com crédito a dar (trilha `file` com crédito, receita, stock ou `publish.sources`).

- `audio:search` sem FREESOUND_TOKEN depende só do Openverse anônimo (limite baixo). Ver docs/dividas.md.

- [x] `trilha generate` soa igual entre vídeos: variar por seed/job, mais timbres e padrões por mood. Pronto: dois jobs com o mesmo mood e seeds diferentes geram trilhas audivelmente distintas, medido por diferença de espectro/estrutura, e o mood escolhe entre ao menos 3 padrões.
- [x] Pack de sfx padrão pequeno: mais variações por nome e escolha aleatória por seed. Pronto: cada nome tem 3 ou mais variações e a escolha varia por seed do job de forma reproduzível.
- [x] `sfx.pack` customizado exige todos os nomes que o plano usa (whoosh-2, whoosh-soft, swoosh, glitch, pop-soft, hit-soft, click, além de impact/tick/riser) e o check não avisa os que faltam; no render o Audio falha ou fica mudo. Pronto: `video check` lista os efeitos do plano ausentes no pack, ou o motor cai no pack padrão por nome.
- [x] Render não gera CREDITOS.md quando a trilha é `music.mode: file` (CC BY exige crédito). Pronto: `music.credit` no job (ou leitura de credits.json do áudio) gera CREDITOS.md na entrega.
