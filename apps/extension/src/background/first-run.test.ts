import { afterEach, expect, it, vi } from "vitest";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetModules();
});

it("refreshes the granted tab without a popup and waits for delayed session discovery", async () => {
  vi.useFakeTimers();
  const added = vi.fn();
  const message = vi.fn();
  const headers = vi.fn();
  const reload = vi.fn().mockResolvedValue(undefined);
  const origin = "chrome-extension://test/";
  vi.stubGlobal("chrome", {
    permissions: { onAdded: { addListener: added } },
    tabs: {
      query: async () => [{ id: 7, url: "https://snappfood.ir/" }],
      reload,
      onRemoved: { addListener: vi.fn() },
      sendMessage: async () => ({ extras: null }),
    },
    runtime: { id: "test", getURL: () => origin, onMessage: { addListener: message } },
    webRequest: { onSendHeaders: { addListener: headers }, onCompleted: { addListener: vi.fn() } },
    storage: {
      session: {
        setAccessLevel: async () => {},
        get: async () => ({}),
        set: async () => {},
      },
    },
  });
  await import("./index.js");
  const onAdded = added.mock.calls[0]![0];
  onAdded({ origins: ["https://example.com/*"] });
  await vi.advanceTimersByTimeAsync(0);
  expect(reload).not.toHaveBeenCalled();
  onAdded({ origins: ["https://snappfood.ir/*"] });
  await vi.advanceTimersByTimeAsync(0);
  expect(reload).toHaveBeenCalledTimes(1);
  expect(reload).toHaveBeenCalledWith(7);

  const respond = vi.fn();
  message.mock.calls[0]![0](
    { type: "GET_SESSION" },
    { id: "test", url: origin + "popup.html" },
    respond,
  );
  await vi.advanceTimersByTimeAsync(3000);
  expect(respond).not.toHaveBeenCalled();
  headers.mock.calls[0]![0]({
    tabId: 7,
    url: "https://snappfood.ir/mobile/test",
    requestHeaders: [{ name: "Authorization", value: "Bearer test.test.test" }],
  });
  await vi.advanceTimersByTimeAsync(250);
  expect(respond).toHaveBeenCalledWith({
    session: expect.objectContaining({ token: "test.test.test" }),
  });
});
