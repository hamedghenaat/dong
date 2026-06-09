/** Public surface of the Chrome platform layer. */

export * from "./messaging.js";
export { ChromeKeyValueStore } from "./chrome-storage.js";
export {
  ChromeRequestExecutor,
  ChromeSessionContextProvider,
  ChromeCapturedPayloadProvider,
  ChromePageLocalStorageReader,
  getActiveTabUrl,
  getTargetTab,
  getTargetTabId,
  clearBackgroundCache,
} from "./chrome-gateway.js";
export {
  SNAPPFOOD_ORIGIN,
  hasHostPermission,
  requestHostPermission,
  removeHostPermission,
} from "./permissions.js";
