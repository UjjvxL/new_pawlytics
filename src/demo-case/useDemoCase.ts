import { useCallback, useEffect, useState } from "react";
import type { DemoCase } from "./model";
import { clearDemoCase, onDemoCaseChange, readDemoCase, saveDemoCase } from "./storage";

/**
 * This tab's demo case, kept in sync with sessionStorage and with every other view of
 * the case on the page (for example the officer card and its map pin).
 *
 * `update(next)` saves the case (or clears it when `next` is null) and only then
 * updates state, so the screen never shows a change the other demo page cannot see.
 * It returns false when the browser refused storage, so the caller can ask for a retry.
 */
export function useDemoCase(enabled = true) {
  const [item, setItem] = useState<DemoCase | null>(() => (enabled ? readDemoCase() : null));

  useEffect(() => (enabled ? onDemoCaseChange(setItem) : undefined), [enabled]);

  const update = useCallback((next: DemoCase | null): boolean => {
    const saved = next ? saveDemoCase(next) : clearDemoCase();
    if (saved) setItem(next);
    return saved;
  }, []);

  return [item, update] as const;
}
