#!/bin/bash
# CyberGuard Agent: run as root for full visibility and prevention (firewall, process scan, config read).
# Usage: sudo ./agent/start_agent.sh   OR   sudo ./start_agent.sh (from repo root)

set -e
echo "Starting CyberGuard Agent..."

if [ "$(id -u)" -ne 0 ]; then
    echo "Not running as root. Re-executing with sudo for full capability..."
    exec sudo "$0" "$@"
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# If script is inside agent/, repo root is parent; else assume current dir is repo root
if [ -d "$SCRIPT_DIR/../agent" ] && [ -f "$SCRIPT_DIR/tracker.py" ]; then
    REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
else
    REPO_ROOT="$(pwd)"
fi
cd "$REPO_ROOT"

if [ ! -d "venv" ]; then
    echo "Creating Python virtual environment..."
    python3 -m venv venv
    venv/bin/pip install -r agent/requirements.txt
fi

exec venv/bin/python agent/tracker.py
