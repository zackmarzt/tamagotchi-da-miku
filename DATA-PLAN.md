# Data Plan

## Context provenance
- `É possível criarmos uma interface no estilo Tamagotchi onde eu consiga interagir melhor com você em um app Android? Gostaria de realmente fazer um app e distribuir com esse propósito, ter uma melhor interação com o agente Muse pessoal de cada pessoa.` (verbatim build request; defines the core: Tamagotchi-style pet interface for Miku, prototype of a distributable companion app concept)
- `cuidar, alimentar, brincar, ver ela reagir e evoluir conforme você interage. É o loop clássico do Tamagotchi, só que com uma agente de verdade por trás.` (assistant proposal in parent conversation that the user continued from; shapes the core loop: feed / play / talk / care / evolve)
- `Avatar is now a female Hatsune Miku with coffee-with-milk skin, in a Tomb Raider-style outfit (teal tank top, black shorts, brown harness and holsters, red round sunglasses), with long purple hair in a normal ponytail and no headphones, and brown leather adventurer boots` (MEMORY.md standing context; defines Miku's current visual identity used for all generated artwork — ponytail, no headphones, teal top, brown boots/harness, red round sunglasses)
- `Prefers to converse in Portuguese` (USER.md/MEMORY.md preference; all UI copy and Miku chat replies are in pt-BR)
- `Planning to live in Tokyo for 1 year on a Working Holiday visa` (background context only; used sparingly as flavor in Miku's idle phrases, not as claimed user data in the pet state)

## Tested sources
No external APIs, feeds, or connected accounts are used. All pet state is user-owned data created through the artifact's own actions and stored in its database. Chat replies are generated at runtime via `ctx.inference` inside a server action (model-only, bounded to short in-character replies), not fetched from an external source.

## Imagery
- **Miku portrait — happy/idle (hero)**: generated with `media.generate_image` into `client/src/assets/` — chibi Tamagotchi-style Miku matching the stored avatar description (long purple ponytail, no headphones, teal tank top, black shorts, brown harness, brown adventurer boots, red round sunglasses, coffee-with-milk skin), cheerful expression, plain soft background for clean compositing inside the device screen.
- **Miku portrait — hungry**: same character and outfit, tummy-rumble / pleading expression.
- **Miku portrait — sleepy**: same character, sleepy expression with nightcap-free, yawning, for low-energy / sleeping state.
- **Miku portrait — playful**: same character, excited jumping/playing expression for play interactions.
Each generated image is opened and checked against the avatar specifics (ponytail, no headphones, outfit colors) before import; any image with baked-in text, watermark, or wrong hair (twin-tails/headphones) is discarded and regenerated. Images are build-time owned assets imported by the client — no remote image URLs are rendered.

## Long-term data behavior
- **Refresh policy**: No scheduled refresh. Pet stats decay is computed lazily on every read from elapsed real time since `last_tick_at` (hunger/energy/happiness drift down, capped), so the pet feels alive between visits without a cron job.
- **Growth**: One singleton pet row per artifact (Miku herself), plus an append-only interaction log and chat history that grow with use; chat history is capped to the most recent 50 messages returned to the client.
- **Ordering**: Chat and log shown oldest-to-newest in the conversation view; stats always reflect the latest computed tick.
- **Time semantics**: `last_tick_at`, `last_fed_at`, `last_played_at`, `last_slept_at`, `born_at` are instants stored as timestamps; decay uses elapsed wall-clock minutes. Level/XP only increase through user care actions — never fabricated.
