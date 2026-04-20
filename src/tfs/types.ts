export interface WorkItemReference {
  id: number;
  url: string;
}

export interface WorkItemRelation {
  rel: string;
  url: string;
  attributes?: {
    comment?: string;
    name?: string;
    resourceSize?: number;
    [key: string]: unknown;
  };
}

export interface WorkItem {
  id: number;
  rev?: number;
  fields: Record<string, unknown>;
  relations?: WorkItemRelation[];
  url: string;
}

export interface WiqlResult {
  workItems: WorkItemReference[];
  queryType?: string;
  queryResultType?: string;
}

export interface ConnectionData {
  authenticatedUser?: {
    id: string;
    providerDisplayName: string;
    subjectDescriptor?: string;
    properties?: {
      Account?: { $value?: string };
    };
  };
  deploymentType?: string;
  instanceId?: string;
  locationServiceData?: {
    serviceOwner?: string;
  };
}

export interface ServerCapabilities {
  serverVersion: string;
  maxApiVersion: string;
  collection?: string;
  currentUser?: {
    id: string;
    displayName: string;
    uniqueName: string;
  };
}

export interface WorkItemComment {
  id: number;
  text: string;
  createdBy?: {
    displayName: string;
    uniqueName: string;
  };
  createdDate?: string;
  url?: string;
}

export interface AttachmentReference {
  id: string;
  url: string;
}

export interface ParsedRelations {
  parents: number[];
  children: number[];
  related: number[];
  predecessors: number[];
  successors: number[];
  attachments: Array<{ name: string; url: string; size?: number }>;
  hyperlinks: Array<{ url: string; comment?: string }>;
}
