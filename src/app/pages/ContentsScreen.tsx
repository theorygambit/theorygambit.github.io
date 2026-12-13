import { useRef } from "react";
import { library } from "../../book";
import { router } from "../Router";
import { reading } from "../stores";
import { useStore } from "../useStore";
import { useScrollMemory } from "../../ui/useScrollMemory";
import { ArrowRightIcon } from "../../shared/Icons";

export function ContentsScreen() {
  const ref = useRef<HTMLElement>(null);
  useScrollMemory(ref);
  const rd = useStore(reading);
  return (
    <main className="screen page" ref={ref}>
      <div className="col">
        <header className="page-head">
          <span className="eyebrow">Contents</span>
          <h1 className="display-s">Ten chapters, {library.total} theories</h1>
          <p className="muted">{library.readyCount} entries are written so far. The rest open as soon as their text arrives.</p>
        </header>
        <ol className="toc">
          {library.chapters.map((c) => {
            const done = c.theories.filter((t) => rd.theories[t.slug]?.done).length;
            return (
              <li key={c.id}>
                <a className="toc-item" href={router.href(c.href)}>
                  <span className="toc-n">{c.numeral}</span>
                  <span className="toc-text">
                    <span className="toc-title">{c.title}</span>
                    <span className="toc-tag">{c.meta.tagline}</span>
                    <span className="toc-meta">
                      {c.readyCount} of {c.total} written{done ? `, ${done} read` : ""}
                    </span>
                    <span className="trow-bar" aria-hidden="true">
                      <i style={{ width: `${(c.readyCount / Math.max(1, c.total)) * 100}%` }} />
                    </span>
                  </span>
                  <ArrowRightIcon />
                </a>
              </li>
            );
          })}
        </ol>
      </div>
    </main>
  );
}
