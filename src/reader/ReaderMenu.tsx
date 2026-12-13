import { useState } from "react";
import { prefs } from "../core/Store";
import { SECTIONS, type SectionKey } from "../book/types";
import { readerSettings, ReaderSettingsStore } from "../app/stores";
import { useStore } from "../app/useStore";
import { MoonIcon, SunIcon, TextLargerIcon, TextSmallerIcon } from "../shared/Icons";
import { Sheet } from "../shared/Sheet";

interface Props {
  initial: "jump" | "text";
  current: SectionKey;
  furthest: number;
  onJump: (k: SectionKey) => void;
  onClose: () => void;
}

/** Jump to a part, or change how the text looks. One sheet, two tabs. */
export function ReaderMenu({ initial, current, furthest, onJump, onClose }: Props) {
  const [tab, setTab] = useState(initial);
  const s = useStore(readerSettings);
  const p = useStore(prefs);
  const dark = (p.theme ?? (document.documentElement.dataset.theme as "dark" | "light" | undefined) ?? "dark") === "dark";
  return (
    <Sheet
      label="Reader menu"
      tall
      onClose={onClose}
      header={
        <div className="seg seg-tight" role="tablist">
          <button type="button" role="tab" aria-selected={tab === "jump"} className={tab === "jump" ? "is-on" : ""} onClick={() => setTab("jump")}>
            Parts
          </button>
          <button type="button" role="tab" aria-selected={tab === "text"} className={tab === "text" ? "is-on" : ""} onClick={() => setTab("text")}>
            Text
          </button>
        </div>
      }
    >
      {tab === "jump" ? (
        <ol className="jump">
          {SECTIONS.map((x, i) => {
            const idx = SECTIONS.findIndex((y) => y.key === current);
            return (
              <li key={x.key}>
                <button
                  type="button"
                  className={x.key === current ? "is-on" : ""}
                  onClick={() => {
                    onJump(x.key);
                    onClose();
                  }}
                >
                  <span className="jump-n">{x.n}</span>
                  <span className="jump-t">
                    <b>{x.title}</b>
                    <i>{x.kicker}</i>
                  </span>
                  <span className={`jump-d${i <= idx || furthest > (i + 0.5) / SECTIONS.length ? " is-read" : ""}`} aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ol>
      ) : (
        <div className="settings">
          <div className="set-row">
            <span>Text size</span>
            <div className="stepper">
              <button type="button" aria-label="Smaller text" disabled={s.textStep <= ReaderSettingsStore.MIN_STEP} onClick={() => readerSettings.stepText(-1)}>
                <TextSmallerIcon />
              </button>
              <b>{Math.round((1 + s.textStep * 0.0875) * 100)}%</b>
              <button type="button"  aria-label="Larger text" disabled={s.textStep >= ReaderSettingsStore.MAX_STEP} onClick={() => readerSettings.stepText(1)}>
                <TextLargerIcon />
              </button>
            </div>
          </div>
          <div className="set-row">
            <span>Line spacing</span>
            <div className="seg seg-tight" role="radiogroup" aria-label="Line spacing">
              {["Close", "Even", "Airy"].map((l, i) => (
                <button key={l} type="button" role="radio" aria-checked={s.leading === i} className={s.leading === i ? "is-on" : ""} onClick={() => readerSettings.setLeading(i)}>
                  {l}
                </button>
              ))}
            </div>
          </div>
          <div className="set-row">
            <span>
              Source marks
              <i>Small numbers in the text. Off keeps the page clean; sources stay at the end.</i>
            </span>
            <button type="button" role="switch" aria-checked={s.marks} className={`switch${s.marks ? " is-on" : ""}`} onClick={() => readerSettings.setMarks(!s.marks)}>
              <span />
            </button>
          </div>
          <div className="set-row">
            <span>
              Keep screen awake
              <i>While you read.</i>
            </span>
            <button type="button" role="switch" aria-checked={s.awake} className={`switch${s.awake ? " is-on" : ""}`} onClick={() => readerSettings.setAwake(!s.awake)}>
              <span />
            </button>
          </div>
          <div className="set-row">
            <span>Theme</span>
            <button type="button" className="btn" onClick={() => prefs.setTheme(dark ? "light" : "dark")}>
              {dark ? <SunIcon /> : <MoonIcon />}
              <span>{dark ? "Light" : "Dark"}</span>
            </button>
          </div>
        </div>
      )}
    </Sheet>
  );
}
