---
name: dark
description: Transforma um tema em uma frase em um curto vertical 9:16 de 40 a 50 s, narrado, com fundo 3D escuro (modo dark, receita noir-frio e curiosidades, voz local Kokoro). Escreve o roteiro, para para aprovação, monta o job, renderiza e entrega com PUBLICAR.md e CREDITOS.md. Use com /reel:dark <tema> quando pedirem vídeo dark, canal dark, curiosidade narrada ou vídeo de fato curioso.
---
# Modo dark (curto 9:16)

Comando: `/reel:dark <tema>`. Gera um `job.json` comum do reel; por baixo vale tudo da skill `reel:video`
(passo 0 do motor, comandos, pastas, regras). **Não repita os comandos aqui**: leia `reel:video` e
[referencia.md](../video/referencia.md) e use-os com `pnpm --dir "<motor>"` e a pasta do job como primeiro argumento.
Sem travessão (—) nos textos do vídeo nem nas mensagens ao usuário.

## Escopo da fatia 1

- Padrão: curto 9:16, 40 a 50 s. Longo 16:9 (3 a 8 min) só quando pedirem; veja "Vídeo longo" abaixo.
- Receita padrão `dark/noir-frio+curiosidades`, sem perguntar. Se o pedido nomear outro estilo (`brasa`: preto quente e
  âmbar; `neon-vazio`: magenta e violeta com grade) ou outra narração (`misterio`: grave, cronológico, revelação no fim;
  `explicacao`: problema, causa, consequência), troque a parte nomeada, ex.: `dark/brasa+misterio`. Vozes Kokoro,
  gratuitas e locais (`pm_alex`, `pm_santa` no mistério, `pf_dora` na explicação). Voz paga fica fora (em cliente, só
  gratuita). As `notes` da receita (em `recipe.json`) dizem a cor de luz das cenas `dark3d` e o ritmo das frases.
- A receita define o visual. A marca do cliente (opcional) entra só no fecho: `cta` e logo.
- Nunca pessoas geradas por IA nem modeladas, nem personagens. O modo dark em princípio não usa pessoas.

## Fluxo

1. **Perguntas mínimas** (AskUserQuestion, só o que faltar, cada uma com padrão): idioma (política do projeto,
   depois pt-BR); pasta do job (padrão `<videos>\dark-<slug>`); marca do cliente para o fecho (opcional, padrão
   nenhuma). Se o usuário disser "você decide", decida e diga o que decidiu.
2. **Roteiro** em `<job>/roteiro.md` (crie a pasta; o `video new` vem depois). Conteúdo:
   - Título provisório e o gancho em uma linha.
   - **Texto falado**: de 110 a 125 palavras (pt-BR, a cerca de 2,6 palavras por segundo, o que dá 42 a 48 s).
     Em outros idiomas, ajuste a contagem à velocidade da voz e mire os mesmos 40 a 50 s.
   - Tabela de cenas, **exatamente** com este cabeçalho (o `dark-plan` lê dela):
     `| id | cena | fala | tela | fonte |`. `id` em a-z, 0-9 e hífen; `cena` é `dark3d <env>` (ou só `dark3d`, que
     alterna o ambiente), `capitulo` (vídeo longo), `statement`, `kinetic`, `list`, `stats` ou `cta`; `fala` é o texto falado (números por
     extenso); `tela` é a frase na tela: `Título // subtítulo` em `dark3d` e `cta`, `Título: item; item; item` em `list`,
     `1000 m = rótulo; 3,5 °C = outro` em `stats` (sem ponto de milhar, decimal com vírgula), `Título: 1914; *1960; 2012`
     no `dark3d linha-do-tempo` (`*` marca o foco); `fonte` são ids da lista abaixo (`F1, F2`). `|` dentro do texto: `\|`. Sem linha em branco no meio da tabela.
   - **Fontes dos fatos**: uma por linha, `- F1: descrição https://... (acesso em AAAA-MM-DD)`. Todo número, data e
     nome tem fonte verificável.
3. **PARE na revisão 1.** Mostre o roteiro (resumido) e espere o usuário aprovar ou pedir ajuste em linguagem
   natural. Só siga com aprovação.
4. **Job**: `video new <pasta> --recipe dark/noir-frio+curiosidades` (ou a combinação pedida) (com `--brand <marca>` se houver cliente e
   `--format 9:16`). Depois `video dark-plan <pasta>`: troca as cenas de exemplo pelas da tabela do roteiro (seed pelo
   id, virada com `push` e `zoomblur` na penúltima cena de conteúdo) e grava as fontes em `publish.sources`. Roteiro
   com erro não grava nada e diz a linha. É de uso único: os ajustes seguintes (`eyebrow`, `pause`, campos do 3D,
   outros tipos de cena) vão direto no `job.json`; rodar de novo pede `--force` e apaga esses ajustes.
5. `video check` e corrija. Depois `video voice` (Kokoro) e `video stills`.
6. **Revisão 2**: olhe a folha de contato (`<job>/out/sheet-*.jpg`), corrija texto cortado, legenda sobre
   conteúdo, contraste, fundo claro demais, e mostre ao usuário. Ajustes vêm em linguagem natural ("cena 3 mais lenta",
   "troca a 5 por poeira", "encurta o gancho") e você traduz em edição do job, de preferência com
   `video scene <pasta> <n|id> campo=valor` ("troca a 5 por poeira": `video scene <pasta> 5 env=poeira`) e
   `--slower`/`--faster` ("cena 3 mais lenta": `video scene <pasta> 3 --slower`, que mexe em `pause` ou `duration` até o
   corte mudar de tempo da música); texto da fala você reescreve. Rode `stills` de novo.
7. `video render` (9:16) e `video qc`. Problema (✗) bloqueia a entrega. Meta: QC sem falha, render em menos de
   15 min com GPU.
8. **Entrega** em `<job>/entregas/<data>/`: mp4, thumb, srt, vtt, `CREDITOS.md` e `PUBLICAR.md`.

## Estrutura do job (8 a 10 cenas)

| Parte | Cena | Observação |
| --- | --- | --- |
| Gancho (0 a 3 s) | `dark3d` env `vazio` com `text` | afirmação ou pergunta que abre lacuna, que o vídeo cumpre |
| Contexto (3 a 10 s) | `dark3d` env `corredor` ou `planeta` | avanço e descoberta; `planeta` para escala e isolamento |
| Desenvolvimento (3 a 5 blocos de 6 a 9 s) | alterna `statement`, `stats`, `list` e `dark3d` env `poeira`, `monolitos` ou `linha-do-tempo` | um fato por cena; `monolitos` para poder e mistério; `linha-do-tempo` (datas em `marks`, `focusIndex` no fato da cena) para cronologia |
| Virada (últimos 10 s) | `statement` ou `stats`, câmera `push`/`whip` e transição `glitch` ou `zoomblur` | o fato mais forte |
| Fecho (3 a 5 s) | `statement` de loop, depois `cta` curto | a última frase puxa o gancho; a marca só no `cta` |

Regras de montagem:

- Pausa dramática depois de uma revelação: `pause` (segundos) na cena, em vez de esticar a `duration`.
- Nunca 3 cenas de texto seguidas (`statement`, `list`, `stats`): intercale `dark3d`. O `check` avisa.
- O texto na tela é sempre mais curto que a fala; a locução diz o que a tela não diz, não a lê.
- Frases de 6 a 10 palavras, um fato por cena, tom seco e confiante. Prefira `stats` e `list`.
- Na fala (`voice`), números e datas **por extenso** para o TTS ("mil novecentos e sessenta", "onze mil metros").
  Na tela, pode ser algarismo, curto. [colchetes] marcam o destaque.
- Limites do 3D: `count` abaixo de 20 mil, `depth` 5 a 300, `fogDensity` 0 a 1, `speed` 0 a 10. Sempre `seed` fixo.
  Alterne `env` para não repetir o mesmo fundo em cenas vizinhas.
- Nada de CSS animado nem código novo: só campos do schema.

### Exemplo mínimo (trecho do `job.json`)

```json
{
  "scenes": [
    { "id": "gancho", "type": "dark3d", "env": "vazio", "seed": 11, "fogDensity": 0.7,
      "text": "Abaixo de [mil metros], o oceano não tem luz",
      "voice": "Abaixo de mil metros, o oceano não recebe nenhuma luz do sol." },
    { "id": "contexto", "type": "dark3d", "env": "corredor", "seed": 12, "depth": 80, "ribs": 24, "speed": 2,
      "eyebrow": "Zona batial", "title": "Descer é entrar no escuro",
      "voice": "A luz azul some aos duzentos metros. Depois disso, só resta breu." },
    { "id": "fato1", "type": "stats", "eyebrow": "Fato",
      "items": [{ "value": 1000, "suffix": " m", "label": "fim da luz do sol" }],
      "voice": "Passando de mil metros, a luz do sol já não chega." },
    { "id": "fundo", "type": "dark3d", "env": "poeira", "seed": 13, "count": 6000, "drift": 0.4,
      "text": "[Neve marinha] cai o tempo todo",
      "voice": "O que ilumina o fundo são restos de seres vivos, a neve marinha." },
    { "id": "lista", "type": "list", "title": "Quem brilha lá embaixo", "icon": "dot",
      "items": ["Peixes-lanterna", "Águas-vivas", "Camarões"],
      "voice": "Muitos animais fabricam a própria luz. É a bioluminescência." },
    { "id": "loop", "type": "statement", "text": "E se o [escuro] for só o começo?",
      "voice": "E o escuro, lá embaixo, é só o começo." },
    { "id": "fecho", "type": "cta", "title": "Siga para mais", "logo": true }
  ]
}
```

(O exemplo mostra campos válidos de `dark3d`: `env` corredor|poeira|vazio|planeta|monolitos|linha-do-tempo, `seed`, `eyebrow`, `title`, `text`,
`lightColor`, `fogDensity`, `speed`, `depth`, `ribs`, `count`, `size`, `drift`; no `planeta`, `radius`, `atmosphereColor`,
`rim`, `rotation` e `moons`; nos `monolitos`, `heightRange`, `spacing` e `emissiveEdge`; na `linha-do-tempo`, `marks` [{label}], `focusIndex` e `spacing`. `text3d: true` deixa o `title` em letras 3D na fonte da marca: use na abertura ou num capítulo, não em todas. Um job real tem 8 a 10 cenas.)

## Vídeo longo (16:9, 3 a 8 min)

- Revisão 1 em duas etapas: primeiro só o **esqueleto de capítulos** (4 a 8, cada um com título e o fato que sustenta,
  30 a 60 s cada), pare e espere a aprovação; depois o texto completo na mesma tabela.
- Estrutura: gancho (0 a 3 s), promessa e contexto (10 a 25 s), capítulos com mini gancho no início de cada um, a
  virada no penúltimo, fecho de 15 a 25 s (resumo em uma frase, pergunta, `cta`). Cerca de 2,6 palavras por segundo
  (5 min dão umas 780 palavras) e 5 a 8 cenas por minuto.
- Na tabela, cada capítulo abre com uma linha `capitulo` (`tela`: `Título // subtítulo opcional`): o `dark-plan` faz
  uma cena `dark3d` `vazio` com "Capítulo N" e marca `chapter`. No `PUBLICAR.md` do 16:9 saem as marcações de tempo
  para a descrição do YouTube (0:00 na abertura); a pendência avisa se faltar o mínimo do YouTube (3 capítulos, 10 s
  cada).
- `video new <pasta> --recipe ... --format 16:9` (ou `16:9,9:16` se pedirem os dois; o curto do mesmo roteiro fica
  longo demais para Shorts, então prefira um curto separado). Render do longo com 3D leva bem mais tempo: avise e use
  `--draft` na primeira conferência.

## Regras de conteúdo

- Todo número, data ou nome com **fonte verificável** (enciclopédia, instituto, artigo, órgão oficial), guardada em
  `roteiro.md` e no `CREDITOS.md`, não na tela. Sem fonte, não entra.
- Teoria, hipótese e lenda marcadas como tal ("segundo", "diz a lenda", "uma hipótese"). Nunca como fato.
- Sem promessa de ganho, cura ou resultado.
- Sem crimes recentes com vítimas identificáveis. Sem nomes de pessoas vivas em acusação.
- Saúde e finanças: aviso de que não substitui profissional, na fala curta ou na descrição.
- O gancho tem de ser cumprido pelo vídeo. Sem isca falsa.
- Nunca gerar pessoas por IA. Imagens de apoio só procedurais ou de banco com licença conferida.

## Entrega: PUBLICAR.md e CREDITOS.md

O aviso de voz sintética e as fontes dos fatos entram **SEMPRE** na descrição publicada (decisão aprovada).
Não escreva o `PUBLICAR.md` à mão: preencha `publish` no `job.json` a partir do roteiro aprovado, e o `render` gera o
arquivo na entrega (título, descrição com o aviso de voz sintética, fontes e trilha própria, hashtags e checklist das
plataformas do formato):

```json
"publish": {
  "title": "<título curto, sem isca falsa>",
  "description": "<2 a 3 linhas do que o vídeo conta>",
  "sources": ["<fonte 1 com URL>", "<fonte 2 com URL>"],
  "hashtags": ["<5 a 8 hashtags do tema>"]
}
```

O `video check` avisa o que faltar, e o arquivo sai com um bloco "Pendências" no topo até tudo estar preenchido.

`CREDITOS.md` completo (o `render` cria a base com as licenças do `recipe.json`, a trilha gerada e os efeitos do
motor; as fontes dos fatos vêm de `publish.sources`; complete imagens, se houver, e a nota "locução sintética; conferir o VOICES.md"):

- **Fonte tipográfica**: Barlow Condensed, OFL-1.1, https://fontsource.org/fonts/barlow-condensed.
- **Voz**: Kokoro-82M (kokoro-onnx), Apache-2.0, voz `pm_alex`; locução sintética. Conferir o VOICES.md da voz
  antes de cada entrega comercial.
- **Trilha**: própria, gerada por código do motor (mood `drone`), sem licença de terceiros.
- **Efeitos**: pack próprio do motor.
- **Fontes dos fatos**: vêm de `publish.sources` (a mesma lista do `roteiro.md`, com URL e data de acesso).
- Qualquer imagem de banco ou IA (se houver), com autor, licença e URL.

## Regras

- Não edite o motor nem grave na pasta dele. Se faltar algo (ambiente 3D, campo), diga o que aconteceu e siga com
  o que existe; melhoria vai ao repositório do motor.
- Não pare no meio sem dizer onde parou: o roteiro aprovado é o ponto de retomada.
- Chaves e `.env`: nunca ler nem imprimir (ver `reel:video`).
