import { parseDemoCase, type DemoCase } from "./model";

// sessionStorage is per tab and per origin, which is exactly the scope of the demo:
// /demo and /demo/authority share one record through ordinary same-tab links, and
// nothing reaches a server. Every function here fails closed instead of throwing.

/** Bump the suffix whenever the stored shape changes; older records are then ignored. */
export const DEMO_CASE_STORAGE_KEY = "pawlytics:demo-case:v2";

/** A valid record is about 400 characters; anything far larger is not ours. */
const MAX_RECORD_LENGTH = 2_000;

/** Fired after every successful write, so each view of the case in this tab stays in sync. */
const CHANGE_EVENT = "pawlytics:demo-case-change";

function sessionStore(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null; // Accessing storage throws when the browser blocks it.
  }
}

export function readDemoCase(): DemoCase | null {
  try {
    const raw = sessionStore()?.getItem(DEMO_CASE_STORAGE_KEY);
    if (!raw || raw.length > MAX_RECORD_LENGTH) return null;
    return parseDemoCase(JSON.parse(raw));
  } catch {
    return null;
  }
}

function write(change: (store: Storage) => void): boolean {
  const store = sessionStore();
  if (!store) return false;
  try {
    change(store);
  } catch {
    return false; // Quota or privacy errors.
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
  return true;
}

/** Returns false when the browser refuses storage. */
export function saveDemoCase(item: DemoCase): boolean {
  return write((store) => store.setItem(DEMO_CASE_STORAGE_KEY, JSON.stringify(item)));
}

/** Removes only this feature's record; the local report draft and other keys stay. */
export function clearDemoCase(): boolean {
  return write((store) => store.removeItem(DEMO_CASE_STORAGE_KEY));
}

/**
 * Calls back with the stored case whenever it changes in this tab, and when the browser
 * restores the page from its back/forward cache, so no view ever shows a stale status.
 * Returns the cleanup function.
 */
export function onDemoCaseChange(callback: (item: DemoCase | null) => void): () => void {
  const reread = () => callback(readDemoCase());
  const restore = (event: PageTransitionEvent) => {
    if (event.persisted) reread();
  };
  window.addEventListener(CHANGE_EVENT, reread);
  window.addEventListener("pageshow", restore);
  return () => {
    window.removeEventListener(CHANGE_EVENT, reread);
    window.removeEventListener("pageshow", restore);
  };
}
