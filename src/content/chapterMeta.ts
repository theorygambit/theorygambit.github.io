import type { ChapterId } from "../catalog/types";

/**
 * Editorial copy for the ten chapters. This is the only place a chapter's voice lives before its own
 * introduction arrives in the compendium; once a "Chapter introduction" is parsed, its first paragraph wins
 * for the opening and these lines stay as the short tagline.
 */
export interface ChapterMeta {
  tagline: string;
  /** What the reader leaves with. One sentence. */
  promise: string;
}

export const CHAPTER_META: Record<ChapterId, ChapterMeta> = {
  map: {
    tagline: "Before a game can be solved, it has to be recognised.",
    promise: "You will be able to name any strategic situation and say what kind of game it is.",
  },
  solutions: {
    tagline: "What should rational players do, and what do they end up doing?",
    promise: "You will know the standard answers to a game, and when each one applies.",
  },
  classics: {
    tagline: "The famous games, each one a small story about trust, nerve or greed.",
    promise: "You will recognise the dilemma behind a headline before the headline ends.",
  },
  time: {
    tagline: "The same game played again, and again, until the future shapes the present.",
    promise: "You will see why repetition changes what is rational, and why strategies evolve.",
  },
  information: {
    tagline: "What you know, what you hide, and how rules can be built to make people honest.",
    promise: "You will see how private information bends a game, and how to design around it.",
  },
  coalitions: {
    tagline: "When players can bind themselves together, who gets what?",
    promise: "You will split a surplus fairly, and defend why the split is fair.",
  },
  mind: {
    tagline: "People are not the players the theory imagined, and that is the interesting part.",
    promise: "You will predict where real behaviour leaves the textbook, and by how much.",
  },
  frames: {
    tagline: "Every player sees a different game. Some games have no end.",
    promise: "You will reason about the frames other players are reasoning in.",
  },
  algorithms: {
    tagline: "How machines solve games, learn them and rate the people who play them.",
    promise: "You will know what a game-playing program actually computes.",
  },
  craft: {
    tagline: "Turning the theory into a game, a price or a product that people can live with.",
    promise: "You will apply the ideas to a real design, and know where the ethical edges are.",
  },
};
