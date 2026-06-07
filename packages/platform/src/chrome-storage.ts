/**
 * `KeyValueStore` backed by `chrome.storage.local`. Local-only by design — this
 * is never used for tokens or raw payloads, only preferences/people/sessions.
 */

import type { KeyValueStore } from "@snappdong/core-application";

export class ChromeKeyValueStore implements KeyValueStore {
  async get<T>(key: string): Promise<T | null> {
    const result = await chrome.storage.local.get(key);
    return (result[key] as T | undefined) ?? null;
  }

  async set<T>(key: string, value: T): Promise<void> {
    await chrome.storage.local.set({ [key]: value });
  }

  async remove(key: string): Promise<void> {
    await chrome.storage.local.remove(key);
  }
}
