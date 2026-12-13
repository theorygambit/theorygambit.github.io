import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { CloseIcon } from "./Icons";

interface Props {
  label: string;
  onClose: () => void;
  header?: ReactNode;
  children: ReactNode;
  /** A taller sheet for settings and jump lists. The default is a peek that leaves the page visible. */
  tall?: boolean;
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])';

/**
 * A bottom sheet. The page behind stays visible (a peek, not a takeover), it closes on Escape, on a tap outside, or
 * by dragging the grabber down. Focus stays inside while it is open and returns to where it came from.
 * It opens by growing its height, never by moving its text, so text stays sharp on a home screen app.
 */
export function Sheet({ label, onClose, header, children, tall = false }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<{ y: number; t: number } | null>(null);
  const [dy, setDy] = useState(0);
  const [closing, setClosing] = useState(false);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const closingRef = useRef(false);

  const close = useCallback(() => {
    if (closingRef.current) return;
    closingRef.current = true;
    setClosing(true);
    window.setTimeout(() => closeRef.current(), matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 260);
  }, []);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    ref.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        close();
        return;
      }
      if (e.key !== "Tab" || !ref.current) return;
      const items = [...ref.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null);
      if (!items.length) return;
      const first = items[0]!;
      const last = items[items.length - 1]!;
      if (e.shiftKey && (document.activeElement === first || document.activeElement === ref.current)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      previous?.focus?.({ preventScroll: true });
    };
  }, [close]);

  const down = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("button")) return;
    drag.current = { y: e.clientY, t: performance.now() };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: React.PointerEvent<HTMLDivElement>) => {
    if (drag.current) setDy(Math.max(0, e.clientY - drag.current.y));
  };
  const up = () => {
    if (!drag.current) return;
    const fast = dy / Math.max(1, performance.now() - drag.current.t) > 0.6 && dy > 24;
    drag.current = null;
    if (dy > 100 || fast) close();
    setDy(0);
  };

  // Portalled to the body so it sits above the tab bar, outside any screen's stacking context.
  return createPortal(
    <div className={`bsheet-root${closing ? " is-closing" : ""}`}>
      <div className="bsheet-scrim" onClick={close} />
      <div
        ref={ref}
        className={`bsheet${tall ? " bsheet-tall" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        style={dy ? { marginBottom: -dy, transition: "none" } : undefined}
        data-selectable
      >
        <div className="bsheet-drag" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
          <span className="bsheet-grab" aria-hidden="true" />
          <div className="bsheet-head">
            <div className="bsheet-title">{header}</div>
            <button type="button" className="icon-btn" onClick={close} aria-label="Close">
              <CloseIcon />
            </button>
          </div>
        </div>
        <div className="bsheet-body">{children}</div>
      </div>
    </div>,
    document.body,
  );
}
