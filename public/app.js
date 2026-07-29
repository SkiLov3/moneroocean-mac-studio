let hashrateChart;
const maxDataPoints = 20;
const hashrateData = [];
const labelsData = [];
let isDraggingSlider = false;
let isMinerPaused = false;
let currentLiveHashrate = 0;

document.addEventListener('DOMContentLoaded', () => {
    initChart();
    fetchStats();
    fetchLogs();
    setInterval(fetchStats, 3000);
    setInterval(fetchLogs, 3000);
    setInterval(fetchPoolDetails, 10000);

    const tempSlider = document.getElementById('tempSlider');
    const sliderVal = document.getElementById('sliderVal');
    const saveTempBtn = document.getElementById('saveTempBtn');
    const pauseBtn = document.getElementById('pauseMinerBtn');
    const resumeBtn = document.getElementById('resumeMinerBtn');

    // Tab Navigation
    const navDashboard = document.getElementById('navDashboard');
    const navPoolExplorer = document.getElementById('navPoolExplorer');
    const dashboardView = document.getElementById('dashboardView');
    const poolView = document.getElementById('poolView');
    const viewTitle = document.getElementById('viewTitle');
    const viewSubtitle = document.getElementById('viewSubtitle');

    navDashboard?.addEventListener('click', (e) => {
        e.preventDefault();
        navDashboard.classList.add('active');
        navPoolExplorer.classList.remove('active');
        dashboardView.style.display = 'block';
        poolView.style.display = 'none';
        if (viewTitle) viewTitle.textContent = 'Apple Silicon Mining Studio';
        if (viewSubtitle) viewSubtitle.textContent = 'Real-time telemetry, thermal management & MoneroOcean pool analytics';
    });

    navPoolExplorer?.addEventListener('click', (e) => {
        e.preventDefault();
        navPoolExplorer.classList.add('active');
        navDashboard.classList.remove('active');
        dashboardView.style.display = 'none';
        poolView.style.display = 'block';
        if (viewTitle) viewTitle.textContent = 'MoneroOcean Pool Analytics';
        if (viewSubtitle) viewSubtitle.textContent = 'Live pool worker telemetry, payouts & cryptographic shares';
        fetchPoolDetails();
    });

    // Track slider drag state to prevent server overwrites mid-drag
    tempSlider?.addEventListener('mousedown', () => isDraggingSlider = true);
    tempSlider?.addEventListener('mouseup', () => isDraggingSlider = false);
    tempSlider?.addEventListener('touchstart', () => isDraggingSlider = true, { passive: true });
    tempSlider?.addEventListener('touchend', () => isDraggingSlider = false);

    tempSlider?.addEventListener('input', (e) => {
        if (sliderVal) sliderVal.textContent = `${e.target.value}°C`;
    });

    saveTempBtn?.addEventListener('click', async () => {
        const threshold = tempSlider.value;
        try {
            saveTempBtn.disabled = true;
            saveTempBtn.textContent = 'Applying...';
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
        } finally {
            saveTempBtn.disabled = false;
            saveTempBtn.textContent = 'Apply Thermal Limit';
        }
    });

    pauseBtn?.addEventListener('click', async () => {
        try {
            setButtonLoading(pauseBtn, true, '⏸ Pausing...');
            if (resumeBtn) resumeBtn.disabled = true;

            const res = await fetch('/api/pause', { method: 'POST' });
            const data = await res.json();

            if (data.success) {
                isMinerPaused = true;
                updateButtonStates(true);
            } else {
                alert(data.error || 'Failed to pause miner.');
            }
            fetchStats();
            fetchLogs();
        } catch (e) {
            console.error('Failed to pause miner:', e);
            alert('Network error communicating with server.');
        } finally {
            setButtonLoading(pauseBtn, false, '⏸ Pause Miner');
            if (resumeBtn) resumeBtn.disabled = false;
        }
    });

    resumeBtn?.addEventListener('click', async () => {
        try {
            setButtonLoading(resumeBtn, true, '▶ Resuming...');
            if (pauseBtn) pauseBtn.disabled = true;

            const res = await fetch('/api/resume', { method: 'POST' });
            const data = await res.json();

            if (data.success) {
                isMinerPaused = false;
                updateButtonStates(false);
            } else {
                alert(data.error || 'Failed to resume miner.');
            }
            fetchStats();
            fetchLogs();
        } catch (e) {
            console.error('Failed to resume miner:', e);
            alert('Network error communicating with server.');
        } finally {
            setButtonLoading(resumeBtn, false, '▶ Resume Miner');
            if (pauseBtn) pauseBtn.disabled = false;
        }
    });
});

function setButtonLoading(btn, isLoading, text) {
    if (!btn) return;
    btn.disabled = isLoading;
    btn.textContent = text;
}

function updateButtonStates(paused) {
    const pauseBtn = document.getElementById('pauseMinerBtn');
    const resumeBtn = document.getElementById('resumeMinerBtn');

    if (paused) {
        if (pauseBtn) pauseBtn.classList.add('btn-active-paused');
        if (resumeBtn) resumeBtn.classList.remove('btn-active-resumed');
    } else {
        if (pauseBtn) pauseBtn.classList.remove('btn-active-paused');
        if (resumeBtn) resumeBtn.classList.add('btn-active-resumed');
    }
}

function initChart() {
    const canvas = document.getElementById('hashrateChart');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    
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

async function fetchLogs() {
    try {
        const response = await fetch('/api/logs');
        if (!response.ok) return;
        const data = await response.json();
        if (data.logs && Array.isArray(data.logs)) {
            renderLogs(data.logs);
        }
    } catch (e) {
        console.error('Error fetching logs:', e);
    }
}

async function fetchPoolDetails() {
    try {
        const res = await fetch('/api/pool-details');
        if (!res.ok) return;
        const data = await res.json();
        
        // Render Wallet Pending & Paid
        if (data.minerStats) {
            const pending = (data.minerStats.amtDue / 1e12) || 0;
            const paid = (data.minerStats.amtPaid / 1e12) || 0;
            const hashes = data.minerStats.totalHashes || 0;
            const lastShare = data.minerStats.lastHash ? new Date(data.minerStats.lastHash * 1000).toLocaleTimeString() : 'Recent';

            const pendElem = document.getElementById('poolPendingVal');
            const paidElem = document.getElementById('poolPaidVal');
            const hashElem = document.getElementById('poolHashesVal');
            const lastElem = document.getElementById('poolLastShareVal');

            if (pendElem) pendElem.textContent = `${pending.toFixed(6)} XMR`;
            if (paidElem) paidElem.textContent = `${paid.toFixed(4)} XMR`;
            if (hashElem) hashElem.textContent = hashes.toLocaleString();
            if (lastElem) lastElem.textContent = `Last Share: ${lastShare}`;
        }

        // Render Pool Global Hashrate
        if (data.poolStats) {
            const poolHashrate = ((data.poolStats.pool_statistics?.hashRate || 0) / 1e6).toFixed(2);
            const miners = data.poolStats.pool_statistics?.miners || 0;
            const globElem = document.getElementById('poolGlobalHashrate');
            const minElem = document.getElementById('poolMinersCount');
            if (globElem) globElem.textContent = `${poolHashrate} MH/s`;
            if (minElem) minElem.textContent = `Active Pool Miners: ${miners}`;
        }

        // Render Workers Table
        const tbody = document.getElementById('workersTableBody');
        if (tbody && data.identifiers) {
            let workers = [];
            if (Array.isArray(data.identifiers)) {
                workers = data.identifiers;
            } else if (typeof data.identifiers === 'object') {
                workers = Object.keys(data.identifiers).map(k => ({ identifier: k, ...data.identifiers[k] }));
            }

            if (workers.length === 0) {
                tbody.innerHTML = '<tr><td colspan="6" style="padding: 20px; text-align: center; color: var(--text-muted);">No active pool worker identifiers detected yet. Mining shares submit automatically.</td></tr>';
            } else {
                tbody.innerHTML = workers.map(w => {
                    const rigName = (typeof w === 'string') ? w : (w.identifier || w.name || 'M4Max_MacBook');
                    const poolHash = (typeof w === 'object' && w.hash) ? w.hash : 0;
                    const hashNow = poolHash > 0 ? `${poolHash.toFixed(1)} H/s` : (currentLiveHashrate > 0 ? `${currentLiveHashrate.toFixed(1)} H/s` : 'Active');
                    const hash10m = (typeof w === 'object' && w.hash2) ? `${w.hash2.toFixed(1)} H/s` : '--';
                    const hash12h = (typeof w === 'object' && w.hash12) ? `${w.hash12.toFixed(1)} H/s` : '--';
                    const lastSec = (typeof w === 'object' && w.lastSeen) ? new Date(w.lastSeen * 1000).toLocaleTimeString() : 'Active';

                    return `
                        <tr style="border-bottom: 1px solid rgba(255,255,255,0.03);">
                            <td style="padding: 12px; font-weight: 700; color: #fff;">${escapeHtml(rigName)}</td>
                            <td style="padding: 12px; color: var(--accent-cyan);">${hashNow}</td>
                            <td style="padding: 12px;">${hash10m}</td>
                            <td style="padding: 12px;">${hash12h}</td>
                            <td style="padding: 12px;">${lastSec}</td>
                            <td style="padding: 12px;"><span class="badge-success">ONLINE</span></td>
                        </tr>
                    `;
                }).join('');
            }
        }
    } catch (e) {
        console.error('Failed to fetch pool details:', e);
    }
}

function renderLogs(logs) {
    const terminal = document.getElementById('terminalFeed');
    if (!terminal) return;

    const isAtBottom = (terminal.scrollHeight - terminal.clientHeight - terminal.scrollTop) < 50;

    terminal.innerHTML = logs.map(line => {
        let lineClass = 'terminal-line';
        if (line.includes('accepted') || line.includes('shares_good')) {
            lineClass += ' accepted';
        } else if (line.includes('new job') || line.includes('use pool')) {
            lineClass += ' job';
        } else if (line.includes('error') || line.includes('FAILED') || line.includes('401')) {
            lineClass += ' error';
        } else if (line.includes('[SYSTEM]')) {
            lineClass += ' system';
        }
        return `<div class="${lineClass}">${escapeHtml(line)}</div>`;
    }).join('');

    if (isAtBottom) {
        terminal.scrollTop = terminal.scrollHeight;
    }
}

function escapeHtml(text) {
    return text
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

function updateTelemetry(data) {
    // Update Wallet Display
    if (data.wallet) {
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
        const tempSlider = document.getElementById('tempSlider');
        const sliderVal = document.getElementById('sliderVal');
        if (tempSlider) tempSlider.value = data.maxTempThreshold;
        if (sliderVal) sliderVal.textContent = `${data.maxTempThreshold}°C`;
    }

    const tempBarPercent = Math.min(Math.max((temp / 100) * 100, 10), 100);
    const tempBar = document.getElementById('tempBar');
    if (tempBar) tempBar.style.width = `${tempBarPercent}%`;

    const badge = document.getElementById('sysStatusBadge');
    if (badge) {
        if (data.isThrottled) {
            if (tempBar) tempBar.style.background = '#ff0844';
            badge.textContent = 'THROTTLED';
            badge.className = 'badge-warning';
        } else {
            if (tempBar) tempBar.style.background = 'linear-gradient(90deg, #00cdac, #ff4e50)';
            badge.textContent = 'Healthy';
            badge.className = 'badge-success';
        }
    }

    // Dynamic Sidebar Chip Status Badge
    const chipStatus = document.getElementById('chipStatusBadge');
    if (chipStatus) {
        if (data.xmrig && data.xmrig.paused) {
            chipStatus.innerHTML = '<span class="status-dot paused"></span> Miner Paused';
        } else if (data.isThrottled) {
            chipStatus.innerHTML = '<span class="status-dot warning"></span> Throttled';
        } else if (data.xmrig && data.xmrig.hashrate?.total?.[0] > 0) {
            chipStatus.innerHTML = '<span class="status-dot online"></span> Active Mining';
        } else {
            chipStatus.innerHTML = '<span class="status-dot offline"></span> Miner Idle / Off';
        }
    }

    // XMRig telemetry & Shares
    currentLiveHashrate = 0;
    if (data.xmrig && data.xmrig.hashrate) {
        currentLiveHashrate = data.xmrig.hashrate.total[0] || 0;
        const avg10m = data.xmrig.hashrate.total[1] || 0;
        document.getElementById('hashrateVal').textContent = `${currentLiveHashrate.toFixed(1)} H/s`;
        document.getElementById('hashrate10m').textContent = `${avg10m.toFixed(1)} H/s`;
        if (data.xmrig.algo) {
            document.getElementById('algoVal').textContent = `Algorithm: ${data.xmrig.algo}`;
        }
        if (data.xmrig.version) {
            document.getElementById('xmrigVerVal').textContent = `v${data.xmrig.version} (ARM64)`;
        }
    } else {
        document.getElementById('hashrateVal').textContent = `Idle / Ready`;
        document.getElementById('hashrate10m').textContent = `0.0 H/s`;
    }

    // Share count telemetry
    if (data.xmrig && (data.xmrig.results || data.xmrig.connection)) {
        const accepted = data.xmrig.results?.shares_good ?? data.xmrig.connection?.accepted ?? 0;
        const total = data.xmrig.results?.shares_total ?? (accepted + (data.xmrig.connection?.rejected ?? 0));
        const rejected = Math.max(total - accepted, 0);

        const accElem = document.getElementById('acceptedSharesVal');
        const rejElem = document.getElementById('rejectedSharesVal');
        if (accElem) accElem.textContent = accepted;
        if (rejElem) rejElem.textContent = rejected;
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
    hashrateData.push(currentLiveHashrate);

    if (hashrateChart) {
        hashrateChart.update('none'); // Efficient no-animation update
    }
}
