import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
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

const XMAS_MOOD_PHRASES: Record<string, string> = {
  happy: "Ho ho ho! As luzinhas de Natal me deixam tão feliz! 🎄",
  playful: "Neve, luzinhas e você! Melhor época do ano, bora brincar! ❄️",
  hungry: "Minha barriguinha tá pedindo um biscoito de gengibre... 🍪",
  sleepy: "Bocejo... sonhar com o Papai Noel chegando de trenó... 🛷",
  sad: "Tô meio tristinho... um chocolate quente e um carinho ajudava... 🍫",
  sleeping: "Zzz... sonhando com a rena e as luzinhas... 🦌",
};

// Neve caindo sobre a página inteira (só na temporada de Natal, e dá pra
// desligar nas Configurações). Flocos gerados uma vez, posições fixas.
function Snowfall() {
  const flakes = useMemo(
    () =>
      Array.from({ length: 42 }, (_, i) => {
        const seed = (i * 2654435761) % 1000;
        return {
          left: (seed % 100) + (i % 3) * 0.3,
          size: 3 + (seed % 5),
          duration: 9 + (seed % 9),
          delay: -((seed % 140) / 10),
          drift: ((seed % 60) - 30) * 1.4,
          opacity: 0.45 + (seed % 50) / 100,
        };
      }),
    [],
  );
  return (
    <div className="pointer-events-none fixed inset-0 z-40 overflow-hidden" aria-hidden>
      {flakes.map((f, i) => (
        <span
          key={i}
          className="snowflake"
          style={
            {
              left: `${f.left}%`,
              width: f.size,
              height: f.size,
              animationDuration: `${f.duration}s`,
              animationDelay: `${f.delay}s`,
              "--flake-drift": `${f.drift}px`,
              "--flake-opacity": f.opacity,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}

const XMAS_LIGHT_COLORS = ["#ef4444", "#f59e0b", "#22c55e", "#38bdf8", "#f472b6", "#facc15"];

// Fiozinho de luzinhas coloridas piscando, pra enfeitar o aparelho e os cartões.
function ChristmasLights({ count = 14 }: { count?: number }) {
  return (
    <div className="pointer-events-none flex items-start justify-between px-1" aria-hidden>
      {Array.from({ length: count }, (_, i) => (
        <span key={i} className="flex flex-col items-center">
          <span className="block w-px bg-black/25" style={{ height: i % 2 === 0 ? 7 : 13 }} />
          <span
            className="xmas-light block h-2.5 w-2.5 rounded-full"
            style={{
              background: XMAS_LIGHT_COLORS[i % XMAS_LIGHT_COLORS.length],
              boxShadow: `0 0 8px 2px ${XMAS_LIGHT_COLORS[i % XMAS_LIGHT_COLORS.length]}66`,
              animationDelay: `${(i % 6) * 0.27}s`,
            }}
          />
        </span>
      ))}
    </div>
  );
}

// ---- Personagem padrão do Modo Economia de tokens ----
// A ready-made companion drawn by hand as SVG: no image is ever generated
// for it, so this mode spends no image-generation tokens. It has a face per
// mood and visibly grows per stage (sprout → bigger sprout → scarf → scarf
// + star badge), mirroring the generative mode's visual evolution.
function stageIdxForLevel(level: number): number {
  return level <= 2 ? 0 : level <= 4 ? 1 : level <= 7 ? 2 : 3;
}

function buildDefaultPetSvg(mood: string, stageIdx: number): string {
  const s = Math.max(0, Math.min(3, stageIdx));
  const eyeY = 126;
  let eyes = "";
  let mouth = "";
  let extra = "";
  if (mood === "playful") {
    eyes = `<circle cx="93" cy="${eyeY}" r="8" fill="#2e1065"/><circle cx="147" cy="${eyeY}" r="8" fill="#2e1065"/><circle cx="96" cy="${eyeY - 3}" r="3" fill="#ffffff"/><circle cx="150" cy="${eyeY - 3}" r="3" fill="#ffffff"/>`;
    mouth = `<ellipse cx="120" cy="150" rx="10" ry="8" fill="#7f1d3d"/><ellipse cx="120" cy="154" rx="6" ry="3.5" fill="#f472b6"/>`;
  } else if (mood === "hungry") {
    eyes = `<circle cx="93" cy="${eyeY + 2}" r="6.5" fill="#2e1065"/><circle cx="147" cy="${eyeY + 2}" r="6.5" fill="#2e1065"/><path d="M84 ${eyeY - 10} q9 -6 18 -2" stroke="#2e1065" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M138 ${eyeY - 12} q9 -4 18 2" stroke="#2e1065" stroke-width="4" fill="none" stroke-linecap="round"/>`;
    mouth = `<ellipse cx="120" cy="152" rx="7" ry="9" fill="#7f1d3d"/>`;
    extra = `<path d="M198 148 q7 7 0 14 M207 142 q7 7 0 14" stroke="#7c3aed" stroke-width="3" fill="none" stroke-linecap="round" opacity="0.5"/>`;
  } else if (mood === "sleepy" || mood === "sleeping") {
    eyes = `<path d="M84 ${eyeY} q9 7 18 0" stroke="#2e1065" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M138 ${eyeY} q9 7 18 0" stroke="#2e1065" stroke-width="5" fill="none" stroke-linecap="round"/>`;
    mouth = `<circle cx="120" cy="150" r="4.5" fill="#7f1d3d"/>`;
    extra = `<path d="M190 54 h17 l-17 15 h17" stroke="#7c3aed" stroke-width="4.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M206 30 h12 l-12 11 h12" stroke="#a78bfa" stroke-width="3.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
  } else if (mood === "sad") {
    eyes = `<circle cx="93" cy="${eyeY + 3}" r="6" fill="#2e1065"/><circle cx="147" cy="${eyeY + 3}" r="6" fill="#2e1065"/><path d="M84 112 l17 6" stroke="#2e1065" stroke-width="4" stroke-linecap="round"/><path d="M156 112 l-17 6" stroke="#2e1065" stroke-width="4" stroke-linecap="round"/>`;
    mouth = `<path d="M110 160 q10 -8 20 0" stroke="#2e1065" stroke-width="4.5" fill="none" stroke-linecap="round"/>`;
  } else {
    eyes = `<circle cx="93" cy="${eyeY}" r="7" fill="#2e1065"/><circle cx="147" cy="${eyeY}" r="7" fill="#2e1065"/><circle cx="95.5" cy="${eyeY - 2.5}" r="2.6" fill="#ffffff"/><circle cx="149.5" cy="${eyeY - 2.5}" r="2.6" fill="#ffffff"/>`;
    mouth = `<path d="M108 146 q12 11 24 0" stroke="#2e1065" stroke-width="4.5" fill="none" stroke-linecap="round"/>`;
  }
  const leafRx = 8 + s * 2.5;
  const leafRy = 4.5 + s * 1.2;
  const sprout = `<path d="M120 80 q3 -13 -2 -22" stroke="#059669" stroke-width="5" fill="none" stroke-linecap="round"/><ellipse cx="${120 - leafRx - 2}" cy="56" rx="${leafRx}" ry="${leafRy}" fill="#34d399"/><ellipse cx="${120 + leafRx + 2}" cy="52" rx="${leafRx}" ry="${leafRy}" fill="#10b981"/>`;
  const flower = s >= 3 ? `<circle cx="119" cy="42" r="7.5" fill="#f472b6"/><circle cx="119" cy="42" r="3" fill="#fbbf24"/>` : "";
  const scarf =
    s >= 2
      ? `<path d="M62 106 q58 24 116 0 l0 17 q-58 22 -116 0 z" fill="#fb923c"/><rect x="160" y="118" width="15" height="30" rx="6" fill="#f97316"/>`
      : "";
  const badge =
    s >= 3
      ? `<polygon points="120,166 124.5,175 134.5,175.5 126.5,182 129.5,191.5 120,186 110.5,191.5 113.5,182 105.5,175.5 115.5,175" fill="#fbbf24" stroke="#b45309" stroke-width="1.6"/>`
      : "";
  const arms =
    mood === "playful"
      ? `<ellipse cx="49" cy="108" rx="10" ry="19" fill="#a78bfa"/><ellipse cx="191" cy="108" rx="10" ry="19" fill="#a78bfa"/>`
      : `<ellipse cx="50" cy="152" rx="10" ry="18" fill="#a78bfa"/><ellipse cx="190" cy="152" rx="10" ry="18" fill="#a78bfa"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 240 240"><ellipse cx="56" cy="72" rx="15" ry="24" fill="#a78bfa"/><ellipse cx="56" cy="72" rx="7" ry="14" fill="#c4b5fd"/><ellipse cx="184" cy="72" rx="15" ry="24" fill="#a78bfa"/><ellipse cx="184" cy="72" rx="7" ry="14" fill="#c4b5fd"/><ellipse cx="88" cy="205" rx="17" ry="8" fill="#7c3aed"/><ellipse cx="152" cy="205" rx="17" ry="8" fill="#7c3aed"/><ellipse cx="120" cy="140" rx="72" ry="66" fill="#a78bfa"/><ellipse cx="120" cy="160" rx="44" ry="37" fill="#ede9fe" opacity="0.92"/>${arms}${sprout}${flower}${scarf}${eyes}${mouth}<ellipse cx="76" cy="146" rx="10" ry="6" fill="#f9a8d4" opacity="0.75"/><ellipse cx="164" cy="146" rx="10" ry="6" fill="#f9a8d4" opacity="0.75"/>${badge}${extra}</svg>`;
}

function defaultPetUri(mood: string, stageIdx: number): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(buildDefaultPetSvg(mood, stageIdx))}`;
}

// The portrait for one mood: in Modo Economia it is always the hand-drawn
// standard character (in the visual form of the current growth stage); in
// Modo Generativo it is the generated art stored for that mood.
function petArt(pet: Pet, key: "happy" | "hungry" | "sleepy" | "playful"): string | null {
  if (pet.mode === "economia") return defaultPetUri(key, stageIdxForLevel(pet.level));
  return pet.images[key];
}

function moodImage(pet: Pet): { src: string | null; alt: string } {
  const name = pet.name ?? "Seu companheiro";
  switch (pet.mood) {
    case "sleeping":
    case "sleepy":
      return { src: petArt(pet, "sleepy"), alt: `${name} sonolento, bocejando` };
    case "hungry":
    case "sad":
      return { src: petArt(pet, "hungry"), alt: `${name} com fome, segurando a barriga` };
    case "playful":
      return { src: petArt(pet, "playful"), alt: `${name} pulando de alegria` };
    default:
      return { src: petArt(pet, "happy"), alt: `${name} feliz, acenando` };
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

const MEMORY_EMOJIS = ["🍙", "🍜", "🍰", "🍦"];

function memoryStars(moves: number, seconds: number): number {
  return moves <= 7 && seconds <= 90 ? 3 : moves <= 11 ? 2 : 1;
}

function catchStars(score: number): number {
  return score >= 18 ? 3 : score >= 11 ? 2 : score >= 5 ? 1 : 0;
}

function runStars(coins: number): number {
  return coins >= 15 ? 3 : coins >= 8 ? 2 : coins >= 3 ? 1 : 0;
}

function StarRow({ stars }: { stars: number }) {
  return (
    <span className="text-2xl" aria-label={`${stars} de 3 estrelas`}>
      {"⭐".repeat(stars)}
      <span className="opacity-30">{"⭐".repeat(3 - stars)}</span>
    </span>
  );
}

function MemoryGame({
  petName,
  onDone,
  onClose,
}: {
  petName: string;
  onDone: (r: { moves: number; seconds: number }) => void;
  onClose: () => void;
}) {
  const [deck] = useState(() => {
    const cards = [...MEMORY_EMOJIS, ...MEMORY_EMOJIS].map((emoji, i) => ({ id: i, emoji }));
    for (let i = cards.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [cards[i], cards[j]] = [cards[j]!, cards[i]!];
    }
    return cards;
  });
  const [open, setOpen] = useState<number[]>([]);
  const [matched, setMatched] = useState<Set<string>>(new Set());
  const [moves, setMoves] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const [finished, setFinished] = useState(false);
  const startedAt = useRef(Date.now());
  const lock = useRef(false);
  const sent = useRef(false);

  useEffect(() => {
    if (finished) return;
    const t = setInterval(() => setSeconds(Math.floor((Date.now() - startedAt.current) / 1000)), 500);
    return () => clearInterval(t);
  }, [finished]);

  function flip(idx: number) {
    if (finished || lock.current) return;
    const card = deck[idx]!;
    if (open.includes(idx) || matched.has(card.emoji)) return;
    const next = [...open, idx];
    setOpen(next);
    if (next.length === 2) {
      const newMoves = moves + 1;
      setMoves(newMoves);
      const [a, b] = next;
      if (deck[a!]!.emoji === deck[b!]!.emoji) {
        const nm = new Set(matched);
        nm.add(card.emoji);
        setMatched(nm);
        setOpen([]);
        if (nm.size === MEMORY_EMOJIS.length) {
          const secs = Math.floor((Date.now() - startedAt.current) / 1000);
          setSeconds(secs);
          setFinished(true);
          if (!sent.current) {
            sent.current = true;
            onDone({ moves: newMoves, seconds: secs });
          }
        }
      } else {
        lock.current = true;
        setTimeout(() => {
          setOpen([]);
          lock.current = false;
        }, 750);
      }
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4" role="dialog" aria-modal="true" aria-label="Jogo da memória">
      <div className="w-full max-w-sm rounded-3xl bg-[var(--surface)] p-4 shadow-xl">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-lg font-bold text-[var(--text)]">🧠 Jogo da memória</h3>
          <button type="button" aria-label="Fechar mini-jogo" onClick={onClose} className="font-display flex h-10 w-10 items-center justify-center rounded-full bg-[var(--space-surface-alt)] text-lg text-[var(--text)]">
            ✕
          </button>
        </div>
        <p className="mt-1 text-sm text-[var(--dim)]">
          Ache os 4 pares de comidinhas de {petName}! Movimentos: <strong>{moves}</strong> · Tempo: <strong>{seconds}s</strong>
        </p>
        <div className="mt-3 grid grid-cols-4 gap-2">
          {deck.map((card, idx) => {
            const faceUp = open.includes(idx) || matched.has(card.emoji);
            return (
              <button
                key={card.id}
                type="button"
                aria-label={faceUp ? `Carta ${card.emoji}` : "Carta virada"}
                onClick={() => flip(idx)}
                className={`flex h-16 items-center justify-center rounded-2xl text-3xl shadow-sm transition ${
                  matched.has(card.emoji)
                    ? "bg-emerald-100 dark:bg-emerald-900/50"
                    : faceUp
                      ? "bg-[#ede9fe] dark:bg-[#372b63]"
                      : "bg-[var(--accent)]"
                }`}
              >
                {faceUp ? card.emoji : "💜"}
              </button>
            );
          })}
        </div>
        {finished ? (
          <div className="mt-4 text-center">
            <StarRow stars={memoryStars(moves, seconds)} />
            <p className="font-display mt-1 text-sm font-semibold text-[var(--text)]">
              Você achou todos os pares em {moves} movimentos! A recompensa já caiu na telinha do {petName}. 🎉
            </p>
            <button type="button" onClick={onClose} className="font-display mt-3 min-h-11 w-full rounded-full bg-[var(--accent)] px-6 font-bold text-[var(--on-accent)]">
              Voltar pro {petName}
            </button>
          </div>
        ) : (
          <p className="mt-3 text-center text-xs text-[var(--dim)]">Menos movimentos = mais estrelas ⭐⭐⭐</p>
        )}
      </div>
    </div>
  );
}

type FallingItem = { id: number; emoji: string; good: boolean; left: number; dur: number };

const CATCH_GOOD = ["🍙", "🍜", "🍰", "🍦", "🍓"];
const CATCH_BAD = ["🪨", "🧦"];

function CatchGame({
  petName,
  onDone,
  onClose,
}: {
  petName: string;
  onDone: (r: { score: number }) => void;
  onClose: () => void;
}) {
  const [items, setItems] = useState<FallingItem[]>([]);
  const [score, setScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState(30);
  const [finished, setFinished] = useState(false);
  const idRef = useRef(0);
  const scoreRef = useRef(0);
  const sent = useRef(false);

  useEffect(() => {
    const spawn = setInterval(() => {
      const good = Math.random() < 0.72;
      const item: FallingItem = {
        id: ++idRef.current,
        emoji: good
          ? CATCH_GOOD[Math.floor(Math.random() * CATCH_GOOD.length)]!
          : CATCH_BAD[Math.floor(Math.random() * CATCH_BAD.length)]!,
        good,
        left: 4 + Math.random() * 84,
        dur: 1500 + Math.random() * 900,
      };
      setItems((prev) => [...prev.slice(-14), item]);
      setTimeout(() => setItems((prev) => prev.filter((i) => i.id !== item.id)), item.dur + 60);
    }, 620);
    const clock = setInterval(() => {
      setTimeLeft((t) => {
        if (t <= 1) {
          clearInterval(spawn);
          clearInterval(clock);
          setFinished(true);
          if (!sent.current) {
            sent.current = true;
            onDone({ score: scoreRef.current });
          }
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    return () => {
      clearInterval(spawn);
      clearInterval(clock);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function tap(item: FallingItem) {
    if (finished) return;
    setItems((prev) => prev.filter((i) => i.id !== item.id));
    const next = item.good ? scoreRef.current + 1 : Math.max(0, scoreRef.current - 2);
    scoreRef.current = next;
    setScore(next);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4" role="dialog" aria-modal="true" aria-label="Pega-petisco">
      <div className="w-full max-w-sm rounded-3xl bg-[var(--surface)] p-4 shadow-xl">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-lg font-bold text-[var(--text)]">🍙 Pega-petisco</h3>
          <button type="button" aria-label="Fechar mini-jogo" onClick={onClose} className="font-display flex h-10 w-10 items-center justify-center rounded-full bg-[var(--space-surface-alt)] text-lg text-[var(--text)]">
            ✕
          </button>
        </div>
        <p className="mt-1 text-sm text-[var(--dim)]">
          Toque nos petiscos gostosos de {petName} e desvie da pedra 🪨 e da meia 🧦 (−2)! Tempo: <strong>{timeLeft}s</strong> · Pontos: <strong>{score}</strong>
        </p>
        <div className="relative mt-3 h-[320px] overflow-hidden rounded-3xl bg-[#ede9fe] dark:bg-[#221a3f]">
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-label={item.good ? `Pegar ${item.emoji}` : `Desviar de ${item.emoji}`}
              onClick={() => tap(item)}
              className="anim-fall absolute top-0 flex h-12 w-12 items-center justify-center rounded-full text-3xl"
              style={{ left: `${item.left}%`, animationDuration: `${item.dur}ms` }}
            >
              {item.emoji}
            </button>
          ))}
          {finished && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-white/80 p-4 text-center dark:bg-[#17122b]/85">
              <StarRow stars={catchStars(score)} />
              <p className="font-display mt-2 text-base font-bold text-[var(--text)]">
                Você pegou {score} petiscos!
              </p>
              <p className="text-sm text-[var(--dim)]">A recompensa já caiu na telinha do {petName}. 🎉</p>
              <button type="button" onClick={onClose} className="font-display mt-3 min-h-11 rounded-full bg-[var(--accent)] px-6 font-bold text-[var(--on-accent)]">
                Voltar pro {petName}
              </button>
            </div>
          )}
        </div>
        {!finished && <p className="mt-3 text-center text-xs text-[var(--dim)]">18+ petiscos = ⭐⭐⭐ · 11+ = ⭐⭐ · 5+ = ⭐</p>}
      </div>
    </div>
  );
}

type RunEnt = {
  id: number;
  lane: number;
  kind: "coin" | "jump" | "slide" | "block";
  z: number;
  counted: boolean;
};

const RUN_KIND_EMOJI: Record<RunEnt["kind"], string> = {
  coin: "🪙",
  jump: "🚧",
  slide: "🔔",
  block: "🖥️",
};

// The generated companion portraits have an opaque, near-uniform background
// (no alpha channel), so as the Muse Run runner they showed up as a big
// square hiding the track. This cuts the background out in the browser:
// flood-fill from the image borders over pixels close to the border color,
// turning only the connected background transparent (soft alpha near the
// silhouette edge). Any failure (CORS-tainted canvas, image already
// transparent, odd background) resolves to null and the caller falls back
// to a circular crop of the original portrait.
function useCutoutImage(src: string | null): string | null {
  const [cutout, setCutout] = useState<string | null>(null);
  useEffect(() => {
    setCutout(null);
    if (!src) return;
    let cancelled = false;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const MAX = 512;
        const scale = Math.min(1, MAX / Math.max(img.naturalWidth, img.naturalHeight));
        const w = Math.max(1, Math.round(img.naturalWidth * scale));
        const h = Math.max(1, Math.round(img.naturalHeight * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const g = canvas.getContext("2d", { willReadFrequently: true });
        if (!g) return;
        g.drawImage(img, 0, 0, w, h);
        const imageData = g.getImageData(0, 0, w, h); // throws if the canvas is tainted
        const px = imageData.data;
        // Already transparent? (e.g. the Economia-mode SVG) — nothing to cut.
        if (px[3]! < 200) return;
        // Reference background color: average of the four corners.
        let br = 0, bgc = 0, bb = 0;
        for (const idx of [0, (w - 1) * 4, (h - 1) * w * 4, ((h - 1) * w + w - 1) * 4]) {
          br += px[idx]!; bgc += px[idx + 1]!; bb += px[idx + 2]!;
        }
        br /= 4; bgc /= 4; bb /= 4;
        const HARD = 42; // distance below which a pixel is surely background
        const SOFT = 110; // distance above which a background pixel stays opaque
        const distAt = (i: number) => {
          const o = i * 4;
          const dr = px[o]! - br, dg = px[o + 1]! - bgc, db = px[o + 2]! - bb;
          return Math.sqrt(dr * dr + dg * dg + db * db);
        };
        const total = w * h;
        const inBg = new Uint8Array(total);
        const queue: number[] = [];
        const seed = (i: number) => {
          if (!inBg[i] && distAt(i) < SOFT) { inBg[i] = 1; queue.push(i); }
        };
        for (let x = 0; x < w; x++) { seed(x); seed((h - 1) * w + x); }
        for (let y = 0; y < h; y++) { seed(y * w); seed(y * w + w - 1); }
        while (queue.length > 0) {
          const i = queue.pop()!;
          const x = i % w, y = (i / w) | 0;
          if (x > 0) seed(i - 1);
          if (x < w - 1) seed(i + 1);
          if (y > 0) seed(i - w);
          if (y < h - 1) seed(i + w);
        }
        let removed = 0;
        for (let i = 0; i < total; i++) {
          if (!inBg[i]) continue;
          removed++;
          const d = distAt(i);
          const o = i * 4;
          px[o + 3] = d <= HARD ? 0 : Math.round((255 * (d - HARD)) / (SOFT - HARD));
        }
        // Sanity: a plausible cutout removes the backdrop but keeps the character.
        if (removed < total * 0.05 || removed > total * 0.9) return;
        g.putImageData(imageData, 0, 0);
        if (!cancelled) setCutout(canvas.toDataURL("image/png"));
      } catch {
        // Tainted canvas or decode problem — caller uses the circular fallback.
      }
    };
    img.src = src;
    return () => { cancelled = true; };
  }, [src]);
  return cutout;
}

// Perspective projection for the Muse Run track. `z` is linear depth
// (0 = horizon, 1 = at the runner, >1 = passing the camera); the screen
// mapping is deliberately non-linear — like a real runner (Subway Surfers
// style), things are born tiny and slow near the vanishing point, then
// grow and accelerate as they approach, so distance and closing speed are
// readable at a glance. y/scale/lane-spread all derive from the same
// projected factor `p`, and opacity fades entities in from the horizon
// haze and out again as they pass the camera — no popping in or out.
const RUN_HORIZON_Y = 47.5; // % of track height where the road meets the sky
const RUN_GROUND_Y = 94.5; // % of track height at the runner's feet

function runProject(zRaw: number): { p: number; y: number; scale: number; laneSpread: number; opacity: number } {
  const z = Math.max(0, zRaw);
  const ze = Math.min(z, 1.1);
  const p = Math.pow(ze, 1.7);
  return {
    p,
    y: RUN_HORIZON_Y + p * (RUN_GROUND_Y - RUN_HORIZON_Y),
    scale: 0.14 + p * 1.18,
    laneSpread: 5 + p * 28,
    opacity: z < 0.1 ? Math.max(0, z / 0.1) : z > 1 ? Math.max(0, 1 - (z - 1) / 0.13) : 1,
  };
}

// Muse Run inside the Tamagotchi: an endless runner in 3 lanes where the
// player's own companion (its current-stage art) is the runner. Controls:
// swipe left/right to change lane, swipe up to jump the loading barriers,
// swipe down to slide under the notification panels, dodge the server
// towers — or use the arrow keys on a keyboard (no on-screen buttons).
function RunnerGame({
  petName,
  runnerImg,
  onDone,
  onClose,
}: {
  petName: string;
  runnerImg: string | null;
  onDone: (r: { score: number; moves: number; seconds: number }) => void;
  onClose: () => void;
}) {
  const [phase, setPhase] = useState<"ready" | "running" | "done">("ready");
  const [, setFrame] = useState(0);
  const runnerCutout = useCutoutImage(runnerImg);
  const laneRef = useRef(1);
  const actionRef = useRef<"run" | "jump" | "slide">("run");
  const actionEndRef = useRef(0);
  const entsRef = useRef<RunEnt[]>([]);
  const distRef = useRef(0);
  const coinsRef = useRef(0);
  const idRef = useRef(0);
  const spawnInRef = useRef(0.7);
  const startRef = useRef(0);
  const lastRef = useRef(0);
  const elapsedRef = useRef(0);
  const sentRef = useRef(false);
  const phaseRef = useRef<"ready" | "running" | "done">("ready");
  const pointerRef = useRef<{ x: number; y: number } | null>(null);

  function setPhaseBoth(p: "ready" | "running" | "done") {
    phaseRef.current = p;
    setPhase(p);
  }

  function finish() {
    if (sentRef.current) return;
    sentRef.current = true;
    setPhaseBoth("done");
    const secs = Math.max(1, Math.round(elapsedRef.current));
    onDone({ score: coinsRef.current, moves: Math.floor(distRef.current), seconds: secs });
  }

  function move(dir: -1 | 1) {
    if (phaseRef.current !== "running") return;
    laneRef.current = Math.max(0, Math.min(2, laneRef.current + dir));
  }
  function jump() {
    if (phaseRef.current !== "running") return;
    actionRef.current = "jump";
    actionEndRef.current = performance.now() + 560;
  }
  function slide() {
    if (phaseRef.current !== "running") return;
    actionRef.current = "slide";
    actionEndRef.current = performance.now() + 560;
  }

  useEffect(() => {
    if (phase !== "running") return;
    // The run clock starts on the FIRST rAF frame, using that frame's own
    // timestamp. Mixing clocks (performance.now() for the start, rAF
    // timestamps for frames) can disagree by minutes in some browsers,
    // which made `elapsed` — and with it the speed — go negative and the
    // distance count backwards. One clock only: the rAF timestamps.
    startRef.current = 0;
    lastRef.current = 0;
    elapsedRef.current = 0;
    let raf = 0;
    const tick = (now: number) => {
      if (phaseRef.current !== "running") return;
      if (startRef.current === 0) {
        startRef.current = now;
        lastRef.current = now;
      }
      // Clamp both ways: a frame timestamp slightly behind the clock the
      // effect started from must never rewind the run (negative distance).
      const dt = Math.min(0.05, Math.max(0, (now - lastRef.current) / 1000));
      lastRef.current = now;
      const elapsed = Math.max(0, (now - startRef.current) / 1000);
      elapsedRef.current = elapsed;
      const speed = 0.55 + Math.min(0.6, elapsed * 0.014); // track depth per second — brisk from the start so obstacles cross and leave the screen quickly
      distRef.current += speed * dt * 26;
      if (actionRef.current !== "run" && now > actionEndRef.current) actionRef.current = "run";

      spawnInRef.current -= dt;
      if (spawnInRef.current <= 0) {
        spawnInRef.current = 0.92 * (0.55 / speed) * (0.8 + Math.random() * 0.5);
        const lane = Math.floor(Math.random() * 3);
        if (Math.random() < 0.38) {
          for (let i = 0; i < 3; i++) {
            entsRef.current.push({ id: ++idRef.current, lane, kind: "coin", z: -0.18 * i, counted: false });
          }
        } else {
          const kinds: RunEnt["kind"][] = ["jump", "slide", "block"];
          const kind = kinds[Math.floor(Math.random() * kinds.length)]!;
          entsRef.current.push({ id: ++idRef.current, lane, kind, z: 0, counted: false });
        }
      }

      let crashed = false;
      const next: RunEnt[] = [];
      for (const ent of entsRef.current) {
        const prevZ = ent.z;
        ent.z += speed * dt;
        if (!ent.counted && prevZ < 0.92 && ent.z >= 0.92) {
          ent.counted = true;
          if (ent.lane === laneRef.current) {
            if (ent.kind === "coin") {
              coinsRef.current += 1;
              continue; // collected — disappears
            }
            const cleared =
              (ent.kind === "jump" && actionRef.current === "jump") ||
              (ent.kind === "slide" && actionRef.current === "slide");
            if (!cleared) crashed = true;
          }
        }
        if (ent.z <= 1.14) next.push(ent);
      }
      entsRef.current = next;
      setFrame((f) => f + 1);
      if (crashed) {
        finish();
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "ArrowLeft") { e.preventDefault(); move(-1); }
      else if (e.key === "ArrowRight") { e.preventDefault(); move(1); }
      else if (e.key === "ArrowUp") { e.preventDefault(); jump(); }
      else if (e.key === "ArrowDown") { e.preventDefault(); slide(); }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function onPointerDown(e: ReactPointerEvent<HTMLDivElement>) {
    pointerRef.current = { x: e.clientX, y: e.clientY };
  }
  function onPointerUp(e: ReactPointerEvent<HTMLDivElement>) {
    const start = pointerRef.current;
    pointerRef.current = null;
    if (!start || phaseRef.current !== "running") return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
    if (Math.abs(dx) > Math.abs(dy)) move(dx > 0 ? 1 : -1);
    else if (dy < 0) jump();
    else slide();
  }

  const lane = laneRef.current;
  const action = actionRef.current;
  const coins = coinsRef.current;
  const dist = Math.floor(distRef.current);
  const distRaw = distRef.current;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4" role="dialog" aria-modal="true" aria-label="Muse Run — corrida infinita">
      <div className="w-full max-w-sm rounded-3xl bg-[var(--surface)] p-4 shadow-xl">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-lg font-bold text-[var(--text)]">🏃 Muse Run</h3>
          <button type="button" aria-label="Fechar mini-jogo" onClick={onClose} className="font-display flex h-10 w-10 items-center justify-center rounded-full bg-[var(--space-surface-alt)] text-lg text-[var(--text)]">
            ✕
          </button>
        </div>
        <p className="mt-1 text-sm text-[var(--dim)]">
          {petName} corre por você! Deslize na pista: ↔ troca de pista, ↑ pula a barreira 🚧, ↓ desliza sob o painel 🔔 e desvie da torre 🖥️. No PC, use as setas do teclado. Pegue as 🪙!
        </p>

        <div
          className="relative mt-3 h-[348px] touch-none select-none overflow-hidden rounded-3xl"
          style={{ background: "linear-gradient(#312e81 0%, #7c3aed 36%, #c4b5fd 47%, #3b1470 47.5%, #2e1065 100%)" }}
          onPointerDown={onPointerDown}
          onPointerUp={onPointerUp}
          role="application"
          aria-label="Pista da corrida: deslize para controlar o corredor"
        >
          {/* Road — a trapezoid converging on the vanishing point at the
              horizon, with per-lane shading and divider lines that all
              share the same vanishing point as the entities. */}
          <div className="absolute bottom-0 left-0 h-[53%] w-full" aria-hidden>
            <svg className="h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none">
              <polygon points="40,0 60,0 100,100 0,100" fill="#2e1065" />
              <polygon points="40,0 46.7,0 33.3,100 0,100" fill="rgba(255,255,255,0.04)" />
              <polygon points="46.7,0 53.3,0 66.7,100 33.3,100" fill="rgba(255,255,255,0.09)" />
              <polygon points="53.3,0 60,0 100,100 66.7,100" fill="rgba(255,255,255,0.04)" />
              <polygon points="40,0 60,0 100,100 0,100" fill="url(#runRoadShade)" />
              <defs>
                <linearGradient id="runRoadShade" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#7c3aed" stopOpacity="0.55" />
                  <stop offset="45%" stopColor="#4c1d95" stopOpacity="0.25" />
                  <stop offset="100%" stopColor="#000000" stopOpacity="0.18" />
                </linearGradient>
              </defs>
              <line x1="46.7" y1="0" x2="33.3" y2="100" stroke="rgba(255,255,255,0.35)" strokeWidth="0.7" />
              <line x1="53.3" y1="0" x2="66.7" y2="100" stroke="rgba(255,255,255,0.35)" strokeWidth="0.7" />
              <line x1="40" y1="0" x2="0" y2="100" stroke="rgba(196,181,253,0.6)" strokeWidth="0.9" />
              <line x1="60" y1="0" x2="100" y2="100" stroke="rgba(196,181,253,0.6)" strokeWidth="0.9" />
            </svg>
          </div>

          {/* Flowing track markings — cross-lines cycling from the horizon
              toward the camera through the same projection as the
              entities, so the ground itself shows the running speed. */}
          {[0, 0.25, 0.5, 0.75].map((off) => {
            const dz = (((distRaw / 16) % 1) + off) % 1;
            const dp = Math.pow(dz, 1.7);
            const halfW = 10 + dp * 40;
            return (
              <div
                key={off}
                className="pointer-events-none absolute rounded-full bg-white"
                style={{
                  left: `${50 - halfW}%`,
                  width: `${halfW * 2}%`,
                  top: `${RUN_HORIZON_Y + dp * (RUN_GROUND_Y - RUN_HORIZON_Y)}%`,
                  height: `${1.5 + dp * 5}px`,
                  opacity: 0.04 + dp * 0.15,
                }}
                aria-hidden
              />
            );
          })}

          {/* Horizon haze — distant entities fade in out of this glow */}
          <div
            className="pointer-events-none absolute left-0 w-full"
            style={{ top: "41%", height: "9%", background: "linear-gradient(rgba(196,181,253,0), rgba(196,181,253,0.5), rgba(196,181,253,0))" }}
            aria-hidden
          />

          {/* HUD */}
          <div className="absolute left-3 top-3 z-30 flex gap-2">
            <span className="font-display rounded-full bg-black/45 px-2.5 py-1 text-xs font-bold text-white">🏁 {dist}m</span>
            <span className="font-display rounded-full bg-black/45 px-2.5 py-1 text-xs font-bold text-amber-300">🪙 {coins}</span>
          </div>

          {/* Entities — projected through runProject: born tiny in the
              horizon haze, growing and accelerating as they approach,
              each with a ground shadow that pins it to its lane and
              grows/sharpens with proximity. */}
          {entsRef.current.map((ent) => {
            const proj = runProject(ent.z);
            const x = 50 + (ent.lane - 1) * proj.laneSpread;
            const shadowW = ent.kind === "slide" ? 118 : ent.kind === "coin" ? 30 : 56;
            return (
              <Fragment key={ent.id}>
                <div
                  className="pointer-events-none absolute rounded-[50%] bg-black"
                  style={{
                    left: `${x}%`,
                    top: `${proj.y}%`,
                    width: `${shadowW * proj.scale}px`,
                    height: `${Math.max(2, 9 * proj.scale)}px`,
                    transform: "translate(-50%, -40%)",
                    opacity: proj.opacity * (0.14 + proj.p * 0.24),
                    filter: `blur(${Math.max(0.5, 2.5 - proj.p * 2)}px)`,
                    zIndex: 10 + Math.round(proj.p * 18),
                  }}
                  aria-hidden
                />
                <div
                  className="pointer-events-none absolute z-20 flex items-center justify-center"
                  style={{
                    left: `${x}%`,
                    top: `${proj.y}%`,
                    transform: `translate(-50%, -92%) scale(${proj.scale})`,
                    opacity: proj.opacity,
                    zIndex: 11 + Math.round(proj.p * 18),
                  }}
                  aria-hidden
                >
                  {ent.kind === "slide" ? (
                    <span className="flex items-center gap-1 whitespace-nowrap rounded-xl bg-indigo-950/90 px-4 py-2 text-3xl shadow-lg ring-2 ring-amber-300">
                      🔔<span className="font-display text-sm font-bold text-amber-300">notificação</span>
                    </span>
                  ) : ent.kind === "coin" ? (
                    <span className="anim-coin">
                      <span className="anim-coin-spin drop-shadow-[0_4px_5px_rgba(0,0,0,0.4)]" style={{ fontSize: 34, animationDelay: `${(ent.id % 5) * 0.14}s` }}>
                        🪙
                      </span>
                    </span>
                  ) : (
                    <span className="drop-shadow-[0_6px_6px_rgba(0,0,0,0.45)]" style={{ fontSize: 52 }}>
                      {RUN_KIND_EMOJI[ent.kind]}
                    </span>
                  )}
                </div>
              </Fragment>
            );
          })}

          {/* Runner — the player's own companion, current-stage art.
              The wrapper has a FIXED width: without it, the shrink-to-fit
              width of an absolutely positioned box gets clamped by the
              space left to the track's right edge, so in the right lane
              the portrait was squeezed smaller. */}
          <div
            className="absolute bottom-[4%] z-30 w-28"
            style={{ left: `${50 + (lane - 1) * 33}%`, transform: "translateX(-50%)", transition: "left 130ms ease" }}
          >
            {/* Ground shadow — stays on the floor while the runner jumps,
                shrinking and softening with height so the jump reads. */}
            <div
              className="pointer-events-none absolute left-1/2 rounded-[50%] bg-black"
              style={{
                bottom: "-9px",
                width: "86px",
                height: "15px",
                transform: `translateX(-50%) scale(${action === "jump" ? 0.55 : action === "slide" ? 1.15 : 1})`,
                opacity: action === "jump" ? 0.22 : 0.42,
                filter: "blur(3px)",
                transition: "transform 130ms ease, opacity 130ms ease",
              }}
              aria-hidden
            />
            <div
              className="flex justify-center"
              style={{
                transform:
                  action === "jump" ? "translateY(-54px)" : action === "slide" ? "translateY(10px) scaleY(0.6)" : "translateY(0)",
                transition: "transform 130ms ease",
              }}
            >
              {runnerImg ? (
                runnerCutout ? (
                  <img src={runnerCutout} alt={`${petName} correndo`} className="anim-sway h-28 w-28 object-contain drop-shadow-[0_10px_10px_rgba(0,0,0,0.4)]" draggable={false} />
                ) : (
                  <img src={runnerImg} alt={`${petName} correndo`} className="anim-sway h-24 w-24 rounded-full object-cover shadow-[0_10px_16px_rgba(0,0,0,0.45)] ring-4 ring-white/70" draggable={false} />
                )
              ) : (
                <span className="block text-7xl drop-shadow-[0_10px_10px_rgba(0,0,0,0.4)]" role="img" aria-label={`${petName} correndo`}>🏃</span>
              )}
            </div>
          </div>

          {phase === "ready" && (
            <div className="absolute inset-0 z-40 flex flex-col items-center justify-center bg-[#17122b]/72 p-5 text-center">
              <p className="text-5xl" aria-hidden>🏃‍♀️💨</p>
              <p className="font-display mt-2 text-lg font-bold text-white">{petName} tá no aquecimento!</p>
              <p className="mt-1 max-w-[280px] text-sm leading-relaxed text-white/85">
                Deslize o dedo na pista: <strong>← →</strong> troca de pista, <strong>↑</strong> pula, <strong>↓</strong> desliza.
                No PC, use as setas do teclado. Quanto mais longe e mais moedinhas, mais estrelas! ⭐
              </p>
              <button
                type="button"
                onClick={() => setPhaseBoth("running")}
                className="font-display mt-4 min-h-12 rounded-full bg-[var(--accent)] px-8 text-base font-bold text-white shadow transition active:scale-95"
              >
                ▶ Começar a corrida!
              </button>
            </div>
          )}

          {phase === "done" && (
            <div className="absolute inset-0 z-40 flex flex-col items-center justify-center bg-[#17122b]/78 p-5 text-center">
              <StarRow stars={runStars(coins)} />
              <p className="font-display mt-2 text-lg font-bold text-white">Fim da corrida!</p>
              <p className="mt-1 text-sm leading-relaxed text-white/85">
                {petName} correu <strong>{dist}m</strong> e pegou <strong>{coins} 🪙</strong> na pista.
                A recompensa já caiu na telinha dele. 🎉
              </p>
              <button type="button" onClick={onClose} className="font-display mt-4 min-h-12 rounded-full bg-[var(--accent)] px-8 text-base font-bold text-white shadow transition active:scale-95">
                Voltar pro {petName}
              </button>
            </div>
          )}
        </div>

        {/* Stars hint — controls are swipe on the track (touch) and the
            arrow keys (keyboard); there are no on-screen buttons. */}
        {phase === "running" && (
          <p className="mt-2 text-center text-xs text-[var(--dim)]">15+ 🪙 = ⭐⭐⭐ · 8+ = ⭐⭐ · 3+ = ⭐</p>
        )}
      </div>
    </div>
  );
}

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
  const [setupChoice, setSetupChoice] = useState<"economia" | "generativo" | null>(null);
  const [forceSetup, setForceSetup] = useState(false);
  const [modeError, setModeError] = useState<string | null>(null);
  const [confirmMode, setConfirmMode] = useState<"economia" | "generativo" | null>(null);
  const [minigame, setMinigame] = useState<"memoria" | "petisco" | "corrida" | null>(null);
  const [cardBusy, setCardBusy] = useState(false);
  const [snowOn, setSnowOn] = useState<boolean>(() => {
    try {
      return localStorage.getItem("tama-neve-natal") !== "off";
    } catch {
      return true;
    }
  });
  const [cardError, setCardError] = useState<string | null>(null);
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const bubbleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // The chat box stays pinned to its most recent message: it opens already
  // at the bottom and follows new messages by scrolling only inside the box
  // (never the page). If the caretaker scrolls up to re-read older messages,
  // the pin lets go until they come back near the bottom or send a message.
  const chatStickToBottom = useRef(true);

  const state = useQuery({
    queryKey: ["pet-state"],
    queryFn: () => api.getState({}),
    refetchInterval: 60000,
  });

  const pet = state.data?.pet;
  const messages = state.data?.messages ?? [];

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
    mutationFn: async (input: { name: string; description?: string }) => await api.hatch(input),
    onSuccess: (data) => {
      queryClient.setQueryData(["pet-state"], data);
      setHatchError(null);
      showReaction(data.reaction, ["🐣", "✨", "💜"]);
    },
    onError: (e) => setHatchError(e instanceof Error ? e.message : "Não deu pra chocar o ovo agora. Tenta de novo!"),
  });
  const modeMut = useMutation({
    mutationFn: async (mode: "economia" | "generativo") => await api.setMode({ mode }),
    onSuccess: (data) => {
      queryClient.setQueryData(["pet-state"], data);
      setModeError(null);
      setConfirmMode(null);
      setForceSetup(false);
      if (data.reaction) showReaction(data.reaction, ["🌿", "✨", "💜"]);
    },
    onError: (e) => setModeError(e instanceof Error ? e.message : "Não deu pra trocar o modo agora. Tenta de novo!"),
  });
  const feedMut = useMutation({
    mutationFn: async (food: "onigiri" | "ramen" | "bolo" | "cafe" | "sorvete" | "pizza" | "pipoca" | "cha" | "biscoito" | "chocolate") => await api.feed({ food }),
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
  const greetMut = useMutation({
    mutationFn: async () => await api.sayHi({}),
    onSuccess: (data) => applyResult(data, ["👋", "✨", "💜"]),
    onError: (e) => setActionError(e instanceof Error ? e.message : "Não deu pra dizer oi agora."),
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
      setChatError(e instanceof Error ? e.message : "A mensagem não foi. Tenta de novo!");
    },
  });

  // Keep the newest message in view inside the chat box — on first load, when
  // the "digitando..." bubble appears and when the reply lands. Scrolling the
  // box itself (not scrollIntoView) so the page around it never jumps.
  useLayoutEffect(() => {
    const box = chatScrollRef.current;
    if (!box || !chatStickToBottom.current) return;
    box.scrollTop = box.scrollHeight;
    // Re-pin on the next frame in case fonts/layout settled after this paint.
    const raf = requestAnimationFrame(() => {
      if (chatStickToBottom.current) box.scrollTop = box.scrollHeight;
    });
    return () => cancelAnimationFrame(raf);
  }, [messages.length, chatMut.isPending, pet?.hatched, forceSetup]);
  const giftMut = useMutation({
    mutationFn: async () => await api.claimGift({}),
    onSuccess: (data) => applyResult(data, ["🎁", "✨", "💜"]),
    onError: (e) => setActionError(e instanceof Error ? e.message : "Não deu pra abrir o presente agora. Tenta de novo!"),
  });
  const adventMut = useMutation({
    mutationFn: async (day: number) => await api.openAdvent({ day }),
    onSuccess: (data) => applyResult(data, ["🎄", "🎁", "✨"]),
    onError: (e) => setActionError(e instanceof Error ? e.message : "Não deu pra abrir a portinha agora. Tenta de novo!"),
  });
  const buyMut = useMutation({
    mutationFn: async (key: string) => await api.buyItem({ key }),
    onSuccess: (data) => applyResult(data, ["🛍️", "🪙", "✨"]),
    onError: (e) => setActionError(e instanceof Error ? e.message : "Não deu pra comprar agora. Tenta de novo!"),
  });
  const equipMut = useMutation({
    mutationFn: async (key: string | null) => await api.equipItem({ key }),
    onSuccess: (data) => applyResult(data, ["✨", "💜"]),
    onError: (e) => setActionError(e instanceof Error ? e.message : "Não deu pra trocar o acessório agora."),
  });
  const minigameMut = useMutation({
    mutationFn: async (input: { game: "memoria" | "petisco" | "corrida"; score: number; moves: number; seconds: number }) =>
      await api.playMinigame(input),
    onSuccess: (data) => applyResult(data, ["⭐", "🎮", "💜"]),
    onError: (e) => setActionError(e instanceof Error ? e.message : "Não deu pra contar o resultado do mini-jogo agora."),
  });

  const busy =
    feedMut.isPending || playMut.isPending || petMut.isPending || greetMut.isPending || sleepMut.isPending || giftMut.isPending || buyMut.isPending || equipMut.isPending || minigameMut.isPending || adventMut.isPending;

  useEffect(() => {
    if (!minigame) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setMinigame(null);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [minigame]);

  function toggleSnow() {
    setSnowOn((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("tama-neve-natal", next ? "on" : "off");
      } catch {
        // Sem localStorage, a escolha vale só pra esta visita.
      }
      return next;
    });
  }

  function onSendChat(ev: FormEvent) {
    ev.preventDefault();
    const msg = chatText.trim();
    if (!msg) {
      setChatError("Escreve alguma coisinha primeiro 💬");
      return;
    }
    setChatText("");
    // Sending always returns the view to the most recent message.
    chatStickToBottom.current = true;
    chatMut.mutate(msg);
  }

  function onHatch(ev: FormEvent) {
    ev.preventDefault();
    const name = hatchName.trim();
    if (!name) {
      setHatchError("Dá um nome pro seu companheiro primeiro 🥚");
      return;
    }
    if (pet?.mode === "economia") {
      // Modo Economia: só o nome — nenhum texto de descrição, nenhuma arte gerada.
      setHatchError(null);
      hatchMut.mutate({ name });
      return;
    }
    const description = hatchDesc.trim();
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

  if (!pet.hatched && (pet.mode === null || forceSetup)) {
    const chosen: "economia" | "generativo" | null =
      setupChoice ?? (pet.mode === "economia" || pet.mode === "generativo" ? pet.mode : null);
    const modeCards = [
      {
        key: "economia" as const,
        emoji: "🌿",
        title: "Economia de tokens",
        tagline: "Companheirinho padrão, pronto pra jogar",
        points: [
          "Usa um personagem padrão simpático, desenhado à mão — nenhuma imagem é gerada por IA",
          "Gasta bem poucos tokens: só as conversinhas com ele",
          "Ideal pra jogar rápido e barato, sem esperar desenho nenhum",
          "A evolução continua igual: estágio e status sobem, e o personagem padrão também cresce de visual a cada estágio",
        ],
      },
      {
        key: "generativo" as const,
        emoji: "✨",
        title: "Generativo",
        tagline: "Arte única, com a carinha do seu Muse",
        points: [
          "Você descreve o seu Muse e o jogo gera as 4 artes dele no nascimento (feliz, animado, faminto e sonolento)",
          "A cada evolução, gera um novo conjunto de artes — ele cresce com a identidade dele",
          "Gasta mais tokens, por causa da geração das imagens",
          "Ideal pra quem quer um companheiro único, com a carinha do seu próprio agente",
        ],
      },
    ];
    return (
      <div className="min-h-screen bg-[var(--bg)]">
        {pet.christmas.active && snowOn && <Snowfall />}
        <SafeAreaTopScrim backgroundColor="var(--bg)" />
        <main className="mx-auto w-full max-w-md px-4 pb-10 sm:max-w-lg">
          <section aria-label="Configuração inicial do Tamagotchi" className="pt-6">
            <div className="screen-dots relative overflow-hidden rounded-[28px] border-4 border-[#2e1065]/70 bg-[#ede9fe] px-5 pb-6 pt-8 shadow-inner dark:bg-[#221a3f]">
              {pet.christmas.active && <ChristmasLights />}
              <div className="relative text-center">
                <span className="anim-sway inline-block text-[110px] leading-none" aria-hidden>🥚</span>
                {pet.christmas.active && (
                  <span className="absolute left-1/2 top-1 -translate-x-[8%] rotate-12 text-5xl" aria-hidden>🎀</span>
                )}
              </div>
              {pet.christmas.active && (
                <p className="font-display mt-2 text-center text-sm font-bold text-[#b91c1c] dark:text-[#fca5a5]">
                  🎄 Atualização de Natal no ar!{" "}
                  {pet.christmas.daysUntil === 0
                    ? "Hoje é Natal!"
                    : pet.christmas.daysUntil === 1
                      ? "Amanhã é Natal!"
                      : pet.christmas.daysUntil !== null
                        ? `Faltam ${pet.christmas.daysUntil} dias pro Natal!`
                        : "Boas festas!"}
                </p>
              )}
              <h1 className="font-display mt-4 text-center text-2xl font-bold text-[#241b3a] dark:text-[#f1ecff]">
                Antes de chocar: como você quer jogar?
              </h1>
              <p className="mx-auto mt-2 max-w-sm text-center text-sm leading-relaxed text-[#4c4370] dark:text-[#c9c0ee]">
                Este Tamagotchi tem dois modos. O resto do jogo é igualzinho nos dois — missões diárias, moedinhas,
                lojinha, mini-jogos, diário e álbum. O que muda é só <strong>como o seu companheiro é desenhado</strong>.
              </p>
            </div>

            <div className="mt-4 space-y-3" role="radiogroup" aria-label="Modo de jogo">
              {modeCards.map((card) => {
                const selected = chosen === card.key;
                return (
                  <button
                    key={card.key}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setSetupChoice(card.key)}
                    className={`block w-full rounded-3xl p-4 text-left shadow-sm ring-2 transition active:scale-[0.99] ${
                      selected
                        ? "bg-[#ede9fe] ring-[var(--accent)] dark:bg-[#372b63]"
                        : "bg-[var(--surface)] ring-[var(--border)]"
                    }`}
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className="font-display text-lg font-bold text-[var(--text)]">
                        {card.emoji} Modo {card.title}
                      </span>
                      <span
                        className={`font-display shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${
                          selected ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--space-surface-alt)] text-[var(--dim)]"
                        }`}
                      >
                        {selected ? "Escolhido ✓" : "Escolher"}
                      </span>
                    </span>
                    <span className="mt-0.5 block text-sm font-medium text-[var(--dim)]">{card.tagline}</span>
                    <span className="mt-2 block space-y-1.5">
                      {card.points.map((point) => (
                        <span key={point} className="flex gap-2 text-[13px] leading-snug text-[var(--text)]">
                          <span aria-hidden>{card.key === "economia" ? "🍃" : "🎨"}</span>
                          <span>{point}</span>
                        </span>
                      ))}
                    </span>
                    {card.key === "economia" && (
                      <span className="mt-3 flex items-center gap-3 rounded-2xl bg-white/70 px-3 py-2 dark:bg-white/10">
                        <img src={defaultPetUri("happy", 0)} alt="O companheirinho padrão do modo Economia: um bichinho redondinho violeta com um brotinho na cabeça" className="h-16 w-16 shrink-0 object-contain" draggable={false} />
                        <span className="text-xs leading-snug text-[var(--dim)]">
                          Este é ele! Um companheirinho redondinho violeta, de orelhinhas e brotinho na cabeça — o mesmo pra todo mundo neste modo.
                        </span>
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {modeError && (
              <p role="alert" className="mt-3 rounded-2xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:bg-red-950/60 dark:text-red-300">
                {modeError}
              </p>
            )}
            <button
              type="button"
              disabled={chosen === null || modeMut.isPending}
              onClick={() => chosen && modeMut.mutate(chosen)}
              className="font-display mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[var(--accent)] px-6 text-base font-bold text-[var(--on-accent)] shadow transition active:scale-[0.98] disabled:opacity-60"
            >
              {modeMut.isPending ? "Salvando sua escolha..." : chosen ? "Continuar pro ovo 🥚" : "Escolhe um modo pra continuar"}
            </button>
            {pet.mode !== null && (
              <button
                type="button"
                onClick={() => {
                  setForceSetup(false);
                  setModeError(null);
                }}
                className="font-display mt-2 min-h-11 w-full rounded-full bg-[var(--surface)] px-6 text-sm font-semibold text-[var(--text)] shadow-sm ring-1 ring-[var(--border)] transition active:scale-[0.98]"
              >
                Voltar sem trocar
              </button>
            )}
            <p className="mt-3 text-center text-xs leading-relaxed text-[var(--dim)]">
              Sem estresse: dá pra trocar de modo depois, nas Configurações do jogo, sem perder nada — nem nível, nem moedinhas, nem as artes já geradas. 💜
            </p>
          </section>
        </main>
      </div>
    );
  }

  if (!pet.hatched) {
    return (
      <div className="min-h-screen bg-[var(--bg)]">
        {pet.christmas.active && snowOn && <Snowfall />}
        <SafeAreaTopScrim backgroundColor="var(--bg)" />
        <main className="mx-auto w-full max-w-md px-4 pb-10 sm:max-w-lg">
          <section aria-label="Chocar o ovo do seu companheiro" className="pt-6">
            <div className="screen-dots relative overflow-hidden rounded-[28px] border-4 border-[#2e1065]/70 bg-[#ede9fe] px-5 pb-6 pt-8 shadow-inner dark:bg-[#221a3f]">
              {pet.christmas.active && <ChristmasLights />}
              <div className="relative text-center">
                <span className="anim-sway inline-block text-[110px] leading-none" aria-hidden>🥚</span>
                {pet.christmas.active && (
                  <span className="absolute left-1/2 top-1 -translate-x-[8%] rotate-12 text-5xl" aria-hidden>🎀</span>
                )}
              </div>
              {pet.christmas.active && (
                <p className="font-display mt-2 text-center text-sm font-bold text-[#b91c1c] dark:text-[#fca5a5]">
                  🎄 Atualização de Natal no ar!{" "}
                  {pet.christmas.daysUntil === 0
                    ? "Hoje é Natal!"
                    : pet.christmas.daysUntil === 1
                      ? "Amanhã é Natal!"
                      : pet.christmas.daysUntil !== null
                        ? `Faltam ${pet.christmas.daysUntil} dias pro Natal!`
                        : "Boas festas!"}
                </p>
              )}
              <h1 className="font-display mt-4 text-center text-2xl font-bold text-[#241b3a] dark:text-[#f1ecff]">
                Tem alguém dentro deste ovo...
              </h1>
              <p className="mx-auto mt-2 max-w-sm text-center text-sm leading-relaxed text-[#4c4370] dark:text-[#c9c0ee]">
                {pet.mode === "economia" ? (
                  <>
                    No <strong>modo Economia de tokens</strong>, quem nasce deste ovo é o companheirinho padrão do jogo —
                    o bichinho redondinho violeta aqui embaixo. É só dar um nome pra ele: nenhuma imagem é gerada e ele
                    nasce na hora, sem gastar tokens de desenho.
                  </>
                ) : (
                  <>
                    Este Tamagotchi não vem com um personagem pronto: quem nasce dele é o <strong>seu</strong> companheiro.
                    Descreve aqui embaixo como ele é — a aparência, as cores e o jeitinho do seu Muse — que na hora de
                    chocar a gente gera as animações dele (feliz, animado, faminto e sonolento) a partir da sua descrição.
                  </>
                )}
              </p>
              {pet.mode === "economia" && (
                <img
                  src={defaultPetUri("happy", 0)}
                  alt="O companheirinho padrão do modo Economia de tokens"
                  className="anim-sway mx-auto -mt-6 h-32 w-32 object-contain drop-shadow-[0_10px_14px_rgba(46,16,101,0.25)]"
                  draggable={false}
                />
              )}
            </div>

            <div className="mt-3 flex items-center justify-between gap-2 rounded-2xl bg-[var(--surface)] px-3 py-2 shadow-sm ring-1 ring-[var(--border)]">
              <span className="font-display text-sm font-semibold text-[var(--text)]">
                {pet.mode === "economia" ? "🌿 Modo Economia de tokens" : "✨ Modo Generativo"}
              </span>
              <button
                type="button"
                onClick={() => {
                  setSetupChoice(pet.mode === "economia" ? "economia" : "generativo");
                  setForceSetup(true);
                }}
                className="font-display min-h-9 shrink-0 rounded-full bg-[var(--space-surface-alt)] px-3 text-xs font-bold text-[var(--text)] ring-1 ring-[var(--border)] transition active:scale-95"
              >
                Trocar modo
              </button>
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
              {pet.mode !== "economia" && (
                <>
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
                </>
              )}
              {pet.mode === "economia" && (
                <p className="mt-3 rounded-2xl bg-[#ede9fe] px-4 py-3 text-sm leading-relaxed text-[#2e1065] dark:bg-[#372b63] dark:text-[#ede9fe]">
                  🌿 Só o nome basta! O companheirinho padrão já vem desenhado — ele nasce na hora, sem gerar nenhuma imagem.
                </p>
              )}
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
                    {pet.mode === "economia" ? "Abrindo o ovinho..." : "Desenhando seu companheiro... pode levar um tempinho"}
                  </>
                ) : (
                  <>🐣 Chocar o ovo</>
                )}
              </button>
              {hatchMut.isPending && pet.mode !== "economia" && (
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
  const xmas = pet.christmas.active;
  const bubbleText =
    bubble ?? (xmas ? XMAS_MOOD_PHRASES[pet.mood] : undefined) ?? MOOD_PHRASES[pet.mood] ?? MOOD_PHRASES.happy;

  async function downloadCard() {
    const p = pet;
    if (!p) return;
    setCardError(null);
    setCardBusy(true);
    try {
      const canvas = document.createElement("canvas");
      canvas.width = 640;
      canvas.height = 820;
      const g = canvas.getContext("2d");
      if (!g) throw new Error("no 2d context");
      const grad = g.createLinearGradient(0, 0, 0, 820);
      if (xmas) {
        grad.addColorStop(0, "#b91c1c");
        grad.addColorStop(0.55, "#7c3aed");
        grad.addColorStop(1, "#166534");
      } else {
        grad.addColorStop(0, "#a78bfa");
        grad.addColorStop(1, "#5b21b6");
      }
      g.fillStyle = grad;
      g.fillRect(0, 0, 640, 820);
      if (xmas) {
        g.fillStyle = "rgba(255,255,255,0.85)";
        for (let i = 0; i < 70; i++) {
          const seed = (i * 2654435761) % 1000;
          g.beginPath();
          g.arc((seed % 640) + (i % 7), (seed * 7) % 820, 2 + (seed % 3), 0, Math.PI * 2);
          g.fill();
        }
      }
      g.beginPath();
      g.roundRect(36, 36, 568, 748, 36);
      g.fillStyle = "#ffffff";
      g.fill();
      if (img.src) {
        const im = new Image();
        await new Promise<void>((resolve, reject) => {
          im.onload = () => resolve();
          im.onerror = () => reject(new Error("image"));
          im.src = img.src!;
        });
        const box = { x: 120, y: 64, w: 400, h: 360 };
        const scale = Math.min(box.w / im.naturalWidth, box.h / im.naturalHeight);
        const w = im.naturalWidth * scale;
        const h = im.naturalHeight * scale;
        g.drawImage(im, box.x + (box.w - w) / 2, box.y + (box.h - h) / 2, w, h);
      } else {
        g.font = "180px sans-serif";
        g.textAlign = "center";
        g.fillText(MOOD_EMOJI[p.mood] ?? "😊", 320, 320);
      }
      g.fillStyle = "#241b3a";
      g.textAlign = "center";
      g.font = "700 52px Fredoka, sans-serif";
      g.fillText(petName, 320, 486);
      g.font = "600 30px Fredoka, sans-serif";
      g.fillStyle = "#7c3aed";
      g.fillText(`${p.stage} · Nível ${p.level}`, 320, 534);
      g.font = "500 26px Fredoka, sans-serif";
      g.fillStyle = "#4c4370";
      const ageLine =
        p.ageDays === 0 ? "Nasceu hoje! 🥚" : p.ageDays === 1 ? "1 dia de vida" : `${p.ageDays} dias de vida`;
      g.fillText(`${ageLine} · Humor: ${p.moodLabel} · ❤️ ${p.affection}%`, 320, 578);
      // Wrap the mood phrase into up to 3 lines.
      g.font = "italic 500 27px Fredoka, sans-serif";
      g.fillStyle = "#241b3a";
      const words = (bubbleText ?? "").replace(/[^\p{L}\p{N}\p{P}\p{S}\s]/gu, "").split(/\s+/);
      const lines: string[] = [];
      let line = "";
      for (const w of words) {
        const test = line ? `${line} ${w}` : w;
        if (g.measureText(test).width > 480 && line) {
          lines.push(line);
          line = w;
        } else {
          line = test;
        }
      }
      if (line) lines.push(line);
      lines.slice(0, 3).forEach((l, i) => g.fillText(`“${l}${i === lines.slice(0, 3).length - 1 ? "”" : ""}`, 320, 632 + i * 38));
      g.font = "500 22px Fredoka, sans-serif";
      g.fillStyle = "#6f6690";
      g.fillText(xmas ? "🎄 Feliz Natal! · Meu companheirinho Tamagotchi 💜" : "Meu companheirinho Tamagotchi 💜", 320, 756);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
      if (!blob) throw new Error("no blob");
      const file = new File([blob], `cartao-${petName.toLowerCase().replace(/\s+/g, "-")}.png`, { type: "image/png" });
      const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean };
      if (typeof nav.share === "function" && nav.canShare?.({ files: [file] })) {
        await nav.share({ files: [file] });
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = file.name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
      }
    } catch {
      setCardError("Não deu pra gerar o cartão agora. Tenta de novo! 🎴");
    } finally {
      setCardBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-[var(--bg)]">
      {xmas && snowOn && <Snowfall />}
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <main className="mx-auto w-full max-w-md px-4 pb-10 sm:max-w-lg">
        {/* Status strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-display whitespace-nowrap rounded-full bg-[var(--accent)] px-3 py-1.5 text-sm font-bold text-[var(--on-accent)] shadow">
              Nv. {pet.level}
            </span>
            <span className="font-display whitespace-nowrap rounded-full bg-[var(--surface)] px-3 py-1.5 text-sm font-semibold text-[var(--text)] shadow-sm">
              {pet.stage}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="font-display whitespace-nowrap rounded-full bg-amber-300 px-3 py-1.5 text-sm font-bold text-amber-900 shadow-sm"
              title="Moedinhas do jogo — ganha cuidando do seu companheiro e completando as missões do dia"
            >
              🪙 {pet.coins}
            </span>
            <span className="font-display whitespace-nowrap rounded-full bg-[var(--surface)] px-3 py-1.5 text-sm font-semibold text-[var(--text)] shadow-sm">
              {pet.ageDays === 0 ? "Nasceu hoje! 🥚" : pet.ageDays === 1 ? "1 dia de vida" : `${pet.ageDays} dias de vida`}
            </span>
          </div>
        </div>

        {xmas && (
          <section
            aria-label="Atualização de Natal"
            className="mt-4 overflow-hidden rounded-3xl shadow-md ring-1 ring-black/10"
            style={{ background: "linear-gradient(120deg, #b91c1c 0%, #7c3aed 55%, #166534 130%)" }}
          >
            <div className="px-4 pt-1">
              <ChristmasLights count={16} />
            </div>
            <div className="px-4 pb-4 pt-1 text-center text-white">
              <p className="font-display text-lg font-bold">🎄 Atualização de Natal chegou!</p>
              <p className="mx-auto mt-0.5 max-w-sm text-sm leading-relaxed text-white/90">
                {pet.christmas.daysUntil === 0
                  ? `Hoje é Natal! 🎅 Abre a portinha 25 do calendário do advento e comemora com ${petName}!`
                  : pet.christmas.daysUntil === 1
                    ? `Amanhã é Natal! 🎅 ${petName} já tá de olho na portinha 25 do calendário do advento...`
                    : pet.christmas.daysUntil !== null
                      ? `Faltam ${pet.christmas.daysUntil} dias pro Natal! Todo dia tem uma portinha nova no calendário do advento, comidinhas natalinas, a rena de visita e itens de Natal na lojinha. ❄️`
                      : `Boas festas! 🎅 Ainda dá pra abrir as portinhas do calendário do advento e aproveitar as comidinhas de Natal com ${petName}.`}
              </p>
            </div>
          </section>
        )}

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
            {xmas && (
              <div className="absolute inset-x-8 top-4" aria-hidden>
                <ChristmasLights count={12} />
              </div>
            )}

            {/* Screen */}
            <div
              className="screen-dots relative overflow-hidden rounded-[28px] border-4 border-[#2e1065]/70 bg-[#ede9fe] shadow-inner dark:bg-[#221a3f]"
              style={xmas ? { backgroundImage: "linear-gradient(180deg, rgba(185,28,28,0.10), rgba(22,101,52,0.12))" } : undefined}
            >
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
                {(() => {
                  const worn = pet.shop.items.find((i) => i.category === "wear" && i.equipped);
                  const room = pet.shop.items.filter((i) => i.category === "room" && i.owned);
                  const slotClass: Record<string, string> = {
                    head: "left-1/2 top-[4%] -translate-x-1/2 text-6xl",
                    face: "left-1/2 top-[24%] -translate-x-1/2 text-6xl",
                    neck: "left-1/2 top-[50%] -translate-x-1/2 text-5xl",
                    body: "right-[6%] top-[42%] text-5xl",
                  };
                  const roomClass = [
                    "bottom-0 left-0 text-3xl",
                    "bottom-0 right-0 text-3xl",
                    "bottom-0 left-[16%] text-3xl",
                    "bottom-0 right-[16%] text-3xl",
                    "bottom-8 left-0 text-3xl",
                    "bottom-8 right-0 text-3xl",
                  ];
                  return (
                    <>
                      {room.map((item, idx) => (
                        <span
                          key={item.key}
                          className={`pointer-events-none absolute z-10 drop-shadow ${roomClass[idx] ?? roomClass[2]} ${item.key === "arvore-natal" ? "text-5xl" : ""}`}
                          title={item.name}
                          aria-hidden
                        >
                          {item.emoji}
                        </span>
                      ))}
                      {xmas && worn?.slot !== "head" && (
                        <span
                          className="pointer-events-none absolute left-1/2 top-[1%] z-20 -translate-x-[30%] rotate-[14deg] text-6xl drop-shadow-[0_4px_6px_rgba(46,16,101,0.3)]"
                          role="img"
                          aria-label={`${petName} com gorro de Natal`}
                        >
                          🎅
                        </span>
                      )}
                      {worn && (
                        <span
                          className={`pointer-events-none absolute z-20 drop-shadow-[0_4px_6px_rgba(46,16,101,0.3)] ${slotClass[worn.slot] ?? slotClass.head}`}
                          role="img"
                          aria-label={`${petName} usando ${worn.name}`}
                        >
                          {worn.emoji}
                        </span>
                      )}
                    </>
                  );
                })()}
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
                    <span className="font-display text-[13px] font-bold text-[var(--dim)]">
                      {pet.level >= 20 ? "Nível máximo! 🌟" : `${xpInLevel}/60 XP pro Nv. ${pet.level + 1}`}
                    </span>
                  </div>
                  <div className="h-3 overflow-hidden rounded-full bg-black/10 dark:bg-white/10" role="progressbar" aria-label="Progresso de evolução" aria-valuenow={xpInLevel} aria-valuemin={0} aria-valuemax={60}>
                    <div className="h-full rounded-full bg-[#7c3aed] transition-all duration-700" style={{ width: `${pet.level >= 20 ? 100 : (xpInLevel / 60) * 100}%` }} />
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
                  aria-label={`Dizer oi para ${petName}`}
                  disabled={busy}
                  onClick={() => greetMut.mutate()}
                  className="flex h-14 w-14 items-center justify-center rounded-full bg-[#14b8a6] text-2xl shadow-[0_6px_0_#115e59,0_10px_16px_rgba(0,0,0,0.3)] transition active:translate-y-1 active:shadow-[0_2px_0_#115e59] disabled:opacity-60"
                >
                  <span aria-hidden>👋</span>
                </button>
                <span className="font-display text-xs font-bold text-white/95">Oi!</span>
              </div>
            </div>
          </div>
        </section>

        {pet.visitorNote && (
          <p className="mx-auto mt-4 max-w-[400px] rounded-2xl bg-[#ede9fe] px-4 py-3 text-center text-sm font-medium leading-relaxed text-[#2e1065] shadow-sm dark:bg-[#372b63] dark:text-[#ede9fe]">
            {pet.visitorNote}
          </p>
        )}

        {actionError && (
          <p role="alert" className="font-display mx-auto mt-4 max-w-[400px] rounded-2xl bg-red-50 px-4 py-3 text-center text-sm font-semibold text-red-700 dark:bg-red-950/60 dark:text-red-300">
            {actionError}
          </p>
        )}

        {/* Calendário do advento 🎄 */}
        {xmas && (
          <section aria-label={`Calendário do advento de ${petName}`} className="mt-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-bold text-[var(--text)]">🎁 Calendário do advento</h2>
              <span className="font-display rounded-full bg-[#b91c1c] px-3 py-1.5 text-xs font-bold text-white shadow-sm">
                {pet.christmas.adventOpenedCount}/25 portinhas
              </span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-[var(--dim)]">
              Uma surpresinha por dia até o Natal: moedinhas, XP e uma lembrancinha pra {petName}. Esqueceu algum dia?
              Sem problema — as portinhas de dias passados continuam abrindo até 26 de dezembro. E a do dia 25 é o
              presentão... 🎅
            </p>
            <div className="mt-2 overflow-hidden rounded-3xl shadow-sm ring-1 ring-[var(--border)]" style={{ background: "linear-gradient(160deg, #14532d 0%, #166534 45%, #7c3aed 130%)" }}>
              <div className="px-3 pt-1">
                <ChristmasLights count={16} />
              </div>
              <div className="grid grid-cols-5 gap-2 p-3 pt-2">
                {pet.christmas.doors.map((door) => {
                  const ready = door.available && !door.opened;
                  return (
                    <button
                      key={door.day}
                      type="button"
                      disabled={!ready || adventMut.isPending}
                      onClick={() => adventMut.mutate(door.day)}
                      aria-label={
                        door.opened
                          ? `Portinha do dia ${door.day} aberta: ${door.label}`
                          : ready
                            ? `Abrir a portinha do dia ${door.day} do calendário do advento`
                            : `Portinha do dia ${door.day}, abre em ${door.day} de dezembro`
                      }
                      title={door.opened ? door.label : ready ? "Abrir a surpresinha!" : `Abre em ${door.day} de dezembro`}
                      className={`flex min-h-[64px] flex-col items-center justify-center gap-0.5 rounded-2xl px-1 py-2 transition ${
                        door.opened
                          ? "bg-white/90 dark:bg-white/85"
                          : ready
                            ? "advent-door-ready bg-[#b91c1c] active:scale-95"
                            : "bg-white/15"
                      } ${door.day === 25 && !door.opened ? "ring-2 ring-amber-300" : ""} disabled:cursor-default`}
                    >
                      <span className="text-2xl leading-none" aria-hidden>
                        {door.opened ? door.emoji : ready ? "🎁" : "🔒"}
                      </span>
                      <span
                        className={`font-display text-xs font-bold ${
                          door.opened ? "text-[#14532d]" : ready ? "text-white" : "text-white/70"
                        }`}
                      >
                        {door.day}
                      </span>
                    </button>
                  );
                })}
              </div>
              <p className="px-4 pb-3 text-center text-xs font-medium text-white/85">
                {pet.christmas.adventOpenedCount === 25
                  ? "🎄 Calendário completo! Feliz Natal pra vocês!"
                  : pet.christmas.doors.some((d) => d.available && !d.opened)
                    ? "Tem portinha brilhando esperando pra abrir! ✨"
                    : "A próxima portinha abre amanhã. 🎁"}
              </p>
            </div>
          </section>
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
                { key: "sorvete", emoji: "🍦", label: "Sorvete" },
                { key: "pizza", emoji: "🍕", label: "Pizza" },
                { key: "pipoca", emoji: "🍿", label: "Pipoca" },
                { key: "cha", emoji: "🍵", label: "Chazinho" },
              ] as const
            ).map((f) => (
              <button
                key={f.key}
                type="button"
                aria-label={`Dar ${f.label} pra ${petName}`}
                disabled={busy || pet.isSleeping}
                onClick={() => feedMut.mutate(f.key)}
                className="flex min-h-[76px] flex-col items-center justify-center gap-1 rounded-3xl bg-[var(--surface)] px-1 py-3 shadow-sm ring-1 ring-[var(--border)] transition active:scale-95 disabled:opacity-60"
              >
                <span className="text-3xl" aria-hidden>{f.emoji}</span>
                <span className="font-display text-xs font-semibold text-[var(--text)]">{f.label}</span>
              </button>
            ))}
          </div>
          {xmas && (
            <>
              <h3 className="font-display mt-3 text-base font-bold text-[var(--text)]">🎄 Comidinhas de Natal</h3>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {(
                  [
                    { key: "biscoito", emoji: "🍪", label: "Biscoito de gengibre" },
                    { key: "chocolate", emoji: "🍫", label: "Chocolate quente" },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    aria-label={`Dar ${f.label} pra ${petName}`}
                    disabled={busy || pet.isSleeping}
                    onClick={() => feedMut.mutate(f.key)}
                    className="flex min-h-[76px] flex-col items-center justify-center gap-1 rounded-3xl bg-[#fef2f2] px-1 py-3 shadow-sm ring-1 ring-red-200 transition active:scale-95 disabled:opacity-60 dark:bg-red-950/40 dark:ring-red-900"
                  >
                    <span className="text-3xl" aria-hidden>{f.emoji}</span>
                    <span className="font-display text-xs font-semibold text-[var(--text)]">{f.label}</span>
                    <span className="text-[11px] font-semibold text-[#b91c1c] dark:text-[#fca5a5]">🎄 Edição de Natal</span>
                  </button>
                ))}
              </div>
            </>
          )}
          {pet.isSleeping && (
            <p className="mt-2 text-center text-xs text-[var(--dim)]">💤 {petName} tá dormindo — acorda ele no botão ☀️ pra comer e brincar.</p>
          )}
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
                disabled={busy || pet.isSleeping || pet.energy < 15}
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

          <h3 className="font-display mt-4 text-base font-bold text-[var(--text)]">⭐ Mini-jogos</h3>
          <p className="mt-0.5 text-xs leading-relaxed text-[var(--dim)]">
            {pet.isSleeping
              ? `💤 ${petName} tá dormindo — acorda ele pra jogar os mini-jogos.`
              : pet.energy < 8
                ? `🥱 ${petName} tá exausto — deixa ele descansar um pouquinho antes dos mini-jogos.`
                : pet.minigamesLeftToday > 0
              ? `Jogos rápidos de verdade, com estrelinhas e recompensa em 🪙: ainda restam ${pet.minigamesLeftToday} ${pet.minigamesLeftToday === 1 ? "jogo com recompensa" : "jogos com recompensa"} hoje.`
                : "As recompensas de mini-jogo de hoje já foram todas — mas dá pra jogar quantas vezes quiser, só pela diversão! 💜"}
          </p>
          <div className="mt-2 grid grid-cols-3 gap-2">
            <button
              type="button"
              aria-label={`Jogar o jogo da memória com ${petName}`}
              disabled={busy || pet.isSleeping || pet.energy < 8}
              onClick={() => setMinigame("memoria")}
              className="flex min-h-[76px] flex-col items-center justify-center gap-1 rounded-3xl bg-[var(--surface)] px-1 py-3 shadow-sm ring-1 ring-[var(--border)] transition active:scale-95 disabled:opacity-60"
            >
              <span className="text-3xl" aria-hidden>🧠</span>
              <span className="font-display text-xs font-semibold text-[var(--text)]">Jogo da memória</span>
              <span className="text-[11px] text-[var(--dim)]">8 cartas · 4 pares</span>
            </button>
            <button
              type="button"
              aria-label={`Jogar pega-petisco com ${petName}`}
              disabled={busy || pet.isSleeping || pet.energy < 8}
              onClick={() => setMinigame("petisco")}
              className="flex min-h-[76px] flex-col items-center justify-center gap-1 rounded-3xl bg-[var(--surface)] px-1 py-3 shadow-sm ring-1 ring-[var(--border)] transition active:scale-95 disabled:opacity-60"
            >
              <span className="text-3xl" aria-hidden>🍙</span>
              <span className="font-display text-xs font-semibold text-[var(--text)]">Pega-petisco</span>
              <span className="text-[11px] text-[var(--dim)]">30 segundos · reflexo</span>
            </button>
            <button
              type="button"
              aria-label={`Jogar Muse Run, a corrida infinita, com ${petName}`}
              disabled={busy || pet.isSleeping || pet.energy < 8}
              onClick={() => setMinigame("corrida")}
              className="flex min-h-[76px] flex-col items-center justify-center gap-1 rounded-3xl bg-[var(--surface)] px-1 py-3 shadow-sm ring-1 ring-[var(--border)] transition active:scale-95 disabled:opacity-60"
            >
              <span className="text-3xl" aria-hidden>🏃</span>
              <span className="font-display text-xs font-semibold text-[var(--text)]">Muse Run</span>
              <span className="text-[11px] text-[var(--dim)]">Corrida · deslize ou toque</span>
            </button>
          </div>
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

        {/* Shop */}
        <section aria-label={`Lojinha de acessórios de ${petName}`} className="mt-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-lg font-bold text-[var(--text)]">🛍️ Lojinha</h2>
            <span className="font-display rounded-full bg-amber-300 px-3 py-1.5 text-xs font-bold text-amber-900 shadow-sm">
              🪙 {pet.coins} moedinhas
            </span>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-[var(--dim)]">
            Moedinhas são só do jogo: você ganha cuidando de {petName} e completando as missões do dia. Acessórios aparecem
            sobre a arte dele e os itens de quartinho decoram a telinha — sem gerar arte nova e sem dinheiro de verdade. 💜
          </p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {pet.shop.items.map((item) => (
              <div
                key={item.key}
                className={`flex flex-col rounded-3xl p-3 shadow-sm ring-1 ${
                  item.equipped && item.category === "wear"
                    ? "bg-[#ede9fe] ring-[var(--accent)] dark:bg-[#372b63]"
                    : "bg-[var(--surface)] ring-[var(--border)]"
                }`}
              >
                <span className="text-4xl" aria-hidden>{item.emoji}</span>
                <span className="font-display mt-1 text-sm font-bold leading-tight text-[var(--text)]">{item.name}</span>
                <span className="mt-0.5 flex-1 text-xs leading-snug text-[var(--dim)]">{item.blurb}</span>
                <span className="mt-1 text-[11px] font-semibold text-[var(--dim)]">
                  {item.category === "wear" ? "👕 Acessório" : "🪴 Quartinho"}
                  {item.seasonal && (
                    <span className="ml-1.5 rounded-full bg-[#b91c1c] px-1.5 py-0.5 text-[10px] font-bold text-white">🎄 Natal</span>
                  )}
                </span>
                {!item.owned ? (
                  <button
                    type="button"
                    aria-label={`Comprar ${item.name} por ${item.price} moedinhas`}
                    disabled={busy || pet.coins < item.price}
                    onClick={() => buyMut.mutate(item.key)}
                    className="font-display mt-2 min-h-10 rounded-full bg-[var(--accent)] px-3 text-sm font-bold text-[var(--on-accent)] shadow transition active:scale-95 disabled:opacity-50"
                  >
                    {pet.coins < item.price ? `Faltam ${item.price - pet.coins} 🪙` : `Comprar · 🪙 ${item.price}`}
                  </button>
                ) : item.category === "room" ? (
                  <p className="font-display mt-2 flex min-h-10 items-center justify-center rounded-full bg-emerald-50 px-3 text-sm font-bold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                    No quartinho ✓
                  </p>
                ) : item.equipped ? (
                  <button
                    type="button"
                    aria-label={`Tirar ${item.name} de ${petName}`}
                    disabled={busy}
                    onClick={() => equipMut.mutate(null)}
                    className="font-display mt-2 min-h-10 rounded-full bg-[var(--accent)] px-3 text-sm font-bold text-[var(--on-accent)] shadow transition active:scale-95 disabled:opacity-60"
                  >
                    Equipado ✓ · Tirar
                  </button>
                ) : (
                  <button
                    type="button"
                    aria-label={`Equipar ${item.name} em ${petName}`}
                    disabled={busy}
                    onClick={() => equipMut.mutate(item.key)}
                    className="font-display mt-2 min-h-10 rounded-full bg-[var(--space-surface-alt)] px-3 text-sm font-bold text-[var(--text)] ring-1 ring-[var(--border)] transition active:scale-95 disabled:opacity-60"
                  >
                    Seu ✓ · Equipar
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* Discoveries album */}
        <section aria-label={`Álbum de descobertas de ${petName}`} className="mt-6">
          <h2 className="font-display text-lg font-bold text-[var(--text)]">🔍 Álbum de descobertas</h2>
          <p className="mt-1 text-xs leading-relaxed text-[var(--dim)]">
            Lugares que {petName} explorou, comidas que ele provou e visitantes que deixaram um memento. Sem pressa:
            cada descoberta chega brincando, no seu tempo. 💜
          </p>
          <div className="mt-2 space-y-3">
            {pet.album.tracks.map((track) => (
              <div key={track.key} className="rounded-3xl bg-[var(--surface)] p-3 shadow-sm ring-1 ring-[var(--border)]">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-sm font-bold text-[var(--text)]">
                    {track.emoji} {track.title}
                  </h3>
                  <span className="font-display text-xs font-bold text-[var(--dim)]">
                    {track.found}/{track.total}
                  </span>
                </div>
                <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-black/10 dark:bg-white/10" role="progressbar" aria-label={`Progresso de ${track.title}`} aria-valuenow={track.found} aria-valuemin={0} aria-valuemax={track.total}>
                  <div className="h-full rounded-full bg-[#7c3aed] transition-all duration-700" style={{ width: `${(track.found / track.total) * 100}%` }} />
                </div>
                <p className={`mt-1.5 text-xs font-semibold ${track.complete ? "text-emerald-600 dark:text-emerald-400" : "text-[var(--dim)]"}`}>
                  {track.complete ? "Trilha completa! 🎉" : `Faltam ${track.missing} para completar ✨`}
                </p>
                <ul className="mt-2 grid grid-cols-2 gap-1.5">
                  {track.items.map((item) => (
                    <li
                      key={item.key}
                      className={`flex items-center gap-2 rounded-2xl px-2.5 py-2 ${
                        item.found ? "bg-[#ede9fe] dark:bg-[#372b63]" : "bg-[var(--space-surface-alt)] opacity-70"
                      }`}
                      title={item.found ? item.detail : "Ainda não descoberto"}
                    >
                      <span className="text-2xl" aria-hidden>{item.found ? item.emoji : "❔"}</span>
                      <span className="min-w-0">
                        <span className="font-display block truncate text-xs font-bold text-[var(--text)]">
                          {item.found ? item.name : "???"}
                        </span>
                        <span className="block text-[11px] leading-snug text-[var(--dim)]">
                          {item.found ? item.detail : "Ainda não descoberto"}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>

        {/* Adventure diary + share card */}
        <section aria-label={`Diário de aventuras de ${petName}`} className="mt-6">
          <h2 className="font-display text-lg font-bold text-[var(--text)]">📖 Diário de aventuras</h2>
          <div className="mt-2 rounded-3xl bg-[var(--surface)] p-3 shadow-sm ring-1 ring-[var(--border)]">
            {pet.diary.length === 0 ? (
              <p className="px-1 py-2 text-sm leading-relaxed text-[var(--dim)]">
                O diário de {petName} ainda está em branco — os marcos da vida dele (nascimento, evoluções, visitas e
                aniversários) vão sendo escritos aqui sozinhos, conforme vocês vivem juntos. ✨
              </p>
            ) : (
              <ul className="space-y-2">
                {pet.diary.map((entry) => (
                  <li key={entry.id} className="flex gap-3 rounded-2xl bg-[var(--space-surface-alt)] px-3 py-2.5">
                    <span className="font-display shrink-0 rounded-full bg-white px-2 py-1 text-[11px] font-bold text-[#5b21b6] shadow-sm dark:bg-white/10 dark:text-[#c4b5fd]">
                      {entry.date}
                    </span>
                    <span className="text-sm leading-snug text-[var(--text)]">{entry.text}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div
            className="mt-3 overflow-hidden rounded-3xl shadow-sm ring-1 ring-[var(--border)]"
            style={{
              background: xmas
                ? "linear-gradient(160deg, #b91c1c 0%, #7c3aed 55%, #166534 130%)"
                : "linear-gradient(160deg, #a78bfa 0%, #7c3aed 55%, #5b21b6 100%)",
            }}
          >
            {xmas && (
              <div className="px-3 pt-1">
                <ChristmasLights count={16} />
              </div>
            )}
            <div className="m-3 rounded-[24px] bg-white p-4 text-center dark:bg-[#f5f2ff]">
              {img.src ? (
                <img src={img.src} alt={img.alt} className="mx-auto h-36 w-36 object-contain" draggable={false} />
              ) : (
                <div className="text-7xl leading-none" aria-hidden>{MOOD_EMOJI[pet.mood] ?? "😊"}</div>
              )}
              <p className="font-display mt-1 text-2xl font-bold text-[#241b3a]">{petName}</p>
              <p className="font-display text-sm font-semibold text-[#7c3aed]">
                {pet.stage} · Nv. {pet.level}
              </p>
              <p className="mt-0.5 text-xs text-[#4c4370]">
                {pet.ageDays === 0 ? "Nasceu hoje! 🥚" : pet.ageDays === 1 ? "1 dia de vida" : `${pet.ageDays} dias de vida`} · {pet.moodLabel} · ❤️ {pet.affection}%
              </p>
              <p className="mx-auto mt-2 max-w-[280px] text-sm italic leading-snug text-[#241b3a]">“{bubbleText}”</p>
            </div>
            <div className="px-3 pb-3">
              <button
                type="button"
                aria-label={`Baixar ou compartilhar o cartão de ${petName}`}
                disabled={cardBusy}
                onClick={() => void downloadCard()}
                className="font-display flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-white px-6 text-base font-bold text-[#5b21b6] shadow transition active:scale-[0.98] disabled:opacity-70"
              >
                {cardBusy ? "Gerando o cartão..." : "🎴 Baixar / compartilhar cartão"}
              </button>
              <p className="mt-2 text-center text-xs leading-relaxed text-white/85">
                {xmas ? "🎄 O cartão sai em edição de Natal, com luzinhas e neve! " : ""}
                O cartão só tem o que você criou no jogo: nome, estágio, idade, humor e a arte do seu companheiro. Nada de dados pessoais. 💜
              </p>
              {cardError && (
                <p role="alert" className="mt-2 rounded-2xl bg-red-50 px-4 py-2 text-center text-sm font-semibold text-red-700">
                  {cardError}
                </p>
              )}
            </div>
          </div>
        </section>

        {/* Chat */}
        <section aria-label={`Conversar com ${petName}`} className="mt-6">
          <h2 className="font-display text-lg font-bold text-[var(--text)]">💬 Conversar com {petName}</h2>
          <div className="mt-2 rounded-3xl bg-[var(--surface)] p-3 shadow-sm ring-1 ring-[var(--border)]">
            <div
              ref={chatScrollRef}
              onScroll={(e) => {
                const box = e.currentTarget;
                chatStickToBottom.current = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
              }}
              className="max-h-80 space-y-2 overflow-y-auto px-1 py-1"
              aria-live="polite"
            >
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
            {pet.mode === "economia"
              ? `${petName} é o companheirinho padrão do modo Economia de tokens. Quando quiser uma arte só dele, gerada a partir de uma descrição, é só trocar pro modo Generativo nas Configurações aqui embaixo. 💜`
              : `${petName} nasceu da descrição que você deu no ovo — é assim que cada pessoa que rodar este projeto ganha o próprio companheiro, com a carinha do Muse dela. 💜`}
          </p>
        </section>

        {/* Como jogar — pra quem acabou de chegar */}
        <section aria-label="Como jogar" className="mt-6">
          <details className="rounded-3xl bg-[var(--surface)] shadow-sm ring-1 ring-[var(--border)]">
            <summary className="font-display flex min-h-12 cursor-pointer items-center px-4 text-base font-bold text-[var(--text)]">
              ❓ Como jogar
            </summary>
            <div className="space-y-2 px-4 pb-4 text-sm leading-relaxed text-[var(--dim)]">
              <p>🥚 <strong className="text-[var(--text)]">O ciclo é simples:</strong> alimenta, brinca, faz carinho, conversa e coloca {petName} pra dormir. Cuidando, ele ganha XP, sobe de nível e <strong className="text-[var(--text)]">evolui de visual</strong> a cada estágio — de Filhotinho a Aventureiro Lendário.</p>
              <p>🎯 <strong className="text-[var(--text)]">Todo dia</strong> tem 3 missõezinhas e um presente pra abrir. A sequência de dias de cuidado é gentil: faltar um dia não zera nada, e nada que você conquistou é tirado.</p>
              <p>🪙 <strong className="text-[var(--text)]">Moedinhas</strong> vêm do cuidado, das missões e dos mini-jogos (memória, pega-petisco e a corrida Muse Run) — e compram acessórios e enfeites na lojinha. É tudo moeda do jogo, sem dinheiro de verdade.</p>
              <p>🔍 <strong className="text-[var(--text)]">Explorar</strong> descobre lugares novos, provar comidas e receber visitas enche o álbum de descobertas, e os marcos da vida de {petName} vão pro diário de aventuras sozinhos.</p>
              <p>🎄 <strong className="text-[var(--text)]">Em dezembro</strong> o jogo entra em clima de Natal: neve, luzinhas, calendário do advento com uma surpresa por dia, comidinhas natalinas e a rena de visita.</p>
              <p>💜 Cada pessoa que joga tem o <strong className="text-[var(--text)]">próprio companheiro</strong>: no modo Generativo ele nasce da descrição do Muse dela; no modo Economia, é o companheirinho padrão, sem gastar tokens de imagem.</p>
            </div>
          </details>
        </section>

        {/* Settings — game mode */}
        <section aria-label="Configurações do jogo" className="mt-6">
          <h2 className="font-display text-lg font-bold text-[var(--text)]">⚙️ Configurações</h2>
          {xmas && (
            <div className="mt-2 flex items-center justify-between gap-3 rounded-3xl bg-[var(--surface)] p-4 shadow-sm ring-1 ring-[var(--border)]">
              <div>
                <p className="font-display text-sm font-bold text-[var(--text)]">❄️ Neve de Natal</p>
                <p className="mt-0.5 text-xs leading-relaxed text-[var(--dim)]">
                  Os floquinhos caindo sobre a página. Desliga se preferir a tela limpinha.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={snowOn}
                aria-label="Neve de Natal caindo na página"
                onClick={toggleSnow}
                className={`relative h-8 w-14 shrink-0 rounded-full transition ${snowOn ? "bg-[#166534]" : "bg-black/20 dark:bg-white/20"}`}
              >
                <span
                  className="absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all"
                  style={{ left: snowOn ? 26 : 4 }}
                  aria-hidden
                />
              </button>
            </div>
          )}
          <div className="mt-2 rounded-3xl bg-[var(--surface)] p-4 shadow-sm ring-1 ring-[var(--border)]">
            {(() => {
              const effectiveMode = pet.mode ?? "generativo";
              const other = effectiveMode === "economia" ? "generativo" : "economia";
              return (
                <>
                  <p className="font-display text-sm font-bold text-[var(--text)]">
                    Modo de jogo atual: {effectiveMode === "economia" ? "🌿 Economia de tokens" : "✨ Generativo"}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--dim)]">
                    {effectiveMode === "economia"
                      ? `${petName} aparece como o companheirinho padrão do jogo, desenhado à mão — nenhuma imagem é gerada por IA, então este modo gasta bem poucos tokens. Missões, moedinhas, lojinha, mini-jogos, diário e álbum funcionam igual; a evolução sobe estágio e status, e o personagem padrão também muda de visual a cada estágio.`
                      : `${petName} aparece com as artes geradas a partir da descrição dele — no nascimento e a cada evolução, um conjunto novo de retratos. É o modo completo, e gasta mais tokens por causa da geração das imagens.`}
                  </p>
                  {pet.mode === "economia" && (
                    <img
                      src={defaultPetUri(pet.mood === "sleeping" ? "sleepy" : pet.mood, stageIdxForLevel(pet.level))}
                      alt={`O companheirinho padrão no estágio ${pet.stage}`}
                      className="mx-auto mt-2 h-28 w-28 object-contain"
                      draggable={false}
                    />
                  )}
                  {confirmMode === null ? (
                    <button
                      type="button"
                      aria-label={`Trocar o modo de jogo para ${other === "economia" ? "Economia de tokens" : "Generativo"}`}
                      disabled={modeMut.isPending}
                      onClick={() => {
                        setModeError(null);
                        setConfirmMode(other);
                      }}
                      className="font-display mt-3 flex min-h-11 w-full items-center justify-center rounded-full bg-[var(--space-surface-alt)] px-6 text-sm font-bold text-[var(--text)] ring-1 ring-[var(--border)] transition active:scale-[0.98] disabled:opacity-60"
                    >
                      Trocar para o modo {other === "economia" ? "🌿 Economia de tokens" : "✨ Generativo"}
                    </button>
                  ) : (
                    <div className="mt-3 rounded-2xl bg-[var(--space-surface-alt)] px-4 py-3">
                      <p className="text-sm leading-relaxed text-[var(--text)]">
                        {confirmMode === "economia"
                          ? `Trocar pro modo Economia? ${petName} passa a aparecer como o companheirinho padrão e nenhuma imagem nova é gerada. As artes já geradas ficam guardadas — se voltar pro Generativo, elas reaparecem. Nível, moedinhas, missões e álbum não mudam.`
                          : `Trocar pro modo Generativo? ${petName} volta a aparecer com as artes geradas a partir da descrição dele. Se alguma arte estiver faltando, o jogo gera a partir da descrição guardada — isso gasta tokens de geração de imagem.`}
                      </p>
                      <div className="mt-3 flex gap-2">
                        <button
                          type="button"
                          aria-label="Confirmar a troca de modo de jogo"
                          disabled={modeMut.isPending}
                          onClick={() => modeMut.mutate(confirmMode)}
                          className="font-display min-h-11 flex-1 rounded-full bg-[var(--accent)] px-4 text-sm font-bold text-[var(--on-accent)] shadow transition active:scale-[0.98] disabled:opacity-60"
                        >
                          {modeMut.isPending ? "Trocando..." : "Confirmar troca"}
                        </button>
                        <button
                          type="button"
                          aria-label="Cancelar a troca de modo de jogo"
                          disabled={modeMut.isPending}
                          onClick={() => setConfirmMode(null)}
                          className="font-display min-h-11 flex-1 rounded-full bg-[var(--surface)] px-4 text-sm font-bold text-[var(--text)] ring-1 ring-[var(--border)] transition active:scale-[0.98] disabled:opacity-60"
                        >
                          Cancelar
                        </button>
                      </div>
                    </div>
                  )}
                  {modeError && (
                    <p role="alert" className="mt-3 rounded-2xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:bg-red-950/60 dark:text-red-300">
                      {modeError}
                    </p>
                  )}
                </>
              );
            })()}
          </div>
        </section>

        {minigame === "memoria" && (
          <MemoryGame
            petName={petName}
            onClose={() => setMinigame(null)}
            onDone={(r) => minigameMut.mutate({ game: "memoria", score: 0, moves: r.moves, seconds: r.seconds })}
          />
        )}
        {minigame === "petisco" && (
          <CatchGame
            petName={petName}
            onClose={() => setMinigame(null)}
            onDone={(r) => minigameMut.mutate({ game: "petisco", score: r.score, moves: 0, seconds: 30 })}
          />
        )}
        {minigame === "corrida" && (
          <RunnerGame
            petName={petName}
            runnerImg={petArt(pet, "playful") ?? petArt(pet, "happy")}
            onClose={() => setMinigame(null)}
            onDone={(r) => minigameMut.mutate({ game: "corrida", score: r.score, moves: r.moves, seconds: r.seconds })}
          />
        )}
      </main>
    </div>
  );
}
