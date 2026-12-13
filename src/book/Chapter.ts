import type { ChapterId } from "../catalog/types";
import { CHAPTER_META, type ChapterMeta } from "../content/chapterMeta";
import { Theory } from "./Theory";
import type { ChapterIntro } from "./types";

/** A chapter of the book: its ten-or-so theories in reading order, and its introduction once that text exists. */
export class Chapter {
  readonly id: ChapterId;
  readonly numeral: string;
  readonly title: string;
  readonly number: number;
  readonly theories: Theory[] = [];
  private introText: ChapterIntro | null = null;

  constructor(id: ChapterId, numeral: string, title: string, number: number) {
    this.id = id;
    this.numeral = numeral;
    this.title = title;
    this.number = number;
  }

  attachIntro(intro: ChapterIntro): void {
    this.introText = intro;
  }

  get intro(): ChapterIntro | null {
    return this.introText;
  }

  get meta(): ChapterMeta {
    return CHAPTER_META[this.id];
  }

  get href(): string {
    return `/chapter/${this.id}`;
  }

  get readyCount(): number {
    return this.theories.filter((t) => t.ready).length;
  }

  get total(): number {
    return this.theories.length;
  }

  /** The first theory that already has text, or the first theory when none does. */
  get entry(): Theory {
    return this.theories.find((t) => t.ready) ?? this.theories[0]!;
  }
}
