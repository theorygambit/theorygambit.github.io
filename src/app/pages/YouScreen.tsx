import { useRef } from "react";
import { library } from "../../book";
import { SECTION_BY_KEY } from "../../book/types";
import { router } from "../Router";
import { reading, readerSettings } from "../stores";
import { useStore } from "../useStore";
import { prefs, progress } from "../../core/Store";
import { theme } from "../../core/Theme";
import { useScrollMemory } from "../../ui/useScrollMemory";
import { toast } from "../Toast";
import { TextLargerIcon, TextSmallerIcon } from "../../shared/Icons";

export function YouScreen() {
  const ref = useRef<HTMLElement>(null);
  useScrollMemory(ref);
  const rd = useStore(reading);
  const rs = useStore(readerSettings);
  const pr = useStore(prefs);
  const pg = useStore(progress);
  const read = library.theories.filter((t) => rd.theories[t.slug]?.done).length;
  const begun = library.theories.filter((t) => reading.started(t.slug) && !rd.theories[t.slug]?.done);
  const last = rd.last ? library.theory(rd.last.slug) : undefined;
  const dark = theme.effective() === "dark";
  return (
    <main className="screen page" ref={ref}>
      <div className="col">
        <header className="page-head">
          <span className="eyebrow">Progress</span>
          <h1 className="display-s">Your shelf</h1>
        </header>

        <dl className="stats">
          <div>
            <dt>Read</dt>
            <dd>
              {read}
              <small> / {library.readyCount}</small>
            </dd>
          </div>
          <div>
            <dt>Played</dt>
            <dd>
              {pg.opened.length}
              <small> / {library.total}</small>
            </dd>
          </div>
          <div>
            <dt>Understood</dt>
            <dd>{pg.understood.length}</dd>
          </div>
        </dl>

        {last && (
          <a className="btn btn-solid" href={router.href(last.href)} data-motion="read">
            Continue {last.ref}, {last.title}
          </a>
        )}

        {begun.length > 0 && (
          <section>
            <h2 className="section-title">In progress</h2>
            <ul className="plain-list">
              {begun.map((t) => (
                <li key={t.slug}>
                  <a href={router.href(t.href)} data-motion="read">
                    {t.ref} {t.title}
                    <small>{Math.round(reading.fraction(t.slug) * 100)}%</small>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section>
          <h2 className="section-title">Bookmarks</h2>
          {rd.bookmarks.length === 0 ? (
            <p className="muted">Tap the bookmark in the reader to keep a place.</p>
          ) : (
            <ul className="plain-list">
              {rd.bookmarks.map((b) => {
                const t = library.theory(b.slug);
                if (!t) return null;
                return (
                  <li key={b.slug + b.section}>
                    <a href={router.href(`/theory/${b.slug}?s=${b.section}`)} data-motion="read">
                      {t.title}
                      <small>{SECTION_BY_KEY[b.section]?.title}</small>
                    </a>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section>
          <h2 className="section-title">Settings</h2>
          <div className="settings-list">
            <div className="setting">
              <span>Text size</span>
              <span className="stepper">
                <button type="button" aria-label="Smaller text" onClick={() => readerSettings.stepText(-1)}>
                  <TextSmallerIcon />
                </button>
                <button type="button" aria-label="Larger text" onClick={() => readerSettings.stepText(1)}>
                  <TextLargerIcon />
                </button>
              </span>
            </div>
            <button type="button" className="setting" role="switch" aria-checked={rs.marks} onClick={() => readerSettings.setMarks(!rs.marks)}>
              <span>Source marks in text</span>
              <span className="switch" aria-hidden="true" />
            </button>
            <button type="button" className="setting" role="switch" aria-checked={!dark} onClick={() => theme.toggle()}>
              <span>Light theme</span>
              <span className="switch" aria-hidden="true" />
            </button>
            <button type="button" className="setting" role="switch" aria-checked={pr.sound} onClick={() => prefs.setSound(!pr.sound)}>
              <span>Game sound</span>
              <span className="switch" aria-hidden="true" />
            </button>
            <button type="button" className="setting" role="switch" aria-checked={pr.haptics} onClick={() => prefs.setHaptics(!pr.haptics)}>
              <span>Haptics</span>
              <span className="switch" aria-hidden="true" />
            </button>
          </div>
          <button
            type="button"
            className="btn btn-quiet"
            onClick={() => {
              reading.reset();
              progress.reset();
              toast.show("Progress cleared");
            }}
          >
            Clear reading and game progress
          </button>
        </section>
      </div>
    </main>
  );
}
