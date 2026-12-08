import { useEffect, useRef, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaTopScrim } from "@hatch/space-sdk/client";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";
import mikuHappy from "./assets/miku-happy.webp";
import mikuHungry from "./assets/miku-hungry.webp";
import mikuSleepy from "./assets/miku-sleepy.webp";
import mikuPlayful from "./assets/miku-playful.webp";

const FIELDS = actionFields<typeof Actions>();

type State = ApiResponse<typeof api, "getState">;
type Pet = State["pet"];

const MOOD_PHRASES: Record<string, string> = {
  happy: "Que dia bom pra uma aventura, né? 💜",
  playful: "Tô cheia de energia! Brinca comigo, brinca!",
  hungry: "Minha barriguinha tá roncando... tem um onigiri aí? 🍙",
  sleepy: "Bocejo... minhas pálpebras tão pesadinhas...",
  sad: "Tô meio tristinha... um carinho ajudava...",
  sleeping: "Zzz... sonhando com Tóquio...",
};

function moodImage(pet: Pet): { src: string; alt: string } {
  switch (pet.mood) {
    case "sleeping":
    case "sleepy":
      return { src: mikuSleepy, alt: "Miku chibi sonolenta, bocejando, de rabo de cavalo roxo e roupa de aventureira" };
    case "hungry":
    case "sad":
      return { src: mikuHungry, alt: "Miku chibi com fome, segurando a barriga, de rabo de cavalo roxo e roupa de aventureira" };
    case "playful":
      return { src: mikuPlayful, alt: "Miku chibi pulando animada, de rabo de cavalo roxo e roupa de aventureira" };
    default:
      return { src: mikuHappy, alt: "Miku chibi feliz acenando, de rabo de cavalo roxo e roupa de aventureira" };
  }
}

function moodAnim(pet: Pet): string {
  if (pet.mood === "sleeping" || pet.mood === "sleepy") return "anim-sleep";
  if (pet.mood === "playful") return "anim-bounce-pet";
  return "anim-sway";
}

function StatBar({ label, emoji, value, color }: { label: string; emoji: string; value: number; color: string }) {
  const low = value < 35;
  return (
    <div>
      <div className="mb-1 flex items-center justify-between">
        <span className="font-display text-[13px] font-semibold tracking-wide text-[var(--text)]">
          {emoji} {label}
        </span>
        <span className={`font-display text-[13px] font-bold ${low ? "text-red-500" : "text-[var(--dim)]"}`}>
          {value}%{low ? " !" : ""}
        </span>
      </div>
      <div className="h-3.5 overflow-hidden rounded-full bg-black/10 dark:bg-white/10" role="progressbar" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
        <div
          className="h-full rounded-full transition-all duration-700"
          style={{ width: `${value}%`, background: low ? "#ef4444" : color }}
        />
      </div>
    </div>
  );
}

type Particle = { id: number; emoji: string; left: number; delay: number };

let particleSeq = 0;

export function App() {
  const queryClient = useQueryClient();
  const [bubble, setBubble] = useState<string | null>(null);
  const [particles, setParticles] = useState<Particle[]>([]);
  const [actionError, setActionError] = useState<string | null>(null);
  const [chatText, setChatText] = useState("");
  const [chatError, setChatError] = useState<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const bubbleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const state = useQuery({
    queryKey: ["pet-state"],
    queryFn: () => api.getState({}),
    refetchInterval: 60000,
  });

  const pet = state.data?.pet;
  const messages = state.data?.messages ?? [];

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [messages.length]);

  function showReaction(text: string | null, emojis: string[]) {
    if (text) {
      setBubble(text);
      if (bubbleTimer.current) clearTimeout(bubbleTimer.current);
      bubbleTimer.current = setTimeout(() => setBubble(null), 6000);
    }
    const fresh: Particle[] = emojis.map((emoji, i) => ({
      id: ++particleSeq,
      emoji,
      left: 30 + Math.random() * 40,
      delay: i * 0.12,
    }));
    setParticles((prev) => [...prev, ...fresh]);
    setTimeout(() => {
      setParticles((prev) => prev.filter((p) => !fresh.some((f) => f.id === p.id)));
    }, 1800);
  }

  function applyResult(data: State, emojis: string[]) {
    queryClient.setQueryData(["pet-state"], data);
    setActionError(null);
    showReaction(data.reaction, emojis);
  }

  const feedMut = useMutation({
    mutationFn: async (food: "onigiri" | "ramen" | "bolo" | "cafe") => await api.feed({ food }),
    onSuccess: (data) => applyResult(data, ["🍙", "💜", "✨"]),
    onError: (e) => setActionError(e instanceof Error ? e.message : "Não deu pra alimentar agora. Tenta de novo!"),
  });
  const playMut = useMutation({
    mutationFn: async (game: "dancar" | "explorar" | "bolinha") => await api.play({ game }),
    onSuccess: (data) => applyResult(data, ["⭐", "🎵", "💜"]),
    onError: (e) => setActionError(e instanceof Error ? e.message : "Não deu pra brincar agora. Tenta de novo!"),
  });
  const petMut = useMutation({
    mutationFn: async () => await api.pet({}),
    onSuccess: (data) => applyResult(data, ["💜", "💜", "✨"]),
    onError: (e) => setActionError(e instanceof Error ? e.message : "Não deu pra fazer carinho agora."),
  });
  const sleepMut = useMutation({
    mutationFn: async () => await api.toggleSleep({}),
    onSuccess: (data) => applyResult(data, data.pet.isSleeping ? ["🌙", "💤"] : ["☀️", "✨"]),
    onError: (e) => setActionError(e instanceof Error ? e.message : "Não deu pra trocar o soninho agora."),
  });
  const chatMut = useMutation({
    mutationFn: async (message: string) => await api.chat({ message }),
    onSuccess: (data) => {
      queryClient.setQueryData(["pet-state"], data);
      setChatError(null);
      showReaction(null, ["💬"]);
    },
    onError: (e) => setChatError(e instanceof Error ? e.message : "A mensagem não foi. Tenta de novo!"),
  });

  const busy = feedMut.isPending || playMut.isPending || petMut.isPending || sleepMut.isPending;

  function onSendChat(ev: FormEvent) {
    ev.preventDefault();
    const msg = chatText.trim();
    if (!msg) {
      setChatError("Escreve alguma coisinha pra Miku primeiro 💬");
      return;
    }
    setChatText("");
    chatMut.mutate(msg);
  }

  if (state.isPending) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg)] px-4">
        <div className="text-center">
          <div className="anim-wiggle text-6xl" aria-hidden>🥚</div>
          <p className="font-display mt-4 text-lg font-semibold text-[var(--text)]">Chocando a Miku...</p>
          <p className="text-sm text-[var(--dim)]">Preparando seu Tamagotchi</p>
        </div>
      </div>
    );
  }

  if (state.error || !pet) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg)] px-4">
        <div className="w-full max-w-sm rounded-3xl bg-[var(--surface)] p-6 text-center shadow">
          <p className="text-4xl" aria-hidden>🥚💔</p>
          <p className="font-display mt-3 text-lg font-semibold text-[var(--text)]">O ovinho não chocou</p>
          <p className="mt-1 text-sm text-[var(--dim)]">Não consegui acordar a Miku. Verifica sua conexão e tenta de novo.</p>
          <button
            type="button"
            onClick={() => state.refetch()}
            className="font-display mt-4 min-h-11 rounded-full bg-[var(--accent)] px-6 font-semibold text-[var(--on-accent)]"
          >
            Tentar de novo
          </button>
        </div>
      </div>
    );
  }

  const img = moodImage(pet);
  const xpInLevel = pet.xp % 60;
  const bubbleText = bubble ?? MOOD_PHRASES[pet.mood] ?? MOOD_PHRASES.happy;

  return (
    <div className="min-h-screen bg-[var(--bg)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <main className="mx-auto w-full max-w-md px-4 pb-10 sm:max-w-lg">
        {/* Status strip */}
        <div className="flex items-center justify-between gap-2 pt-4">
          <div className="flex items-center gap-2">
            <span className="font-display rounded-full bg-[var(--accent)] px-3 py-1.5 text-sm font-bold text-[var(--on-accent)] shadow">
              Nv. {pet.level}
            </span>
            <span className="font-display rounded-full bg-[var(--surface)] px-3 py-1.5 text-sm font-semibold text-[var(--text)] shadow-sm">
              {pet.stage}
            </span>
          </div>
          <span className="font-display rounded-full bg-[var(--surface)] px-3 py-1.5 text-sm font-semibold text-[var(--text)] shadow-sm">
            {pet.ageDays === 0 ? "Nasceu hoje! 🥚" : pet.ageDays === 1 ? "1 dia de vida" : `${pet.ageDays} dias de vida`}
          </span>
        </div>

        {/* The egg device */}
        <section aria-label="Tamagotchi da Miku" className="relative mx-auto mt-4 w-full max-w-[400px]">
          <div
            className="relative px-5 pb-6 pt-7 shadow-[0_24px_50px_-16px_rgba(76,29,149,0.55),inset_0_-10px_24px_rgba(46,16,101,0.35),inset_0_8px_18px_rgba(255,255,255,0.35)]"
            style={{
              borderRadius: "50% 50% 50% 50% / 56% 56% 44% 44%",
              background: "linear-gradient(160deg, #a78bfa 0%, #7c3aed 45%, #5b21b6 100%)",
            }}
          >
            {/* chain hole */}
            <div className="absolute left-1/2 top-2.5 h-4 w-8 -translate-x-1/2 rounded-full bg-[#2e1065]/50 shadow-inner" aria-hidden />

            {/* Screen */}
            <div className="screen-dots relative overflow-hidden rounded-[28px] border-4 border-[#2e1065]/70 bg-[#ede9fe] shadow-inner dark:bg-[#221a3f]">
              <div className="flex items-center justify-between px-3 pt-2.5">
                <span className="font-display rounded-full bg-white/80 px-2.5 py-1 text-xs font-bold text-[#5b21b6] dark:bg-white/10 dark:text-[#c4b5fd]">
                  {pet.isSleeping ? "🌙" : "☀️"} {pet.moodLabel}
                </span>
                <span className="font-display rounded-full bg-white/80 px-2.5 py-1 text-xs font-bold text-[#5b21b6] dark:bg-white/10 dark:text-[#c4b5fd]">
                  ❤️ {pet.affection}%
                </span>
              </div>

              {/* Speech bubble */}
              <div className="mx-3 mt-2 min-h-[52px]">
                <div key={bubbleText} className="anim-pop relative rounded-2xl bg-white px-3 py-2 text-[13px] font-medium leading-snug text-[#241b3a] shadow dark:bg-[#f5f2ff]">
                  {bubbleText}
                  <span className="absolute -bottom-1.5 left-10 h-3 w-3 rotate-45 bg-white dark:bg-[#f5f2ff]" aria-hidden />
                </div>
              </div>

              {/* Miku */}
              <div className="relative mx-auto h-[218px] w-[218px]">
                {pet.isSleeping && (
                  <>
                    <span className="zzz font-display absolute right-6 top-2 z-10 text-xl font-bold text-[#7c3aed]" style={{ animationDelay: "0s" }} aria-hidden>Z</span>
                    <span className="zzz font-display absolute right-2 top-6 z-10 text-base font-bold text-[#7c3aed]" style={{ animationDelay: "0.9s" }} aria-hidden>Z</span>
                    <span className="zzz font-display absolute right-10 top-0 z-10 text-sm font-bold text-[#7c3aed]" style={{ animationDelay: "1.8s" }} aria-hidden>Z</span>
                  </>
                )}
                {particles.map((p) => (
                  <span
                    key={p.id}
                    className="particle pointer-events-none absolute top-16 z-10 text-2xl"
                    style={{ left: `${p.left}%`, animationDelay: `${p.delay}s` }}
                    aria-hidden
                  >
                    {p.emoji}
                  </span>
                ))}
                <img
                  key={img.src}
                  src={img.src}
                  alt={img.alt}
                  className={`${moodAnim(pet)} anim-pop h-full w-full object-contain drop-shadow-[0_10px_14px_rgba(46,16,101,0.25)]`}
                  draggable={false}
                />
                {pet.isSleeping && <div className="absolute inset-0 rounded-full bg-[#2e1065]/15" aria-hidden />}
              </div>

              {/* Stats inside screen */}
              <div className="space-y-2.5 px-4 pb-4">
                <StatBar label="Fome" emoji="🍙" value={pet.hunger} color="#f59e0b" />
                <StatBar label="Energia" emoji="⚡" value={pet.energy} color="#14b8a6" />
                <StatBar label="Felicidade" emoji="😊" value={pet.happiness} color="#f472b6" />
                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <span className="font-display text-[13px] font-semibold text-[var(--text)]">⭐ Evolução</span>
                    <span className="font-display text-[13px] font-bold text-[var(--dim)]">{xpInLevel}/60 XP pro Nv. {pet.level + 1}</span>
                  </div>
                  <div className="h-3 overflow-hidden rounded-full bg-black/10 dark:bg-white/10" role="progressbar" aria-label="Progresso de evolução" aria-valuenow={xpInLevel} aria-valuemin={0} aria-valuemax={60}>
                    <div className="h-full rounded-full bg-[#7c3aed] transition-all duration-700" style={{ width: `${(xpInLevel / 60) * 100}%` }} />
                  </div>
                </div>
              </div>
            </div>

            {/* Physical buttons */}
            <div className="mt-5 flex items-end justify-center gap-6 pb-2">
              <div className="flex flex-col items-center gap-1.5">
                <button
                  type="button"
                  aria-label="Fazer carinho na Miku"
                  disabled={busy}
                  onClick={() => petMut.mutate()}
                  className="flex h-14 w-14 items-center justify-center rounded-full bg-[#f59e0b] text-2xl shadow-[0_6px_0_#92400e,0_10px_16px_rgba(0,0,0,0.3)] transition active:translate-y-1 active:shadow-[0_2px_0_#92400e] disabled:opacity-60"
                >
                  <span aria-hidden>🤲</span>
                </button>
                <span className="font-display text-xs font-bold text-white/95">Carinho</span>
              </div>
              <div className="flex flex-col items-center gap-1.5">
                <button
                  type="button"
                  aria-label={pet.isSleeping ? "Acordar a Miku" : "Colocar a Miku pra dormir"}
                  disabled={busy}
                  onClick={() => sleepMut.mutate()}
                  className="flex h-16 w-16 items-center justify-center rounded-full bg-[#f472b6] text-3xl shadow-[0_6px_0_#9d174d,0_10px_16px_rgba(0,0,0,0.3)] transition active:translate-y-1 active:shadow-[0_2px_0_#9d174d] disabled:opacity-60"
                >
                  <span aria-hidden>{pet.isSleeping ? "☀️" : "🌙"}</span>
                </button>
                <span className="font-display text-xs font-bold text-white/95">{pet.isSleeping ? "Acordar" : "Dormir"}</span>
              </div>
              <div className="flex flex-col items-center gap-1.5">
                <button
                  type="button"
                  aria-label="Tocar na Miku para chamar atenção"
                  disabled={busy}
                  onClick={() => petMut.mutate()}
                  className="flex h-14 w-14 items-center justify-center rounded-full bg-[#14b8a6] text-2xl shadow-[0_6px_0_#115e59,0_10px_16px_rgba(0,0,0,0.3)] transition active:translate-y-1 active:shadow-[0_2px_0_#115e59] disabled:opacity-60"
                >
                  <span aria-hidden>👋</span>
                </button>
                <span className="font-display text-xs font-bold text-white/95">Oi, Miku!</span>
              </div>
            </div>
          </div>
        </section>

        {actionError && (
          <p role="alert" className="font-display mx-auto mt-4 max-w-[400px] rounded-2xl bg-red-50 px-4 py-3 text-center text-sm font-semibold text-red-700 dark:bg-red-950/60 dark:text-red-300">
            {actionError}
          </p>
        )}

        {/* Feed */}
        <section aria-label="Alimentar a Miku" className="mt-6">
          <h2 className="font-display text-lg font-bold text-[var(--text)]">🍽️ Alimentar</h2>
          <div className="mt-2 grid grid-cols-4 gap-2">
            {(
              [
                { key: "onigiri", emoji: "🍙", label: "Onigiri" },
                { key: "ramen", emoji: "🍜", label: "Ramen" },
                { key: "bolo", emoji: "🍰", label: "Bolo" },
                { key: "cafe", emoji: "☕", label: "Café c/ leite" },
              ] as const
            ).map((f) => (
              <button
                key={f.key}
                type="button"
                aria-label={`Dar ${f.label} pra Miku`}
                disabled={busy}
                onClick={() => feedMut.mutate(f.key)}
                className="flex min-h-[76px] flex-col items-center justify-center gap-1 rounded-3xl bg-[var(--surface)] px-1 py-3 shadow-sm ring-1 ring-[var(--border)] transition active:scale-95 disabled:opacity-60"
              >
                <span className="text-3xl" aria-hidden>{f.emoji}</span>
                <span className="font-display text-xs font-semibold text-[var(--text)]">{f.label}</span>
              </button>
            ))}
          </div>
        </section>

        {/* Play */}
        <section aria-label="Brincar com a Miku" className="mt-5">
          <h2 className="font-display text-lg font-bold text-[var(--text)]">🎮 Brincar</h2>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {(
              [
                { key: "dancar", emoji: "💃", label: "Dançar" },
                { key: "explorar", emoji: "🗺️", label: "Explorar" },
                { key: "bolinha", emoji: "⚽", label: "Bolinha" },
              ] as const
            ).map((g) => (
              <button
                key={g.key}
                type="button"
                aria-label={`Brincar de ${g.label} com a Miku`}
                disabled={busy}
                onClick={() => playMut.mutate(g.key)}
                className="flex min-h-[76px] flex-col items-center justify-center gap-1 rounded-3xl bg-[var(--surface)] px-1 py-3 shadow-sm ring-1 ring-[var(--border)] transition active:scale-95 disabled:opacity-60"
              >
                <span className="text-3xl" aria-hidden>{g.emoji}</span>
                <span className="font-display text-xs font-semibold text-[var(--text)]">{g.label}</span>
              </button>
            ))}
          </div>
          <p className="mt-2 text-center text-xs text-[var(--dim)]">
            Cuidados até hoje: {pet.totalFeeds} comidinhas · {pet.totalPlays} brincadeiras · {pet.totalPets} carinhos · {pet.totalChats} conversas
          </p>
        </section>

        {/* Chat */}
        <section aria-label="Conversar com a Miku" className="mt-6">
          <h2 className="font-display text-lg font-bold text-[var(--text)]">💬 Conversar com a Miku</h2>
          <div className="mt-2 rounded-3xl bg-[var(--surface)] p-3 shadow-sm ring-1 ring-[var(--border)]">
            <div className="max-h-80 space-y-2 overflow-y-auto px-1 py-1" aria-live="polite">
              {messages.map((m) =>
                m.role === "user" ? (
                  <div key={m.id} className="flex justify-end">
                    <p className="max-w-[80%] rounded-2xl rounded-br-md bg-[var(--accent)] px-3 py-2 text-sm leading-snug text-[var(--on-accent)]">
                      {m.text}
                    </p>
                  </div>
                ) : (
                  <div key={m.id} className="flex justify-start">
                    <p className="max-w-[80%] rounded-2xl rounded-bl-md bg-[#ede9fe] px-3 py-2 text-sm leading-snug text-[#2e1065] dark:bg-[#372b63] dark:text-[#ede9fe]">
                      {m.text}
                    </p>
                  </div>
                ),
              )}
              {chatMut.isPending && (
                <div className="flex justify-start">
                  <p className="rounded-2xl rounded-bl-md bg-[#ede9fe] px-3 py-2 text-sm text-[#2e1065] dark:bg-[#372b63] dark:text-[#ede9fe]">
                    Miku está digitando<span aria-hidden>...</span>
                  </p>
                </div>
              )}
              <div ref={chatEndRef} />
            </div>
            <form onSubmit={onSendChat} className="mt-2 flex items-center gap-2">
              <label htmlFor="chat-input" className="sr-only">Mensagem pra Miku</label>
              <input
                id="chat-input"
                {...FIELDS.chat.message}
                value={chatText}
                onChange={(e) => setChatText(e.target.value)}
                placeholder="Fala com a Miku..."
                className="min-h-11 flex-1 rounded-full bg-[var(--space-surface-alt)] px-4 text-sm text-[var(--text)] outline-none ring-[var(--border)] placeholder:text-[var(--dim)] focus:ring-2 focus:ring-[var(--accent)]"
              />
              <button
                type="submit"
                aria-label="Enviar mensagem pra Miku"
                disabled={chatMut.isPending}
                className="font-display flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-lg text-[var(--on-accent)] shadow transition active:scale-95 disabled:opacity-60"
              >
                <span aria-hidden>➤</span>
              </button>
            </form>
            {chatError && (
              <p role="alert" className="mt-2 px-1 text-sm font-medium text-red-600 dark:text-red-400">{chatError}</p>
            )}
          </div>
          <p className="mt-3 text-center text-xs leading-relaxed text-[var(--dim)]">
            Protótipo do seu app Tamagotchi: aqui a Miku vive neste aparelhinho. Num app Android de verdade, ela conversaria pelo Meta Model API (Muse Spark) — este é o primeiro passo pra testar a ideia. 💜
          </p>
        </section>
      </main>
    </div>
  );
}
