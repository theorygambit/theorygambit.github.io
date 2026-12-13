import { useMemo, useState } from "react";
import { Curriculum } from "../catalog/curriculum";
import { router } from "../app/Router";
import { Reveal } from "../reader/Reveal";
import { Glyph } from "../shared/Glyph";
import { ArrowRightIcon, PlayIcon } from "../shared/Icons";
import { Haptics } from "../core/Haptics";

const DECOYS: Record<string, string[]> = {
  "synthesis-frames": ["chicken", "dictator"],
  "synthesis-board": ["chicken", "prisoners-dilemma"],
};

/**
 * Act four, the synthetic game. Pick the ingredients; the right ones fall into orbit and, when the set is complete,
 * fuse into one game. The wrong ones bounce. The recipe is the real one the curriculum ends with.
 */
export function SynthAct() {
  const [mode, setMode] = useState<"synthesis-frames" | "synthesis-board">("synthesis-frames");
  const [taken, setTaken] = useState<string[]>([]);
  const [bad, setBad] = useState<string | null>(null);
  const target = Curriculum.get(mode)!;
  const recipe = target.mixes;
  const tray = useMemo(() => {
    const all = [...recipe, ...(DECOYS[mode] ?? [])];
    // a fixed shuffle, so the tray does not rearrange between renders
    return all.map((s, i) => ({ s, k: Math.sin((i + 1) * 91.7 + mode.length) })).sort((a, b) => a.k - b.k).map((x) => x.s);
  }, [mode, recipe]);
  const fused = recipe.every((s) => taken.includes(s));
  const set = (m: typeof mode) => {
    setMode(m);
    setTaken([]);
    setBad(null);
  };
  const tap = (slug: string) => {
    if (fused || taken.includes(slug)) return;
    if (recipe.includes(slug)) {
      Haptics.tick();
      setTaken([...taken, slug]);
    } else {
      Haptics.warn();
      setBad(slug);
      window.setTimeout(() => setBad(null), 520);
    }
  };
  return (
    <section className="act act-synth" aria-labelledby="synth-h">
      <Reveal>
        <span className="eyebrow">The synthetic game</span>
        <h2 id="synth-h" className="display">
          Mix theories into <em>one game.</em>
        </h2>
        <p className="lede-s">Some games are built from other theories. Tap the ingredients that belong. {recipe.length} of the {tray.length} do.</p>
      </Reveal>

      <div className="seg" role="tablist" aria-label="Choose a synthetic game">
        {(["synthesis-frames", "synthesis-board"] as const).map((m) => (
          <button key={m} type="button" role="tab" aria-selected={mode === m} className={mode === m ? "is-on" : ""} onClick={() => set(m)}>
            {Curriculum.get(m)!.name}
          </button>
        ))}
      </div>

      <div className={`crucible${fused ? " is-fused" : ""}`} aria-live="polite">
        <svg viewBox="0 0 200 200" aria-hidden="true">
          <circle className="cr-ring" cx="100" cy="100" r="78" />
          <circle className="cr-ring cr-in" cx="100" cy="100" r="46" />
          <circle className="cr-core" cx="100" cy="100" r={fused ? 14 : 5} />
          {fused && <circle className="cr-burst" cx="100" cy="100" r="30" />}
        </svg>
        {taken.map((s, i) => {
          const a = (i / recipe.length) * Math.PI * 2 - Math.PI / 2;
          const r = fused ? 0 : 39;
          return (
            <span key={s} className="cr-glyph" style={{ left: `${50 + Math.cos(a) * r}%`, top: `${50 + Math.sin(a) * r}%` }}>
              <Glyph slug={s} size={40} />
            </span>
          );
        })}
        <span className="cr-count">{fused ? "" : `${taken.length} / ${recipe.length}`}</span>
      </div>

      <div className="tray" role="group" aria-label="Ingredients">
        {tray.map((s) => {
          const item = Curriculum.get(s)!;
          const on = taken.includes(s);
          return (
            <button key={s} type="button" className={`chipt${on ? " is-on" : ""}${bad === s ? " is-bad" : ""}`} aria-pressed={on} disabled={on || fused} onClick={() => tap(s)}>
              <Glyph slug={s} size={28} />
              <span>{item.name}</span>
            </button>
          );
        })}
      </div>

      <div className={`fusion${fused ? " is-in" : ""}`} aria-live="polite">
        {fused ? (
          <>
            <h3 className="title-s">{target.name}</h3>
            <p className="muted">{target.idea}</p>
            <div className="btnrow">
              <a className="btn btn-solid" href={router.href(`/theory/${target.slug}`)}>
                <span>Read it</span>
                <ArrowRightIcon />
              </a>
              <a className="btn" href={router.href(`/g/${target.slug}`)} data-motion="play">
                <PlayIcon />
                <span>Play it</span>
              </a>
            </div>
          </>
        ) : (
          <p className="muted">{bad ? "That one does not belong in this mix." : "Four hints: beliefs, frames, signals and levels."}</p>
        )}
      </div>
    </section>
  );
}
