import { ArrowLeftIcon, ArrowRightIcon } from "./Icons";

interface Props {
  href: string;
  dir: "prev" | "next";
  /** Small mono line above the title: "I.4", "III". */
  kicker?: string;
  title: string;
}

/**
 * The one "go to the neighbouring theory / chapter" button. Every pager on the site (theory pages, locked pages,
 * chapter lists, game chapters) uses it, so previous and next always have the same size, the same label row and the
 * same arrow. Put two of them, or one, inside <nav className="pager">.
 */
export function PagerCard({ href, dir, kicker, title }: Props) {
  return (
    <a className={`pager-card is-${dir}`} href={href}>
      <span className="pager-dir">
        {dir === "prev" && <ArrowLeftIcon />}
        <span>{dir === "prev" ? "Previous" : "Next"}</span>
        {dir === "next" && <ArrowRightIcon />}
      </span>
      {kicker && <span className="pager-ref">{kicker}</span>}
      <span className="pager-title">{title}</span>
    </a>
  );
}
