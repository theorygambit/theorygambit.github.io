import { useEffect, useRef, useState } from "react";
import { Palette } from "../core/Palette";
import { Curriculum } from "../catalog/curriculum";
import { router } from "../app/Router";
import { ArrowRightIcon, PlayIcon } from "../shared/Icons";
import { follow } from "../ui/hero/clock";
import { HyperScene, type HyperInk } from "./HyperScene";
import type { ScrollBus } from "./ScrollBus";
import { Stage } from "./Stage";

const LEVELS = [
  { tag: "L0", s: "Shared", t: "Shared reality", d: "Both see the same game." },
  { tag: "L1", s: "Unaware", t: "Unaware misperception", d: "One sees another game and does not know it." },
  { tag: "L2", s: "Aware", t: "Knowing they misperceive", d: "You see the other's frame, and use it." },
  { tag: "L3", s: "Nested", t: "And knowing that they know", d: "Frames inside frames, as deep as you can go." },
];

const scene = new HyperScene();

/**
 * Act two. A tall section with a pinned stage: as you scroll through it the hypergame deepens, one level at a time.
 * Drag on the picture to bend the frames, tap "Switch eyes" to look from the other player's side.
 */
export function HyperAct({ bus }: { bus: ScrollBus }) {
  const sec = useRef<HTMLElement>(null);
  const target = useRef(0);
  const cur = useRef(0);
  const ptr = useRef({ x: 0, y: 0 });
  const eyes = useRef<0 | 1>(0);
  const [lvl, setLvl] = useState(0);
  const [who, setWho] = useState<0 | 1>(0);
  const [ver, setVer] = useState(0);
  const ink = useRef<HyperInk>({ ink: "#e6e3da", faint: "rgba(255,255,255,.1)", rose: "#c4527f", rose2: "#e58aa9" });
  const item = Curriculum.get("hypergame-levels");

  useEffect(() => {
    const read = () => {
      const c = Palette.read();
      const light = document.documentElement.dataset.theme === "light";
      ink.current = { ink: c.ink, faint: c.faint, rose: light ? "#a82860" : "#c4527f", rose2: light ? "#a82860" : "#e58aa9" };
    };
    read();
    return Palette.bus.on("change", read);
  }, []);

  useEffect(
    () =>
      bus.subscribe(() => {
        if (!sec.current) return;
        target.current = bus.pinned(sec.current) * 3;
        const n = Math.round(target.current);
        setLvl((p) => (p === n ? p : n));
        setVer((v) => v + 1);
      }),
    [bus],
  );

  const goLevel = (i: number) => {
    const el = sec.current;
    const scroller = el?.closest<HTMLElement>(".screen");
    if (!el || !scroller) return;
    const r = el.getBoundingClientRect();
    const span = r.height - scroller.clientHeight;
    scroller.scrollTo({ top: scroller.scrollTop + r.top + (span * i) / 3 + 2, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };

  return (
    <section className="act act-hyper" ref={sec} aria-labelledby="hyper-h">
      <div className="act-pin">
        <Stage
          className="act-stage"
          label={`Nested triangles showing hypergame level ${lvl}`}
          version={ver}
          onPointer={(x, y) => (ptr.current = { x, y })}
          draw={(ctx, w, h, t, dt) => {
            cur.current = follow(cur.current, target.current, 7, dt);
            ptr.current = { x: ptr.current.x, y: ptr.current.y };
            scene.draw(ctx, w, h, { level: cur.current, t, eyes: eyes.current, px: ptr.current.x, py: ptr.current.y, calm: matchMedia("(prefers-reduced-motion: reduce)").matches }, ink.current);
          }}
        />
        <div className="act-copy">
          <span className="eyebrow">Hypergame theory</span>
          <h2 id="hyper-h" className="display">
            Every player sees <em>a different game.</em>
          </h2>
          <ol className="levels" aria-label="Levels of a hypergame">
            {LEVELS.map((l, i) => (
              <li key={l.tag} className={i === lvl ? "is-on" : i < lvl ? "is-past" : ""}>
                <button type="button" onClick={() => goLevel(i)} aria-current={i === lvl ? "step" : undefined}>
                  <b>{l.tag}</b>
                  <span>{l.s}</span>
                </button>
              </li>
            ))}
          </ol>
          <p className="act-level" aria-live="polite">
            <b>{LEVELS[lvl]!.t}.</b> {LEVELS[lvl]!.d}
          </p>
          <div className="btnrow">
            <button
              type="button"
              className="btn"
              aria-pressed={who === 1}
              onClick={() => {
                eyes.current = eyes.current === 0 ? 1 : 0;
                setWho(eyes.current);
                setVer((v) => v + 1);
              }}
            >
              {who === 0 ? "Switch eyes" : "Back to your eyes"}
            </button>
            <a className="btn btn-solid" href={router.href("/theory/hypergame-levels")}>
              <span>Read the levels</span>
              <ArrowRightIcon />
            </a>
            {item && (
              <a className="btn" href={router.href("/g/hypergame-levels")} data-motion="play">
                <PlayIcon />
                <span>Play</span>
              </a>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
