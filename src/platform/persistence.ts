import { parseSwimState, type SwimState } from '../simulation/swim';

export const SWIM_STORAGE_KEY = 'pelagic.swim.v1';

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** Loads the last accepted snapshot. A corrupt record is ignored. */
export function readSwimSnapshot(store: KeyValueStore): SwimState | null {
  let raw: string | null;
  try {
    raw = store.getItem(SWIM_STORAGE_KEY);
  } catch {
    return null;
  }
  if (!raw) return null;
  try {
    return parseSwimState(JSON.parse(raw));
  } catch {
    return null;
  }
}

/** Writes a validated snapshot. Returns false when the store refuses it. */
export function writeSwimSnapshot(
  store: KeyValueStore,
  state: SwimState,
): boolean {
  const parsed = parseSwimState(state);
  if (!parsed) return false;
  try {
    store.setItem(SWIM_STORAGE_KEY, JSON.stringify(parsed));
    return true;
  } catch {
    return false;
  }
}

/** The only module allowed to touch the browser key/value store. */
export function browserStore(): KeyValueStore | null {
  try {
    return localStorage;
  } catch {
    return null;
  }
}
