import { flushSync } from "react-dom";
import { CHAPTERS } from "../catalog/chapters";

export type Tab = "home" | "contents" | "search" | "you" | "games";

export type Route =
  | { name: "home" }
  | { name: "contents" }
  | { name: "chapter"; id: string }
  | { name: "theory"; slug: string; section: string | null }
  | { name: "search"; q: string }
  | { name: "you" }
  | { name: "games" }
  | { name: "gamesChapter"; id: string }
  | { name: "game"; slug: string }
  | { name: "notfound"; path: string };

const CHAPTER_IDS = new Set<string>(CHAPTERS.map((c) => c.id));

/** The tab a route belongs to, so the bar can light the right one while you are deep inside it. */
export function tabOf(route: Route): Tab {
  switch (route.name) {
    case "home":
    case "notfound":
      return "home";
    case "contents":
    case "chapter":
    case "theory":
      return "contents";
    case "search":
      return "search";
    case "you":
      return "you";
    default:
      return "games";
  }
}

type Motion = "tab" | "deeper" | "play" | "read" | "back";

/**
 * Clean path routing for the whole site, base-path aware.
 *
 *   /                      home
 *   /contents              the table of contents (ten chapters)
 *   /chapter/<id>          one chapter of the book
 *   /theory/<slug>         one theory: the reader (?s=<section> opens at a part)
 *   /search                search across theories
 *   /you                   progress, bookmarks and reading settings
 *   /games                 the games hub
 *   /games/<chapter>       the games of one chapter
 *   /g/<slug>              one game (the old address, kept so every earlier link still works)
 *
 * GitHub Pages has no rewrites, so deep links rely on 404.html (the build copies index.html to it, see
 * vite.config.ts). The app then reads location.pathname. Older /#/g/<slug> and /c/<chapter> links are upgraded.
 *
 * Going back. Every in-app navigation records its depth in history.state. back() uses the browser history when
 * the previous screen is ours, so the list you came from returns exactly as you left it, scroll included. When
 * a page was opened by a link (depth 0) there is nothing behind it, so back() climbs to the given parent.
 */
export class AppRouter {
  /** "" for a site served from the domain root, "/repo" for a project page. */
  readonly base: string = (import.meta.env.BASE_URL ?? "/").replace(/\/+$/, "");
  private snapshot: Route;
  private readonly listeners = new Set<() => void>();
  private readonly scrolls = new Map<string, number>();

  constructor() {
    const legacy = location.hash.match(/^#\/g\/([a-z0-9-]+)/);
    if (legacy) history.replaceState({ i: 0 }, "", `${this.base}/g/${legacy[1]}${location.search}`);
    else if (location.hash === "#/" || location.hash === "#") history.replaceState({ i: 0 }, "", `${this.base}/${location.search}`);
    else if (history.state?.i === undefined) history.replaceState({ i: 0 }, "");
    // We restore scroll ourselves, per screen. The browser's guess is wrong for a fixed-body app.
    if ("scrollRestoration" in history) history.scrollRestoration = "manual";
    this.snapshot = this.parse();
    window.addEventListener("popstate", () => this.commit(() => this.sync(), "back"));
    // Plain same-origin links navigate without a reload.
    document.addEventListener("click", (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as HTMLElement | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target || a.origin !== location.origin || a.hasAttribute("download")) return;
      if (!this.owns(a.pathname)) return;
      e.preventDefault();
      this.go(a.pathname + a.search, { motion: a.dataset.motion as Motion | undefined });
    });
  }

  /** Prefix a site path ("/theory/x") with the base. Use for every href. */
  href(path: string): string {
    return this.base + path;
  }

  private stripBase(pathname: string): string {
    const p = this.base && pathname.startsWith(this.base) ? pathname.slice(this.base.length) : pathname;
    return p === "" ? "/" : p.replace(/\/+$/, "") || "/";
  }

  private owns(pathname: string): boolean {
    if (this.base && !pathname.startsWith(this.base)) return false;
    return this.parsePath(this.stripBase(pathname), "").name !== "notfound";
  }

  private parse(): Route {
    return this.parsePath(this.stripBase(location.pathname), location.search);
  }

  /** Pure, for tests. */
  parsePath(path: string, search: string): Route {
    const q = new URLSearchParams(search);
    if (path === "/") return { name: "home" };
    if (path === "/contents") return { name: "contents" };
    if (path === "/search") return { name: "search", q: q.get("q") ?? "" };
    if (path === "/you") return { name: "you" };
    if (path === "/games") return { name: "games" };
    let m = path.match(/^\/chapter\/([a-z0-9-]+)$/);
    if (m) return CHAPTER_IDS.has(m[1]!) ? { name: "chapter", id: m[1]! } : { name: "notfound", path };
    m = path.match(/^\/theory\/([a-z0-9-]+)$/);
    if (m) return { name: "theory", slug: m[1]!, section: q.get("s") };
    m = path.match(/^\/games\/([a-z0-9-]+)$/);
    if (m) return CHAPTER_IDS.has(m[1]!) ? { name: "gamesChapter", id: m[1]! } : { name: "notfound", path };
    m = path.match(/^\/g\/([a-z0-9-]+)$/);
    if (m) return { name: "game", slug: m[1]! };
    // The first version of the app listed a chapter's games at /c/<chapter>.
    m = path.match(/^\/c\/([a-z0-9-]+)$/);
    if (m && CHAPTER_IDS.has(m[1]!)) return { name: "gamesChapter", id: m[1]! };
    return { name: "notfound", path };
  }

  private sync(): void {
    this.snapshot = this.parse();
    this.listeners.forEach((l) => l());
  }

  private depth(): number {
    return (history.state as { i?: number } | null)?.i ?? 0;
  }

  /** Run a screen change, with a view transition when the browser has one and the person allows motion. */
  private commit(change: () => void, motion: Motion): void {
    const doc = document as Document & { startViewTransition?: (cb: () => void) => { finished: Promise<void> } };
    const calm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (!doc.startViewTransition || calm) {
      change();
      return;
    }
    const root = document.documentElement;
    root.dataset.vt = motion;
    try {
      const t = doc.startViewTransition(() => flushSync(change));
      void t.finished.finally(() => delete root.dataset.vt);
    } catch {
      delete root.dataset.vt;
      change();
    }
  }

  go(url: string, opts: { replace?: boolean; keepScroll?: boolean; motion?: Motion } = {}): void {
    const full = url.startsWith(this.base + "/") || url === this.base ? url : this.href(url);
    if (full === location.pathname + location.search) return;
    const path = full.split("?")[0]!;
    const before = this.snapshot;
    const run = () => {
      if (opts.replace) history.replaceState({ i: this.depth() }, "", full);
      else {
        // Arriving fresh at a screen starts at its top; only going back restores a position.
        if (!opts.keepScroll) this.scrolls.delete(path);
        history.pushState({ i: this.depth() + 1 }, "", full);
      }
      this.sync();
    };
    const after = this.parsePath(this.stripBase(path), full.includes("?") ? full.slice(full.indexOf("?")) : "");
    const motion: Motion =
      opts.motion ??
      (after.name === "game" ? "play" : before.name === "game" && after.name === "theory" ? "read" : tabOf(before) !== tabOf(after) ? "tab" : "deeper");
    this.commit(run, motion);
  }

  readonly subscribe = (l: () => void): (() => void) => {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  };

  readonly getSnapshot = (): Route => this.snapshot;

  /** Back to the screen we came from, or up to `parent` (a site path) when there is none. */
  back(parent: string): void {
    if (this.depth() > 0) history.back();
    else this.go(parent, { replace: true, motion: "back" });
  }

  // Convenience builders, all returning site paths without the base.
  static theory(slug: string, section?: string): string {
    return `/theory/${slug}${section ? `?s=${section}` : ""}`;
  }
  static chapter(id: string): string {
    return `/chapter/${id}`;
  }
  static game(slug: string): string {
    return `/g/${slug}`;
  }
  static gamesChapter(id: string): string {
    return `/games/${id}`;
  }

  remember(path: string, y: number): void {
    this.scrolls.set(path, y);
  }

  recall(path: string): number {
    return this.scrolls.get(path) ?? 0;
  }
}

export const router = new AppRouter();
