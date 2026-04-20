import { getConfig, buildApiUrl } from "../config.js";
import { azdoGet, azdoPatch, azdoPost } from "./client.js";
import type { WorkItem, WorkItemComment, ParsedRelations } from "./types.js";

const RELATION_REL_MAP: Record<
  string,
  keyof Pick<ParsedRelations, "parents" | "children" | "related" | "predecessors" | "successors">
> = {
  "System.LinkTypes.Hierarchy-Reverse": "parents",
  "System.LinkTypes.Hierarchy-Forward": "children",
  "System.LinkTypes.Related": "related",
  "System.LinkTypes.Dependency-Reverse": "predecessors",
  "System.LinkTypes.Dependency-Forward": "successors",
};

export function parseRelations(workItem: WorkItem): ParsedRelations {
  const result: ParsedRelations = {
    parents: [],
    children: [],
    related: [],
    predecessors: [],
    successors: [],
    attachments: [],
    hyperlinks: [],
  };

  if (!workItem.relations) return result;

  for (const rel of workItem.relations) {
    if (rel.rel === "AttachedFile") {
      const name = rel.attributes?.["name"] ?? rel.url.split("/").pop() ?? "attachment";
      result.attachments.push({
        name: typeof name === "string" ? name : String(name),
        url: rel.url,
        size:
          typeof rel.attributes?.["resourceSize"] === "number"
            ? rel.attributes["resourceSize"]
            : undefined,
      });
      continue;
    }

    if (rel.rel === "Hyperlink") {
      result.hyperlinks.push({
        url: rel.url,
        comment:
          typeof rel.attributes?.["comment"] === "string" ? rel.attributes["comment"] : undefined,
      });
      continue;
    }

    const bucket = RELATION_REL_MAP[rel.rel];
    if (bucket) {
      const idMatch = rel.url.match(/\/workItems\/(\d+)$/);
      if (idMatch?.[1]) {
        (result[bucket] as number[]).push(parseInt(idMatch[1], 10));
      }
    }
  }

  return result;
}

export async function getWorkItem(
  id: number,
  collection?: string,
  project?: string,
  fields?: string[],
  includeRelations = true
): Promise<WorkItem> {
  const config = getConfig();
  const expand = includeRelations ? "&$expand=relations" : "";
  const fieldsParam = fields?.length ? `&fields=${fields.map(encodeURIComponent).join(",")}` : "";

  const url = `${buildApiUrl(`wit/workitems/${id}`, collection, project)}?api-version=${config.apiVersion}${expand}${fieldsParam}`;
  return azdoGet<WorkItem>(url);
}

export async function getWorkItemsBatch(
  ids: number[],
  collection?: string,
  project?: string,
  fields?: string[]
): Promise<WorkItem[]> {
  if (ids.length === 0) return [];

  const config = getConfig();
  const defaultFields = fields ?? [
    "System.Id",
    "System.Title",
    "System.WorkItemType",
    "System.State",
    "System.AssignedTo",
  ];

  const results: WorkItem[] = [];
  const PAGE_SIZE = 200;

  for (let i = 0; i < ids.length; i += PAGE_SIZE) {
    const chunk = ids.slice(i, i + PAGE_SIZE);
    const idsParam = chunk.join(",");
    const fieldsParam = defaultFields.map(encodeURIComponent).join(",");
    const url = `${buildApiUrl("wit/workitems", collection, project)}?ids=${idsParam}&fields=${fieldsParam}&api-version=${config.apiVersion}`;
    const response = await azdoGet<{ value: WorkItem[] }>(url);
    results.push(...response.value);
  }

  return results;
}

export async function addComment(
  id: number,
  html: string,
  collection?: string,
  project?: string
): Promise<WorkItemComment> {
  const url = `${buildApiUrl(`wit/workItems/${id}/comments`, collection, project)}?api-version=6.0-preview.3`;
  return azdoPost<WorkItemComment>(url, { text: html });
}

export async function updateWorkItem(
  id: number,
  operations: Array<{ op: string; path: string; value: unknown }>,
  collection?: string,
  project?: string
): Promise<WorkItem> {
  const config = getConfig();
  const url = `${buildApiUrl(`wit/workitems/${id}`, collection, project)}?api-version=${config.apiVersion}`;
  return azdoPatch<WorkItem>(url, operations);
}
