import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { AzdoHttpError } from "./tfs/client.js";
import { logError } from "./utils/errors.js";

import { tfsPingInputSchema, tfsPing } from "./tools/tfs-ping.js";
import { getWorkItemInputSchema, getWorkItemTool } from "./tools/get-workitem.js";
import { queryWiqlInputSchema, queryWiqlTool } from "./tools/query-wiql.js";
import { addCommentInputSchema, addCommentTool } from "./tools/add-comment.js";
import { updateWorkItemInputSchema, updateWorkItemTool } from "./tools/update-workitem.js";
import { attachFileInputSchema, attachFileTool } from "./tools/attach-file.js";
import { getRelationsInputSchema, getRelationsTool } from "./tools/get-relations.js";
import { listIterationsInputSchema, listIterationsTool } from "./tools/list-iterations.js";

function wrap<TInput, TOutput>(
  fn: (input: TInput) => Promise<TOutput>
): (input: TInput) => Promise<CallToolResult> {
  return async (input: TInput): Promise<CallToolResult> => {
    try {
      const result = await fn(input);
      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
      };
    } catch (err) {
      if (err instanceof AzdoHttpError) {
        logError("Tool error", err.error);
        return {
          content: [{ type: "text", text: JSON.stringify(err.error, null, 2) }],
          isError: true,
        };
      }
      const message = err instanceof Error ? err.message : String(err);
      logError("Unexpected tool error", message);
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify({ code: "AZDO_UNEXPECTED_ERROR", message }, null, 2),
          },
        ],
        isError: true,
      };
    }
  };
}

export function registerTools(server: McpServer): void {
  server.tool(
    "tfs_ping",
    "Health check: verifies connectivity, authentication, server version, and API version support. Run this first to diagnose setup issues.",
    tfsPingInputSchema.shape,
    wrap(tfsPing)
  );

  server.tool(
    "tfs_get_workitem",
    "Retrieve a work item by ID with all fields, relations, attachments, and links. HTML fields (Description, Acceptance Criteria) are converted to plain text by default.",
    getWorkItemInputSchema.shape,
    wrap(getWorkItemTool)
  );

  server.tool(
    "tfs_query_wiql",
    "Execute a WIQL query and return a summary list (id, title, type, state, assigned_to). Caps at 200 results. Example: SELECT [System.Id] FROM WorkItems WHERE [System.TeamProject] = @project AND [System.State] = 'Active' ORDER BY [System.ChangedDate] DESC",
    queryWiqlInputSchema.shape,
    wrap(queryWiqlTool)
  );

  server.tool(
    "tfs_add_comment",
    "Post a comment on a work item. Supports plain text, HTML, or Markdown (default). Uses the /comments REST endpoint available on Azure DevOps Server 2020+.",
    addCommentInputSchema.shape,
    wrap(addCommentTool)
  );

  server.tool(
    "tfs_update_workitem",
    "Update one or more fields on a work item via JSON Patch. Field keys must be fully qualified (e.g. System.State, Microsoft.VSTS.Common.Priority). Use add_tags/remove_tags for tag management without overwriting all tags.",
    updateWorkItemInputSchema.shape,
    wrap(updateWorkItemTool)
  );

  server.tool(
    "tfs_attach_file",
    "Upload a local file and attach it to a work item. Two-step: uploads the binary then patches the work item relation. Supports files up to 60 MB.",
    attachFileInputSchema.shape,
    wrap(attachFileTool)
  );

  server.tool(
    "tfs_get_relations",
    "Return only the relation tree of a work item (parent, children, related, attached files, hyperlinks) without the full field payload.",
    getRelationsInputSchema.shape,
    wrap(getRelationsTool)
  );

  server.tool(
    "tfs_list_iterations",
    "List sprint iterations for a project/team. Use current_only=true to get only the active sprint.",
    listIterationsInputSchema.shape,
    wrap(listIterationsTool)
  );
}
