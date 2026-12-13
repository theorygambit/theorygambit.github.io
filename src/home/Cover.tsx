import { useEffect, useRef } from "react";
import { library } from "../book";
import { router } from "../app/Router";
import { reading } from "../app/stores";
import { useStore } from "../app/useStore";
import { ArrowRightIcon, PlayIcon } from "../shared/Icons";
import { Portrait } from "./Portrait";

/** The opening page: a large halftone portrait that leans toward the finger, the title, and where to go next. */
export function Cover() {
  const fig = useRef<HTMLDivElement>(null);
  const rd = useStore(reading);
  const last = rd.last ? library.theory(rd.last.slug) : undefined;
  const first = library.theories.find((t) => t.ready) ?? library.chapters[0]?.theories[0];

  useEffect(() => {
    const el = fig.current;
    if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    const on = (e: PointerEvent) => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const x = (e.clientX / innerWidth - 0.5) * 2;
        const y = (e.clientY / innerHeight - 0.5) * 2;
        el.style.setProperty("--px", x.toFixed(3));
        el.style.setProperty("--py", y.toFixed(3));
      });
    };
    window.addEventListener("pointermove", on, { passive: true });
    return () => {
      window.removeEventListener("pointermove", on);
      cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <header className="cover">
      <div className="cover-fig" ref={fig} aria-hidden="true">
        <Portrait seed={0} crop="face" tap />
      </div>
      <div className="cover-body">
        <span className="eyebrow">A book you can play</span>
        <h1 className="cover-title">
          <span>Theory</span> <em>Gambit</em>
        </h1>
        <p className="lede">
          {library.total} theories of strategy, each one written to be read and built to be played. Start anywhere.
        </p>
        <div className="btnrow">
          {last ? (
            <a className="btn btn-solid btn-big" href={router.href(last.href)} data-motion="read">
              <span>Continue {last.ref}</span>
              <ArrowRightIcon />
            </a>
          ) : (
            first && (
              <a className="btn btn-solid btn-big" href={router.href(first.href)} data-motion="read">
                <span>Begin reading</span>
                <ArrowRightIcon />
              </a>
            )
          )}
          <a className="btn btn-big" href={router.href("/games")}>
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
