import { prefs } from "./Store";

const isIOS = (): boolean =>
  /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

/**
 * Haptics on the web. Three situations, and the code never mixes them:
 *
 * 1. Android and desktop Chrome: navigator.vibrate.
 * 2. iPhone, iOS 17.4 to 26.4: Safari has no Vibration API, but a native switch (<input type="checkbox" switch>) gives
 *    a tap whenever it is toggled. A script may toggle one by clicking its label, from inside any tap or release.
 * 3. iPhone, iOS 26.5 and later: Apple closed (2). A script click on the label is now silent. The only haptic left is
 *    the one for a REAL finger tap that lands on the switch's label. That is what HapticOverlay.ts does for controls.
 *    (2) stays here because it still works on older iPhones and is harmless on newer ones.
 *
 * When (3) fires for a tap, `nativeAt` is stamped so (2) does not add a second tick on the same press.
 *
 * Safety rules, because an earlier version of this froze the app: the hidden label lives in <head>, never in the page
 * layout; its click never bubbles to the document (so no global click handler can see it and call us again); and a
 * guard stops any re-entry. Users also need System Haptics on in Settings, Sounds and Haptics.
 */
export class Haptics {
  private static label: HTMLLabelElement | null = null;
  private static busy = false;

  /** performance.now() of the last tap whose haptic the system played itself (see HapticOverlay.ts). */
  static nativeAt = 0;

  static tick(): void {
    Haptics.pulse([1]);
  }
  static soft(): void {
    Haptics.pulse([1]);
  }
  static confirm(): void {
    Haptics.pulse([1, 70, 1]);
  }
  static warn(): void {
    Haptics.pulse([1, 90, 1, 90, 1]);
  }

  /** Gaps are in ms, and every odd entry is a pulse. */
  private static pulse(pattern: number[]): void {
    if (!prefs.getSnapshot().haptics) return;
    try {
      if (typeof navigator.vibrate === "function") {
        navigator.vibrate(pattern.map((v, i) => (i % 2 === 0 ? 10 : v)));
        return;
      }
      if (!isIOS()) return;
      // The system already played this press's tick through a real tap on an overlay: do not add another.
      if (performance.now() - Haptics.nativeAt < 500) return;
      let at = 0;
      pattern.forEach((v, i) => {
        if (i % 2 === 1) {
          at += v;
          return;
        }
        if (at === 0) Haptics.switchTap();
        else setTimeout(() => Haptics.switchTap(), at);
      });
    } catch {
      // Blocked by policy or an old OS. Silent fallback.
    }
  }

  private static switchTap(): void {
    if (Haptics.busy) return;
    Haptics.busy = true;
    try {
      if (!Haptics.label) {
        const label = document.createElement("label");
        label.setAttribute("aria-hidden", "true");
        label.style.display = "none";
        const input = document.createElement("input");
        input.type = "checkbox";
        input.setAttribute("switch", "");
        input.tabIndex = -1;
        // Nothing outside this label may ever see these clicks.
        const stop = (e: Event) => e.stopPropagation();
        label.addEventListener("click", stop);
        input.addEventListener("click", stop);
        label.appendChild(input);
        document.head.appendChild(label);
        Haptics.label = label;
      }
      Haptics.label.click();
    } finally {
      Haptics.busy = false;
    }
  }
}
