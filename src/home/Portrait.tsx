import { useEffect, useRef } from "react";
import { PortraitEngine, type PortraitCrop, type PortraitSet } from "./PortraitEngine";

export interface PortraitProps {
  /** Starts the portrait on a different picture, so every placement looks different. */
  seed?: number;
  className?: string;
  /** "bust" frames the whole figure, "face" the head and shoulders, "wide" a letterbox of the face. */
  crop?: PortraitCrop;
  /** Milliseconds between automatic shifts to the next portrait. 0 turns them off. */
  every?: number;
  /** "opening" (3:4) and "footer" (16:9) show their own pictures whole, so they fill the frame they are given. */
  set?: PortraitSet;
  /** A tap or click shifts to the next portrait. */
  tap?: boolean;
}

/**
 * The host: a portrait made of dots that reveals itself in sliced bands, splits into colour, tears and shifts to the next
 * picture. Decorative, so it is hidden from assistive technology. Which pictures exist is decided by public/portraits.
 */
export function Portrait({ seed = 0, className, crop = "bust", every = 7000, tap = false, set = "host" }: PortraitProps) {
  const cv = useRef<HTMLCanvasElement>(null);
  const eng = useRef<PortraitEngine | null>(null);
  useEffect(() => {
    if (!cv.current) return;
    const e = new PortraitEngine(cv.current, { crop, seed, every, set });
    eng.current = e;
    return () => {
      e.destroy();
      eng.current = null;
    };
  }, [crop, seed, every, set]);
  return (
    <div className={`portrait${tap ? " is-tap" : ""}${className ? ` ${className}` : ""}`} aria-hidden="true" onClick={tap ? () => eng.current?.next() : undefined}>
      <canvas ref={cv} />
    </div>
  );
}
