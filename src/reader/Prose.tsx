import { Fragment, type ReactNode } from "react";
import { library } from "../book";
import { InlineParser, type Inline as Tok } from "../book/InlineParser";
import type { Block } from "../book/types";
import { router } from "../app/Router";
import { ArrowBothIcon, ArrowRightIcon, ExternalIcon } from "../shared/Icons";
import { useReader } from "./ReaderContext";

const WJ = "⁠";

function SourceChip({ n, bare }: { n: number; bare?: boolean }) {
  const { openSource, sourceCount } = useReader();
  if (n < 1 || n > sourceCount) return <>{n}</>;
  return (
    <>
      {WJ}
      <button type="button" className={`fn${bare ? "" : " fn-inline"}`} aria-label={`Source ${n}`} onClick={() => openSource(n)}>
        {n}
      </button>
      {WJ}
    </>
  );
}

/** The logic arrows written as -> and <-> in the source text are drawn as icons, never as font glyphs. */
function withArrows(v: string): ReactNode {
  if (!/[→↔]/.test(v)) return v;
  return v.split(/([→↔])/).map((part, k) =>
    part === "→" ? (
      <span key={k} className="ico-inline" role="img" aria-label="leads to">
        <ArrowRightIcon />
      </span>
    ) : part === "↔" ? (
      <span key={k} className="ico-inline" role="img" aria-label="and back">
        <ArrowBothIcon />
      </span>
    ) : (
      part
    ),
  );
}

function token(t: Tok, i: number): ReactNode {
  switch (t.t) {
    case "text":
      return <Fragment key={i}>{withArrows(t.v)}</Fragment>;
    case "mark":
      return (
        <span className="fn-group" key={i}>
          {t.ids.map((n, k) => (
            <SourceChip key={k} n={n} bare />
          ))}
        </span>
      );
    case "src":
      return (
        <Fragment key={i}>
          {t.word}{" "}
          {t.ids.map((n, k) => (
            <Fragment key={k}>
              {k > 0 && (t.joiners[k - 1] === "," ? ", " : ` ${t.joiners[k - 1]} `)}
              <SourceChip n={n} />
            </Fragment>
          ))}
        </Fragment>
      );
    case "xref": {
      const th = library.ref(t.numeral, t.index);
      if (!th) return <Fragment key={i}>{t.raw}</Fragment>;
      return (
        <a key={i} className="xref" href={router.href(th.href)}>
          <span className="xref-n">
            {t.numeral}.{t.index}
          </span>{" "}
          {th.title}
        </a>
      );
    }
    case "chap": {
      const ch = library.chapters.find((c) => c.numeral === t.numeral);
      if (!ch) return <Fragment key={i}>{t.raw}</Fragment>;
      return (
        <a key={i} className="xref xref-chapter" href={router.href(ch.href)}>
          {t.raw}
        </a>
      );
    }
    case "url":
      return (
        <a key={i} className="ext" href={t.href} target="_blank" rel="noopener noreferrer">
          {t.label}
          <ExternalIcon />
        </a>
      );
    case "sub":
      return (
        <Fragment key={i}>
          {t.base}
          <sub>{t.sub}</sub>
        </Fragment>
      );
    case "sup":
      return <sup key={i}>{t.sup}</sup>;
  }
}

/** Inline compendium markup as React: footnote marks, theory links, subscripts. */
export function Inline({ text }: { text: string }) {
  return <>{InlineParser.parse(text).map(token)}</>;
}

/** A leading "Label : text" on a list item, shown as a small label above the sentence. */
function splitLead(item: string): { label: string | null; rest: string } {
  const m = /^([A-Z][^:.()]{2,56}?)\s*:\s+(\S.*)$/.exec(item);
  return m ? { label: m[1]!.trim(), rest: m[2]! } : { label: null, rest: item };
}

export function BlockView({ block, variant }: { block: Block; variant?: "timeline" | "plain" }) {
  switch (block.kind) {
    case "p":
      return (
        <p className="para">
          <Inline text={block.text} />
        </p>
      );
    case "list":
      return (
        <ul className={`plist${variant === "timeline" ? " plist-timeline" : ""}`}>
          {block.items.map((it, i) => {
            const { label, rest } = splitLead(it);
            return (
              <li key={i}>
                {label && <span className="plist-l">{label}</span>}
                <span className="plist-t">
                  <Inline text={rest} />
                </span>
              </li>
            );
          })}
        </ul>
      );
    case "field":
      return (
        <div className="field">
          <span className="field-l">{block.label}</span>
          {block.text && (
            <span className="field-t">
              <Inline text={block.text} />
            </span>
          )}
        </div>
      );
    case "formula":
      return (
        <div className="plate" data-selectable>
          <pre className="formula">
            {block.lines.map((l, i) => (
              <Fragment key={i}>
                {i > 0 && "\n"}
                <Inline text={l} />
              </Fragment>
            ))}
          </pre>
        </div>
      );
    case "table":
      return (
        <div className="plate tablewrap" data-selectable>
          <table className="mtable">
            {block.head && (
              <thead>
                <tr>
                  {block.head.map((h, i) => (
                    <th key={i} scope="col">
                      <Inline text={h} />
                    </th>
                  ))}
                </tr>
              </thead>
            )}
            <tbody>
              {block.rows.map((r, i) => (
                <tr key={i}>
                  {r.map((c, j) => (
                    j === 0 && block.head ? (
                      <th key={j} scope="row">
                        <Inline text={c} />
                      </th>
                    ) : (
                      <td key={j}>
                        <Inline text={c} />
                      </td>
                    )
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
  }
}

export function Blocks({ blocks, variant }: { blocks: readonly Block[]; variant?: "timeline" | "plain" }) {
  return (
    <>
      {blocks.map((b, i) => (
        <BlockView key={i} block={b} variant={variant} />
      ))}
    </>
  );
}
