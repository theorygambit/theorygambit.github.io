import { useState } from "react";
import { library } from "../book";
import type { Theory } from "../book/Theory";
import { router } from "../app/Router";
import { reading } from "../app/stores";
import { useStore } from "../app/useStore";
import { Reveal } from "../reader/Reveal";
import { ArrowRightIcon, PlayIcon } from "../shared/Icons";
import { Sheet } from "../shared/Sheet";

/** The whole book as 118 dots, ten rows. A filled dot has its text, a ring is on its way. Tap any of them. */
export function WallAct() {
  const [pick, setPick] = useState<Theory | null>(null);
  const rd = useStore(reading);
  return (
    <section className="act act-wall" aria-labelledby="wall-h">
      <Reveal>
        <span className="eyebrow">The whole map</span>
        <h2 id="wall-h" className="display">
          <em>{library.total}</em> theories.
          <br />
          {library.readyCount} to read now.
        </h2>
        <p className="lede-s">Every dot is a theory and every theory has a game. Filled dots have their full entry. Rings are on the way, and already playable.</p>
      </Reveal>
      <ol className="wall">
        {library.chapters.map((c) => (
          <li key={c.id}>
            <a className="wall-n" href={router.href(c.href)} aria-label={`Chapter ${c.numeral}: ${c.title}`}>
              {c.numeral}
            </a>
            <div className="wall-dots">
              {c.theories.map((t) => {
                const f = rd.theories[t.slug];
                return (
                  <button
                    key={t.slug}
                    type="button"
                    className={`dot${t.ready ? " is-ready" : ""}${f?.done ? " is-done" : f && f.max > 0.02 ? " is-begun" : ""}`}
                    aria-label={`${t.ref} ${t.title}${t.ready ? "" : ", full entry soon"}`}
                    onClick={() => setPick(t)}
                  />
                );
              })}
            </div>
          </li>
        ))}
      </ol>
      <p className="legend">
        <span className="dot is-ready" aria-hidden="true" /> ready <span className="dot is-done" aria-hidden="true" /> read <span className="dot" aria-hidden="true" /> soon
      </p>
      {pick && (
        <Sheet label={pick.title} onClose={() => setPick(null)} header={<span className="sheet-count">{pick.ref}</span>}>
          <div className="peek">
            <h3 className="title-s">{pick.title}</h3>
            <p className="muted">{pick.idea}</p>
            <div className="btnrow">
              <a className="btn btn-solid" href={router.href(pick.href)}>
                <span>{pick.ready ? "Read" : "Preview"}</span>
                <ArrowRightIcon />
              </a>
              <a className="btn" href={router.href(pick.playHref)} data-motion="play">
                <PlayIcon />
                <span>Play</span>
              </a>
            </div>
          </div>
        </Sheet>
      )}
    </section>
  );
}
