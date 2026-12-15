import { Fragment, useLayoutEffect, useRef, useState } from "react";
import type { Theory } from "../book/Theory";
import type { Block, ExampleCase, SourceItem, SourceKind, WorkedExample } from "../book/types";
import { Blocks, BlockView, Inline } from "./Prose";
import { RelationMap } from "./RelationMap";
import { Reveal, Words } from "./Reveal";
import { KIND_NOTE, KindBadge } from "./SourceSheet";
import { useReader } from "./ReaderContext";
import { ExternalIcon, SepIcon } from "../shared/Icons";
import { InlineParser } from "../book/InlineParser";

/**
 * Long text sits behind "More" so a page never opens as a wall. The text is clamped only while it is collapsed, and "More"
 * appears only when the text really is cut off. That is measured, not guessed from the number of characters, so it stays
 * right when the text size, the line spacing or the screen width change.
 */
function Clamp({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [cut, setCut] = useState(false);
  const body = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = body.current;
    if (!el || open) return;
    const measure = () => setCut(el.scrollHeight > el.clientHeight + 1);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [open, children]);
  return (
    <div className={`clamp${open ? "" : " is-clamped"}`}>
      <div className="clamp-body" ref={body}>
        {children}
      </div>
      {(cut || open) && (
        <button type="button" className="more" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? "Less" : "More"}
        </button>
      )}
    </div>
  );
}

export function Definition({ theory }: { theory: Theory }) {
  const c = theory.content!;
  return (
    <div className="definition">
      <Words text={c.definition} className="lede" />
      {c.aliases.length > 0 && (
        <p className="aliases">
          <span>Also called</span>{" "}
          {c.aliases.map((a, k) => (
            <Fragment key={a}>
              {k > 0 && <SepIcon />}
              {a}
            </Fragment>
          ))}
        </p>
      )}
    </div>
  );
}

export function Prose({ blocks }: { blocks: readonly Block[] }) {
  return (
    <div className="prose">
      {blocks.map((b, i) => (
        <Reveal key={i} className="prose-b">
          <BlockView block={b} />
        </Reveal>
      ))}
    </div>
  );
}

export function History({ blocks }: { blocks: readonly Block[] }) {
  return (
    <div className="prose">
      {blocks.map((b, i) =>
        b.kind === "list" ? (
          <ul key={i} className="plist plist-timeline">
            {b.items.map((it, k) => {
              const m = /^([A-Z][^:.()]{2,56}?)\s*:\s+(\S.*)$/.exec(it);
              return (
                <Reveal as="li" key={k}>
                  {m && <span className="plist-l">{m[1]}</span>}
                  <Clamp>
                    <span className="plist-t">
                      <Inline text={m ? m[2]! : it} />
                    </span>
                  </Clamp>
                </Reveal>
              );
            })}
          </ul>
        ) : (
          <BlockView key={i} block={b} />
        ),
      )}
    </div>
  );
}

/** The worked example, one step at a time. Tap to reveal the next line of the working. */
function Worked({ worked }: { worked: WorkedExample }) {
  const steps = worked.blocks;
  const [shown, setShown] = useState(1);
  const done = shown >= steps.length;
  return (
    <div className="worked">
      <div className="worked-head">
        <span className="eyebrow">Work it out</span>
        {worked.tag && <span className="worked-tag">{worked.tag}</span>}
      </div>
      <div className="worked-steps">
        {steps.slice(0, shown).map((b, i) => (
          <div className="worked-step" key={i}>
            <span className="worked-n">{i + 1}</span>
            <div>
              <BlockView block={b} />
            </div>
          </div>
        ))}
      </div>
      <div className="worked-bar">
        <span className="worked-count">
          {Math.min(shown, steps.length)} / {steps.length}
        </span>
        {!done && (
          <>
            <button type="button" className="btn btn-solid" onClick={() => setShown(shown + 1)}>
              Next step
            </button>
            <button type="button" className="btn btn-quiet" onClick={() => setShown(steps.length)}>
              Show all
            </button>
          </>
        )}
        {done && steps.length > 1 && (
          <button type="button" className="btn btn-quiet" onClick={() => setShown(1)}>
            Start again
          </button>
        )}
      </div>
    </div>
  );
}

export function Mathematics({ theory }: { theory: Theory }) {
  const m = theory.content!.mathematics;
  return (
    <div className="prose">
      <Blocks blocks={m.blocks} />
      {m.worked && <Worked worked={m.worked} />}
    </div>
  );
}

function ExampleCard({ e }: { e: ExampleCase }) {
  const doc = e.evidence === "DOCUMENTED";
  return (
    <article className="excard">
      <header>
        <span className={`evidence ${doc ? "is-doc" : "is-ill"}`}>
          <i aria-hidden="true" />
          {doc ? "Documented" : "Illustrative"}
        </span>
        <span className="excard-n">{e.n} / 3</span>
      </header>
      <h4 className="excard-d">{e.domain}</h4>
      {e.note && <p className="excard-note">{e.note}</p>}
      <dl>
        {e.fields.map((f, i) => (
          <div key={i}>
            <dt>{f.label}</dt>
            <dd>
              <Clamp>
                <Inline text={f.text} />
              </Clamp>
            </dd>
          </div>
        ))}
      </dl>
    </article>
  );
}

/** Three cases as a deck you swipe sideways, so they never stack into a long column. */
export function Examples({ theory }: { theory: Theory }) {
  const ex = theory.content!.examples;
  const rail = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const go = (i: number) => {
    const el = rail.current;
    if (!el) return;
    const card = el.children[i] as HTMLElement | undefined;
    card && el.scrollTo({ left: card.offsetLeft - el.offsetLeft - 16, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };
  return (
    <div className="deck">
      <div
        className="deck-rail"
        ref={rail}
        onScroll={(e) => {
          const el = e.currentTarget;
          const w = (el.children[0] as HTMLElement | undefined)?.offsetWidth ?? 1;
          setAt(Math.min(ex.length - 1, Math.max(0, Math.round(el.scrollLeft / (w + 12)))));
        }}
      >
        {ex.map((e) => (
          <ExampleCard key={e.n} e={e} />
        ))}
      </div>
      <div className="deck-dots" role="tablist" aria-label="Examples">
        {ex.map((e, i) => (
          <button key={e.n} type="button" role="tab" aria-selected={i === at} aria-label={`Example ${e.n}`} className={i === at ? "is-on" : ""} onClick={() => go(i)} />
        ))}
      </div>
      <p className="legend">
        <span className="evidence is-doc"><i aria-hidden="true" />Documented</span> a real case with a cited source.{" "}
        <span className="evidence is-ill"><i aria-hidden="true" />Illustrative</span> an invented teaching scenario.
      </p>
    </div>
  );
}

export function Relationships({ theory }: { theory: Theory }) {
  return (
    <div className="prose">
      <RelationMap theory={theory} />
      <Blocks blocks={theory.content!.relationships} />
    </div>
  );
}

export function Limitations({ blocks }: { blocks: readonly Block[] }) {
  return (
    <div className="prose">
      {blocks.map((b, i) =>
        b.kind === "list" ? (
          <ol key={i} className="myths">
            {b.items.map((it, k) => (
              <Reveal as="li" key={k}>
                <span className="myth-n">{String(k + 1).padStart(2, "0")}</span>
                <span>
                  <Inline text={it} />
                </span>
              </Reveal>
            ))}
          </ol>
        ) : (
          <BlockView key={i} block={b} />
        ),
      )}
    </div>
  );
}

export function Sources({ theory, flash }: { theory: Theory; flash: number | null }) {
  const { openSource } = useReader();
  const all = theory.content!.sources;
  const [kind, setKind] = useState<SourceKind | "ALL">("ALL");
  const counts = (k: SourceKind) => all.filter((s) => s.kind === k).length;
  const list = all.filter((s) => kind === "ALL" || s.kind === kind);
  const tabs: { id: SourceKind | "ALL"; label: string; n: number }[] = [
    { id: "ALL", label: "All", n: all.length },
    { id: "PRIMARY", label: "Primary", n: counts("PRIMARY") },
    { id: "SECONDARY", label: "Secondary", n: counts("SECONDARY") },
  ];
  return (
    <div className="sources">
      <div className="seg" role="tablist" aria-label="Filter sources">
        {tabs.filter((t) => t.id === "ALL" || t.n > 0).map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={kind === t.id} className={kind === t.id ? "is-on" : ""} onClick={() => setKind(t.id)}>
            {t.label} <b>{t.n}</b>
          </button>
        ))}
      </div>
      <p className="source-note">{kind === "ALL" ? `${KIND_NOTE.PRIMARY} ${KIND_NOTE.SECONDARY}` : KIND_NOTE[kind]}</p>
      <ol className="source-list">
        {list.map((s: SourceItem) => (
          <li key={s.n} id={`source-${s.n}`} className={flash === s.n ? "is-flash" : ""}>
            <button type="button" className="source-n" onClick={() => openSource(s.n)} aria-label={`Open source ${s.n}`}>
              {s.n}
            </button>
            <div>
              <p>{s.text}</p>
              <div className="source-meta">
                <KindBadge kind={s.kind} />
                {s.qualifier && <span className="source-qual">{s.qualifier}</span>}
                {s.urls.map((u) => (
                  <a key={u} className="ext" href={u} target="_blank" rel="noopener noreferrer">
                    {InlineParser.hostOf(u)}
                    <ExternalIcon />
                  </a>
                ))}
              </div>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
