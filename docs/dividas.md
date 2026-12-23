# Dívidas que precisam de gente

Itens que o modo autônomo não resolve sozinho: credencial, conta externa, compra, material de cliente, teste numa
máquina específica ou decisão de negócio. Cada item diz o que falta e quem resolve. Ao resolver, apague a linha
(o histórico fica no git) ou mova para o `docs/backlog.md` se virar trabalho de código.

## Conferência no Windows (Marcus)

- `brand font` com o `tar` do Git Bash (0.10.8): agora o tar roda na pasta do pacote só com nomes relativos. Falta rodar
  no Windows, no Git Bash e no PowerShell: `pnpm brand font <pasta> heading "Montserrat" 700`.
- Caminhos com `\` em `music.file` (0.10.7, teste em `credits.test.ts`) e o `audio.mjs` chamado por link (0.10.15,
  teste com symlink em `audio.test.ts`, pulado onde não dá para criar symlink): conferidos no Linux, sem execução real
  no Windows (junction na pasta do plugin).

- Vozes das receitas `dark/misterio` (`pm_santa`) e `dark/explicacao` (`pf_dora`), 0.10.27: escolhidas pela descrição
  do Kokoro, sem ouvir (a nuvem do mutirão não roda o Kokoro). Falta ouvir uma amostra de cada (`pnpm video voice`
  num job de teste) e confirmar que `pm_santa` soa grave o bastante para mistério; se não, trocar o `voiceId` na receita.

## Credenciais e contas externas (Marcus)

- `FREESOUND_TOKEN`: sem ele o `audio:search --type sfx` depende só do Openverse anônimo, que tem limite baixo
  (um pedido a cada alguns minutos em uso seguido). Falta criar a chave em freesound.org (grátis) e pôr no `.env`.
- Vozes pagas (itens do modo dark: `pause`, velocidade, amostra e estimativa de custo): precisam de conta e decisão de
  custo antes de implementar.

## Decisões (Marcus)

- `brand new` sem `--name` usa o nome da pasta (ex.: `videos`) como slug e nome da marca. O backlog pede que "o nome
  venha do cadastro do cliente": falta dizer onde fica esse cadastro (arquivo, formato) ou se basta exigir `--name`.
- `render --dest <pasta>` grava em `<dest>/<data>/`. O código documenta isso como intencional ("sempre numa subpasta
  com a data"), e o backlog registrou como problema. Falta decidir: manter, ou gravar direto em `<dest>`. Se gravar direto, `CREDITOS.md` e `PUBLICAR.md` (sem o slug no nome) de
  jobs diferentes com o mesmo `--dest` passam a se sobrescrever: aí convém pôr o slug no nome.
