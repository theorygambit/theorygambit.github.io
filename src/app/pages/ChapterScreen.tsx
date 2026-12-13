import { useRef, useState } from "react";
import { library } from "../../book";
import { router } from "../Router";
import { useScrollMemory } from "../../ui/useScrollMemory";
import { Blocks } from "../../reader/Prose";
import { ArrowLeftIcon, MinusIcon, PlusIcon } from "../../shared/Icons";
import { PagerCard } from "../../shared/PagerCard";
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
          {prev && <PagerCard href={router.href(prev.href)} dir="prev" kicker={prev.numeral} title={prev.title} />}
          {next && <PagerCard href={router.href(next.href)} dir="next" kicker={next.numeral} title={next.title} />}
        </nav>
      </div>
    </main>
  );
}
