import type { CatalogItem } from "./types";
import { CHAPTERS } from "./chapters";
import { TIER_INFO } from "./curriculum";

const LEVEL_WORDS = ["", "intro foundations", "core", "advanced"];

const norm = (s: string): string =>
  s
    .toLowerCase()
    .replace(/[-_/]+/g, " ")
    .replace(/[^\p{L}\p{N}\s.']/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

interface Doc {
  item: CatalogItem;
  name: string;
  slug: string;
  more: string;
}

const docs = new Map<string, Doc>();

function docFor(item: CatalogItem): Doc {
  let d = docs.get(item.slug);
  if (d) return d;
  const chapter = CHAPTERS.find((c) => c.id === item.chapter)?.title ?? "";
  d = {
    item,
    name: norm(item.name),
    slug: norm(item.slug),
    // Everything a person might type to find a game: its idea, chapter, tier, level, kind and number.
    more: norm(
      [
        item.idea,
        chapter,
        TIER_INFO[item.tier].title,
        TIER_INFO[item.tier].blurb,
        item.kind === "synthesis" ? "synthesis capstone finale mix" : "",
        LEVEL_WORDS[item.level] ?? "",
        String(item.order),
        String(item.order).padStart(3, "0"),
        ...item.mixes.map((m) => m.replace(/-/g, " ")),
      ].join(" "),
    ),
  };
  docs.set(item.slug, d);
  return d;
}

/**
 * Search the catalog. Every word must match somewhere, in any order. Hyphens and punctuation do not matter,
 * so "synthesis-board", "synthesis board" and "board synthesis" all find The Whole Board.
 * Name matches rank first, then slug, then everything else, keeping curriculum order inside each rank.
 */
export function searchCatalog(items: readonly CatalogItem[], query: string): CatalogItem[] {
  const tokens = norm(query).split(" ").filter(Boolean);
  if (!tokens.length) return [];
  const scored: { item: CatalogItem; rank: number }[] = [];
  for (const item of items) {
    const d = docFor(item);
    let rank = 0;
    let ok = true;
    for (const t of tokens) {
      // A bare number means the game's place in the curriculum, not a digit inside some other number.
      if (/^\d+$/.test(t)) {
        if (Number(t) === item.order) rank += 0;
        else {
          ok = false;
          break;
        }
      } else if (d.name.includes(t)) rank += 0;
      else if (d.slug.includes(t)) rank += 1;
      else if (d.more.includes(t)) rank += 2;
      else {
        ok = false;
        break;
      }
    }
    if (ok) scored.push({ item, rank });
  }
  return scored.sort((a, b) => a.rank - b.rank || a.item.order - b.item.order).map((s) => s.item);
}
