import { defineAction, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
import { desc, eq } from "drizzle-orm";
import * as schema from "./schema";

const petShape = z.object({
  hatched: z.boolean(),
  mode: z.string().nullable(),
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
  missions: z.object({
    items: z.array(
      z.object({
        key: z.string(),
        emoji: z.string(),
        label: z.string(),
        target: z.number(),
        progress: z.number(),
        done: z.boolean(),
      }),
    ),
    allDone: z.boolean(),
    giftClaimed: z.boolean(),
    streak: z.number(),
    bestStreak: z.number(),
    totalGifts: z.number(),
  }),
  coins: z.number(),
  minigamesLeftToday: z.number(),
  visitorNote: z.string().nullable(),
  album: z.object({
    tracks: z.array(
      z.object({
        key: z.string(),
        emoji: z.string(),
        title: z.string(),
        found: z.number(),
        total: z.number(),
        missing: z.number(),
        complete: z.boolean(),
        items: z.array(
          z.object({
            key: z.string(),
            emoji: z.string(),
            name: z.string(),
            detail: z.string(),
            found: z.boolean(),
          }),
        ),
      }),
    ),
  }),
  diary: z.array(
    z.object({
      id: z.number(),
      kind: z.string(),
      text: z.string(),
      date: z.string(),
    }),
  ),
  shop: z.object({
    items: z.array(
      z.object({
        key: z.string(),
        emoji: z.string(),
        name: z.string(),
        blurb: z.string(),
        price: z.number(),
        category: z.string(),
        slot: z.string(),
        seasonal: z.boolean(),
        owned: z.boolean(),
        equipped: z.boolean(),
      }),
    ),
  }),
  christmas: z.object({
    active: z.boolean(),
    daysUntil: z.number().nullable(),
    todayDay: z.number().nullable(),
    adventOpenedCount: z.number(),
    doors: z.array(
      z.object({
        day: z.number(),
        emoji: z.string(),
        label: z.string(),
        coins: z.number(),
        xp: z.number(),
        opened: z.boolean(),
        available: z.boolean(),
      }),
    ),
  }),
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

// Game modes, chosen on the setup screen before the egg and switchable later
// in Settings: "economia" (token-saving: a ready-made standard companion,
// drawn client-side as SVG — no image is ever generated) and "generativo"
// (the companion's portraits are generated from the player's own Muse
// description at hatch and at every evolution stage). Pets hatched before
// this setting existed have game_mode null and behave as "generativo".
const STANDARD_PERSONA =
  "um companheirinho virtual redondinho e fofinho de cor violeta, com orelhinhas de estrelinha, um brotinho na cabecinha e bochechas rosadas — o personagem padrão do jogo: simpático, curioso, carinhoso e sempre animado pra uma aventurinha";

// ---- Atualização de Natal 🎄 ----
// A temporada natalina vai de 1 a 26 de dezembro (fuso do cuidador,
// America/Sao_Paulo): a telinha ganha neve e luzinhas, o calendário do
// advento abre uma portinha por dia (dias passados podem ser abertos depois
// — sem castigo, no espírito gentil do jogo), e comidas, itens, um lugar e
// uma visitante especiais entram em cena. Fora de dezembro, as entradas
// sazonais do álbum somem da contagem (a menos que já tenham sido
// descobertas), pra nenhuma trilha ficar impossível de completar.
function spParts(now = new Date()): { year: number; month: number; day: number } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? "0");
  return { year: get("year"), month: get("month"), day: get("day") };
}

function isChristmasSeason(now = new Date()): boolean {
  const { month, day } = spParts(now);
  return month === 12 && day >= 1 && day <= 26;
}

function daysUntilChristmas(now = new Date()): number | null {
  const { month, day } = spParts(now);
  if (month === 12 && day <= 25) return 25 - day;
  return null;
}

// Uma surpresinha por portinha: moedinhas + XP + uma lembrancinha natalina.
// O dia 25 é o presentão (e ainda rende o gorro de Papai Noel da lojinha).
const ADVENT_DOORS: { emoji: string; label: string; coins: number; xp: number }[] = [
  { emoji: "⭐", label: "uma estrelinha dourada pra pendurar na árvore", coins: 8, xp: 5 },
  { emoji: "🍬", label: "uma bengalinha doce de hortelã", coins: 6, xp: 4 },
  { emoji: "🔔", label: "um sininho que toca baixinho", coins: 8, xp: 5 },
  { emoji: "🕯️", label: "uma velinha com cheiro de canela", coins: 7, xp: 5 },
  { emoji: "🧦", label: "uma meiazinha listrada pra lareira", coins: 9, xp: 6 },
  { emoji: "❄️", label: "um floco de neve que nunca derrete", coins: 8, xp: 6 },
  { emoji: "🎀", label: "um lacinho vermelho de veludo", coins: 9, xp: 6 },
  { emoji: "🍪", label: "um biscoitinho de gengibre sorrindo", coins: 10, xp: 6 },
  { emoji: "🦌", label: "um desenho de uma rena com nariz brilhante", coins: 9, xp: 7 },
  { emoji: "🎄", label: "uma mini árvore de Natal de papel", coins: 10, xp: 7 },
  { emoji: "☃️", label: "um bonequinho de neve de pelúcia", coins: 10, xp: 7 },
  { emoji: "🍫", label: "um chocolate quente com marshmallow", coins: 11, xp: 7 },
  { emoji: "🛷", label: "um trenózinho de brinquedo", coins: 11, xp: 8 },
  { emoji: "🎶", label: "uma caixinha de música com cantiga de Natal", coins: 12, xp: 8 },
  { emoji: "🧸", label: "um ursinho de cachecol vermelho", coins: 12, xp: 8 },
  { emoji: "🍊", label: "uma laranja com cravos, cheirinho de Natal", coins: 11, xp: 8 },
  { emoji: "✨", label: "um punhado de glitter de estrela", coins: 12, xp: 9 },
  { emoji: "📮", label: "um cartão de Natal escrito com carinho", coins: 13, xp: 9 },
  { emoji: "🧣", label: "um cachecolzinho verde de tricô", coins: 13, xp: 9 },
  { emoji: "🍰", label: "uma fatia de bolo de frutas cristalizadas", coins: 14, xp: 9 },
  { emoji: "🎁", label: "um presentinho surpresa bem embrulhado", coins: 14, xp: 10 },
  { emoji: "🌟", label: "a estrela do topo da árvore, brilhando", coins: 15, xp: 10 },
  { emoji: "🦉", label: "um bilhete da corujinha: 'o Natal é estar junto'", coins: 15, xp: 10 },
  { emoji: "🕊️", label: "uma pombinha branca da paz", coins: 16, xp: 11 },
  { emoji: "🎅", label: "o presentão de Natal, com um abraço apertado", coins: 50, xp: 30 },
];

// Growth stages. Each stage has its own set of mood portraits, generated
// from the persona the player described at hatch time, so the companion
// keeps its identity (hair, colors, style, features) while visibly growing.
const STAGES = [
  {
    key: "filhotinho",
    name: "Filhotinho",
    growth:
      "a tiny baby version of the character: very small, chubby and round, huge sparkling eyes, just hatched, innocent and extra cute",
  },
  {
    key: "explorador",
    name: "Explorador",
    growth:
      "the same character a little older, a curious young explorer kid: slightly bigger and braver, bright curious eyes, eager for small adventures",
  },
  {
    key: "aventureiro",
    name: "Aventureiro",
    growth:
      "the same character grown into a confident young adventurer: taller, braver posture, adventurous spirit, with explorer gear and details that match its personality",
  },
  {
    key: "lendario",
    name: "Aventureiro Lendário",
    growth:
      "the same character in its fully grown final form: a mature, confident legendary adventurer, experienced and majestic, the most grown-up version of itself",
  },
] as const;

type StageKey = (typeof STAGES)[number]["key"];

function stageIndexForLevel(level: number): number {
  if (level <= 2) return 0;
  if (level <= 4) return 1;
  if (level <= 7) return 2;
  return 3;
}

function stageForLevel(level: number): string {
  return STAGES[stageIndexForLevel(level)]!.name;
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

type MissionKey = "feed" | "play" | "pet" | "chat" | "sleep";

const MISSION_POOL: { key: MissionKey; emoji: string; label: string; target: number }[] = [
  { key: "feed", emoji: "🍙", label: "Alimentar", target: 2 },
  { key: "play", emoji: "🎮", label: "Brincar", target: 1 },
  { key: "pet", emoji: "🤲", label: "Fazer carinho", target: 3 },
  { key: "chat", emoji: "💬", label: "Conversar", target: 2 },
  { key: "sleep", emoji: "🌙", label: "Colocar pra dormir", target: 1 },
];

type ShopCategory = "wear" | "room";

const SHOP_ITEMS: {
  key: string;
  emoji: string;
  name: string;
  blurb: string;
  price: number;
  category: ShopCategory;
  slot: "head" | "face" | "neck" | "body" | "room";
  seasonal?: boolean;
}[] = [
  { key: "lacinho", emoji: "🎀", name: "Lacinho roxo", blurb: "Um lacinho fofo pra prender o cabelinho.", price: 30, category: "wear", slot: "head" },
  { key: "vasinho", emoji: "🪴", name: "Vasinho de plantinha", blurb: "Uma plantinha pra fazer companhia no quartinho.", price: 35, category: "room", slot: "room" },
  { key: "bone", emoji: "🧢", name: "Boné de aventureiro", blurb: "Pra explorar sem o sol atrapalhar.", price: 40, category: "wear", slot: "head" },
  { key: "quadrinho", emoji: "🖼️", name: "Quadrinho de aventura", blurb: "Um mapa emoldurado pra parede do quartinho.", price: 40, category: "room", slot: "room" },
  { key: "cachecol", emoji: "🧣", name: "Cachecol quentinho", blurb: "Abraço em forma de lã nos dias frios.", price: 45, category: "wear", slot: "neck" },
  { key: "luminaria", emoji: "💡", name: "Luminária aconchegante", blurb: "Uma luzinha quentinha pro quartinho.", price: 45, category: "room", slot: "room" },
  { key: "oculos", emoji: "🕶️", name: "Óculos de sol estilosos", blurb: "Estilo de sobra pra qualquer aventura.", price: 50, category: "wear", slot: "face" },
  { key: "mochilinha", emoji: "🎒", name: "Mochilinha de exploração", blurb: "Cabe onigiri, mapa e todos os tesourinhos.", price: 60, category: "wear", slot: "body" },
  // Edição de Natal 🎄 — ficam na lojinha o ano todo depois de lançados,
  // sem pressa e sem medo de perder: quem chegar depois também consegue.
  { key: "gorro-natal", emoji: "🎅", name: "Gorro de Papai Noel", blurb: "Vermelhinho, com pompom. Ho ho ho!", price: 55, category: "wear", slot: "head", seasonal: true },
  { key: "meias-lareira", emoji: "🧦", name: "Meias na lareira", blurb: "Penduradinhas, esperando o Papai Noel passar.", price: 40, category: "room", slot: "room", seasonal: true },
  { key: "boneco-neve", emoji: "⛄", name: "Boneco de neve", blurb: "Um amiguinho de neve que nunca derrete no quartinho.", price: 50, category: "room", slot: "room", seasonal: true },
  { key: "arvore-natal", emoji: "🎄", name: "Árvore de Natal", blurb: "Cheia de luzinhas e bolinhas coloridas pro quartinho.", price: 70, category: "room", slot: "room", seasonal: true },
];

function parseInventory(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const valid = new Set(SHOP_ITEMS.map((i) => i.key));
    return parsed.filter((k): k is string => typeof k === "string" && valid.has(k));
  } catch {
    return [];
  }
}

function shopView(p: PetRow) {
  const owned = new Set(parseInventory(p.inventory));
  return {
    items: SHOP_ITEMS.map((i) => ({
      key: i.key,
      emoji: i.emoji,
      name: i.name,
      blurb: i.blurb,
      price: i.price,
      category: i.category as string,
      slot: i.slot as string,
      seasonal: i.seasonal === true,
      owned: owned.has(i.key),
      equipped:
        i.category === "room" ? owned.has(i.key) : p.equippedAccessory === i.key,
    })),
  };
}

const CHRISTMAS_GIFTS: { emoji: string; name: string }[] = [
  { emoji: "🎄", name: "uma bolinha de Natal brilhante" },
  { emoji: "🍬", name: "uma bengalinha doce" },
  { emoji: "⭐", name: "uma estrelinha dourada" },
  { emoji: "🧦", name: "uma meiazinha de Natal" },
  { emoji: "🔔", name: "um sininho natalino" },
  { emoji: "❄️", name: "um floco de neve que nunca derrete" },
];

const DAILY_GIFTS: { emoji: string; name: string }[] = [
  { emoji: "🐚", name: "uma conchinha brilhante" },
  { emoji: "🌸", name: "uma florzinha roxa" },
  { emoji: "💌", name: "um bilhetinho carinhoso" },
  { emoji: "🪨", name: "uma pedrinha em forma de coração" },
  { emoji: "⭐", name: "uma estrelinha de papel" },
  { emoji: "🍀", name: "um trevinho de quatro folhas" },
  { emoji: "🪶", name: "uma peninha azul de passarinho" },
];

// ---- Álbum de descobertas: 3 trilhas leves (lugares, comidas, visitantes) ----

const PLACES: { key: string; emoji: string; name: string; line: string; seasonal?: boolean }[] = [
  { key: "jardim", emoji: "🌷", name: "Jardim florido", line: "Cheirei todas as flores e fiz amizade com uma joaninha!" },
  { key: "cozinha", emoji: "🍳", name: "Cozinha aconchegante", line: "Segui o cheirinho bom e achei a cozinha — meu lugar favorito depois do quartinho!" },
  { key: "telhado", emoji: "🌇", name: "Telhado ao entardecer", line: "Do telhado dá pra ver o céu inteiro pintado de laranja. Que vista!" },
  { key: "parque", emoji: "🌳", name: "Parque das árvores grandes", line: "Corri entre as árvores e rolei na grama fofinha!" },
  { key: "biblioteca", emoji: "📚", name: "Biblioteca silenciosa", line: "Li um livro de aventuras bem baixinho, pra não acordar as histórias." },
  { key: "praia", emoji: "🏖️", name: "Prainha de rio", line: "Molhei os pezinhos e achei uma conchinha em forma de estrela!" },
  { key: "mercado", emoji: "🧺", name: "Mercadinho da esquina", line: "Tantas cores e cheiros! Quase comprei tudo com os olhos." },
  { key: "lago", emoji: "🦆", name: "Lago dos patinhos", line: "Contei sete patinhos e eles me seguiram um pouquinho. Virei líder!" },
  { key: "vila-natal", emoji: "🎄", name: "Vila iluminada de Natal", line: "Mil luzinhas piscando, uma árvore gigante e cheiro de chocolate quente no ar. O Natal chegou!", seasonal: true },
];

const FOOD_ALBUM: { key: string; emoji: string; name: string; seasonal?: boolean }[] = [
  { key: "onigiri", emoji: "🍙", name: "Onigiri" },
  { key: "ramen", emoji: "🍜", name: "Ramen" },
  { key: "bolo", emoji: "🍰", name: "Bolo de morango" },
  { key: "cafe", emoji: "☕", name: "Café com leite" },
  { key: "sorvete", emoji: "🍦", name: "Sorvete" },
  { key: "pizza", emoji: "🍕", name: "Pizza" },
  { key: "pipoca", emoji: "🍿", name: "Pipoca" },
  { key: "cha", emoji: "🍵", name: "Chazinho" },
  { key: "biscoito", emoji: "🍪", name: "Biscoito de gengibre", seasonal: true },
  { key: "chocolate", emoji: "🍫", name: "Chocolate quente", seasonal: true },
];

const VISITORS: { key: string; emoji: string; name: string; mementoEmoji: string; memento: string; rare: boolean; seasonal?: boolean }[] = [
  { key: "joaninha", emoji: "🐞", name: "Joaninha sortuda", mementoEmoji: "🍀", memento: "um trevinho da sorte", rare: false },
  { key: "passarinho", emoji: "🐦", name: "Passarinho cantor", mementoEmoji: "🪶", memento: "uma peninha azul", rare: false },
  { key: "borboleta", emoji: "🦋", name: "Borboleta roxa", mementoEmoji: "🌸", memento: "uma pétala perfumada", rare: false },
  { key: "gatinho", emoji: "🐱", name: "Gatinho da vizinhança", mementoEmoji: "🔔", memento: "um sininho dourado", rare: false },
  { key: "abelha", emoji: "🐝", name: "Abelhinha trabalhadora", mementoEmoji: "🍯", memento: "uma gotinha de mel", rare: false },
  { key: "coruja", emoji: "🦉", name: "Corujinha sábia", mementoEmoji: "📜", memento: "um bilhete com um conselho: 'descanse sem culpa'", rare: true },
  { key: "rena", emoji: "🦌", name: "Rena do Papai Noel", mementoEmoji: "🔔", memento: "um sininho dourado do trenó", rare: false, seasonal: true },
];

type Discoveries = {
  places: Record<string, string>;
  foods: Record<string, string>;
  visitors: Record<string, string>;
  visitorDay: string | null;
  visitorNote: string | null;
  rareWeek: string | null;
  anniversaries: number[];
  lastStage: string | null;
  adventYear: number | null;
  adventOpened: number[];
};

function parseDiscoveries(raw: string | null): Discoveries {
  const empty: Discoveries = {
    places: {},
    foods: {},
    visitors: {},
    visitorDay: null,
    visitorNote: null,
    rareWeek: null,
    anniversaries: [],
    lastStage: null,
    adventYear: null,
    adventOpened: [],
  };
  if (!raw) return empty;
  try {
    const p = JSON.parse(raw) as Partial<Discoveries>;
    const rec = (v: unknown): Record<string, string> =>
      v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, string>) : {};
    return {
      places: rec(p.places),
      foods: rec(p.foods),
      visitors: rec(p.visitors),
      visitorDay: typeof p.visitorDay === "string" ? p.visitorDay : null,
      visitorNote: typeof p.visitorNote === "string" ? p.visitorNote : null,
      rareWeek: typeof p.rareWeek === "string" ? p.rareWeek : null,
      anniversaries: Array.isArray(p.anniversaries)
        ? p.anniversaries.filter((n): n is number => typeof n === "number")
        : [],
      lastStage: typeof p.lastStage === "string" ? p.lastStage : null,
      adventYear: typeof p.adventYear === "number" ? p.adventYear : null,
      adventOpened: Array.isArray(p.adventOpened)
        ? p.adventOpened.filter((n): n is number => typeof n === "number" && n >= 1 && n <= 25)
        : [],
    };
  } catch {
    return empty;
  }
}

function weekKey(dateKey: string): string {
  const ms = Date.parse(`${dateKey}T00:00:00Z`);
  return String(Math.floor(ms / (7 * 86400000)));
}

function visibleCatalog<T extends { key: string; seasonal?: boolean }>(
  catalog: T[],
  foundMap: Record<string, string>,
): T[] {
  const season = isChristmasSeason();
  return catalog.filter((c) => !c.seasonal || season || c.key in foundMap);
}

function albumView(disc: Discoveries) {
  const track = (
    key: string,
    emoji: string,
    title: string,
    catalog: { key: string; emoji: string; name: string; detail: string; seasonal?: boolean }[],
    foundMap: Record<string, string>,
  ) => {
    const items = visibleCatalog(catalog, foundMap).map((c) => ({
      key: c.key,
      emoji: c.emoji,
      name: c.name,
      detail: c.detail,
      found: c.key in foundMap,
    }));
    const found = items.filter((i) => i.found).length;
    return {
      key,
      emoji,
      title,
      found,
      total: items.length,
      missing: items.length - found,
      complete: found === items.length,
      items,
    };
  };
  return {
    tracks: [
      track(
        "places",
        "🗺️",
        "Lugares explorados",
        PLACES.map((p) => ({ key: p.key, emoji: p.emoji, name: p.name, detail: p.line, seasonal: p.seasonal })),
        disc.places,
      ),
      track(
        "foods",
        "🍽️",
        "Comidas provadas",
        FOOD_ALBUM.map((f) => ({ key: f.key, emoji: f.emoji, name: f.name, detail: "Provada e aprovada!", seasonal: f.seasonal })),
        disc.foods,
      ),
      track(
        "visitors",
        "🐾",
        "Visitantes e mementos",
        VISITORS.map((v) => ({
          key: v.key,
          emoji: v.emoji,
          name: v.name,
          detail: `Deixou de memento: ${v.mementoEmoji} ${v.memento}`,
          seasonal: v.seasonal,
        })),
        disc.visitors,
      ),
    ],
  };
}

function christmasView(disc: Discoveries) {
  const { year, month, day } = spParts();
  const active = isChristmasSeason();
  const opened = disc.adventYear === year ? disc.adventOpened : [];
  return {
    active,
    daysUntil: daysUntilChristmas(),
    todayDay: month === 12 ? day : null,
    adventOpenedCount: opened.length,
    doors: ADVENT_DOORS.map((d, i) => {
      const doorDay = i + 1;
      return {
        day: doorDay,
        emoji: d.emoji,
        label: d.label,
        coins: d.coins,
        xp: d.xp,
        opened: opened.includes(doorDay),
        available: active && doorDay <= Math.min(day, 25),
      };
    }),
  };
}

async function addDiary(ctx: Ctx, kind: string, text: string) {
  const db = ctx.db<typeof schema>();
  await db.insert(schema.diaryEntries).values({ kind, text });
}

async function diaryHasKind(ctx: Ctx, kind: string): Promise<boolean> {
  const db = ctx.db<typeof schema>();
  const rows = await db
    .select({ id: schema.diaryEntries.id })
    .from(schema.diaryEntries)
    .where(eq(schema.diaryEntries.kind, kind))
    .limit(1);
  return rows.length > 0;
}

async function loadDiary(ctx: Ctx) {
  const db = ctx.db<typeof schema>();
  const rows = await db
    .select()
    .from(schema.diaryEntries)
    .orderBy(desc(schema.diaryEntries.id))
    .limit(30);
  return rows.map((r) => ({
    id: r.id,
    kind: r.kind,
    text: r.text,
    date: new Intl.DateTimeFormat("pt-BR", {
      timeZone: "America/Sao_Paulo",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    }).format(r.createdAt),
  }));
}

function todayKey(now = new Date()): string {
  // Mission days follow the caretaker's local day (São Paulo).
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

function dayDiff(fromKey: string, toKey: string): number {
  const a = Date.parse(`${fromKey}T00:00:00Z`);
  const b = Date.parse(`${toKey}T00:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b)) return 0;
  return Math.round((b - a) / 86400000);
}

function missionsForDate(dateKey: string) {
  const dayNum = Math.floor(Date.parse(`${dateKey}T00:00:00Z`) / 86400000);
  const start = ((dayNum % MISSION_POOL.length) + MISSION_POOL.length) % MISSION_POOL.length;
  return [0, 1, 3].map((off) => MISSION_POOL[(start + off) % MISSION_POOL.length]!);
}

function parseProgress(raw: string | null): Partial<Record<MissionKey, number>> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const out: Partial<Record<MissionKey, number>> = {};
    for (const m of MISSION_POOL) {
      const v = parsed[m.key];
      if (typeof v === "number" && v > 0) out[m.key] = Math.floor(v);
    }
    return out;
  } catch {
    return {};
  }
}

function bumpProgress(pet: PetRow, key: MissionKey): string {
  const progress = parseProgress(pet.missionProgress);
  progress[key] = (progress[key] ?? 0) + 1;
  return JSON.stringify(progress);
}

function missionsView(p: PetRow) {
  const dateKey = p.missionsDate ?? todayKey();
  const progress = parseProgress(p.missionProgress);
  const items = missionsForDate(dateKey).map((m) => {
    const done = (progress[m.key] ?? 0) >= m.target;
    return {
      key: m.key,
      emoji: m.emoji,
      label: m.label,
      target: m.target,
      progress: Math.min(progress[m.key] ?? 0, m.target),
      done,
    };
  });
  return {
    items,
    allDone: items.every((i) => i.done),
    giftClaimed: p.giftClaimed === 1,
    streak: p.visitStreak,
    bestStreak: p.bestStreak,
    totalGifts: p.totalGifts,
  };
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

async function ensureDaily(ctx: Ctx, pet: PetRow): Promise<PetRow> {
  if (!pet.hatched) return pet;
  const today = todayKey();
  const disc0 = parseDiscoveries(pet.discoveries);
  if (
    pet.missionsDate === today &&
    pet.lastVisitDate === today &&
    pet.minigameDate === today &&
    disc0.visitorDay === today
  ) {
    return pet;
  }
  const patch: Partial<PetRow> = {};
  if (pet.missionsDate !== today) {
    patch.missionsDate = today;
    patch.missionProgress = null;
    patch.giftClaimed = 0;
  }
  if (pet.minigameDate !== today) {
    patch.minigameDate = today;
    patch.minigameCount = 0;
  }
  if (disc0.visitorDay !== today) {
    // A visitor may stop by once a day (Neko Atsume style): it leaves a
    // memento the first time it ever visits. The rare visitor comes at most
    // once a week. Nothing is ever taken away — a day without a visitor is
    // just a quiet day.
    const disc: Discoveries = { ...disc0, visitorDay: today, visitorNote: null };
    const name = pet.companionName ?? "Seu companheiro";
    const roll = Math.random();
    if (roll < 0.55) {
      const wk = weekKey(today);
      const season = isChristmasSeason();
      const rare = VISITORS.find((v) => v.rare)!;
      const commons = VISITORS.filter((v) => !v.rare && (!v.seasonal || season));
      let visitor = commons[Math.floor(Math.random() * commons.length)]!;
      const rena = VISITORS.find((v) => v.key === "rena");
      if (season && rena && Math.random() < 0.4) {
        // Em dezembro a rena do Papai Noel passa bastante por aqui. 🦌
        visitor = rena;
      } else if (disc.rareWeek !== wk && Math.random() < 0.3) {
        visitor = rare;
        disc.rareWeek = wk;
      }
      const isNew = !(visitor.key in disc.visitors);
      if (isNew) disc.visitors = { ...disc.visitors, [visitor.key]: today };
      disc.visitorNote = isNew
        ? `${visitor.emoji} ${visitor.name} visitou ${name} hoje e deixou um memento: ${visitor.mementoEmoji} ${visitor.memento}! Já tá guardado no álbum.`
        : `${visitor.emoji} ${visitor.name} passou pra dar um oi em ${name} hoje!`;
      if (isNew) {
        await addDiary(
          ctx,
          "visitor",
          `${visitor.emoji} Visita nova! ${visitor.name} apareceu e deixou ${visitor.mementoEmoji} ${visitor.memento} de memento.`,
        );
        const totalVisitors = Object.keys(disc.visitors).length;
        if (totalVisitors >= visibleCatalog(VISITORS, disc.visitors).length && !(await diaryHasKind(ctx, "album_visitors"))) {
          await addDiary(ctx, "album_visitors", "🐾 Álbum de visitantes completo! Todos os visitantes já passaram por aqui e deixaram seus mementos.");
        }
      }
    }
    patch.discoveries = JSON.stringify(disc);
  }
  if (pet.lastVisitDate !== today) {
    let streak = pet.visitStreak;
    if (!pet.lastVisitDate) {
      streak = Math.max(1, streak);
    } else {
      const gap = dayDiff(pet.lastVisitDate, today);
      // Gentle streak: a visit today or after a single missed day keeps the
      // sequence growing; longer gaps simply pause it — it never resets.
      if (gap === 1 || gap === 2) streak = streak + 1;
      else if (gap <= 0) streak = Math.max(1, streak);
    }
    patch.visitStreak = streak;
    patch.bestStreak = Math.max(pet.bestStreak, streak);
    patch.lastVisitDate = today;
  }
  if (Object.keys(patch).length === 0) return pet;
  await savePet(ctx, patch);
  const db = ctx.db<typeof schema>();
  const updated = await db.select().from(schema.petState).limit(1);
  return updated[0]!;
}

async function toPet(ctx: Ctx, p: PetRow, diary: Awaited<ReturnType<typeof loadDiary>>) {
  const m = moodFor(p);
  const ageDays = Math.max(0, Math.floor((Date.now() - p.bornAt.getTime()) / 86400000));
  const disc = parseDiscoveries(p.discoveries);
  const urlFor = async (key: string | null) => (key ? await ctx.blobs.getUrl(key) : null);
  // Visual evolution: show the current stage's portraits; any mood that
  // stage doesn't have falls back to the Filhotinho (hatch) portrait.
  const artMap = parseStageArt(p);
  const stageKey = STAGES[stageIndexForLevel(p.level)]!.key;
  const curSet = artMap[stageKey];
  const baseSet = artMap.filhotinho;
  const keyFor = (mood: MoodKey) => curSet?.[mood] ?? baseSet?.[mood] ?? null;
  const [happy, hungry, sleepy, playful] = await Promise.all([
    urlFor(keyFor("happy")),
    urlFor(keyFor("hungry")),
    urlFor(keyFor("sleepy")),
    urlFor(keyFor("playful")),
  ]);
  return {
    hatched: p.hatched === 1,
    mode: p.gameMode,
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
    missions: missionsView(p),
    coins: p.coins,
    minigamesLeftToday: Math.max(0, 3 - p.minigameCount),
    visitorNote: disc.visitorDay === todayKey() ? disc.visitorNote : null,
    album: albumView(disc),
    diary,
    shop: shopView(p),
    christmas: christmasView(disc),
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
  pet = await ensureDaily(ctx, pet);
  if (pet.hatched && pet.personaDesc && pet.gameMode !== "economia") {
    // Visual evolution (Modo Generativo only — in Modo Economia no image is
    // ever generated; the standard character is drawn by the client): the
    // beyond Filhotinho, generate that stage's four mood portraits from its
    // own hatch description — so a level-up visibly grows the pet, and a
    // companion hatched before this feature existed gets the art matching
    // its current stage. Runs once per stage; if every portrait fails,
    // nothing is saved and the hatch art keeps showing (retry next visit).
    const stageIdx = stageIndexForLevel(pet.level);
    if (stageIdx > 0) {
      const artMap = parseStageArt(pet);
      const stageKey = STAGES[stageIdx]!.key;
      if (!artMap[stageKey]) {
        const set = await generateStageArt(ctx, pet.personaDesc, stageKey);
        if (set.happy || set.hungry || set.sleepy || set.playful) {
          artMap[stageKey] = set;
          await savePet(ctx, { stageArt: JSON.stringify(artMap) });
          const db = ctx.db<typeof schema>();
          const refreshed = await db.select().from(schema.petState).limit(1);
          pet = refreshed[0]!;
        }
      }
    }
  }
  if (pet.hatched) {
    // Companions hatched before the diary existed get their birth page
    // written retroactively, dated on the real hatch day.
    if (!(await diaryHasKind(ctx, "birth"))) {
      const name = pet.companionName ?? "Seu companheiro";
      const db = ctx.db<typeof schema>();
      await db.insert(schema.diaryEntries).values({
        kind: "birth",
        text: `🐣 ${name} nasceu! Saiu do ovinho, olhou em volta e sorriu: a aventura começou.`,
        createdAt: pet.bornAt,
      });
    }
    // Adventure diary: age milestones (7 and 30 days of life) are recorded
    // once, in character, the first time the companion reaches them.
    const ageDays = Math.max(0, Math.floor((Date.now() - pet.bornAt.getTime()) / 86400000));
    const disc = parseDiscoveries(pet.discoveries);
    const due = [7, 30].filter((d) => ageDays >= d && !disc.anniversaries.includes(d));
    if (due.length > 0) {
      const name = pet.companionName ?? "Seu companheiro";
      for (const d of due) {
        await addDiary(
          ctx,
          "anniversary",
          d === 7
            ? `🎂 Uma semana de vida! ${name} comemorou com bolo imaginário e uma dancinha de parabéns.`
            : `🎂 Um mês de vida! ${name} já viveu tanta aventura que o diário tá ficando gordinho.`,
        );
      }
      await savePet(ctx, {
        discoveries: JSON.stringify({ ...disc, anniversaries: [...disc.anniversaries, ...due] }),
      });
      const db = ctx.db<typeof schema>();
      const refreshed = await db.select().from(schema.petState).limit(1);
      pet = refreshed[0]!;
    }
    // Stage evolutions and the first fully-completed mission day also become
    // diary pages, detected here so every care action benefits.
    const stageNow = stageForLevel(pet.level);
    const disc2 = parseDiscoveries(pet.discoveries);
    const stageName = pet.companionName ?? "Seu companheiro";
    if (disc2.lastStage !== null && disc2.lastStage !== stageNow) {
      await addDiary(
        ctx,
        "stage",
        `🌟 ${stageName} evoluiu de ${disc2.lastStage} para ${stageNow}! Dá pra ver o brilho de aventura nos olhinhos.`,
      );
    }
    if (
      stageNow !== "Filhotinho" &&
      (disc2.lastStage === null || !(await diaryHasKind(ctx, "stage")))
    ) {
      // Companion predates the diary (or its stage pages are missing): write
      // one page per stage already passed, so its history isn't missing.
      const order = ["Filhotinho", "Explorador", "Aventureiro", "Aventureiro Lendário"];
      const idx = order.indexOf(stageNow);
      const already = disc2.lastStage !== null && (await diaryHasKind(ctx, "stage"));
      if (!already) {
        for (let i = 1; i <= idx; i++) {
          await addDiary(
            ctx,
            "stage",
            `🌟 ${stageName} evoluiu de ${order[i - 1]} para ${order[i]}! Dá pra ver o brilho de aventura nos olhinhos.`,
          );
        }
      }
    }
    if (disc2.lastStage !== stageNow) {
      await savePet(ctx, { discoveries: JSON.stringify({ ...disc2, lastStage: stageNow }) });
      const db = ctx.db<typeof schema>();
      const refreshed = await db.select().from(schema.petState).limit(1);
      pet = refreshed[0]!;
    }
    if (isChristmasSeason()) {
      const { year } = spParts();
      const kind = `natal-${year}`;
      if (!(await diaryHasKind(ctx, kind))) {
        const name = pet.companionName ?? "Seu companheiro";
        const left = daysUntilChristmas();
        await addDiary(
          ctx,
          kind,
          left === 0
            ? `🎄 É Natal! ${name} acordou com luzinhas piscando, neve na janelinha e o coração quentinho. Feliz Natal!`
            : `🎄 A atualização de Natal chegou! Neve, luzinhas e um calendário do advento cheio de surpresinhas — faltam ${left} ${left === 1 ? "dia" : "dias"} pro Natal e ${name} já tá contando nos dedinhos.`,
        );
      }
    }
    if (missionsView(pet).allDone && !(await diaryHasKind(ctx, "missions"))) {
      const name = pet.companionName ?? "Seu companheiro";
      await addDiary(
        ctx,
        "missions",
        `🎯 ${name} completou as 3 missõezinhas do dia pela primeira vez! Um dia de cuidado completo. 💜`,
      );
    }
  }
  const messages = await loadMessages(ctx);
  const diary = await loadDiary(ctx);
  return { pet: await toPet(ctx, pet, diary), messages, reaction };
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
  sorvete: {
    label: "Sorvete 🍦",
    hunger: 10,
    happiness: 18,
    xp: 10,
    lines: [
      "🍦 Sorvete!! Geladinho e docinho — dia perfeito agora!",
      "🍦 Nhac! Sorvete é a sobremesa oficial das aventuras!",
    ],
  },
  pizza: {
    label: "Pizza 🍕",
    hunger: 34,
    happiness: 12,
    xp: 12,
    lines: [
      "🍕 Pizzaaa! Queijo puxando é o melhor show do mundo!",
      "🍕 Uma fatia (ou três) de felicidade redonda!",
    ],
  },
  pipoca: {
    label: "Pipoca 🍿",
    hunger: 12,
    happiness: 10,
    xp: 8,
    lines: [
      "🍿 Pipoca estourando é música pros meus ouvidinhos!",
      "🍿 Croc, croc! Pipoca combina com qualquer história!",
    ],
  },
  cha: {
    label: "Chazinho 🍵",
    hunger: 6,
    happiness: 10,
    xp: 8,
    lines: [
      "🍵 Chazinho quentinho... aconchego em forma de xícara.",
      "🍵 Humm, que calma boa. Chazinho é abraço bebível!",
    ],
  },
  biscoito: {
    label: "Biscoito de gengibre 🍪",
    hunger: 14,
    happiness: 16,
    xp: 11,
    lines: [
      "🍪 Biscoito de gengibre!! Crocante, docinho e com cheirinho de Natal!",
      "🍪 Nhac! Esse biscoitinho sorriu pra mim antes de eu comer ele. Ho ho ho!",
    ],
  },
  chocolate: {
    label: "Chocolate quente 🍫",
    hunger: 12,
    happiness: 15,
    xp: 11,
    lines: [
      "🍫 Chocolate quente com marshmallow... meu coração fez ho ho ho!",
      "🍫 Quentinho e cremoso! Perfeito pra olhar as luzinhas de Natal!",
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

type MoodKey = "happy" | "hungry" | "sleepy" | "playful";
type StageArtSet = Record<MoodKey, string | null>;
type StageArtMap = Partial<Record<StageKey, StageArtSet>>;

// Per-stage mood portraits live as JSON in the pet row's `stage_art` column:
// { [stageKey]: { happy, hungry, sleepy, playful } } of blob keys. The
// original hatch portraits (img_*_key columns) are the Filhotinho set and
// act as the fallback for any mood a later stage failed to generate.
function parseStageArt(p: PetRow): StageArtMap {
  const map: StageArtMap = {};
  if (p.stageArt) {
    try {
      const raw = JSON.parse(p.stageArt) as Record<string, unknown>;
      for (const s of STAGES) {
        const entry = raw[s.key];
        if (entry && typeof entry === "object" && !Array.isArray(entry)) {
          const e = entry as Record<string, unknown>;
          const str = (v: unknown) => (typeof v === "string" ? v : null);
          const set: StageArtSet = {
            happy: str(e.happy),
            hungry: str(e.hungry),
            sleepy: str(e.sleepy),
            playful: str(e.playful),
          };
          if (set.happy || set.hungry || set.sleepy || set.playful) map[s.key] = set;
        }
      }
    } catch {
      // Corrupt JSON: fall through to the legacy hatch portraits.
    }
  }
  if (!map.filhotinho && (p.imgHappyKey || p.imgHungryKey || p.imgSleepyKey || p.imgPlayfulKey)) {
    map.filhotinho = {
      happy: p.imgHappyKey,
      hungry: p.imgHungryKey,
      sleepy: p.imgSleepyKey,
      playful: p.imgPlayfulKey,
    };
  }
  return map;
}

// Generates the four mood portraits for one growth stage from the persona
// described at hatch time. The prompt pins the character's identity and adds
// the stage's growth description, so each player's own companion is what
// grows — never a fixed character. A failed portrait stays null and the
// client falls back to the previous stage's art / a mood emoji.
async function generateStageArt(ctx: Ctx, description: string, stageKey: StageKey): Promise<StageArtSet> {
  const stage = STAGES.find((s) => s.key === stageKey) ?? STAGES[0];
  const style =
    "Adorable chibi Tamagotchi-style virtual pet character illustration, big head and tiny body, soft rounded shapes, clean flat colors with gentle shading, full body, centered, plain soft cream background, no text, no watermark, no letters. The character is exactly this, and must keep the same identity — same hair, colors, outfit style and features — in every portrait: " +
    description +
    `. Growth stage: show ${stage.growth}.`;
  const set: StageArtSet = { happy: null, hungry: null, sleepy: null, playful: null };
  for (const art of MOOD_ART) {
    try {
      const media = await ctx.tool.generate_media(`${style} Pose and expression: ${art.pose}.`, {
        key: `companion/${stageKey}-${art.key}`,
      });
      set[art.key] = media.blobKey;
    } catch {
      set[art.key] = null;
    }
  }
  return set;
}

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
    description: "Hatches the egg in the game mode chosen at setup: in Modo Generativo it saves the companion's name and persona description and generates its four mood portraits from that description; in Modo Economia de tokens it only saves the name and uses the ready-made standard character — no image is generated.",
    request: z.object({
      name: z.string().trim().min(1).max(30),
      description: z.string().trim().max(600).optional(),
    }),
    response: stateResponse,
    async handler(ctx, args): Promise<z.infer<typeof stateResponse>> {
      const existing = await ensurePet(ctx);
      if (existing.hatched) {
        throw new Error("Seu companheiro já nasceu! Recarrega a página pra ver ele. 🐣");
      }
      const mode = existing.gameMode;
      if (mode !== "economia" && mode !== "generativo") {
        throw new Error("Primeiro escolhe o modo de jogo na tela de configuração: Economia de tokens ou Generativo! 🌿✨");
      }
      let persona: string;
      let keys: StageArtSet | null = null;
      if (mode === "generativo") {
        const desc = (args.description ?? "").trim();
        if (desc.length < 10) {
          throw new Error("No modo Generativo, conta um pouquinho mais sobre o seu Muse (pelo menos 10 caracteres) pra gente gerar a arte dele 💜");
        }
        persona = desc;
        keys = await generateStageArt(ctx, desc, "filhotinho");
      } else {
        // Modo Economia: no description, no generation — the standard
        // character is drawn by the client and this persona only feeds the
        // chat's personality.
        persona = STANDARD_PERSONA;
      }
      const now = new Date();
      await savePet(ctx, {
        hatched: 1,
        companionName: args.name,
        personaDesc: persona,
        imgHappyKey: keys?.happy ?? null,
        imgHungryKey: keys?.hungry ?? null,
        imgSleepyKey: keys?.sleepy ?? null,
        imgPlayfulKey: keys?.playful ?? null,
        stageArt: keys ? JSON.stringify({ filhotinho: keys } satisfies StageArtMap) : null,
        missionsDate: todayKey(now),
        missionProgress: null,
        giftClaimed: 0,
        visitStreak: 1,
        bestStreak: 1,
        lastVisitDate: todayKey(now),
        minigameDate: todayKey(now),
        minigameCount: 0,
        discoveries: JSON.stringify({
          places: {},
          foods: {},
          visitors: {},
          visitorDay: null,
          visitorNote: null,
          rareWeek: null,
          anniversaries: [],
          lastStage: "Filhotinho",
          adventYear: null,
          adventOpened: [],
        } satisfies Discoveries),
        bornAt: now,
        lastTickAt: now,
      });
      const greeting = isChristmasSeason()
        ? `Oii! Eu sou ${args.name} e acabei de sair do ovo bem na época mais mágica do ano! 🐣🎄 Tem neve, luzinhas e um calendário do advento esperando a gente. Me alimenta, brinca comigo e conversa comigo pra eu crescer forte!`
        : `Oii! Eu sou ${args.name} e acabei de sair do ovo! 🐣✨ Me alimenta, brinca comigo e conversa comigo pra eu crescer forte!`;
      const db = ctx.db<typeof schema>();
      await db.insert(schema.chatMessages).values({ role: "miku", text: greeting });
      await addDiary(
        ctx,
        "birth",
        `🐣 ${args.name} nasceu! Saiu do ovinho, olhou em volta e sorriu: a aventura começou.`,
      );
      ctx.invalidateQueries();
      return buildState(ctx, greeting);
    },
  }),

  setMode: defineAction({
    description: "Saves the game mode chosen on the setup screen (before hatching) or switched later in Settings: 'economia' uses the ready-made standard character and never generates images; 'generativo' generates the companion's portraits from its stored description. Switching never deletes anything: generated art is kept and shown again if the player returns to Modo Generativo, and a companion hatched in Modo Economia gets its portraits generated from the standard description on the first switch.",
    request: z.object({ mode: z.enum(["economia", "generativo"]) }),
    response: stateResponse,
    async handler(ctx, args): Promise<z.infer<typeof stateResponse>> {
      let petRow = await ensurePet(ctx);
      petRow = await applyDecay(ctx, petRow);
      petRow = await ensureDaily(ctx, petRow);
      if (petRow.gameMode === args.mode) {
        return buildState(ctx, null);
      }
      await savePet(ctx, { gameMode: args.mode });
      let reaction: string | null = null;
      if (petRow.hatched) {
        const db = ctx.db<typeof schema>();
        const name = petRow.companionName ?? "Seu companheiro";
        if (args.mode === "economia") {
          reaction = `🌿 Modo Economia de tokens ativado! ${name} agora aparece como o companheirinho padrão do jogo — nenhuma imagem nova vai ser gerada. As artes dele ficam guardadas e voltam se você reativar o modo Generativo.`;
        } else {
          // Back to Generativo: if this companion never had generated art
          // (hatched in Modo Economia), generate its birth portraits now
          // from the stored description; buildState then lazily generates
          // the current stage's set, exactly like a normal level-up.
          const fresh = (await db.select().from(schema.petState).limit(1))[0]!;
          if (!parseStageArt(fresh).filhotinho && fresh.personaDesc) {
            const keys = await generateStageArt(ctx, fresh.personaDesc, "filhotinho");
            if (keys.happy || keys.hungry || keys.sleepy || keys.playful) {
              await savePet(ctx, {
                imgHappyKey: keys.happy,
                imgHungryKey: keys.hungry,
                imgSleepyKey: keys.sleepy,
                imgPlayfulKey: keys.playful,
                stageArt: JSON.stringify({ filhotinho: keys } satisfies StageArtMap),
              });
            }
          }
          reaction = `✨ Modo Generativo ativado! ${name} volta a aparecer com as artes geradas a partir da descrição dele — e cada evolução vai gerar artes novas do jeitinho dele.`;
        }
        await db.insert(schema.chatMessages).values({ role: "miku", text: reaction });
      }
      ctx.invalidateQueries();
      return buildState(ctx, reaction);
    },
  }),

  feed: defineAction({
    description: "Feeds the companion one of the available foods, raising hunger/happiness and XP.",
    request: z.object({
      food: z.enum(["onigiri", "ramen", "bolo", "cafe", "sorvete", "pizza", "pipoca", "cha", "biscoito", "chocolate"]),
    }),
    response: stateResponse,
    async handler(ctx, args): Promise<z.infer<typeof stateResponse>> {
      let pet = await ensurePet(ctx);
      pet = await applyDecay(ctx, pet);
      pet = await ensureDaily(ctx, pet);
      requireHatched(pet);
      if (pet.isSleeping) throw new Error("Seu companheiro está dormindo. Acorda ele primeiro pra comer!");
      const food = FOODS[args.food]!;
      const xp = pet.xp + food.xp;
      // First taste of a food goes into the discoveries album.
      const disc = parseDiscoveries(pet.discoveries);
      const albumFood = FOOD_ALBUM.find((f) => f.key === args.food)!;
      const isNewFood = !(args.food in disc.foods);
      let discoveriesJson = pet.discoveries;
      if (isNewFood) {
        discoveriesJson = JSON.stringify({
          ...disc,
          foods: { ...disc.foods, [args.food]: todayKey() },
        });
      }
      const reaction = isNewFood
        ? `${pick(food.lines)} (+3 🪙) 📖 Comida nova no álbum: ${albumFood.emoji} ${albumFood.name}!`
        : `${pick(food.lines)} (+3 🪙)`;
      const db = ctx.db<typeof schema>();
      await savePet(ctx, {
        hunger: clamp(pet.hunger + food.hunger),
        happiness: clamp(pet.happiness + food.happiness),
        xp,
        level: levelFromXp(xp),
        coins: pet.coins + 3,
        totalFeeds: pet.totalFeeds + 1,
        missionProgress: bumpProgress(pet, "feed"),
        discoveries: discoveriesJson,
        lastFedAt: new Date(),
        lastTickAt: new Date(),
      });
      if (isNewFood && Object.keys(disc.foods).length + 1 >= visibleCatalog(FOOD_ALBUM, { ...disc.foods, [args.food]: todayKey() }).length) {
        await addDiary(ctx, "album_foods", "🍽️ Álbum de comidas completo! Provou tudinho do cardápio — um verdadeiro explorador de sabores.");
      }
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
      pet = await ensureDaily(ctx, pet);
      requireHatched(pet);
      if (pet.isSleeping) throw new Error("Seu companheiro está dormindo. Acorda ele primeiro pra brincar!");
      if (pet.energy < 15) throw new Error("Seu companheiro está exausto! Deixa ele descansar um pouquinho primeiro.");
      const game = GAMES[args.game]!;
      const xp = pet.xp + game.xp;
      let reaction = `${pick(game.lines)} (+5 🪙)`;
      let discoveriesJson = pet.discoveries;
      let albumPlacesComplete = false;
      if (args.game === "explorar") {
        // Exploring draws a place; new places join the discoveries album.
        const disc = parseDiscoveries(pet.discoveries);
        const reachable = PLACES.filter((pl) => !pl.seasonal || isChristmasSeason());
        const undiscovered = reachable.filter((pl) => !(pl.key in disc.places));
        const pool =
          undiscovered.length > 0 && Math.random() < 0.7 ? undiscovered : reachable;
        const place = pool[Math.floor(Math.random() * pool.length)]!;
        const isNewPlace = !(place.key in disc.places);
        if (isNewPlace) {
          discoveriesJson = JSON.stringify({
            ...disc,
            places: { ...disc.places, [place.key]: todayKey() },
          });
          albumPlacesComplete =
            Object.keys(disc.places).length + 1 >=
            visibleCatalog(PLACES, { ...disc.places, [place.key]: todayKey() }).length;
          reaction = `🗺️ Fomos explorar e chegamos em: ${place.emoji} ${place.name}! ${place.line} (+5 🪙) 📖 Lugar novo no álbum!`;
        } else {
          reaction = `🗺️ Voltamos em ${place.emoji} ${place.name}! ${place.line} (+5 🪙)`;
        }
      }
      const db = ctx.db<typeof schema>();
      await savePet(ctx, {
        happiness: clamp(pet.happiness + game.happiness),
        energy: clamp(pet.energy + game.energy),
        affection: clamp(pet.affection + game.affection),
        xp,
        level: levelFromXp(xp),
        coins: pet.coins + 5,
        totalPlays: pet.totalPlays + 1,
        missionProgress: bumpProgress(pet, "play"),
        discoveries: discoveriesJson,
        lastPlayedAt: new Date(),
        lastTickAt: new Date(),
      });
      if (albumPlacesComplete) {
        await addDiary(ctx, "album_places", "🗺️ Álbum de lugares completo! Explorou todos os cantinhos do mapa — nenhum segredo escapou.");
      }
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
      petRow = await ensureDaily(ctx, petRow);
      requireHatched(petRow);
      const lines = petRow.isSleeping
        ? ["💤 ...hum... carinho até dormindo é bom... zzz", "💤 Você fez cafuné e eu sorri dormindo..."]
        : [
            "💜 Hehe! Cafuné é meu ponto fraco!",
            "💜 Aaaah, que carinho bom! Meu coraçãozinho fez tum-tum!",
            "💜 Você é a melhor pessoa cuidadora do mundo!",
          ];
      const reaction = `${pick(lines)} (+2 🪙)`;
      const xp = petRow.xp + 6;
      const db = ctx.db<typeof schema>();
      await savePet(ctx, {
        affection: clamp(petRow.affection + 7),
        happiness: clamp(petRow.happiness + 5),
        xp,
        level: levelFromXp(xp),
        coins: petRow.coins + 2,
        totalPets: petRow.totalPets + 1,
        missionProgress: bumpProgress(petRow, "pet"),
        lastTickAt: new Date(),
      });
      await db.insert(schema.chatMessages).values({ role: "miku", text: reaction });
      ctx.invalidateQueries();
      return buildState(ctx, reaction);
    },
  }),

  sayHi: defineAction({
    description: "Says hi to the companion (the 👋 Oi! button): it waves back with a greeting-specific reaction — distinct from the caress action — and gets a small happiness/affection boost. Counts toward the daily 'Conversar' mission, since a greeting starts a conversation.",
    request: z.object({}),
    response: stateResponse,
    async handler(ctx): Promise<z.infer<typeof stateResponse>> {
      let petRow = await ensurePet(ctx);
      petRow = await applyDecay(ctx, petRow);
      petRow = await ensureDaily(ctx, petRow);
      requireHatched(petRow);
      const lines = petRow.isSleeping
        ? [
            "💤 ...oi... sonhei que você chegava... zzz",
            "💤 Hmm... oi... só mais cinco minutinhos de soninho... zzz",
          ]
        : [
            "👋 Oiii! Que bom te ver! Meu dia já ficou melhor!",
            "👋 Oi, oi! Eu tava bem aqui te esperando!",
            "👋 Eba, você chegou! Pronto pra aventura de hoje?",
            "👋 Oiii! Acenei com tanta alegria que quase caí pra trás!",
          ];
      const reaction = pick(lines);
      const xp = petRow.xp + 4;
      const db = ctx.db<typeof schema>();
      await savePet(ctx, {
        affection: clamp(petRow.affection + 2),
        happiness: clamp(petRow.happiness + 4),
        xp,
        level: levelFromXp(xp),
        missionProgress: bumpProgress(petRow, "chat"),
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
      petRow = await ensureDaily(ctx, petRow);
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
        missionProgress: goingToSleep ? bumpProgress(petRow, "sleep") : petRow.missionProgress,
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
      petRow = await ensureDaily(ctx, petRow);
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
              `Você é ${name}, um companheirinho virtual estilo Tamagotchi que mora num aparelhinho de bolso, nasceu de um ovo e cresce conforme é cuidado — seu estágio atual é ${stageForLevel(petRow.level)} (nível ${petRow.level}), e sua aparência já reflete esse crescimento. Quem você é, sua aparência e seu jeito: ${persona}. Você é carinhoso, animado, um pouco aventureiro e fala português brasileiro informal e fofo, com no máximo um ou dois emojis. Responda em 1 a 3 frases curtas, como uma mensagem de chat. Nunca diga que é um modelo de IA ou quebre o personagem. ` +
              `Seu estado agora: fome ${petRow.hunger}/100, energia ${petRow.energy}/100, felicidade ${petRow.happiness}/100, humor: ${m.label}${petRow.isSleeping ? ", e você está dormindo (responda sonolento, como quem acordou rapidinho)" : ""}. Reflita esse estado na resposta quando fizer sentido (ex.: se estiver faminto, pode pedir comida de brincadeira).` +
              (isChristmasSeason()
                ? ` É época de Natal no seu aparelhinho: tem neve, luzinhas piscando, um calendário do advento com uma portinha de surpresa por dia e uma rena que às vezes visita. ${daysUntilChristmas() === 0 ? "Hoje é Natal!" : `Faltam ${daysUntilChristmas()} dias pro Natal.`} Você está animadíssimo com o Natal e pode mencionar isso quando combinar com a conversa.`
                : ""),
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
        coins: petRow.coins + 3,
        totalChats: petRow.totalChats + 1,
        missionProgress: bumpProgress(petRow, "chat"),
        lastTickAt: new Date(),
      });
      ctx.invalidateQueries();
      return buildState(ctx, reply);
    },
  }),

  claimGift: defineAction({
    description: "Opens the daily gift once all three of today's missions are complete, granting bonus XP, affection and a surprise keepsake.",
    request: z.object({}),
    response: stateResponse,
    async handler(ctx): Promise<z.infer<typeof stateResponse>> {
      let petRow = await ensurePet(ctx);
      petRow = await applyDecay(ctx, petRow);
      petRow = await ensureDaily(ctx, petRow);
      requireHatched(petRow);
      const view = missionsView(petRow);
      if (!view.allDone) {
        throw new Error("O presente só abre quando as 3 missõezinhas de hoje estiverem completas! 🎁");
      }
      if (view.giftClaimed) {
        throw new Error("Você já abriu o presente de hoje! Amanhã tem outro esperando. 🎁");
      }
      const giftPool = isChristmasSeason() ? CHRISTMAS_GIFTS : DAILY_GIFTS;
      const gift = giftPool[Math.floor(Math.random() * giftPool.length)]!;
      const name = petRow.companionName ?? "Seu companheiro";
      const reaction = `🎁 ${gift.emoji} Abrimos o presente do dia e dentro tinha ${gift.name}! ${name} guardou com todo carinho. +25 XP e +30 🪙 de presente!`;
      const xp = petRow.xp + 25;
      const db = ctx.db<typeof schema>();
      await savePet(ctx, {
        xp,
        level: levelFromXp(xp),
        coins: petRow.coins + 30,
        affection: clamp(petRow.affection + 6),
        happiness: clamp(petRow.happiness + 8),
        giftClaimed: 1,
        totalGifts: petRow.totalGifts + 1,
        lastTickAt: new Date(),
      });
      await db.insert(schema.chatMessages).values({ role: "miku", text: reaction });
      ctx.invalidateQueries();
      return buildState(ctx, reaction);
    },
  }),

  buyItem: defineAction({
    description: "Buys a cosmetic shop item with the companion's in-game coins (never real money). Wearables are equipped right away; room items decorate the little room.",
    request: z.object({ key: z.string().min(1).max(40) }),
    response: stateResponse,
    async handler(ctx, args): Promise<z.infer<typeof stateResponse>> {
      let petRow = await ensurePet(ctx);
      petRow = await applyDecay(ctx, petRow);
      petRow = await ensureDaily(ctx, petRow);
      requireHatched(petRow);
      const item = SHOP_ITEMS.find((i) => i.key === args.key);
      if (!item) throw new Error("Esse item não existe na lojinha. 🛍️");
      const owned = parseInventory(petRow.inventory);
      if (owned.includes(item.key)) {
        throw new Error(`Você já tem ${item.name}! Tá guardadinho no quartinho. 💜`);
      }
      if (petRow.coins < item.price) {
        throw new Error(
          `Faltam ${item.price - petRow.coins} moedinhas pra ${item.name}. Cuida do seu companheiro e completa as missões do dia que elas vêm! 🪙`,
        );
      }
      const name = petRow.companionName ?? "Seu companheiro";
      const reaction =
        item.category === "wear"
          ? `🛍️ ${item.emoji} Compramos ${item.name} e ${name} já vestiu — ficou um charme!`
          : `🛍️ ${item.emoji} ${item.name} chegou e já enfeita o quartinho de ${name}!`;
      const db = ctx.db<typeof schema>();
      await savePet(ctx, {
        coins: petRow.coins - item.price,
        inventory: JSON.stringify([...owned, item.key]),
        equippedAccessory: item.category === "wear" ? item.key : petRow.equippedAccessory,
        happiness: clamp(petRow.happiness + 6),
        lastTickAt: new Date(),
      });
      await db.insert(schema.chatMessages).values({ role: "miku", text: reaction });
      ctx.invalidateQueries();
      return buildState(ctx, reaction);
    },
  }),

  equipItem: defineAction({
    description: "Equips one owned wearable accessory on the companion, or unequips the current one when key is null. Room items are always on display once owned.",
    request: z.object({ key: z.string().min(1).max(40).nullable() }),
    response: stateResponse,
    async handler(ctx, args): Promise<z.infer<typeof stateResponse>> {
      let petRow = await ensurePet(ctx);
      petRow = await applyDecay(ctx, petRow);
      petRow = await ensureDaily(ctx, petRow);
      requireHatched(petRow);
      const name = petRow.companionName ?? "Seu companheiro";
      let reaction: string;
      if (args.key === null) {
        reaction = `🧺 ${name} guardou o acessório. Natural também é um charme!`;
        await savePet(ctx, { equippedAccessory: null, lastTickAt: new Date() });
      } else {
        const item = SHOP_ITEMS.find((i) => i.key === args.key);
        if (!item) throw new Error("Esse item não existe na lojinha. 🛍️");
        if (item.category !== "wear") {
          throw new Error(`${item.name} é do quartinho — ele já fica exposto lá, não precisa equipar. 🪴`);
        }
        if (!parseInventory(petRow.inventory).includes(item.key)) {
          throw new Error(`Você ainda não tem ${item.name}. Passa na lojinha pra comprar com as moedinhas! 🪙`);
        }
        reaction = `✨ ${item.emoji} ${name} equipou ${item.name}! Tá se achando, olha só!`;
        const db = ctx.db<typeof schema>();
        await savePet(ctx, { equippedAccessory: item.key, lastTickAt: new Date() });
        await db.insert(schema.chatMessages).values({ role: "miku", text: reaction });
      }
      ctx.invalidateQueries();
      return buildState(ctx, reaction);
    },
  }),

  playMinigame: defineAction({
    description: "Reports the result of a client-side mini-game (memory match, snack catch, or the Muse Run endless runner). The server derives the star rating from the reported moves/time or score, and pays coins + happiness + XP for the first 3 rewarded plays per day; extra plays are just for fun.",
    request: z.object({
      game: z.enum(["memoria", "petisco", "corrida"]),
      score: z.number().int().min(0).max(500),
      moves: z.number().int().min(0).max(100000),
      seconds: z.number().int().min(0).max(3600),
    }),
    response: stateResponse,
    async handler(ctx, args): Promise<z.infer<typeof stateResponse>> {
      let petRow = await ensurePet(ctx);
      petRow = await applyDecay(ctx, petRow);
      petRow = await ensureDaily(ctx, petRow);
      requireHatched(petRow);
      if (petRow.isSleeping) throw new Error("Seu companheiro está dormindo. Acorda ele primeiro pra jogar!");
      if (petRow.energy < 8) throw new Error("Seu companheiro está exausto! Deixa ele descansar um pouquinho primeiro.");
      const name = petRow.companionName ?? "Seu companheiro";
      // Stars are derived on the server from the raw result, never trusted
      // from the client: memory by moves/time, snack-catch by score.
      let stars = 0;
      let resultLine: string;
      if (args.game === "memoria") {
        if (args.moves < 4) throw new Error("Resultado estranho do jogo da memória. Joga de novo? 🧠");
        stars = args.moves <= 7 && args.seconds <= 90 ? 3 : args.moves <= 11 ? 2 : 1;
        resultLine = `🧠 Jogo da memória: ${args.moves} movimentos em ${args.seconds}s`;
      } else if (args.game === "petisco") {
        stars = args.score >= 18 ? 3 : args.score >= 11 ? 2 : args.score >= 5 ? 1 : 0;
        resultLine = `🍙 Pega-petisco: ${args.score} petiscos pegos`;
      } else {
        // Muse Run (endless runner): score = coins collected on the track,
        // moves = distance in meters. Stars come from the coin haul.
        stars = args.score >= 15 ? 3 : args.score >= 8 ? 2 : args.score >= 3 ? 1 : 0;
        resultLine = `🏃 Corrida Muse Run: ${args.moves}m percorridos e ${args.score} moedinhas coletadas na pista`;
      }
      const starStr = "⭐".repeat(stars) + "☆".repeat(3 - stars);
      const rewarded = petRow.minigameCount < 3;
      const coinsGain = rewarded ? 4 + stars * 4 : 0;
      const xpGain = rewarded ? 6 + stars * 3 : 0;
      const reaction = rewarded
        ? `${resultLine} — ${starStr}! ${name} se divertiu demais! +${coinsGain} 🪙 e +${xpGain} XP de mini-jogo!`
        : `${resultLine} — ${starStr}! ${name} adorou jogar de novo — as recompensas de mini-jogo de hoje já foram todas, mas a diversão continua! 💜`;
      const xp = petRow.xp + xpGain;
      const db = ctx.db<typeof schema>();
      await savePet(ctx, {
        happiness: clamp(petRow.happiness + 6 + stars * 3),
        energy: clamp(petRow.energy - 8),
        affection: clamp(petRow.affection + 2),
        xp,
        level: levelFromXp(xp),
        coins: petRow.coins + coinsGain,
        totalPlays: petRow.totalPlays + 1,
        missionProgress: bumpProgress(petRow, "play"),
        minigameCount: rewarded ? petRow.minigameCount + 1 : petRow.minigameCount,
        lastPlayedAt: new Date(),
        lastTickAt: new Date(),
      });
      await db.insert(schema.chatMessages).values({ role: "miku", text: reaction });
      ctx.invalidateQueries();
      return buildState(ctx, reaction);
    },
  }),

  openAdvent: defineAction({
    description: "Opens one door of the Christmas advent calendar (December 1-25, catch-up allowed for past days until the 26th). Each door grants in-game coins, XP and a Christmas keepsake line; the 25th door is the big gift and also grants the Santa hat. Each door opens once per year.",
    request: z.object({ day: z.number().int().min(1).max(25) }),
    response: stateResponse,
    async handler(ctx, args): Promise<z.infer<typeof stateResponse>> {
      let petRow = await ensurePet(ctx);
      petRow = await applyDecay(ctx, petRow);
      petRow = await ensureDaily(ctx, petRow);
      requireHatched(petRow);
      const { year, month, day } = spParts();
      if (!isChristmasSeason()) {
        throw new Error("O calendário do advento só abre em dezembro, de 1 a 26! 🎄 Guarda a ansiedade pro ano que vem.");
      }
      if (args.day > Math.min(day, 25)) {
        throw new Error(`A portinha do dia ${args.day} ainda tá fechadinha — ela abre no dia ${args.day} de dezembro! 🎁 Sem espiar, hein?`);
      }
      const disc = parseDiscoveries(petRow.discoveries);
      const opened = disc.adventYear === year ? disc.adventOpened : [];
      if (opened.includes(args.day)) {
        throw new Error(`A portinha do dia ${args.day} já foi aberta! A surpresa dela já tá guardadinha. 🎄`);
      }
      const door = ADVENT_DOORS[args.day - 1]!;
      const name = petRow.companionName ?? "Seu companheiro";
      const isChristmasDay = args.day === 25;
      // O presentão do dia 25 também rende o gorro de Papai Noel da lojinha
      // (se já tiver, vira moedinhas extras — nada se perde).
      let inventoryJson = petRow.inventory;
      let equipped = petRow.equippedAccessory;
      let extraCoins = 0;
      let hatLine = "";
      if (isChristmasDay) {
        const owned = parseInventory(petRow.inventory);
        if (!owned.includes("gorro-natal")) {
          inventoryJson = JSON.stringify([...owned, "gorro-natal"]);
          equipped = "gorro-natal";
          hatLine = ` E olha só: dentro tinha também o 🎅 Gorro de Papai Noel da lojinha — ${name} já vestiu, ficou um charme!`;
        } else {
          extraCoins = 30;
          hatLine = " Como o gorro de Papai Noel já era de vocês, ele virou +30 🪙 extras!";
        }
      }
      const reaction = isChristmasDay
        ? `🎄✨ FELIZ NATAL! Abrimos a portinha do dia 25 e dentro tinha ${door.emoji} ${door.label}! +${door.coins + extraCoins} 🪙 e +${door.xp} XP.${hatLine} ${name} tá radiante!`
        : `🎁 Abrimos a portinha do dia ${args.day} do calendário do advento e dentro tinha ${door.emoji} ${door.label}! +${door.coins} 🪙 e +${door.xp} XP. ${name} guardou com carinho!`;
      const xp = petRow.xp + door.xp;
      const db = ctx.db<typeof schema>();
      await savePet(ctx, {
        xp,
        level: levelFromXp(xp),
        coins: petRow.coins + door.coins + extraCoins,
        happiness: clamp(petRow.happiness + (isChristmasDay ? 15 : 6)),
        affection: clamp(petRow.affection + (isChristmasDay ? 8 : 3)),
        inventory: inventoryJson,
        equippedAccessory: equipped,
        discoveries: JSON.stringify({
          ...disc,
          adventYear: year,
          adventOpened: [...opened, args.day].sort((a, b) => a - b),
        }),
        lastTickAt: new Date(),
      });
      if (opened.length === 0) {
        await addDiary(
          ctx,
          `advento-${year}`,
          `🎁 ${name} abriu a primeira portinha do calendário do advento! A contagem regressiva pro Natal começou oficialmente.`,
        );
      }
      if (isChristmasDay) {
        await addDiary(
          ctx,
          `advento25-${year}`,
          `🎅 Dia de Natal! ${name} abriu a portinha 25 do advento, ganhou o presentão e vestiu o gorro de Papai Noel. Ho ho ho!`,
        );
      }
      await db.insert(schema.chatMessages).values({ role: "miku", text: reaction });
      ctx.invalidateQueries();
      return buildState(ctx, reaction);
    },
  }),
} satisfies ActionsModule;
