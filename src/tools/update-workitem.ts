import { z } from "zod";
import { resolveProject } from "../config.js";
import { getWorkItem, updateWorkItem } from "../tfs/work-items.js";
import type { WorkItem } from "../tfs/types.js";

const FIELD_PREFIX_RE = /^(System|Microsoft\.VSTS|WEF|Custom)\./;

export const updateWorkItemInputSchema = z.object({
  id: z.number().int().positive(),
  collection: z.string().optional(),
  project: z.string().optional(),
  fields: z.record(
    z.string().regex(FIELD_PREFIX_RE, {
      message:
        "Field keys must start with System., Microsoft.VSTS., WEF., or Custom. (e.g. System.State)",
    }),
    z.unknown()
  ),
  add_tags: z.array(z.string()).optional(),
  remove_tags: z.array(z.string()).optional(),
});

export type UpdateWorkItemInput = z.infer<typeof updateWorkItemInputSchema>;

export async function updateWorkItemTool(input: UpdateWorkItemInput): Promise<WorkItem> {
  const project = resolveProject(input.project);

  const ops: Array<{ op: string; path: string; value: unknown }> = [];

  for (const [field, value] of Object.entries(input.fields)) {
    ops.push({ op: "add", path: `/fields/${field}`, value });
  }

  if ((input.add_tags?.length || input.remove_tags?.length) && !input.fields["System.Tags"]) {
    const existing = await getWorkItem(input.id, input.collection, project, ["System.Tags"], false);
    const currentTags = String(existing.fields["System.Tags"] ?? "")
      .split(";")
      .map((t) => t.trim())
      .filter(Boolean);

    const tagsSet = new Set(currentTags);
    for (const tag of input.add_tags ?? []) tagsSet.add(tag.trim());
    for (const tag of input.remove_tags ?? []) tagsSet.delete(tag.trim());

    ops.push({
      op: "add",
      path: "/fields/System.Tags",
      value: [...tagsSet].join("; "),
    });
  }

  return updateWorkItem(input.id, ops, input.collection, project);
}
