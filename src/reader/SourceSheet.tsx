import { InlineParser } from "../book/InlineParser";
import type { Theory } from "../book/Theory";
import type { SourceKind } from "../book/types";
import { toast } from "../app/Toast";
import { ArrowLeftIcon, ArrowRightIcon, ExternalIcon, ListIcon } from "../shared/Icons";
import { Sheet } from "../shared/Sheet";

export const KIND_NOTE: Record<SourceKind, string> = {
  PRIMARY: "Original paper, book, official course page or other first-hand material.",
  SECONDARY: "A survey, encyclopedia, summary or commentary about the original.",
  UNLABELLED: "The compendium does not label this source.",
};

export function KindBadge({ kind }: { kind: SourceKind }) {
  return (
    <span className={`badge badge-${kind.toLowerCase()}`}>
      <i aria-hidden="true" />
      {kind === "UNLABELLED" ? "Source" : kind.charAt(0) + kind.slice(1).toLowerCase()}
    </span>
  );
}

interface Props {
  theory: Theory;
  n: number;
  onSelect: (n: number) => void;
  onClose: () => void;
}

/** A source, as a peek over the page. Step through all of them without going back to the list. */
export function SourceSheet({ theory, n, onSelect, onClose }: Props) {
  const sources = theory.content!.sources;
  const at = sources.findIndex((s) => s.n === n);
  const s = sources[at];
  if (!s) return null;
  const prev = sources[at - 1];
  const next = sources[at + 1];

  const copy = async () => {
    const text = [s.text, ...s.urls].join(" ");
    try {
      await navigator.clipboard.writeText(text);
      toast.show("Citation copied");
    } catch {
      toast.show("Could not copy here");
    }
  };

  return (
    <Sheet
      label={`Source ${s.n} of ${sources.length}`}
      onClose={onClose}
      header={
        <span className="sheet-count">
          <span className="sheet-kicker2">Source</span>
          <b>{s.n}</b>
          <span className="sheet-of">of {sources.length}</span>
        </span>
      }
    >
      <article className="source-peek" key={s.n}>
        <KindBadge kind={s.kind} />
        <p className="source-text">{s.text}</p>
        {s.qualifier && <p className="source-qual">{s.qualifier}</p>}
        <p className="source-note">{KIND_NOTE[s.kind]}</p>
        <div className="source-actions">
          {s.urls.map((u) => (
            <a key={u} className="btn btn-solid" href={u} target="_blank" rel="noopener noreferrer">
              <span>{InlineParser.hostOf(u)}</span>
              <ExternalIcon />
            </a>
          ))}
          <button type="button" className="btn" onClick={copy}>
            Copy citation
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => {
              onClose();
              window.setTimeout(() => document.getElementById(`source-${s.n}`)?.scrollIntoView({ block: "center", behavior: "smooth" }), 300);
            }}
          >
            <ListIcon />
            <span>Show in list</span>
          </button>
        </div>
      </article>
      <nav className="sheet-nav" aria-label="Sources">
        <button type="button" className="btn btn-quiet" disabled={!prev} onClick={() => prev && onSelect(prev.n)}>
          <ArrowLeftIcon />
          <span>Previous</span>
        </button>
        <button type="button" className="btn btn-quiet" disabled={!next} onClick={() => next && onSelect(next.n)}>
          <span>Next</span>
          <ArrowRightIcon />
        </button>
      </nav>
    </Sheet>
  );
}
