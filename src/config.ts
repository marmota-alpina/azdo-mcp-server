import "dotenv/config";

export interface AzdoConfig {
  baseUrl: string;
  pat: string;
  defaultCollection: string | undefined;
  defaultProject: string | undefined;
  apiVersion: string;
  authHeader: string;
}

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Required environment variable ${name} is not set`);
  }
  return value;
}

function buildAuthHeader(pat: string): string {
  const credentials = Buffer.from(`:${pat}`).toString("base64");
  return `Basic ${credentials}`;
}

function parseApiVersion(raw: string | undefined): string {
  if (!raw) return "6.0";
  const parsed = parseFloat(raw);
  if (isNaN(parsed) || parsed < 6.0) {
    throw new Error(`Invalid AZDO_API_VERSION: "${raw}". Must be a number >= 6.0`);
  }
  return raw;
}

let _config: AzdoConfig | undefined;

export function getConfig(): AzdoConfig {
  if (_config) return _config;

  const baseUrl = requireEnv("AZDO_BASE_URL").replace(/\/$/, "");
  const pat = requireEnv("AZDO_PAT");

  _config = {
    baseUrl,
    pat,
    defaultCollection: process.env["AZDO_DEFAULT_COLLECTION"] || undefined,
    defaultProject: process.env["AZDO_DEFAULT_PROJECT"] || undefined,
    apiVersion: parseApiVersion(process.env["AZDO_API_VERSION"]),
    authHeader: buildAuthHeader(pat),
  };

  return _config;
}

export function resolveCollection(override?: string): string | undefined {
  const config = getConfig();
  return override ?? config.defaultCollection;
}

export function resolveProject(override?: string): string {
  const config = getConfig();
  const project = override ?? config.defaultProject;
  if (!project) {
    throw new Error("AZDO_DEFAULT_PROJECT is not set and no 'project' argument was provided");
  }
  return project;
}

export function buildApiUrl(path: string, collection?: string, project?: string): string {
  const config = getConfig();
  const parts: string[] = [config.baseUrl];

  const col = resolveCollection(collection);
  if (col) parts.push(encodeURIComponent(col));

  if (project) {
    const proj = resolveProject(project);
    parts.push(encodeURIComponent(proj));
  }

  parts.push("_apis");
  parts.push(path.replace(/^\//, ""));

  return parts.join("/");
}

export function buildBaseUrl(collection?: string, project?: string): string {
  const config = getConfig();
  const parts: string[] = [config.baseUrl];

  const col = resolveCollection(collection);
  if (col) parts.push(encodeURIComponent(col));

  if (project !== undefined) {
    const proj = resolveProject(project);
    parts.push(encodeURIComponent(proj));
  }

  return parts.join("/");
}

/** Clears the cached config. Use only in tests. */
export function resetConfig(): void {
  _config = undefined;
}
