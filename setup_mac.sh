#!/bin/bash
# ==============================================================================
# MoneroOcean Mac Studio — Native Apple Silicon Installer & Launch Script
# ==============================================================================

set -e

# Trap for clean shutdown — kill background server on exit/interrupt
cleanup() {
    echo ""
    echo "🛑 Shutting down..."
    [ -n "$SERVER_PID" ] && kill "$SERVER_PID" 2>/dev/null && echo "   Dashboard server stopped (PID $SERVER_PID)"
    exit 0
}
trap cleanup EXIT INT TERM

echo "🍏 Initializing MoneroOcean Mac Studio Suite for Apple Silicon..."

# Check macOS ARM64
ARCH=$(uname -m)
if [ "$ARCH" != "arm64" ]; then
    echo "⚠️ Warning: Recommended architecture is arm64 (Apple Silicon). Detected: $ARCH"
fi

# Download XMRig macOS ARM64 binary if not present
if [ ! -f "./xmrig" ]; then
    echo "📦 Downloading XMRig v6.22.2 for macOS ARM64..."
    curl -L -O https://github.com/xmrig/xmrig/releases/download/v6.22.2/xmrig-6.22.2-macos-arm64.tar.gz
    tar -xzf xmrig-6.22.2-macos-arm64.tar.gz --strip-components=1
    rm xmrig-6.22.2-macos-arm64.tar.gz
fi

# Ensure config.json exists
if [ ! -f "./config.json" ] && [ -f "./config.json.example" ]; then
    echo "📋 Creating config.json from template..."
    cp config.json.example config.json
    echo "📝 Edit config.json to set your wallet address before mining!"
fi

chmod +x xmrig

echo "🚀 Launching MoneroOcean Dashboard Server..."
node server.js &
SERVER_PID=$!

echo "⚡ Starting XMRig Native Miner (Preventing System Idle Sleep via caffeinate)..."
caffeinate -i ./xmrig
