/**
 * Application ports (interfaces). Concrete implementations live in the platform
 * layer (Chrome today, Android later). The application core depends only on
 * these abstractions, never on Chrome APIs.
 */

import type { Provider, RequestSpec, SessionContext } from "@snappdong/providers";

/** Executes a declarative request and returns parsed JSON. Implemented by the platform. */
export interface RequestExecutor {
  execute(spec: RequestSpec): Promise<unknown>;
}

/** Supplies the transient session context (Bearer token + query params) from the live page. */
export interface SessionContextProvider {
  /** Returns the context, or null when the user is not authenticated. */
  get(): Promise<SessionContext | null>;
}

/** Reads a key from the live page's own localStorage (e.g. the frontend basket). */
export interface PageLocalStorageReader {
  read(key: string): Promise<string | null>;
}

/** Local key/value persistence. Used ONLY for non-sensitive data (prefs, people, split sessions). */
export interface KeyValueStore {
  get<T>(key: string): Promise<T | null>;
  set<T>(key: string, value: T): Promise<void>;
  remove(key: string): Promise<void>;
}

/** Resolves the provider responsible for a given page URL. */
export type ProviderResolver = (url: string) => Provider | undefined;
