import { loadFonts } from "../core/Fonts";
import { BEAT, STORY, follow } from "./hero/clock";
import { HeroPost } from "./hero/post";
import { HeroScene, type Fx, type RGB } from "./hero/scene";

/**
 * The home hero. The scene (hero/scene.ts) is a pure function of the program beat; this class
 * owns the canvases, the clock and the touch.
 *
 * Pipeline: scene -> 2D source canvas -> WebGL2 post pass (hero/post.ts) -> visible canvas.
 * Without WebGL 2 the scene draws straight to the visible canvas and only the post effects are lost.
 *
 * Touch: a tap climbs one step of the story (next hypergame level, then synthesis, then the title),
 * with a cut. Holding bends the picture around the fingertip and swells the mesh; release lets it
 * unwind. Mouse hover leans the mark. Vertical swipes still scroll the page (touch-action: pan-y),
 * which cancels the touch cleanly.
 *
 * Reduced motion: no clock at all. The hero shows resting frames of the story and a tap steps
 * through them, without post effects.
 */
const STILLS = [STORY.still, 18.5, 24.5, 30.5, 36.5, 49] as const;

export class HeroRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly box: HTMLElement;
  private readonly scene = new HeroScene();
  private readonly src: HTMLCanvasElement;
  private readonly srcCtx: CanvasRenderingContext2D;
  private post: HeroPost | null;
  private readonly direct: CanvasRenderingContext2D | null;
  private readonly ro: ResizeObserver;
  private readonly io: IntersectionObserver;
  private readonly mo: MutationObserver;
  private readonly still: boolean;
  private raf = 0;
  private visible = true;
  private ready = false;
  private disposed = false;
  private last = performance.now();
  private tb = 0;
  private stillIdx = 0;
  private dpr = 1;
  private light = false;
  private readonly fx: Fx = { px: -999, py: -999, ptr: 0, hold: 0 };
  private target = { x: -999, y: -999, ptr: 0, hold: 0 };
  private punch = 0;
  private down: { x: number; y: number; t: number } | null = null;

  constructor(canvas: HTMLCanvasElement, box: HTMLElement) {
    this.canvas = canvas;
    this.box = box;
    this.still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    this.src = document.createElement("canvas");
    const sctx = this.src.getContext("2d");
    if (!sctx) throw new Error("Canvas 2D is unavailable");
    this.srcCtx = sctx;
    this.post = this.still ? null : HeroPost.create(canvas);
    this.direct = this.post ? null : canvas.getContext("2d");
    if (!this.post && !this.direct) throw new Error("No canvas context");
    canvas.style.touchAction = "pan-y";
    canvas.addEventListener("webglcontextlost", this.onLost);
    this.readTheme();
    this.mo = new MutationObserver(() => this.readTheme());
    this.mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "style"] });
    this.ro = new ResizeObserver(() => this.fit());
    this.ro.observe(box);
    this.io = new IntersectionObserver((e) => {
      this.visible = e[0]?.isIntersecting ?? true;
    });
    this.io.observe(box);
    box.addEventListener("pointerdown", this.onDown);
    box.addEventListener("pointermove", this.onMove);
    box.addEventListener("pointerup", this.onUp);
    box.addEventListener("pointercancel", this.onCancel);
    box.addEventListener("pointerleave", this.onLeave);
    this.fit();
    // The intro waits for the faces: a name that lands in a fallback font is the wrong first frame.
    void loadFonts(1500).then(() => {
      if (this.disposed) return;
      this.scene.fontsReady();
      this.ready = true;
      this.last = performance.now();
      if (this.still) {
        this.tb = STILLS[0];
        this.paint();
      }
    });
    this.raf = requestAnimationFrame(this.loop);
  }

  private readTheme(): void {
    const cs = getComputedStyle(document.documentElement);
    this.light = document.documentElement.dataset.theme === "light";
    const ink = parseColor(cs.getPropertyValue("--c-ink").trim()) ?? (this.light ? [8, 9, 11] : [230, 227, 218]);
    // The accent pinks and the grey come from tokens.css, so the hero can never drift from the site.
    const rose = token(cs, "--rose", this.light ? "#a82860" : "#c4527f");
    const rose2 = token(cs, "--rose-2", this.light ? "#a82860" : "#e58aa9");
    const fog = token(cs, "--c-fog", this.light ? "#363e43" : "#9aa3a8");
    this.scene.setLook({ ink, light: this.light, rose, rose2, fog });
    if (this.still && this.ready) this.paint();
  }

  private fit(): void {
    // Two device pixels per css pixel is plenty for hairlines and keeps 3x phones cool.
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, this.box.clientWidth);
    const h = Math.max(1, this.box.clientHeight);
    this.dpr = dpr;
    for (const c of [this.src, this.canvas]) {
      if (c === this.canvas && this.post) continue; // the post pass sizes its own canvas
      c.width = Math.floor(w * dpr);
      c.height = Math.floor(h * dpr);
    }
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    this.scene.resize(w, h, dpr);
    if (this.ready) this.paint();
  }

  private pos(e: PointerEvent): [number, number] {
    const r = this.canvas.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  }

  private readonly onDown = (e: PointerEvent): void => {
    const [x, y] = this.pos(e);
    this.down = { x, y, t: performance.now() };
    this.target = { x, y, ptr: 1, hold: 1 };
  };
  private readonly onMove = (e: PointerEvent): void => {
    const [x, y] = this.pos(e);
    this.target.x = x;
    this.target.y = y;
    this.target.ptr = 1;
    if (e.pointerType === "mouse") this.target.hold = e.buttons > 0 ? 1 : 0;
  };
  private readonly onUp = (e: PointerEvent): void => {
    const [x, y] = this.pos(e);
    const d = this.down;
    this.down = null;
    this.target.hold = 0;
    if (e.pointerType !== "mouse") this.target.ptr = 0;
    if (d && Math.hypot(x - d.x, y - d.y) < 10 && performance.now() - d.t < 450) this.climb();
  };
  private readonly onCancel = (): void => {
    this.down = null;
    this.target.hold = 0;
    this.target.ptr = 0;
  };
  private readonly onLeave = (): void => {
    this.target.ptr = 0;
    this.target.hold = 0;
  };
  private readonly onLost = (e: Event): void => {
    // Leave the canvas blank rather than throwing in the loop; a reload brings it back.
    e.preventDefault();
    this.post = null;
  };

  /** A tap: step to the next part of the story, with a cut. */
  private climb(): void {
    if (this.still) {
      this.stillIdx = (this.stillIdx + 1) % STILLS.length;
      this.tb = STILLS[this.stillIdx]!;
      this.paint();
      return;
    }
    const next = STORY.stops.find((s) => s > this.tb + 0.3) ?? STORY.stops[0];
    this.tb = next;
    this.punch = 1;
  }

  private readonly loop = (now: number): void => {
    if (this.disposed) return;
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    if (this.ready && this.visible && !document.hidden && !this.still) {
      this.tb += dt / BEAT;
      if (this.tb >= STORY.loop) this.tb = STORY.loopTo + (this.tb - STORY.loop);
      this.fx.ptr = follow(this.fx.ptr, this.target.ptr, 7, dt);
      this.fx.hold = follow(this.fx.hold, this.target.hold, this.target.hold > this.fx.hold ? 9 : 3.2, dt);
      if (this.target.ptr > 0.5) {
        this.fx.px = follow(this.fx.px, this.target.x, 14, dt);
        this.fx.py = follow(this.fx.py, this.target.y, 14, dt);
      }
      this.punch *= Math.exp(-5 * dt);
      this.paint();
    }
    this.raf = requestAnimationFrame(this.loop);
  };

  private paint(): void {
    const b = this.tb;
    const calm = this.still;
    const cutExtra = calm ? 0 : this.punch * 0.8;
    const kickExtra = calm ? 0 : this.punch;
    const fxIn: Fx = calm ? { px: -999, py: -999, ptr: 0, hold: 0 } : this.fx;
    if (this.post) {
      this.scene.render(this.srcCtx, b, fxIn, cutExtra, kickExtra);
      const f = this.scene.frame(b, cutExtra, kickExtra);
      this.post.draw(this.src, { t: performance.now() / 1000, fx: f, dpr: this.dpr, hold: fxIn.hold, ptr: fxIn.ptr, px: fxIn.px, py: fxIn.py, light: this.light });
    } else if (this.direct) {
      this.scene.render(this.direct, b, fxIn, cutExtra, kickExtra);
    }
  }

  /** Test hook: render the scene at an exact beat. */
  renderAt(b: number): void {
    this.tb = b;
    this.paint();
  }

  /** Test hook: problems found by the safe-space audit for the last frame. */
  audit(): string[] {
    return this.scene.audit();
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.io.disconnect();
    this.mo.disconnect();
    this.canvas.removeEventListener("webglcontextlost", this.onLost);
    for (const [n, f] of [["pointerdown", this.onDown], ["pointermove", this.onMove], ["pointerup", this.onUp], ["pointercancel", this.onCancel], ["pointerleave", this.onLeave]] as const) {
      this.box.removeEventListener(n, f as EventListener);
    }
    this.post?.dispose();
  }
}

/** A colour token as #rrggbb, or the fallback when the token is missing or not a six digit hex. */
function token(cs: CSSStyleDeclaration, name: string, fallback: string): string {
  const v = cs.getPropertyValue(name).trim();
  return /^#[0-9a-f]{6}$/i.test(v) ? v : fallback;
}

function parseColor(v: string): RGB | null {
  const hex = /^#([0-9a-f]{6})$/i.exec(v);
  if (hex) {
    const n = parseInt(hex[1]!, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const m = /rgba?\((\d+)[ ,]+(\d+)[ ,]+(\d+)/.exec(v);
  return m ? [+m[1]!, +m[2]!, +m[3]!] : null;
}
