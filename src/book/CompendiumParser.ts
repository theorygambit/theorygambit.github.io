import { BlockParser } from "./BlockParser";
import { SECTIONS } from "./types";
import type { Block, ChapterIntro, Evidence, ExampleCase, ParsedPart, SectionKey, SourceItem, SourceKind, TheoryContent, WorkedExample } from "./types";

const RULE = /^={10,}\s*$/;
const ENTRY = /^\[([IVX]+)\.(\d+)\]\s+(.+?)\s*$/;
const CHAPTER = /^CHAPTER ([IVX]+) - (.+?)(?:\s+\((\d+) entries[^)]*\))?\s*$/;
const SECTION_HEAD = /^([1-9])\. ([A-Z][A-Z ,'/&()-]+)$/;
const EXAMPLE_HEAD = /^Example (\d+) - (.+?)\.\s+(DOCUMENTED|ILLUSTRATIVE)\b\s*(.*)$/;
// Later parts word the example heading in three more ways; all four are accepted.
//   Example 2 (business or policy). ILLUSTRATIVE, an invented sale ...      (label in brackets, text runs on)
//   Example 1 - Everyday life: a joint project (ILLUSTRATIVE; invented scenario).   (evidence in brackets)
const EXAMPLE_HEAD_PAREN = /^Example (\d+) \(([^)]+)\)\.\s+(DOCUMENTED|ILLUSTRATIVE)\b[,.;]?\s*(.*)$/;
const EXAMPLE_HEAD_TITLED = /^Example (\d+) - (.+?)\s*\((DOCUMENTED|ILLUSTRATIVE)\b([^)]*)\)\.?\s*$/;
const EXAMPLE_FIELD = /^\s*([A-Z][A-Za-z ,/'’()-]{1,60}?):(?:\s+(\S.*)|\s*)$/;
const SOURCE_START = /^ ?(\d{1,3})\.\s+(\S.*)$/;
const KIND_TAG = /\[(PRIMARY|SECONDARY)(?:;\s*([^\]]+))?\]\s*$/;
const URL = /https?:\/\/[^\s)\]>]+/g;

const KEY_BY_N: Record<number, SectionKey> = Object.fromEntries(SECTIONS.map((s) => [s.n, s.key]));

/**
 * Reads the Theory Gambit compendium text format into typed content. It never throws on odd input:
 * anything it cannot place is reported in `warnings`, and the tests fail while that list is not empty.
 */
export class CompendiumParser {
  static parse(text: string): ParsedPart {
    const lines = text.replace(/\r\n?/g, "\n").split("\n");
    const warnings: string[] = [];
    const entries: TheoryContent[] = [];
    const intros: ChapterIntro[] = [];

    const title = lines.slice(0, 8).find((l) => /^Part \d+ of the series/.test(l)) ?? null;

    // Cut the file into regions at every line of "=" characters.
    const regions: { from: number; lines: string[] }[] = [];
    let cur: string[] = [];
    let from = 0;
    lines.forEach((l, i) => {
      if (RULE.test(l)) {
        if (cur.length) regions.push({ from, lines: cur });
        cur = [];
        from = i + 2;
      } else cur.push(l);
    });
    if (cur.length) regions.push({ from, lines: cur });

    for (const region of regions) {
      const first = region.lines.findIndex((l) => l.trim() !== "");
      if (first < 0) continue;
      const head = region.lines[first]!;
      const em = ENTRY.exec(head);
      if (em) {
        const entry = CompendiumParser.entry(region.lines.slice(first), em, region.from + first, warnings);
        if (entry) entries.push(entry);
        continue;
      }
      // A chapter region: "CHAPTER I - THE MAP OF GAMES (12 entries ...)" then "Chapter introduction".
      const ci = region.lines.findIndex((l) => CHAPTER.test(l));
      if (ci >= 0) {
        const cm = CHAPTER.exec(region.lines[ci]!)!;
        const at = region.lines.findIndex((l, k) => k > ci && /^Chapter introduction\s*$/i.test(l));
        if (at >= 0) {
          intros.push({
            numeral: cm[1]!,
            title: CompendiumParser.titleCase(cm[2]!),
            entryCount: cm[3] ? Number(cm[3]) : null,
            blocks: BlockParser.parse(region.lines.slice(at + 1)),
          });
        }
      }
    }

    return { title, intros, entries, warnings };
  }

  /** "THE MAP OF GAMES" to "The Map of Games". Only used for chapter intros; the catalog owns real titles. */
  static titleCase(s: string): string {
    const small = new Set(["of", "and", "the", "in", "to", "vs"]);
    return s
      .toLowerCase()
      .split(" ")
      .map((w, i) => (i > 0 && small.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1)))
      .join(" ");
  }

  private static entry(lines: string[], head: RegExpExecArray, line: number, warnings: string[]): TheoryContent | null {
    const where = `[${head[1]}.${head[2]}] (line ${line})`;
    const numeral = head[1]!;
    const index = Number(head[2]);

    // Header: TITLE (alias; alias; alias). The last bracketed group with lower case letters holds the aliases.
    let headerTitle = head[3]!;
    let aliases: string[] = [];
    const am = /^(.*?)\s*\(([^()]*[a-z][^()]*)\)\s*$/.exec(headerTitle);
    if (am) {
      headerTitle = am[1]!.trim();
      aliases = am[2]!.split(";").map((s) => s.trim()).filter(Boolean);
    }

    const sm = lines.find((l) => /^Status:/.test(l));
    const status = sm ? sm.replace(/^Status:\s*/, "").trim() : "";
    if (!sm) warnings.push(`${where}: no Status line`);

    // Split into the nine numbered sections, accepting heading n only after heading n-1.
    const bodies = new Map<SectionKey, string[]>();
    let at: SectionKey | null = null;
    let expect = 1;
    for (const l of lines.slice(1)) {
      const m = SECTION_HEAD.exec(l);
      if (m && Number(m[1]) === expect) {
        at = KEY_BY_N[expect]!;
        bodies.set(at, []);
        expect++;
        continue;
      }
      if (at) bodies.get(at)!.push(l);
    }
    if (expect !== 10) warnings.push(`${where}: found ${expect - 1} of 9 numbered parts`);
    const part = (k: SectionKey): string[] => bodies.get(k) ?? [];

    const definition = part("definition").join(" ").replace(/\s+/g, " ").trim();
    if (!definition) warnings.push(`${where}: empty definition`);

    const math = CompendiumParser.mathematics(part("mathematics"));
    const examples = CompendiumParser.examples(part("examples"), where, warnings);
    if (examples.length !== 3) warnings.push(`${where}: expected 3 examples, found ${examples.length}`);
    const sources = CompendiumParser.sources(part("sources"));
    if (sources.length === 0) warnings.push(`${where}: no sources`);

    // Every "source N" in the text must exist in the list.
    const max = sources.reduce((m, s) => Math.max(m, s.n), 0);
    const all = [part("explanation"), part("problem"), part("history"), part("mathematics"), part("examples"), part("relationships"), part("limitations")].flat().join(" ");
    for (const mm of all.matchAll(/\bsources?\s+(\d{1,3}(?:\s*(?:,|and|;)\s*(?:also\s+)?\d{1,3})*)/gi)) {
      for (const n of mm[1]!.match(/\d+/g) ?? []) if (Number(n) > max) warnings.push(`${where}: cites source ${n} but the list ends at ${max}`);
    }

    return {
      numeral,
      index,
      headerTitle,
      aliases,
      status,
      definition,
      explanation: BlockParser.parse(part("explanation")),
      problem: BlockParser.parse(part("problem")),
      history: BlockParser.parse(part("history")),
      mathematics: math,
      examples,
      relationships: BlockParser.parse(part("relationships"), { fields: true }),
      limitations: BlockParser.parse(part("limitations")),
      sources,
    };
  }

  private static mathematics(lines: string[]): { blocks: Block[]; worked: WorkedExample | null } {
    const at = lines.findIndex((l) => /^(?:Fully worked numerical example|Worked example)\b/i.test(l));
    if (at < 0) return { blocks: BlockParser.parse(lines, { fields: true }), worked: null };
    const rest = lines.slice(at).join("\n");
    const m = /^(?:Fully worked numerical example|Worked example)(?:\s+\d+)?\s*(?:\(([\s\S]*?)\))?\s*[.:]?[ \t]*/i.exec(rest)!;
    const body = rest.slice(m[0].length).split("\n");
    return {
      blocks: BlockParser.parse(lines.slice(0, at), { fields: true }),
      worked: { tag: m[1] ? m[1].replace(/\s+/g, " ").trim() : null, blocks: BlockParser.parse(body, { fields: true }) },
    };
  }

  /** A heading can wrap onto the next line or two; glue those lines back together. */
  private static joinHeadings(lines: string[]): string[] {
    const out: string[] = [];
    for (let i = 0; i < lines.length; i++) {
      let line = lines[i]!;
      if (/^Example \d+ [-(]/.test(line)) {
        let extra = 0;
        const open = (t: string) => !/DOCUMENTED|ILLUSTRATIVE/.test(t) || (t.split("(").length > t.split(")").length);
        while (extra < 3 && open(line) && i + 1 < lines.length && lines[i + 1]!.trim() !== "") {
          line += " " + lines[++i]!.trim();
          extra++;
        }
      }
      out.push(line);
    }
    return out;
  }

  private static examples(rawLines: string[], where: string, warnings: string[]): ExampleCase[] {
    const lines = CompendiumParser.joinHeadings(rawLines);
    const out: ExampleCase[] = [];
    let cur: ExampleCase | null = null;
    let noteDone = false;
    for (const raw of lines) {
      if (raw.trim() === "") continue;
      const h = EXAMPLE_HEAD.exec(raw);
      const hp = h ? null : EXAMPLE_HEAD_PAREN.exec(raw);
      const ht = h || hp ? null : EXAMPLE_HEAD_TITLED.exec(raw);
      if (h || hp || ht) {
        if (h) cur = { n: Number(h[1]), domain: h[2]!.trim(), evidence: h[3] as Evidence, note: h[4]!.trim(), fields: [] };
        else if (hp) {
          const d = hp[2]!.trim();
          cur = { n: Number(hp[1]), domain: d.charAt(0).toUpperCase() + d.slice(1), evidence: hp[3] as Evidence, note: hp[4]!.trim(), fields: [] };
        } else {
          const t = ht!;
          const full = t[2]!.trim();
          const cut = full.indexOf(": ");
          const domain = cut > 0 ? full.slice(0, cut) : full;
          const title = cut > 0 ? full.slice(cut + 2).trim() : "";
          const q = t[4]!.replace(/^[;,\s]+/, "").trim();
          cur = { n: Number(t[1]), domain, evidence: t[3] as Evidence, note: q, fields: title ? [{ label: "Case", text: title }] : [] };
          noteDone = true;
          out.push(cur);
          continue;
        }
        noteDone = false;
        out.push(cur);
        continue;
      }
      if (!cur) {
        warnings.push(`${where}: text before the first example`);
        continue;
      }
      const f = EXAMPLE_FIELD.exec(raw);
      if (f) {
        cur.fields.push({ label: f[1]!.trim(), text: (f[2] ?? "").trim() });
        noteDone = true;
      } else if (!noteDone) cur.note = (cur.note + " " + raw.trim()).trim();
      else if (cur.fields.length) {
        const last = cur.fields[cur.fields.length - 1]!;
        last.text = (last.text + " " + raw.trim()).trim();
      }
    }
    for (const e of out) e.note = e.note.replace(/[.\s]+$/, "");
    return out;
  }

  private static sources(lines: string[]): SourceItem[] {
    const items: { n: number; parts: string[] }[] = [];
    for (const raw of lines) {
      if (raw.trim() === "") continue;
      const m = SOURCE_START.exec(raw);
      if (m && (raw.length - raw.trimStart().length) <= 1) items.push({ n: Number(m[1]), parts: [m[2]!.trim()] });
      else if (items.length) items[items.length - 1]!.parts.push(raw.trim());
    }
    return items.map(({ n, parts }) => {
      let text = parts.join(" ").replace(/\s+/g, " ").trim();
      let kind: SourceKind = "UNLABELLED";
      let qualifier: string | null = null;
      const k = KIND_TAG.exec(text);
      if (k) {
        kind = k[1] as SourceKind;
        qualifier = k[2]?.trim() ?? null;
        text = text.slice(0, k.index).trim();
      }
      const urls: string[] = [];
      // A few printed addresses contain a space before a file name, as in "PALACIOS HUERTA.pdf".
      text = text.replace(/(https?:\/\/\S+) ([A-Za-z0-9_-]+\.(?:pdf|html?))\b/g, "$1%20$2");
      for (const u of text.matchAll(URL)) urls.push(u[0].replace(/[.,;:]+$/, ""));
      const bare = text
        .replace(URL, "")
        .replace(/\s*\[(?:PRIMARY|SECONDARY)[^\]]*\]/g, "")
        .replace(/\s+/g, " ")
        .replace(/[\s:,;]+$/, "")
        .trim();
      return { n, text: bare, kind, qualifier, urls };
    });
  }
}
