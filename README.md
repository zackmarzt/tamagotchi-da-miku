# Tamagotchi da Miku

Um bichinho virtual estilo Tamagotchi — agora compartilhável: cada pessoa choca o seu próprio companheiro a partir de um ovo, descrevendo o seu Muse, em vez de nascer já com um personagem fixo.

Alimente, brinque, faça carinho, coloque para dormir e converse com ele em português. Os status (fome, energia, felicidade, carinho, XP) caem com o tempo de verdade, e ele evolui de Filhotinha até Aventureira Lendária.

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
