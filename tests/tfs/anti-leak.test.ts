import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { MockAgent, setGlobalDispatcher, getGlobalDispatcher } from "undici";
import type { Dispatcher } from "undici";

const FAKE_PAT = "THIS_IS_A_FAKE_PAT_FOR_LEAK_TEST";

process.env["AZDO_BASE_URL"] = "http://tfs.example.com/tfs";
process.env["AZDO_PAT"] = FAKE_PAT;
process.env["AZDO_DEFAULT_COLLECTION"] = "TestCollection";
process.env["AZDO_DEFAULT_PROJECT"] = "TestProject";

const { resetConfig } = await import("../../src/config.js");
const { azdoGet, AzdoHttpError } = await import("../../src/tfs/client.js");

describe("anti-leak: PAT must not appear in error output", () => {
  let mockAgent: MockAgent;
  let originalDispatcher: Dispatcher;
  let stderrOutput: string[] = [];
  const originalStderr = process.stderr.write.bind(process.stderr);

  beforeEach(() => {
    resetConfig();
    stderrOutput = [];
    process.stderr.write = (chunk: string | Uint8Array): boolean => {
      stderrOutput.push(typeof chunk === "string" ? chunk : Buffer.from(chunk).toString());
      return true;
    };
    mockAgent = new MockAgent();
    mockAgent.disableNetConnect();
    originalDispatcher = getGlobalDispatcher();
    setGlobalDispatcher(mockAgent);
  });

  afterEach(() => {
    process.stderr.write = originalStderr;
    setGlobalDispatcher(originalDispatcher);
  });

  it("does not leak PAT in 401 error messages", async () => {
    expect.assertions(3);
    const pool = mockAgent.get("http://tfs.example.com");
    pool.intercept({ path: "/tfs/test-auth", method: "GET" }).reply(401, "Unauthorized");

    await expect(azdoGet("http://tfs.example.com/tfs/test-auth")).rejects.toSatisfy(
      (err: unknown) => {
        expect(err).toBeInstanceOf(AzdoHttpError);
        if (err instanceof AzdoHttpError) {
          expect(JSON.stringify(err.error)).not.toContain(FAKE_PAT);
        }
        return true;
      }
    );
  });

  it("does not leak PAT in 500 error messages when server echoes it in body", async () => {
    expect.assertions(4);
    const pool = mockAgent.get("http://tfs.example.com");
    pool.intercept({ path: "/tfs/test-500", method: "GET" }).reply(500, `Error: token=${FAKE_PAT}`);

    await expect(azdoGet("http://tfs.example.com/tfs/test-500")).rejects.toSatisfy(
      (err: unknown) => {
        expect(err).toBeInstanceOf(AzdoHttpError);
        if (err instanceof AzdoHttpError) {
          expect(JSON.stringify(err.error)).not.toContain(FAKE_PAT);
          expect(err.error.message).not.toContain(FAKE_PAT);
        }
        return true;
      }
    );
  });

  it("does not leak PAT in stderr log output", async () => {
    const pool = mockAgent.get("http://tfs.example.com");
    pool.intercept({ path: "/tfs/test-log", method: "GET" }).reply(401, "Unauthorized");

    try {
      await azdoGet("http://tfs.example.com/tfs/test-log");
    } catch {
      // expected
    }

    expect(stderrOutput.join("\n")).not.toContain(FAKE_PAT);
  });

  it("does not leak PAT in 403 error code or message", async () => {
    expect.assertions(3);
    const pool = mockAgent.get("http://tfs.example.com");
    pool.intercept({ path: "/tfs/test-403", method: "GET" }).reply(403, "Forbidden");

    await expect(azdoGet("http://tfs.example.com/tfs/test-403")).rejects.toSatisfy(
      (err: unknown) => {
        if (err instanceof AzdoHttpError) {
          expect(err.error.code).not.toContain(FAKE_PAT);
          expect(err.error.message).not.toContain(FAKE_PAT);
        }
        return true;
      }
    );
  });
});
