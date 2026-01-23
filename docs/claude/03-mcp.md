# MCP Server Setup

## Overview

Model Context Protocol (MCP) servers extend Claude Code with additional capabilities.

## Available MCP Servers

### Filesystem Server

Provides file operations within the project:

```json
{
  "filesystem": {
    "command": "npx",
    "args": ["-y", "@anthropic/mcp-server-filesystem"],
    "env": {
      "MCP_FILESYSTEM_ROOT": "${PROJECT_ROOT}"
    }
  }
}
```

### GitHub Server (Optional)

Provides GitHub API operations:

```json
{
  "github": {
    "command": "npx",
    "args": ["-y", "@anthropic/mcp-server-github"],
    "env": {
      "GITHUB_TOKEN": "${GITHUB_TOKEN}"
    }
  }
}
```

Requires a GitHub personal access token.

### Memory Server (Optional)

Provides persistent memory across sessions:

```json
{
  "memory": {
    "command": "npx",
    "args": ["-y", "@anthropic/mcp-server-memory"]
  }
}
```

## Installation

### 1. Copy Configuration

```bash
cp .claude-kit/mcp-configs/mcp-servers.json ~/.claude/
```

### 2. Set Environment Variables

Create or update `~/.claude/.env`:

```bash
# Project root (update for each project)
PROJECT_ROOT=/path/to/designforge

# GitHub token (optional)
GITHUB_TOKEN=ghp_your_token_here
```

### 3. Verify Installation

```bash
# Check config exists
cat ~/.claude/mcp-servers.json

# Test in Claude Code
# MCP servers should auto-start
```

## Configuration Details

### Full mcp-servers.json

```json
{
  "mcpServers": {
    "filesystem": {
      "command": "npx",
      "args": ["-y", "@anthropic/mcp-server-filesystem"],
      "env": {
        "MCP_FILESYSTEM_ROOT": "${PROJECT_ROOT}"
      },
      "description": "File system operations within project"
    },
    "github": {
      "command": "npx",
      "args": ["-y", "@anthropic/mcp-server-github"],
      "env": {
        "GITHUB_TOKEN": "${GITHUB_TOKEN}"
      },
      "optional": true
    },
    "memory": {
      "command": "npx",
      "args": ["-y", "@anthropic/mcp-server-memory"],
      "optional": true
    }
  }
}
```

### Server Options

| Option | Description |
|--------|-------------|
| `command` | Executable to run |
| `args` | Command line arguments |
| `env` | Environment variables |
| `optional` | Don't fail if server unavailable |
| `description` | Human-readable description |

## Creating GitHub Token

1. Go to GitHub Settings > Developer settings > Personal access tokens
2. Generate new token (classic)
3. Select scopes: `repo`, `read:org`
4. Copy token to `~/.claude/.env`

## Troubleshooting

### Server not starting

```bash
# Check npx works
npx -y @anthropic/mcp-server-filesystem --version

# Check environment variables
echo $PROJECT_ROOT
echo $GITHUB_TOKEN
```

### Permission errors

Ensure PROJECT_ROOT is readable:

```bash
ls -la $PROJECT_ROOT
```

### Token issues

Verify GitHub token:

```bash
curl -H "Authorization: token $GITHUB_TOKEN" https://api.github.com/user
```
