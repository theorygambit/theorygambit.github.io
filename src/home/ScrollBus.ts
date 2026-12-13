/** One passive scroll listener shared by every act, and a per-frame tick. Acts ask for what they need. */
export class ScrollBus {
  private readonly subs = new Set<() => void>();
  private frame = 0;
  private readonly onScroll = () => {
    if (!this.frame) {
      this.frame = requestAnimationFrame(() => {
        this.frame = 0;
        this.subs.forEach((s) => s());
      });
    }
  };

  private readonly el: HTMLElement;

  constructor(el: HTMLElement) {
    this.el = el;
    el.addEventListener("scroll", this.onScroll, { passive: true });
    window.addEventListener("resize", this.onScroll);
  }

  subscribe(fn: () => void): () => void {
    this.subs.add(fn);
    return () => this.subs.delete(fn);
  }

  /** 0 when the top of `target` meets the bottom of the screen, 1 when its bottom leaves the top. */
  through(target: Element): number {
    const r = target.getBoundingClientRect();
    const h = this.el.clientHeight;
    return Math.min(1, Math.max(0, (h - r.top) / (h + r.height)));
  }

  /** For a tall section with a pinned stage: 0 at the moment it pins, 1 at the moment it lets go. */
  pinned(target: Element): number {
    const r = target.getBoundingClientRect();
    const span = Math.max(1, r.height - this.el.clientHeight);
    return Math.min(1, Math.max(0, -r.top / span));
  }

  dispose(): void {
    this.el.removeEventListener("scroll", this.onScroll);
    window.removeEventListener("resize", this.onScroll);
    if (this.frame) cancelAnimationFrame(this.frame);
    this.subs.clear();
  }
}
