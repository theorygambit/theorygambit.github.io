import { useEffect, useRef, useState } from "react";
import { Palette } from "../core/Palette";
import { Curriculum } from "../catalog/curriculum";
import { router } from "../app/Router";
import { ArrowRightIcon, EyeIcon, PlayIcon } from "../shared/Icons";
import { clamp, follow } from "../ui/hero/clock";
import { HyperScene, type HyperInk } from "./HyperScene";
import type { ScrollBus } from "./ScrollBus";
import { Stage } from "./Stage";

const LEVELS = [
  { tag: "L0", s: "Shared", t: "Shared reality", d: "Both see the same game." },
  { tag: "L1", s: "Unaware", t: "Unaware misperception", d: "One sees another game and does not know it." },
  { tag: "L2", s: "Aware", t: "Knowing they misperceive", d: "You see the other's frame, and use it." },
  { tag: "L3", s: "Nested", t: "And knowing that they know", d: "Frames inside frames, as deep as you can go." },
];

/** What each seat sees at each level. This is the point of the act: the same game, looked at from two places. */
const SEATS: { who: string; text: string }[][] = [
  [
    { who: "Player A", text: "Both of you see the same game, so the picture looks the same from either seat." },
    { who: "Player B", text: "Same game, same picture. Nothing is hidden yet, so switching changes nothing. Scroll to level 1." },
  ],
  [
    { who: "Player A", text: "B is looking at the dashed game and thinks it is the real one. B does not know it differs from yours. Switch eyes to see it from B's seat." },
    { who: "Player B", text: "The dashed game is the real one to you. You cannot see that A is playing a different game." },
  ],
  [
    { who: "Player A", text: "You know B misperceives. The rose frame is your model of what B sees, and you can play against it." },
    { who: "Player B", text: "A knows your frame and you do not know that A knows. A is using a view you do not have." },
  ],
  [
    { who: "Player A", text: "You model B's view, B may suspect you do, and so on: frames inside frames." },
    { who: "Player B", text: "You begin to suspect that A reads your frame, so you model A's model of you." },
  ],
];

const scene = new HyperScene();

/**
 * Act two. A tall section with a pinned stage: as you scroll through it the hypergame deepens, one level at a time.
 * Drag on the picture to bend the frames. "Switch eyes" turns the picture around to the other player's seat: an eye hops
 * from corner A to corner B, the frames swap owners, and the caption says what that player can and cannot see.
 */
export function HyperAct({ bus }: { bus: ScrollBus }) {
  const sec = useRef<HTMLElement>(null);
  const target = useRef(0);
  const cur = useRef(0);
  const ptr = useRef({ x: 0, y: 0 });
  const eyes = useRef<0 | 1>(0);
  const flip = useRef(0);
  const clock = useRef(0);
  const burstAt = useRef(-10);
  const [lvl, setLvl] = useState(0);
  const [who, setWho] = useState<0 | 1>(0);
  const [tried, setTried] = useState(false);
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
        <div className="act-viewport">
          <p className="act-seat" aria-hidden="true">
            <EyeIcon />
            <span>
              Seeing as <b>{SEATS[lvl]![who]!.who}</b>
            </span>
          </p>
        <Stage
          className="act-stage"
          label={`Nested triangles showing hypergame level ${lvl}, seen from ${SEATS[lvl]![who]!.who}'s seat`}
          version={ver}
          onPointer={(x, y) => (ptr.current = { x, y })}
          draw={(ctx, w, h, t, dt) => {
            cur.current = follow(cur.current, target.current, 7, dt);
            ptr.current = { x: ptr.current.x, y: ptr.current.y };
            const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
            clock.current = t;
            flip.current = calm ? eyes.current : follow(flip.current, eyes.current, 5, dt);
            if (Math.abs(flip.current - eyes.current) < 0.002) flip.current = eyes.current;
            const burst = calm ? 1 : clamp((t - burstAt.current) / 0.9);
            scene.draw(ctx, w, h, { level: cur.current, t, eyes: eyes.current, flip: flip.current, burst, px: ptr.current.x, py: ptr.current.y, calm }, ink.current);
          }}
        />
        </div>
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
          <p className="act-level">
            <b>{LEVELS[lvl]!.t}.</b>
          </p>
          <p className="act-eyes" aria-live="polite">
            <b>You are {SEATS[lvl]![who]!.who}.</b> {SEATS[lvl]![who]!.text}
          </p>
          <div className="btnrow">
            <button
              type="button"
              className={`btn btn-eyes${!tried && lvl > 0 ? " is-hint" : ""}`}
              aria-pressed={who === 1}
              onClick={() => {
                eyes.current = eyes.current === 0 ? 1 : 0;
                burstAt.current = clock.current;
                setWho(eyes.current);
                setTried(true);
                setVer((v) => v + 1);
              }}
            >
              <EyeIcon />
              <span>{who === 0 ? "Switch eyes" : "Back to A"}</span>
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
