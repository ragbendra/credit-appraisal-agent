import { createContext, useCallback, useContext, useState } from "react";

// Entrance animations play once, not every time a tab is opened again.
const seen = new Set<string>();

/** Says whose screen this is, so each case gets its own first time. */
export const OnceScope = createContext("");

/** [true if `id` has not been shown before, call when its entrance has finished] */
export function useFirstTime(id: string): [boolean, () => void] {
  const key = `${useContext(OnceScope)}:${id}`;
  const [first] = useState(() => !seen.has(key));
  const done = useCallback(() => void seen.add(key), [key]);
  return [first, done];
}
