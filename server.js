const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');

const PORT = process.env.PORT || 3000;
const XMRIG_API_URL = process.env.XMRIG_API_URL || 'http://127.0.0.1:38080/1/summary';
const XMRIG_API_BASE = process.env.XMRIG_API_BASE || 'http://127.0.0.1:38080';

// Read wallet address from config.json instead of hardcoding
let WALLET_ADDRESS = '';
try {
    const configPath = path.join(__dirname, 'config.json');
    const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
    WALLET_ADDRESS = config.pools?.[0]?.user || '';
    if (!WALLET_ADDRESS) {
        console.warn('[WARN] No wallet address found in config.json pools[0].user');
    }
} catch (e) {
    console.warn('[WARN] Could not read config.json:', e.message);
}

const MO_API_URL = WALLET_ADDRESS
    ? `https://api.moneroocean.stream/miner/${WALLET_ADDRESS}/stats`
    : '';

let maxTempThreshold = 85; // Celsius
let isThrottled = false;
let currentCpuTemp = 50; // default estimated temp
let isCheckingTemp = false; // Prevent overlapping exec calls

// Thermal Monitoring function for macOS / Linux
function checkCpuTemperature() {
    if (isCheckingTemp) return; // Prevent overlapping execution
    isCheckingTemp = true;

    if (process.platform === 'darwin') {
        // Direct CPU load probe — no useless sysctl call
        exec("ps -A -o %cpu | awk '{s+=$1} END {print s}'", { timeout: 2500 }, (err, cpuLoadOut) => {
            isCheckingTemp = false;
            if (!err && cpuLoadOut) {
                const totalCpuLoad = parseFloat(cpuLoadOut.trim()) || 0;
                // Estimate temperature curve for Apple Silicon based on active core utilization
                const baseTemp = 38;
                const loadFactor = (totalCpuLoad / 1600) * 45; // 16 cores max
                currentCpuTemp = Math.round(baseTemp + loadFactor);
                handleThermalThrottling(currentCpuTemp);
            }
        });
    } else {
        // Linux thermal zone probe
        fs.readFile('/sys/class/thermal/thermal_zone0/temp', 'utf8', (err, data) => {
            isCheckingTemp = false;
            if (!err && data) {
                currentCpuTemp = Math.round(parseInt(data.trim(), 10) / 1000);
                handleThermalThrottling(currentCpuTemp);
            }
        });
    }
}

// Actually pause/resume XMRig via its HTTP RPC API
function sendXmrigRpc(action) {
    const rpcReq = http.request(`${XMRIG_API_BASE}/1/${action}`, { method: 'POST' }, (rpcRes) => {
        rpcRes.resume(); // Consume response to free socket
    });
    rpcReq.on('error', () => {}); // Silently ignore if miner is offline
    rpcReq.setTimeout(2000, () => rpcReq.destroy());
    rpcReq.end();
}

function handleThermalThrottling(temp) {
    if (temp >= maxTempThreshold && !isThrottled) {
        isThrottled = true;
        console.warn(`[THERMAL ALERT] CPU Temp (${temp}°C) reached limit (${maxTempThreshold}°C). Pausing miner...`);
        sendXmrigRpc('pause');
    } else if (temp < (maxTempThreshold - 8) && isThrottled) {
        isThrottled = false;
        console.log(`[THERMAL NORMAL] CPU Temp (${temp}°C) cooled down. Resuming miner...`);
        sendXmrigRpc('resume');
    }
}

// Run thermal monitor every 3 seconds
setInterval(checkCpuTemperature, 3000);

// Proxy fetch helper for upstream API calls
function fetchJson(url, callback) {
    const protocol = url.startsWith('https') ? https : http;
    const req = protocol.get(url, (res) => {
        let data = '';
        res.on('data', chunk => data += chunk);
        res.on('end', () => {
            try {
                callback(null, JSON.parse(data));
            } catch (e) {
                callback(e, null);
            }
        });
    });
    req.on('error', (err) => callback(err, null));
    req.setTimeout(3000, () => { req.destroy(); callback(new Error('timeout'), null); });
}

const PUBLIC_DIR = path.join(__dirname, 'public');

const server = http.createServer((req, res) => {
    const url = req.url;

    // CORS Headers
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');

    // Handle OPTIONS Preflight
    if (req.method === 'OPTIONS') {
        res.writeHead(204);
        res.end();
        return;
    }

    if (url === '/api/stats') {
        // Fetch XMRig local telemetry
        fetchJson(XMRIG_API_URL, (xmrigErr, xmrigData) => {
            // Fetch MoneroOcean pool stats (skip if no wallet configured)
            if (!MO_API_URL) {
                res.writeHead(200, { 'Content-Type': 'application/json' });
                return res.end(JSON.stringify({
                    status: 'online',
                    temp: currentCpuTemp,
                    maxTempThreshold,
                    isThrottled,
                    wallet: WALLET_ADDRESS,
                    xmrig: xmrigErr ? { error: 'Miner offline or API starting...' } : xmrigData,
                    moneroocean: { error: 'No wallet configured' }
                }));
            }

            fetchJson(MO_API_URL, (moErr, moData) => {
                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({
                    status: 'online',
                    temp: currentCpuTemp,
                    maxTempThreshold,
                    isThrottled,
                    wallet: WALLET_ADDRESS,
                    xmrig: xmrigErr ? { error: 'Miner offline or API starting...' } : xmrigData,
                    moneroocean: moErr ? { error: 'Pool data loading...' } : moData
                }));
            });
        });
        return;
    }

    if (url === '/api/pause' && req.method === 'POST') {
        sendXmrigRpc('pause');
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, status: 'paused' }));
        return;
    }

    if (url === '/api/resume' && req.method === 'POST') {
        sendXmrigRpc('resume');
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, status: 'resumed' }));
        return;
    }

    if (url === '/api/set-temp' && req.method === 'POST') {
        let body = '';
        req.on('data', chunk => {
            body += chunk;
            if (body.length > 1e4) req.destroy(); // Prevent memory flooding payload
        });
        req.on('end', () => {
            try {
                const parsed = JSON.parse(body);
                const val = parseInt(parsed.threshold, 10);
                if (!isNaN(val) && val >= 50 && val <= 100) {
                    maxTempThreshold = val;
                    console.log(`[CONFIG] Max temperature limit updated to ${maxTempThreshold}°C`);
                    res.writeHead(200, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ success: true, maxTempThreshold }));
                } else {
                    res.writeHead(400, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ error: 'Threshold out of bounds (50-100°C)' }));
                }
            } catch(e) {
                res.writeHead(400, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ error: 'Invalid JSON payload' }));
            }
        });
        return;
    }

    // Static File Server with Path Traversal Protection
    const safeUrlPath = path.normalize(url.split('?')[0]).replace(/^(\.\.[\/\\])+/, '');
    let filePath = path.join(PUBLIC_DIR, safeUrlPath === '/' ? 'index.html' : safeUrlPath);

    if (!filePath.startsWith(PUBLIC_DIR)) {
        res.writeHead(403, { 'Content-Type': 'text/plain' });
        res.end('Access Denied');
        return;
    }

    const extname = path.extname(filePath);
    const mimeTypes = {
        '.html': 'text/html',
        '.js': 'text/javascript',
        '.css': 'text/css',
        '.json': 'application/json',
        '.png': 'image/png',
        '.svg': 'image/svg+xml',
        '.ico': 'image/x-icon'
    };
    const contentType = mimeTypes[extname] || 'application/octet-stream';

    fs.readFile(filePath, (err, content) => {
        if (err) {
            if (err.code === 'ENOENT') {
                res.writeHead(404, { 'Content-Type': 'text/html' });
                res.end('<h1>404 Not Found</h1>', 'utf-8');
            } else {
                res.writeHead(500);
                res.end(`Server Error: ${err.code}`);
            }
        } else {
            res.writeHead(200, { 'Content-Type': contentType });
            res.end(content, 'utf-8');
        }
    });
});

server.listen(PORT, () => {
    console.log(`===================================================`);
    console.log(`🚀 MoneroOcean Mac Studio Dashboard Live at:`);
    console.log(`👉 http://localhost:${PORT}`);
    if (WALLET_ADDRESS) {
        console.log(`💰 Wallet: ${WALLET_ADDRESS.substring(0, 8)}...${WALLET_ADDRESS.slice(-6)}`);
    } else {
        console.log(`⚠️  No wallet configured — edit config.json`);
    }
    console.log(`===================================================`);
});
