import { useEffect, type RefObject } from "react";
import { Store } from "../core/Store";

interface ChromeState {
  /** The tab bar is tucked away while the reader scrolls down, and returns when it scrolls up. */
  tabsHidden: boolean;
}

class ChromeStore extends Store<ChromeState> {
  constructor() {
    super({ tabsHidden: false }, null);
  }
  hideTabs(hidden: boolean): void {
    if (this.getSnapshot().tabsHidden !== hidden) this.update({ tabsHidden: hidden });
  }
}

export const chrome = new ChromeStore();

/** Tucks the tab bar away on a downward scroll of this element and brings it back on an upward one. */
export function useAutoHideTabs(ref: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let last = el.scrollTop;
    let acc = 0;
    const onScroll = () => {
      const y = el.scrollTop;
      const d = y - last;
      last = y;
      acc = Math.sign(d) === Math.sign(acc) ? acc + d : d;
      if (y < 80 || acc < -18) chrome.hideTabs(false);
      else if (acc > 36) chrome.hideTabs(true);
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      el.removeEventListener("scroll", onScroll);
      chrome.hideTabs(false);
    };
  }, [ref]);
}
