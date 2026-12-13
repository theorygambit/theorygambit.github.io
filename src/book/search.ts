import type { Theory } from "./Theory";

const norm = (s: string): string =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

export interface Hit {
  theory: Theory;
  /** 0 title, 1 alias or ref, 2 idea, 3 body text. Lower is better. */
  rank: number;
}

/** A search index over title, aliases, reference ("I.3"), idea and, when written, the full text. */
export class BookSearch {
  private readonly docs: { t: Theory; title: string; alias: string; idea: string; body: string }[];

  constructor(theories: readonly Theory[]) {
    this.docs = theories.map((t) => ({
      t,
      title: norm(t.title + " " + t.slug),
      alias: norm(t.aliases.join(" ") + " " + t.ref.replace(".", " ")),
      idea: norm(t.idea),
      body: t.ready ? norm(t.plain) : "",
    }));
  }

  /** Every word must match somewhere. Title hits rank first, then aliases and refs, then idea, then body text. */
  query(q: string, max = 60): Hit[] {
    const tokens = norm(q).split(" ").filter(Boolean);
    if (!tokens.length) return [];
    const out: Hit[] = [];
    for (const d of this.docs) {
      let rank = 0;
      let ok = true;
      for (const tk of tokens) {
        const r = d.title.includes(tk) ? 0 : d.alias.includes(tk) ? 1 : d.idea.includes(tk) ? 2 : d.body.includes(tk) ? 3 : -1;
        if (r < 0) {
          ok = false;
          break;
        }
        rank = Math.max(rank, r);
      }
      if (ok) out.push({ theory: d.t, rank });
    }
    return out.sort((a, b) => a.rank - b.rank || a.theory.number - b.theory.number).slice(0, max);
  }
}
