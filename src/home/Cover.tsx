import { library } from "../book";
import { router } from "../app/Router";
import { reading } from "../app/stores";
import { useStore } from "../app/useStore";
import { ArrowRightIcon, PlayIcon } from "../shared/Icons";
import { Hero } from "./Hero";

/** The opening page: the animated hero (title, hypergame levels, synthetic theories), then where to go next. */
export function Cover() {
  const rd = useStore(reading);
  const last = rd.last ? library.theory(rd.last.slug) : undefined;
  const first = library.theories.find((t) => t.ready) ?? library.chapters[0]?.theories[0];

  return (
    <header className="cover">
      <Hero />
      <div className="cover-body">
        <span className="eyebrow">A book you can play</span>
        <p className="lede">
          {library.total} theories of strategy, each one written to be read and built to be played. Start anywhere.
        </p>
        <div className="btnrow">
          {last ? (
            <a className="btn btn-solid" href={router.href(last.href)} data-motion="read">
              <span>Continue {last.ref}</span>
              <ArrowRightIcon />
            </a>
          ) : (
            first && (
              <a className="btn btn-solid" href={router.href(first.href)} data-motion="read">
                <span>Begin reading</span>
                <ArrowRightIcon />
              </a>
            )
          )}
          <a className="btn" href={router.href("/games")}>
            <PlayIcon />
            <span>Play</span>
          </a>
        </div>
        {last && <p className="cover-sub muted">{last.title}</p>}
      </div>
      <span className="cover-hint" aria-hidden="true">
        scroll
      </span>
    </header>
  );
}
