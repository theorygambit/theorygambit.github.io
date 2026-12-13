import { useEffect, useRef, useState } from "react";
import { Cover } from "./Cover";
import { HyperAct } from "./HyperAct";
import { MetaAct } from "./MetaAct";
import { SynthAct } from "./SynthAct";
import { WallAct } from "./WallAct";
import { Finale } from "./Finale";
import { ScrollBus } from "./ScrollBus";

export function HomeScreen() {
  const scroller = useRef<HTMLDivElement>(null);
  const [bus, setBus] = useState<ScrollBus | null>(null);
  useEffect(() => {
    if (!scroller.current) return;
    const b = new ScrollBus(scroller.current);
    setBus(b);
    return () => b.dispose();
  }, []);
  return (
    <div className="screen home home-page" ref={scroller} data-screen="home">
      <Cover />
      {bus && <HyperAct bus={bus} />}
      <MetaAct />
      <SynthAct />
      <WallAct />
      <Finale />
    </div>
  );
}
