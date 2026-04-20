import { z } from "zod";
import { resolveProject } from "../config.js";
import { getWorkItem, parseRelations } from "../tfs/work-items.js";
import type { ParsedRelations } from "../tfs/types.js";

export const getRelationsInputSchema = z.object({
  id: z.number().int().positive(),
  collection: z.string().optional(),
  project: z.string().optional(),
});

export type GetRelationsInput = z.infer<typeof getRelationsInputSchema>;

export async function getRelationsTool(input: GetRelationsInput): Promise<ParsedRelations> {
  const project = resolveProject(input.project);
  const workItem = await getWorkItem(input.id, input.collection, project, ["System.Id"], true);
  return parseRelations(workItem);
}
