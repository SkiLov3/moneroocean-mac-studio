let hashrateChart;
const maxDataPoints = 20;
const hashrateData = [];
const labelsData = [];
let isDraggingSlider = false;

document.addEventListener('DOMContentLoaded', () => {
    initChart();
    fetchStats();
    setInterval(fetchStats, 3000);

    const tempSlider = document.getElementById('tempSlider');
    const sliderVal = document.getElementById('sliderVal');
    const saveTempBtn = document.getElementById('saveTempBtn');

    // Track slider drag state to prevent server overwrites mid-drag
    tempSlider.addEventListener('mousedown', () => isDraggingSlider = true);
    tempSlider.addEventListener('mouseup', () => isDraggingSlider = false);
    tempSlider.addEventListener('touchstart', () => isDraggingSlider = true, { passive: true });
    tempSlider.addEventListener('touchend', () => isDraggingSlider = false);

    tempSlider.addEventListener('input', (e) => {
        sliderVal.textContent = `${e.target.value}°C`;
    });

    saveTempBtn.addEventListener('click', async () => {
        const threshold = tempSlider.value;
        try {
            const res = await fetch('/api/set-temp', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ threshold })
            });
            const data = await res.json();
            if (data.success) {
                isDraggingSlider = false;
                alert(`Thermal limit updated to ${threshold}°C`);
            } else if (data.error) {
                alert(`Error: ${data.error}`);
            }
        } catch(e) {
            console.error('Failed to update thermal limit:', e);
        }
    });

    document.getElementById('pauseMinerBtn')?.addEventListener('click', async () => {
        try {
            await fetch('/api/pause', { method: 'POST' });
            fetchStats();
        } catch (e) {
            console.error('Failed to pause miner:', e);
        }
    });

    document.getElementById('resumeMinerBtn')?.addEventListener('click', async () => {
        try {
            await fetch('/api/resume', { method: 'POST' });
            fetchStats();
        } catch (e) {
            console.error('Failed to resume miner:', e);
        }
    });
});

function initChart() {
    const ctx = document.getElementById('hashrateChart').getContext('2d');
    
    // Gradient fill under hashrate line
    const gradient = ctx.createLinearGradient(0, 0, 0, 250);
    gradient.addColorStop(0, 'rgba(0, 242, 254, 0.4)');
    gradient.addColorStop(1, 'rgba(0, 242, 254, 0.0)');

    hashrateChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: labelsData,
            datasets: [{
                label: 'Hashrate (H/s)',
                data: hashrateData,
                borderColor: '#00f2fe',
                borderWidth: 3,
                fill: true,
                backgroundColor: gradient,
                tension: 0.4,
                pointRadius: 4,
                pointHoverRadius: 6
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            animation: false, // Disable heavy re-animations on continuous 3s polling
            plugins: {
                legend: { display: false }
            },
            scales: {
                x: {
                    grid: { color: 'rgba(255, 255, 255, 0.05)' },
                    ticks: { color: '#9ca3af' }
                },
                y: {
                    beginAtZero: true,
                    grid: { color: 'rgba(255, 255, 255, 0.05)' },
                    ticks: { color: '#9ca3af' }
                }
            }
        }
    });
}

async function fetchStats() {
    try {
        const response = await fetch('/api/stats');
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = await response.json();
        updateTelemetry(data);
    } catch (err) {
        console.error('Error fetching telemetry:', err);
        const badge = document.getElementById('sysStatusBadge');
        if (badge) {
            badge.textContent = 'OFFLINE';
            badge.className = 'badge-warning';
        }
    }
}

function updateTelemetry(data) {
    // Update Pool Explorer link and wallet display with wallet
    if (data.wallet) {
        const poolLink = document.getElementById('poolExplorerLink');
        if (poolLink) {
            poolLink.href = `https://moneroocean.stream/#/dashboard?wallet=${data.wallet}`;
        }
        const walletDisplay = document.getElementById('walletDisplay');
        if (walletDisplay) {
            walletDisplay.textContent = `${data.wallet.substring(0, 8)}...${data.wallet.slice(-6)}`;
        }
    }

    // Temperature updates
    const temp = data.temp || 45;
    document.getElementById('tempVal').textContent = `${temp} °C`;
    document.getElementById('throttleLimitVal').textContent = `${data.maxTempThreshold}°C`;

    // Only update slider if user is NOT actively dragging it
    if (!isDraggingSlider) {
        document.getElementById('tempSlider').value = data.maxTempThreshold;
        document.getElementById('sliderVal').textContent = `${data.maxTempThreshold}°C`;
    }

    const tempBarPercent = Math.min(Math.max((temp / 100) * 100, 10), 100);
    const tempBar = document.getElementById('tempBar');
    tempBar.style.width = `${tempBarPercent}%`;

    if (temp >= data.maxTempThreshold || data.isThrottled) {
        tempBar.style.background = '#ff0844';
        document.getElementById('sysStatusBadge').textContent = 'THROTTLED';
        document.getElementById('sysStatusBadge').className = 'badge-warning';
    } else {
        tempBar.style.background = 'linear-gradient(90deg, #00cdac, #ff4e50)';
        document.getElementById('sysStatusBadge').textContent = 'Healthy';
        document.getElementById('sysStatusBadge').className = 'badge-success';
    }

    // XMRig telemetry
    let currentHashrate = 0;
    if (data.xmrig && data.xmrig.hashrate) {
        currentHashrate = data.xmrig.hashrate.total[0] || 0;
        const avg10m = data.xmrig.hashrate.total[1] || 0;
        document.getElementById('hashrateVal').textContent = `${currentHashrate.toFixed(1)} H/s`;
        document.getElementById('hashrate10m').textContent = `${avg10m.toFixed(1)} H/s`;
        if (data.xmrig.algo) {
            document.getElementById('algoVal').textContent = `Algorithm: ${data.xmrig.algo}`;
        }
        if (data.xmrig.version) {
            document.getElementById('xmrigVerVal').textContent = `${data.xmrig.version} (ARM64)`;
        }
    } else {
        document.getElementById('hashrateVal').textContent = `Idle / Ready`;
        document.getElementById('hashrate10m').textContent = `0.0 H/s`;
    }

    // MoneroOcean pool stats
    if (data.moneroocean && !data.moneroocean.error) {
        const pending = (data.moneroocean.amtDue / 1e12) || 0;
        const paid = (data.moneroocean.amtPaid / 1e12) || 0;

        document.getElementById('pendingBalance').textContent = `${pending.toFixed(6)} XMR`;
        document.getElementById('totalPaidVal').textContent = `${paid.toFixed(4)} XMR`;
    }

    // Update Chart
    const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    if (labelsData.length >= maxDataPoints) {
        labelsData.shift();
        hashrateData.shift();
    }
    labelsData.push(now);
    hashrateData.push(currentHashrate);

    hashrateChart.update('none'); // Efficient no-animation update
}
