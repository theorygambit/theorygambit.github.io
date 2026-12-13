import { library } from "../book";
import { router } from "../app/Router";
import { Reveal, Words } from "../reader/Reveal";
import { ArrowRightIcon } from "../shared/Icons";
import { Figure } from "./Figure";

export function Finale() {
  return (
    <section className="act act-finale" aria-labelledby="fin-h">
      <div className="finale-fig" aria-hidden="true">
        <Figure seed={2} crop="hair" title="" />
      </div>
      <Reveal>
        <h2 id="fin-h" className="display">
          Pick a door.
        </h2>
      </Reveal>
      <Words text="Read the book from the first page, jump to any theory, or go straight to the games. Everything is linked both ways." />
      <div className="btnrow">
        <a className="btn btn-solid btn-big" href={router.href("/contents")}>
          <span>Contents</span>
          <ArrowRightIcon />
        </a>
        <a className="btn btn-big" href={router.href("/search")}>
          <span>Search {library.total}</span>
        </a>
      </div>
    </section>
  );
}
