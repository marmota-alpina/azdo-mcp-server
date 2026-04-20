import { readFile } from "node:fs/promises";
import { stat } from "node:fs/promises";
import { basename, extname } from "node:path";
import { getConfig, buildApiUrl } from "../config.js";
import { azdoPostBinary, azdoPatch } from "./client.js";
import type { AttachmentReference, WorkItem } from "./types.js";

const MAX_FILE_SIZE = 60 * 1024 * 1024; // 60 MB

const MIME_MAP: Record<string, string> = {
  ".pdf": "application/pdf",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".zip": "application/zip",
  ".txt": "text/plain",
  ".html": "text/html",
  ".htm": "text/html",
  ".json": "application/json",
  ".xml": "application/xml",
  ".csv": "text/csv",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};

function getMimeType(filePath: string): string {
  const ext = extname(filePath).toLowerCase();
  return MIME_MAP[ext] ?? "application/octet-stream";
}

export async function attachFile(
  workItemId: number,
  filePath: string,
  comment?: string,
  collection?: string,
  project?: string
): Promise<{ attachmentId: string; attachmentUrl: string }> {
  const config = getConfig();

  const stats = await stat(filePath);
  if (stats.size > MAX_FILE_SIZE) {
    throw new Error(`File size ${stats.size} bytes exceeds the 60 MB limit`);
  }

  const fileName = basename(filePath);
  const mimeType = getMimeType(filePath);
  const fileData = await readFile(filePath);

  const uploadUrl = `${buildApiUrl("wit/attachments", collection, project)}?fileName=${encodeURIComponent(fileName)}&uploadType=simple&api-version=${config.apiVersion}`;
  const attachment = await azdoPostBinary<AttachmentReference>(uploadUrl, fileData, mimeType);

  const patchUrl = `${buildApiUrl(`wit/workitems/${workItemId}`, collection, project)}?api-version=${config.apiVersion}`;
  const patchBody = [
    {
      op: "add",
      path: "/relations/-",
      value: {
        rel: "AttachedFile",
        url: attachment.url,
        attributes: comment ? { comment } : {},
      },
    },
  ];

  await azdoPatch<WorkItem>(patchUrl, patchBody);

  return { attachmentId: attachment.id, attachmentUrl: attachment.url };
}
