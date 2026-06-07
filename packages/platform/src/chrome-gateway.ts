/**
 * Popup-side adapters that fulfill the application ports by messaging the
 * background service worker. The popup never fetches or reads the token
 * directly; the background worker owns that, keeping the token in one place.
 */

import type {
  RequestExecutor,
  SessionContextProvider,
  CapturedPayloadProvider,
  PageLocalStorageReader,
} from "@snappdong/core-application";
import type { RequestSpec, SessionContext, InvoiceSource } from "@snappdong/providers";
import type {
  ExecuteResponse,
  SessionResponse,
  PayloadsResponse,
  LocalStorageResponse,
} from "./messaging.js";

async function send<T>(message: unknown): Promise<T> {
  return (await chrome.runtime.sendMessage(message)) as T;
}

export class ChromeRequestExecutor implements RequestExecutor {
  async execute(spec: RequestSpec): Promise<unknown> {
    const res = await send<ExecuteResponse>({ type: "EXECUTE_REQUEST", spec });
    if (!res.ok) throw new Error(res.error);
    return res.data;
  }
}

export class ChromeSessionContextProvider implements SessionContextProvider {
  async get(): Promise<SessionContext | null> {
    const res = await send<SessionResponse>({ type: "GET_SESSION" });
    return res.session;
  }
}

export class ChromeCapturedPayloadProvider implements CapturedPayloadProvider {
  async get(source: InvoiceSource): Promise<unknown | null> {
    const res = await send<PayloadsResponse>({ type: "GET_PAYLOADS" });
    return res.payloads?.[source] ?? null;
  }
}

export class ChromePageLocalStorageReader implements PageLocalStorageReader {
  async read(key: string): Promise<string | null> {
    const res = await send<LocalStorageResponse>({ type: "GET_LOCAL_STORAGE", key });
    return res.value ?? null;
  }
}

/** URL of the active tab, used to resolve the provider. */
export async function getActiveTabUrl(): Promise<string | undefined> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab?.url;
}

export async function clearBackgroundCache(): Promise<void> {
  await send({ type: "CLEAR_CACHE" });
}
