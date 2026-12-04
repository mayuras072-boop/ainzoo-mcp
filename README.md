# AINZOO MCP Server

Ask your AI assistant about software and AI tools, and get honest pricing from [AINZOO](https://ainzoo.com).

It reads AINZOO's public tool pages live and returns the category, a short summary, whether a free plan exists, and the starting paid price.

## Tools

| Tool | What it does |
|---|---|
| `search_tools` | Search by keyword. Optional `category`, `free_only`, `limit`. |
| `get_tool` | Details for one tool by name. |
| `compare_tools` | Compare 2 to 5 tools side by side. |
| `list_categories` | The 10 AINZOO categories. |

Example prompts:
- "Find free AI video generators on AINZOO."
- "Compare Notion, ClickUp and Asana pricing using AINZOO."

## Install (Claude Desktop, Cursor, any MCP client)

Needs Node.js 18 or newer.

First, download or clone this repo, open a terminal in its folder and run: npm install

```json
{
  "mcpServers": {
    "ainzoo": {
      "command": "node",
      "args": ["/full/path/to/ainzoo-mcp/server.mjs"]
    }
  }
}
```

For Claude Code: `claude mcp add ainzoo -- node /full/path/to/ainzoo-mcp/server.mjs`

## Safety and fair use

- Read-only. It only sends GET requests to public ainzoo.com pages.
- No login, no API keys, no personal data, nothing written to disk.
- It caches pages for 1 hour and makes at most 4 requests at a time.
- Prices change. Always check the official page before you buy.

## About

AINZOO is a US-focused directory of AI, SaaS and software tools with honest pricing. Listing is free until 31 Dec 2026. https://ainzoo.com

License: MIT
