import { z } from "zod";
import { getConfig } from "../config.js";
import { detectCapabilities, checkCommentsEndpoint } from "../tfs/capabilities.js";
import { AzdoHttpError } from "../tfs/client.js";

export const tfsPingInputSchema = z.object({});

export type TfsPingInput = z.infer<typeof tfsPingInputSchema>;

export interface TfsPingOutput {
  reachable: boolean;
  authenticated: boolean;
  server_version: string;
  api_version_detected: string;
  supports_comments_endpoint: boolean;
  collection?: string;
  default_project?: string;
  current_user?: {
    id: string;
    display_name: string;
    unique_name: string;
  };
  latency_ms: number;
}

export async function tfsPing(_input: TfsPingInput): Promise<TfsPingOutput> {
  const config = getConfig();
  const start = Date.now();

  let reachable = false;
  let authenticated = false;
  let serverVersion = "unknown";
  let apiVersionDetected = "unknown";
  let supportsComments = false;
  let currentUser: TfsPingOutput["current_user"] | undefined;

  try {
    const capabilities = await detectCapabilities();
    reachable = true;
    authenticated = true;
    serverVersion = capabilities.serverVersion;
    apiVersionDetected = capabilities.maxApiVersion;

    if (capabilities.currentUser) {
      currentUser = {
        id: capabilities.currentUser.id,
        display_name: capabilities.currentUser.displayName,
        unique_name: capabilities.currentUser.uniqueName,
      };
    }

    const project = config.defaultProject;
    if (project) {
      supportsComments = await checkCommentsEndpoint(
        config.baseUrl,
        config.defaultCollection,
        project
      );
    } else {
      // All MVP-supported server versions include the /comments endpoint.
      supportsComments = true;
    }
  } catch (err) {
    if (err instanceof AzdoHttpError) {
      // Server responded but rejected the request — reachable, not authenticated.
      reachable = true;
      authenticated = false;
    } else {
      // Network-level failure (ECONNREFUSED, DNS, timeout, etc.)
      reachable = false;
    }
  }

  return {
    reachable,
    authenticated,
    server_version: serverVersion,
    api_version_detected: apiVersionDetected,
    supports_comments_endpoint: supportsComments,
    collection: config.defaultCollection,
    default_project: config.defaultProject,
    current_user: currentUser,
    latency_ms: Date.now() - start,
  };
}
