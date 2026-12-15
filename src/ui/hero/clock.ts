/**
 * Timeline maths for the hero. Everything the hero draws is a pure function of one number, the
 * program beat `b` (plus a little input state), so any frame can be rendered, scrubbed or tested
 * without running the animation. The clock is a 136 BPM grid, the same one as the promo film,
 * so the site and the video share a tempo: entrances, cuts and pulses all sit on beat numbers.
 */
export const BPM = 136;
export const BEAT = 60 / BPM;
export const TAU = Math.PI * 2;

export const clamp = (v: number, a = 0, b = 1): number => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;
export const frac = (v: number): number => v - Math.floor(v);
export const smooth = (v: number): number => {
  const x = clamp(v);
  return x * x * (3 - 2 * x);
};
/** Progress of a segment that starts at beat `a` and lasts `d` beats, 0..1. */
export const seg = (b: number, a: number, d: number): number => clamp((b - a) / d);

export const ease = {
  o3: (t: number): number => 1 - Math.pow(1 - clamp(t), 3),
  o5: (t: number): number => 1 - Math.pow(1 - clamp(t), 5),
  expo: (t: number): number => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * clamp(t))),
  io3: (t: number): number => {
    const x = clamp(t);
    return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  },
  /** One restrained overshoot, used only for the wordmark slam. */
  back: (t: number, s = 1.4): number => {
    const x = clamp(t) - 1;
    return x * x * ((s + 1) * x + s) + 1;
  },
};

/** Stateless hash noise, stable per integer. */
export const hash = (i: number): number => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

/** Exponential approach that does not depend on frame rate. Never overshoots. */
export const follow = (cur: number, target: number, rate: number, dt: number): number => cur + (target - cur) * (1 - Math.exp(-rate * dt));

/**
 * The story, in beats. One bar is four beats (1.76 s). The order is the one in the promo film's finale: the title, then
 * Hypergames, the Levels of hypergames, Metagames, and Synthetic theories, which end by building the mark.
 *
 *    0 - 16   Title. The first run builds the mark, then the wordmark slams in on beat 3.5.
 *   16 - 28   HYPERGAMES. Frames nested inside frames, one new frame per half beat, all around one centre.
 *   28 - 48   LEVELS. L0 shared reality, L1 unaware misperception, L2 knowing that others misperceive, L3+ and knowing
 *             that they know. Five beats each.
 *   48 - 60   METAGAMES. A game whose cells are themselves games, answered by a rule: if you play X, I play Y.
 *   60 - 76   SYNTHETIC THEORIES. Six theories orbit and are lit one by one (60 - 64.5), converge on one point (64.5 - 67),
 *             and the metal mark is built from that point (67 - 70.4). The finished frame holds until 76.
 *   76 - 88   Title again, then the loop returns to LOOP_TO (the build-up is only for the first run).
 */
export const STORY = {
  title: 0,
  hyper: 16,
  levels: [28, 33, 38, 43] as const,
  meta: 48,
  synth: 60,
  /** The beat the six theories land on one point and the mark begins to build. */
  build: 67,
  back: 76,
  loop: 88,
  loopTo: 8,
  /** Where a tap lands next, in order: the start of each chapter, then the title. */
  stops: [16, 28, 48, 60, 76] as const,
  /** Resting frames used for reduced motion. */
  still: 7.6,
} as const;

export type SceneId = "title" | "hyper" | "levels" | "meta" | "synth";

/** The four chapters that the top right indicator counts, with their beat spans. */
export const CHAPTERS = [
  { id: "hyper", name: "HYPERGAMES", from: STORY.hyper, to: STORY.levels[0] },
  { id: "levels", name: "HYPERGAME LEVELS", from: STORY.levels[0], to: STORY.meta },
  { id: "meta", name: "METAGAMES", from: STORY.meta, to: STORY.synth },
  { id: "synth", name: "SYNTHETIC THEORIES", from: STORY.synth, to: STORY.back },
] as const;

export function sceneAt(b: number): SceneId {
  if (b >= STORY.synth && b < STORY.back) return "synth";
  if (b >= STORY.meta && b < STORY.synth) return "meta";
  if (b >= STORY.levels[0] && b < STORY.meta) return "levels";
  if (b >= STORY.hyper && b < STORY.levels[0]) return "hyper";
  return "title";
}

/** Index 0..3 of the hypergame level on screen. */
export function levelAt(b: number): number {
  const L = STORY.levels;
  if (b < L[1]) return 0;
  if (b < L[2]) return 1;
  if (b < L[3]) return 2;
  return 3;
}

const CUTS: readonly (readonly [number, number])[] = [
  [3.9, 0.55],
  [STORY.hyper, 1],
  [STORY.levels[0], 1],
  [STORY.levels[1], 0.6],
  [STORY.levels[2], 0.6],
  [STORY.levels[3], 0.6],
  [STORY.meta, 1],
  [STORY.synth, 1],
  [STORY.build, 0.7],
  [STORY.back, 1],
];

/** Glitch energy: spikes on a scene cut and decays in about a third of a bar. */
export function cutEnv(b: number): number {
  let m = 0;
  for (const [c, a] of CUTS) {
    const d = b - c;
    if (d >= -0.02 && d < 1.2) m = Math.max(m, a * Math.exp(-Math.max(0, d) * 6.5));
  }
  return m;
}

/** Heartbeat of the grid: full on every bar line, half on the other beats. */
export function kickEnv(b: number): number {
  const beat = Math.floor(b);
  return Math.exp(-frac(b) * 4.5) * (beat % 4 === 0 ? 1 : 0.5);
}

/**
 * Hard cut visibility with a short flicker at each end, like a tape edit. Returns 0..1.
 * `a0..a1` is the window the thing is on screen, `edge` the flicker length in beats.
 */
export function onAir(b: number, a0: number, a1: number, edge = 0.16, seed = 1): number {
  if (b < a0 || b >= a1) return 0;
  const fin = clamp((b - a0) / edge);
  const fout = clamp((a1 - b) / edge);
  const k = Math.min(fin, fout);
  if (k >= 1) return 1;
  return hash(Math.floor(b * 48) * 1.7 + seed) < 0.35 + k * 0.5 ? Math.max(k, 0.55) : 0.12;
}
