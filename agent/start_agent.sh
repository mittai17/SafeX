#!/bin/bash
echo "Starting CyberGuard Agent..."

if [ ! -d "venv" ]; then
    echo "Creating Python virtual environment..."
    python3 -m venv venv
    venv/bin/pip install -r agent/requirements.txt
fi

venv/bin/python agent/tracker.py
