import { afterEach, expect, it, vi } from "vitest";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetModules();
});

async function setup() {
  const sendMessage = vi.fn().mockResolvedValue({ extras: null });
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
      sendMessage,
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
  const request = (retry = false) => {
    const respond = vi.fn();
    message.mock.calls[0]![0](
      { type: "GET_SESSION", retry },
      { id: "test", url: origin + "popup.html" },
      respond,
    );
    return respond;
  };
  const signIn = () =>
    headers.mock.calls[0]![0]({
      tabId: 7,
      url: "https://snappfood.ir/mobile/test",
      requestHeaders: [{ name: "Authorization", value: "Bearer test.test.test" }],
    });
  return { onAdded, reload, sendMessage, request, signIn };
}

it("refreshes the granted tab without a popup and waits for delayed session discovery", async () => {
  const { onAdded, reload, request, signIn } = await setup();
  onAdded({ origins: ["https://example.com/*"] });
  await vi.advanceTimersByTimeAsync(0);
  expect(reload).not.toHaveBeenCalled();
  onAdded({ origins: ["https://snappfood.ir/*"] });
  await vi.advanceTimersByTimeAsync(0);
  expect(reload).toHaveBeenCalledTimes(1);
  expect(reload).toHaveBeenCalledWith(7);

  const respond = request();
  await vi.advanceTimersByTimeAsync(3000);
  expect(respond).not.toHaveBeenCalled();
  signIn();
  await vi.advanceTimersByTimeAsync(250);
  expect(respond).toHaveBeenCalledWith({
    session: expect.objectContaining({ token: "test.test.test" }),
  });
});

it("recovers once after extension reload even with simultaneous popup requests", async () => {
  const { sendMessage, reload, request, signIn } = await setup();
  sendMessage.mockRejectedValue(new Error("Receiving end does not exist"));
  const first = request();
  const second = request();
  await vi.advanceTimersByTimeAsync(500);
  expect(reload).toHaveBeenCalledTimes(1);
  signIn();
  await vi.advanceTimersByTimeAsync(250);
  for (const respond of [first, second]) {
    expect(respond).toHaveBeenCalledWith({
      session: expect.objectContaining({ token: "test.test.test" }),
    });
  }
});

it("only refreshes a connected signed-out tab on explicit retry and bounds the wait", async () => {
  const { reload, request, signIn } = await setup();
  const initial = request();
  await vi.advanceTimersByTimeAsync(0);
  expect(initial).toHaveBeenCalledWith({ session: null });
  expect(reload).not.toHaveBeenCalled();
  const timeout = request(true);
  await vi.advanceTimersByTimeAsync(10_100);
  expect(timeout).toHaveBeenCalledWith({ session: null });
  expect(reload).toHaveBeenCalledTimes(1);
  const retry = request(true);
  await vi.advanceTimersByTimeAsync(100);
  expect(reload).toHaveBeenCalledTimes(2);
  signIn();
  await vi.advanceTimersByTimeAsync(250);
  expect(retry).toHaveBeenCalledWith({
    session: expect.objectContaining({ token: "test.test.test" }),
  });
});
