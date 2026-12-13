import { useEffect, useRef } from "react";
import { PortraitEngine, type PortraitCrop, type PortraitFrame } from "./PortraitEngine";

export interface PortraitProps {
  /** Starts the portrait on a different picture, so every placement looks different. */
  seed?: number;
  className?: string;
  /** "bust" frames the whole figure, "face" the head and shoulders, "wide" a letterbox of the face. */
  crop?: PortraitCrop;
  /** Milliseconds between automatic shifts to the next portrait. 0 turns them off. */
  every?: number;
  /** Which placement this is. Pictures made for it (docs/PORTRAITS.md) are shown whole instead of a crop. */
  frame?: PortraitFrame;
  /** A tap or click shifts to the next portrait. */
  tap?: boolean;
}

/**
 * The host: a portrait made of dots that reveals itself in sliced bands, splits into colour, tears and shifts to the next
 * picture. Decorative, so it is hidden from assistive technology. Which pictures exist is decided by public/portraits.
 */
export function Portrait({ seed = 0, className, crop = "bust", every = 7000, tap = false, frame }: PortraitProps) {
  const cv = useRef<HTMLCanvasElement>(null);
  const eng = useRef<PortraitEngine | null>(null);
  useEffect(() => {
    if (!cv.current) return;
    const e = new PortraitEngine(cv.current, { crop, seed, every, frame });
    eng.current = e;
    return () => {
      e.destroy();
      eng.current = null;
    };
  }, [crop, seed, every, frame]);
  return (
    <div className={`portrait${tap ? " is-tap" : ""}${className ? ` ${className}` : ""}`} aria-hidden="true" onClick={tap ? () => eng.current?.next() : undefined}>
      <canvas ref={cv} />
    </div>
  );
}
