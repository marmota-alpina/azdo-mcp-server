import { z } from "zod";
import { getConfig, buildApiUrl, resolveProject } from "../config.js";
import { azdoGet } from "../tfs/client.js";

export const listIterationsInputSchema = z.object({
  collection: z.string().optional(),
  project: z.string().optional(),
  team: z.string().optional(),
  current_only: z.boolean().default(false),
});

export type ListIterationsInput = z.infer<typeof listIterationsInputSchema>;

interface IterationDates {
  startDate?: string;
  finishDate?: string;
}

interface AzdoIteration {
  id: string;
  name: string;
  path: string;
  attributes?: IterationDates & { timeFrame?: string };
  url: string;
}

interface IterationsResponse {
  value: AzdoIteration[];
  count: number;
}

export interface IterationOutput {
  id: string;
  name: string;
  path: string;
  start_date?: string;
  finish_date?: string;
  time_frame?: string;
}

export async function listIterationsTool(
  input: ListIterationsInput
): Promise<{ count: number; iterations: IterationOutput[] }> {
  const config = getConfig();
  const project = resolveProject(input.project);

  const timeFrameParam = input.current_only ? "&$timeframe=current" : "";
  const url = `${buildApiUrl("work/teamsettings/iterations", input.collection, project)}?api-version=${config.apiVersion}${timeFrameParam}`;

  const response = await azdoGet<IterationsResponse>(url);

  const iterations: IterationOutput[] = (response.value ?? []).map((it) => ({
    id: it.id,
    name: it.name,
    path: it.path,
    start_date: it.attributes?.startDate,
    finish_date: it.attributes?.finishDate,
    time_frame: it.attributes?.timeFrame,
  }));

  return { count: iterations.length, iterations };
}
