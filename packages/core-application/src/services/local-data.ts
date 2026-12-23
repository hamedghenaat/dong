/**
 * Local-only persistence services. These touch user-provided local data such as
 * saved people, preferences and split sessions. Tokens and raw provider payloads
 * are never written here.
 */

import type { Person, SharedAllocationMode, LineSplit } from "@snappdong/core-domain";
import type { KeyValueStore } from "../ports.js";

export const THEME_KEY = "snappdong.theme";

const KEYS = {
  people: "snappdong.people",
  preferences: "snappdong.preferences",
  sessions: "snappdong.splitSessions",
} as const;

export interface Preferences {
  /** Default allocation mode for shared VAT-free charges. */
  sharedMode: SharedAllocationMode;
  /** Optional card number included in locally generated share messages. */
  cardNumber: string;
}

export const DEFAULT_PREFERENCES: Preferences = {
  sharedMode: "equal",
  cardNumber: "",
};

export interface SavedSplitSession {
  id: string;
  label: string;
  people: Person[];
  lineSplits: LineSplit[];
  sharedMode: SharedAllocationMode;
  savedAt: string;
}

export class LocalDataService {
  constructor(private readonly store: KeyValueStore) {}

  async getPeople(): Promise<Person[]> {
    return (await this.store.get<Person[]>(KEYS.people)) ?? [];
  }

  async savePeople(people: Person[]): Promise<void> {
    await this.store.set(KEYS.people, people);
  }

  async getPreferences(): Promise<Preferences> {
    const stored = await this.store.get<Partial<Preferences>>(KEYS.preferences);
    return { ...DEFAULT_PREFERENCES, ...(stored ?? {}) };
  }

  async savePreferences(prefs: Preferences): Promise<void> {
    await this.store.set(KEYS.preferences, prefs);
  }

  async getSplitSessions(): Promise<SavedSplitSession[]> {
    return (await this.store.get<SavedSplitSession[]>(KEYS.sessions)) ?? [];
  }

  async saveSplitSession(session: SavedSplitSession): Promise<void> {
    const sessions = await this.getSplitSessions();
    const next = sessions.filter((s) => s.id !== session.id);
    next.push(session);
    await this.store.set(KEYS.sessions, next);
  }

  /** Clear everything Snappdong has stored locally (privacy control). */
  async clearAll(): Promise<void> {
    await Promise.all([
      this.store.remove(KEYS.people),
      this.store.remove(KEYS.preferences),
      this.store.remove(THEME_KEY),
      this.store.remove(KEYS.sessions),
    ]);
  }
}
