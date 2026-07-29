# 🍏 MoneroOcean Mac Studio Suite

> **Native Apple Silicon Crypto Telemetry & Thermal-Managed Mining Dashboard for macOS M1–M4**

`moneroocean-mac-studio` is a high-performance, containerized telemetry suite and dashboard designed specifically for Apple Silicon Macs (M1/M2/M3/M4) mining on the [MoneroOcean](https://moneroocean.stream) pool.

![License](https://img.shields.io/badge/license-MIT-blue.svg)
![Platform](https://img.shields.io/badge/platform-macOS%20ARM64-brightgreen)
![Docker](https://img.shields.io/badge/docker-ready-blue)

---

## ✨ Features

- **📊 Live Web Dashboard**: Glassmorphic UI with real-time Hashrate charts, algorithm tracking, and pool balance telemetry.
- **🌡️ macOS Thermal Auto-Throttling**: Background daemon that continuously monitors Apple Silicon CPU temps and automatically throttles threads if CPU heat hits configurable limits (default `85°C`).
- **💰 MoneroOcean Wallet Balance Tracker**: Displays pending payout balance, total XMR paid, and payout threshold progress.
- **🐳 Docker & Docker Compose Integration**: Containerized dashboard server for isolated deployment.
- **🍏 Apple Silicon Optimized**: Runs natively on `arm64` macOS with hardware AES and NEON instruction set support.

---

## 🚀 Quick Start (Local macOS)

### 1. Clone & Run Setup Script
```bash
chmod +x setup_mac.sh
./setup_mac.sh
```

### 2. Open the Web Dashboard
Navigate to:
👉 **[http://localhost:3000](http://localhost:3000)**

---

## 🐳 Docker Deployment

To run the Web Dashboard inside Docker:

```bash
docker-compose up -d --build
```

Access the dashboard at `http://localhost:3000`.

---

## 🛠️ Configuration Options (`config.json`)

* **Pool Server**: `gulf.moneroocean.stream:20128` (TLS enabled)
* **Default Wallet**: `88nxbnkewwUXdx9jMv5hUZYW5dxXArNbpM5pTC2N6Q9ej8WQ1j3eRq9J7g3QFVKyGmBfKJnRWqbzmDw7BLwEMGX34P4fReb`
* **Target Thread Limit**: `75%` (`max-threads-hint: 75`)

---

## 📜 License
MIT License. Created for Apple Silicon mining enthusiasts.
