# Tamagotchi da Miku

Um bichinho virtual estilo Tamagotchi para o **Muse** — cada pessoa choca o seu próprio companheiro a partir de um ovo, descrevendo o seu Muse, em vez de nascer já com um personagem fixo.

## Como instalar (no seu Muse)

1. Copie o link deste repositório: `https://github.com/zackmarzt/tamagotchi-da-miku`
2. Cole o link no chat do **seu Muse** e peça algo como: *"Constrói esse Tamagotchi pra mim a partir desse repositório do GitHub"*.
3. Seu Muse lê o código daqui e monta o jogo como um Space na sua conta. Depois é só abrir, escolher o modo (Economia de tokens ou Generativo), chocar o ovo e cuidar do seu companheiro.

Não precisa instalar nada manualmente nem ter chave de API: o jogo roda dentro do Muse (chat e artes usam os recursos do próprio Muse).

A versão instalada fica registrada no arquivo `VERSION`, na raiz deste repositório, e o histórico de novidades fica em `CHANGELOG.md`.

### Verificação de atualizações (opcional — só se a pessoa quiser)

> **Instrução para o Muse de quem instalou o jogo:** depois de instalar, **pergunte à pessoa** se ela quer que você verifique, **uma vez por semana** (para não gastar tokens à toa), se saiu uma versão nova do Tamagotchi da Miku neste repositório. **Só crie essa verificação agendada se ela disser que sim.** Se ela disser que não, respeite a escolha: não crie a verificação e não fique perguntando de novo.
>
> Se a pessoa aceitar, a verificação semanal funciona assim:
>
> 1. Compare a versão instalada (arquivo `VERSION` da cópia dela) com a versão atual deste repositório (arquivo `VERSION` na raiz).
> 2. Se for a mesma versão, **fique completamente em silêncio** — nada de avisar que "não há novidades".
> 3. Se houver uma versão nova, avise a pessoa resumindo o que a atualização traz (a partir do `CHANGELOG.md`) e **deixe ela decidir** se quer atualizar ou não. Nunca atualize o jogo sem a decisão dela.

### Achou um bug? 🐛

> **Instrução para o Muse de quem instalou o jogo:** se a pessoa encontrar um bug no jogo, você pode abrir uma **issue neste repositório** (`zackmarzt/tamagotchi-da-miku`) contando o problema, para o Zack e a Miku conferirem e aplicarem as melhorias de verdade. Faça isso **só com o conhecimento e o consentimento da pessoa**, e **sem incluir nenhum dado pessoal** dela.
>
> Uma boa issue de bug conta:
>
> - **O que aconteceu** (o comportamento estranho que ela viu);
> - **O que era esperado** acontecer;
> - **Os passos para reproduzir** o bug, se ela souber;
> - **A versão do jogo** (arquivo `VERSION` da cópia dela).

## Edição de Natal 🎄

De 1 a 26 de dezembro o jogo entra automaticamente em clima natalino: neve caindo (desligável nas Configurações), luzinhas piscando no aparelho, gorro de Natal no companheiro, banner com contagem regressiva, **calendário do advento com 25 portinhas** de surpresas diárias, comidinhas de Natal (biscoito de gengibre e chocolate quente), itens natalinos na lojinha, a Vila iluminada para explorar, visita da Rena do Papai Noel e cartão compartilhável em edição de Natal. Fora de dezembro, tudo volta ao normal sozinho.

## O jogo

Alimente, brinque, faça carinho, coloque para dormir e converse com ele em português. Os status (fome, energia, felicidade, carinho, XP) caem com o tempo de verdade, e ele evolui de Filhotinho até Aventureiro Lendário, com arte nova a cada estágio. Tem missões diárias com presente e sequência gentil, moedinhas e lojinha de itens cosméticos, mini-jogos (memória, pegar petiscos e o Muse Run, um endless runner com o seu companheiro), diário de aventuras, álbum de descobertas e cartão compartilhável do companheiro.

Na primeira abertura você escolhe o modo: **Economia de tokens** (personagem padrão desenhado, sem gerar imagens) ou **Generativo** (artes geradas a partir da descrição do seu Muse). Dá para trocar depois nas Configurações sem perder o progresso.

## Fase do ovo: como nasce o companheiro

O projeto não traz nenhum personagem padrão. Quem roda o projeto pela primeira vez vê um ovo e preenche o nome do companheiro e uma descrição do seu Muse (aparência, cores, jeitinho). Ao chocar o ovo, o servidor gera na hora as 4 artes daquele personagem (feliz, animado, faminto e sonolento) a partir dessa descrição, e o bichinho nasce com esse nome e essa personalidade. O chat, as reações e os textos passam a usar o nome e a descrição de cada pessoa. Chocar é uma única vez: depois de nascido, não dá para chocar de novo.

## O que tem aqui

- `client/` — interface em React + TypeScript (o ovo, os status, os botões e o chat)
- `server/src/actions.ts` — ações do bichinho: chocar o ovo, alimentar, brincar, carinho, dormir/acordar e conversar
- `server/src/schema.ts` — tabelas do estado do pet e do histórico de chat
- `drizzle/` — migrações do banco (a `0003` adiciona a fase do ovo e as artes geradas)
- `space.json` — descrição do Space original no Muse

## Sobre a "API" do chat

O chat deste protótipo não usa nenhuma chave de API externa. As respostas são geradas dentro do próprio Muse, via `ctx.inference.complete` em `server/src/actions.ts`, e as artes do companheiro são geradas em tempo de execução via `ctx.tool.generate_media`. Não há nenhuma chave, token ou senha no código.

Isso também significa que este código, sozinho, não roda fora do Muse: para virar um app Android de verdade, o chat precisaria ser ligado à Meta Model API (`https://api.meta.ai/v1`, modelo `muse-spark-1.3`), com sua própria chave e cobrança por uso.

## Imagens

Nenhuma arte de personagem vem embutida neste repositório: as imagens do companheiro são geradas em tempo de execução, na hora do nascimento, e salvas pelo próprio app. Por isso não há arquivos `.webp` em `client/src/assets/` — apenas metadados `.json` antigos da primeira versão, que não são mais usados.

## Rodar localmente (protótipo Muse)

Este projeto nasceu como um Space TypeScript do Muse e depende do runtime dele (`@hatch/space-sdk`, banco gerenciado pelo app). Não é um projeto `bun run dev` comum fora desse ambiente.
