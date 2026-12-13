import { library } from "../book";
import type { Theory } from "../book/Theory";
import { GameRegistry } from "../core/Registry";
import { progress } from "../core/Store";
import { router } from "../app/Router";
import { useStore } from "../app/useStore";
import { Glyph } from "../shared/Glyph";
import { ArrowLeftIcon, ArrowRightIcon, LockIcon, PlayIcon, SepIcon } from "../shared/Icons";
import { Teaser } from "./Teasers";

/**
 * What a theory shows before its text exists. It is a real page: the idea, a taste of how the game teaches it, the game
 * itself, and the way to the nearest theory that is ready. It never claims content it does not have.
 */
export function LockedTheory({ theory }: { theory: Theory }) {
  const ch = library.chapterOf(theory);
  const mod = GameRegistry.get(theory.gameSlug);
  const prog = useStore(progress);
  const understood = prog.understood.includes(theory.gameSlug);
  const nextReady = library.nextReady(theory) ?? library.theories.find((t) => t.ready);
  const prev = library.prev(theory);
  const next = library.next(theory);
  return (
    <main className="screen page locked" data-selectable>
      <div className="col">
        <div className="read-bar static">
          <a className="icon-btn" href={router.href(ch.href)} aria-label={`Back to Chapter ${ch.numeral}`}>
            <ArrowLeftIcon />
          </a>
          <span className="read-bar-t">
            {theory.ref}
            <SepIcon />
            {ch.title}
          </span>
        </div>
        <header className="opening">
          <span className="opening-num" aria-hidden="true">
            {ch.numeral}
          </span>
          <span className="eyebrow">
            Chapter {ch.numeral}
            <SepIcon />
            {theory.ref}
          </span>
          <h1 className="title">{theory.title}</h1>
          <p className="lede lede-s">{theory.idea}</p>
          <div className="lockline">
            <LockIcon />
            <span>
              The full entry is on its way. Nine parts: definition, plain language, history, mathematics, examples, sources.
            </span>
          </div>
          <div className="btnrow">
            <a className="btn btn-solid" href={router.href(theory.playHref)} data-motion="play">
              <PlayIcon />
              <span>Play the game</span>
            </a>
            {understood && <span className="chip">You have proved it</span>}
          </div>
        </header>

        <Teaser theory={theory} />

        {mod && (
          <section className="part">
            <header className="part-h">
              <span className="part-n">
                <Glyph slug={theory.slug} size={28} />
              </span>
              <div>
                <h2>Remember</h2>
                <p>One line to keep while the full entry arrives.</p>
              </div>
            </header>
            <p className="para pull">{mod.theory.remember}</p>
          </section>
        )}

        <section className="part">
          <div className="chapter-dots" aria-label={`Chapter ${ch.numeral}: ${ch.readyCount} of ${ch.total} open`}>
            {ch.theories.map((t) => (
              <a key={t.slug} className={`cdot${t.ready ? " is-ready" : ""}${t.slug === theory.slug ? " is-here" : ""}`} href={router.href(t.href)} aria-label={`${t.ref} ${t.title}${t.ready ? "" : ", opens soon"}`} />
            ))}
          </div>
          <p className="muted">
            {ch.readyCount} of {ch.total} theories in this chapter are open to read.
          </p>
          {nextReady && (
            <a className="card-link" href={router.href(nextReady.href)}>
              <span className="eyebrow">Read something now</span>
              <b>{nextReady.title}</b>
              <ArrowRightIcon />
            </a>
          )}
        </section>

        <nav className="pager" aria-label="Neighbouring theories">
          {prev ? (
            <a href={router.href(prev.href)}>
              <ArrowLeftIcon />
              <span>
                <i>{prev.ref}</i>
                {prev.title}
              </span>
            </a>
          ) : (
            <span />
          )}
          {next && (
            <a href={router.href(next.href)} className="next">
              <span>
                <i>{next.ref}</i>
                {next.title}
              </span>
              <ArrowRightIcon />
            </a>
          )}
        </nav>
      </div>
    </main>
  );
}
