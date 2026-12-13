/**
 * The typed shape of the book. Everything the reader shows about a theory is one of these.
 * The compendium parser produces them, the library assembles them, React only reads them.
 */

/** The nine parts every compendium entry has, in reading order. */
export type SectionKey =
  | "definition"
  | "explanation"
  | "problem"
  | "history"
  | "mathematics"
  | "examples"
  | "relationships"
  | "limitations"
  | "sources";

export interface SectionInfo {
  key: SectionKey;
  /** 1 to 9, the number printed in the compendium. */
  n: number;
  /** The heading on the page. */
  title: string;
  /** One or two words for the rail and the jump sheet. */
  short: string;
  /** A small line that tells the reader what this part is for. */
  kicker: string;
}

export const SECTIONS: readonly SectionInfo[] = [
  { key: "definition", n: 1, title: "In one sentence", short: "Definition", kicker: "The whole idea, as short as it goes." },
  { key: "explanation", n: 2, title: "In plain language", short: "Plain", kicker: "No symbols yet. What it means and why it matters." },
  { key: "problem", n: 3, title: "The problem it solved", short: "Problem", kicker: "What was missing before this idea existed." },
  { key: "history", n: 4, title: "History", short: "History", kicker: "Who found it, when, and who disputes it." },
  { key: "mathematics", n: 5, title: "The mathematics", short: "Maths", kicker: "The formal statement and one fully worked case." },
  { key: "examples", n: 6, title: "Three examples", short: "Examples", kicker: "Documented cases and invented teaching scenarios, labelled." },
  { key: "relationships", n: 7, title: "Relationships", short: "Related", kicker: "Where this sits among its neighbours." },
  { key: "limitations", n: 8, title: "Limits and misunderstandings", short: "Limits", kicker: "What the idea does not say." },
  { key: "sources", n: 9, title: "Sources", short: "Sources", kicker: "Every claim above can be checked here." },
];

export const SECTION_BY_KEY: Readonly<Record<SectionKey, SectionInfo>> = Object.fromEntries(SECTIONS.map((s) => [s.key, s])) as Record<SectionKey, SectionInfo>;

/** A unit of prose or structure inside a section. Markup inside strings is read later by InlineParser. */
export type Block =
  | { kind: "p"; text: string }
  | { kind: "list"; items: string[] }
  | { kind: "field"; label: string; text: string }
  | { kind: "formula"; lines: string[] }
  | { kind: "table"; head: string[] | null; rows: string[][] };

export interface WorkedExample {
  /** The label in brackets after "Fully worked numerical example", for instance "ILLUSTRATIVE; invented numbers". */
  tag: string | null;
  blocks: Block[];
}

export type Evidence = "DOCUMENTED" | "ILLUSTRATIVE";

export interface ExampleCase {
  n: number;
  /** "Business", "Everyday life/classroom" ... */
  domain: string;
  evidence: Evidence;
  /** What the compendium says about the case, for instance "textbook/course case". */
  note: string;
  fields: { label: string; text: string }[];
}

export type SourceKind = "PRIMARY" | "SECONDARY" | "UNLABELLED";

export interface SourceItem {
  n: number;
  /** The full citation as printed, without the trailing label and without link addresses. */
  text: string;
  kind: SourceKind;
  /** Anything after the label, for example "partisan source". */
  qualifier: string | null;
  urls: string[];
}

/** One entry of the compendium, read from text. */
export interface TheoryContent {
  /** The chapter numeral and entry number from the header, e.g. "I" and 3 for [I.3]. */
  numeral: string;
  index: number;
  /** The header title, upper case as printed. The display title always comes from the catalog. */
  headerTitle: string;
  aliases: string[];
  status: string;
  definition: string;
  explanation: Block[];
  problem: Block[];
  history: Block[];
  mathematics: { blocks: Block[]; worked: WorkedExample | null };
  examples: ExampleCase[];
  relationships: Block[];
  limitations: Block[];
  sources: SourceItem[];
}

export interface ChapterIntro {
  numeral: string;
  title: string;
  entryCount: number | null;
  blocks: Block[];
}

export interface ParsedPart {
  /** The line under the series title, for instance "Part 1 of the series: Chapter I ...". */
  title: string | null;
  intros: ChapterIntro[];
  entries: TheoryContent[];
  /** Things the parser could not read. The tests fail when this is not empty for the shipped text. */
  warnings: string[];
}

/** Where a theory is in its life: text published, or still on its way. */
export type TheoryState = "ready" | "soon";
