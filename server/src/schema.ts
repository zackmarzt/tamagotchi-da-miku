import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const petState = sqliteTable("pet_state", {
  id: integer("id").primaryKey(),
  hatched: integer("hatched").notNull().default(0),
  gameMode: text("game_mode"),
  companionName: text("companion_name"),
  personaDesc: text("persona_desc"),
  imgHappyKey: text("img_happy_key"),
  imgHungryKey: text("img_hungry_key"),
  imgSleepyKey: text("img_sleepy_key"),
  imgPlayfulKey: text("img_playful_key"),
  stageArt: text("stage_art"),
  hunger: integer("hunger").notNull().default(72),
  energy: integer("energy").notNull().default(78),
  happiness: integer("happiness").notNull().default(80),
  affection: integer("affection").notNull().default(12),
  xp: integer("xp").notNull().default(0),
  level: integer("level").notNull().default(1),
  isSleeping: integer("is_sleeping").notNull().default(0),
  totalFeeds: integer("total_feeds").notNull().default(0),
  totalPlays: integer("total_plays").notNull().default(0),
  totalPets: integer("total_pets").notNull().default(0),
  totalChats: integer("total_chats").notNull().default(0),
  missionsDate: text("missions_date"),
  missionProgress: text("mission_progress"),
  giftClaimed: integer("gift_claimed").notNull().default(0),
  totalGifts: integer("total_gifts").notNull().default(0),
  coins: integer("coins").notNull().default(0),
  inventory: text("inventory"),
  equippedAccessory: text("equipped_accessory"),
  minigameDate: text("minigame_date"),
  minigameCount: integer("minigame_count").notNull().default(0),
  discoveries: text("discoveries"),
  visitStreak: integer("visit_streak").notNull().default(0),
  bestStreak: integer("best_streak").notNull().default(0),
  lastVisitDate: text("last_visit_date"),
  lastTickAt: integer("last_tick_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  lastFedAt: integer("last_fed_at", { mode: "timestamp_ms" }),
  lastPlayedAt: integer("last_played_at", { mode: "timestamp_ms" }),
  bornAt: integer("born_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const diaryEntries = sqliteTable("diary_entries", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  kind: text("kind").notNull(),
  text: text("text").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const chatMessages = sqliteTable("chat_messages", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  role: text("role", { enum: ["user", "miku"] }).notNull(),
  text: text("text").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// Legacy scaffold table kept for migration compatibility; unused by the app.
export const entries = sqliteTable("entries", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  text: text("text").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});
