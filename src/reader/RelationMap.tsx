import { library } from "../book";
import type { Theory } from "../book/Theory";
import { router } from "../app/Router";

const short = (s: string, n = 17): string => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);

/**
 * The theory and its neighbours, as discs and rings: the one you are reading is the filled disc, the ones around it
 * are rings (dashed while their text has not arrived). Every ring is a real link, so nothing here can be dead.
 */
export function RelationMap({ theory }: { theory: Theory }) {
  const rel = library.related(theory, 6);
  const n = rel.length;
  const R = 104;
  const go = (t: Theory) => router.go(t.href);
  return (
    <figure className="relmap">
      <svg viewBox="-150 -138 300 276" role="group" aria-label={`${theory.title} and the theories next to it`}>
        <circle className="relmap-orbit" r={R} />
        {rel.map((r, i) => {
          const a = -Math.PI / 2 + (i * Math.PI * 2) / Math.max(n, 1);
          const x = Math.cos(a) * R;
          const y = Math.sin(a) * R;
          return <line key={r.theory.slug} className="relmap-spoke" x1="0" y1="0" x2={x} y2={y} />;
        })}
        <circle className="relmap-me" r="24" />
        <text className="relmap-me-t" y="4" textAnchor="middle">
          {theory.ref}
        </text>
        {rel.map((r, i) => {
          const a = -Math.PI / 2 + (i * Math.PI * 2) / Math.max(n, 1);
          const x = Math.cos(a) * R;
          const y = Math.sin(a) * R;
          const below = y > 20;
          return (
            <g
              key={r.theory.slug}
              className={`relmap-node${r.theory.ready ? "" : " is-soon"}`}
              transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}
              role="link"
              tabIndex={0}
              aria-label={`${r.theory.title}, ${r.why}${r.theory.ready ? "" : ", opens soon"}`}
              onClick={() => go(r.theory)}
              onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && go(r.theory)}
            >
              <circle className="relmap-hit" r="26" />
              <circle className="relmap-ring" r="11" />
              <text className="relmap-t" y={below ? 29 : -19} textAnchor="middle">
                {short(r.theory.title)}
              </text>
              <text className="relmap-w" y={below ? 41 : -31} textAnchor="middle">
                {r.theory.ref}
              </text>
            </g>
          );
        })}
      </svg>
    </figure>
  );
}
