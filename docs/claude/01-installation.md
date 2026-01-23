# Claude Kit Installation Guide

## Prerequisites

- Claude Code CLI installed
- Node.js 18+
- npm

## Quick Install

### macOS/Linux

```bash
# Dry run first
./.claude-kit/install/install.sh --dry-run

# Install
./.claude-kit/install/install.sh

# Force overwrite existing
./.claude-kit/install/install.sh --force
```

### Windows

```powershell
# Dry run first
powershell -ExecutionPolicy Bypass -File .\.claude-kit\install\install.ps1 -DryRun

# Install
powershell -ExecutionPolicy Bypass -File .\.claude-kit\install\install.ps1

# Force overwrite existing
powershell -ExecutionPolicy Bypass -File .\.claude-kit\install\install.ps1 -Force
```

## What Gets Installed

The installer creates symlinks from `~/.claude/` to `.claude-kit/`:

| Source | Destination |
|--------|-------------|
| `.claude-kit/agents/` | `~/.claude/agents/` |
| `.claude-kit/commands/` | `~/.claude/commands/` |
| `.claude-kit/rules/` | `~/.claude/rules/` |
| `.claude-kit/contexts/` | `~/.claude/contexts/` |
| `.claude-kit/skills/*` | `~/.claude/skills/*` |

## Manual Steps

### 1. Configure Hooks

If you want to use the memory persistence hooks:

```bash
# Edit your hooks file
nano ~/.claude/hooks/hooks.json

# Merge content from:
cat .claude-kit/hooks/hooks.json
```

### 2. Configure MCP Servers (Optional)

```bash
# Copy MCP config
cp .claude-kit/mcp-configs/mcp-servers.json ~/.claude/

# Edit to set your tokens
nano ~/.claude/mcp-servers.json
```

### 3. Generate Codemaps

```bash
npm run codemaps:generate
```

## Verify Installation

```bash
# Check symlinks exist
ls -la ~/.claude/agents/
ls -la ~/.claude/commands/
ls -la ~/.claude/rules/

# Test a command in Claude Code
# /plan test feature
```

## Updating

Since we use symlinks, updates are automatic when you pull changes:

```bash
git pull
# Symlinks already point to updated files
```

## Uninstalling

```bash
# Remove symlinks
rm ~/.claude/agents
rm ~/.claude/commands
rm ~/.claude/rules
rm ~/.claude/contexts
rm -rf ~/.claude/skills/continuous-learning
rm -rf ~/.claude/skills/strategic-compact

# Restore from backup (if any)
ls ~/.claude/backups/
```

## Troubleshooting

### Symlinks not working on Windows

Ensure you're running PowerShell as Administrator, or use directory junctions:

```powershell
cmd /c mklink /J "C:\Users\You\.claude\agents" "C:\path\to\.claude-kit\agents"
```

### Permission denied

Check file permissions:

```bash
chmod +x .claude-kit/install/install.sh
chmod +x .claude-kit/hooks/memory-persistence/*.sh
chmod +x .claude-kit/skills/*/*.sh
```

### Conflicting files

Use `--force` to backup and replace:

```bash
./.claude-kit/install/install.sh --force
# Backups saved to ~/.claude/backups/YYYYMMDD_HHMMSS/
```
