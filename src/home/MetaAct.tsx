import { useState } from "react";
import { router } from "../app/Router";
import { ArrowRightIcon, PlayIcon } from "../shared/Icons";
import { Reveal } from "../reader/Reveal";

type Move = "C" | "D";
const PAY: Record<string, [number, number]> = { CC: [3, 3], CD: [0, 5], DC: [5, 0], DD: [1, 1] };

interface Rule {
  id: string;
  name: string;
  says: string;
  /** What you (player 2) do for each move they might make. */
  reply: (m: Move) => Move;
}

const RULES: Rule[] = [
  { id: "copy", name: "Copy", says: "If you cooperate, I cooperate. If you defect, I defect.", reply: (m) => m },
  { id: "opposite", name: "Opposite", says: "If you cooperate, I defect. If you defect, I cooperate.", reply: (m) => (m === "C" ? "D" : "C") },
  { id: "allc", name: "Always give", says: "Whatever you do, I cooperate.", reply: () => "C" },
  { id: "alld", name: "Always take", says: "Whatever you do, I defect.", reply: () => "D" },
];

/** They are player 1, free to choose after seeing your rule. They take the better of their two moves. */
function theirBest(rule: Rule): { move: Move; you: number; them: number } {
  const score = (m: Move) => PAY[m + rule.reply(m)]!;
  const move: Move = score("C")[0]! > score("D")[0]! ? "C" : "D";
  const [them, you] = score(move);
  return { move, you, them };
}

/**
 * Act three, the metagame. You do not choose a move. You choose a rule about their move: "if you play X, I play Y".
 * Then they answer, and you see what the rule earned. One of the four rules is clearly best, and it is not the one
 * that sounds toughest.
 */
export function MetaAct() {
  const [tried, setTried] = useState<Record<string, number>>({});
  const [pick, setPick] = useState<Rule | null>(null);
  const done = Object.keys(tried).length === RULES.length;
  const best = done ? Math.max(...Object.values(tried)) : -1;
  const res = pick ? theirBest(pick) : null;
  return (
    <section className="act act-meta" aria-labelledby="meta-h">
      <Reveal>
        <span className="eyebrow">Metagame theory</span>
        <h2 id="meta-h" className="display">
          If you play <em>X</em>, I play <em>Y.</em>
        </h2>
        <p className="lede-s">
          You are the second player. Do not pick a move. Commit to a rule about the other player's move, then watch them answer. Try all four.
        </p>
      </Reveal>

      <div className="rules" role="radiogroup" aria-label="Choose your rule">
        {RULES.map((r) => (
          <button
            key={r.id}
            type="button"
            role="radio"
            aria-checked={pick?.id === r.id}
            className={`rule${pick?.id === r.id ? " is-on" : ""}${done && tried[r.id] === best ? " is-best" : ""}`}
            onClick={() => {
              setPick(r);
              setTried((t) => ({ ...t, [r.id]: theirBest(r).you }));
            }}
          >
            <b>{r.name}</b>
            <span>{r.says}</span>
            {tried[r.id] !== undefined && <em>{tried[r.id]}</em>}
          </button>
        ))}
      </div>

      <div className="meta-out" aria-live="polite">
        {res && pick ? (
          <>
            <div className="meta-flow" aria-hidden="true">
              <span className="disc ring" />
              <i />
              <span className="disc solid" />
            </div>
            <p>
              Your rule is <b>{pick.name.toLowerCase()}</b>. They answer by <b>{res.move === "C" ? "cooperating" : "defecting"}</b>, so you <b>{pick.reply(res.move) === "C" ? "cooperate" : "defect"}</b>.
            </p>
            <p className="meta-score">
              <span>
                You <b>{res.you}</b>
              </span>
              <span>
                They <b>{res.them}</b>
              </span>
            </p>
          </>
        ) : (
          <p className="muted">Tap a rule. The numbers are years of freedom saved, so more is better.</p>
        )}
        {done && <p className="meta-verdict">A rule that answers in kind beats one that only attacks. That is the idea Nigel Howard built metagames on: a strategy is a reply to a strategy.</p>}
      </div>

      <div className="btnrow">
        <a className="btn btn-solid" href={router.href("/theory/metagame-howard")}>
          <span>Read the metagame</span>
          <ArrowRightIcon />
        </a>
        <a className="btn" href={router.href("/g/metagame-howard")} data-motion="play">
          <PlayIcon />
          <span>Play</span>
        </a>
      </div>
    </section>
  );
}
