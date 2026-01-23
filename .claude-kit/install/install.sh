#!/bin/bash
# Claude Kit Installer for macOS/Linux
#
# Installs .claude-kit/ contents to ~/.claude/ using symlinks.
# Safe by default - never overwrites without --force.

set -e

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Configuration
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
KIT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
CLAUDE_HOME="${CLAUDE_HOME:-$HOME/.claude}"
BACKUP_DIR="$CLAUDE_HOME/backups/$(date +%Y%m%d_%H%M%S)"
DRY_RUN=false
FORCE=false

# Directories to link
LINK_DIRS=(
    "agents"
    "commands"
    "rules"
    "contexts"
)

# Parse arguments
while [[ $# -gt 0 ]]; do
    case $1 in
        --dry-run)
            DRY_RUN=true
            shift
            ;;
        --force)
            FORCE=true
            shift
            ;;
        --help|-h)
            echo "Claude Kit Installer"
            echo ""
            echo "Usage: install.sh [options]"
            echo ""
            echo "Options:"
            echo "  --dry-run    Show what would be done without making changes"
            echo "  --force      Overwrite existing files (creates backup first)"
            echo "  --help, -h   Show this help message"
            exit 0
            ;;
        *)
            echo -e "${RED}Unknown option: $1${NC}"
            exit 1
            ;;
    esac
done

# Print header
echo -e "${BLUE}═══════════════════════════════════════${NC}"
echo -e "${BLUE}       Claude Kit Installer${NC}"
echo -e "${BLUE}═══════════════════════════════════════${NC}"
echo ""

if $DRY_RUN; then
    echo -e "${YELLOW}DRY RUN MODE - No changes will be made${NC}"
    echo ""
fi

# Check source exists
if [ ! -d "$KIT_ROOT" ]; then
    echo -e "${RED}Error: .claude-kit/ not found at $KIT_ROOT${NC}"
    exit 1
fi

# Create Claude home if needed
if [ ! -d "$CLAUDE_HOME" ]; then
    echo -e "${GREEN}Creating $CLAUDE_HOME${NC}"
    if ! $DRY_RUN; then
        mkdir -p "$CLAUDE_HOME"
    fi
fi

# Function to create symlink
create_symlink() {
    local src="$1"
    local dest="$2"
    local name=$(basename "$src")

    if [ -e "$dest" ] || [ -L "$dest" ]; then
        if $FORCE; then
            # Backup existing
            echo -e "${YELLOW}  Backing up existing $name${NC}"
            if ! $DRY_RUN; then
                mkdir -p "$BACKUP_DIR"
                mv "$dest" "$BACKUP_DIR/$name"
            fi
        else
            echo -e "${YELLOW}  Skipping $name (exists, use --force to overwrite)${NC}"
            return
        fi
    fi

    echo -e "${GREEN}  Linking $name -> $src${NC}"
    if ! $DRY_RUN; then
        ln -s "$src" "$dest"
    fi
}

# Link directories
echo -e "\n${BLUE}Linking directories...${NC}"
for dir in "${LINK_DIRS[@]}"; do
    src="$KIT_ROOT/$dir"
    dest="$CLAUDE_HOME/$dir"

    if [ -d "$src" ]; then
        create_symlink "$src" "$dest"
    else
        echo -e "${YELLOW}  Skipping $dir (not found in kit)${NC}"
    fi
done

# Skills need special handling (merge with existing)
echo -e "\n${BLUE}Linking skills...${NC}"
SKILLS_DEST="$CLAUDE_HOME/skills"
if [ ! -d "$SKILLS_DEST" ]; then
    if ! $DRY_RUN; then
        mkdir -p "$SKILLS_DEST"
    fi
fi

for skill_dir in "$KIT_ROOT/skills"/*; do
    if [ -d "$skill_dir" ]; then
        skill_name=$(basename "$skill_dir")
        create_symlink "$skill_dir" "$SKILLS_DEST/$skill_name"
    fi
done

# Print summary
echo ""
echo -e "${BLUE}═══════════════════════════════════════${NC}"
if $DRY_RUN; then
    echo -e "${YELLOW}DRY RUN COMPLETE - No changes made${NC}"
    echo -e "Run without --dry-run to apply changes"
else
    echo -e "${GREEN}Installation complete!${NC}"
    if [ -d "$BACKUP_DIR" ]; then
        echo -e "Backups saved to: $BACKUP_DIR"
    fi
fi
echo -e "${BLUE}═══════════════════════════════════════${NC}"

# Manual steps
echo ""
echo -e "${BLUE}Manual steps:${NC}"
echo ""
echo "1. Hooks (if using):"
echo "   Merge .claude-kit/hooks/hooks.json with ~/.claude/hooks/hooks.json"
echo ""
echo "2. MCP Servers (if using):"
echo "   Copy .claude-kit/mcp-configs/mcp-servers.json to ~/.claude/"
echo ""
echo "3. Codemaps (run to generate):"
echo "   npm run codemaps:generate"
echo ""
echo "See docs/claude/01-installation.md for details"
