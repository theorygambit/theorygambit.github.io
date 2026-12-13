import { useEffect, useSyncExternalStore } from "react";
import { BackgroundCanvas } from "./ui/BackgroundCanvas";
import { DebugOverlay } from "./ui/DebugOverlay";
import { GameScreen } from "./ui/GameScreen";
import { GamesScreen } from "./ui/GamesScreen";
import { GamesChapterScreen } from "./ui/GamesChapterScreen";
import { router, tabOf } from "./app/Router";
import { chrome } from "./app/chrome";
import { readerSettings } from "./app/stores";
import { TabBar } from "./app/TabBar";
import { Toaster } from "./app/Toast";
import { useStore } from "./app/useStore";
import { NotFoundScreen } from "./app/pages/NotFound";
import { ContentsScreen } from "./app/pages/ContentsScreen";
import { BookChapterScreen } from "./app/pages/ChapterScreen";
import { SearchScreen } from "./app/pages/SearchScreen";
import { YouScreen } from "./app/pages/YouScreen";
import { HomeScreen } from "./home/HomeScreen";
import { TheoryScreen } from "./reader/TheoryScreen";

export default function App() {
  const route = useSyncExternalStore(router.subscribe, router.getSnapshot);
  const { tabsHidden } = useStore(chrome);
  const debug = new URLSearchParams(location.search).get("debug") === "layout";
  useEffect(() => readerSettings.apply(), []);
  const ambient = route.name === "games" || route.name === "contents" || route.name === "gamesChapter";
  const inGame = route.name === "game";
  return (
    <>
      <BackgroundCanvas active={ambient} />
      {route.name === "home" && <HomeScreen />}
      {route.name === "contents" && <ContentsScreen />}
      {route.name === "chapter" && <BookChapterScreen key={route.id} id={route.id} />}
      {route.name === "theory" && <TheoryScreen key={route.slug} slug={route.slug} section={route.section} />}
      {route.name === "search" && <SearchScreen key="s" q={route.q} />}
      {route.name === "you" && <YouScreen />}
      {route.name === "games" && <GamesScreen />}
      {route.name === "gamesChapter" && <GamesChapterScreen key={route.id} id={route.id} />}
      {route.name === "game" && <GameScreen key={route.slug} slug={route.slug} />}
      {route.name === "notfound" && <NotFoundScreen />}
      {!inGame && <TabBar active={tabOf(route)} hidden={tabsHidden && route.name === "theory"} />}
      <Toaster />
      {debug && <DebugOverlay />}
    </>
  );
}
