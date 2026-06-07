/**
 * Provider registry (Factory/Registry pattern). Chooses the correct provider by
 * page URL. New providers are added by registering them here — nothing else in
 * the system needs to know about specific sites.
 */

import type { Provider } from "./shared/types.js";
import { snappfoodProvider } from "./snappfood/provider.js";

const PROVIDERS: readonly Provider[] = [snappfoodProvider];

export function resolveProviderByUrl(url: string): Provider | undefined {
  return PROVIDERS.find((p) => p.matchesUrl(url));
}

export function getProviderById(id: string): Provider | undefined {
  return PROVIDERS.find((p) => p.id === id);
}

export function listProviders(): readonly Provider[] {
  return PROVIDERS;
}
