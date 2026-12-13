import { useSyncExternalStore } from "react";

interface Observable<T> {
  subscribe: (l: () => void) => () => void;
  getSnapshot: () => T;
}

/** Subscribe a component to one of the observable stores. */
export function useStore<T>(store: Observable<T>): T {
  return useSyncExternalStore(store.subscribe, store.getSnapshot);
}
