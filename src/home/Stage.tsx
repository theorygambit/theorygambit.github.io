import { useEffect, useRef } from "react";
import { useInView } from "../reader/Reveal";

export type DrawFn = (ctx: CanvasRenderingContext2D, w: number, h: number, t: number, dt: number) => void;

interface Props {
  draw: DrawFn;
  className?: string;
  label?: string;
  /** Bump this to ask for one more frame when motion is reduced and the loop is not running. */
  version?: number;
  onPointer?: (x: number, y: number, down: boolean) => void;
}

const calm = (): boolean => matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * A canvas that draws only while it is on screen, at most 40 frames a second, with the pixel ratio capped at 2 so a
 * mid-range phone stays smooth. With reduced motion it draws one frame, and again whenever `version` changes.
 */
export function Stage({ draw, className, label, version = 0, onPointer }: Props) {
  const cv = useRef<HTMLCanvasElement>(null);
  const [box, visible] = useInView<HTMLDivElement>({ once: false, margin: "80px", threshold: 0 });
  const drawRef = useRef(draw);
  drawRef.current = draw;
  const size = useRef({ w: 0, h: 0 });
  const vis = useRef(false);
  vis.current = visible;
  const redraw = useRef<() => void>(() => undefined);

  useEffect(() => {
    const el = cv.current;
    const host = box.current;
    if (!el || !host) return;
    const ctx = el.getContext("2d");
    if (!ctx) return;
    let raf = 0;
    let last = 0;
    let t0 = 0;
    const resize = () => {
      const r = host.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.max(1, Math.round(r.width));
      const h = Math.max(1, Math.round(r.height));
      size.current = { w, h };
      el.width = Math.round(w * dpr);
      el.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    const frame = (now: number) => {
      raf = 0;
      if (!vis.current) return;
      if (!t0) t0 = now;
      const dt = Math.min(0.1, (now - last) / 1000 || 0.016);
      if (now - last >= 24) {
        last = now;
        drawRef.current(ctx, size.current.w, size.current.h, (now - t0) / 1000, dt);
      }
      if (!calm()) raf = requestAnimationFrame(frame);
    };
    const kick = () => {
      if (!raf && vis.current) raf = requestAnimationFrame(frame);
    };
    redraw.current = () => {
      last = 0;
      kick();
    };
    resize();
    const ro = new ResizeObserver(() => {
      resize();
      redraw.current();
    });
    ro.observe(host);
    const poll = window.setInterval(kick, 250);
    kick();
    return () => {
      ro.disconnect();
      window.clearInterval(poll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [box]);

  useEffect(() => {
    redraw.current();
  }, [visible, version]);

  const rel = (e: React.PointerEvent, down: boolean) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    onPointer?.(((e.clientX - r.left) / r.width) * 2 - 1, ((e.clientY - r.top) / r.height) * 2 - 1, down);
  };

  return (
    <div ref={box} className={`hstage${className ? ` ${className}` : ""}`} onPointerMove={(e) => rel(e, e.buttons > 0)} onPointerDown={(e) => rel(e, true)} onPointerLeave={() => onPointer?.(0, 0, false)}>
      <canvas ref={cv} role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true} />
    </div>
  );
}
