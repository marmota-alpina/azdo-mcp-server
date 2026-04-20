export interface AzdoError {
  code: string;
  message: string;
  status?: number;
  tfs_typeKey?: string;
}

const MAX_BODY_LOG_SIZE = 2048;

export function sanitizeAuthHeader(text: string): string {
  return text.replace(
    /Authorization:\s*Basic\s+[A-Za-z0-9+/=]+/gi,
    "Authorization: Basic [REDACTED]"
  );
}

function truncateBody(body: string): string {
  if (body.length <= MAX_BODY_LOG_SIZE) return body;
  return body.slice(0, MAX_BODY_LOG_SIZE) + `... [truncated, total ${body.length} bytes]`;
}

export function logError(message: string, detail?: unknown): void {
  let text = `[azdo-mcp] ERROR: ${message}`;
  if (detail !== undefined) {
    const raw = typeof detail === "string" ? detail : JSON.stringify(detail);
    text += "\n" + sanitizeAuthHeader(truncateBody(raw));
  }
  process.stderr.write(text + "\n");
}

export function logInfo(message: string): void {
  process.stderr.write(`[azdo-mcp] ${message}\n`);
}

export function mapHttpError(status: number, body: string, typeKey?: string): AzdoError {
  logError(`HTTP ${status} response body`, body);

  if (status === 401 || status === 403) {
    return {
      code: "AZDO_AUTH_FAILED",
      message: `Authentication failed (HTTP ${status}). Check AZDO_PAT and its scopes.`,
      status,
      tfs_typeKey: typeKey,
    };
  }
  if (status === 404) {
    return {
      code: "AZDO_NOT_FOUND",
      message: `Resource not found (HTTP 404). Check the work item ID, collection, and project.`,
      status,
      tfs_typeKey: typeKey,
    };
  }
  if (status === 429) {
    return {
      code: "AZDO_RATE_LIMITED",
      message: "Rate limited by Azure DevOps (HTTP 429). Retry after a moment.",
      status,
      tfs_typeKey: typeKey,
    };
  }

  let safeSummary = `HTTP ${status}`;
  try {
    const parsed = JSON.parse(body) as Record<string, unknown>;
    if (typeof parsed["message"] === "string") {
      safeSummary = `HTTP ${status}: ${parsed["message"].slice(0, 200)}`;
    }
  } catch {
    // body is not JSON; use only the status code in the user-facing message
  }
  return {
    code: `AZDO_HTTP_${status}`,
    message: `Azure DevOps returned ${safeSummary}. See server logs for details.`,
    status,
    tfs_typeKey: typeKey,
  };
}

export function toMcpError(err: AzdoError): string {
  return JSON.stringify(err);
}
