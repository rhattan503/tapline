#!/usr/bin/env bash
# One-time install on the Air: a launchd agent that runs the watcher every 30 seconds.
# Copies the watcher out of the repo first, so switching branches never changes the running script.
set -euo pipefail
repo="$(cd "$(dirname "$0")/.." && pwd)"
dir="$HOME/Library/Application Support/tapline-land"
plist="$HOME/Library/LaunchAgents/com.brassandember.tapline-land.plist"
mkdir -p "$dir" "$HOME/Library/LaunchAgents"
cp "$repo/scripts/land-watcher.sh" "$dir/land-watcher.sh"
chmod +x "$dir/land-watcher.sh"
cat > "$plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>Label</key><string>com.brassandember.tapline-land</string>
<key>ProgramArguments</key><array><string>/bin/zsh</string><string>-lc</string><string>exec /bin/bash "$dir/land-watcher.sh"</string></array>
<key>EnvironmentVariables</key><dict><key>TAPLINE_REPO</key><string>$repo</string></dict>
<key>StartInterval</key><integer>30</integer>
<key>RunAtLoad</key><true/>
<key>StandardErrorPath</key><string>$dir/agent.err</string>
</dict></plist>
PLIST
launchctl bootout "gui/$(id -u)" "$plist" 2>/dev/null || true
launchctl bootstrap "gui/$(id -u)" "$plist"
echo "Installed: $plist (watching $repo)"
