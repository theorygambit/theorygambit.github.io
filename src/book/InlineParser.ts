/**
 * Reads the small markup that lives inside compendium prose and turns it into tokens.
 *
 *   (source 7)  (sources 5, 11)  (source 5, SECONDARY)   -> a footnote mark, the text stays clean
 *   source 7 / sources 5 and 11                          -> the word, plus tappable numbers
 *   [I.3]                                                -> a link to that theory
 *   Chapter II                                           -> a link to that chapter
 *   https://...                                          -> an external link chip
 *   x_i, s*_{-i}, 5.477^2                                -> real subscripts and superscripts
 *   ->  >=  <=  !=  and "0.5 x 120"                      -> proper symbols
 *
 * Pure and stateless, so it is cheap to test and safe to memoise.
 */
export type Inline =
  | { t: "text"; v: string }
  /** Footnote-style marks that replace a whole "(source 5)" parenthetical. */
  | { t: "mark"; ids: number[] }
  /** The word "source" or "sources" followed by tappable numbers. */
  | { t: "src"; word: string; ids: number[]; joiners: string[] }
  | { t: "xref"; numeral: string; index: number; raw: string }
  | { t: "chap"; numeral: string; raw: string }
  | { t: "url"; href: string; label: string }
  | { t: "sub"; base: string; sub: string }
  | { t: "sup"; sup: string };

const PAREN_SRC = /\(\s*(?:see\s+|also\s+)?sources?\s+(\d{1,3}(?:\s*(?:,|and|&)\s*\d{1,3})*)\s*(?:,\s*(?:PRIMARY|SECONDARY)[^)]*)?\)/gi;
const SRC = /\b(sources?)\s+(\d{1,3}(?:(?:\s*,\s*(?:and\s+)?|\s+and\s+|\s*;\s*also\s+(?:the\s+chapter\s+at\s+)?source\s+)\d{1,3})*)/gi;
const URLS = /https?:\/\/[^\s)\]>]+[^\s)\]>.,;:]/g;
const XREF = /\[([IVX]+)\.(\d{1,2})\]/g;
const CHAP = /\bChapters?\s+(VIII|VII|VI|IV|IX|III|II|X|V|I)\b/g;
const SUB = /([A-Za-zͰ-Ͽ*'])_(\{[^}]*\}|[A-Za-z0-9]+)/g;
const SUP = /\^(\{[^}]*\}|-?[A-Za-z0-9]+)/g;

type Pass = (t: Inline[]) => Inline[];

/** Runs `fn` over every text token that matches `re`, keeping the text between matches. */
function split(tokens: Inline[], re: RegExp, make: (m: RegExpMatchArray) => Inline): Inline[] {
  const out: Inline[] = [];
  for (const tok of tokens) {
    if (tok.t !== "text") {
      out.push(tok);
      continue;
    }
    let last = 0;
    for (const m of tok.v.matchAll(re)) {
      const at = m.index ?? 0;
      if (at > last) out.push({ t: "text", v: tok.v.slice(last, at) });
      out.push(make(m));
      last = at + m[0].length;
    }
    if (last < tok.v.length) out.push({ t: "text", v: tok.v.slice(last) });
  }
  return out;
}

const nums = (s: string): number[] => (s.match(/\d+/g) ?? []).map(Number);

const PASSES: Pass[] = [
  (t) => split(t, PAREN_SRC, (m) => ({ t: "mark", ids: nums(m[1]!) })),
  (t) =>
    split(t, SRC, (m) => {
      // Keep what sat between the numbers ("," "and" "; also the chapter at source") so the sentence still reads.
      const body = m[2]!;
      const joiners: string[] = [];
      for (const j of body.split(/\d+/).slice(1, -1)) joiners.push(j.trim() === "," ? "," : j.trim());
      return { t: "src", word: m[1]!, ids: nums(body), joiners };
    }),
  (t) => split(t, URLS, (m) => ({ t: "url", href: m[0], label: InlineParser.hostOf(m[0]) })),
  (t) => split(t, XREF, (m) => ({ t: "xref", numeral: m[1]!, index: Number(m[2]), raw: m[0] })),
  (t) => split(t, CHAP, (m) => ({ t: "chap", numeral: m[1]!, raw: m[0] })),
  (t) => split(t, SUB, (m) => ({ t: "sub", base: m[1]!, sub: m[2]!.replace(/^\{|\}$/g, "") })),
  (t) => split(t, SUP, (m) => ({ t: "sup", sup: m[1]!.replace(/^\{|\}$/g, "") })),
];

export class InlineParser {
  private static cache = new Map<string, Inline[]>();

  static parse(text: string): Inline[] {
    const hit = InlineParser.cache.get(text);
    if (hit) return hit;
    let tokens: Inline[] = [{ t: "text", v: text }];
    for (const pass of PASSES) tokens = pass(tokens);
    tokens = tokens.map((t) => (t.t === "text" ? { t: "text", v: InlineParser.symbols(t.v) } : t));
    // Remove the space that stood before a parenthetical mark, so "(source 5)" leaves no gap.
    for (let i = 1; i < tokens.length; i++) {
      const a = tokens[i - 1]!;
      if (tokens[i]!.t === "mark" && a.t === "text") a.v = a.v.replace(/\s+$/, "");
    }
    if (InlineParser.cache.size > 2000) InlineParser.cache.clear();
    InlineParser.cache.set(text, tokens);
    return tokens;
  }

  /** ASCII arrows and comparisons to the real glyphs. Safe in prose and in formulas. */
  static symbols(s: string): string {
    return s
      .replace(/<->/g, "↔")
      .replace(/->/g, "→")
      .replace(/>=/g, "≥")
      .replace(/<=/g, "≤")
      .replace(/!=/g, "≠")
      .replace(/(\d|\)) x (?=\d|\()/g, "$1 × ");
  }

  static hostOf(href: string): string {
    try {
      return new URL(href).hostname.replace(/^www\./, "");
    } catch {
      return href;
    }
  }

  /** Every source number a piece of text points at. */
  static sourceIds(text: string): number[] {
    const out = new Set<number>();
    for (const t of InlineParser.parse(text)) if (t.t === "mark" || t.t === "src") t.ids.forEach((n) => out.add(n));
    return [...out];
  }

  /** Every [I.3] style reference in a piece of text. */
  static refs(text: string): { numeral: string; index: number }[] {
    const out: { numeral: string; index: number }[] = [];
    for (const t of InlineParser.parse(text)) if (t.t === "xref") out.push({ numeral: t.numeral, index: t.index });
    return out;
  }

  /** The text with all markup removed, for search and for reading time. */
  static plain(text: string): string {
    return InlineParser.parse(text)
      .map((t) => {
        switch (t.t) {
          case "text":
            return t.v;
          case "mark":
            return "";
          case "src":
            return t.word + " " + t.ids.join(", ");
          case "xref":
            return t.raw;
          case "chap":
            return t.raw;
          case "url":
            return t.label;
          case "sub":
            return t.base + "_" + t.sub;
          case "sup":
            return "^" + t.sup;
        }
      })
      .join("");
  }
}
