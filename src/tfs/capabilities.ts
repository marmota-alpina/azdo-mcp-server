import { getConfig } from "../config.js";
import { logInfo, logError } from "../utils/errors.js";
import { azdoGet } from "./client.js";
import type { ConnectionData, ServerCapabilities } from "./types.js";

const MIN_SUPPORTED_API_VERSION = 6.0;

let _capabilities: ServerCapabilities | undefined;

async function probeMaxApiVersion(baseUrl: string): Promise<string> {
  const candidates = ["7.2", "7.1", "7.0", "6.1", "6.0"];

  for (const version of candidates) {
    try {
      await azdoGet(`${baseUrl}/_apis/projects?api-version=${version}&$top=1`);
      return version;
    } catch {
      // try next
    }
  }
  return "6.0";
}

export async function detectCapabilities(): Promise<ServerCapabilities> {
  if (_capabilities) return _capabilities;

  const config = getConfig();
  const baseUrl = config.baseUrl;

  logInfo("Detecting server capabilities...");

  let connectionData: ConnectionData;
  try {
    connectionData = await azdoGet<ConnectionData>(
      `${baseUrl}/_apis/ConnectionData?api-version=1.0`
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(`Cannot reach Azure DevOps server at ${baseUrl}: ${msg}`);
  }

  const maxApiVersion = await probeMaxApiVersion(baseUrl);
  const maxVersion = parseFloat(maxApiVersion);

  if (maxVersion < MIN_SUPPORTED_API_VERSION) {
    throw new Error(
      `Unsupported server: detected max api-version ${maxApiVersion}, ` +
        `minimum required is ${MIN_SUPPORTED_API_VERSION} (Azure DevOps Server 2020)`
    );
  }

  const configuredVersion = parseFloat(config.apiVersion);
  if (configuredVersion > maxVersion) {
    throw new Error(
      `AZDO_API_VERSION=${config.apiVersion} exceeds the server's maximum ` +
        `api-version ${maxApiVersion}. Lower AZDO_API_VERSION to ${maxApiVersion} or below.`
    );
  }

  const serverVersion = resolveServerVersionLabel(maxApiVersion);

  const user = connectionData.authenticatedUser;
  const currentUser = user
    ? {
        id: user.id,
        displayName: user.providerDisplayName,
        uniqueName: user.properties?.["Account"]?.["$value"] ?? user.providerDisplayName,
      }
    : undefined;

  _capabilities = {
    serverVersion,
    maxApiVersion,
    collection: config.defaultCollection,
    currentUser,
  };

  logInfo(
    `Server: ${serverVersion} | max api-version: ${maxApiVersion} | ` +
      `user: ${currentUser?.displayName ?? "unknown"}`
  );

  return _capabilities;
}

function resolveServerVersionLabel(maxApiVersion: string): string {
  const v = parseFloat(maxApiVersion);
  if (v >= 7.2) return "Azure DevOps Services";
  if (v >= 7.1) return "Azure DevOps Server 2022";
  if (v >= 7.0) return "Azure DevOps Server 2022 (RC)";
  if (v >= 6.0) return "Azure DevOps Server 2020";
  return `Azure DevOps Server (api-version ${maxApiVersion})`;
}

export function resetCapabilities(): void {
  _capabilities = undefined;
}

export function getCachedCapabilities(): ServerCapabilities | undefined {
  return _capabilities;
}

export async function checkCommentsEndpoint(
  baseUrl: string,
  collection: string | undefined,
  project: string
): Promise<boolean> {
  const parts = [baseUrl];
  if (collection) parts.push(encodeURIComponent(collection));
  parts.push(encodeURIComponent(project));
  const base = parts.join("/");

  try {
    await azdoGet(`${base}/_apis/wit/workItems/0/comments?api-version=6.0-preview.3&$top=1`);
    return true;
  } catch (err) {
    logError("Comments endpoint probe failed", err instanceof Error ? err.message : String(err));
    return false;
  }
}
