import { z } from "zod";
import { resolveProject } from "../config.js";
import { executeWiql } from "../tfs/wiql.js";
import type { WiqlQueryResult } from "../tfs/wiql.js";

export const queryWiqlInputSchema = z.object({
  wiql: z.string().min(1),
  collection: z.string().optional(),
  project: z.string().optional(),
  top: z.number().int().positive().max(200).default(50),
  fields: z.array(z.string()).optional(),
});

export type QueryWiqlInput = z.infer<typeof queryWiqlInputSchema>;

export async function queryWiqlTool(input: QueryWiqlInput): Promise<WiqlQueryResult> {
  const project = resolveProject(input.project);
  return executeWiql(input.wiql, input.top, input.collection, project, input.fields);
}
