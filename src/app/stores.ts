import { Store } from "../core/Store";
import type { SectionKey } from "../book/types";

/* -------------------------------------------------------------------------- reading progress */

export interface TheoryProgress {
  /** Furthest point reached, 0 to 1 of the page. */
  max: number;
  /** The last section the reader was in. */
  at: SectionKey;
  /** The reader got to the end (the sources). */
  done: boolean;
  when: number;
}

export interface Bookmark {
  slug: string;
  section: SectionKey;
  when: number;
}

export interface ReadingState {
  last: { slug: string; section: SectionKey } | null;
  theories: Record<string, TheoryProgress>;
  bookmarks: Bookmark[];
}

/** Remembers where the reader is in every theory, which one was open last, and the bookmarks. */
export class ReadingStore extends Store<ReadingState> {
  constructor() {
    super({ last: null, theories: {}, bookmarks: [] }, "tg.reading.v1");
  }

  save(slug: string, fraction: number, section: SectionKey): void {
    const s = this.getSnapshot();
    const prev = s.theories[slug];
    const max = Math.max(prev?.max ?? 0, Math.min(1, fraction));
    const done = prev?.done || max >= 0.97;
    if (prev && prev.max === max && prev.at === section && prev.done === done && s.last?.slug === slug) return;
    this.update({
      last: { slug, section },
      theories: { ...s.theories, [slug]: { max, at: section, done, when: Date.now() } },
    });
  }

  of(slug: string): TheoryProgress | undefined {
    return this.getSnapshot().theories[slug];
  }

  /** 0 to 1: how much of a theory has been read. */
  fraction(slug: string): number {
    const p = this.getSnapshot().theories[slug];
    return !p ? 0 : p.done ? 1 : p.max;
  }

  started(slug: string): boolean {
    return (this.getSnapshot().theories[slug]?.max ?? 0) > 0.02;
  }

  isBookmarked(slug: string, section: SectionKey): boolean {
    return this.getSnapshot().bookmarks.some((b) => b.slug === slug && b.section === section);
  }

  toggleBookmark(slug: string, section: SectionKey): boolean {
    const s = this.getSnapshot();
    if (this.isBookmarked(slug, section)) {
      this.update({ bookmarks: s.bookmarks.filter((b) => !(b.slug === slug && b.section === section)) });
      return false;
    }
    this.update({ bookmarks: [{ slug, section, when: Date.now() }, ...s.bookmarks] });
    return true;
  }

  reset(): void {
    this.update({ last: null, theories: {}, bookmarks: [] });
  }
}

/* -------------------------------------------------------------------------- reader settings */

export interface ReaderSettings {
  /** Reading size step, 0 is the default. */
  textStep: number;
  /** 0 close, 1 even, 2 airy. */
  leading: number;
  /** Keep the screen awake while a theory is open. */
  awake: boolean;
  /** Show footnote marks as small numbers. When off, sources are only in the list at the end. */
  marks: boolean;
}

const LEADING = [1.5, 1.68, 1.88];

export class ReaderSettingsStore extends Store<ReaderSettings> {
  static readonly MIN_STEP = -2;
  static readonly MAX_STEP = 4;

  constructor() {
    super({ textStep: 0, leading: 1, awake: false, marks: true }, "tg.reader.v1");
  }

  stepText(delta: number): void {
    const next = Math.min(ReaderSettingsStore.MAX_STEP, Math.max(ReaderSettingsStore.MIN_STEP, this.getSnapshot().textStep + delta));
    this.update({ textStep: next });
    this.apply();
  }

  setLeading(leading: number): void {
    this.update({ leading: Math.min(2, Math.max(0, leading)) });
    this.apply();
  }

  setAwake(awake: boolean): void {
    this.update({ awake });
  }

  setMarks(marks: boolean): void {
    this.update({ marks });
    this.apply();
  }

  /** Reflect the settings onto <html> so CSS can react. */
  apply(): void {
    const { textStep, leading, marks } = this.getSnapshot();
    const root = document.documentElement;
    root.style.setProperty("--read-scale", String(1 + textStep * 0.0875));
    root.style.setProperty("--read-leading", String(LEADING[leading] ?? LEADING[1]));
    root.dataset.marks = marks ? "on" : "off";
  }
}

export const reading = new ReadingStore();
export const readerSettings = new ReaderSettingsStore();
