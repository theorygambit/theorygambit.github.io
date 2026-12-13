import { useEffect, useState } from "react";
import { Store } from "../core/Store";

interface ToastState {
  text: string;
  id: number;
}

class ToastStore extends Store<ToastState> {
  constructor() {
    super({ text: "", id: 0 }, null);
  }
  show(text: string): void {
    this.update({ text, id: this.getSnapshot().id + 1 });
  }
}

export const toast = new ToastStore();

/** One short line that fades by itself. For "Bookmarked", "Copied", "Opens soon". */
export function Toaster() {
  const [shown, setShown] = useState<ToastState | null>(null);
  useEffect(() => {
    let t = 0;
    const off = toast.subscribe(() => {
      const s = toast.getSnapshot();
      if (!s.text) return;
      setShown(s);
      window.clearTimeout(t);
      t = window.setTimeout(() => setShown(null), 2200);
    });
    return () => {
      off();
      window.clearTimeout(t);
    };
  }, []);
  return (
    <div className="toaster" role="status" aria-live="polite">
      {shown && (
        <p className="toast" key={shown.id}>
          {shown.text}
        </p>
      )}
    </div>
  );
}
