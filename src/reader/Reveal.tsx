import { useEffect, useRef, useState, type CSSProperties, type ElementType, type ReactNode } from "react";

/** True once the element has entered the viewport. Without IntersectionObserver, or with reduced motion, true at once. */
export function useInView<T extends Element>(opts: { once?: boolean; margin?: string; threshold?: number } = {}): [React.RefObject<T | null>, boolean] {
  const ref = useRef<T | null>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined" || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setSeen(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            setSeen(true);
            if (opts.once !== false) io.disconnect();
          } else if (opts.once === false) setSeen(false);
        }
      },
      { rootMargin: opts.margin ?? "0px 0px -8% 0px", threshold: opts.threshold ?? 0.05 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [opts.margin, opts.once, opts.threshold]);
  return [ref, seen];
}

/** Fades its content in as it scrolls into view. Opacity and clip only, so text is never in a moving layer. */
export function Reveal({ as, className, delay = 0, children, style }: { as?: ElementType; className?: string; delay?: number; children: ReactNode; style?: CSSProperties }) {
  const [ref, seen] = useInView<HTMLElement>();
  const Tag = (as ?? "div") as ElementType;
  return (
    <Tag ref={ref} className={`reveal${seen ? " is-in" : ""}${className ? ` ${className}` : ""}`} style={{ ...style, transitionDelay: delay ? `${delay}ms` : undefined }}>
      {children}
    </Tag>
  );
}

/** A sentence that lights up word by word as it enters. */
export function Words({ text, className }: { text: string; className?: string }) {
  const [ref, seen] = useInView<HTMLParagraphElement>({ margin: "0px 0px -12% 0px" });
  const words = text.split(/\s+/);
  return (
    <p ref={ref} className={`words${seen ? " is-in" : ""}${className ? ` ${className}` : ""}`}>
      {words.map((w, i) => (
        <span key={i} className="w" style={{ transitionDelay: `${Math.min(i, 40) * 38}ms` }}>
          {w}{" "}
        </span>
      ))}
    </p>
  );
}
