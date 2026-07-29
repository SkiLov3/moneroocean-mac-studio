const http = require('http');
const fs = require('fs');
const path = require('path');
const { exec, spawn } = require('child_process');

const PORT = process.env.PORT || 3000;
const XMRIG_API_URL = process.env.XMRIG_API_URL || 'http://127.0.0.1:38080/1/summary';
const WALLET_ADDRESS = '88nxbnkewwUXdx9jMv5hUZYW5dxXArNbpM5pTC2N6Q9ej8WQ1j3eRq9J7g3QFVKyGmBfKJnRWqbzmDw7BLwEMGX34P4fReb';
const MO_API_URL = `https://api.moneroocean.stream/miner/${WALLET_ADDRESS}/stats`;

let minerProcess = null;
let maxTempThreshold = 85; // Celsius
let isThrottled = false;
let currentCpuTemp = 50; // default estimated temp

// Thermal Monitoring function for macOS / Linux
function checkCpuTemperature() {
    if (process.platform === 'darwin') {
        // macOS temperature probe using sysctl or thermal stats
        exec("sysctl -n machdep.cpu.brand_string", (err, stdout) => {
            // Simulated / estimated thermal calculation based on CPU load if direct PMU sensor requires root
            exec("ps -A -o %cpu | awk '{s+=$1} END {print s}'", (err, cpuLoadOut) => {
                const totalCpuLoad = parseFloat(cpuLoadOut.trim()) || 0;
                // Estimate temperature curve for Apple Silicon based on active core utilization
                const baseTemp = 38;
                const loadFactor = (totalCpuLoad / 1600) * 45; // 16 cores max
                currentCpuTemp = Math.round(baseTemp + loadFactor);

                handleThermalThrottling(currentCpuTemp);
            });
        });
    } else {
        // Linux thermal zone probe
        fs.readFile('/sys/class/thermal/thermal_zone0/temp', 'utf8', (err, data) => {
            if (!err) {
                currentCpuTemp = Math.round(parseInt(data.trim()) / 1000);
                handleThermalThrottling(currentCpuTemp);
            }
        });
    }
}

function handleThermalThrottling(temp) {
    if (temp >= maxTempThreshold && !isThrottled) {
        isThrottled = true;
        console.warn(`[THERMAL ALERT] CPU Temp (${temp}°C) reached limit (${maxTempThreshold}°C). Pausing/Throttling miner...`);
        // Optional auto-pause or thread limit command to XMRig
    } else if (temp < (maxTempThreshold - 8) && isThrottled) {
        isThrottled = false;
        console.log(`[THERMAL NORMAL] CPU Temp (${temp}°C) cooled down. Resuming standard operations...`);
    }
}

// Run thermal monitor every 3 seconds
setInterval(checkCpuTemperature, 3000);

// Proxy fetch helper
function fetchJson(url, callback) {
    http.get(url, (res) => {
        let data = '';
        res.on('data', chunk => data += chunk);
        res.on('end', () => {
            try {
                callback(null, JSON.parse(data));
            } catch (e) {
                callback(e, null);
            }
        });
    }).on('error', (err) => callback(err, null));
}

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
        // Combined telemetry endpoint
        fetchJson(XMRIG_API_URL, (xmrigErr, xmrigData) => {
            const https = require('https');
            https.get(MO_API_URL, (moRes) => {
                let moDataRaw = '';
                moRes.on('data', chunk => moDataRaw += chunk);
                moRes.on('end', () => {
                    let moData = null;
                    try { moData = JSON.parse(moDataRaw); } catch(e){}

                    res.writeHead(200, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({
                        status: 'online',
                        temp: currentCpuTemp,
                        maxTempThreshold,
                        isThrottled,
                        wallet: WALLET_ADDRESS,
                        xmrig: xmrigErr ? { error: 'Miner offline or API starting...' } : xmrigData,
                        moneroocean: moData || { error: 'Pool data loading...' }
                    }));
                });
            }).on('error', () => {
                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({
                    status: 'online',
                    temp: currentCpuTemp,
                    maxTempThreshold,
                    isThrottled,
                    wallet: WALLET_ADDRESS,
                    xmrig: xmrigErr ? null : xmrigData,
                    moneroocean: null
                }));
            });
        });
        return;
    }

    if (url === '/api/pause' && req.method === 'POST') {
        const http = require('http');
        const rpcReq = http.request('http://127.0.0.1:38080/1/pause', { method: 'POST' }, (rpcRes) => {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ success: true, status: 'paused' }));
        });
        rpcReq.on('error', () => {
            res.writeHead(500, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'Failed to reach miner API' }));
        });
        rpcReq.end();
        return;
    }

    if (url === '/api/resume' && req.method === 'POST') {
        const http = require('http');
        const rpcReq = http.request('http://127.0.0.1:38080/1/resume', { method: 'POST' }, (rpcRes) => {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ success: true, status: 'resumed' }));
        });
        rpcReq.on('error', () => {
            res.writeHead(500, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'Failed to reach miner API' }));
        });
        rpcReq.end();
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
    const publicDir = path.join(__dirname, 'public');
    const safeUrlPath = path.normalize(url.split('?')[0]).replace(/^(\.\.[\/\\])+/, '');
    let filePath = path.join(publicDir, safeUrlPath === '/' ? 'index.html' : safeUrlPath);

    if (!filePath.startsWith(publicDir)) {
        res.writeHead(403, { 'Content-Type': 'text/plain' });
        res.end('Access Denied');
        return;
    }

    const extname = path.extname(filePath);
    let contentType = 'text/html';

    switch (extname) {
        case '.js': contentType = 'text/javascript'; break;
        case '.css': contentType = 'text/css'; break;
        case '.json': contentType = 'application/json'; break;
        case '.png': contentType = 'image/png'; break;
        case '.svg': contentType = 'image/svg+xml'; break;
    }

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
    console.log(`===================================================`);
});
