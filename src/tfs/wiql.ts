import { getConfig, buildApiUrl } from "../config.js";
import { azdoPost } from "./client.js";
import { getWorkItemsBatch } from "./work-items.js";
import type { WiqlResult, WorkItem } from "./types.js";

export interface WiqlSummaryItem {
  id: number;
  title: string;
  type: string;
  state: string;
  assigned_to?: string;
}

export interface WiqlQueryResult {
  count: number;
  items: WiqlSummaryItem[];
}

export async function executeWiql(
  wiql: string,
  top: number,
  collection?: string,
  project?: string,
  extraFields?: string[]
): Promise<WiqlQueryResult> {
  const config = getConfig();
  const url = `${buildApiUrl("wit/wiql", collection, project)}?api-version=${config.apiVersion}&$top=${top}`;

  const result = await azdoPost<WiqlResult>(url, { query: wiql });

  if (!result.workItems || result.workItems.length === 0) {
    return { count: 0, items: [] };
  }

  const ids = result.workItems.slice(0, top).map((wi) => wi.id);
  const fields = extraFields
    ? [
        "System.Id",
        "System.Title",
        "System.WorkItemType",
        "System.State",
        "System.AssignedTo",
        ...extraFields,
      ]
    : undefined;

  const workItems = await getWorkItemsBatch(ids, collection, project, fields);

  const items: WiqlSummaryItem[] = workItems.map((wi) => ({
    id: wi.id,
    title: String(wi.fields["System.Title"] ?? ""),
    type: String(wi.fields["System.WorkItemType"] ?? ""),
    state: String(wi.fields["System.State"] ?? ""),
    assigned_to: extractAssignedTo(wi),
  }));

  return { count: items.length, items };
}

function extractAssignedTo(wi: WorkItem): string | undefined {
  const raw = wi.fields["System.AssignedTo"];
  if (!raw) return undefined;
  if (typeof raw === "string") return raw;
  if (typeof raw === "object" && raw !== null) {
    const obj = raw as Record<string, unknown>;
    if (typeof obj["displayName"] === "string") return obj["displayName"];
    if (typeof obj["uniqueName"] === "string") return obj["uniqueName"];
  }
  return undefined;
}
