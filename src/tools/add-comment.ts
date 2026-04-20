import { z } from "zod";
import { resolveProject } from "../config.js";
import { addComment } from "../tfs/work-items.js";
import { markdownToHtml } from "../utils/markdown-to-html.js";
import type { WorkItemComment } from "../tfs/types.js";

export const addCommentInputSchema = z.object({
  id: z.number().int().positive(),
  text: z.string().min(1),
  collection: z.string().optional(),
  project: z.string().optional(),
  format: z.enum(["plain", "html", "markdown"]).default("markdown"),
});

export type AddCommentInput = z.infer<typeof addCommentInputSchema>;

export async function addCommentTool(input: AddCommentInput): Promise<WorkItemComment> {
  const project = resolveProject(input.project);

  let html: string;
  switch (input.format) {
    case "html":
      html = input.text;
      break;
    case "markdown":
      html = markdownToHtml(input.text);
      break;
    case "plain":
      html = input.text
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/\n/g, "<br>\n");
      break;
  }

  return addComment(input.id, html, input.collection, project);
}
