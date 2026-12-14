import { clamp, ease, lerp, smooth, TAU } from "../ui/hero/clock";

const MONO = '"JetBrains Mono", ui-monospace, monospace';

/**
 * The hypergame, drawn live. A pure function of (level, time, viewpoint, pointer): nested triangles, one per frame of
 * mind, in the promo's grammar.
 *
 *   level 0  one triangle: everyone sees the same game
 *   level 1  a second frame slips out of register: the other player sees something else, and does not know it
 *   level 2  a rose triangle locks inside it: you know the other is misperceiving
 *   level 3  the nesting goes on: they know you know, each frame a little smaller than the last
 *
 * `flip` (0 to 1, animated by the caller) moves you to the other player's seat. It is a real change of point of view,
 * not a mirror: the picture turns a third of a turn so your corner is at the top again, and what you can SEE changes.
 * From B's seat the game A plays fades out (B cannot see it), B's own frame becomes the solid one, A's rose model of B
 * disappears, and at level 3 only a flicker of suspicion remains. The eye above your corner looks out at you, turns to
 * the frames, and blinks as the picture turns.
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
  /** 0 is Player A's seat, 1 is Player B's. Kept for callers that only need the settled seat. */
  eyes: 0 | 1;
  /** The turn between seats, eased: 0 at A, 1 at B, anything between while it moves. */
  flip: number;
  /** 0 at the instant of the switch, up to 1 a moment later; drives a ripple from the eye. */
  burst: number;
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
    const R = Math.min(w, h) * 0.34;
    const vB = smooth(clamp(s.flip)); // 0: you sit in A's seat, 1: you sit in B's seat
    const seat = vB > 0.5 ? 1 : 0;
    const lw = Math.max(1, w / 380);
    const spin = s.calm ? 0 : s.t * 0.05;
    const L = s.level;
    // Turning to the other seat turns the whole picture a third of a turn, so YOUR corner is always the one at the top.
    const phi = -(TAU / 3) * vB;
    const rot = (x: number, y: number): [number, number] => {
      const dx = x - cx;
      const dy = y - cy;
      const c = Math.cos(phi);
      const sn = Math.sin(phi);
      return [cx + dx * c - dy * sn, cy + dx * sn + dy * c];
    };

    const k1 = ease.o3(L - 0.2);
    const k2 = ease.o3(L - 1.2);
    const k3 = ease.o3(L - 2.2);
    // What each seat can see. A sees its own game and a model of B's. B sees only its own frame: A's game is hidden from
    // B, A's rose model of B is hidden, and from level 3 B only begins to suspect it.
    const ownA = 1 - vB * k1 * 0.86; // A's frame, as B sees it
    const hidden2 = 1 - vB * 0.94; // the rose frame that A keeps of B: B has no access
    const suspect = 1 - vB * 0.62 * (0.75 + 0.25 * (s.calm ? 1 : Math.sin(s.t * 2.2)));

    // L0: the shared game. Always there, the ground the other frames are measured against.
    const a0 = poly(ctx, cx, cy, R, -Math.PI / 2 + spin);
    const slip = k1 * (0.34 + 0.05 * (s.calm ? 0 : Math.sin(s.t * 0.7)));
    const b = poly(ctx, cx + R * 0.1 * k1, cy - R * 0.05 * k1, R * lerp(1, 0.86, k1), -Math.PI / 2 + spin + slip);
    const c = poly(ctx, cx + R * 0.1 * k2, cy - R * 0.05 * k2, R * 0.6, -Math.PI / 2 + spin + slip * 1.6);

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(phi);
    ctx.translate(-cx, -cy);
    stroke(ctx, a0, ink.ink, 0.95 * ownA, lw * 1.4);
    // two seats, A and B; the one you are sitting in is filled
    a0.forEach(([x, y], i) => disc(ctx, x, y, w / 90, i === seat ? ink.rose2 : ink.ink, 0.9, i !== seat));
    // faint crosshair: the board they both think they share
    ctx.save();
    ctx.globalAlpha = 0.18 * (1 - smooth(L - 1)) * ownA;
    ctx.strokeStyle = ink.ink;
    ctx.lineWidth = lw;
    ctx.beginPath();
    for (const [x, y] of a0) {
      ctx.moveTo(cx, cy);
      ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();

    // L1: the other frame slips out of register. From A's seat it is B's frame, dashed: what B believes. From B's seat
    // it is simply the game: solid, the only one B can see.
    stroke(ctx, b, ink.ink, 0.7 * k1 * (1 - vB), lw, [6, 5]);
    stroke(ctx, b, ink.ink, 0.95 * k1 * vB, lw * 1.4);
    disc(ctx, b[1]![0], b[1]![1], w / 100, seat === 0 ? ink.rose2 : ink.ink, k1, true);

    // L2: a frame inside the other's frame, locked to it. It is A's model of B, so B cannot see it.
    stroke(ctx, c, ink.rose, 0.95 * k2 * hidden2, lw * 1.5);
    c.forEach(([x, y], i) => disc(ctx, x, y, w / 130, ink.rose2, k2 * hidden2 * (i === 2 ? 1 : 0.5), i !== 2));
    ctx.save();
    ctx.globalAlpha = 0.28 * k2 * hidden2;
    ctx.strokeStyle = ink.rose;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.moveTo(a0[0]![0], a0[0]![1]);
    ctx.lineTo(c[2]![0], c[2]![1]);
    ctx.stroke();
    ctx.restore();

    // L3: and they know that you know, again and again. B only half sees it, as a shimmer of suspicion.
    for (let i = 0; i < 4; i++) {
      const f = k3 * smooth(L - 2.2 - i * 0.12);
      const r = R * 0.6 * Math.pow(0.58, i + 1);
      const p = poly(ctx, cx + R * 0.1 * k2 * (1 - 0.1 * i), cy - R * 0.05 * k2, r, -Math.PI / 2 + spin + slip * (1.6 + 0.9 * (i + 1)) + i * 0.3);
      stroke(ctx, p, i % 2 ? ink.ink : ink.rose2, 0.9 * f * suspect, lw * (1.2 - i * 0.12));
    }
    if (k3 > 0.02) {
      // a pulse of attention runs around the outer frame: who is watching whom
      const tt = s.calm ? 0.2 : (s.t * 0.33) % 1;
      const seg = Math.floor(tt * 3);
      const f = tt * 3 - seg;
      const A = a0[seg]!;
      const B = a0[(seg + 1) % 3]!;
      disc(ctx, lerp(A[0], B[0], f), lerp(A[1], B[1], f), w / 120, ink.rose2, k3 * suspect, false, w / 14);
    }
    // the point they converge on, when you have gone deep enough
    disc(ctx, cx + R * 0.1 * k2, cy - R * 0.05 * k2 + R * 0.04, w / 150, ink.rose2, k3 * 0.9 * suspect, false, w / 20);
    ctx.restore();

    // ---- labels and the eye, drawn flat so the letters never turn with the picture ---------------------------
    const fs = clamp(w / 32, 10, 13);
    ctx.save();
    ctx.font = `500 ${fs}px ${MONO}`;
    ctx.textBaseline = "middle";
    const tag = (x: number, y: number, text: string, col: string, a: number) => {
      const right = x >= cx;
      const wd = ctx.measureText(text).width;
      let tx = x + (right ? 1 : -1) * (fs * 0.9);
      // keep the words on the canvas
      tx = right ? Math.min(tx, w - 6 - wd) : Math.max(tx, 6 + wd);
      ctx.globalAlpha = clamp(a);
      ctx.fillStyle = col;
      ctx.textAlign = right ? "left" : "right";
      ctx.fillText(text, tx, y);
    };
    const away = (x: number, y: number, d: number): [number, number] => {
      const dx = x - cx;
      const dy = y - cy;
      const n = Math.hypot(dx, dy) || 1;
      return [x + (dx / n) * d, y + (dy / n) * d];
    };
    // the other seat's label; yours is drawn beside the eye below
    {
      const o = 1 - seat;
      const [px, py] = rot(a0[o]![0], a0[o]![1]);
      const [lx, ly] = away(px, py, w / 16);
      tag(lx, ly, o ? "B" : "A", ink.ink, 0.65);
    }
    // what the seats can and cannot see, named. A: "what B sees". B: A's game is simply not visible.
    if (k1 > 0.05) {
      const [bx, by] = rot(b[2]![0], b[2]![1]);
      const [lx, ly] = away(bx, by, w / 26);
      tag(lx, ly, "B SEES THIS", ink.ink, 0.7 * k1 * (1 - vB));
      const [ax, ay] = rot(a0[2]![0], a0[2]![1]);
      const [mx, my] = away(ax, ay, w / 26);
      tag(mx, my, "UNSEEN", ink.ink, 0.5 * k1 * vB);
    }

    // The eye. It sits above your corner, which is always at the top, and it is alive: it looks out at you, then turns
    // to the frames, then back, and blinks now and then. When you switch seats it blinks as the picture turns.
    const topA = -Math.PI / 2 + spin;
    const eyeOff = w / 14;
    const ex = cx + Math.cos(topA) * (R + eyeOff);
    const ey = cy + Math.sin(topA) * (R + eyeOff);
    const er = w / 30;
    // gaze: 0 looks out at you, 1 looks at the frames. Smooth, with a pause at each end.
    const gaze = s.calm ? 1 : smooth(clamp(Math.sin(s.t * 0.75) * 1.6 + 0.5));
    const blinkPhase = s.t % 6.3;
    const blink = s.calm ? 0 : blinkPhase < 0.18 ? Math.sin((Math.PI * blinkPhase) / 0.18) : 0;
    const turn = Math.pow(Math.sin(Math.PI * vB), 3);
    const open = 0.14 + 0.86 * (1 - Math.max(blink * 0.92, turn));
    ctx.globalAlpha = 1;
    // a sight line from the eye to the frames, present only while it is looking at them
    if (gaze > 0.02) {
      ctx.save();
      ctx.globalAlpha = 0.34 * gaze * open;
      ctx.strokeStyle = ink.rose2;
      ctx.lineWidth = lw;
      ctx.setLineDash([2, 5]);
      ctx.beginPath();
      ctx.moveTo(ex, ey + er * 1.3);
      ctx.lineTo(cx, cy - R * 0.4);
      ctx.stroke();
      ctx.restore();
    }
    ctx.save();
    ctx.translate(ex, ey);
    ctx.strokeStyle = ink.rose2;
    ctx.fillStyle = ink.rose2;
    ctx.lineWidth = lw * 1.3;
    ctx.beginPath();
    ctx.moveTo(-er, 0);
    ctx.quadraticCurveTo(0, -er * open * 1.15, er, 0);
    ctx.quadraticCurveTo(0, er * open * 1.15, -er, 0);
    ctx.stroke();
    // the pupil glides from the middle of the eye (looking at you) to its lower edge, toward the frames
    const ang = Math.atan2(cy - ey, cx - ex);
    const reach = er * 0.46 * gaze;
    const pr = er * 0.36 * Math.sqrt(open) * lerp(1.22, 0.86, gaze);
    ctx.beginPath();
    ctx.arc(Math.cos(ang) * reach, Math.sin(ang) * reach * open, pr, 0, TAU);
    ctx.fill();
    ctx.restore();
    tag(ex + er + fs * 0.4, ey, `YOU (${seat ? "B" : "A"})`, ink.rose2, 1);
    // a ripple from the eye at the moment of the switch
    if (s.burst < 1) {
      ctx.globalAlpha = (1 - s.burst) * 0.55;
      ctx.strokeStyle = ink.rose2;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.arc(ex, ey, er + s.burst * w * 0.34, 0, TAU);
      ctx.stroke();
    }
    ctx.restore();
  }
}
