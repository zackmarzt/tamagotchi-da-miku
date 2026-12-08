import { defineAction, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
import { desc, eq } from "drizzle-orm";
import * as schema from "./schema";

const petShape = z.object({
  hatched: z.boolean(),
  name: z.string().nullable(),
  persona: z.string().nullable(),
  images: z.object({
    happy: z.string().nullable(),
    hungry: z.string().nullable(),
    sleepy: z.string().nullable(),
    playful: z.string().nullable(),
  }),
  hunger: z.number(),
  energy: z.number(),
  happiness: z.number(),
  affection: z.number(),
  xp: z.number(),
  level: z.number(),
  stage: z.string(),
  mood: z.string(),
  moodLabel: z.string(),
  isSleeping: z.boolean(),
  totalFeeds: z.number(),
  totalPlays: z.number(),
  totalPets: z.number(),
  totalChats: z.number(),
  bornAt: z.string(),
  ageDays: z.number(),
});

const messageShape = z.object({
  id: z.number(),
  role: z.string(),
  text: z.string(),
  createdAt: z.string(),
});

const stateResponse = z.object({
  pet: petShape,
  messages: z.array(messageShape),
  reaction: z.string().nullable(),
});

type PetRow = typeof schema.petState.$inferSelect;

function clamp(v: number) {
  return Math.max(0, Math.min(100, Math.round(v)));
}

function stageForLevel(level: number): string {
  if (level <= 2) return "Filhotinho";
  if (level <= 4) return "Explorador";
  if (level <= 7) return "Aventureiro";
  return "Aventureiro Lendário";
}

function moodFor(p: { hunger: number; energy: number; happiness: number; isSleeping: number }): { mood: string; label: string } {
  if (p.isSleeping) return { mood: "sleeping", label: "Dormindo" };
  if (p.hunger < 35) return { mood: "hungry", label: "Faminto" };
  if (p.energy < 30) return { mood: "sleepy", label: "Sonolento" };
  if (p.happiness < 35) return { mood: "sad", label: "Tristinho" };
  if (p.happiness >= 75 && p.hunger >= 55) return { mood: "playful", label: "Animadíssimo" };
  return { mood: "happy", label: "Feliz" };
}

function eqId() {
  return eq(schema.petState.id, 1);
}

async function ensurePet(ctx: Ctx): Promise<PetRow> {
  const db = ctx.db<typeof schema>();
  const rows = await db.select().from(schema.petState).limit(1);
  if (rows[0]) return rows[0];
  const now = new Date();
  await db.insert(schema.petState).values({
    id: 1,
    hatched: 0,
    hunger: 72,
    energy: 78,
    happiness: 80,
    affection: 12,
    xp: 0,
    level: 1,
    isSleeping: 0,
    totalFeeds: 0,
    totalPlays: 0,
    totalPets: 0,
    totalChats: 0,
    lastTickAt: now,
    bornAt: now,
  });
  const created = await db.select().from(schema.petState).limit(1);
  return created[0]!;
}

async function applyDecay(ctx: Ctx, pet: PetRow): Promise<PetRow> {
  if (!pet.hatched) return pet;
  const now = new Date();
  const elapsedMin = (now.getTime() - pet.lastTickAt.getTime()) / 60000;
  if (elapsedMin < 1) return pet;
  const hours = elapsedMin / 60;
  let { hunger, energy, happiness } = pet;
  if (pet.isSleeping) {
    energy = clamp(energy + hours * 14);
    hunger = clamp(hunger - hours * 3);
    happiness = clamp(happiness + hours * 1);
  } else {
    hunger = clamp(hunger - hours * 6);
    energy = clamp(energy - hours * 4);
    happiness = clamp(happiness - hours * 3 - (hunger < 30 ? hours * 2 : 0));
  }
  const db = ctx.db<typeof schema>();
  const sleepingNow = pet.isSleeping && energy >= 100 ? 0 : pet.isSleeping;
  await db
    .update(schema.petState)
    .set({ hunger, energy, happiness, isSleeping: sleepingNow, lastTickAt: now })
    .where(eqId());
  const updated = await db.select().from(schema.petState).limit(1);
  return updated[0]!;
}

async function toPet(ctx: Ctx, p: PetRow) {
  const m = moodFor(p);
  const ageDays = Math.max(0, Math.floor((Date.now() - p.bornAt.getTime()) / 86400000));
  const urlFor = async (key: string | null) => (key ? await ctx.blobs.getUrl(key) : null);
  const [happy, hungry, sleepy, playful] = await Promise.all([
    urlFor(p.imgHappyKey),
    urlFor(p.imgHungryKey),
    urlFor(p.imgSleepyKey),
    urlFor(p.imgPlayfulKey),
  ]);
  return {
    hatched: p.hatched === 1,
    name: p.companionName,
    persona: p.personaDesc,
    images: { happy, hungry, sleepy, playful },
    hunger: p.hunger,
    energy: p.energy,
    happiness: p.happiness,
    affection: p.affection,
    xp: p.xp,
    level: p.level,
    stage: stageForLevel(p.level),
    mood: m.mood,
    moodLabel: m.label,
    isSleeping: p.isSleeping === 1,
    totalFeeds: p.totalFeeds,
    totalPlays: p.totalPlays,
    totalPets: p.totalPets,
    totalChats: p.totalChats,
    bornAt: p.bornAt.toISOString(),
    ageDays,
  };
}

async function loadMessages(ctx: Ctx) {
  const db = ctx.db<typeof schema>();
  const rows = await db
    .select()
    .from(schema.chatMessages)
    .orderBy(desc(schema.chatMessages.id))
    .limit(50);
  return rows
    .reverse()
    .map((r) => ({ id: r.id, role: r.role as string, text: r.text, createdAt: r.createdAt.toISOString() }));
}

async function buildState(ctx: Ctx, reaction: string | null) {
  let pet = await ensurePet(ctx);
  pet = await applyDecay(ctx, pet);
  const messages = await loadMessages(ctx);
  return { pet: await toPet(ctx, pet), messages, reaction };
}

function levelFromXp(xp: number) {
  return Math.min(20, Math.floor(xp / 60) + 1);
}

async function savePet(ctx: Ctx, patch: Partial<PetRow>) {
  const db = ctx.db<typeof schema>();
  await db.update(schema.petState).set(patch).where(eqId());
}

function requireHatched(p: PetRow) {
  if (!p.hatched) {
    throw new Error("Seu companheiro ainda está no ovo! Descreve ele e choca o ovo primeiro. 🥚");
  }
}

const FOODS: Record<string, { label: string; hunger: number; happiness: number; xp: number; lines: string[] }> = {
  onigiri: {
    label: "Onigiri 🍙",
    hunger: 28,
    happiness: 6,
    xp: 10,
    lines: [
      "🍙 Nhac! Onigiri é minha comidinha de aventura favorita! Obrigado!",
      "🍙 Mmm! Esse onigiri me deixou com energia pra explorar qualquer lugar!",
    ],
  },
  ramen: {
    label: "Ramen 🍜",
    hunger: 42,
    happiness: 10,
    xp: 14,
    lines: [
      "🍜 Slurp slurp! Ramen quentinho é o melhor combustível do mundo!",
      "🍜 Que delícia! Ramen assim me faz sonhar com viagens e aventuras...",
    ],
  },
  bolo: {
    label: "Bolo de morango 🍰",
    hunger: 16,
    happiness: 16,
    xp: 10,
    lines: [
      "🍰 Bolo de morango!! Você sabe como me fazer feliz, né?",
      "🍰 Doçura em forma de bolo! Minha barriguinha e meu coração agradecem!",
    ],
  },
  cafe: {
    label: "Café com leite ☕",
    hunger: 8,
    happiness: 8,
    xp: 8,
    lines: [
      "☕ Café com leite quentinho! Agora tô com a energia lá em cima!",
      "☕ Humm, que delícia! Energia de aventura recarregada!",
    ],
  },
};

const GAMES: Record<string, { label: string; happiness: number; energy: number; xp: number; affection: number; lines: string[] }> = {
  dancar: {
    label: "Dançar 💃",
    happiness: 18,
    energy: -14,
    xp: 14,
    affection: 4,
    lines: [
      "💃 Dancei até cansar de tanta alegria! De novo, de novo!",
      "💃 Um, dois, três e gira! Sou uma estrela!",
    ],
  },
  explorar: {
    label: "Explorar o jardim 🗺️",
    happiness: 14,
    energy: -18,
    xp: 18,
    affection: 3,
    lines: [
      "🗺️ Explorei atrás do vasinho e achei uma joaninha! Aventura completa!",
      "🗺️ Nenhum cantinho fica sem explorar quando eu entro em modo aventura!",
    ],
  },
  bolinha: {
    label: "Brincar de bolinha ⚽",
    happiness: 16,
    energy: -12,
    xp: 12,
    affection: 5,
    lines: [
      "⚽ Peguei! Peguei! Ninguém me vence na bolinha!",
      "⚽ Uau, que brincadeira boa! Tô me sentindo imbatível!",
    ],
  },
};

function pick(lines: string[]): string {
  return lines[Math.floor(Math.random() * lines.length)] ?? lines[0]!;
}

const MOOD_ART: { key: "happy" | "hungry" | "sleepy" | "playful"; pose: string }[] = [
  { key: "happy", pose: "cheerful and happy, waving hello with a big warm smile" },
  { key: "playful", pose: "super excited and playful, jumping in the air with joy, full of energy" },
  { key: "hungry", pose: "hungry, holding its tummy with both hands, pleading cute eyes" },
  { key: "sleepy", pose: "very sleepy, yawning widely with droopy eyelids, drowsy and cozy" },
];

export const Actions = {
  getState: defineAction({
    description: "Returns the Tamagotchi companion's current state: whether it has hatched, its generated mood art, stats after time decay, stage, mood and recent chat.",
    request: z.object({}),
    response: stateResponse,
    async handler(ctx): Promise<z.infer<typeof stateResponse>> {
      return buildState(ctx, null);
    },
  }),

  hatch: defineAction({
    description: "Hatches the egg: saves the companion's name and persona description, generates its four mood portraits from that description, and starts its life.",
    request: z.object({
      name: z.string().trim().min(1).max(30),
      description: z.string().trim().min(10).max(600),
    }),
    response: stateResponse,
    async handler(ctx, args): Promise<z.infer<typeof stateResponse>> {
      const existing = await ensurePet(ctx);
      if (existing.hatched) {
        throw new Error("Seu companheiro já nasceu! Recarrega a página pra ver ele. 🐣");
      }
      const style =
        "Adorable chibi Tamagotchi-style virtual pet character illustration, big head and tiny body, soft rounded shapes, clean flat colors with gentle shading, full body, centered, plain soft cream background, no text, no watermark, no letters. The character is exactly this, and must look the same in every portrait: " +
        args.description;
      const keys: Partial<Record<"happy" | "hungry" | "sleepy" | "playful", string | null>> = {};
      for (const art of MOOD_ART) {
        try {
          const media = await ctx.tool.generate_media(`${style}. Pose and expression: ${art.pose}.`, {
            key: `companion/${art.key}`,
          });
          keys[art.key] = media.blobKey;
        } catch {
          keys[art.key] = null;
        }
      }
      const now = new Date();
      await savePet(ctx, {
        hatched: 1,
        companionName: args.name,
        personaDesc: args.description,
        imgHappyKey: keys.happy ?? null,
        imgHungryKey: keys.hungry ?? null,
        imgSleepyKey: keys.sleepy ?? null,
        imgPlayfulKey: keys.playful ?? null,
        bornAt: now,
        lastTickAt: now,
      });
      const greeting = `Oii! Eu sou ${args.name} e acabei de sair do ovo! 🐣✨ Me alimenta, brinca comigo e conversa comigo pra eu crescer forte!`;
      const db = ctx.db<typeof schema>();
      await db.insert(schema.chatMessages).values({ role: "miku", text: greeting });
      ctx.invalidateQueries();
      return buildState(ctx, greeting);
    },
  }),

  feed: defineAction({
    description: "Feeds the companion one of the available foods, raising hunger/happiness and XP.",
    request: z.object({ food: z.enum(["onigiri", "ramen", "bolo", "cafe"]) }),
    response: stateResponse,
    async handler(ctx, args): Promise<z.infer<typeof stateResponse>> {
      let pet = await ensurePet(ctx);
      pet = await applyDecay(ctx, pet);
      requireHatched(pet);
      if (pet.isSleeping) throw new Error("Seu companheiro está dormindo. Acorda ele primeiro pra comer!");
      const food = FOODS[args.food]!;
      const xp = pet.xp + food.xp;
      const reaction = pick(food.lines);
      const db = ctx.db<typeof schema>();
      await savePet(ctx, {
        hunger: clamp(pet.hunger + food.hunger),
        happiness: clamp(pet.happiness + food.happiness),
        xp,
        level: levelFromXp(xp),
        totalFeeds: pet.totalFeeds + 1,
        lastFedAt: new Date(),
        lastTickAt: new Date(),
      });
      await db.insert(schema.chatMessages).values({ role: "miku", text: reaction });
      ctx.invalidateQueries();
      return buildState(ctx, reaction);
    },
  }),

  play: defineAction({
    description: "Plays a game with the companion, raising happiness/affection and XP at an energy cost.",
    request: z.object({ game: z.enum(["dancar", "explorar", "bolinha"]) }),
    response: stateResponse,
    async handler(ctx, args): Promise<z.infer<typeof stateResponse>> {
      let pet = await ensurePet(ctx);
      pet = await applyDecay(ctx, pet);
      requireHatched(pet);
      if (pet.isSleeping) throw new Error("Seu companheiro está dormindo. Acorda ele primeiro pra brincar!");
      if (pet.energy < 15) throw new Error("Seu companheiro está exausto! Deixa ele descansar um pouquinho primeiro.");
      const game = GAMES[args.game]!;
      const xp = pet.xp + game.xp;
      const reaction = pick(game.lines);
      const db = ctx.db<typeof schema>();
      await savePet(ctx, {
        happiness: clamp(pet.happiness + game.happiness),
        energy: clamp(pet.energy + game.energy),
        affection: clamp(pet.affection + game.affection),
        xp,
        level: levelFromXp(xp),
        totalPlays: pet.totalPlays + 1,
        lastPlayedAt: new Date(),
        lastTickAt: new Date(),
      });
      await db.insert(schema.chatMessages).values({ role: "miku", text: reaction });
      ctx.invalidateQueries();
      return buildState(ctx, reaction);
    },
  }),

  pet: defineAction({
    description: "Pets/caresses the companion, raising affection and happiness a little.",
    request: z.object({}),
    response: stateResponse,
    async handler(ctx): Promise<z.infer<typeof stateResponse>> {
      let petRow = await ensurePet(ctx);
      petRow = await applyDecay(ctx, petRow);
      requireHatched(petRow);
      const lines = petRow.isSleeping
        ? ["💤 ...hum... carinho até dormindo é bom... zzz", "💤 Você fez cafuné e eu sorri dormindo..."]
        : [
            "💜 Hehe! Cafuné é meu ponto fraco!",
            "💜 Aaaah, que carinho bom! Meu coraçãozinho fez tum-tum!",
            "💜 Você é a melhor pessoa cuidadora do mundo!",
          ];
      const reaction = pick(lines);
      const xp = petRow.xp + 6;
      const db = ctx.db<typeof schema>();
      await savePet(ctx, {
        affection: clamp(petRow.affection + 7),
        happiness: clamp(petRow.happiness + 5),
        xp,
        level: levelFromXp(xp),
        totalPets: petRow.totalPets + 1,
        lastTickAt: new Date(),
      });
      await db.insert(schema.chatMessages).values({ role: "miku", text: reaction });
      ctx.invalidateQueries();
      return buildState(ctx, reaction);
    },
  }),

  toggleSleep: defineAction({
    description: "Puts the companion to sleep or wakes it up. While sleeping its energy recovers over time.",
    request: z.object({}),
    response: stateResponse,
    async handler(ctx): Promise<z.infer<typeof stateResponse>> {
      let petRow = await ensurePet(ctx);
      petRow = await applyDecay(ctx, petRow);
      requireHatched(petRow);
      const goingToSleep = petRow.isSleeping === 0;
      const reaction = goingToSleep
        ? "🌙 Boa noite... vou sonhar com aventuras e onigiri... zzz"
        : "☀️ Bom diaaa! Dormi super bem e acordei com tudo pra brincar!";
      const db = ctx.db<typeof schema>();
      await savePet(ctx, {
        isSleeping: goingToSleep ? 1 : 0,
        energy: goingToSleep ? petRow.energy : clamp(petRow.energy + 10),
        happiness: clamp(petRow.happiness + (goingToSleep ? 0 : 6)),
        lastTickAt: new Date(),
      });
      await db.insert(schema.chatMessages).values({ role: "miku", text: reaction });
      ctx.invalidateQueries();
      return buildState(ctx, reaction);
    },
  }),

  chat: defineAction({
    description: "Sends a chat message to the companion and returns its in-character reply, based on the persona described at hatch time, plus updated state.",
    request: z.object({ message: z.string().trim().min(1).max(500) }),
    response: stateResponse,
    async handler(ctx, args): Promise<z.infer<typeof stateResponse>> {
      let petRow = await ensurePet(ctx);
      petRow = await applyDecay(ctx, petRow);
      requireHatched(petRow);
      const db = ctx.db<typeof schema>();
      await db.insert(schema.chatMessages).values({ role: "user", text: args.message });

      const name = petRow.companionName ?? "Companheiro";
      const persona = petRow.personaDesc ?? "um companheirinho virtual fofo e animado";
      const m = moodFor(petRow);
      const recent = await loadMessages(ctx);
      const history = recent
        .slice(-8)
        .map((r) => `${r.role === "user" ? "Cuidador" : name}: ${r.text}`)
        .join("\n");

      let reply: string;
      try {
        reply = await ctx.inference.complete(
          `Conversa recente:\n${history}\n\nNova mensagem do cuidador: ${args.message}\n\nResponda como ${name}.`,
          {
            system:
              `Você é ${name}, um companheirinho virtual estilo Tamagotchi que mora num aparelhinho de bolso e acabou de nascer de um ovo. Quem você é, sua aparência e seu jeito: ${persona}. Você é carinhoso, animado, um pouco aventureiro e fala português brasileiro informal e fofo, com no máximo um ou dois emojis. Responda em 1 a 3 frases curtas, como uma mensagem de chat. Nunca diga que é um modelo de IA ou quebre o personagem. ` +
              `Seu estado agora: fome ${petRow.hunger}/100, energia ${petRow.energy}/100, felicidade ${petRow.happiness}/100, humor: ${m.label}${petRow.isSleeping ? ", e você está dormindo (responda sonolento, como quem acordou rapidinho)" : ""}. Reflita esse estado na resposta quando fizer sentido (ex.: se estiver faminto, pode pedir comida de brincadeira).`,
            schema: z.string(),
          },
        );
        reply = reply.trim().slice(0, 600);
        if (!reply) throw new Error("empty reply");
      } catch {
        const fallbacks = [
          "Hehe, ouvi você! Minha cabecinha de Tamagotchi tá processando... mas meu carinho por você é instantâneo! 💜",
          "Você falando comigo já melhora meu dia inteiro! ✨",
          "Tô aqui, tô aqui! Adoro quando você vem conversar comigo!",
        ];
        reply = pick(fallbacks);
      }

      await db.insert(schema.chatMessages).values({ role: "miku", text: reply });
      const xp = petRow.xp + 8;
      await savePet(ctx, {
        affection: clamp(petRow.affection + 3),
        happiness: clamp(petRow.happiness + 4),
        xp,
        level: levelFromXp(xp),
        totalChats: petRow.totalChats + 1,
        lastTickAt: new Date(),
      });
      ctx.invalidateQueries();
      return buildState(ctx, reply);
    },
  }),
} satisfies ActionsModule;
