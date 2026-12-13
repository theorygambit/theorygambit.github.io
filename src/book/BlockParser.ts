import type { Block } from "./types";

/**
 * Turns the lines of one section into blocks.
 *
 * The compendium is plain text with a few conventions, and this class knows exactly those:
 *   - paragraphs are runs of lines, ended by a blank line
 *   - "- " starts a bullet; its continuation lines are indented
 *   - lines indented by one space or more outside a bullet are formulas, tables or worked steps
 *   - "Label: text" at the start of a paragraph is a field (only where `fields` is on)
 */
export interface BlockOptions {
  fields: boolean;
}

const indentOf = (l: string): number => l.length - l.trimStart().length;

/** A field label: starts upper case, no digits or quotes, at most ~9 words, ends at the first colon. */
const FIELD = /^([A-Z][^.:;"“”]{1,78}?):(?:\s+(\S.*)|\s*)$/;

export class BlockParser {
  static parse(lines: readonly string[], opts: BlockOptions = { fields: false }): Block[] {
    const out: Block[] = [];
    let para: string[] = [];
    let list: string[] | null = null;
    let pre: string[] | null = null;
    // The last non-blank line was a sentence end, so the next line may open a field.
    let boundary = true;

    const flushPara = () => {
      if (para.length) out.push({ kind: "p", text: para.join(" ").replace(/\s+/g, " ").trim() });
      para = [];
    };
    const flushList = () => {
      if (list) out.push({ kind: "list", items: list });
      list = null;
    };
    const flushPre = () => {
      if (pre) out.push(BlockParser.formulaOrTable(pre));
      pre = null;
    };
    const flushAll = () => {
      flushPara();
      flushList();
      flushPre();
    };

    for (let i = 0; i < lines.length; i++) {
      const raw = lines[i]!.replace(/\s+$/, "");
      if (raw.trim() === "") {
        // A blank line inside a formula group stays inside it when the next non-blank line is still indented.
        if (pre) {
          const next = lines.slice(i + 1).find((l) => l.trim() !== "");
          if (next !== undefined && indentOf(next) > 0) {
            pre.push("");
            continue;
          }
        }
        flushAll();
        boundary = true;
        continue;
      }
      const ind = indentOf(raw);
      const text = raw.trim();

      if (ind === 0 && text.startsWith("- ")) {
        flushPara();
        flushPre();
        if (!list) list = [];
        list.push(text.slice(2).trim());
        boundary = false;
        continue;
      }

      if (list && (ind > 0 || /^[a-z0-9(]/.test(text))) {
        list[list.length - 1] += " " + text;
        continue;
      }
      if (list) flushList();

      if (ind > 0) {
        flushPara();
        if (!pre) pre = [];
        pre.push(raw);
        boundary = true;
        continue;
      }
      flushPre();

      if (opts.fields && (boundary || para.length === 0)) {
        const m = FIELD.exec(text);
        if (m && m[1]!.split(/\s+/).length <= 10) {
          flushPara();
          out.push({ kind: "field", label: m[1]!.trim(), text: (m[2] ?? "").trim() });
          boundary = false;
          // The field's own text continues on following unindented lines until a sentence has ended.
          const last = out[out.length - 1] as Extract<Block, { kind: "field" }>;
          let j = i + 1;
          while (j < lines.length && last.text !== "" && !/[.)"\u201d:?!]$/.test(last.text)) {
            const nx = lines[j]!.replace(/\s+$/, "");
            if (nx.trim() === "" || indentOf(nx) > 0 || nx.trim().startsWith("- ")) break;
            last.text = (last.text + " " + nx.trim()).trim();
            j++;
          }
          i = j - 1;
          boundary = last.text === "" || /[.)"\u201d:?!]$/.test(last.text);
          continue;
        }
      }
      para.push(text);
      boundary = /[.)"”:?!]$/.test(text);
    }
    flushAll();
    return out;
  }

  /** Indented lines become a table when they split into the same number of columns, otherwise a formula block. */
  static formulaOrTable(raw: string[]): Block {
    const trimmedEnd = [...raw];
    while (trimmedEnd.length && trimmedEnd[trimmedEnd.length - 1] === "") trimmedEnd.pop();
    const min = Math.min(...trimmedEnd.filter((l) => l.trim() !== "").map(indentOf));
    const lines = trimmedEnd.map((l) => (l.trim() === "" ? "" : l.slice(min).replace(/\s+$/, "")));
    const table = BlockParser.asTable(lines);
    return table ?? { kind: "formula", lines };
  }

  static asTable(lines: string[]): Block | null {
    const rows = lines.filter((l) => l !== "").map((l) => l.trim().split(/\s{2,}/));
    if (rows.length < 2) return null;
    const widths = rows.map((r) => r.length);
    const n = Math.max(...widths);
    if (n < 2 || n > 6) return null;
    const headShort = widths[0] === n - 1 && widths.slice(1).every((w) => w === n);
    const even = widths.every((w) => w === n);
    if (!headShort && !even) return null;
    if (rows.some((r) => r.some((c) => c.length > 84))) return null;
    if (headShort) return { kind: "table", head: ["", ...rows[0]!], rows: rows.slice(1) };
    return { kind: "table", head: null, rows };
  }

  /** All the text of a block list, for word counts and search. */
  static plain(blocks: readonly Block[]): string {
    return blocks
      .map((b) => {
        switch (b.kind) {
          case "p":
            return b.text;
          case "list":
            return b.items.join(" ");
          case "field":
            return `${b.label}: ${b.text}`;
          case "formula":
            return b.lines.join(" ");
          case "table":
            return b.rows.map((r) => r.join(" ")).join(" ");
        }
      })
      .join(" ");
  }
}
