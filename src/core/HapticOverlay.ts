import { prefs } from "./Store";
import { Haptics } from "./Haptics";

/**
 * Real-tap haptics for iPhone (iOS 26.5 and later; harmless before).
 *
 * WebKit now plays a switch's haptic only for a real finger tap on the switch or on its <label>. So each plain control
 * gets a transparent <label> laid over it, holding a hidden native switch. The finger lands on the label, iOS plays
 * the tick, and the same tap bubbles to the control as one ordinary click, so buttons, links and React handlers behave
 * exactly as before.
 *
 * Why this cannot freeze or break menus (the failure of the earlier attempt):
 * - Only on iPhone/iPad Safari with a coarse pointer, and only while Settings, Haptics is on. Turning that off removes
 *   every overlay on the spot. `?nohx` in the address bar removes the feature for good on that device (`?hx` brings it back).
 * - Only on LEAF controls: nothing that contains another link or button, nothing disabled, no external links, no
 *   <summary>, nothing inside a game surface ([data-play]) or a scroll-snapping list. A control is never covered twice.
 * - No global CSS on label or input: everything is under .hx.
 * - The forwarded click on the hidden switch is stopped at the switch, so a tap is exactly one click for the page.
 * - The overlay is added once per control, after render, and is ignored by the observer that adds it, so there is no loop.
 * - It never calls preventDefault, never touches touch-action, never listens in the capture phase. Scrolling starts on
 *   top of a label like on any other element.
 * - It works only through plain DOM insertion at the END of the control, which React leaves alone; if React rewrites
 *   the control's text and drops the overlay, the observer puts it back.
 */

const TARGETS = [
  ".tab",
  ".btn",
  ".icon-btn",
  ".link-btn",
  ".tool-btn",
  ".dock-btn",
  ".pager-card",
  ".chip[role=button]",
  ".seg button",
  ".stepper button",
  ".rail button",
  ".jump li button",
  ".switch",
  ".setting",
  ".trow-play",
  ".cdot",
].join(",");

const SKIP = '[disabled],[aria-disabled="true"],a[target],a[download],a[href^="http"],summary,[data-play] *,[data-no-hx]';

const isIOS = (): boolean =>
  /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

function allowed(): boolean {
  try {
    if (location.search.includes("nohx")) localStorage.setItem("tg.nohx", "1");
    if (location.search.includes("hx")) if (!location.search.includes("nohx")) localStorage.removeItem("tg.nohx");
    if (localStorage.getItem("tg.nohx") === "1") return false;
  } catch {
    /* storage blocked: carry on */
  }
  return isIOS() && matchMedia("(pointer: coarse)").matches;
}

function eligible(el: Element): el is HTMLElement {
  if (!(el instanceof HTMLElement)) return false;
  if (el.classList.contains("hx") || el.closest(".hx")) return false;
  if (el.matches(SKIP) || el.closest("[data-play]")) return false;
  if (el.querySelector(":scope > .hx")) return false;
  // Never inside another control: the outer one gets the overlay.
  if (el.parentElement?.closest("a[href], button")) return false;
  // A leaf only: never cover a control that holds another one.
  if (el.querySelector("a[href], button, input, select, textarea, [role=button]")) return false;
  return true;
}

function make(): HTMLLabelElement {
  const label = document.createElement("label");
  label.className = "hx";
  label.setAttribute("aria-hidden", "true");
  const input = document.createElement("input");
  input.type = "checkbox";
  input.setAttribute("switch", "");
  input.tabIndex = -1;
  // The press is already on its way to the control through the label; the switch's own click must not repeat it.
  input.addEventListener("click", (e) => e.stopPropagation());
  // Stamp before the click, so the scripted path (Haptics.ts) does not add a second tick for this press.
  const stamp = () => {
    Haptics.nativeAt = performance.now();
  };
  label.addEventListener("pointerup", stamp, { passive: true });
  label.addEventListener("touchend", stamp, { passive: true });
  label.appendChild(input);
  return label;
}

export function installHapticOverlay(): void {
  if (typeof document === "undefined" || !allowed()) return;

  let observer: MutationObserver | null = null;
  const queue = new Set<Element>();
  let frame = 0;

  const attach = (el: Element) => {
    if (eligible(el)) el.appendChild(make());
  };
  const scan = (root: ParentNode) => {
    if (root instanceof Element && root.matches(TARGETS)) attach(root);
    root.querySelectorAll(TARGETS).forEach(attach);
  };
  const flush = () => {
    frame = 0;
    const items = [...queue];
    queue.clear();
    for (const el of items) if (el.isConnected) scan(el);
  };
  const schedule = (el: Element) => {
    queue.add(el);
    if (!frame) frame = requestAnimationFrame(flush);
  };

  const start = () => {
    if (observer) return;
    scan(document.body);
    observer = new MutationObserver((records) => {
      for (const r of records) {
        if (r.type === "attributes") {
          // A control that just became disabled loses its overlay; one that became enabled gets it.
          const t = r.target as Element;
          if (t.matches(SKIP)) t.querySelectorAll(":scope > .hx").forEach((n) => n.remove());
          else if (t.matches(TARGETS)) schedule(t);
          continue;
        }
        // A control whose children were rewritten (text updates) may have lost its overlay.
        if (r.target instanceof Element && r.target.matches(TARGETS)) schedule(r.target);
        r.addedNodes.forEach((n) => {
          if (n instanceof Element && !n.classList.contains("hx")) schedule(n);
        });
      }
    });
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["disabled", "aria-disabled"] });
  };
  const stop = () => {
    observer?.disconnect();
    observer = null;
    queue.clear();
    document.querySelectorAll(".hx").forEach((n) => n.remove());
  };

  const sync = () => (prefs.getSnapshot().haptics ? start() : stop());
  prefs.subscribe(sync);
  sync();
}
