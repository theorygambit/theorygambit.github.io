import { Palette } from "../core/Palette";
import { clamp, ease, hash, TAU } from "../ui/hero/clock";

/**
 * The host, drawn the way the promo's "Feel" slide draws a face: a field of dots whose size follows the light, split
 * into red / green / blue layers that drift apart on the kick, revealed and removed in sliced bands, and shifted to the
 * next portrait through a glitch. The tone maps in public/portraits/ are cut-outs (see tools/make-portraits.mjs); the
 * picture itself is never shown, only the dots.
 *
 * One engine owns one canvas. It does nothing while off screen or while the tab is hidden.
 */
export type PortraitCrop = "bust" | "face" | "wide";

/**
 * A placement that can have pictures made exactly for its frame (see docs/PORTRAITS.md for the sizes). When
 * public/portraits/manifest.json lists pictures for a frame, they are shown whole, fitted to the frame, and the crop
 * option is ignored. Without them the placement falls back to a crop of the general portraits.
 */
export type PortraitFrame = "opening" | "finale";

export interface PortraitOptions {
  /** How much of the portrait is framed. */
  crop: PortraitCrop;
  /** Which portrait to start on. Different placements use different seeds so the site never repeats itself. */
  seed: number;
  /** Milliseconds between automatic shifts. 0 turns them off. */
  every: number;
  /** The placement. Pictures made for it are preferred over a crop of the general ones. */
  frame?: PortraitFrame;
}

const BASE = (import.meta.env.BASE_URL ?? "/").replace(/\/+$/, "");
const BANDS = 26;
const BEAT = 0.441; // 136 BPM, the promo's clock
const CROPS: Record<PortraitCrop, { y: number; h: number }> = { bust: { y: 0, h: 1 }, face: { y: 0.0, h: 0.36 }, wide: { y: 0.01, h: 0.3 } };

interface Plate {
  w: number;
  h: number;
  /** The dots, one canvas per colour channel; drawn with "lighter" they add back to the ink colour. */
  ch: [HTMLCanvasElement, HTMLCanvasElement, HTMLCanvasElement] | null;
  flat: HTMLCanvasElement;
}

interface Shift {
  from: number;
  to: number;
  at: number;
}

const tones = new Map<string, Promise<HTMLImageElement>>();
const focusOf = new Map<string, number>();
interface Manifest {
  portraits?: string[];
  /** Pictures made for one placement, by frame name. File names are relative to public/portraits/frames/<frame>/. */
  frames?: Partial<Record<PortraitFrame, string[]>>;
  focus?: Record<string, number>;
}

let manifest: Promise<Manifest> | null = null;

/**
 * The tone maps for a placement. `fill` is true when they were made for that frame, so they are shown whole.
 * Empty when none have been generated yet.
 */
export function loadPortraits(frame?: PortraitFrame): Promise<{ srcs: string[]; fill: boolean }> {
  manifest ??= fetch(`${BASE}/portraits/manifest.json`)
    .then((r) => (r.ok ? (r.json() as Promise<Manifest>) : ({} as Manifest)))
    .catch(() => ({}) as Manifest);
  return manifest.then((j) => {
    const own = frame ? (j.frames?.[frame] ?? []) : [];
    const fill = own.length > 0;
    const names = fill ? own : (j.portraits ?? []);
    const dir = fill ? `frames/${frame}/` : "";
    const srcs = names.map((n) => {
      const src = `${BASE}/portraits/${dir}${n.replace(/^\/+/, "")}`;
      const f = j.focus?.[`${dir}${n}`];
      if (typeof f === "number") focusOf.set(src, f);
      return src;
    });
    return { srcs, fill };
  });
}

function loadTone(src: string): Promise<HTMLImageElement> {
  let p = tones.get(src);
  if (!p) {
    p = new Promise((res, rej) => {
      const img = new Image();
      img.decoding = "async";
      img.onload = () => res(img);
      img.onerror = () => rej(new Error(`portrait failed: ${src}`));
      img.src = src;
    });
    tones.set(src, p);
  }
  return p;
}

const canvasOf = (w: number, h: number): HTMLCanvasElement => {
  const c = document.createElement("canvas");
  c.width = Math.max(1, w);
  c.height = Math.max(1, h);
  return c;
};

export class PortraitEngine {
  private readonly ctx: CanvasRenderingContext2D;
  private srcs: string[] = [];
  /** The pictures were made for this frame: show them whole. */
  private fill = false;
  private imgs: (HTMLImageElement | null)[] = [];
  private plates = new Map<number, Plate>();
  private cur = 0;
  private shift: Shift | null = null;
  private seen = false;
  private onScreen = false;
  private born = 0;
  private lastShift = 0;
  private lastFrame = 0;
  private glitchAt = 0;
  private raf = 0;
  private dead = false;
  private px = 0;
  private py = 0;
  private tx = 0;
  private ty = 0;
  private cssW = 0;
  private cssH = 0;
  private dpr = 1;
  private light = false;
  private readonly calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  private readonly io: IntersectionObserver;
  private readonly ro: ResizeObserver;
  private readonly offPalette: () => void;

  private readonly cv: HTMLCanvasElement;
  private readonly opt: PortraitOptions;

  constructor(cv: HTMLCanvasElement, opt: PortraitOptions) {
    this.cv = cv;
    this.opt = opt;
    this.ctx = cv.getContext("2d")!;
    this.io = new IntersectionObserver(
      (es) => {
        const was = this.onScreen;
        this.onScreen = es.some((e) => e.isIntersecting);
        if (this.onScreen && !was) this.wake();
      },
      { rootMargin: "80px" },
    );
    this.io.observe(cv);
    this.ro = new ResizeObserver(() => this.layout());
    this.ro.observe(cv);
    this.offPalette = Palette.bus.on("change", () => {
      this.plates.clear();
      this.wake();
    });
    window.addEventListener("pointermove", this.onMove, { passive: true });
    document.addEventListener("visibilitychange", this.onVisible);
    void loadPortraits(this.opt.frame).then(({ srcs: list, fill }) => {
      if (this.dead) return;
      this.srcs = list;
      this.fill = fill;
      this.imgs = list.map(() => null);
      if (!list.length) return;
      this.cur = Math.abs(this.opt.seed) % list.length;
      void this.need(this.cur).then(() => this.wake());
    });
  }

  destroy(): void {
    this.dead = true;
    cancelAnimationFrame(this.raf);
    this.io.disconnect();
    this.ro.disconnect();
    this.offPalette();
    window.removeEventListener("pointermove", this.onMove);
    document.removeEventListener("visibilitychange", this.onVisible);
  }

  /** Shift to the next portrait now. Used by a tap. */
  next(): void {
    if (this.srcs.length < 2 || this.shift) return;
    const to = (this.cur + 1) % this.srcs.length;
    void this.need(to).then(() => {
      if (this.dead || this.shift) return;
      if (this.calm) {
        this.cur = to;
        this.paintStill();
        return;
      }
      this.shift = { from: this.cur, to, at: performance.now() };
      this.lastShift = performance.now();
      this.wake();
    });
  }

  private readonly onMove = (e: PointerEvent): void => {
    this.tx = (e.clientX / innerWidth - 0.5) * 2;
    this.ty = (e.clientY / innerHeight - 0.5) * 2;
  };

  private readonly onVisible = (): void => {
    if (document.visibilityState === "visible") this.wake();
  };

  private async need(i: number): Promise<void> {
    if (this.imgs[i]) return;
    try {
      this.imgs[i] = await loadTone(this.srcs[i]!);
    } catch {
      this.imgs[i] = null;
    }
  }

  private layout(): void {
    const box = this.cv.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (!box.width || !box.height) return;
    if (Math.abs(box.width - this.cssW) < 1 && Math.abs(box.height - this.cssH) < 1 && dpr === this.dpr) return;
    this.cssW = box.width;
    this.cssH = box.height;
    this.dpr = dpr;
    this.cv.width = Math.round(box.width * dpr);
    this.cv.height = Math.round(box.height * dpr);
    this.plates.clear();
    this.wake();
  }

  private wake(): void {
    if (this.dead || this.raf) return;
    if (!this.cssW) this.layout();
    if (!this.cssW || !this.imgs[this.cur]) return;
    if (this.calm) {
      this.paintStill();
      return;
    }
    if (!this.onScreen || document.visibilityState !== "visible") return;
    if (!this.seen) {
      this.seen = true;
      this.born = performance.now();
      this.lastShift = this.born;
      this.glitchAt = this.born + 2600 + hash(this.opt.seed + 3) * 2400;
    }
    this.raf = requestAnimationFrame(this.frame);
  }

  private paintStill(): void {
    if (!this.cssW) return;
    const p = this.plate(this.cur);
    this.ctx.clearRect(0, 0, this.cv.width, this.cv.height);
    if (p) this.draw(p, { reveal: 1, g: 0, rgb: 0, alpha: 1, seed: 1, sc: 1, dx: 0, dy: 0 });
  }

  /* ---- plates: the dots, drawn once per portrait and size ------------------------------------------------ */

  private plate(i: number): Plate | null {
    const hit = this.plates.get(i);
    if (hit) return hit;
    const img = this.imgs[i];
    if (!img || !this.cssW) return null;
    const W = this.cv.width;
    const H = this.cv.height;
    const c = Palette.colors;
    this.light = document.documentElement.dataset.theme === "light";
    const cell = clamp(this.cssW / 84, 3.6, 6.5) * this.dpr;
    const cols = Math.ceil(W / cell);
    const rows = Math.ceil(H / cell);

    // frame the tone map inside the canvas: fit the width, hang from the top, crop to the chosen part
    const crop = this.fill ? CROPS.bust : CROPS[this.opt.crop];
    const sy = img.height * crop.y;
    const sh = img.height * crop.h;
    const boxAr = cols / rows;
    // the crop is a band of the picture; the box decides its width, centred on the head when we know where it is
    let h2 = sh;
    let sw = h2 * boxAr;
    let sx = 0;
    if (sw >= img.width) {
      sw = img.width;
      h2 = sw / boxAr;
    } else {
      const fx = (focusOf.get(this.srcs[i]!) ?? 0.5) * img.width;
      sx = clamp(fx - sw / 2, 0, img.width - sw);
    }
    const grid = canvasOf(cols, rows);
    const gc = grid.getContext("2d", { willReadFrequently: true })!;
    gc.imageSmoothingEnabled = true;
    gc.imageSmoothingQuality = "high";
    gc.drawImage(img, sx, sy, sw, h2, 0, 0, cols, rows);
    const px = gc.getImageData(0, 0, cols, rows).data;

    const flat = canvasOf(W, H);
    const fc = flat.getContext("2d")!;
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const o = (y * cols + x) * 4;
        const a = px[o + 3]! / 255;
        if (a < 0.1) continue;
        const t = px[o]! / 255;
        // on a dark page the light parts are the dots; on a light page the dark parts are
        const l = (this.light ? 1 - t * 0.92 : t) * a;
        const r = cell * 0.56 * Math.pow(l, 0.95);
        if (r < 0.45 * this.dpr) continue;
        fc.fillStyle = (x * 7 + y * 13) % 47 === 0 && l > 0.5 ? (this.light ? "#a82860" : "#e58aa9") : this.light ? c.ink : "#ece0cf";
        fc.beginPath();
        fc.arc((x + 0.5) * cell + (y % 2 ? cell * 0.25 : -cell * 0.25), (y + 0.5) * cell, r, 0, TAU);
        fc.fill();
      }
    }
    // dissolve into the page at the foot and the sides, as the promo's portraits do
    fc.globalCompositeOperation = "destination-in";
    const vf = fc.createLinearGradient(0, H * 0.55, 0, H * 0.93);
    vf.addColorStop(0, "rgba(0,0,0,1)");
    vf.addColorStop(1, "rgba(0,0,0,0)");
    fc.fillStyle = vf;
    fc.fillRect(0, 0, W, H);
    const hf = fc.createLinearGradient(0, 0, W, 0);
    hf.addColorStop(0, "rgba(0,0,0,0)");
    hf.addColorStop(0.16, "rgba(0,0,0,1)");
    hf.addColorStop(0.88, "rgba(0,0,0,1)");
    hf.addColorStop(1, "rgba(0,0,0,0)");
    fc.fillStyle = hf;
    fc.fillRect(0, 0, W, H);
    fc.globalCompositeOperation = "source-over";

    let ch: Plate["ch"] = null;
    if (!this.light) {
      const mk = (col: string): HTMLCanvasElement => {
        const t = canvasOf(W, H);
        const tc = t.getContext("2d")!;
        tc.drawImage(flat, 0, 0);
        tc.globalCompositeOperation = "multiply";
        tc.fillStyle = col;
        tc.fillRect(0, 0, W, H);
        tc.globalCompositeOperation = "destination-in";
        tc.drawImage(flat, 0, 0);
        return t;
      };
      ch = [mk("#ff0000"), mk("#00ff00"), mk("#0000ff")];
    }
    const p: Plate = { w: W, h: H, ch, flat };
    if (this.plates.size > 2) this.plates.delete(this.plates.keys().next().value!);
    this.plates.set(i, p);
    return p;
  }

  /* ---- drawing ------------------------------------------------------------------------------------------- */

  /**
   * reveal 0..1 wipes the plate in or out as sliced bands, g 0..1 tears the bands sideways, rgb is the colour split in
   * device pixels, sc a zoom about the centre.
   */
  private draw(p: Plate, o: { reveal: number; g: number; rgb: number; alpha: number; seed: number; sc: number; dx: number; dy: number }): void {
    if (o.reveal <= 0) return;
    const ctx = this.ctx;
    const { w, h } = p;
    const bh = h / BANDS;
    const qt = Math.floor(performance.now() / 83);
    ctx.save();
    ctx.globalAlpha = o.alpha;
    ctx.translate(w / 2 + o.dx, h / 2 + o.dy);
    ctx.scale(o.sc, o.sc);
    ctx.translate(-w / 2, -h / 2);
    const split = p.ch && o.rgb > 0.3;
    const layers: [HTMLCanvasElement, number][] = p.ch
      ? split
        ? [
            [p.ch[0], -o.rgb],
            [p.ch[1], 0],
            [p.ch[2], o.rgb],
          ]
        : [
            [p.ch[0], 0],
            [p.ch[1], 0],
            [p.ch[2], 0],
          ]
      : [[p.flat, 0]];
    for (let k = 0; k < BANDS; k++) {
      const fr = clamp(o.reveal * 1.7 - (k / BANDS) * 0.7);
      if (fr <= 0) continue;
      const dir = hash(k * 3.1 + o.seed) > 0.5 ? 1 : -1;
      const jit = o.g > 0 && hash(o.seed * 7 + k * 13 + qt * 31) > 1 - o.g * 1.3 ? (hash(o.seed + k + qt * 17) - 0.5) * o.g * 0.32 * w : 0;
      const vw = w * ease.o5(fr);
      const sx = dir > 0 ? 0 : w - vw;
      const sy = k * bh;
      if (p.ch) ctx.globalCompositeOperation = "lighter";
      for (const [src, dx] of layers) ctx.drawImage(src, sx, sy, vw, bh + 0.6, sx + jit + dx, sy, vw, bh + 0.6);
      if (!p.ch && o.rgb > 0.3) {
        // light theme: a faint second copy stands in for the colour split
        ctx.globalAlpha = o.alpha * 0.35;
        ctx.drawImage(p.flat, sx, sy, vw, bh + 0.6, sx + jit + o.rgb, sy, vw, bh + 0.6);
        ctx.globalAlpha = o.alpha;
      }
    }
    ctx.restore();
  }

  private readonly frame = (): void => {
    this.raf = 0;
    if (this.dead) return;
    const now = performance.now();
    if (!this.onScreen || document.visibilityState !== "visible") return;
    // thirty frames a second is plenty for dots, and kind to phones
    if (now - this.lastFrame < 30) {
      this.raf = requestAnimationFrame(this.frame);
      return;
    }
    const dt = Math.min(0.1, (now - (this.lastFrame || now - 33)) / 1000);
    this.lastFrame = now;
    this.px += (this.tx - this.px) * (1 - Math.exp(-4 * dt));
    this.py += (this.ty - this.py) * (1 - Math.exp(-4 * dt));

    const t = (now - this.born) / 1000;
    const bar = t / (BEAT * 4);
    const ph = bar - Math.floor(bar);
    const kick = Math.exp(-ph * 6); // a pulse on every bar
    const intro = clamp((now - this.born) / 1500);
    const drift = Math.sin(t * 0.6) * 4;

    // a short tear now and then, so the picture feels alive between shifts
    let tear = 0;
    if (now > this.glitchAt) {
      const d = (now - this.glitchAt) / 260;
      if (d < 1) tear = (1 - d) * 0.55;
      else this.glitchAt = now + 3800 + hash(Math.floor(now / 1000)) * 4200;
    }

    if (!this.shift && this.opt.every > 0 && this.srcs.length > 1 && intro >= 1 && now - this.lastShift > this.opt.every) {
      const to = (this.cur + 1) % this.srcs.length;
      this.lastShift = now;
      void this.need(to).then(() => {
        if (this.dead || this.shift) return;
        this.shift = { from: this.cur, to, at: performance.now() };
      });
    }

    this.ctx.clearRect(0, 0, this.cv.width, this.cv.height);
    const d = this.dpr;
    const base = { dx: this.px * 7 * d, dy: this.py * 5 * d + drift * d, sc: 1 + 0.008 * kick };
    let p = this.plate(this.cur);
    if (this.shift) {
      const s = this.shift;
      const u = (now - s.at) / 1100;
      if (u >= 1) {
        this.cur = s.to;
        this.shift = null;
        p = this.plate(this.cur);
      } else {
        // out: the old picture shatters away in bands; in: the new one slams in, still tearing, then settles
        const from = this.plate(s.from);
        const to = this.plate(s.to);
        if (from) this.draw(from, { reveal: 1 - ease.o5(u / 0.5), g: 0.7 * (1 - u), rgb: (3 + 10 * u) * d, alpha: 1, seed: 11, ...base });
        if (to && u > 0.35) {
          const k = (u - 0.35) / 0.65;
          this.draw(to, { reveal: ease.o5(k), g: 0.55 * (1 - k), rgb: (12 * (1 - k) + 1.2 + 3 * kick) * d, alpha: 1, seed: 17, ...base });
        }
        this.raf = requestAnimationFrame(this.frame);
        return;
      }
    }
    if (p) {
      const reveal = ease.o5(clamp((now - this.born) / 1500));
      const arriving = 1 - clamp((now - this.born) / 1500);
      this.draw(p, { reveal, g: tear + 0.5 * arriving, rgb: (1.2 + 3.4 * kick + 9 * tear + 9 * arriving) * d, alpha: 1, seed: 8, ...base });
    }
    this.raf = requestAnimationFrame(this.frame);
  };
}
