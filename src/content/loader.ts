/**
 * Vite reads every .txt file in src/content/compendium at build time. That is the whole "content layer":
 * put a new part there and `BookLibrary` activates every theory in it. Nothing else needs editing.
 */
export function loadCompendiumParts(): Record<string, string> {
  const raw = import.meta.glob("./compendium/*.txt", { query: "?raw", import: "default", eager: true }) as Record<string, string>;
  const out: Record<string, string> = {};
  for (const [path, text] of Object.entries(raw)) out[path.replace(/^.*\//, "")] = text;
  return out;
}
