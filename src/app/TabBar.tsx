import type { ReactNode } from "react";
import { BookIcon, GamesIcon, HomeIcon, SearchIcon, YouIcon } from "../shared/Icons";
import { router, type Tab } from "./Router";

const TABS: { id: Tab; label: string; path: string; icon: ReactNode }[] = [
  { id: "home", label: "Home", path: "/", icon: <HomeIcon /> },
  { id: "contents", label: "Contents", path: "/contents", icon: <BookIcon /> },
  { id: "search", label: "Search", path: "/search", icon: <SearchIcon /> },
  { id: "you", label: "Progress", path: "/you", icon: <YouIcon /> },
  // Games is always the last tab, so a game is one tap away from anywhere.
  { id: "games", label: "Games", path: "/games", icon: <GamesIcon /> },
];

export function TabBar({ active, hidden }: { active: Tab; hidden: boolean }) {
  return (
    <nav className={`tabbar${hidden ? " is-hidden" : ""}`} aria-label="Main sections">
      {TABS.map((t) => (
        <a key={t.id} className={`tab${t.id === active ? " is-active" : ""}`} href={router.href(t.path)} aria-current={t.id === active ? "page" : undefined}>
          {t.icon}
          <span>{t.label}</span>
        </a>
      ))}
    </nav>
  );
}
