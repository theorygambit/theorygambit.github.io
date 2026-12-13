import { useRef, useState } from "react";
import { library } from "../../book";
import { router } from "../Router";
import { useScrollMemory } from "../../ui/useScrollMemory";
import { Blocks } from "../../reader/Prose";
import { ArrowLeftIcon, ArrowRightIcon, MinusIcon, PlusIcon } from "../../shared/Icons";
import { NotFoundScreen } from "./NotFound";
import { TheoryRow } from "./TheoryRow";

export function BookChapterScreen({ id }: { id: string }) {
  const ref = useRef<HTMLElement>(null);
  useScrollMemory(ref);
  const [open, setOpen] = useState(false);
  const c = library.chapter(id);
  if (!c) return <NotFoundScreen />;
  const at = library.chapters.indexOf(c);
  const prev = library.chapters[at - 1];
  const next = library.chapters[at + 1];
  const intro = c.intro;
  return (
    <main className="screen page" ref={ref}>
      <div className="col">
        <div className="top-bar">
          <button className="link-btn" type="button" onClick={() => router.back("/contents")}>
            <ArrowLeftIcon />
            <span>Contents</span>
          </button>
          <span className="top-bar-n">
            {c.numeral} of {library.chapters.length}
          </span>
        </div>
        <header className="page-head">
          <span className="eyebrow">Chapter {c.numeral}</span>
          <h1 className="display-s">{c.title}</h1>
          <p className="lede-s">{c.meta.promise}</p>
        </header>
        {intro && (
          <section className="intro">
            <button type="button" className="intro-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
              <span>Chapter introduction</span>
              {open ? <MinusIcon /> : <PlusIcon />}
            </button>
            {open && (
              <div className="prose">
                <Blocks blocks={intro.blocks} />
              </div>
            )}
          </section>
        )}
        <ol className="trows">
          {c.theories.map((t) => (
            <TheoryRow key={t.slug} t={t} />
          ))}
        </ol>
        <nav className="pager" aria-label="Other chapters">
          {prev ? (
            <a href={router.href(prev.href)}>
              <small>Previous</small>
              {prev.numeral}. {prev.title}
            </a>
          ) : (
            <span />
          )}
          {next ? (
            <a href={router.href(next.href)}>
              <small>Next</small>
              {next.numeral}. {next.title}
              <ArrowRightIcon />
            </a>
          ) : (
            <span />
          )}
        </nav>
      </div>
    </main>
  );
}
