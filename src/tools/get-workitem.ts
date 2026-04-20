import { z } from "zod";
import { resolveProject } from "../config.js";
import { getWorkItem, parseRelations } from "../tfs/work-items.js";
import { htmlToText } from "../utils/html-to-text.js";

export const getWorkItemInputSchema = z.object({
  id: z.number().int().positive(),
  collection: z.string().optional(),
  project: z.string().optional(),
  fields: z.array(z.string()).optional(),
  include_relations: z.boolean().default(true),
  plain_text: z.boolean().default(true),
});

export type GetWorkItemInput = z.infer<typeof getWorkItemInputSchema>;

export interface GetWorkItemOutput {
  id: number;
  title: string;
  type: string;
  state: string;
  assigned_to?: string;
  iteration_path: string;
  area_path: string;
  tags: string[];
  description?: string;
  acceptance_criteria?: string;
  relations: {
    parents: number[];
    children: number[];
    related: number[];
    predecessors: number[];
    successors: number[];
    attachments: Array<{ name: string; url: string; size?: number }>;
    hyperlinks: Array<{ url: string; comment?: string }>;
  };
  url: string;
  fields: Record<string, unknown>;
}

export async function getWorkItemTool(input: GetWorkItemInput): Promise<GetWorkItemOutput> {
  const project = resolveProject(input.project);
  const workItem = await getWorkItem(
    input.id,
    input.collection,
    project,
    input.fields,
    input.include_relations
  );

  const fields = workItem.fields;
  const plainText = input.plain_text;

  const rawDescription = fields["System.Description"];
  const rawAcceptance = fields["Microsoft.VSTS.Common.AcceptanceCriteria"];

  const description = rawDescription
    ? plainText
      ? htmlToText(String(rawDescription))
      : String(rawDescription)
    : undefined;

  const acceptanceCriteria = rawAcceptance
    ? plainText
      ? htmlToText(String(rawAcceptance))
      : String(rawAcceptance)
    : undefined;

  const assignedTo = fields["System.AssignedTo"];
  let assigned_to: string | undefined;
  if (assignedTo) {
    if (typeof assignedTo === "string") {
      assigned_to = assignedTo;
    } else if (typeof assignedTo === "object" && assignedTo !== null) {
      const obj = assignedTo as Record<string, unknown>;
      assigned_to = String(obj["displayName"] ?? obj["uniqueName"] ?? "");
    }
  }

  const rawTags = fields["System.Tags"];
  const tags = rawTags
    ? String(rawTags)
        .split(";")
        .map((t) => t.trim())
        .filter(Boolean)
    : [];

  const relations = input.include_relations
    ? parseRelations(workItem)
    : {
        parents: [],
        children: [],
        related: [],
        predecessors: [],
        successors: [],
        attachments: [],
        hyperlinks: [],
      };

  return {
    id: workItem.id,
    title: String(fields["System.Title"] ?? ""),
    type: String(fields["System.WorkItemType"] ?? ""),
    state: String(fields["System.State"] ?? ""),
    assigned_to,
    iteration_path: String(fields["System.IterationPath"] ?? ""),
    area_path: String(fields["System.AreaPath"] ?? ""),
    tags,
    description,
    acceptance_criteria: acceptanceCriteria,
    relations,
    url: workItem.url,
    fields,
  };
}
