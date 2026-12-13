import { useEffect, useMemo, useRef, useState } from "react";
import { library, } from "../../book";
import { BookSearch } from "../../book/search";
import { router } from "../Router";
import { useScrollMemory } from "../../ui/useScrollMemory";
import { TheoryRow } from "./TheoryRow";

const SUGGEST = ["nash equilibrium", "trust", "signal", "auction", "evolution", "I.3"];

export function SearchScreen({ q: initial }: { q: string }) {
  const ref = useRef<HTMLElement>(null);
  useScrollMemory(ref);
  const [q, setQ] = useState(initial);
  const index = useMemo(() => new BookSearch(library.theories), []);
  const hits = useMemo(() => index.query(q), [index, q]);
  // Keep the address in step with the box, so a search can be shared. Replace, never push.
  useEffect(() => {
    const t = window.setTimeout(() => router.go(q.trim() ? `/search?q=${encodeURIComponent(q.trim())}` : "/search", { replace: true, keepScroll: true, motion: "back" }), 350);
    return () => window.clearTimeout(t);
  }, [q]);
  return (
    <main className="screen page" ref={ref}>
      <div className="col">
        <header className="page-head">
          <span className="eyebrow">Search</span>
          <h1 className="display-s">Find a theory</h1>
        </header>
        <div className="search">
          <label className="sr-only" htmlFor="bq">
            Search all {library.total} theories
          </label>
          <input id="bq" type="search" inputMode="search" enterKeyHint="search" autoComplete="off" autoCorrect="off" spellCheck={false} placeholder={`Search ${library.total} theories`} value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {q.trim() ? (
          <>
            <p className="muted count" aria-live="polite">
              {hits.length} {hits.length === 1 ? "result" : "results"}
            </p>
            <ol className="trows">
              {hits.map((h) => (
                <TheoryRow key={h.theory.slug} t={h.theory} note={h.rank === 3 ? "Found in the text" : undefined} />
              ))}
            </ol>
            {hits.length === 0 && <p className="empty-note">Nothing matches. Try a shorter word.</p>}
          </>
        ) : (
          <div className="suggest">
            <p className="muted">Try</p>
            <div className="chips">
              {SUGGEST.map((s) => (
                <button key={s} type="button" className="chip" onClick={() => setQ(s)}>
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
