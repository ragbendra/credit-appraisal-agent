import { useCallback, useState } from "react";

// Entrance animations play once, not every time a tab is opened again.
const seen = new Set<string>();

/** [true if `id` has not been shown before, call when its entrance has finished] */
export function useFirstTime(id: string): [boolean, () => void] {
  const [first] = useState(() => !seen.has(id));
  const done = useCallback(() => void seen.add(id), [id]);
  return [first, done];
}
