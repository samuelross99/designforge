# Claude Kit Installer for Windows
#
# Installs .claude-kit/ contents to ~/.claude/ using symlinks.
# Safe by default - never overwrites without -Force.
#
# Usage:
#   powershell -ExecutionPolicy Bypass -File install.ps1
#   powershell -ExecutionPolicy Bypass -File install.ps1 -DryRun
#   powershell -ExecutionPolicy Bypass -File install.ps1 -Force

param(
    [switch]$DryRun,
    [switch]$Force,
    [switch]$Help
)

# Configuration
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$KitRoot = Split-Path -Parent $ScriptDir
$ClaudeHome = if ($env:CLAUDE_HOME) { $env:CLAUDE_HOME } else { Join-Path $env:USERPROFILE ".claude" }
$BackupDir = Join-Path $ClaudeHome "backups\$(Get-Date -Format 'yyyyMMdd_HHmmss')"

# Directories to link
$LinkDirs = @("agents", "commands", "rules", "contexts")

# Show help
if ($Help) {
    Write-Host "Claude Kit Installer" -ForegroundColor Cyan
    Write-Host ""
    Write-Host "Usage: install.ps1 [options]"
    Write-Host ""
    Write-Host "Options:"
    Write-Host "  -DryRun    Show what would be done without making changes"
    Write-Host "  -Force     Overwrite existing files (creates backup first)"
    Write-Host "  -Help      Show this help message"
    exit 0
}

# Print header
Write-Host "=======================================" -ForegroundColor Blue
Write-Host "       Claude Kit Installer" -ForegroundColor Blue
Write-Host "=======================================" -ForegroundColor Blue
Write-Host ""

if ($DryRun) {
    Write-Host "DRY RUN MODE - No changes will be made" -ForegroundColor Yellow
    Write-Host ""
}

# Check source exists
if (-not (Test-Path $KitRoot)) {
    Write-Host "Error: .claude-kit/ not found at $KitRoot" -ForegroundColor Red
    exit 1
}

# Create Claude home if needed
if (-not (Test-Path $ClaudeHome)) {
    Write-Host "Creating $ClaudeHome" -ForegroundColor Green
    if (-not $DryRun) {
        New-Item -ItemType Directory -Path $ClaudeHome -Force | Out-Null
    }
}

# Function to create symlink
function Create-Symlink {
    param(
        [string]$Source,
        [string]$Destination
    )

    $Name = Split-Path -Leaf $Source

    if (Test-Path $Destination) {
        if ($Force) {
            Write-Host "  Backing up existing $Name" -ForegroundColor Yellow
            if (-not $DryRun) {
                if (-not (Test-Path $BackupDir)) {
                    New-Item -ItemType Directory -Path $BackupDir -Force | Out-Null
                }
                Move-Item -Path $Destination -Destination (Join-Path $BackupDir $Name) -Force
            }
        } else {
            Write-Host "  Skipping $Name (exists, use -Force to overwrite)" -ForegroundColor Yellow
            return
        }
    }

    Write-Host "  Linking $Name -> $Source" -ForegroundColor Green
    if (-not $DryRun) {
        # Create directory junction (works without admin on Windows)
        cmd /c mklink /J "$Destination" "$Source" | Out-Null
    }
}

# Link directories
Write-Host ""
Write-Host "Linking directories..." -ForegroundColor Blue
foreach ($Dir in $LinkDirs) {
    $Source = Join-Path $KitRoot $Dir
    $Destination = Join-Path $ClaudeHome $Dir

    if (Test-Path $Source) {
        Create-Symlink -Source $Source -Destination $Destination
    } else {
        Write-Host "  Skipping $Dir (not found in kit)" -ForegroundColor Yellow
    }
}

# Skills need special handling (merge with existing)
Write-Host ""
Write-Host "Linking skills..." -ForegroundColor Blue
$SkillsDest = Join-Path $ClaudeHome "skills"
if (-not (Test-Path $SkillsDest)) {
    if (-not $DryRun) {
        New-Item -ItemType Directory -Path $SkillsDest -Force | Out-Null
    }
}

$SkillsSource = Join-Path $KitRoot "skills"
if (Test-Path $SkillsSource) {
    Get-ChildItem -Path $SkillsSource -Directory | ForEach-Object {
        $SkillName = $_.Name
        Create-Symlink -Source $_.FullName -Destination (Join-Path $SkillsDest $SkillName)
    }
}

# Print summary
Write-Host ""
Write-Host "=======================================" -ForegroundColor Blue
if ($DryRun) {
    Write-Host "DRY RUN COMPLETE - No changes made" -ForegroundColor Yellow
    Write-Host "Run without -DryRun to apply changes"
} else {
    Write-Host "Installation complete!" -ForegroundColor Green
    if (Test-Path $BackupDir) {
        Write-Host "Backups saved to: $BackupDir"
    }
}
Write-Host "=======================================" -ForegroundColor Blue

# Manual steps
Write-Host ""
Write-Host "Manual steps:" -ForegroundColor Blue
Write-Host ""
Write-Host "1. Hooks (if using):"
Write-Host "   Merge .claude-kit/hooks/hooks.json with ~/.claude/hooks/hooks.json"
Write-Host ""
Write-Host "2. MCP Servers (if using):"
Write-Host "   Copy .claude-kit/mcp-configs/mcp-servers.json to ~/.claude/"
Write-Host ""
Write-Host "3. Codemaps (run to generate):"
Write-Host "   npm run codemaps:generate"
Write-Host ""
Write-Host "See docs/claude/01-installation.md for details"
