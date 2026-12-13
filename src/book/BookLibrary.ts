import { CHAPTERS } from "../catalog/chapters";
import { Curriculum } from "../catalog/curriculum";
import { ENTRIES } from "../catalog/entries";
import type { CatalogItem } from "../catalog/types";
import { Chapter } from "./Chapter";
import { CompendiumParser } from "./CompendiumParser";
import { InlineParser } from "./InlineParser";
import { Roman } from "./Roman";
import { Theory } from "./Theory";
import type { ParsedPart, TheoryContent } from "./types";

const norm = (s: string): string =>
  s
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

export interface Relation {
  theory: Theory;
  /** "Generalises", "Differs from nearby theories", or "Next in the chapter". */
  why: string;
}

/**
 * The whole book: ten chapters, 118 theories, and whichever compendium text has arrived.
 *
 * Adding text is the only thing an author does. Drop a compendium part (.txt) into src/content/compendium and
 * every theory it contains becomes ready: its page, its table of contents row, its search entries, its progress
 * and its links all come from this one object. Theories without text stay "soon" and never break a link.
 */
export class BookLibrary {
  readonly chapters: Chapter[];
  readonly theories: Theory[];
  /** Everything the parser could not place. Tests require this to be empty for the shipped text. */
  readonly warnings: string[] = [];
  private readonly bySlug = new Map<string, Theory>();
  private readonly byRef = new Map<string, Theory>();
  private readonly byGame = new Map<string, Theory>();

  private constructor() {
    const items = Curriculum.all();
    this.chapters = CHAPTERS.map((c, i) => new Chapter(c.id, c.numeral, c.title, i + 1));
    let n = 0;
    for (const ch of this.chapters) {
      // Topics keep the order of The Gambit (the order of the compendium), synthesis capstones close their chapter.
      const topics = ENTRIES.filter((e) => e.chapter === ch.id).map((e) => Curriculum.get(e.slug)!);
      const synth = items.filter((i) => i.chapter === ch.id && i.kind === "synthesis");
      const ordered: CatalogItem[] = [...topics, ...synth];
      ordered.forEach((it, k) => {
        const t = new Theory(it, { number: ++n, index: k + 1, numeral: ch.numeral });
        ch.theories.push(t);
      });
    }
    this.theories = this.chapters.flatMap((c) => c.theories);
    for (const t of this.theories) {
      this.bySlug.set(t.slug, t);
      this.byRef.set(t.ref, t);
      for (const g of t.gameSlugs) this.byGame.set(g, t);
    }
  }

  /** Build the library from raw compendium text, keyed by file name. Pure: no globals, so tests can call it. */
  static build(parts: Readonly<Record<string, string>>): BookLibrary {
    const lib = new BookLibrary();
    const names = Object.keys(parts).sort();
    for (const name of names) {
      const parsed: ParsedPart = CompendiumParser.parse(parts[name]!);
      parsed.warnings.forEach((w) => lib.warnings.push(`${name}: ${w}`));
      lib.absorb(name, parsed);
    }
    return lib;
  }

  private absorb(file: string, part: ParsedPart): void {
    for (const intro of part.intros) {
      const ch = this.chapters.find((c) => c.numeral === intro.numeral);
      if (ch) ch.attachIntro(intro);
      else this.warnings.push(`${file}: chapter introduction for unknown numeral ${intro.numeral}`);
    }
    for (const entry of part.entries) {
      const theory = this.resolve(entry);
      if (!theory) {
        this.warnings.push(`${file}: [${entry.numeral}.${entry.index}] "${entry.headerTitle}" matches no theory in the catalog`);
        continue;
      }
      if (theory.ready) this.warnings.push(`${file}: [${entry.numeral}.${entry.index}] ${theory.slug} is already filled by another part`);
      theory.attach(entry);
    }
  }

  /** Title first (so a reordered chapter still lands right), then the printed number. */
  private resolve(entry: TheoryContent): Theory | undefined {
    const want = norm(entry.headerTitle);
    const byTitle = this.theories.find((t) => norm(t.title) === want);
    if (byTitle) return byTitle;
    const byRef = this.byRef.get(`${entry.numeral}.${entry.index}`);
    if (byRef && Roman.toInt(entry.numeral) === byRef.number) return byRef;
    return byRef;
  }

  get total(): number {
    return this.theories.length;
  }

  get readyCount(): number {
    return this.theories.filter((t) => t.ready).length;
  }

  theory(slug: string | undefined): Theory | undefined {
    return slug ? this.bySlug.get(slug) : undefined;
  }

  chapter(id: string | undefined): Chapter | undefined {
    return this.chapters.find((c) => c.id === id);
  }

  /** The theory for a printed reference such as [I.3]. */
  ref(numeral: string, index: number): Theory | undefined {
    return this.byRef.get(`${numeral}.${index}`);
  }

  /** The theory a game belongs to. */
  forGame(gameSlug: string): Theory | undefined {
    return this.byGame.get(gameSlug);
  }

  chapterOf(t: Theory): Chapter {
    return this.chapters.find((c) => c.id === t.chapterId)!;
  }

  prev(t: Theory): Theory | undefined {
    return this.theories[t.number - 2];
  }

  next(t: Theory): Theory | undefined {
    return this.theories[t.number];
  }

  /** The next theory with text after `t`, wrapping nowhere: undefined at the end of what exists. */
  nextReady(t: Theory): Theory | undefined {
    return this.theories.slice(t.number).find((x) => x.ready);
  }

  /** Neighbours of a theory: what its own text points at, then its chapter neighbours. Never empty, never dead. */
  related(t: Theory, max = 4): Relation[] {
    const out: Relation[] = [];
    const seen = new Set<string>([t.slug]);
    const add = (x: Theory | undefined, why: string) => {
      if (x && !seen.has(x.slug) && out.length < max) {
        seen.add(x.slug);
        out.push({ theory: x, why });
      }
    };
    for (const slug of t.mixes) add(this.theory(slug), "Mixed into this game");
    for (const b of t.content?.relationships ?? []) {
      const text = b.kind === "field" ? b.text : b.kind === "p" ? b.text : "";
      const why = b.kind === "field" ? b.label : "Related";
      for (const r of InlineParser.refs(text)) add(this.ref(r.numeral, r.index), why);
    }
    add(this.prev(t) && this.prev(t)!.chapterId === t.chapterId ? this.prev(t) : undefined, "Before it in the chapter");
    add(this.next(t) && this.next(t)!.chapterId === t.chapterId ? this.next(t) : undefined, "Next in the chapter");
    return out;
  }
}
