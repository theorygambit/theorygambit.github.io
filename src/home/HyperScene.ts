import { clamp, ease, lerp, smooth, TAU } from "../ui/hero/clock";

/**
 * The hypergame, drawn live. A pure function of (level, time, viewpoint, pointer): nested triangles, one per frame of
 * mind, in the promo's grammar.
 *
 *   level 0  one triangle: everyone sees the same game
 *   level 1  a second frame slips out of register: the other player sees something else, and does not know it
 *   level 2  a rose triangle locks inside it: you know the other is misperceiving
 *   level 3  the nesting goes on: they know you know, each frame a little smaller than the last
 *
 * `eyes` flips whose frame is rose, so you can stand in either player's place.
 */
export interface HyperInk {
  ink: string;
  faint: string;
  rose: string;
  rose2: string;
}

export interface HyperState {
  level: number;
  t: number;
  eyes: 0 | 1;
  px: number;
  py: number;
  calm: boolean;
}

const poly = (_ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, rot: number): [number, number][] => {
  const pts: [number, number][] = [];
  for (let i = 0; i < 3; i++) pts.push([cx + Math.cos(rot + (i * TAU) / 3) * r, cy + Math.sin(rot + (i * TAU) / 3) * r]);
  return pts;
};

function stroke(ctx: CanvasRenderingContext2D, pts: [number, number][], col: string, a: number, w: number, dash?: number[]) {
  if (a <= 0.003) return;
  ctx.save();
  ctx.globalAlpha = clamp(a);
  ctx.strokeStyle = col;
  ctx.lineWidth = w;
  ctx.setLineDash(dash ?? []);
  ctx.lineJoin = "miter";
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
}

function disc(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, col: string, a: number, ring = false, glow = 0) {
  if (a <= 0.003) return;
  ctx.save();
  ctx.globalAlpha = clamp(a);
  if (glow) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r + glow);
    g.addColorStop(0, col);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.globalAlpha = clamp(a) * 0.35;
    ctx.fillStyle = g;
    ctx.fillRect(x - r - glow, y - r - glow, (r + glow) * 2, (r + glow) * 2);
    ctx.globalAlpha = clamp(a);
  }
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  if (ring) {
    ctx.strokeStyle = col;
    ctx.lineWidth = 1.2;
    ctx.stroke();
  } else {
    ctx.fillStyle = col;
    ctx.fill();
  }
  ctx.restore();
}

export class HyperScene {
  draw(ctx: CanvasRenderingContext2D, w: number, h: number, s: HyperState, ink: HyperInk): void {
    ctx.clearRect(0, 0, w, h);
    const cx = w / 2 + s.px * w * 0.03;
    const cy = h * 0.5 + s.py * h * 0.02;
    const R = Math.min(w, h) * 0.4;
    const lw = Math.max(1, w / 380);
    const spin = s.calm ? 0 : s.t * 0.05;
    const L = s.level;
    const mine = s.eyes === 0 ? ink.ink : ink.rose2;
    const theirs = s.eyes === 0 ? ink.rose2 : ink.ink;

    // L0: the shared game. Always there, the ground the other frames are measured against.
    const a0 = poly(ctx, cx, cy, R, -Math.PI / 2 + spin);
    stroke(ctx, a0, ink.ink, 0.95, lw * 1.4);
    a0.forEach(([x, y], i) => disc(ctx, x, y, w / 90, i === 0 ? mine : ink.ink, 0.9, i !== 0));
    // faint crosshair: the board they both think they share
    ctx.save();
    ctx.globalAlpha = 0.18 * (1 - smooth(L - 1));
    ctx.strokeStyle = ink.ink;
    ctx.lineWidth = lw;
    ctx.beginPath();
    for (const [x, y] of a0) {
      ctx.moveTo(cx, cy);
      ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();

    // L1: the other frame slips out of register
    const k1 = ease.o3(L - 0.2);
    const slip = k1 * (0.34 + 0.05 * Math.sin(s.t * 0.7));
    const b = poly(ctx, cx + R * 0.1 * k1, cy - R * 0.05 * k1, R * lerp(1, 0.86, k1), -Math.PI / 2 + spin + slip);
    stroke(ctx, b, ink.ink, 0.7 * k1, lw, [6, 5]);
    disc(ctx, b[1]![0], b[1]![1], w / 100, theirs, k1, true);

    // L2: a frame inside the other's frame, locked to it
    const k2 = ease.o3(L - 1.2);
    const c = poly(ctx, cx + R * 0.1 * k2, cy - R * 0.05 * k2, R * 0.6, -Math.PI / 2 + spin + slip * 1.6);
    stroke(ctx, c, ink.rose, 0.95 * k2, lw * 1.5);
    c.forEach(([x, y], i) => disc(ctx, x, y, w / 130, ink.rose2, k2 * (i === 2 ? 1 : 0.5), i !== 2));
    ctx.save();
    ctx.globalAlpha = 0.28 * k2;
    ctx.strokeStyle = ink.rose;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.moveTo(a0[0]![0], a0[0]![1]);
    ctx.lineTo(c[2]![0], c[2]![1]);
    ctx.stroke();
    ctx.restore();

    // L3: and they know that you know, again and again
    const k3 = ease.o3(L - 2.2);
    for (let i = 0; i < 4; i++) {
      const f = k3 * smooth(L - 2.2 - i * 0.12);
      const r = R * 0.6 * Math.pow(0.58, i + 1);
      const p = poly(ctx, cx + R * 0.1 * k2 * (1 - 0.1 * i), cy - R * 0.05 * k2, r, -Math.PI / 2 + spin + slip * (1.6 + 0.9 * (i + 1)) + i * 0.3);
      stroke(ctx, p, i % 2 ? ink.ink : ink.rose2, 0.9 * f, lw * (1.2 - i * 0.12));
    }
    if (k3 > 0.02) {
      // a pulse of attention runs around the outer frame: who is watching whom
      const tt = s.calm ? 0.2 : (s.t * 0.33) % 1;
      const seg = Math.floor(tt * 3);
      const f = tt * 3 - seg;
      const A = a0[seg]!;
      const B = a0[(seg + 1) % 3]!;
      disc(ctx, lerp(A[0], B[0], f), lerp(A[1], B[1], f), w / 120, ink.rose2, k3, false, w / 14);
    }
    // the point they converge on, when you have gone deep enough
    disc(ctx, cx + R * 0.1 * k2, cy - R * 0.05 * k2 + R * 0.04, w / 150, ink.rose2, k3 * 0.9, false, w / 20);
  }
}
