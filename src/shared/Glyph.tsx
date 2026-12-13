import { GameGlyph } from "../ui/Icons";

/** The small mark of a theory's game, at 48px unless told otherwise. */
export function Glyph({ slug, size = 48 }: { slug: string; size?: number }) {
  return (
    <span className="glyph" style={{ width: size, height: size }}>
      <GameGlyph slug={slug} />
    </span>
  );
}
