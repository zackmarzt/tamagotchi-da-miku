# Tamagotchi da Miku

Um bichinho virtual estilo Tamagotchi da Miku, a agente pessoal do Zack no Muse.

Alimente, brinque, faça carinho, coloque para dormir e converse com ela em português. Os status (fome, energia, felicidade, carinho, XP) caem com o tempo de verdade, e ela evolui de Filhotinha até Aventureira Lendária.

Visual atual da Miku: cabelo roxo comprido em rabo de cavalo, sem fones, óculos redondos vermelhos, blusa verde-água, shorts pretos, harness marrom e botas marrons de aventureira.

## O que tem aqui

- `client/` — interface em React + TypeScript (o ovinho, os status, os botões e o chat)
- `server/src/actions.ts` — ações do bichinho: alimentar, brincar, carinho, dormir/acordar e conversar
- `server/src/schema.ts` — tabelas do estado do pet e do histórico de chat
- `drizzle/` — migrações do banco
- `space.json` — descrição do Space original no Muse

## Sobre a "API" do chat

O chat deste protótipo não usa nenhuma chave de API externa. As respostas são geradas dentro do próprio Muse, via `ctx.inference.complete` em `server/src/actions.ts`, e não há nenhuma chave, token ou senha no código.

Isso também significa que este código, sozinho, não roda fora do Muse: para virar um app Android de verdade, o chat precisaria ser ligado à Meta Model API (`https://api.meta.ai/v1`, modelo `muse-spark-1.3`), com sua própria chave e cobrança por uso.

## Imagens

As imagens da Miku (`client/src/assets/miku-*.webp`) são arte gerada para o protótipo. Se elas não estiverem no repositório após o envio pelo Muse, suba os 4 arquivos `miku-happy.webp`, `miku-hungry.webp`, `miku-sleepy.webp` e `miku-playful.webp` para `client/src/assets/` pela interface web do GitHub — o envio automático do Muse só aceita arquivos de texto.

## Rodar localmente (protótipo Muse)

Este projeto nasceu como um Space TypeScript do Muse e depende do runtime dele (`@hatch/space-sdk`, banco gerenciado pelo app). Não é um projeto `bun run dev` comum fora desse ambiente.
