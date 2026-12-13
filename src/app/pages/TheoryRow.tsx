import type { Theory } from "../../book/Theory";
import { router } from "../Router";
import { reading } from "../stores";
import { useStore } from "../useStore";
import { LockIcon, PlayIcon } from "../../shared/Icons";
import { Glyph } from "../../shared/Glyph";

/** One theory in a list: the page on the left, a Play shortcut on the right. Locked pages still link, so nothing is dead. */
export function TheoryRow({ t, note }: { t: Theory; note?: string }) {
  useStore(reading);
  const f = reading.fraction(t.slug);
  return (
    <li className={`trow${t.ready ? "" : " is-soon"}`}>
      <a className="trow-main" href={router.href(t.href)} data-motion="read">
        <span className="trow-glyph">
          <Glyph slug={t.slug} size={36} />
        </span>
        <span className="trow-text">
          <span className="trow-ref">{t.ref}</span>
          <span className="trow-title">{t.title}</span>
          <span className="trow-sub">{note ?? (t.ready ? `${t.minutes} min read` : "Full entry soon")}</span>
          {t.ready && f > 0 && <span className="trow-bar" aria-hidden="true"><i style={{ width: `${Math.round(f * 100)}%` }} /></span>}
        </span>
        {!t.ready && <LockIcon />}
      </a>
      <a className="trow-play icon-btn" href={router.href(t.playHref)} data-motion="play" aria-label={`Play ${t.title}`}>
        <PlayIcon />
      </a>
    </li>
  );
}
