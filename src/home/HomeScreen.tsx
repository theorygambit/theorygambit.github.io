import { Cover } from "./Cover";
import { HyperAct } from "./HyperAct";
import { MetaAct } from "./MetaAct";
import { SynthAct } from "./SynthAct";
import { WallAct } from "./WallAct";
import { Finale } from "./Finale";

/** The home page: ordinary vertical scrolling, one section after another. */
export function HomeScreen() {
  return (
    <div className="screen home home-page" data-screen="home">
      <Cover />
      <HyperAct />
      <MetaAct />
      <SynthAct />
      <WallAct />
      <Finale />
    </div>
  );
}
