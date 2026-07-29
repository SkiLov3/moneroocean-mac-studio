# 🍏 MoneroOcean Mac Studio Suite

> **Native Apple Silicon Crypto Telemetry & Thermal-Managed Mining Dashboard for macOS M1–M4**

`moneroocean-mac-studio` is a high-performance telemetry dashboard and macOS optimization wrapper built for Apple Silicon Macs (M1/M2/M3/M4) mining on the [MoneroOcean](https://moneroocean.stream) pool.

---

## 🙏 Credits & Acknowledgments

This project is a customized companion wrapper and telemetry suite built on top of the incredible work by the open-source cryptocurrency and mining community:

- **[XMRig Project](https://github.com/xmrig/xmrig)**: The underlying high-performance, cross-platform open-source miner created and maintained by `@xmrig` and contributors.
- **[MoneroOcean Pool & Fork](https://github.com/MoneroOcean/xmrig)**: The multi-algorithm profit-switching pool infrastructure and specialized XMRig fork developed by MoneroOcean.
- **[Monero Project](https://www.getmonero.org/)**: The core privacy-preserving cryptocurrency and creators of the ASIC-resistant **RandomX** proof-of-work algorithm.

*All core hashing algorithms, RandomX engine logic, and pool protocols belong to their respective original authors and maintainers.*

---

## ⚡ Apple Silicon (M4 Max) Specific Optimizations

This suite includes specialized configuration tweaks optimized for Apple's Unified Memory Architecture (UMA) and M-series Performance/Efficiency core topology:

1. **P-Core Affinity Binding**: Restricts hashing to Performance Cores (P-cores) to avoid latency penalties and thermal inefficiencies from running on Efficiency Cores (E-cores).
2. **Process Priority (`priority: 2`)**: Configures macOS thread scheduler priority to prevent OS context switching during heavy mining.
3. **No-Yield CPU Execution (`"yield": false`)**: Keeps P-core execution pipelines saturated without yielding time slices prematurely.
4. **Thermal Auto-Throttling**: Background daemon continuously checks Mac CPU temperature and adjusts execution if package heat exceeds threshold limits (e.g. `85°C`).
5. **Interactive Web Controls**: One-click **Pause**, **Resume**, and **Thermal Limit** adjustments directly from the web browser dashboard.

---

## 🚀 Quick Start (Local macOS)

### 1. Launch setup script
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

## 📜 License
MIT License. Built for Apple Silicon mining enthusiasts.
