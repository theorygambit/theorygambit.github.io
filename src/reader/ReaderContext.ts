import { createContext, useContext } from "react";
import type { Theory } from "../book/Theory";

export interface ReaderContextValue {
  theory: Theory | null;
  /** Open the sheet on source number `n` of the current theory. */
  openSource: (n: number) => void;
  /** How many sources the current theory lists. Marks beyond this stay plain text. */
  sourceCount: number;
}

export const ReaderContext = createContext<ReaderContextValue>({ theory: null, openSource: () => undefined, sourceCount: 0 });
export const useReader = (): ReaderContextValue => useContext(ReaderContext);
