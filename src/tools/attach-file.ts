import { resolve, isAbsolute } from "node:path";
import { z } from "zod";
import { resolveProject } from "../config.js";
import { attachFile } from "../tfs/attachments.js";

export const attachFileInputSchema = z.object({
  id: z.number().int().positive(),
  file_path: z
    .string()
    .min(1)
    .refine((p) => isAbsolute(p), {
      message: "file_path must be an absolute path",
    })
    .refine(
      (p) => {
        const resolved = resolve(p);
        const blocked = ["/etc", "/proc", "/sys", "/dev", "/run"];
        return !blocked.some((prefix) => resolved.startsWith(prefix));
      },
      { message: "file_path points to a restricted system directory" }
    ),
  comment: z.string().optional(),
  collection: z.string().optional(),
  project: z.string().optional(),
});

export type AttachFileInput = z.infer<typeof attachFileInputSchema>;

export async function attachFileTool(
  input: AttachFileInput
): Promise<{ attachment_id: string; attachment_url: string }> {
  const project = resolveProject(input.project);
  const { attachmentId, attachmentUrl } = await attachFile(
    input.id,
    input.file_path,
    input.comment,
    input.collection,
    project
  );
  return { attachment_id: attachmentId, attachment_url: attachmentUrl };
}
