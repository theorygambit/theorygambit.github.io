import { useEffect, useId, useRef, useState } from "react";
import { Palette } from "../core/Palette";
import { useInView } from "../reader/Reveal";

/*
  The host. A fictional personality that lives across the site, drawn the way the promo slides draw things: flowing
  contour lines, one halftone shadow, a ring and a disc. Two sources, one look:

  1. Treated portraits. `npm run portraits` turns the pictures in portraits-src/ into tone maps in public/portraits/
     (no faces, no photo detail, only five flat tones) and a manifest. The tone maps are re-drawn at runtime as a
     halftone in the site's own ink colour, so the picture itself is never shown.
  2. Until portraits exist, a drawn figure, generated from a seed, so every page can have a different one.
*/

const BASE = (import.meta.env.BASE_URL ?? "/").replace(/\/+$/, "");

let manifestPromise: Promise<string[]> | null = null;
function loadManifest(): Promise<string[]> {
  manifestPromise ??= fetch(`${BASE}/portraits/manifest.json`)
    .then((r) => (r.ok ? (r.json() as Promise<{ portraits?: string[] }>) : { portraits: [] }))
    .then((j) => (j.portraits ?? []).map((n) => (/^(https?:|\/)/.test(n) ? n : `${BASE}/portraits/${n}`)))
    .catch(() => []);
  return manifestPromise;
}

export function usePortraits(): string[] {
  const [list, setList] = useState<string[]>([]);
  useEffect(() => {
    let live = true;
    void loadManifest().then((l) => live && setList(l));
    return () => {
      live = false;
    };
  }, []);
  return list;
}

interface Variant {
  flip: boolean;
  tilt: number;
  sweep: number;
  gaze: number;
  hair: number;
  orbit: number;
}

function variant(seed: number): Variant {
  const r = (k: number) => {
    const x = Math.sin((seed + 1) * 12.9898 + k * 78.233) * 43758.5453;
    return x - Math.floor(x);
  };
  return { flip: r(1) > 0.5, tilt: (r(2) - 0.5) * 12, sweep: 14 + r(3) * 26, gaze: (r(4) - 0.5) * 6, hair: 13 + Math.floor(r(5) * 6), orbit: r(6) * 360 };
}

export interface FigureProps {
  seed?: number;
  className?: string;
  /** "bust" shows the whole figure, "eye" crops to the eye and brow, "hair" crops to the flowing lines. */
  crop?: "bust" | "eye" | "hair";
  title?: string;
}

const VIEW: Record<NonNullable<FigureProps["crop"]>, string> = { bust: "0 0 200 240", eye: "62 70 90 56", hair: "0 20 200 120" };

export function Figure({ seed = 0, className, crop = "bust", title }: FigureProps) {
  const portraits = usePortraits();
  if (portraits.length) return <Halftone src={portraits[Math.abs(seed) % portraits.length]!} crop={crop} className={className} title={title} />;
  return <Drawn seed={seed} className={className} crop={crop} title={title} />;
}

function Drawn({ seed, className, crop, title }: Required<Pick<FigureProps, "seed" | "crop">> & { className?: string; title?: string }) {
  const id = useId().replace(/:/g, "");
  const v = variant(seed);
  const [ref, seen] = useInView<SVGSVGElement>({ margin: "0px 0px -5% 0px" });
  const N = v.hair;
  const side = (dir: 1 | -1) =>
    Array.from({ length: N }, (_, i) => {
      const k = i / (N - 1);
      const x0 = 100 + dir * (4 + k * 6);
      const y0 = 33 + k * 4;
      const bulge = 52 + k * 20 + (dir === 1 ? v.sweep : v.sweep * 0.5);
      const xe = 100 + dir * (52 + k * 22 + (dir === 1 ? v.sweep * 0.9 : -6));
      const ye = 196 + k * 22;
      return `M${x0} ${y0} C${100 + dir * bulge} ${30 + k * 6} ${100 + dir * (bulge + 18)} ${110 + k * 10} ${xe} ${ye}`;
    });
  const left = side(-1);
  const right = side(1);
  const flip = v.flip ? "scale(-1 1) translate(-200 0)" : undefined;
  return (
    <svg
      ref={ref}
      className={`fig${seen ? " is-in" : ""}${className ? ` ${className}` : ""}`}
      viewBox={VIEW[crop]}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      preserveAspectRatio="xMidYMid slice"
    >
      <defs>
        <pattern id={`d${id}`} width="4.6" height="4.6" patternUnits="userSpaceOnUse" patternTransform="rotate(32)">
          <circle cx="2.3" cy="2.3" r="1.15" />
        </pattern>
        <linearGradient id={`g${id}`} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0.35" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#fff" stopOpacity="1" />
        </linearGradient>
        <mask id={`m${id}`}>
          <rect x="0" y="0" width="200" height="240" fill={`url(#g${id})`} />
        </mask>
        <clipPath id={`c${id}`}>
          <ellipse cx="100" cy="98" rx="40" ry="54" />
        </clipPath>
      </defs>
      <g transform={flip}>
        <g style={{ transformOrigin: "100px 120px", transform: `rotate(${v.tilt}deg)` }}>
          <g className="fig-l0">
            <circle className="fig-orbit" cx="100" cy="112" r="92" pathLength={1} />
            <circle className="fig-you" cx={100 + Math.cos((v.orbit * Math.PI) / 180) * 92} cy={112 + Math.sin((v.orbit * Math.PI) / 180) * 92} r="3.6" />
          </g>
          <g className="fig-hair fig-l1">
            {[...left, ...right].map((d, i) => (
              <path key={i} d={d} pathLength={1} style={{ transitionDelay: `${(i % N) * 55}ms`, opacity: 0.35 + 0.65 * (1 - (i % N) / N) }} />
            ))}
          </g>
          <g className="fig-body fig-l2">
            <path className="fig-mask" d="M18 242 C18 196 62 180 100 180 C138 180 182 196 182 242Z" />
            <path className="fig-line" d="M18 242 C18 196 62 180 100 180 C138 180 182 196 182 242" pathLength={1} />
            <path className="fig-mask" d="M84 140 L84 182 C92 190 108 190 116 182 L116 140Z" />
            <path className="fig-line" d="M84 150 L84 182 M116 150 L116 182" pathLength={1} />
            <path className="fig-line" d="M60 196 C80 208 120 208 140 196" pathLength={1} />
            <ellipse className="fig-mask" cx="100" cy="98" rx="40" ry="54" />
            <ellipse className="fig-line" cx="100" cy="98" rx="40" ry="54" pathLength={1} />
            <g clipPath={`url(#c${id})`}>
              <rect className="fig-dots" x="0" y="0" width="200" height="240" fill={`url(#d${id})`} mask={`url(#m${id})`} />
            </g>
            <path className="fig-line" d={`M58 ${72 + v.gaze * 0.2} C74 ${58} 90 ${66} 98 ${70}`} pathLength={1} />
            <path className="fig-line fig-lid" d={`M${86 + v.gaze} 98 C${92 + v.gaze} 91 ${106 + v.gaze} 91 ${112 + v.gaze} 98`} pathLength={1} />
            <circle className="fig-iris" cx={99 + v.gaze * 1.4} cy="98.5" r="3.2" />
            <path className="fig-line" d={`M${118 + v.gaze} 96 C${124 + v.gaze} 91 ${132 + v.gaze} 92 ${135 + v.gaze} 97`} pathLength={1} />
            <path className="fig-line" d="M100 100 C98 112 96 118 101 122" pathLength={1} />
            <path className="fig-lip" d="M88 134 C94 130 106 130 112 134 C106 140 94 140 88 134Z" />
          </g>
        </g>
      </g>
    </svg>
  );
}

/* ---- treated portraits: a tone map drawn as a halftone ---------------------------------------------------- */

function Halftone({ src, crop, className, title }: { src: string; crop: NonNullable<FigureProps["crop"]>; className?: string; title?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [vis, seen] = useInView<HTMLDivElement>({ margin: "100px" });
  useEffect(() => {
    const cv = canvas.current;
    if (!cv || !seen) return;
    let dead = false;
    const img = new Image();
    img.decoding = "async";
    img.onload = () => {
      if (dead) return;
      const box = cv.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = Math.max(1, Math.round(box.width * dpr));
      cv.height = Math.max(1, Math.round(box.height * dpr));
      const ctx = cv.getContext("2d")!;
      const cell = 5.5 * dpr;
      const cols = Math.ceil(cv.width / cell);
      const rows = Math.ceil(cv.height / cell);
      const s = document.createElement("canvas");
      s.width = cols;
      s.height = rows;
      const sc = s.getContext("2d", { willReadFrequently: true })!;
      const ar = img.width / img.height;
      const car = cols / rows;
      let sw = img.width;
      let sh = img.height;
      if (ar > car) sw = img.height * car;
      else sh = img.width / car;
      const zoom = crop === "eye" ? 0.32 : crop === "hair" ? 0.6 : 1;
      const cw = sw * zoom;
      const ch = sh * zoom;
      const cx = crop === "eye" ? img.width * 0.5 : img.width / 2;
      const cy = crop === "eye" ? img.height * 0.36 : crop === "hair" ? img.height * 0.3 : img.height / 2;
      sc.drawImage(img, cx - cw / 2, cy - ch / 2, cw, ch, 0, 0, cols, rows);
      const px = sc.getImageData(0, 0, cols, rows).data;
      const c = Palette.read();
      const light = document.documentElement.dataset.theme === "light";
      ctx.clearRect(0, 0, cv.width, cv.height);
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          const l = px[(y * cols + x) * 4]! / 255;
          const w = light ? 1 - l : l;
          if (w < 0.08) continue;
          const r = cell * 0.52 * Math.sqrt(w);
          ctx.fillStyle = (x + y * 3) % 29 === 0 && w > 0.5 ? "#e58aa9" : c.ink;
          ctx.beginPath();
          ctx.arc((x + 0.5) * cell, (y + 0.5) * cell, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    };
    img.src = `${BASE}/portraits/${src}`;
    return () => {
      dead = true;
    };
  }, [src, crop, seen]);
  return (
    <div ref={vis} className={`fig fig-halftone${className ? ` ${className}` : ""}`}>
      <canvas ref={canvas} role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true} />
    </div>
  );
}
