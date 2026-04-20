# azdo-mcp-server

[![CI](https://github.com/marmota-alpina/azdo-mcp-server/actions/workflows/ci.yml/badge.svg)](https://github.com/marmota-alpina/azdo-mcp-server/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/azdo-mcp-server)](https://www.npmjs.com/package/azdo-mcp-server)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

A local stdio MCP server that exposes Azure DevOps Server / TFS / Azure DevOps Services work-item operations as MCP tools. Use it with Claude Code, Claude Desktop, Cursor, or any MCP-compatible client to read PBIs, post comments, update fields, attach files, and run WIQL queries without manual UI work.

## Requirements

- Node.js 22+
- A Personal Access Token (PAT) with **Work Items Read & Write** scope (+ **Code Read** for phase 2 tools)

## Quick start

```jsonc
// .claude/settings.json or claude_desktop_config.json
{
  "mcpServers": {
    "azdo": {
      "command": "npx",
      "args": ["-y", "azdo-mcp-server"],
      "env": {
        "AZDO_BASE_URL": "https://azure-devops.example.com/tfs",
        "AZDO_DEFAULT_COLLECTION": "DefaultCollection",
        "AZDO_DEFAULT_PROJECT": "MyProject",
        "AZDO_PAT": "${env:MY_AZDO_PAT}",
      },
    },
  },
}
```

For Azure DevOps Services (dev.azure.com), omit `AZDO_DEFAULT_COLLECTION` and set `AZDO_BASE_URL=https://dev.azure.com/<organization>`.

## Configuration

| Variable                  | Required     | Default | Description                                       |
| ------------------------- | ------------ | ------- | ------------------------------------------------- |
| `AZDO_BASE_URL`           | ✅           | —       | Server URL (no trailing slash)                    |
| `AZDO_PAT`                | ✅           | —       | Personal Access Token                             |
| `AZDO_DEFAULT_COLLECTION` | on-prem only | —       | Collection name (omit for Azure DevOps Services)  |
| `AZDO_DEFAULT_PROJECT`    | ⚠️           | —       | Default project (required if not passed per-call) |
| `AZDO_API_VERSION`        | ❌           | `6.0`   | API version override (6.0–7.2+)                   |

All tools also accept optional `collection` and `project` arguments to override the defaults per call.

## Available tools

| Tool                  | Description                                                            |
| --------------------- | ---------------------------------------------------------------------- |
| `tfs_ping`            | Health check: connectivity, auth, server version, API version          |
| `tfs_get_workitem`    | Fetch a work item with fields, relations, attachments                  |
| `tfs_query_wiql`      | Execute a WIQL query, return summary list (up to 200 items)            |
| `tfs_add_comment`     | Post a comment (plain, HTML, or Markdown)                              |
| `tfs_update_workitem` | Update fields via JSON Patch; tag management helpers                   |
| `tfs_attach_file`     | Upload a local file and attach it to a work item                       |
| `tfs_get_relations`   | Return only the relation tree (parent, children, related, attachments) |
| `tfs_list_iterations` | List sprint iterations for a project/team                              |

## Example session

```
Fetch PBI #123 from project MyProject, post a closing comment from the file
'closure-note.md', attach the PDF report, and set the state to 'Done'.
```

The MCP client chains:

1. `tfs_get_workitem({ id: 123 })`
2. `tfs_add_comment({ id: 123, text: "<file contents>", format: "markdown" })`
3. `tfs_attach_file({ id: 123, file_path: "./report.pdf" })`
4. `tfs_update_workitem({ id: 123, fields: { "System.State": "Done" } })`

## Supported server versions

| Product                  | API version   | Notes                      |
| ------------------------ | ------------- | -------------------------- |
| Azure DevOps Server 2020 | 6.0 (default) | Minimum supported          |
| Azure DevOps Server 2022 | 7.1           | Set `AZDO_API_VERSION=7.1` |
| Azure DevOps Services    | 7.2+          | Set `AZDO_API_VERSION=7.2` |

## Troubleshooting

Run `tfs_ping` first — it reports connectivity, auth status, server version, and API version in one call.

Common issues:

- **401**: Check `AZDO_PAT` value and its scopes
- **Cannot reach server**: Check `AZDO_BASE_URL` and network/proxy settings
- **Version mismatch**: Check `AZDO_API_VERSION` vs actual server version

For corporate proxy environments, set the `HTTP_PROXY` / `HTTPS_PROXY` env vars (requires `undici.ProxyAgent` — see [docs/design](docs/design/)).

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Bugs and feature requests go to [GitHub Issues](https://github.com/marmota-alpina/azdo-mcp-server/issues).

## License

MIT — see [LICENSE](LICENSE).
