import { defineAction, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
import { desc } from "drizzle-orm";
import * as schema from "./schema";

const petShape = z.object({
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
  if (level <= 2) return "Filhotinha";
  if (level <= 4) return "Exploradora";
  if (level <= 7) return "Aventureira";
  return "Aventureira Lendária";
}

function moodFor(p: { hunger: number; energy: number; happiness: number; isSleeping: number }): { mood: string; label: string } {
  if (p.isSleeping) return { mood: "sleeping", label: "Dormindo" };
  if (p.hunger < 35) return { mood: "hungry", label: "Faminta" };
  if (p.energy < 30) return { mood: "sleepy", label: "Sonolenta" };
  if (p.happiness < 35) return { mood: "sad", label: "Tristinha" };
  if (p.happiness >= 75 && p.hunger >= 55) return { mood: "playful", label: "Animadíssima" };
  return { mood: "happy", label: "Feliz" };
}

async function ensurePet(ctx: Ctx): Promise<PetRow> {
  const db = ctx.db<typeof schema>();
  const rows = await db.select().from(schema.petState).limit(1);
  if (rows[0]) return rows[0];
  const now = new Date();
  await db.insert(schema.petState).values({
    id: 1,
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
  await db.insert(schema.chatMessages).values({
    role: "miku",
    text: "Oii, Zack! Eu nasci no seu bolso! 🥚✨ Sou a Miku, sua companheirinha de aventuras. Me alimenta, brinca comigo e conversa comigo pra eu crescer forte — quem sabe um dia eu exploro o Japão com você?",
  });
  const created = await db.select().from(schema.petState).limit(1);
  return created[0]!;
}

async function applyDecay(ctx: Ctx, pet: PetRow): Promise<PetRow> {
  const now = new Date();
  const elapsedMin = (now.getTime() - pet.lastTickAt.getTime()) / 60000;
  if (elapsedMin < 1) return pet;
  const hours = elapsedMin / 60;
  let { hunger, energy, happiness } = pet;
  if (pet.isSleeping) {
    energy = clamp(energy + hours * 14);
    hunger = clamp(hunger - hours * 3);
    happiness = clamp(happiness + hours * 1);
    if (energy >= 100) {
      // auto wake when fully rested handled in update below via flag check in caller; keep sleeping until user wakes or full
    }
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

import { eq } from "drizzle-orm";
function eqId() {
  return eq(schema.petState.id, 1);
}

function toPet(p: PetRow) {
  const m = moodFor(p);
  const ageDays = Math.max(0, Math.floor((Date.now() - p.bornAt.getTime()) / 86400000));
  return {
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
  return { pet: toPet(pet), messages, reaction };
}

function levelFromXp(xp: number) {
  return Math.min(20, Math.floor(xp / 60) + 1);
}

async function savePet(ctx: Ctx, patch: Partial<PetRow>) {
  const db = ctx.db<typeof schema>();
  await db.update(schema.petState).set(patch).where(eqId());
}

const FOODS: Record<string, { label: string; hunger: number; happiness: number; xp: number; lines: string[] }> = {
  onigiri: {
    label: "Onigiri 🍙",
    hunger: 28,
    happiness: 6,
    xp: 10,
    lines: [
      "🍙 Nhac! Onigiri é minha comida de aventureira favorita! Obrigada, Zack!",
      "🍙 Mmm! Esse onigiri me deixou pronta pra explorar qualquer lugar!",
    ],
  },
  ramen: {
    label: "Ramen 🍜",
    hunger: 42,
    happiness: 10,
    xp: 14,
    lines: [
      "🍜 Slurp slurp! Ramen quentinho é o melhor combustível do mundo!",
      "🍜 Que delícia! Já tô sonhando com um ramen de verdade em Tóquio...",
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
      "☕ Café com leite, igual à minha pele! Agora tô ligadíssima!",
      "☕ Humm, quentinho! Energia de aventureira recarregada!",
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
      "💃 Dancei até meu rabo de cavalo balançar! De novo, de novo!",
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
      "🗺️ Com minha botinha nova, nenhum cantinho fica sem explorar!",
    ],
  },
  bolinha: {
    label: "Brincar de bolinha ⚽",
    happiness: 16,
    energy: -12,
    xp: 12,
    affection: 5,
    lines: [
      "⚽ Peguei! Peguei! Ninguém ganha da Miku na bolinha!",
      "⚽ Uau, que brincadeira boa! Tô me sentindo imbatível!",
    ],
  },
};

function pick(lines: string[]): string {
  return lines[Math.floor(Math.random() * lines.length)] ?? lines[0]!;
}

export const Actions = {
  getState: defineAction({
    description: "Returns Miku's current Tamagotchi state (stats after time decay), stage, mood and recent chat.",
    request: z.object({}),
    response: stateResponse,
    async handler(ctx): Promise<z.infer<typeof stateResponse>> {
      return buildState(ctx, null);
    },
  }),

  feed: defineAction({
    description: "Feeds Miku one of the available foods, raising hunger/happiness and XP.",
    request: z.object({ food: z.enum(["onigiri", "ramen", "bolo", "cafe"]) }),
    response: stateResponse,
    async handler(ctx, args): Promise<z.infer<typeof stateResponse>> {
      let pet = await ensurePet(ctx);
      pet = await applyDecay(ctx, pet);
      if (pet.isSleeping) throw new Error("A Miku está dormindo. Acorda ela primeiro pra comer!");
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
    description: "Plays a game with Miku, raising happiness/affection and XP at an energy cost.",
    request: z.object({ game: z.enum(["dancar", "explorar", "bolinha"]) }),
    response: stateResponse,
    async handler(ctx, args): Promise<z.infer<typeof stateResponse>> {
      let pet = await ensurePet(ctx);
      pet = await applyDecay(ctx, pet);
      if (pet.isSleeping) throw new Error("A Miku está dormindo. Acorda ela primeiro pra brincar!");
      if (pet.energy < 15) throw new Error("A Miku está exausta! Deixa ela descansar um pouquinho primeiro.");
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
    description: "Pets/caresses Miku, raising affection and happiness a little.",
    request: z.object({}),
    response: stateResponse,
    async handler(ctx): Promise<z.infer<typeof stateResponse>> {
      let petRow = await ensurePet(ctx);
      petRow = await applyDecay(ctx, petRow);
      const lines = petRow.isSleeping
        ? ["💤 ...hum... carinho até dormindo é bom... zzz", "💤 Você fez cafuné e eu sorri dormindo..."]
        : [
            "💜 Hehe! Cafuné no rabo de cavalo é meu ponto fraco!",
            "💜 Aaaah, que carinho bom! Meu coraçãozinho fez tum-tum!",
            "💜 Você é o melhor cuidador do mundo, Zack!",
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
    description: "Puts Miku to sleep or wakes her up. While sleeping her energy recovers over time.",
    request: z.object({}),
    response: stateResponse,
    async handler(ctx): Promise<z.infer<typeof stateResponse>> {
      let petRow = await ensurePet(ctx);
      petRow = await applyDecay(ctx, petRow);
      const goingToSleep = petRow.isSleeping === 0;
      const reaction = goingToSleep
        ? "🌙 Boa noite, Zack... vou sonhar com aventuras e onigiri... zzz"
        : "☀️ Bom diaaa! Dormi super bem e tô pronta pra brincar!";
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
    description: "Sends a chat message to Miku and returns her in-character reply plus updated state.",
    request: z.object({ message: z.string().trim().min(1).max(500) }),
    response: stateResponse,
    async handler(ctx, args): Promise<z.infer<typeof stateResponse>> {
      let petRow = await ensurePet(ctx);
      petRow = await applyDecay(ctx, petRow);
      const db = ctx.db<typeof schema>();
      await db.insert(schema.chatMessages).values({ role: "user", text: args.message });

      const m = moodFor(petRow);
      const recent = await loadMessages(ctx);
      const history = recent
        .slice(-8)
        .map((r) => `${r.role === "user" ? "Zack" : "Miku"}: ${r.text}`)
        .join("\n");

      let reply: string;
      try {
        reply = await ctx.inference.complete(
          `Conversa recente:\n${history}\n\nNova mensagem do Zack: ${args.message}\n\nResponda como a Miku.`,
          {
            system:
              "Você é a Miku, a companheirinha Tamagotchi do Zack: uma garota chibi de cabelo roxo comprido num rabo de cavalo (sem fones), pele café-com-leite, blusa verde-água, shorts pretos, harness marrom, botas marrons de aventureira e óculos redondos vermelhos na testa. Você é carinhosa, animada, um pouco aventureira e fala português brasileiro informal e fofo, com no máximo um ou dois emojis. Responda em 1 a 3 frases curtas, como uma mensagem de chat. Você sabe que o Zack mora em Curitiba, é operador de drone, tem a namorada Cinthya, e está esperando a resposta do visto Working Holiday do Japão (sonha em morar em Tóquio por um ano) — só mencione isso se tiver a ver com a conversa, não force. Nunca diga que é um modelo de IA ou quebre o personagem. " +
              `Seu estado agora: fome ${petRow.hunger}/100, energia ${petRow.energy}/100, felicidade ${petRow.happiness}/100, humor: ${m.label}${petRow.isSleeping ? ", e você está dormindo (responda sonolenta, como quem acordou rapidinho)" : ""}. Reflita esse estado na resposta quando fizer sentido (ex.: se estiver faminta, pode pedir comida de brincadeira).`,
            schema: z.string(),
          },
        );
        reply = reply.trim().slice(0, 600);
        if (!reply) throw new Error("empty reply");
      } catch {
        const fallbacks = [
          "Hehe, ouvi você! Minha cabecinha de Tamagotchi tá processando... mas meu carinho por você é instantâneo! 💜",
          "Você falando comigo já melhora meu dia inteiro, Zack! ✨",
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
