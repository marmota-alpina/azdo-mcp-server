import { getConfig } from "../config.js";
import { logError, logInfo, mapHttpError, sanitizeAuthHeader } from "../utils/errors.js";
import type { AzdoError } from "../utils/errors.js";

const RETRY_STATUS = new Set([429, 502, 503, 504]);
const MAX_ATTEMPTS = 3;
const BASE_DELAY_MS = 500;

function jitteredDelay(attempt: number): number {
  const base = BASE_DELAY_MS * Math.pow(2, attempt);
  return base + Math.random() * base * 0.3;
}

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class AzdoHttpError extends Error {
  constructor(
    public readonly error: AzdoError,
    message: string
  ) {
    super(message);
    this.name = "AzdoHttpError";
  }
}

interface RequestOptions {
  method?: string;
  body?: unknown;
  headers?: Record<string, string>;
  rawBody?: Uint8Array;
  contentType?: string;
}

export async function azdoFetch<T>(url: string, options: RequestOptions = {}): Promise<T> {
  const config = getConfig();
  const { method = "GET", body, headers = {}, rawBody, contentType } = options;

  const requestHeaders: Record<string, string> = {
    Authorization: config.authHeader,
    Accept: "application/json",
    ...headers,
  };

  let requestBody: string | Uint8Array | undefined;
  if (rawBody) {
    requestBody = rawBody;
    requestHeaders["Content-Type"] = contentType ?? "application/octet-stream";
  } else if (body !== undefined) {
    requestBody = JSON.stringify(body);
    requestHeaders["Content-Type"] = contentType ?? "application/json";
  }

  let lastError: AzdoHttpError | undefined;

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    if (attempt > 0) {
      const delay = jitteredDelay(attempt - 1);
      logInfo(
        `Retry ${attempt}/${MAX_ATTEMPTS - 1} for ${method} ${url} after ${Math.round(delay)}ms`
      );
      await sleep(delay);
    }

    let response: Response;
    try {
      response = await fetch(url, {
        method,
        headers: requestHeaders,
        body: requestBody,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      logError(`Network error on ${method} ${url}: ${message}`);
      throw new AzdoHttpError(
        { code: "AZDO_NETWORK_ERROR", message: `Network error: ${message}` },
        message
      );
    }

    if (response.ok) {
      const text = await response.text();
      if (!text) return undefined as T;
      try {
        return JSON.parse(text) as T;
      } catch {
        return text as unknown as T;
      }
    }

    const responseText = await response.text();
    let tfsTypeKey: string | undefined;
    try {
      const parsed = JSON.parse(responseText) as Record<string, unknown>;
      if (typeof parsed["typeKey"] === "string") tfsTypeKey = parsed["typeKey"];
    } catch {
      // not JSON
    }

    const azdoError = mapHttpError(response.status, responseText, tfsTypeKey);
    logError(`HTTP ${response.status} on ${method} ${sanitizeAuthHeader(url)}`, responseText);

    lastError = new AzdoHttpError(azdoError, azdoError.message);

    if (!RETRY_STATUS.has(response.status)) break;
  }

  throw lastError!;
}

export async function azdoGet<T>(url: string): Promise<T> {
  return azdoFetch<T>(url);
}

export async function azdoPost<T>(url: string, body: unknown): Promise<T> {
  return azdoFetch<T>(url, { method: "POST", body });
}

export async function azdoPatch<T>(
  url: string,
  body: unknown,
  contentType = "application/json-patch+json"
): Promise<T> {
  return azdoFetch<T>(url, { method: "PATCH", body, contentType });
}

export async function azdoPostBinary<T>(
  url: string,
  data: Uint8Array,
  mimeType: string
): Promise<T> {
  return azdoFetch<T>(url, { method: "POST", rawBody: data, contentType: mimeType });
}
