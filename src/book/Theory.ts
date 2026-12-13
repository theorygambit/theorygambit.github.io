import type { CatalogItem, ChapterId, Level } from "../catalog/types";
import { BlockParser } from "./BlockParser";
import { InlineParser } from "./InlineParser";
import type { SectionKey, TheoryContent, TheoryState } from "./types";

const WORDS_PER_MINUTE = 190;

/** One theory of the book: a catalog entry, its compendium text when it exists, and the game that teaches it. */
export class Theory {
  readonly slug: string;
  readonly title: string;
  readonly chapterId: ChapterId;
  readonly level: Level;
  readonly idea: string;
  readonly kind: "topic" | "synthesis";
  /** 1-based place in the book, chapter by chapter. */
  readonly number: number;
  /** 1-based place inside its chapter. */
  readonly index: number;
  /** "I.3": chapter numeral and place in the chapter. */
  readonly ref: string;
  /** The slugs of the games that teach this theory. The first one is the main game. */
  readonly gameSlugs: readonly string[];
  /** Slugs of the theories this one mixes, for synthesis entries. */
  readonly mixes: readonly string[];
  private body: TheoryContent | null = null;

  constructor(item: CatalogItem, init: { number: number; index: number; numeral: string; gameSlugs?: readonly string[] }) {
    this.slug = item.slug;
    this.title = item.name;
    this.chapterId = item.chapter;
    this.level = item.level;
    this.idea = item.idea;
    this.kind = item.kind;
    this.number = init.number;
    this.index = init.index;
    this.ref = `${init.numeral}.${init.index}`;
    this.gameSlugs = init.gameSlugs ?? [item.slug];
    this.mixes = item.mixes;
  }

  /** Attach the parsed text. Called by the library only. */
  attach(content: TheoryContent): void {
    this.body = content;
  }

  get content(): TheoryContent | null {
    return this.body;
  }

  get state(): TheoryState {
    return this.body ? "ready" : "soon";
  }

  get ready(): boolean {
    return this.body !== null;
  }

  get href(): string {
    return `/theory/${this.slug}`;
  }

  get gameSlug(): string {
    return this.gameSlugs[0]!;
  }

  get playHref(): string {
    return `/g/${this.gameSlug}`;
  }

  get aliases(): readonly string[] {
    return this.body?.aliases ?? [];
  }

  /** Which of the nine parts have text. A theory that is ready has all nine. */
  has(_key: SectionKey): boolean {
    return this.body !== null;
  }

  /** Whole-entry plain text for search and for the reading time. */
  get plain(): string {
    const c = this.body;
    if (!c) return "";
    return [
      c.definition,
      BlockParser.plain(c.explanation),
      BlockParser.plain(c.problem),
      BlockParser.plain(c.history),
      BlockParser.plain(c.mathematics.blocks),
      c.mathematics.worked ? BlockParser.plain(c.mathematics.worked.blocks) : "",
      c.examples.map((e) => e.fields.map((f) => f.text).join(" ")).join(" "),
      BlockParser.plain(c.relationships),
      BlockParser.plain(c.limitations),
    ]
      .map((s) => InlineParser.plain(s))
      .join(" ");
  }

  /** Minutes to read the text, rounded up, at least 1. Zero when there is no text yet. */
  get minutes(): number {
    if (!this.body) return 0;
    const words = this.plain.split(/\s+/).filter(Boolean).length;
    return Math.max(1, Math.ceil(words / WORDS_PER_MINUTE));
  }
}
