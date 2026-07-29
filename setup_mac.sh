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

# Download latest MoneroOcean XMRig binary if not present
if [ ! -f "./xmrig" ]; then
    echo "📦 Checking GitHub for latest MoneroOcean XMRig release..."
    
    # Query GitHub API for the latest MoneroOcean/xmrig release asset for macOS
    DOWNLOAD_URL=$(curl -s -m 5 https://api.github.com/repos/MoneroOcean/xmrig/releases/latest | grep '"browser_download_url"' | grep -i 'mac\.tar\.gz' | head -n 1 | cut -d '"' -f 4 || true)
    
    if [ -n "$DOWNLOAD_URL" ]; then
        echo "✨ Downloading latest release: $DOWNLOAD_URL"
        curl -L -f -o xmrig-latest.tar.gz "$DOWNLOAD_URL"
        # MoneroOcean tarballs contain files at root (no subfolder wrapper)
        tar -xzf xmrig-latest.tar.gz
        rm -f xmrig-latest.tar.gz
    else
        echo "⚠️ Could not resolve latest release via GitHub API, downloading stable fallback v6.22.2..."
        curl -L -O https://github.com/xmrig/xmrig/releases/download/v6.22.2/xmrig-6.22.2-macos-arm64.tar.gz
        tar -xzf xmrig-6.22.2-macos-arm64.tar.gz --strip-components=1
        rm -f xmrig-6.22.2-macos-arm64.tar.gz
    fi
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
caffeinate -i ./xmrig --http-host=0.0.0.0 --http-port=38080 --http-no-restricted
