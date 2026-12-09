import { useEffect, useRef, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaTopScrim } from "@hatch/space-sdk/client";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";

const FIELDS = actionFields<typeof Actions>();

type State = ApiResponse<typeof api, "getState">;
type Pet = State["pet"];

const MOOD_PHRASES: Record<string, string> = {
  happy: "Que dia bom pra uma aventura, né? 💜",
  playful: "Tô com energia de sobra! Brinca comigo, brinca!",
  hungry: "Minha barriguinha tá roncando... tem um onigiri aí? 🍙",
  sleepy: "Bocejo... minhas pálpebras tão pesadinhas...",
  sad: "Tô meio tristinho... um carinho ajudava...",
  sleeping: "Zzz... sonhando com aventuras...",
};

const MOOD_EMOJI: Record<string, string> = {
  happy: "😊",
  playful: "🤩",
  hungry: "😋",
  sleepy: "😴",
  sad: "😢",
  sleeping: "💤",
};

function moodImage(pet: Pet): { src: string | null; alt: string } {
  const name = pet.name ?? "Seu companheiro";
  switch (pet.mood) {
    case "sleeping":
    case "sleepy":
      return { src: pet.images.sleepy, alt: `${name} sonolento, bocejando` };
    case "hungry":
    case "sad":
      return { src: pet.images.hungry, alt: `${name} com fome, segurando a barriga` };
    case "playful":
      return { src: pet.images.playful, alt: `${name} pulando de alegria` };
    default:
      return { src: pet.images.happy, alt: `${name} feliz, acenando` };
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
  const [hatchName, setHatchName] = useState("");
  const [hatchDesc, setHatchDesc] = useState("");
  const [hatchError, setHatchError] = useState<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const bubbleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Only scroll to the chat when the caretaker actually sends a message —
  // care buttons (feed/play/pet/sleep/gift) must never yank the page down.
  const pendingChatScroll = useRef(false);

  const state = useQuery({
    queryKey: ["pet-state"],
    queryFn: () => api.getState({}),
    refetchInterval: 60000,
  });

  const pet = state.data?.pet;
  const messages = state.data?.messages ?? [];

  useEffect(() => {
    if (!pendingChatScroll.current) return;
    pendingChatScroll.current = false;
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

  const hatchMut = useMutation({
    mutationFn: async (input: { name: string; description: string }) => await api.hatch(input),
    onSuccess: (data) => {
      queryClient.setQueryData(["pet-state"], data);
      setHatchError(null);
      showReaction(data.reaction, ["🐣", "✨", "💜"]);
    },
    onError: (e) => setHatchError(e instanceof Error ? e.message : "Não deu pra chocar o ovo agora. Tenta de novo!"),
  });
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
    onError: (e) => {
      pendingChatScroll.current = false;
      setChatError(e instanceof Error ? e.message : "A mensagem não foi. Tenta de novo!");
    },
  });
  const giftMut = useMutation({
    mutationFn: async () => await api.claimGift({}),
    onSuccess: (data) => applyResult(data, ["🎁", "✨", "💜"]),
    onError: (e) => setActionError(e instanceof Error ? e.message : "Não deu pra abrir o presente agora. Tenta de novo!"),
  });

  const busy = feedMut.isPending || playMut.isPending || petMut.isPending || sleepMut.isPending || giftMut.isPending;

  function onSendChat(ev: FormEvent) {
    ev.preventDefault();
    const msg = chatText.trim();
    if (!msg) {
      setChatError("Escreve alguma coisinha primeiro 💬");
      return;
    }
    setChatText("");
    pendingChatScroll.current = true;
    chatMut.mutate(msg);
  }

  function onHatch(ev: FormEvent) {
    ev.preventDefault();
    const name = hatchName.trim();
    const description = hatchDesc.trim();
    if (!name) {
      setHatchError("Dá um nome pro seu companheiro primeiro 🥚");
      return;
    }
    if (description.length < 10) {
      setHatchError("Conta um pouquinho mais sobre ele (pelo menos 10 caracteres) pra arte ficar parecida 💜");
      return;
    }
    setHatchError(null);
    hatchMut.mutate({ name, description });
  }

  if (state.isPending) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg)] px-4">
        <div className="text-center">
          <div className="anim-wiggle text-6xl" aria-hidden>🥚</div>
          <p className="font-display mt-4 text-lg font-semibold text-[var(--text)]">Aquecendo o ovinho...</p>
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
          <p className="font-display mt-3 text-lg font-semibold text-[var(--text)]">O ovinho não respondeu</p>
          <p className="mt-1 text-sm text-[var(--dim)]">Não consegui carregar seu Tamagotchi. Verifica sua conexão e tenta de novo.</p>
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

  if (!pet.hatched) {
    return (
      <div className="min-h-screen bg-[var(--bg)]">
        <SafeAreaTopScrim backgroundColor="var(--bg)" />
        <main className="mx-auto w-full max-w-md px-4 pb-10 sm:max-w-lg">
          <section aria-label="Chocar o ovo do seu companheiro" className="pt-6">
            <div className="screen-dots relative overflow-hidden rounded-[28px] border-4 border-[#2e1065]/70 bg-[#ede9fe] px-5 pb-6 pt-8 shadow-inner dark:bg-[#221a3f]">
              <div className="anim-sway text-center text-[110px] leading-none" aria-hidden>🥚</div>
              <h1 className="font-display mt-4 text-center text-2xl font-bold text-[#241b3a] dark:text-[#f1ecff]">
                Tem alguém dentro deste ovo...
              </h1>
              <p className="mx-auto mt-2 max-w-sm text-center text-sm leading-relaxed text-[#4c4370] dark:text-[#c9c0ee]">
                Este Tamagotchi não vem com um personagem pronto: quem nasce dele é o <strong>seu</strong> companheiro.
                Descreve aqui embaixo como ele é — a aparência, as cores e o jeitinho do seu Muse — que na hora de
                chocar a gente gera as animações dele (feliz, animado, faminto e sonolento) a partir da sua descrição.
              </p>
            </div>

            <form onSubmit={onHatch} className="mt-4 rounded-3xl bg-[var(--surface)] p-4 shadow-sm ring-1 ring-[var(--border)]">
              <label htmlFor="hatch-name" className="font-display text-sm font-semibold text-[var(--text)]">
                Nome do seu companheiro
              </label>
              <input
                id="hatch-name"
                {...FIELDS.hatch.name}
                value={hatchName}
                onChange={(e) => setHatchName(e.target.value)}
                placeholder="Ex.: Miku, Bolt, Luna..."
                disabled={hatchMut.isPending}
                className="mt-1 min-h-11 w-full rounded-2xl bg-[var(--space-surface-alt)] px-4 text-sm text-[var(--text)] outline-none ring-[var(--border)] placeholder:text-[var(--dim)] focus:ring-2 focus:ring-[var(--accent)] disabled:opacity-60"
              />
              <label htmlFor="hatch-desc" className="font-display mt-4 block text-sm font-semibold text-[var(--text)]">
                Como é o seu Muse?
              </label>
              <textarea
                id="hatch-desc"
                {...FIELDS.hatch.description}
                value={hatchDesc}
                onChange={(e) => setHatchDesc(e.target.value)}
                rows={5}
                disabled={hatchMut.isPending}
                placeholder="Ex.: uma garotinha chibi de cabelo roxo comprido num rabo de cavalo, pele café-com-leite, blusa verde-água, shorts pretos, botas marrons de aventureira e óculos redondos vermelhos; carinhosa, animada e curiosa"
                className="mt-1 w-full resize-none rounded-2xl bg-[var(--space-surface-alt)] px-4 py-3 text-sm leading-relaxed text-[var(--text)] outline-none ring-[var(--border)] placeholder:text-[var(--dim)] focus:ring-2 focus:ring-[var(--accent)] disabled:opacity-60"
              />
              <p className="mt-1 text-xs leading-relaxed text-[var(--dim)]">
                Vale qualquer personagem: gente, bichinho, robôzinho... Quanto mais detalhes de cor, roupa e acessórios, mais a arte combina com a sua descrição.
              </p>
              {hatchError && (
                <p role="alert" className="mt-3 rounded-2xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:bg-red-950/60 dark:text-red-300">
                  {hatchError}
                </p>
              )}
              <button
                type="submit"
                disabled={hatchMut.isPending}
                className="font-display mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[var(--accent)] px-6 text-base font-bold text-[var(--on-accent)] shadow transition active:scale-[0.98] disabled:opacity-70"
              >
                {hatchMut.isPending ? (
                  <>
                    <span className="anim-wiggle inline-block" aria-hidden>🥚</span>
                    Desenhando seu companheiro... pode levar um tempinho
                  </>
                ) : (
                  <>🐣 Chocar o ovo</>
                )}
              </button>
              {hatchMut.isPending && (
                <p className="mt-2 text-center text-xs text-[var(--dim)]">
                  Gerando as 4 animações dele a partir da sua descrição. Não fecha a página, tá?
                </p>
              )}
            </form>
          </section>
        </main>
      </div>
    );
  }

  const petName = pet.name ?? "Seu companheiro";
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
        <section aria-label={`Tamagotchi de ${petName}`} className="relative mx-auto mt-4 w-full max-w-[400px]">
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

              {/* Companion */}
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
                {img.src ? (
                  <img
                    key={img.src}
                    src={img.src}
                    alt={img.alt}
                    className={`${moodAnim(pet)} anim-pop h-full w-full object-contain drop-shadow-[0_10px_14px_rgba(46,16,101,0.25)]`}
                    draggable={false}
                  />
                ) : (
                  <div
                    className={`${moodAnim(pet)} anim-pop flex h-full w-full items-center justify-center`}
                    role="img"
                    aria-label={img.alt}
                  >
                    <span className="text-[120px] leading-none drop-shadow-[0_10px_14px_rgba(46,16,101,0.25)]" aria-hidden>
                      {MOOD_EMOJI[pet.mood] ?? "😊"}
                    </span>
                  </div>
                )}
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
                  aria-label={`Fazer carinho em ${petName}`}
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
                  aria-label={pet.isSleeping ? `Acordar ${petName}` : `Colocar ${petName} pra dormir`}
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
                  aria-label={`Tocar em ${petName} para chamar atenção`}
                  disabled={busy}
                  onClick={() => petMut.mutate()}
                  className="flex h-14 w-14 items-center justify-center rounded-full bg-[#14b8a6] text-2xl shadow-[0_6px_0_#115e59,0_10px_16px_rgba(0,0,0,0.3)] transition active:translate-y-1 active:shadow-[0_2px_0_#115e59] disabled:opacity-60"
                >
                  <span aria-hidden>👋</span>
                </button>
                <span className="font-display text-xs font-bold text-white/95">Oi!</span>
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
        <section aria-label={`Alimentar ${petName}`} className="mt-6">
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
                aria-label={`Dar ${f.label} pra ${petName}`}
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
        <section aria-label={`Brincar com ${petName}`} className="mt-5">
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
                aria-label={`Brincar de ${g.label} com ${petName}`}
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

        {/* Daily missions */}
        <section aria-label={`Missões de hoje de ${petName}`} className="mt-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-lg font-bold text-[var(--text)]">🎯 Missões de hoje</h2>
            <span
              className="font-display rounded-full bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text)] shadow-sm"
              title="Sua sequência de dias cuidando — ela nunca zera se você faltar um dia"
            >
              💛 {pet.missions.streak} {pet.missions.streak === 1 ? "dia" : "dias"} de cuidado
            </span>
          </div>
          <div className="mt-2 rounded-3xl bg-[var(--surface)] p-3 shadow-sm ring-1 ring-[var(--border)]">
            <ul className="space-y-2">
              {pet.missions.items.map((m) => (
                <li
                  key={m.key}
                  className={`flex items-center gap-3 rounded-2xl px-3 py-2.5 ${
                    m.done ? "bg-emerald-50 dark:bg-emerald-950/40" : "bg-[var(--space-surface-alt)]"
                  }`}
                >
                  <span className="text-2xl" aria-hidden>{m.done ? "✅" : m.emoji}</span>
                  <span className="font-display flex-1 text-sm font-semibold text-[var(--text)]">
                    {m.label} {m.target} {m.target === 1 ? "vez" : "vezes"}
                  </span>
                  <span className={`font-display text-sm font-bold ${m.done ? "text-emerald-600 dark:text-emerald-400" : "text-[var(--dim)]"}`}>
                    {m.progress}/{m.target}
                  </span>
                </li>
              ))}
            </ul>
            {pet.missions.allDone && !pet.missions.giftClaimed ? (
              <button
                type="button"
                aria-label={`Abrir o presente do dia de ${petName}`}
                disabled={giftMut.isPending}
                onClick={() => giftMut.mutate()}
                className="font-display anim-wiggle mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[var(--accent)] px-6 text-base font-bold text-[var(--on-accent)] shadow transition active:scale-[0.98] disabled:opacity-70"
              >
                🎁 Abrir o presente do dia!
              </button>
            ) : pet.missions.giftClaimed ? (
              <p className="mt-3 rounded-2xl bg-[#ede9fe] px-4 py-3 text-center text-sm font-medium text-[#2e1065] dark:bg-[#372b63] dark:text-[#ede9fe]">
                🎁 Presente de hoje aberto! Amanhã tem outro esperando por vocês.
                {pet.missions.totalGifts > 1 ? ` (${pet.missions.totalGifts} presentes abertos até hoje)` : ""}
              </p>
            ) : (
              <p className="mt-3 text-center text-xs leading-relaxed text-[var(--dim)]">
                Complete as 3 missõezinhas pra abrir o presente do dia 🎁 Sem pressa e sem castigo: se hoje não der, amanhã tem missões novinhas — e sua sequência de cuidado nunca zera por uma falta. 💛
              </p>
            )}
          </div>
        </section>

        {/* Chat */}
        <section aria-label={`Conversar com ${petName}`} className="mt-6">
          <h2 className="font-display text-lg font-bold text-[var(--text)]">💬 Conversar com {petName}</h2>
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
                    {petName} está digitando<span aria-hidden>...</span>
                  </p>
                </div>
              )}
              <div ref={chatEndRef} />
            </div>
            <form onSubmit={onSendChat} className="mt-2 flex items-center gap-2">
              <label htmlFor="chat-input" className="sr-only">Mensagem pra {petName}</label>
              <input
                id="chat-input"
                {...FIELDS.chat.message}
                value={chatText}
                onChange={(e) => setChatText(e.target.value)}
                placeholder={`Fala com ${petName}...`}
                className="min-h-11 flex-1 rounded-full bg-[var(--space-surface-alt)] px-4 text-sm text-[var(--text)] outline-none ring-[var(--border)] placeholder:text-[var(--dim)] focus:ring-2 focus:ring-[var(--accent)]"
              />
              <button
                type="submit"
                aria-label={`Enviar mensagem pra ${petName}`}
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
            {petName} nasceu da descrição que você deu no ovo — é assim que cada pessoa que rodar este projeto ganha o próprio companheiro, com a carinha do Muse dela. 💜
          </p>
        </section>
      </main>
    </div>
  );
}
