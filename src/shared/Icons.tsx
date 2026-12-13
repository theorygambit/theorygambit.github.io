/*
  Interface icons, drawn like the rest of the app: a 24 unit grid, rounded 1.5 unit strokes (set once in ui.css as
  --ico-stroke), no fills except the one disc that means "you". Game glyphs live in src/ui/Icons.tsx.

  RULE: no text glyph is ever used as an icon. Not an arrow, a plus, a minus, a dot, a tick or a cross. If an icon is
  missing, draw it here. Sizes are set by the context in ui.css (.btn .ico = 18px, .ico-sm = 16px, .ico-inline = 1em).
*/
import type { ReactNode } from "react";

function Svg({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <svg className={`ico${className ? ` ${className}` : ""}`} viewBox="0 0 24 24" aria-hidden="true">
      {children}
    </svg>
  );
}

/** Home: the nested frames of the hypergame. */
export const HomeIcon = () => (
  <Svg>
    <path d="M12 3.5 21 19.5H3Z" />
    <path d="M12 9.5 16.4 17.5H7.6Z" />
    <circle className="solid" cx="12" cy="14.6" r="1.1" />
  </Svg>
);

/** Contents: an open book. */
export const BookIcon = () => (
  <Svg>
    <path d="M12 6.5C9.5 5 6.5 4.6 3.5 5v13c3-.4 6 0 8.5 1.5C14.5 18 17.5 17.6 20.5 18V5c-3-.4-6 0-8.5 1.5Z" />
    <path d="M12 6.5v13" />
  </Svg>
);

export const SearchIcon = () => (
  <Svg>
    <circle cx="10.5" cy="10.5" r="6" />
    <path d="M15 15l5.5 5.5" />
  </Svg>
);

/** Progress: the disc that is you, and a ring that is the book. */
export const YouIcon = () => (
  <Svg>
    <circle cx="12" cy="12" r="8.5" />
    <path className="solid-stroke" d="M12 3.5A8.5 8.5 0 0 1 20.5 12" />
    <circle className="solid" cx="12" cy="12" r="2.6" />
  </Svg>
);

/** Games: the filled disc and the ring, the grammar of every game. */
export const GamesIcon = () => (
  <Svg>
    <circle className="solid" cx="8.5" cy="12" r="4.5" />
    <circle cx="15.5" cy="12" r="4.5" />
  </Svg>
);

export const PlayIcon = () => (
  <Svg>
    <path className="solid" d="M8 5.5v13L19 12Z" />
  </Svg>
);

/** Eye: used by "Switch eyes" on the home page. */
export const EyeIcon = () => (
  <Svg>
    <path d="M2.5 12C5 7.6 8.2 5.6 12 5.6S19 7.6 21.5 12C19 16.4 15.8 18.4 12 18.4S5 16.4 2.5 12Z" />
    <circle className="solid" cx="12" cy="12" r="2.6" />
  </Svg>
);

export const LockIcon = () => (
  <Svg>
    <rect x="5.5" y="10.5" width="13" height="9.5" />
    <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" />
    <circle className="solid" cx="12" cy="15.2" r="1.2" />
  </Svg>
);

export const CloseIcon = () => (
  <Svg>
    <path d="M6 6l12 12M18 6 6 18" />
  </Svg>
);

export const ArrowRightIcon = () => (
  <Svg>
    <path d="M4.5 12h15M14 6.5 19.5 12 14 17.5" />
  </Svg>
);

export const ArrowLeftIcon = () => (
  <Svg>
    <path d="M19.5 12h-15M10 6.5 4.5 12 10 17.5" />
  </Svg>
);

export const ChevronIcon = () => (
  <Svg>
    <path d="M9 5l7 7-7 7" />
  </Svg>
);

export const BookmarkIcon = ({ on }: { on?: boolean }) => (
  <Svg>
    <path className={on ? "solid" : undefined} d="M6.5 3.5h11v17L12 16.5l-5.5 4Z" />
  </Svg>
);

export const TextSizeIcon = () => (
  <Svg>
    <path d="M3 18 8 6l5 12M4.8 14h6.4" />
    <path d="M15 18l3-7 3 7M16.1 15.6h3.8" />
  </Svg>
);

export const ListIcon = () => (
  <Svg>
    <path d="M8 6.5h12M8 12h12M8 17.5h12" />
    <circle className="solid" cx="4" cy="6.5" r="1" />
    <circle className="solid" cx="4" cy="12" r="1" />
    <circle className="solid" cx="4" cy="17.5" r="1" />
  </Svg>
);

export const CheckIcon = () => (
  <Svg>
    <path d="M5 12.5 10 17.5 19 7" />
  </Svg>
);

export const ExternalIcon = () => (
  <Svg>
    <path d="M10 5H5v14h14v-5M13 11l7-7M14.5 4H20v5.5" />
  </Svg>
);

export const SunIcon = () => (
  <Svg>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1" />
  </Svg>
);

export const MoonIcon = () => (
  <Svg>
    <path d="M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5Z" />
  </Svg>
);

export const PlusIcon = () => (
  <Svg>
    <path d="M12 5v14M5 12h14" />
  </Svg>
);

export const MinusIcon = () => (
  <Svg>
    <path d="M5 12h14" />
  </Svg>
);

/** Both ways: the logic arrow in prose, replacing the text glyph. */
export const ArrowBothIcon = () => (
  <Svg>
    <path d="M3.5 12h17M8 7.5 3.5 12 8 16.5M16 7.5 20.5 12 16 16.5" />
  </Svg>
);

/** The separator between two facts on one line ("Chapter I, The Map of Games"). Replaces the middle dot character. */
export const SepIcon = () => (
  <Svg className="ico-sep">
    <circle className="solid" cx="12" cy="12" r="1.6" />
  </Svg>
);

export const TextSmallerIcon = () => (
  <Svg>
    <path d="M3 18 8.5 6 14 18M5 14h7M16.5 12h5" />
  </Svg>
);

export const TextLargerIcon = () => (
  <Svg>
    <path d="M3 18 8.5 6 14 18M5 14h7M16.5 12h5M19 9.5v5" />
  </Svg>
);
