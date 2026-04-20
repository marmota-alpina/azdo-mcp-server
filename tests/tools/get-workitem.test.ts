import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { MockAgent, setGlobalDispatcher, getGlobalDispatcher } from "undici";
import type { Dispatcher } from "undici";

process.env["AZDO_BASE_URL"] = "http://tfs.example.com/tfs";
process.env["AZDO_PAT"] = "test-pat-value";
process.env["AZDO_DEFAULT_COLLECTION"] = "TestCollection";
process.env["AZDO_DEFAULT_PROJECT"] = "TestProject";

const { resetConfig } = await import("../../src/config.js");
const { getWorkItemTool } = await import("../../src/tools/get-workitem.js");

const WORK_ITEM_FIXTURE = {
  id: 42,
  url: "http://tfs.example.com/tfs/TestCollection/TestProject/_apis/wit/workItems/42",
  fields: {
    "System.Id": 42,
    "System.Title": "Fix login bug",
    "System.WorkItemType": "Bug",
    "System.State": "Active",
    "System.AssignedTo": { displayName: "Jane Smith", uniqueName: "jsmith@example.com" },
    "System.IterationPath": "TestProject\\Sprint 1",
    "System.AreaPath": "TestProject\\Backend",
    "System.Tags": "urgent; backend",
    "System.Description": "<p>The <strong>login</strong> is broken.</p>",
    "Microsoft.VSTS.Common.AcceptanceCriteria": "<p>Must work on Chrome.</p>",
  },
  relations: [
    {
      rel: "System.LinkTypes.Hierarchy-Reverse",
      url: "http://tfs.example.com/tfs/TestCollection/TestProject/_apis/wit/workItems/10",
      attributes: {},
    },
    {
      rel: "AttachedFile",
      url: "http://tfs.example.com/tfs/TestCollection/TestProject/_apis/wit/attachments/abc123",
      attributes: { name: "screenshot.png", resourceSize: 12345 },
    },
  ],
};

describe("getWorkItemTool", () => {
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

  it("returns structured work item with plain text description", async () => {
    const pool = mockAgent.get("http://tfs.example.com");
    pool
      .intercept({ path: /\/wit\/workitems\/42/, method: "GET" })
      .reply(200, JSON.stringify(WORK_ITEM_FIXTURE), {
        headers: { "content-type": "application/json" },
      });

    const result = await getWorkItemTool({ id: 42, include_relations: true, plain_text: true });

    expect(result.id).toBe(42);
    expect(result.title).toBe("Fix login bug");
    expect(result.type).toBe("Bug");
    expect(result.state).toBe("Active");
    expect(result.assigned_to).toBe("Jane Smith");
    expect(result.tags).toEqual(["urgent", "backend"]);
    expect(result.description).not.toContain("<p>");
    expect(result.description).toContain("login");
    expect(result.relations.parents).toContain(10);
    expect(result.relations.attachments).toHaveLength(1);
    expect(result.relations.attachments[0]?.name).toBe("screenshot.png");
    expect(result.relations.attachments[0]?.size).toBe(12345);
  });

  it("preserves HTML description when plain_text=false", async () => {
    const pool = mockAgent.get("http://tfs.example.com");
    pool
      .intercept({ path: /\/wit\/workitems\/42/, method: "GET" })
      .reply(200, JSON.stringify(WORK_ITEM_FIXTURE), {
        headers: { "content-type": "application/json" },
      });

    const result = await getWorkItemTool({ id: 42, include_relations: false, plain_text: false });

    expect(result.description).toContain("<p>");
    expect(result.relations.parents).toHaveLength(0);
    expect(result.relations.attachments).toHaveLength(0);
  });

  it("returns empty tags array when System.Tags is absent", async () => {
    const fixture = {
      ...WORK_ITEM_FIXTURE,
      fields: { ...WORK_ITEM_FIXTURE.fields, "System.Tags": null },
      relations: [],
    };
    const pool = mockAgent.get("http://tfs.example.com");
    pool
      .intercept({ path: /\/wit\/workitems\/42/, method: "GET" })
      .reply(200, JSON.stringify(fixture), { headers: { "content-type": "application/json" } });

    const result = await getWorkItemTool({ id: 42, include_relations: false, plain_text: true });
    expect(result.tags).toEqual([]);
  });

  it("resolves assigned_to from plain string value", async () => {
    const fixture = {
      ...WORK_ITEM_FIXTURE,
      fields: { ...WORK_ITEM_FIXTURE.fields, "System.AssignedTo": "plain-string-assignee" },
      relations: [],
    };
    const pool = mockAgent.get("http://tfs.example.com");
    pool
      .intercept({ path: /\/wit\/workitems\/42/, method: "GET" })
      .reply(200, JSON.stringify(fixture), { headers: { "content-type": "application/json" } });

    const result = await getWorkItemTool({ id: 42, include_relations: false, plain_text: true });
    expect(result.assigned_to).toBe("plain-string-assignee");
  });
});
