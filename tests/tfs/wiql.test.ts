import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { MockAgent, setGlobalDispatcher, getGlobalDispatcher } from "undici";
import type { Dispatcher } from "undici";

process.env["AZDO_BASE_URL"] = "http://tfs.example.com/tfs";
process.env["AZDO_PAT"] = "test-pat-value";
process.env["AZDO_DEFAULT_COLLECTION"] = "TestCollection";
process.env["AZDO_DEFAULT_PROJECT"] = "TestProject";

const { resetConfig } = await import("../../src/config.js");
const { executeWiql } = await import("../../src/tfs/wiql.js");

describe("executeWiql", () => {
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
  });

  it("returns empty result when WIQL yields no items", async () => {
    const pool = mockAgent.get("http://tfs.example.com");
    pool
      .intercept({ path: /\/wit\/wiql/, method: "POST" })
      .reply(200, JSON.stringify({ workItems: [], queryType: "flat" }), {
        headers: { "content-type": "application/json" },
      });

    const result = await executeWiql("SELECT [System.Id] FROM WorkItems WHERE 1=0", 50);
    expect(result.count).toBe(0);
    expect(result.items).toHaveLength(0);
  });

  it("fetches work item details in batch after WIQL", async () => {
    const pool = mockAgent.get("http://tfs.example.com");
    pool.intercept({ path: /\/wit\/wiql/, method: "POST" }).reply(
      200,
      JSON.stringify({
        workItems: [
          { id: 1, url: "http://tfs.example.com/tfs/wit/workItems/1" },
          { id: 2, url: "http://tfs.example.com/tfs/wit/workItems/2" },
        ],
      }),
      { headers: { "content-type": "application/json" } }
    );
    pool.intercept({ path: /\/wit\/workitems/, method: "GET" }).reply(
      200,
      JSON.stringify({
        value: [
          {
            id: 1,
            url: "http://...",
            fields: {
              "System.Title": "PBI 1",
              "System.WorkItemType": "Product Backlog Item",
              "System.State": "Active",
              "System.AssignedTo": { displayName: "John Doe" },
            },
          },
          {
            id: 2,
            url: "http://...",
            fields: {
              "System.Title": "PBI 2",
              "System.WorkItemType": "Bug",
              "System.State": "New",
              "System.AssignedTo": null,
            },
          },
        ],
      }),
      { headers: { "content-type": "application/json" } }
    );

    const result = await executeWiql("SELECT [System.Id] FROM WorkItems", 50);
    expect(result.count).toBe(2);
    expect(result.items[0]?.title).toBe("PBI 1");
    expect(result.items[0]?.assigned_to).toBe("John Doe");
    expect(result.items[1]?.assigned_to).toBeUndefined();
  });

  it("respects the top limit when WIQL returns more items", async () => {
    const allItems = Array.from({ length: 10 }, (_, i) => ({
      id: i + 1,
      url: `http://tfs.example.com/tfs/wit/workItems/${i + 1}`,
    }));
    const pool = mockAgent.get("http://tfs.example.com");
    pool
      .intercept({ path: /\/wit\/wiql/, method: "POST" })
      .reply(200, JSON.stringify({ workItems: allItems }), {
        headers: { "content-type": "application/json" },
      });
    pool.intercept({ path: /\/wit\/workitems/, method: "GET" }).reply(
      200,
      JSON.stringify({
        value: allItems.slice(0, 3).map((wi) => ({
          id: wi.id,
          url: wi.url,
          fields: {
            "System.Title": `Item ${wi.id}`,
            "System.WorkItemType": "Task",
            "System.State": "Active",
          },
        })),
      }),
      { headers: { "content-type": "application/json" } }
    );

    const result = await executeWiql("SELECT [System.Id] FROM WorkItems", 3);
    expect(result.count).toBe(3);
  });
});
