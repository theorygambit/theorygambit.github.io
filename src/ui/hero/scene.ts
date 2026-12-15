import { BEAT, CHAPTERS, STORY, TAU, clamp, cutEnv, ease, hash, kickEnv, lerp, onAir, sceneAt, seg, levelAt } from "./clock";
import { MARK } from "./markData";
import { buildSprites, type Sprites } from "./sprites";

/**
 * The Theory Gambit hero. A pure function of the program beat: `render(ctx, b, fx)`.
 *
 * Story (see clock.ts for the beat map), in the order of the promo film's finale: the mark builds and the name lands,
 * then HYPERGAMES (frames nested inside frames around one centre), the LEVELS of a hypergame (L0 shared reality, L1 a
 * second player slightly out of register who does not know it, L2 knows about the gap, L3 and up knows that they know),
 * METAGAMES (a game whose cells are themselves games, answered by a rule), and SYNTHETIC THEORIES (six theories orbit,
 * converge on one point, and the metal mark is built from it). Every chapter answers the pointer.
 *
 * Layout: one text column on the left, one square stage on the right, a hairline HUD above and
 * below. Nothing but the stage is allowed to move into the stage, and nothing draws outside the
 * margins. `audit()` checks this.
 */

export type RGB = readonly [number, number, number];
type Ctx = CanvasRenderingContext2D;

export interface Look {
  /** Ink in the current theme (bone on dark, void on light). */
  ink: RGB;
  light: boolean;
  /** Accent pinks, read from --rose and --rose-2 (tokens.css). #rrggbb. */
  rose: string;
  rose2: string;
  /** The neutral grey, read from --c-fog. #rrggbb. */
  fog: string;
}

/** Live input and clock energy, all damped by the caller. */
export interface Fx {
  /** Pointer in css px inside the hero, or null. */
  px: number;
  py: number;
  /** 0..1, how present the pointer is. */
  ptr: number;
  /** 0..1, press and hold. */
  hold: number;
}

export interface FrameFx {
  kick: number;
  cut: number;
  mesh: number;
  flash: number;
  /** Stage rect in css px: cx, cy, rx, ry. */
  stage: readonly [number, number, number, number];
}

interface Rect {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Layout {
  w: number;
  h: number;
  dpr: number;
  m: number;
  top: number;
  bot: number;
  fh: number;
  stage: { x: number; y: number; s: number; cx: number; cy: number; r: number };
  mark: { x: number; y: number; w: number; h: number; k: number };
  col: { x: number; w: number; wTitle: number };
}

/** Live palette. setLook() overwrites it from the site tokens; these are only the dark theme defaults. */
const PAL = { rose: "#c4527f", rose2: "#e58aa9", fog: "#9aa3a8" };

const rgba = (c: RGB, a: number): string => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const hex = (h: string, a: number): string => {
  const n = parseInt(h.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};

const FACE = {
  d: (px: number) => `italic 300 ${px}px "Cormorant Garamond", "EB Garamond", Georgia, serif`,
  s: (px: number) => `300 ${px}px "Jost", "DM Sans", system-ui, sans-serif`,
  s4: (px: number) => `400 ${px}px "Jost", "DM Sans", system-ui, sans-serif`,
  m: (px: number) => `400 ${px}px "JetBrains Mono", ui-monospace, monospace`,
} as const;
type FaceId = keyof typeof FACE;

const LEVELS = [
  { tag: "L0", name: "Shared reality" },
  { tag: "L1", name: "Unaware misperception" },
  { tag: "L2", name: "Knowing that others misperceive" },
  { tag: "L3+", name: "and knowing that they know" },
] as const;

const FRAMES = ["hypergame", "level-k", "signaling", "bayesian-games"] as const;

/** The mark's triangles in unit space: centroid at the origin, height 1, the logo's proportions. */
const TRI: readonly (readonly [number, number])[] = [
  [0, -0.667],
  [-0.672, 0.333],
  [0.672, 0.333],
];

const bandPath = (tri: readonly (readonly [number, number])[], hole: readonly (readonly [number, number])[]): Path2D => {
  const p = (t: readonly (readonly [number, number])[]) => `M${t[0]![0]} ${t[0]![1]}L${t[1]![0]} ${t[1]![1]}L${t[2]![0]} ${t[2]![1]}Z`;
  return new Path2D(p(tri) + p(hole));
};

export class HeroScene {
  private look: Look = { ink: [230, 227, 218], light: false, rose: PAL.rose, rose2: PAL.rose2, fog: PAL.fog };
  private L: Layout = { w: 0, h: 0, dpr: 1, m: 20, top: 0, bot: 0, fh: 0, stage: { x: 0, y: 0, s: 0, cx: 0, cy: 0, r: 0 }, mark: { x: 0, y: 0, w: 0, h: 0, k: 1 }, col: { x: 0, w: 0, wTitle: 0 } };
  private sprites: Sprites | null = null;
  private spritesKey = "";
  private readonly metrics = new Map<string, number[]>();
  private readonly bandOut = bandPath(MARK.outer.tri, MARK.outer.hole);
  private readonly bandIn = bandPath(MARK.inner.tri, MARK.inner.hole);
  private rects: Rect[] = [];
  private b = 0;
  private ctx!: Ctx;
  /** Set while the colour pass of a chromatic echo is drawn. */
  private tint: { col: string; mul: number } | null = null;

  setLook(look: Look): void {
    this.look = look;
    PAL.rose = look.rose;
    PAL.rose2 = look.rose2;
    PAL.fog = look.fog;
    this.ensureSprites();
  }

  /** Call after web fonts load: measured widths depend on the face. */
  fontsReady(): void {
    this.metrics.clear();
  }

  resize(w: number, h: number, dpr: number): void {
    const m = w >= 520 ? 24 : 20;
    const top = 34;
    const bot = h - 28;
    const fh = Math.max(80, bot - top);
    const s = Math.min(fh, w * 0.48);
    const sx = w - m - s;
    const sy = top + (fh - s) / 2;
    const k = fh / (MARK.box.y1 - MARK.box.y0);
    const mw = (MARK.box.x1 - MARK.box.x0) * k;
    const cx = sx + s / 2;
    const gap = 14;
    this.L = {
      w,
      h,
      dpr,
      m,
      top,
      bot,
      fh,
      stage: { x: sx, y: sy, s, cx, cy: sy + s / 2, r: s / 2 - 2 },
      mark: { x: cx - mw / 2, y: top, w: mw, h: fh, k },
      col: { x: m, w: sx - gap - m, wTitle: cx - mw / 2 - gap - m },
    };
    this.ensureSprites();
  }

  private ensureSprites(): void {
    const { mark, dpr } = this.L;
    if (mark.w <= 0) return;
    const scale = mark.k * dpr;
    const key = `${scale.toFixed(4)}|${this.look.light ? 1 : 0}`;
    if (key === this.spritesKey) return;
    this.spritesKey = key;
    this.sprites = buildSprites(scale, this.look.light);
  }

  /** What the post pass needs for this beat. */
  frame(b: number, extraCut = 0, extraKick = 0): FrameFx {
    const sc = sceneAt(b);
    const { stage } = this.L;
    const mesh = sc === "levels" ? 0.95 : sc === "hyper" ? 0.9 : sc === "meta" ? 0.85 : sc === "synth" ? 0.75 : 0.5;
    const f = Math.exp(-Math.max(0, b - STORY.build) * 5);
    return { kick: Math.min(1, kickEnv(b) + extraKick), cut: Math.min(1, cutEnv(b) + extraCut), mesh, flash: b >= STORY.build && b < STORY.build + 1.8 ? f * 0.6 : 0, stage: [stage.cx, stage.cy, stage.s * 0.56, stage.s * 0.56] };
  }

  /* ------------------------------------------------------------------ text */

  private widths(ctx: Ctx, face: FaceId, size: number, s: string): number[] {
    const key = `${face}|${size}|${s}`;
    let r = this.metrics.get(key);
    if (r) return r;
    ctx.font = FACE[face](size);
    r = [0];
    for (let i = 1; i <= s.length; i++) r.push(ctx.measureText(s.slice(0, i)).width);
    this.metrics.set(key, r);
    return r;
  }

  private textWidth(ctx: Ctx, face: FaceId, size: number, s: string, track = 0): number {
    const w = this.widths(ctx, face, size, s);
    return w[w.length - 1]! + track * Math.max(0, s.length - 1);
  }

  /**
   * One line of per-glyph kinetic type. fx: slam (scale down onto the baseline with chroma),
   * type (one glyph per step), fade. Cut energy tears glyphs sideways. Returns the width.
   */
  private text(
    ctx: Ctx,
    o: { s: string; x: number; y: number; face: FaceId; size: number; col: string; a?: number; track?: number; p?: number; fx?: "slam" | "type" | "fade"; cut?: number; seed?: number; id?: string; align?: "l" | "r"; audit?: boolean },
  ): number {
    const { s, face, size } = o;
    const track = o.track ?? 0;
    const p = o.p ?? 1;
    const a0 = o.a ?? 1;
    const wd = this.widths(ctx, face, size, s);
    const total = wd[wd.length - 1]! + track * Math.max(0, s.length - 1);
    const x0 = o.align === "r" ? o.x - total : o.x;
    if (p <= 0 || a0 <= 0) return total;
    if (o.audit !== false) this.rects.push({ id: o.id ?? s, x: x0, y: o.y - size * 0.74, w: total, h: size * (/[gjpqy,;()]/.test(s) ? 0.98 : 0.8) });
    const cut = o.cut ?? 0;
    const n = s.length;
    ctx.save();
    ctx.font = FACE[face](size);
    ctx.textBaseline = "alphabetic";
    const step = Math.floor(this.b * 24);
    for (let i = 0; i < n; i++) {
      const ch = s[i]!;
      if (ch === " ") continue;
      let a = a0;
      let sc = 1;
      let dy = 0;
      let chroma = 0;
      if (o.fx === "slam") {
        const st = 0.06;
        const u = clamp((p - i * st) / (1 - st * (n - 1) || 1));
        if (u <= 0) continue;
        sc = lerp(1.7, 1, ease.back(u, 1.2));
        dy = lerp(-0.22 * size, 0, ease.o5(u));
        a *= clamp(u * 5);
        chroma = (1 - ease.o3(u)) * 5;
      } else if (o.fx === "type") {
        if (p * (n + 1) < i + 0.5) continue;
        const lag = p * (n + 1) - i;
        if (lag < 1.4) chroma = (1.4 - lag) * 2.2;
      } else if (o.fx === "fade") a *= p;
      let dx = 0;
      if (cut > 0.04 && hash(i * 3.3 + (o.seed ?? 1) + step) < 0.42) dx = (hash(i * 9.1 + step) - 0.5) * 16 * cut;
      const gx = x0 + wd[i]! + track * i;
      const gw = (wd[i + 1] ?? wd[i]!) - wd[i]!;
      ctx.save();
      ctx.translate(gx + gw / 2 + dx, o.y + dy);
      ctx.scale(sc, sc);
      if (chroma > 0.4) {
        ctx.globalCompositeOperation = this.look.light ? "multiply" : "lighter";
        ctx.fillStyle = hex(PAL.fog, a * 0.55);
        ctx.fillText(ch, -gw / 2 - chroma, 0);
        ctx.fillStyle = hex(PAL.rose, a * 0.6);
        ctx.fillText(ch, -gw / 2 + chroma, 0);
        ctx.globalCompositeOperation = "source-over";
      }
      ctx.globalAlpha = a;
      ctx.fillStyle = o.col;
      ctx.fillText(ch, -gw / 2, 0);
      ctx.restore();
    }
    ctx.restore();
    return total;
  }

  /** Wrap `s` to `maxW` at this face and size. */
  private wrap(ctx: Ctx, face: FaceId, size: number, s: string, maxW: number): string[] {
    const words = s.split(" ");
    const lines: string[] = [];
    let cur = "";
    for (const w of words) {
      const t = cur ? `${cur} ${w}` : w;
      if (cur && this.textWidth(ctx, face, size, t) > maxW) {
        lines.push(cur);
        cur = w;
      } else cur = t;
    }
    if (cur) lines.push(cur);
    return lines;
  }

  /* ------------------------------------------------------------------ pieces */

  private hud(ctx: Ctx, b: number, a: number): void {
    if (a <= 0) return;
    const { w, h, m } = this.L;
    const ink = this.look.ink;
    const dim = rgba(ink, 0.5);
    this.text(ctx, { s: "THEORY GAMBIT", x: m, y: 20, face: "s4", size: 8.5, col: dim, a, track: 2.4, id: "hud-name" });
    // Top right: four segments, one per chapter (Hypergames, Levels, Metagames, Synthetic theories). The one playing fills as
    // it plays, finished ones stay lit, and the number says which chapter this is. It is the story's clock, not the beat's.
    const ch = CHAPTERS.findIndex((c) => b >= c.from && b < c.to);
    const finished = ch === -1 && b >= STORY.back;
    let x = w - m;
    const segW = 16;
    for (let i = CHAPTERS.length - 1; i >= 0; i--) {
      const c = CHAPTERS[i]!;
      const pr = i === ch ? seg(b, c.from, c.to - c.from) : i < ch || finished ? 1 : 0;
      const x0 = x - segW;
      ctx.fillStyle = rgba(ink, 0.2 * a);
      ctx.fillRect(x0, 17, segW, 2);
      if (pr > 0) {
        ctx.fillStyle = i === ch ? hex(PAL.rose2, 0.95 * a) : rgba(ink, 0.55 * a);
        ctx.fillRect(x0, 17, segW * pr, 2);
      }
      x = x0 - 4;
    }
    const n = finished ? CHAPTERS.length : ch + 1;
    this.text(ctx, { s: `${String(n).padStart(2, "0")} / ${String(CHAPTERS.length).padStart(2, "0")}`, x: x - 4, y: 20.5, face: "m", size: 8.5, col: dim, a, track: 1, align: "r", id: "hud-bar" });
    const name = ch >= 0 ? CHAPTERS[ch]!.name : "HYPERGAMES AND SYNTHETIC THEORIES";
    this.text(ctx, { s: name, x: m, y: h - 10, face: "s4", size: 8, col: dim, a, track: 2, id: "hud-scene" });
    const t = b * BEAT;
    const tc = `${String(Math.floor(t / 60)).padStart(2, "0")}:${(t % 60).toFixed(1).padStart(4, "0")} 136 BPM`;
    this.text(ctx, { s: tc, x: w - m, y: h - 10, face: "m", size: 8, col: dim, a, track: 0.8, align: "r", id: "hud-time" });
    // Story progress: one hairline under the footer, with a tick where each chapter begins.
    const prog = clamp(b / STORY.back);
    ctx.fillStyle = rgba(ink, 0.12 * a);
    ctx.fillRect(m, h - 22, w - 2 * m, 1);
    ctx.fillStyle = hex(PAL.rose2, 0.8 * a);
    ctx.fillRect(m, h - 22, (w - 2 * m) * prog, 1);
    for (const c of CHAPTERS) {
      ctx.fillStyle = rgba(ink, 0.35 * a);
      ctx.fillRect(m + (w - 2 * m) * (c.from / STORY.back), h - 24, 1, 5);
    }
  }

  private titleBlock(ctx: Ctx, b: number, cut: number): void {
    const { col, top, fh } = this.L;
    const first = b < STORY.loopTo;
    const p = first ? seg(b, 3.5, 1.5) : b >= STORY.back ? seg(b, STORY.back, 1.3) : 1;
    const out = b >= STORY.back ? 1 : clamp((STORY.hyper - b) / 0.7);
    if (p <= 0 || out <= 0 || (b >= STORY.hyper && b < STORY.back)) return;
    const ink = this.look.ink;
    const flick = out >= 1 ? 1 : hash(Math.floor(b * 40)) < out ? 1 : 0.12;
    const sizeFit = (word: string, face: FaceId, max: number) => Math.min(max, (col.wTitle * 0.97) / (this.textWidth(this.ctx, face, 100, word) / 100));
    const size = Math.floor(Math.min(sizeFit("Theory", "d", 62), sizeFit("Gambit", "d", 62)));
    const tagSize = 12.5;
    const lines = this.wrap(ctx, "s", tagSize, "Learn game theory by playing it.", col.wTitle);
    const lh = size * 0.86;
    const blockH = lh * 2 + 16 + lines.length * 19;
    let y = top + (fh - blockH) / 2 + size * 0.78;
    const bone = rgba(ink, 0.96);
    this.text(ctx, { s: "Theory", x: col.x - size * 0.03, y, face: "d", size, col: bone, a: flick, p, fx: "slam", cut, seed: 3, id: "name-1" });
    y += lh;
    this.text(ctx, { s: "Gambit", x: col.x - size * 0.03, y, face: "d", size, col: bone, a: flick, p: clamp(p * 1.18 - 0.1), fx: "slam", cut, seed: 9, id: "name-2" });
    y += 22;
    const tp = first ? seg(b, 5.2, 1.6) : b >= STORY.back ? seg(b, STORY.back + 0.5, 1.0) : 1;
    const fog = rgba(ink, 0.62);
    for (const ln of lines) {
      this.text(ctx, { s: ln, x: col.x, y, face: "s", size: tagSize, col: fog, a: flick, p: tp, fx: "type", cut: cut * 0.5, seed: 21, id: "tag" });
      y += 19;
    }
  }

  private levelsBlock(ctx: Ctx, b: number, cut: number): void {
    if (b < STORY.levels[0] || b >= STORY.meta - 0.6) return;
    const { col, top, fh } = this.L;
    const ink = this.look.ink;
    const k = levelAt(b);
    const t0 = STORY.levels[k]!;
    const inP = seg(b, t0, 0.9);
    const out = clamp((STORY.meta - 0.1 - b) / 0.5);
    const air = out >= 1 ? 1 : hash(Math.floor(b * 40) + 5) < out ? 1 : 0.1;
    const lev = LEVELS[k]!;
    const numSize = 46;
    const phrase = (k === 3 ? "\u2026" : "") + lev.name;
    const lines = this.wrap(ctx, "s", 13.5, phrase, col.w);
    const blockH = numSize * 0.7 + 14 + lines.length * 19 + 26;
    let y = top + (fh - blockH) / 2 + numSize * 0.7;
    this.text(ctx, { s: lev.tag, x: col.x - 2, y, face: "s", size: numSize, col: rgba(ink, 0.95), a: air, p: seg(b, t0, 0.8), fx: "slam", cut, seed: 40 + k, id: "lv-num" });
    y += 24;
    for (const ln of lines) {
      this.text(ctx, { s: ln, x: col.x, y, face: "s", size: 13.5, col: rgba(ink, 0.72), a: air, p: inP, fx: "type", cut: cut * 0.5, seed: 60 + k, id: "lv-text" });
      y += 19;
    }
    y += 10;
    let x = col.x;
    for (let i = 0; i < 4; i++) {
      const tag = LEVELS[i]!.tag;
      const on = i === k;
      const w = this.text(ctx, { s: tag, x, y, face: "m", size: 9, col: on ? hex(PAL.rose2, 1) : rgba(ink, i < k ? 0.5 : 0.28), a: air, track: 0.5, id: "lv-tick" });
      if (on) {
        ctx.fillStyle = hex(PAL.rose2, 0.9 * air);
        ctx.fillRect(x, y + 4, w, 1);
      }
      x += w + 12;
    }
  }

  private synthBlock(ctx: Ctx, b: number, cut: number): void {
    if (b < STORY.synth + 0.5 || b >= STORY.back) return;
    const { col, top, fh } = this.L;
    const ink = this.look.ink;
    const out = clamp((STORY.back - b) / 0.6);
    const air = out >= 1 ? 1 : hash(Math.floor(b * 40) + 8) < out ? 1 : 0.1;
    const fit = (word: string) => Math.min(44, (col.w * 0.98) / (this.textWidth(this.ctx, "d", 100, word) / 100));
    const size = Math.floor(Math.min(fit("Synthetic"), fit("theories")));
    const lh = size * 0.88;
    const blockH = lh * 2 + 12 + FRAMES.length * 14;
    let y = top + (fh - blockH) / 2 + size * 0.75;
    this.text(ctx, { s: "Synthetic", x: col.x - 1, y, face: "d", size, col: rgba(ink, 0.96), a: air, p: seg(b, STORY.synth + 0.5, 1.2), fx: "slam", cut, seed: 70, id: "syn-1" });
    y += lh;
    this.text(ctx, { s: "theories", x: col.x - 1, y, face: "d", size, col: rgba(ink, 0.96), a: air, p: seg(b, STORY.synth + 0.8, 1.2), fx: "slam", cut, seed: 71, id: "syn-2" });
    y += 20;
    FRAMES.forEach((f, i) => {
      const p = seg(b, STORY.synth + 1.7 + i * 0.4, 0.5);
      if (p <= 0) return;
      ctx.fillStyle = hex(PAL.rose2, 0.9 * air * p);
      ctx.fillRect(col.x, y - 6, 4, 4);
      this.text(ctx, { s: f, x: col.x + 12, y, face: "m", size: 9.5, col: rgba(ink, 0.7), a: air, p, fx: "type", id: "syn-f" });
      y += 14;
    });
  }

  /* ------------------------------------------------------------------ mark */

  /** One registered layer of the mark, optionally revealed by a scan and torn by cut energy. */
  private layer(
    ctx: Ctx,
    c: HTMLCanvasElement,
    ox: number,
    oy: number,
    o: { a?: number; reveal?: number; up?: boolean; glitch?: number; seed?: number; chroma?: number },
  ): void {
    const { mark } = this.L;
    const a = o.a ?? 1;
    const reveal = o.reveal ?? 1;
    if (a <= 0 || reveal <= 0) return;
    const glitch = o.glitch ?? 0;
    const chroma = o.chroma ?? 0;
    const x = mark.x + ox;
    const y = mark.y + oy;
    const draw = (dx: number, alpha: number): void => {
      ctx.globalAlpha = alpha;
      if (glitch < 0.02 && reveal >= 1) {
        ctx.drawImage(c, x + dx, y, mark.w, mark.h);
        return;
      }
      const N = 24;
      const step = Math.floor(this.b * 24);
      for (let i = 0; i < N; i++) {
        const f0 = o.up ? 1 - (i + 1) / N : i / N;
        if (f0 >= reveal && reveal < 1) continue;
        const tear = hash(i * 5.1 + (o.seed ?? 1) + step) < 0.45 ? (hash(i * 2.3 + step) - 0.5) * 22 * glitch : 0;
        const sy = (i / N) * c.height;
        const sh = c.height / N;
        ctx.drawImage(c, 0, sy, c.width, sh + 0.5, x + dx + tear, y + (i / N) * mark.h, mark.w, mark.h / N + 0.5);
      }
    };
    draw(0, a);
    if (chroma > 0.3) {
      ctx.globalCompositeOperation = this.look.light ? "multiply" : "lighter";
      draw(-chroma, a * 0.28);
      draw(chroma, a * 0.28);
      ctx.globalCompositeOperation = "source-over";
    }
    ctx.globalAlpha = 1;
  }

  /** Progress of each mark layer at beat b, plus how far the whole mark has exited. */
  private markProgress(b: number): { cres: number; star: number; outer: number; inner: number; pearl: number; out: number; up: boolean } {
    const B = STORY.build;
    if (b < STORY.loopTo) {
      return { cres: ease.o3(seg(b, 1.2, 1.6)), star: ease.o3(seg(b, 0.8, 1.2)), outer: ease.io3(seg(b, 2.2, 1.8)), inner: ease.io3(seg(b, 3.4, 1.4)), pearl: ease.o3(seg(b, 4.6, 0.8)), out: 0, up: false };
    }
    if (b < STORY.hyper) {
      return { cres: 1, star: 1, outer: 1, inner: 1, pearl: 1, out: seg(b, STORY.hyper - 0.9, 0.9), up: false };
    }
    if (b < B) return { cres: 0, star: 0, outer: 0, inner: 0, pearl: 0, out: 1, up: false };
    if (b < STORY.back) {
      return { cres: ease.o3(seg(b, B + 0.8, 1.4)), star: ease.o3(seg(b, B + 1.3, 1.0)), outer: ease.io3(seg(b, B, 1.6)), inner: ease.io3(seg(b, B + 0.8, 1.2)), pearl: ease.o3(seg(b, B + 2.0, 0.6)), out: 0, up: true };
    }
    return { cres: 1, star: 1, outer: 1, inner: 1, pearl: 1, out: 0, up: false };
  }

  private sheenAt(b: number): number {
    for (const s of [5.6, 10, STORY.build + 1.9, STORY.build + 6.5, STORY.back + 6]) {
      const p = (b - s) / 1.7;
      if (p >= 0 && p <= 1) return ease.io3(p);
    }
    return -1;
  }

  private drawMark(ctx: Ctx, b: number, fx: Fx, cut: number, kick: number): void {
    const sp = this.sprites;
    if (!sp) return;
    const { mark, stage } = this.L;
    const P = this.markProgress(b);
    if (P.out >= 1 || (P.cres + P.star + P.outer + P.inner + P.pearl) <= 0) return;
    const out = P.out;
    const lean = fx.ptr;
    const lx = clamp((fx.px - stage.cx) / stage.s, -1, 1) * lean;
    const ly = clamp((fx.py - stage.cy) / stage.s, -1, 1) * lean;
    const idle = Math.sin(b * 0.5);
    const depth = (d: number): [number, number] => [(lx * 6 + idle * 1.1) * d, (ly * 4 + Math.cos(b * 0.4) * 0.8) * d];
    const breathe = 1 + 0.006 * Math.sin(b * 1.57) + kick * 0.008;
    const mcx = mark.x + mark.w / 2;
    const mcy = mark.y + mark.h / 2;
    ctx.save();
    ctx.translate(mcx, mcy);
    ctx.scale(breathe, breathe);
    ctx.translate(-mcx, -mcy);
    const g = cut * 0.9 + out * 1.2;
    const alpha = 1 - out * out;
    const chroma = cut * 4 + out * 6;
    // Intro spark: one hairline that the stars grow out of.
    if (b < 2.4) {
      const len = ease.o5(seg(b, 0.1, 1.1)) * mark.h * 0.5;
      const fade = 1 - seg(b, 1.4, 1);
      ctx.strokeStyle = rgba(this.look.ink, 0.85 * fade);
      ctx.lineWidth = 1 / this.L.dpr;
      ctx.beginPath();
      ctx.moveTo(mcx, mcy - len);
      ctx.lineTo(mcx, mcy + len);
      ctx.stroke();
    }
    const [cx0, cy0] = depth(0.4);
    this.layer(ctx, sp.cres, cx0, cy0, { a: alpha, reveal: P.cres, glitch: g, seed: 2, chroma });
    const [ox, oy] = depth(1);
    this.layer(ctx, sp.outer, ox, oy, { a: alpha, reveal: P.outer, up: P.up, glitch: g, seed: 4, chroma });
    const [ix, iy] = depth(1.8);
    this.layer(ctx, sp.inner, ix, iy, { a: alpha, reveal: P.inner, up: P.up, glitch: g, seed: 6, chroma });
    const [sx, sy] = depth(0.7);
    this.layer(ctx, sp.starT, sx, sy, { a: alpha, reveal: P.star, glitch: g, seed: 8, chroma });
    this.layer(ctx, sp.starB, sx, sy, { a: alpha, reveal: P.star, up: true, glitch: g, seed: 10, chroma });
    this.layer(ctx, sp.pearls, sx, sy, { a: alpha * P.pearl, reveal: 1, glitch: g * 0.5, seed: 12 });
    if (!this.look.light && kick > 0.05 && P.star >= 1) {
      ctx.globalCompositeOperation = "lighter";
      this.layer(ctx, sp.starT, sx, sy, { a: kick * 0.35 * alpha });
      this.layer(ctx, sp.starB, sx, sy, { a: kick * 0.35 * alpha });
      ctx.globalCompositeOperation = "source-over";
    }
    // A hard sheen that crosses the stone, clipped to the two bands.
    const sh = this.sheenAt(b);
    if (sh >= 0 && P.outer >= 1 && !this.look.light) {
      ctx.save();
      ctx.translate(mark.x + ox, mark.y + oy);
      ctx.scale(mark.k, mark.k);
      ctx.translate(-MARK.box.x0, -MARK.box.y0);
      const cxl = lerp(280, 980, sh);
      const grad = ctx.createLinearGradient(cxl - 120, 400, cxl + 120, 800);
      grad.addColorStop(0, "rgba(236,233,224,0)");
      grad.addColorStop(0.5, "rgba(236,233,224,.55)");
      grad.addColorStop(1, "rgba(236,233,224,0)");
      ctx.globalCompositeOperation = "lighter";
      ctx.fillStyle = grad;
      ctx.save();
      ctx.clip(this.bandOut, "evenodd");
      ctx.fillRect(280, 380, 700, 440);
      ctx.restore();
      ctx.save();
      ctx.clip(this.bandIn, "evenodd");
      ctx.fillRect(280, 380, 700, 440);
      ctx.restore();
      ctx.restore();
    }
    ctx.restore();
  }

  /* ------------------------------------------------------------------ the levels */

  private poly(ctx: Ctx, h: number, rot: number, ox: number, oy: number, col: string, a: number, lw: number, fill = 0): void {
    const c = Math.cos(rot);
    const s = Math.sin(rot);
    ctx.beginPath();
    TRI.forEach(([x, y], i) => {
      const px = (x * c - y * s) * h + ox;
      const py = (x * s + y * c) * h + oy;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
    const tint = this.tint;
    if (fill > 0 && !tint) {
      ctx.fillStyle = col;
      ctx.globalAlpha = a * fill;
      ctx.fill();
    }
    ctx.globalAlpha = a * (tint ? tint.mul : 1);
    ctx.strokeStyle = tint ? tint.col : col;
    ctx.lineWidth = lw;
    ctx.lineJoin = "miter";
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  private vertex(h: number, rot: number, ox: number, oy: number, i: number): [number, number] {
    const [x, y] = TRI[i]!;
    const c = Math.cos(rot);
    const s = Math.sin(rot);
    return [(x * c - y * s) * h + ox, (x * s + y * c) * h + oy];
  }

  private nearest(h: number, rot: number, ox: number, oy: number, px: number, py: number): [number, number] {
    let best: [number, number] = [0, 0];
    let bd = Infinity;
    for (let i = 0; i < 3; i++) {
      const v = this.vertex(h, rot, ox, oy, i);
      const d = (v[0] - px) ** 2 + (v[1] - py) ** 2;
      if (d < bd) {
        bd = d;
        best = v;
      }
    }
    return best;
  }

  private line(ctx: Ctx, x1: number, y1: number, x2: number, y2: number, col: string, a: number, dash = false): void {
    const tint = this.tint;
    ctx.globalAlpha = a * (tint ? tint.mul : 1);
    ctx.strokeStyle = tint ? tint.col : col;
    ctx.lineWidth = 1 / this.L.dpr;
    if (dash) ctx.setLineDash([2, 3]);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
  }

  private dot(ctx: Ctx, x: number, y: number, r: number, col: string, a: number, halo = 0): void {
    const tint = this.tint;
    if (halo > 0 && !tint) {
      const g = ctx.createRadialGradient(x, y, 0, x, y, halo);
      g.addColorStop(0, col.replace(/[\d.]+\)$/, `${0.35 * a})`));
      g.addColorStop(1, col.replace(/[\d.]+\)$/, "0)"));
      ctx.fillStyle = g;
      ctx.fillRect(x - halo, y - halo, halo * 2, halo * 2);
    }
    ctx.globalAlpha = a * (tint ? tint.mul : 1);
    ctx.fillStyle = tint ? tint.col : col;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  /** The hypergame, in wire. Centred on (0, 0); the caller translates to the stage centre. */
  private wires(ctx: Ctx, b: number, fx: Fx): void {
    const { stage } = this.L;
    const R = stage.r;
    const ink = this.look.ink;
    const bone = rgba(ink, 1);
    const rose = hex(PAL.rose2, 1);
    const ice = hex(PAL.fog, 1);
    const lw = 1 / this.L.dpr;
    const cur = levelAt(b);
    const L = STORY.levels;
    const P = L.map((t) => ease.o5(seg(b, t - 0.1, 1.2)));
    const air = (k: number) => onAir(b, L[k]! - 0.05, 99, 0.3, 11 + k);
    const rr = [0.6, 0.733, 0.866, 1].map((f) => f * R);
    const H0 = R * 0.74;
    const lean = fx.ptr;
    const gapTo = Math.atan2(fx.py - stage.cy, fx.px - stage.cx);

    // Orbits of belief. Each ring is opened, and the opening turns toward a touch.
    for (let k = 0; k < 4; k++) {
      if (P[k]! <= 0) continue;
      const on = k === cur;
      const gap = 0.5;
      const rot = -Math.PI / 2 + k * 0.9 + b * 0.01 * (k % 2 ? -1 : 1);
      const turn = lean > 0 ? rot + (gapTo - rot) * 0.12 * lean : rot;
      ctx.globalAlpha = (on ? 0.95 : 0.34) * air(k) * (this.tint ? this.tint.mul : 1);
      ctx.strokeStyle = this.tint ? this.tint.col : on ? rose : bone;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.arc(0, 0, rr[k]!, turn + gap / 2, turn + gap / 2 + (TAU - gap) * P[k]!);
      ctx.stroke();
      ctx.globalAlpha = 1;
      if (!this.tint) {
        // Level tag on the ring, set small and flat.
        const ta = -0.78;
        ctx.font = FACE.m(7.5);
        ctx.fillStyle = on ? rose : bone;
        ctx.globalAlpha = (on ? 0.95 : 0.4) * P[k]! * air(k);
        ctx.fillText(LEVELS[k]!.tag, Math.cos(ta) * rr[k]! + 3, Math.sin(ta) * rr[k]! - 3);
        ctx.globalAlpha = 1;
      }
    }

    // L0: one triangle, shared reality. Everyone sees exactly this.
    const wob = Math.sin(b * 0.6) * 0.02;
    this.poly(ctx, H0, wob, 0, 0, bone, 0.95, lw * 1.3, 0.045);
    this.dot(ctx, 0, 0, 1.6, bone, 0.7);
    const n0 = -1.15 + b * 0.2;
    const p0x = Math.cos(n0) * rr[0]!;
    const p0y = Math.sin(n0) * rr[0]!;
    const v0 = this.nearest(H0, wob, 0, 0, p0x, p0y);
    this.line(ctx, p0x, p0y, v0[0], v0[1], bone, 0.4, true);
    this.dot(ctx, p0x, p0y, 2.5, bone, 1, 7);

    // L1: another player, the same triangle, a few degrees out of register. They do not know.
    if (P[1]! > 0.001) {
      const a1 = air(1);
      const drift = 0.26 * P[1]! + Math.sin(b * 0.55) * 0.025;
      const off = 0; // one centre: the frames differ by a turn, never by a shift
      this.poly(ctx, H0, wob + drift, off, -off * 0.7, ice, 0.85 * a1, lw * 1.2, 0.04);
      const n1 = -2.5 - b * 0.16;
      const p1x = Math.cos(n1) * rr[1]!;
      const p1y = Math.sin(n1) * rr[1]!;
      const v1 = this.nearest(H0, wob + drift, off, -off * 0.7, p1x, p1y);
      this.line(ctx, p1x, p1y, v1[0], v1[1], ice, 0.5 * a1, true);
      this.dot(ctx, p1x, p1y, 2.4, ice, a1, 7);
    }

    // L2: knows the other is misperceiving. A rose triangle nested inside, locked to the other's frame.
    if (P[2]! > 0.001) {
      const a2 = air(2);
      const drift = 0.26 * P[1]! + Math.sin(b * 0.55) * 0.025;
      const h2 = H0 * 0.6 * P[2]!;
      this.poly(ctx, h2, wob + drift, 0, 0, rose, 0.95 * a2, lw * 1.3, 0.08);
      const n2 = 0.7 + b * 0.13;
      const p2x = Math.cos(n2) * rr[2]!;
      const p2y = Math.sin(n2) * rr[2]!;
      const vReal = this.nearest(H0, wob, 0, 0, p2x, p2y);
      const vGhost = this.nearest(H0, wob + drift, 0, 0, p2x, p2y);
      this.line(ctx, p2x, p2y, vReal[0], vReal[1], bone, 0.34 * a2, true);
      this.line(ctx, p2x, p2y, vGhost[0], vGhost[1], ice, 0.34 * a2, true);
      this.dot(ctx, p2x, p2y, 2.6, rose, a2, 8);
    }

    // L3+: and knowing that they know. The nesting never ends, and a ping runs inward through it.
    if (P[3]! > 0.001) {
      const a3 = air(3);
      const ping = ((b * 0.45) % 1) * 7;
      const base = 0.26;
      for (let n = 1; n <= 7; n++) {
        const reveal = clamp(P[3]! * 8 - n * 0.9);
        if (reveal <= 0) continue;
        const h = H0 * 0.6 * Math.pow(0.74, n) * reveal;
        const rot = wob + base * (n % 2 ? -1 : 1) * (1 - n / 9) * 1.2;
        const boost = Math.exp(-((n - ping) ** 2) / 0.7);
        const al = (0.85 - n * 0.075 + boost * 0.7) * a3;
        this.poly(ctx, h, rot, 0, 0, n % 2 ? rose : bone, clamp(al), lw * (1 + boost * 0.8), 0.04);
      }
      const n3 = -0.2 - b * 0.11;
      const p3x = Math.cos(n3) * rr[3]!;
      const p3y = Math.sin(n3) * rr[3]!;
      this.line(ctx, p3x, p3y, 0, 0, rose, 0.28 * a3, true);
      this.dot(ctx, p3x, p3y, 2.8, rose, a3, 9);
    }
  }

  private drawLevels(ctx: Ctx, b: number, fx: Fx, cut: number): void {
    if (b < STORY.levels[0] - 0.02 || b >= STORY.meta + 0.1) return;
    const { stage } = this.L;
    const collapse = ease.io3(seg(b, STORY.meta - 1.0, 1.0));
    const alpha = 1 - ease.o3(seg(b, STORY.meta - 0.5, 0.5));
    if (alpha <= 0.01) return;
    ctx.save();
    ctx.translate(stage.cx, stage.cy);
    const k = 1 - collapse * 0.9;
    ctx.scale(k, k);
    ctx.rotate(collapse * 1.4);
    ctx.globalAlpha = alpha;
    this.tint = null;
    this.wires(ctx, b, fx);
    if (cut > 0.12) {
      const sh = cut * 5;
      ctx.globalCompositeOperation = this.look.light ? "multiply" : "lighter";
      this.tint = { col: PAL.fog, mul: 0.5 * cut };
      ctx.save();
      ctx.translate(-sh, 0);
      this.wires(ctx, b, fx);
      ctx.restore();
      this.tint = { col: PAL.rose, mul: 0.55 * cut };
      ctx.save();
      ctx.translate(sh, 0);
      this.wires(ctx, b, fx);
      ctx.restore();
      this.tint = null;
      ctx.globalCompositeOperation = "source-over";
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  /* ------------------------------------------------------------------ chapters */

  /**
   * The text side of a chapter: a small rose tag, two stacked display words, one line of idea. Returns the baseline below
   * the idea (for rows a chapter adds), or -1 when the chapter is not on screen.
   */
  private chapterText(ctx: Ctx, b: number, cut: number, o: { from: number; to: number; tag: string; w1: string; w2: string; idea: string; seed: number; extra?: number }): number {
    if (b < o.from || b >= o.to) return -1;
    const { col, top, fh } = this.L;
    const ink = this.look.ink;
    const out = clamp((o.to - 0.1 - b) / 0.5);
    const air = out >= 1 ? 1 : hash(Math.floor(b * 40) + o.seed) < out ? 1 : 0.1;
    const fit = (word: string) => Math.min(46, (col.w * 0.98) / (this.textWidth(this.ctx, "d", 100, word) / 100));
    const size = Math.floor(Math.min(fit(o.w1), fit(o.w2)));
    const lh = size * 0.88;
    const lines = this.wrap(ctx, "s", 12, o.idea, col.w);
    const blockH = 10 + lh * 2 + 18 + lines.length * 17 + (o.extra ?? 0);
    let y = top + (fh - blockH) / 2 + 8;
    this.text(ctx, { s: o.tag, x: col.x, y, face: "m", size: 8, col: hex(PAL.rose2, 1), a: air, track: 1.2, p: seg(b, o.from, 0.5), fx: "type", id: "ch-tag" });
    y += 6 + size * 0.75;
    this.text(ctx, { s: o.w1, x: col.x - 1, y, face: "d", size, col: rgba(ink, 0.96), a: air, p: seg(b, o.from + 0.3, 1.1), fx: "slam", cut, seed: o.seed, id: "ch-1" });
    y += lh;
    this.text(ctx, { s: o.w2, x: col.x - 1, y, face: "d", size, col: rgba(ink, 0.96), a: air, p: seg(b, o.from + 0.6, 1.1), fx: "slam", cut, seed: o.seed + 1, id: "ch-2" });
    y += 24;
    const ip = seg(b, o.from + 1.4, 1.4);
    for (const ln of lines) {
      this.text(ctx, { s: ln, x: col.x, y, face: "s", size: 12, col: rgba(ink, 0.7), a: air, p: ip, fx: "type", cut: cut * 0.5, seed: o.seed + 2, id: "ch-i" });
      y += 17;
    }
    return y;
  }

  private hyperBlock(ctx: Ctx, b: number, cut: number): void {
    this.chapterText(ctx, b, cut, { from: STORY.hyper, to: STORY.levels[0], tag: "HYPERGAME THEORY", w1: "Hyper", w2: "games", idea: "Everyone plays their own version of the game, and frames sit inside frames.", seed: 80 });
  }

  private metaBlock(ctx: Ctx, b: number, cut: number): void {
    const rows = [
      ["if you play X", "I play Y"],
      ["if you play Y", "I play X"],
      ["if you play Z", "I play Y"],
    ] as const;
    const y0 = this.chapterText(ctx, b, cut, { from: STORY.meta, to: STORY.synth, tag: "METAGAME THEORY", w1: "Meta", w2: "games", idea: "A game about the game: you commit to a rule, and the reply follows it.", seed: 90, extra: rows.length * 15 + 8 });
    if (y0 < 0) return;
    const { col } = this.L;
    const ink = this.look.ink;
    const out = clamp((STORY.synth - 0.1 - b) / 0.5);
    const air = out >= 1 ? 1 : hash(Math.floor(b * 40) + 95) < out ? 1 : 0.1;
    const act = b > STORY.meta + 4 ? Math.floor((b - STORY.meta - 4) / 1.6) % rows.length : -1;
    rows.forEach(([l, r], k) => {
      const p = seg(b, STORY.meta + 3.4 + k * 0.5, 0.8);
      if (p <= 0) return;
      const y = y0 + 8 + k * 15;
      const on = k === act;
      const colr = on ? hex(PAL.rose2, 1) : rgba(ink, 0.62);
      const wl = this.text(ctx, { s: l, x: col.x, y, face: "m", size: 8.5, col: colr, a: air, p, fx: "type", id: "mt-l" });
      // the arrow is drawn, not typed
      const ax = col.x + wl + 5;
      ctx.save();
      ctx.globalAlpha = air * p * (on ? 1 : 0.6);
      ctx.strokeStyle = on ? hex(PAL.rose2, 1) : rgba(ink, 0.8);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(ax, y - 3);
      ctx.lineTo(ax + 11, y - 3);
      ctx.moveTo(ax + 8, y - 5.6);
      ctx.lineTo(ax + 11, y - 3);
      ctx.lineTo(ax + 8, y - 0.4);
      ctx.stroke();
      ctx.restore();
      this.text(ctx, { s: r, x: ax + 17, y, face: "m", size: 8.5, col: colr, a: air, p, fx: "type", id: "mt-r" });
    });
  }

  /** Draw `fn` once, and again as two colour-split ghosts while a cut is tearing the picture. */
  private split(ctx: Ctx, cut: number, fn: () => void): void {
    this.tint = null;
    fn();
    if (cut > 0.12) {
      const sh = cut * 5;
      ctx.globalCompositeOperation = this.look.light ? "multiply" : "lighter";
      this.tint = { col: PAL.fog, mul: 0.5 * cut };
      ctx.save();
      ctx.translate(-sh, 0);
      fn();
      ctx.restore();
      this.tint = { col: PAL.rose, mul: 0.55 * cut };
      ctx.save();
      ctx.translate(sh, 0);
      fn();
      ctx.restore();
      this.tint = null;
      ctx.globalCompositeOperation = "source-over";
    }
  }

  /**
   * HYPERGAMES. Frames nested inside frames, one more every half beat, every one around the same centre, so the dot in
   * the middle is the centre of all of them. Each beat one frame is lit. Move your finger across the picture and the
   * frames twist after it, each a little more than the one outside, like a spiral staircase. Press and the nest rings.
   */
  private drawHyper(ctx: Ctx, b: number, fx: Fx, cut: number): void {
    const a0 = STORY.hyper;
    const a1 = STORY.levels[0];
    if (b < a0 - 0.02 || b >= a1 + 0.3) return;
    const air = onAir(b, a0 - 0.05, a1 + 0.3, 0.3, 31);
    if (air <= 0) return;
    const { stage } = this.L;
    const R = stage.r;
    const ink = this.look.ink;
    const bone = rgba(ink, 1);
    const rose = hex(PAL.rose2, 1);
    const ice = hex(PAL.fog, 1);
    const lw = 1 / this.L.dpr;
    const lb = b - a0;
    const n = 8;
    const H0 = R * 1.12;
    const cur = Math.floor(lb) % n;
    const twist = fx.ptr * clamp((fx.px - stage.cx) / stage.s, -1, 1) * 0.55;
    const kick = kickEnv(b);
    ctx.save();
    ctx.translate(stage.cx, stage.cy);
    ctx.globalAlpha = air;
    this.split(ctx, cut, () => {
      // the ring the frames live in, drawn in as the chapter opens
      ctx.globalAlpha = 0.3 * air * (this.tint ? this.tint.mul : 1);
      ctx.strokeStyle = this.tint ? this.tint.col : bone;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.arc(0, 0, R * 0.98, -Math.PI / 2, -Math.PI / 2 + TAU * ease.o5(seg(lb, 0, 1.6)));
      ctx.stroke();
      ctx.globalAlpha = 1;
      this.dot(ctx, 0, -R * 0.98, 2, bone, 0.9 * seg(lb, 0.2, 0.6) * air);
      this.dot(ctx, 0, R * 0.98, 2, bone, 0.9 * seg(lb, 0.2, 0.6) * air);
      for (let k = 0; k < n; k++) {
        const u = ease.o5(seg(lb, 0.3 + k * 0.5, 0.9));
        if (u <= 0) continue;
        const h = H0 * Math.pow(0.76, k) * u * (1 + 0.04 * kick * (1 - k / n));
        const rot = Math.sin(b * 0.5 + k) * 0.035 + twist * k * 0.16;
        const lit = k === cur;
        const a = (k === 0 ? 0.95 : 0.85 - k * 0.07) * air;
        this.poly(ctx, h, rot, 0, 0, lit ? rose : k % 2 ? ice : bone, a, lw * (k === 0 ? 1.5 : 1.1) * (1 + fx.hold * 0.9 * (1 - k / n)), 0.03);
        if (lit) {
          for (let v = 0; v < 3; v++) {
            const [vx, vy] = this.vertex(h, rot, 0, 0, v);
            this.line(ctx, 0, 0, vx, vy, rose, 0.28 * air, true);
            this.dot(ctx, vx, vy, 2, rose, air, 6);
          }
        }
      }
      this.dot(ctx, 0, 0, 1.8 + 1.4 * kick, rose, clamp(lb - 1.2) * air, 9);
    });
    // a pressed finger sends a ring out through the nest
    if (fx.hold > 0.05) {
      ctx.globalAlpha = 0.4 * fx.hold * air;
      ctx.strokeStyle = rose;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.arc(0, 0, R * (0.2 + 0.8 * ((b * 0.9) % 1)), 0, TAU);
      ctx.stroke();
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  /**
   * METAGAMES. A game whose cells are themselves games: a grid inside a grid inside a grid. Cells light on the beat, each
   * one a rule the other player could answer with. Put a finger on a cell and it names its reply, the cell across the
   * board, joined to it by a dotted line: if you play there, I play there.
   */
  private drawMeta(ctx: Ctx, b: number, fx: Fx, cut: number): void {
    const a0 = STORY.meta;
    const a1 = STORY.synth;
    if (b < a0 - 0.02 || b >= a1 + 0.3) return;
    const air = onAir(b, a0 - 0.05, a1 + 0.3, 0.3, 41);
    if (air <= 0) return;
    const { stage } = this.L;
    const ink = this.look.ink;
    const bone = rgba(ink, 1);
    const rose = hex(PAL.rose2, 1);
    const S = stage.s * 0.8;
    const x0 = stage.cx - S / 2;
    const y0 = stage.cy - S / 2 - 6;
    const cs = S / 8;
    const lb = b - a0;
    this.split(ctx, cut, () => {
      const rec = (x: number, y: number, sz: number, d: number, id: number): void => {
        const u = ease.o5(seg(lb, d * 0.9 + (id % 4) * 0.06, 0.8));
        if (u <= 0) return;
        const h = sz / 2;
        const a = (0.55 - d * 0.12) * u * air;
        this.line(ctx, x + h, y + (sz * (1 - u)) / 2, x + h, y + sz - (sz * (1 - u)) / 2, bone, a);
        this.line(ctx, x + (sz * (1 - u)) / 2, y + h, x + sz - (sz * (1 - u)) / 2, y + h, bone, a);
        if (d < 2) for (let q = 0; q < 4; q++) rec(x + (q % 2) * h, y + Math.floor(q / 2) * h, h, d + 1, id * 4 + q + 1);
      };
      rec(x0, y0, S, 0, 1);
      // corner brackets
      const e = seg(lb, 0, 1) * air;
      for (const [cx, cy, sx, sy] of [[x0, y0, 1, 1], [x0 + S, y0, -1, 1], [x0, y0 + S, 1, -1], [x0 + S, y0 + S, -1, -1]] as const) {
        this.line(ctx, cx, cy, cx + sx * 12, cy, bone, 0.7 * e);
        this.line(ctx, cx, cy, cx, cy + sy * 12, bone, 0.7 * e);
      }
    });
    if (!this.tint) {
      // rules lit on the beat: the reply a player could commit to
      const bt = Math.floor(lb);
      if (lb > 2.5) {
        for (let k = 0; k < 6; k++) {
          const id = bt * 7 + k * 13;
          const gx = Math.floor(hash(id) * 8);
          const gy = Math.floor(hash(id + 3) * 8);
          ctx.globalAlpha = (k === 0 ? 0.3 : 0.12) * (1 - k * 0.1) * (0.5 + 0.5 * (1 - (lb % 1))) * air;
          ctx.fillStyle = k === 0 ? rose : bone;
          ctx.fillRect(x0 + gx * cs + 1, y0 + gy * cs + 1, cs - 2, cs - 2);
        }
        ctx.globalAlpha = 1;
      }
      // the touched cell and its reply
      if (fx.ptr > 0.3) {
        const gx = Math.floor((fx.px - x0) / cs);
        const gy = Math.floor((fx.py - y0) / cs);
        if (gx >= 0 && gx < 8 && gy >= 0 && gy < 8) {
          const rx = 7 - gx;
          const ry = 7 - gy;
          ctx.globalAlpha = 0.4 * fx.ptr * air;
          ctx.fillStyle = rose;
          ctx.fillRect(x0 + gx * cs + 1, y0 + gy * cs + 1, cs - 2, cs - 2);
          ctx.globalAlpha = 0.9 * fx.ptr * air;
          ctx.strokeStyle = rose;
          ctx.lineWidth = 1;
          ctx.strokeRect(x0 + rx * cs + 1.5, y0 + ry * cs + 1.5, cs - 3, cs - 3);
          ctx.globalAlpha = 1;
          this.line(ctx, x0 + (gx + 0.5) * cs, y0 + (gy + 0.5) * cs, x0 + (rx + 0.5) * cs, y0 + (ry + 0.5) * cs, rose, 0.6 * fx.ptr * air, true);
        }
      }
      ctx.save();
      ctx.font = FACE.m(7);
      ctx.textAlign = "center";
      ctx.fillStyle = rose;
      ctx.globalAlpha = seg(lb, 3, 0.6) * air;
      ctx.fillText("A GAME ABOUT THE GAME", stage.cx, y0 + S + 14);
      ctx.restore();
    }
  }

  /**
   * SYNTHETIC THEORIES. Six theories orbit, one lit on every beat. Touch near one and it tells you its name and leans
   * toward you. Then they converge on one point (the light at the centre), and the mark is built out of it.
   */
  private drawFusion(ctx: Ctx, b: number, fx: Fx, cut: number): void {
    const a0 = STORY.synth;
    const B = STORY.build;
    const { stage } = this.L;
    // the point they land on: a bloom of rose light, around the moment the mark starts to build
    if (b >= B - 0.8 && b < B + 2.4) {
      const f = Math.exp(-Math.max(0, b - B) * 4.5) * seg(b, B - 0.8, 0.8);
      if (f > 0.01) {
        const g = ctx.createRadialGradient(stage.cx, stage.cy, 0, stage.cx, stage.cy, stage.r * 0.7);
        g.addColorStop(0, hex(PAL.rose2, 0.55 * f));
        g.addColorStop(0.35, hex(PAL.rose, 0.22 * f));
        g.addColorStop(1, hex(PAL.rose, 0));
        ctx.fillStyle = g;
        ctx.fillRect(stage.cx - stage.r, stage.cy - stage.r, stage.r * 2, stage.r * 2);
      }
    }
    if (b < a0 - 0.02 || b >= B + 0.9) return;
    const air = onAir(b, a0 - 0.05, B + 0.9, 0.3, 51) * (1 - ease.o3(seg(b, B, 0.9)));
    if (air <= 0) return;
    const R = stage.r;
    const ink = this.look.ink;
    const bone = rgba(ink, 1);
    const rose = hex(PAL.rose2, 1);
    const lw = 1 / this.L.dpr;
    const lb = b - a0;
    const conv = ease.io3(seg(b, B - 2.5, 2.5));
    const names = ["level-k", "bayesian", "chicken", "dictator", "hypergame", "signaling"];
    const lit = b < B - 2.5 ? Math.floor(Math.max(0, lb - 0.2)) % 6 : -1;
    const lx = fx.px - stage.cx;
    const ly = fx.py - stage.cy;
    ctx.save();
    ctx.translate(stage.cx, stage.cy);
    ctx.globalAlpha = air;
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, R * 0.9);
    glow.addColorStop(0, hex(PAL.rose, (0.1 + 0.2 * conv) * air));
    glow.addColorStop(1, hex(PAL.rose, 0));
    ctx.fillStyle = glow;
    ctx.fillRect(-R, -R, R * 2, R * 2);
    let near = -1;
    let nd = 30;
    const pos: [number, number][] = [];
    for (let k = 0; k < 6; k++) {
      const a = -Math.PI / 2 + (k * Math.PI) / 3 + b * BEAT * 0.08 * (1 - conv);
      const r = R * 0.84 * (1 - conv * 0.8);
      let x = Math.cos(a) * r;
      let y = Math.sin(a) * r;
      x += (lx - x) * 0.07 * fx.ptr * (1 - conv);
      y += (ly - y) * 0.07 * fx.ptr * (1 - conv);
      pos.push([x, y]);
      if (fx.ptr > 0.3 && conv < 0.5) {
        const d = Math.hypot(lx - x, ly - y);
        if (d < nd) {
          nd = d;
          near = k;
        }
      }
    }
    this.split(ctx, cut, () => {
      ctx.globalAlpha = 0.16 * air * (this.tint ? this.tint.mul : 1);
      ctx.strokeStyle = this.tint ? this.tint.col : bone;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.arc(0, 0, R * 0.98, 0, TAU);
      ctx.moveTo(R * 0.55, 0);
      ctx.arc(0, 0, R * 0.55, 0, TAU);
      ctx.stroke();
      ctx.globalAlpha = 1;
      for (let k = 0; k < 6; k++) {
        const u = ease.o5(seg(lb, k * 0.5 + 0.2, 0.7));
        if (u <= 0) continue;
        const [x, y] = pos[k]!;
        const on = k === lit || k === near;
        this.line(ctx, 0, 0, x * u, y * u, on ? rose : bone, (on ? 0.9 : 0.3) * air);
        if (u > 0.6) {
          this.dot(ctx, x, y, on ? 5 : 3.4, on ? rose : bone, 0.95 * air, on ? 9 : 0);
          if (k === lit) {
            const f = (lb - 0.2) % 1;
            ctx.globalAlpha = 0.5 * (1 - f) * air * (this.tint ? this.tint.mul : 1);
            ctx.strokeStyle = this.tint ? this.tint.col : rose;
            ctx.beginPath();
            ctx.arc(x, y, 9 + 26 * f, 0, TAU);
            ctx.stroke();
            ctx.globalAlpha = 1;
          }
        }
      }
      // the synthesis taking shape in the middle
      const sc = lerp(0.6, 1, conv);
      this.poly(ctx, R * 0.46 * sc * (1 + 0.06 * kickEnv(b)), 0, 0, 0, rose, (0.35 + 0.65 * conv) * air, lw * 1.4, 0.05);
      this.poly(ctx, R * 0.28 * sc, 0, 0, 0, bone, conv * air, lw, 0);
    });
    // the name of the theory under your finger
    if (near >= 0 && !this.tint) {
      const [x, y] = pos[near]!;
      ctx.font = FACE.m(8);
      ctx.fillStyle = rose;
      ctx.globalAlpha = air * fx.ptr;
      ctx.textAlign = x >= 0 ? "left" : "right";
      ctx.textBaseline = "middle";
      ctx.fillText(names[near]!, x + (x >= 0 ? 9 : -9), y);
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  /* ------------------------------------------------------------------ frame */

  render(ctx: Ctx, b: number, fx: Fx, extraCut = 0, extraKick = 0): void {
    const { w, h } = this.L;
    if (w === 0) return;
    this.ctx = ctx;
    this.b = b;
    this.rects = [];
    const cut = Math.min(1, cutEnv(b) + extraCut);
    const kick = Math.min(1, kickEnv(b) + extraKick);
    ctx.save();
    ctx.setTransform(this.L.dpr, 0, 0, this.L.dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    this.hud(ctx, b, b < STORY.loopTo ? seg(b, 2, 1.5) : 1);
    this.titleBlock(ctx, b, cut);
    this.hyperBlock(ctx, b, cut);
    this.levelsBlock(ctx, b, cut);
    this.metaBlock(ctx, b, cut);
    this.synthBlock(ctx, b, cut);
    this.drawHyper(ctx, b, fx, cut);
    this.drawLevels(ctx, b, fx, cut);
    this.drawMeta(ctx, b, fx, cut);
    this.drawFusion(ctx, b, fx, cut);
    this.drawMark(ctx, b, fx, cut, kick);
    ctx.restore();
  }

  /**
   * Safe-space audit: text against text, text against the art it must not touch, text against the
   * margins. Returns human readable problems (empty when clean). Used by tools/verify-hero.mjs.
   */
  audit(): string[] {
    const out: string[] = [];
    const { w, m, stage, mark } = this.L;
    const sc = sceneAt(this.b);
    const art =
      sc === "title"
        ? { x: mark.x, y: mark.y, w: mark.w, h: mark.h }
        : { x: stage.x, y: stage.y, w: stage.s, h: stage.s };
    const R = this.rects.filter((r) => !r.id.startsWith("hud"));
    const hit = (a: Rect | typeof art, c: Rect | typeof art, pad = 0): boolean => a.x < c.x + c.w + pad && a.x + a.w + pad > c.x && a.y < c.y + c.h + pad && a.y + a.h + pad > c.y;
    for (let i = 0; i < R.length; i++) {
      const r = R[i]!;
      if (r.x < m - 2 || r.x + r.w > w - m + 2) out.push(`${r.id}: outside margins`);
      if (hit(r, art, 4)) out.push(`${r.id}: touches art`);
      for (let j = i + 1; j < R.length; j++) {
        const q = R[j]!;
        // Stacked display lines (name-1 / name-2) interlock on purpose.
        if (r.id.split("-")[0] !== q.id.split("-")[0] && hit(r, q, -1)) out.push(`${r.id} / ${q.id}: overlap`);
      }
    }
    for (const r of this.rects) if (r.id.startsWith("hud") && (r.x < m - 2 || r.x + r.w > w - m + 2)) out.push(`${r.id}: outside margins`);
    return out;
  }

  get layout(): Readonly<Layout> {
    return this.L;
  }
}
