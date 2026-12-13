import { useState } from "react";
import { GameRegistry } from "../core/Registry";
import type { Theory } from "../book/Theory";
import { router } from "../app/Router";
import { PlayIcon } from "../shared/Icons";

/*
  Small playable teasers, one per theory that has a bespoke one, and a "Feel / See / Prove" strip for the rest.
  They are plain DOM and SVG: crisp text, big touch targets, no canvas, no timers, and they respect reduced motion by
  having no motion beyond a state change. Add a theory's teaser by adding its slug to TEASERS.
*/

function Shell({ title, hint, children, theory }: { title: string; hint: string; children: React.ReactNode; theory: Theory }) {
  return (
    <section className="teaser" aria-label={`Try it: ${title}`}>
      <header>
        <span className="eyebrow">Try it</span>
        <h3>{title}</h3>
        <p>{hint}</p>
      </header>
      <div className="teaser-body">{children}</div>
      <a className="teaser-go" href={router.href(theory.playHref)}>
        <PlayIcon />
        <span>Now play the whole game</span>
      </a>
    </section>
  );
}

/* ---- I.1 What is a game: two shops, best replies ------------------------------------------------------------ */

const PRICE: Record<string, [number, number]> = { LL: [2, 2], LH: [4, 1], HL: [1, 4], HH: [3, 3] };

function TwoShops({ theory }: { theory: Theory }) {
  const [pick, setPick] = useState<string>("HH");
  const [best, setBest] = useState(false);
  const aBest = (col: string) => (PRICE["L" + col]![0] > PRICE["H" + col]![0] ? "L" : "H");
  const bBest = (row: string) => (PRICE[row + "L"]![1] > PRICE[row + "H"]![1] ? "L" : "H");
  const [r, c] = [pick[0]!, pick[1]!];
  const [a, b] = PRICE[pick]!;
  return (
    <Shell theory={theory} title="Two shops, one price each" hint="Tap any outcome. Shop A picks the row, shop B the column. Then ask who would change their mind.">
      <div className="tg-grid" role="grid" aria-label="Payoffs, shop A then shop B">
        <span />
        <b className="tg-h">B: Low</b>
        <b className="tg-h">B: High</b>
        {(["L", "H"] as const).map((row) => (
          <div className="tg-row" key={row}>
            <b className="tg-h">A: {row === "L" ? "Low" : "High"}</b>
            {(["L", "H"] as const).map((col) => {
              const p = PRICE[row + col]!;
              const aStar = best && aBest(col) === row;
              const bStar = best && bBest(row) === col;
              return (
                <button
                  type="button"
                  key={col}
                  className={`tg-cell${pick === row + col ? " is-pick" : ""}${aStar && bStar ? " is-eq" : ""}`}
                  onClick={() => setPick(row + col)}
                  aria-pressed={pick === row + col}
                >
                  <span className={aStar ? "star" : ""}>{p[0]}</span>
                  <i>,</i>
                  <span className={bStar ? "star" : ""}>{p[1]}</span>
                </button>
              );
            })}
          </div>
        ))}
      </div>
      <button type="button" className="btn" aria-pressed={best} onClick={() => setBest(!best)}>
        {best ? "Hide best replies" : "Show best replies"}
      </button>
      <p className="teaser-out" aria-live="polite">
        {best
          ? "The ringed cell is where nobody wants to change. Notice it is not the cell where both do best."
          : `A gets ${a}, B gets ${b}. If B stays ${c === "L" ? "Low" : "High"}, A's better choice is ${aBest(c) === "L" ? "Low" : "High"}. If A stays ${r === "L" ? "Low" : "High"}, B's is ${bBest(r) === "L" ? "Low" : "High"}.`}
      </p>
    </Shell>
  );
}

/* ---- I.2 Rationality and common knowledge: the ladder -------------------------------------------------------- */

function Ladder({ theory }: { theory: Theory }) {
  const [k, setK] = useState(0);
  const guesses = Array.from({ length: k + 1 }, (_, i) => 50 * Math.pow(2 / 3, i));
  const words = ["Everyone guesses at random: the average is 50", "I think they guess 50, so I guess two thirds of that", "I think they think that, so I go one step lower", "And so on. Each step needs one more 'I know that you know'"];
  return (
    <Shell
      theory={theory}
      title="Guess two thirds of the average"
      hint="Everyone picks a number from 0 to 100; the winner is closest to two thirds of the average. Climb the ladder of thinking."
    >
      <svg className="ladder" viewBox="0 0 300 150" role="img" aria-label={`Level ${k} guess is ${guesses[k]!.toFixed(1)}`}>
        {guesses.map((g, i) => (
          <g key={i}>
            <circle cx={150} cy={140} r={Math.max(3, g * 1.3)} className={i === k ? "ring now" : "ring"} />
          </g>
        ))}
        <text x="150" y="30" textAnchor="middle" className="ladder-n">
          {guesses[k]!.toFixed(k > 6 ? 2 : 1)}
        </text>
      </svg>
      <p className="teaser-out" aria-live="polite">
        Level {k}: {words[Math.min(k, 3)]}.
      </p>
      <div className="btnrow">
        <button type="button" className="btn btn-solid" onClick={() => setK(Math.min(12, k + 1))} disabled={k >= 12}>
          Think one level deeper
        </button>
        <button type="button" className="btn btn-quiet" onClick={() => setK(0)} disabled={k === 0}>
          Reset
        </button>
      </div>
      {k >= 5 && <p className="teaser-out">With common knowledge of rationality every step is taken: the only stable answer is 0.</p>}
    </Shell>
  );
}

/* ---- I.3 Expected utility: risk slider ---------------------------------------------------------------------- */

function Gamble({ theory }: { theory: Theory }) {
  const [r, setR] = useState(0.5);
  const u = (x: number) => Math.pow(x, r);
  const eu = 0.5 * u(120) + 0.5 * u(0);
  const sure = u(50);
  const ce = Math.pow(eu, 1 / r);
  const flip = eu > sure;
  const max = Math.max(eu, sure) * 1.05;
  const label = r < 0.95 ? "risk averse" : r > 1.05 ? "risk seeking" : "risk neutral";
  return (
    <Shell theory={theory} title="Take 50, or flip for 120?" hint="A sure 50, or a coin flip: 120 on heads, nothing on tails. The average of the flip is 60. Move your attitude to risk.">
      <label className="slider">
        <span>
          Attitude to risk <b>{label}</b>
        </span>
        <input type="range" min="0.2" max="1.6" step="0.05" value={r} onChange={(e) => setR(Number(e.target.value))} aria-valuetext={label} />
        <span className="slider-ends">
          <i>cautious</i>
          <i>bold</i>
        </span>
      </label>
      <div className="bars" aria-hidden="true">
        <div className="bar">
          <span>Sure 50</span>
          <i style={{ width: `${(sure / max) * 100}%` }} className={!flip ? "win" : ""} />
        </div>
        <div className="bar">
          <span>The flip</span>
          <i style={{ width: `${(eu / max) * 100}%` }} className={flip ? "win" : ""} />
        </div>
      </div>
      <p className="teaser-out" aria-live="polite">
        You {flip ? "take the flip" : "take the sure 50"}. The flip is worth a sure <b>{ce.toFixed(1)}</b> to you{ce < 50 ? ", less than 50" : ", more than 50"}.
        {Math.abs(r - 0.5) < 0.03 && " This is the square-root person from the worked example: 30."}
      </p>
    </Shell>
  );
}

/* ---- I.4 Normal vs extensive: the same game, two pictures ---------------------------------------------------- */

function EntryGame({ theory }: { theory: Theory }) {
  const [view, setView] = useState<"tree" | "matrix">("tree");
  const [step, setStep] = useState(0);
  const eq = (v: string) => (view === "matrix" && step > 0 && (v === "In,Acquiesce" || v === "Out,Fight") ? " is-eq" : "");
  return (
    <Shell theory={theory} title="Will the challenger enter?" hint="A challenger can enter a market or stay out. If it enters, the incumbent can fight or give in. See the same game two ways.">
      <div className="seg" role="tablist" aria-label="View">
        <button type="button" role="tab" aria-selected={view === "tree"} className={view === "tree" ? "is-on" : ""} onClick={() => setView("tree")}>
          As a tree
        </button>
        <button type="button" role="tab" aria-selected={view === "matrix"} className={view === "matrix" ? "is-on" : ""} onClick={() => setView("matrix")}>
          As a table
        </button>
      </div>
      {view === "tree" ? (
        <svg className="tree" viewBox="0 0 300 170" role="img" aria-label="Challenger chooses In or Out; after In, the incumbent chooses Fight or Acquiesce">
          <g className="edges">
            <path d="M150 20 L70 80" className={step >= 2 ? "on" : ""} />
            <path d="M150 20 L230 80" className={step >= 2 ? "dim" : ""} />
            <path d="M70 80 L30 140" className={step >= 1 ? "dim" : ""} />
            <path d="M70 80 L110 140" className={step >= 1 ? "on" : ""} />
          </g>
          <circle className="node solid" cx="150" cy="20" r="6" />
          <circle className="node" cx="70" cy="80" r="6" />
          <text x="150" y="8" textAnchor="middle">Challenger</text>
          <text x="70" y="68" textAnchor="middle">Incumbent</text>
          <text x="104" y="46" textAnchor="end" className="lab">In</text>
          <text x="196" y="46" className="lab">Out</text>
          <text x="40" y="112" textAnchor="end" className="lab">Fight</text>
          <text x="100" y="112" className="lab">Give in</text>
          <text x="230" y="98" textAnchor="middle" className="pay">1 , 2</text>
          <text x="30" y="158" textAnchor="middle" className="pay">0 , 0</text>
          <text x="110" y="158" textAnchor="middle" className="pay">2 , 1</text>
        </svg>
      ) : (
        <table className="mtable center" aria-label="Payoffs, challenger then incumbent">
          <thead>
            <tr>
              <th />
              <th>Fight</th>
              <th>Give in</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">In</th>
              <td>0 , 0</td>
              <td className={`eq${eq("In,Acquiesce")}`}>2 , 1</td>
            </tr>
            <tr>
              <th scope="row">Out</th>
              <td className={`eq${eq("Out,Fight")}`}>1 , 2</td>
              <td>1 , 2</td>
            </tr>
          </tbody>
        </table>
      )}
      <div className="btnrow">
        <button type="button" className="btn btn-solid" onClick={() => setStep((step + 1) % 3)}>
          {step === 0 ? (view === "tree" ? "Solve from the end" : "Find the stable cells") : step === 1 ? "One step back" : "Start again"}
        </button>
      </div>
      <p className="teaser-out" aria-live="polite">
        {step === 0 && "Tap the button to reason it through."}
        {step === 1 && (view === "tree" ? "If it enters, the incumbent compares 0 with 1 and gives in." : "Two cells are stable: (In, Give in) and (Out, Fight).")}
        {step === 2 && (view === "tree" ? "Knowing that, the challenger compares 1 with 2 and enters. The threat to fight was empty." : "The table cannot tell them apart. The tree can: only (In, Give in) survives the end-first test.")}
      </p>
    </Shell>
  );
}

/* ---- I.5 Zero-sum: the pie ----------------------------------------------------------------------------------- */

function Pie({ theory }: { theory: Theory }) {
  const [share, setShare] = useState(50);
  const [grow, setGrow] = useState(0);
  const pot = 100 + grow;
  const a = Math.round((share / 100) * pot);
  const b = pot - a;
  const gainA = a - 50;
  const gainB = b - 50;
  return (
    <Shell theory={theory} title="Split the pie" hint="You and a rival share a pie that starts at 100. Slide the split. Then let the pie grow and watch the total.">
      <label className="slider">
        <span>
          Your share <b>{a}</b> vs rival <b>{b}</b>
        </span>
        <input type="range" min="0" max="100" step="1" value={share} onChange={(e) => setShare(Number(e.target.value))} />
      </label>
      <div className="split" aria-hidden="true">
        <i style={{ width: `${(a / pot) * 100}%` }} />
      </div>
      <label className="slider">
        <span>
          Pie grows by <b>{grow}</b>
        </span>
        <input type="range" min="0" max="60" step="5" value={grow} onChange={(e) => setGrow(Number(e.target.value))} />
      </label>
      <p className="teaser-out" aria-live="polite">
        Your change {gainA >= 0 ? "+" : ""}
        {gainA}, rival {gainB >= 0 ? "+" : ""}
        {gainB}, together <b>{gainA + gainB >= 0 ? "+" : ""}{gainA + gainB}</b>. {grow === 0 ? "Whatever you win, they lose: zero-sum." : "Now both can gain at once: it is no longer zero-sum."}
      </p>
    </Shell>
  );
}

/* ---- every other theory: Feel, See, Prove ------------------------------------------------------------------- */

function Beats({ theory }: { theory: Theory }) {
  const mod = GameRegistry.get(theory.gameSlug);
  const beats = mod?.theory.taught ?? [];
  const [i, setI] = useState(0);
  if (!beats.length) return null;
  const b = beats[Math.min(i, beats.length - 1)]!;
  return (
    <Shell theory={theory} title="How the game teaches it" hint="Three beats, about a minute each. Tap to see what each one asks of you.">
      <div className="seg" role="tablist" aria-label="Beats">
        {beats.map((x, k) => (
          <button key={x.beat} type="button" role="tab" aria-selected={k === i} className={k === i ? "is-on" : ""} onClick={() => setI(k)}>
            {x.beat}
          </button>
        ))}
      </div>
      <p className="teaser-out beat" aria-live="polite">
        {b.text}
      </p>
    </Shell>
  );
}

const TEASERS: Record<string, (p: { theory: Theory }) => React.ReactElement> = {
  "what-is-a-game": TwoShops,
  "rationality-common-knowledge": Ladder,
  "expected-utility": Gamble,
  "normal-vs-extensive": EntryGame,
  "zero-sum": Pie,
};

export function Teaser({ theory }: { theory: Theory }) {
  const Custom = TEASERS[theory.slug];
  return Custom ? <Custom theory={theory} /> : <Beats theory={theory} />;
}
