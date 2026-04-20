import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { MockAgent, setGlobalDispatcher, getGlobalDispatcher } from "undici";
import type { Dispatcher } from "undici";

process.env["AZDO_BASE_URL"] = "http://tfs.example.com/tfs";
process.env["AZDO_PAT"] = "test-pat-value";
process.env["AZDO_DEFAULT_COLLECTION"] = "TestCollection";
process.env["AZDO_DEFAULT_PROJECT"] = "TestProject";
delete process.env["AZDO_API_VERSION"];

const { resetConfig } = await import("../../src/config.js");
const { detectCapabilities, resetCapabilities } = await import("../../src/tfs/capabilities.js");

const CONNECTION_DATA = {
  authenticatedUser: {
    id: "user-id-123",
    providerDisplayName: "Test User",
    properties: { Account: { $value: "testuser@example.com" } },
  },
};

describe("detectCapabilities", () => {
  let mockAgent: MockAgent;
  let originalDispatcher: Dispatcher;

  beforeEach(() => {
    resetConfig();
    resetCapabilities();
    mockAgent = new MockAgent();
    mockAgent.disableNetConnect();
    originalDispatcher = getGlobalDispatcher();
    setGlobalDispatcher(mockAgent);
  });

  afterEach(() => {
    setGlobalDispatcher(originalDispatcher);
  });

  it("detects server capabilities from ConnectionData", async () => {
    const pool = mockAgent.get("http://tfs.example.com");
    pool
      .intercept({ path: "/tfs/_apis/ConnectionData?api-version=1.0", method: "GET" })
      .reply(200, JSON.stringify(CONNECTION_DATA), {
        headers: { "content-type": "application/json" },
      });
    for (const v of ["7.2", "7.1", "7.0", "6.1"]) {
      pool.intercept({ path: new RegExp(`api-version=${v}`), method: "GET" }).reply(400, "Bad");
    }
    pool
      .intercept({ path: /api-version=6\.0/, method: "GET" })
      .reply(200, JSON.stringify({ value: [], count: 0 }), {
        headers: { "content-type": "application/json" },
      });

    const caps = await detectCapabilities();
    expect(caps.maxApiVersion).toBe("6.0");
    expect(caps.serverVersion).toContain("2020");
    expect(caps.currentUser?.displayName).toBe("Test User");
    expect(caps.currentUser?.uniqueName).toBe("testuser@example.com");
  });

  it("caches capabilities on repeated calls without extra HTTP requests", async () => {
    const pool = mockAgent.get("http://tfs.example.com");
    pool
      .intercept({ path: "/tfs/_apis/ConnectionData?api-version=1.0", method: "GET" })
      .reply(200, JSON.stringify(CONNECTION_DATA), {
        headers: { "content-type": "application/json" },
      })
      .times(1);
    for (const v of ["7.2", "7.1", "7.0", "6.1"]) {
      pool.intercept({ path: new RegExp(`api-version=${v}`), method: "GET" }).reply(400, "Bad");
    }
    pool
      .intercept({ path: /api-version=6\.0/, method: "GET" })
      .reply(200, JSON.stringify({ value: [] }), {
        headers: { "content-type": "application/json" },
      })
      .times(1);

    await detectCapabilities();
    await detectCapabilities();
  });

  it("throws when server is unreachable", async () => {
    const pool = mockAgent.get("http://tfs.example.com");
    pool
      .intercept({ path: "/tfs/_apis/ConnectionData?api-version=1.0", method: "GET" })
      .reply(503, "Service Unavailable");

    await expect(detectCapabilities()).rejects.toThrow(/Cannot reach/);
  });
});
