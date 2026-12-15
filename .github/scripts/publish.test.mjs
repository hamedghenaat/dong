import test from "node:test";
import assert from "node:assert/strict";
import { publish } from "./publish.mjs";

const itemId = "abcdefghijklmnop".repeat(2);
const env = {
  CHROME_PUBLISHER_ID: "publisher",
  CHROME_EXTENSION_ID: itemId,
  CHROME_CLIENT_ID: "client",
  CHROME_CLIENT_SECRET: "fake-secret",
  CHROME_REFRESH_TOKEN: "fake-refresh",
};
const version = "1.0.0";
const zip = Buffer.from("sample");
const token = { access_token: "fake-access" };
const ok = { itemId, uploadState: "SUCCEEDED", crxVersion: version };
const submit = () => publish(env, zip, version, async () => {});
function mockGoogle(t, ...responses) {
  return t.mock.method(globalThis, "fetch", async () => {
    assert(responses.length, "Unexpected network call");
    const next = responses.shift();
    return next instanceof Response ? next : Response.json(next);
  }).mock;
}

test("missing settings stop the release before authentication", async (t) => {
  const calls = mockGoogle(t);
  await assert.rejects(publish({}, zip, version), /CHROME_PUBLISHER_ID/);
  assert.equal(calls.callCount(), 0);
});
test("uploads the checked ZIP to the intended listing and submits for review", async (t) => {
  const calls = mockGoogle(t, token, ok, { itemId, state: "PENDING_REVIEW" });
  assert.equal(await submit(), "PENDING_REVIEW");
  const [oauth, upload, submission] = calls.calls.map((c) => c.arguments);
  assert.equal(oauth[0], "https://oauth2.googleapis.com/token");
  assert.equal(oauth[1].body.get("grant_type"), "refresh_token");
  assert.equal(
    upload[0],
    `https://chromewebstore.googleapis.com/upload/v2/publishers/publisher/items/${itemId}:upload`,
  );
  assert.equal(upload[1].body, zip);
  assert.equal(upload[1].headers.Authorization, "Bearer fake-access");
  assert.equal(
    submission[0],
    `https://chromewebstore.googleapis.com/v2/publishers/publisher/items/${itemId}:publish`,
  );
  assert.deepEqual(JSON.parse(submission[1].body), {
    publishType: "DEFAULT_PUBLISH",
    skipReview: false,
  });
});
test("waits for asynchronous processing", async (t) => {
  const calls = mockGoogle(
    t,
    token,
    { itemId, uploadState: "IN_PROGRESS" },
    { lastAsyncUploadState: "IN_PROGRESS" },
    { lastAsyncUploadState: "SUCCEEDED" },
    { itemId, state: "PUBLISHED" },
  );
  assert.equal(await submit(), "PUBLISHED");
  assert.deepEqual(
    calls.calls.slice(2).map((c) => c.arguments[0].split(":").at(-1)),
    ["fetchStatus", "fetchStatus", "publish"],
  );
});
for (const result of [
  { ...ok, uploadState: "FAILED" },
  { ...ok, crxVersion: "0.1.0" },
  { ...ok, itemId: "other" },
]) {
  test(
    "never submits an unsuccessful or mismatched upload " + JSON.stringify(result),
    async (t) => {
      const calls = mockGoogle(t, token, result);
      await assert.rejects(submit(), /Upload/);
      assert.equal(calls.callCount(), 2);
    },
  );
}
test("does not print OAuth response bodies on failure", async (t) => {
  mockGoogle(t, new Response("private data", { status: 401 }));
  await assert.rejects(
    submit(),
    (error) => error.message.includes("401") && !error.message.includes("private data"),
  );
});
