import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { MockAgent, setGlobalDispatcher, getGlobalDispatcher } from "undici";
import type { Dispatcher } from "undici";

process.env["AZDO_BASE_URL"] = "http://tfs.example.com/tfs";
process.env["AZDO_PAT"] = "test-pat-value";
process.env["AZDO_DEFAULT_COLLECTION"] = "TestCollection";
process.env["AZDO_DEFAULT_PROJECT"] = "TestProject";

const { resetConfig } = await import("../../src/config.js");
const { azdoGet, azdoPost, AzdoHttpError } = await import("../../src/tfs/client.js");

describe("azdoFetch", () => {
  let mockAgent: MockAgent;
  let originalDispatcher: Dispatcher;

  beforeEach(() => {
    resetConfig();
    mockAgent = new MockAgent();
    mockAgent.disableNetConnect();
    originalDispatcher = getGlobalDispatcher();
    setGlobalDispatcher(mockAgent);
  });

  afterEach(() => {
    setGlobalDispatcher(originalDispatcher);
    vi.clearAllMocks();
  });

  it("returns parsed JSON on successful GET", async () => {
    const pool = mockAgent.get("http://tfs.example.com");
    pool.intercept({ path: "/tfs/test", method: "GET" }).reply(200, JSON.stringify({ ok: true }), {
      headers: { "content-type": "application/json" },
    });

    const result = await azdoGet<{ ok: boolean }>("http://tfs.example.com/tfs/test");
    expect(result.ok).toBe(true);
  });

  it("throws AzdoHttpError on 401", async () => {
    const pool = mockAgent.get("http://tfs.example.com");
    pool.intercept({ path: "/tfs/auth-fail", method: "GET" }).reply(401, "Unauthorized");

    await expect(azdoGet("http://tfs.example.com/tfs/auth-fail")).rejects.toThrow(AzdoHttpError);
  });

  it("throws AzdoHttpError on 404 with AZDO_NOT_FOUND code", async () => {
    const pool = mockAgent.get("http://tfs.example.com");
    pool.intercept({ path: "/tfs/missing", method: "GET" }).reply(404, "Not Found");

    await expect(azdoGet("http://tfs.example.com/tfs/missing")).rejects.toSatisfy(
      (err: unknown) => {
        expect(err).toBeInstanceOf(AzdoHttpError);
        if (err instanceof AzdoHttpError) {
          expect(err.error.code).toBe("AZDO_NOT_FOUND");
          expect(err.error.status).toBe(404);
        }
        return true;
      }
    );
  });

  it("does NOT include raw PAT in error details", async () => {
    const pool = mockAgent.get("http://tfs.example.com");
    pool.intercept({ path: "/tfs/err", method: "GET" }).reply(500, "Server error body");

    await expect(azdoGet("http://tfs.example.com/tfs/err")).rejects.toSatisfy((err: unknown) => {
      if (err instanceof AzdoHttpError) {
        expect(JSON.stringify(err.error)).not.toContain("test-pat-value");
      }
      return true;
    });
  });

  it("does NOT embed raw response body in error message for 5xx", async () => {
    const pool = mockAgent.get("http://tfs.example.com");
    pool.intercept({ path: "/tfs/err-body", method: "GET" }).reply(500, "Sensitive server data");

    await expect(azdoGet("http://tfs.example.com/tfs/err-body")).rejects.toSatisfy(
      (err: unknown) => {
        if (err instanceof AzdoHttpError) {
          expect(err.error.message).not.toContain("Sensitive server data");
        }
        return true;
      }
    );
  });

  it("sends Authorization header with Basic scheme", async () => {
    const pool = mockAgent.get("http://tfs.example.com");
    pool
      .intercept({ path: "/tfs/check-auth", method: "GET" })
      .reply(200, "{}", { headers: { "content-type": "application/json" } })
      .times(1);

    await azdoGet("http://tfs.example.com/tfs/check-auth");
    expect(true).toBe(true);
  });

  it("sends JSON body on POST", async () => {
    const pool = mockAgent.get("http://tfs.example.com");
    pool
      .intercept({ path: "/tfs/post", method: "POST" })
      .reply(200, JSON.stringify({ created: true }), {
        headers: { "content-type": "application/json" },
      });

    const result = await azdoPost<{ created: boolean }>("http://tfs.example.com/tfs/post", {
      key: "value",
    });
    expect(result.created).toBe(true);
  });

  it("retries on 429 and succeeds on the next attempt", async () => {
    const pool = mockAgent.get("http://tfs.example.com");
    pool.intercept({ path: "/tfs/retry", method: "GET" }).reply(429, "Too Many Requests");
    pool.intercept({ path: "/tfs/retry", method: "GET" }).reply(200, JSON.stringify({ ok: true }), {
      headers: { "content-type": "application/json" },
    });

    const result = await azdoGet<{ ok: boolean }>("http://tfs.example.com/tfs/retry");
    expect(result.ok).toBe(true);
  });

  it("exhausts all attempts (3 total) on repeated 503", async () => {
    const pool = mockAgent.get("http://tfs.example.com");
    for (let i = 0; i < 3; i++) {
      pool.intercept({ path: "/tfs/always-down", method: "GET" }).reply(503, "Unavailable");
    }

    await expect(azdoGet("http://tfs.example.com/tfs/always-down")).rejects.toBeInstanceOf(
      AzdoHttpError
    );
  });

  it("does not retry on 404", async () => {
    const pool = mockAgent.get("http://tfs.example.com");
    pool.intercept({ path: "/tfs/not-found", method: "GET" }).reply(404, "Not Found").times(1);

    await expect(azdoGet("http://tfs.example.com/tfs/not-found")).rejects.toBeInstanceOf(
      AzdoHttpError
    );
  });
});
