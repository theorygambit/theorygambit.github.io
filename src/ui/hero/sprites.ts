import { MARK } from "./markData";

/**
 * The mark, painted once per size into six registered layers so the scene can build it,
 * split it and push the layers apart for depth. It is the same drawing as brand/logo.svg
 * (generated from the same data): champagne stone with a crackle, a hard sheen through the base,
 * a thin crescent ring, two needle stars with pearls.
 *
 * Every layer canvas covers the whole mark box, so drawing them at one origin keeps registration.
 */
export interface Sprites {
  /** Device pixels per logo pixel. */
  scale: number;
  w: number;
  h: number;
  cres: HTMLCanvasElement;
  starT: HTMLCanvasElement;
  starB: HTMLCanvasElement;
  outer: HTMLCanvasElement;
  inner: HTMLCanvasElement;
  pearls: HTMLCanvasElement;
}

type Ctx = CanvasRenderingContext2D;
type Stop = readonly [number, string];

const triPath = (t: readonly (readonly [number, number])[]): string => `M${t[0]![0]} ${t[0]![1]}L${t[1]![0]} ${t[1]![1]}L${t[2]![0]} ${t[2]![1]}Z`;
const triPathOpen = triPath;

function lin(ctx: Ctx, x1: number, y1: number, x2: number, y2: number, stops: readonly Stop[]): CanvasGradient {
  const g = ctx.createLinearGradient(x1, y1, x2, y2);
  for (const [o, c] of stops) g.addColorStop(o, c);
  return g;
}

/** An elliptical radial gradient fill, covering `rx`, `ry` around (cx, cy). */
function blob(ctx: Ctx, cx: number, cy: number, rx: number, ry: number, stops: readonly Stop[]): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(rx, ry);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  for (const [o, c] of stops) g.addColorStop(o, c);
  ctx.fillStyle = g;
  ctx.fillRect(-1.05, -1.05, 2.1, 2.1);
  ctx.restore();
}

function layer(w: number, h: number, scale: number, draw: (ctx: Ctx) => void): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  if (!ctx) return c;
  ctx.setTransform(scale, 0, 0, scale, -MARK.box.x0 * scale, -MARK.box.y0 * scale);
  draw(ctx);
  return c;
}

function paintRing(
  ctx: Ctx,
  tri: readonly (readonly [number, number])[],
  hole: readonly (readonly [number, number])[],
  crack: string,
  shade: readonly (readonly [number, string])[],
  bevel: number,
  sheen: (ctx: Ctx) => void,
): void {
  const band = new Path2D(triPath(tri) + triPathOpen(hole));
  ctx.fillStyle = lin(ctx, 348, 803, 906, 388, [
    [0, "#9d9080"],
    [0.5, "#b3a795"],
    [1, "#a99d8d"],
  ]);
  ctx.fill(band, "evenodd");
  ctx.save();
  ctx.clip(band, "evenodd");
  for (const [a, d] of shade) {
    ctx.fillStyle = `rgba(43,33,24,${a})`;
    ctx.fill(new Path2D(d));
  }
  const cr = new Path2D(crack);
  ctx.lineCap = "round";
  ctx.strokeStyle = "rgba(58,47,37,.42)";
  ctx.lineWidth = 0.9;
  ctx.stroke(cr);
  ctx.save();
  ctx.translate(0.9, 0.9);
  ctx.strokeStyle = "rgba(255,248,236,.22)";
  ctx.lineWidth = 0.7;
  ctx.stroke(cr);
  ctx.restore();
  // Bevel: a dark shadow along both edges of the band, clipped so only its inner half shows.
  ctx.strokeStyle = "rgba(42,33,24,.55)";
  ctx.lineWidth = bevel * 5;
  ctx.lineJoin = "miter";
  ctx.stroke(band);
  sheen(ctx);
  ctx.restore();
  ctx.lineJoin = "miter";
  ctx.strokeStyle = "rgba(255,247,234,.55)";
  ctx.lineWidth = bevel * 0.62;
  ctx.stroke(new Path2D(triPath(tri)));
  ctx.strokeStyle = "rgba(246,237,220,.4)";
  ctx.lineWidth = 1;
  ctx.stroke(new Path2D(triPath(hole)));
}

/** Warm bone metal becomes dark ink metal for the light theme: luminance is remapped, alpha is kept. */
function toInk(c: HTMLCanvasElement): void {
  const ctx = c.getContext("2d");
  if (!ctx || c.width === 0) return;
  const img = ctx.getImageData(0, 0, c.width, c.height);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const L = (d[i]! * 0.299 + d[i + 1]! * 0.587 + d[i + 2]! * 0.114) / 255;
    const k = Math.min(1, Math.max(0, (L - 0.3) / 0.7));
    d[i] = 92 + (12 - 92) * k;
    d[i + 1] = 84 + (12 - 84) * k;
    d[i + 2] = 74 + (13 - 74) * k;
  }
  ctx.putImageData(img, 0, 0);
}

export function buildSprites(scale: number, ink: boolean): Sprites {
  const w = Math.max(1, Math.ceil((MARK.box.x1 - MARK.box.x0) * scale));
  const h = Math.max(1, Math.ceil((MARK.box.y1 - MARK.box.y0) * scale));
  const L = (draw: (ctx: Ctx) => void) => layer(w, h, scale, draw);

  const cres = L((ctx) => {
    ctx.fillStyle = lin(ctx, 0, 289, 0, 923, [
      [0, "rgba(216,203,185,0)"],
      [0.16, "rgba(216,203,185,.7)"],
      [0.42, "#e9dfd0"],
      [0.6, "#c9bba8"],
      [0.84, "rgba(205,191,174,.55)"],
      [1, "rgba(205,191,174,0)"],
    ]);
    ctx.fill(new Path2D(MARK.cresL));
    ctx.fill(new Path2D(MARK.cresR));
  });

  const outer = L((ctx) =>
    paintRing(ctx, MARK.outer.tri, MARK.outer.hole, MARK.crackOut, MARK.shadeOut, 2.6, (c) => {
      blob(c, 627, 783, 300, 34, [
        [0, "#fbf5ec"],
        [0.45, "rgba(241,232,219,.78)"],
        [1, "rgba(233,223,208,0)"],
      ]);
      blob(c, 627.5, 400, 120, 120, [
        [0, "rgba(243,236,225,.85)"],
        [1, "rgba(243,236,225,0)"],
      ]);
    }),
  );

  const inner = L((ctx) =>
    paintRing(ctx, MARK.inner.tri, MARK.inner.hole, MARK.crackIn, MARK.shadeIn, 1.8, (c) => {
      blob(c, 627, 712, 120, 14, [
        [0, "#fbf5ec"],
        [1, "rgba(234,223,208,0)"],
      ]);
    }),
  );

  const NEEDLE: readonly Stop[] = [
    [0, "rgba(253,250,243,.35)"],
    [0.4, "#fdfaf0"],
    [0.72, "#f6efe0"],
    [1, "#e3d8c6"],
  ];
  const starT = L((ctx) => {
    ctx.fillStyle = lin(ctx, 0, 29, 0, 385, NEEDLE);
    ctx.fill(new Path2D(MARK.starT));
  });
  const starB = L((ctx) => {
    ctx.fillStyle = lin(ctx, 0, 1205, 0, 805, NEEDLE);
    ctx.fill(new Path2D(MARK.starB));
  });

  const pearls = L((ctx) => {
    for (const [x, y] of MARK.pearls) {
      ctx.fillStyle = "#17130f";
      ctx.beginPath();
      ctx.arc(x, y, 11, 0, Math.PI * 2);
      ctx.fill();
      const g = ctx.createRadialGradient(x - 2.4, y - 2.7, 0, x, y, 8 * 1.1);
      g.addColorStop(0, "#ffffff");
      g.addColorStop(0.55, "#e8e0d2");
      g.addColorStop(1, "#9c9181");
      ctx.fillStyle = g;
      ctx.strokeStyle = "#f2e9d8";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  });

  const out: Sprites = { scale, w, h, cres, starT, starB, outer, inner, pearls };
  if (ink) for (const c of [cres, starT, starB, outer, inner, pearls]) toInk(c);
  return out;
}
