import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { library } from "../book";
import type { Theory } from "../book/Theory";
import { SECTIONS, type SectionKey } from "../book/types";
import { NotFoundScreen } from "../app/pages/NotFound";
import { chrome, useAutoHideTabs } from "../app/chrome";
import { router } from "../app/Router";
import { reading, readerSettings } from "../app/stores";
import { toast } from "../app/Toast";
import { useStore } from "../app/useStore";
import { progress } from "../core/Store";
import { Glyph } from "../shared/Glyph";
import { ArrowLeftIcon, ArrowRightIcon, BookmarkIcon, CheckIcon, ListIcon, PlayIcon, SepIcon, TextSizeIcon } from "../shared/Icons";
import { LockedTheory } from "./LockedTheory";
import { ReaderContext } from "./ReaderContext";
import { ReaderMenu } from "./ReaderMenu";
import { Definition, Examples, History, Limitations, Mathematics, Prose, Relationships, Sources } from "./Sections";
import { SourceSheet } from "./SourceSheet";
import { Teaser } from "./Teasers";
import { Portrait } from "../home/Portrait";

export function TheoryScreen({ slug, section }: { slug: string; section: string | null }) {
  const theory = library.theory(slug);
  if (!theory) return <NotFoundScreen what="That theory is not in the book." />;
  return theory.ready ? <Reader key={slug} theory={theory} section={section} /> : <LockedTheory theory={theory} />;
}

function body(key: SectionKey, theory: Theory, flash: number | null): ReactNode {
  const c = theory.content!;
  switch (key) {
    case "definition":
      return <Definition theory={theory} />;
    case "explanation":
      return <Prose blocks={c.explanation} />;
    case "problem":
      return <Prose blocks={c.problem} />;
    case "history":
      return <History blocks={c.history} />;
    case "mathematics":
      return <Mathematics theory={theory} />;
    case "examples":
      return <Examples theory={theory} />;
    case "relationships":
      return <Relationships theory={theory} />;
    case "limitations":
      return <Limitations blocks={c.limitations} />;
    case "sources":
      return <Sources theory={theory} flash={flash} />;
  }
}

function Reader({ theory, section }: { theory: Theory; section: string | null }) {
  const ref = useRef<HTMLElement>(null);
  const bar = useRef<HTMLElement>(null);
  const [cur, setCur] = useState<SectionKey>("definition");
  const [src, setSrc] = useState<number | null>(null);
  const [menu, setMenu] = useState<null | "jump" | "text">(null);
  const [fab, setFab] = useState(false);
  const [far, setFar] = useState(0);
  const rd = useStore(reading);
  const settings = useStore(readerSettings);
  const chromeState = useStore(chrome);
  const prog = useStore(progress);
  const ch = library.chapterOf(theory);
  const content = theory.content!;
  const path = location.pathname;
  useAutoHideTabs(ref);

  const jump = useCallback((key: SectionKey, smooth = true) => {
    const el = ref.current;
    const target = el?.querySelector<HTMLElement>(`[data-section="${key}"]`);
    if (!el || !target) return;
    const top = target.getBoundingClientRect().top - el.getBoundingClientRect().top + el.scrollTop - 112;
    el.scrollTo({ top: Math.max(0, top), behavior: smooth && !matchMedia("(prefers-reduced-motion: reduce)").matches ? "smooth" : "auto" });
  }, []);

  // Where to start: a deep link to a part, the place you left when coming Back, or the top.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const wanted = SECTIONS.find((s) => s.key === section)?.key;
    if (wanted) jump(wanted, false);
    else el.scrollTop = router.recall(path);
    return () => router.remember(path, el.scrollTop);
  }, [jump, path, section]);

  // Progress: one passive listener, work done once per frame, React told only when something it shows changes.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let frame = 0;
    let saveTimer = 0;
    let curKey: SectionKey = "definition";
    let fabOn = false;
    let lastFar = 0;
    const measure = () => {
      frame = 0;
      const max = Math.max(1, el.scrollHeight - el.clientHeight);
      const f = Math.min(1, el.scrollTop / max);
      bar.current?.style.setProperty("--p", f.toFixed(4));
      const top = el.getBoundingClientRect().top;
      let k: SectionKey = "definition";
      for (const s of el.querySelectorAll<HTMLElement>("[data-section]")) {
        if (s.getBoundingClientRect().top - top < el.clientHeight * 0.38) k = s.dataset.section as SectionKey;
      }
      if (k !== curKey) {
        curKey = k;
        setCur(k);
      }
      const on = el.scrollTop > 420 && f < 0.94;
      if (on !== fabOn) {
        fabOn = on;
        setFab(on);
      }
      const fr = Math.max(lastFar, f);
      if (fr - lastFar > 0.02) {
        lastFar = fr;
        setFar(fr);
      }
      window.clearTimeout(saveTimer);
      saveTimer = window.setTimeout(() => reading.save(theory.slug, Math.max(reading.fraction(theory.slug), f), curKey), 500);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    measure();
    return () => {
      el.removeEventListener("scroll", onScroll);
      if (frame) cancelAnimationFrame(frame);
      window.clearTimeout(saveTimer);
      const max = Math.max(1, el.scrollHeight - el.clientHeight);
      if (el.scrollTop > 40) reading.save(theory.slug, Math.max(reading.fraction(theory.slug), el.scrollTop / max), curKey);
    };
  }, [theory.slug]);

  // Keep the screen awake while reading, when asked and when the browser can.
  useEffect(() => {
    if (!settings.awake || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let gone = false;
    const take = () => void navigator.wakeLock.request("screen").then((l) => (gone ? void l.release() : (lock = l))).catch(() => undefined);
    take();
    const vis = () => document.visibilityState === "visible" && take();
    document.addEventListener("visibilitychange", vis);
    return () => {
      gone = true;
      document.removeEventListener("visibilitychange", vis);
      void lock?.release();
    };
  }, [settings.awake]);

  // The rail follows the reader: keep the current chip in view.
  useEffect(() => {
    document.querySelector<HTMLElement>(".rail .is-on")?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [cur]);

  const ctx = useMemo(() => ({ theory, openSource: (n: number) => setSrc(n), sourceCount: content.sources.length }), [theory, content.sources.length]);
  const marked = rd.bookmarks.some((b) => b.slug === theory.slug && b.section === cur);
  const next = library.next(theory);
  const prev = library.prev(theory);
  const understood = prog.understood.includes(theory.gameSlug);
  const info = SECTIONS.find((s) => s.key === cur)!;

  return (
    <ReaderContext.Provider value={ctx}>
      <main className="screen read" ref={ref} data-selectable>
        <header className="read-bar" ref={bar}>
          <button type="button" className="icon-btn" aria-label={`Back to Chapter ${ch.numeral}`} onClick={() => router.back(ch.href)}>
            <ArrowLeftIcon />
          </button>
          <span className="read-bar-t">
            <b>{theory.ref}</b> {theory.title}
          </span>
          <button
            type="button"
            className="icon-btn"
            aria-label={marked ? `Remove bookmark in ${info.short}` : `Bookmark ${info.short}`}
            aria-pressed={marked}
            onClick={() => toast.show(reading.toggleBookmark(theory.slug, cur) ? `Bookmarked: ${info.short}` : "Bookmark removed")}
          >
            <BookmarkIcon on={marked} />
          </button>
          <button type="button" className="icon-btn" aria-label="Text settings" onClick={() => setMenu("text")}>
            <TextSizeIcon />
          </button>
          <i className="read-progress" aria-hidden="true" />
        </header>

        <div className="col">
          <header className="opening">
            <span className="opening-num" aria-hidden="true">
              {ch.numeral}
            </span>
            <Portrait seed={theory.number} crop="face" frame="opening" every={0} className="opening-fig" />
            <a className="eyebrow" href={router.href(ch.href)}>
              Chapter {ch.numeral}
              <SepIcon />
              {ch.title}
            </a>
            <h1 className="title">{theory.title}</h1>
            <ul className="meta">
              <li>{theory.ref}</li>
              <li>Level {theory.level}</li>
              <li>{theory.minutes} min read</li>
              <li>{content.status.toLowerCase()}</li>
            </ul>
            <div className="btnrow">
              <a className="btn btn-solid" href={router.href(theory.playHref)} data-motion="play">
                <PlayIcon />
                <span>Play the game</span>
              </a>
              {understood && (
                <span className="chip chip-done">
                  <CheckIcon />
                  <span>You have proved it</span>
                </span>
              )}
            </div>
          </header>

          <nav className="rail" aria-label="Parts of this entry">
            <div className="rail-in">
              {SECTIONS.map((s) => (
                <button key={s.key} type="button" className={s.key === cur ? "is-on" : ""} aria-current={s.key === cur ? "true" : undefined} onClick={() => jump(s.key)}>
                  <i>{s.n}</i>
                  <span>{s.short}</span>
                </button>
              ))}
              <button type="button" className="rail-more" aria-label="All parts" onClick={() => setMenu("jump")}>
                <ListIcon />
              </button>
            </div>
          </nav>

          {SECTIONS.map((s) => (
            <section key={s.key} id={s.key} data-section={s.key} className={`part part-${s.key}`} aria-labelledby={`h-${s.key}`}>
              {s.key !== "definition" && (
                <header className="part-h">
                  <span className="part-n" aria-hidden="true">
                    {s.n}
                  </span>
                  <div>
                    <h2 id={`h-${s.key}`}>{s.title}</h2>
                    <p>{s.kicker}</p>
                  </div>
                </header>
              )}
              {s.key === "definition" && (
                <h2 id="h-definition" className="sr-only">
                  {s.title}
                </h2>
              )}
              {body(s.key, theory, src)}
              {s.key === "definition" && <Teaser theory={theory} />}
            </section>
          ))}

          <section className="finale">
            <Glyph slug={theory.slug} size={64} />
            <span className="eyebrow">Your turn</span>
            <h2 className="title-s">Now feel it, see it, prove it.</h2>
            <p className="muted">{theory.idea}</p>
            <a className="btn btn-solid" href={router.href(theory.playHref)} data-motion="play">
              <PlayIcon />
              <span>Play the game</span>
            </a>
          </section>

          <nav className="pager" aria-label="Neighbouring theories">
            {prev ? (
              <a href={router.href(prev.href)}>
                <ArrowLeftIcon />
                <span>
                  <i>{prev.ref}</i>
                  {prev.title}
                </span>
              </a>
            ) : (
              <span />
            )}
            {next && (
              <a href={router.href(next.href)} className="next">
                <span>
                  <i>
                    {next.ref}
                    {!next.ready && (
                      <>
                        <SepIcon />
                        soon
                      </>
                    )}
                  </i>
                  {next.title}
                </span>
                <ArrowRightIcon />
              </a>
            )}
          </nav>
        </div>
      </main>

      {fab && !src && !menu && (
        <a className={`fab${chromeState.tabsHidden ? " is-low" : ""}`} href={router.href(theory.playHref)} data-motion="play">
          <PlayIcon />
          <span>Play</span>
        </a>
      )}
      {src !== null && <SourceSheet theory={theory} n={src} onSelect={setSrc} onClose={() => setSrc(null)} />}
      {menu && <ReaderMenu initial={menu} current={cur} furthest={far} onJump={(k) => jump(k)} onClose={() => setMenu(null)} />}
    </ReaderContext.Provider>
  );
}
