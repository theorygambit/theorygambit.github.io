import { Damped } from "./Damped";
import type { Colors } from "./Palette";
import { Type, type Painter } from "./Painter";
import { clamp } from "./math";

/**
 * First-touch coach. When a beat opens and the player has not touched the figure for a moment, a ghost finger
 * shows the gesture the figure wants: a tap, a drag left and right, or a drag up and down. The first real touch
 * dismisses it for that beat. It never draws in the audit pass, and never when the player has already begun.
 */
export type CoachKind = "tap" | "dragH" | "dragV";

export interface CoachSpec {
  kind: CoachKind;
  x: number;
  y: number;
  /** Half the length of a drag, in css px. */
  span: number;
  label: string;
  /** Radius of the shape the ghost sits on, so the label can stay clear of it. */
  r?: number;
  /** Place the ghost exactly where given, with no snapping to a nearby shape. */
  exact?: boolean;
}

const DELAY = 1.3;
const CYCLE = 2.7;

const ease = (t: number): number => t * t * (3 - 2 * t);

export class Coach {
  private idle = 0;
  private live = 0;
  private touched = false;
  private readonly fade = new Damped(0, 0.22);

  reset(): void {
    this.idle = 0;
    this.live = 0;
    this.touched = false;
    this.fade.snap(0);
  }

  touch(): void {
    this.touched = true;
    this.fade.set(0);
  }

  step(dt: number, ready: boolean): void {
    if (this.touched || !ready) this.fade.set(0);
    else {
      this.idle += dt;
      if (this.idle > DELAY) {
        this.fade.set(1);
        this.live += dt;
      }
    }
    this.fade.step(dt);
  }

  get visible(): boolean {
    return this.fade.value > 0.02;
  }

  draw(p: Painter, c: Colors, s: CoachSpec, bounds: { x0: number; x1: number; y0: number; y1: number }): void {
    const avoid = [...p.texts];
    const a = this.fade.value;
    if (a < 0.02) return;
    const u = (this.live % CYCLE) / CYCLE;
    const dragging = s.kind !== "tap";
    let fx = s.x;
    let fy = s.y;
    let press = 0;
    if (dragging) {
      // rest, travel out, rest, travel back
      const k = u < 0.12 ? 0 : u < 0.46 ? ease((u - 0.12) / 0.34) : u < 0.58 ? 1 : u < 0.92 ? 1 - ease((u - 0.58) / 0.34) : 0;
      const d = (k - 0.5) * 2 * s.span;
      if (s.kind === "dragH") fx = s.x + d;
      else fy = s.y + d;
      press = 1;
      const ax = s.kind === "dragH" ? s.span : 0;
      const ay = s.kind === "dragV" ? s.span : 0;
      p.line(s.x - ax, s.y - ay, s.x + ax, s.y + ay, c.ink, 1, 0.35 * a, [3, 5]);
      for (const sign of [-1, 1]) {
        const ex = s.x + sign * ax;
        const ey = s.y + sign * ay;
        const hx = s.kind === "dragH" ? sign * 6 : 0;
        const hy = s.kind === "dragV" ? sign * 6 : 0;
        const px = s.kind === "dragH" ? 0 : 5;
        const py = s.kind === "dragH" ? 5 : 0;
        p.path([[ex - hx + px, ey - hy + py], [ex + hx * 0.4, ey + hy * 0.4], [ex - hx - px, ey - hy - py]], c.ink, 1.25 * 1, 0.55 * a);
      }
    } else {
      press = u > 0.3 && u < 0.5 ? 1 : 0;
      if (u >= 0.3) {
        const r = (u - 0.3) / 0.7;
        p.ring(fx, fy, 14 + 26 * ease(r), c.ink, 1.25, 0.6 * (1 - r) * a);
      }
    }
    // A ground-coloured halo keeps the ghost readable on top of a solid disc as well as on bare ground.
    const gr = press ? 10 : 13;
    p.disc(fx, fy, gr, c.ground, 0.6 * a);
    p.ring(fx, fy, gr + 1.5, c.ground, 3, 0.9 * a);
    p.disc(fx, fy, gr, c.ink, 0.18 * a);
    p.ring(fx, fy, gr, c.ink, 1.5, 0.9 * a);
    p.disc(fx, fy, 2.5, c.ink, 0.95 * a);
    const font = Type.body(12, 400);
    const tw = p.measure(s.label, font);
    // Try below, above, then to either side; take the first spot where the label covers no text or disc.
    const below = s.kind === "dragV" ? s.span + 30 : Math.max(38, (s.r ?? 0) + 24);
    const reach = s.kind === "dragH" ? s.span + tw / 2 + 24 : (s.r ?? 0) + tw / 2 + 28;
    const cands: [number, number][] = [
      [s.x, s.y + below],
      [s.x, s.y - below],
      [s.x + reach, s.y],
      [s.x - reach, s.y],
    ];
    const boxOf = (cx: number, cy: number) => ({ x0: cx - tw / 2 - 8, x1: cx + tw / 2 + 8, y0: cy - 11, y1: cy + 11 });
    const inside = (s.r ?? 0) >= 24 && s.kind === "tap";
    const clash = (b: { x0: number; x1: number; y0: number; y1: number }, ignoreShapes = false): boolean =>
      b.x0 < bounds.x0 + 4 ||
      b.x1 > bounds.x1 - 4 ||
      b.y0 < bounds.y0 ||
      b.y1 > bounds.y1 ||
      avoid.some((t) => t.x0 < b.x1 && t.x1 > b.x0 && t.y0 < b.y1 && t.y1 > b.y0) ||
      (!ignoreShapes && p.shapes.some((q) => q.x + q.r > b.x0 && q.x - q.r < b.x1 && q.y + q.r > b.y0 && q.y - q.r < b.y1));
    let pick = cands.find(([cx, cy]) => !clash(boxOf(cx, cy)));
    if (!pick && inside) pick = [s.x, s.y + (s.r ?? 0) * 0.55];
    if (!pick) pick = [clamp(s.x, bounds.x0 + tw / 2 + 12, bounds.x1 - tw / 2 - 12), clamp(s.y + below, bounds.y0 + 10, bounds.y1 - 10)];
    const lx = pick[0];
    const ly = pick[1];
    p.rect(lx - tw / 2 - 8, ly - 11, tw + 16, 22, c.ground, 0.82 * a);
    p.text(s.label, lx, ly, { font, color: c.ink, align: "center", base: "middle", alpha: a });
  }
}

interface TrackLike {
  x0: number;
  x1: number;
  y: number;
  constructor: { name: string };
}

const SKIP = new Set(["Caption", "Damped", "CanvasButton", "Painter", "Surface", "Rng", "EventBus", "Coach", "Map", "Set"]);

/** Finds the live Slider or Track a game owns, so the ghost can start on its knob. Games keep these as plain fields. */
export function findTrack(game: object, top: number, bottom: number): { x0: number; x1: number; y: number; knob: number } | null {
  const seen = new Set<object>();
  let found: { x0: number; x1: number; y: number; knob: number } | null = null;
  const consider = (o: TrackLike): boolean => {
    const name = o.constructor.name;
    if (name !== "Slider" && name !== "Track") return false;
    if (!(o.x1 - o.x0 > 60) || o.y < top - 12 || o.y > bottom + 40) return false;
    const rec = o as unknown as { value: number; min?: number; max?: number; xOf?: (v: number) => number; x?: number };
    const knob = typeof rec.xOf === "function" ? rec.xOf(rec.value) : typeof rec.x === "number" ? rec.x : o.x0 + (o.x1 - o.x0) / 2;
    if (!Number.isFinite(knob)) return false;
    found = { x0: o.x0, x1: o.x1, y: o.y, knob };
    return true;
  };
  const walk = (o: object, depth: number): void => {
    if (found || depth > 2) return;
    for (const k of Object.keys(o)) {
      let v: unknown;
      try {
        v = (o as Record<string, unknown>)[k];
      } catch {
        continue;
      }
      if (!v || typeof v !== "object" || seen.has(v as object)) continue;
      seen.add(v as object);
      const name = (v as { constructor?: { name: string } }).constructor?.name ?? "";
      if (SKIP.has(name) || v instanceof HTMLElement) continue;
      if (consider(v as TrackLike)) return;
      walk(v as object, depth + 1);
      if (found) return;
    }
  };
  walk(game, 0);
  return found;
}
