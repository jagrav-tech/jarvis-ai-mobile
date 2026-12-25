import { drawRadialGauge, drawSparkline } from '../charts.js';
import { escapeHtml, formatBytes, formatUptime } from '../utils.js';

export function mountSystemMonitorView(container) {
  container.innerHTML = `
    <div class="monitor-gauges">
      <div class="hud-panel gauge-card">
        <canvas id="gauge-cpu"></canvas>
        <div class="gauge-sub" id="sub-cpu">--</div>
      </div>
      <div class="hud-panel gauge-card">
        <canvas id="gauge-ram"></canvas>
        <div class="gauge-sub" id="sub-ram">--</div>
      </div>
      <div class="hud-panel gauge-card">
        <canvas id="gauge-disk"></canvas>
        <div class="gauge-sub" id="sub-disk">--</div>
      </div>
      <div class="hud-panel gauge-card">
        <canvas id="gauge-bat"></canvas>
        <div class="gauge-sub" id="sub-bat">--</div>
      </div>
    </div>

    <div class="monitor-charts">
      <div class="hud-panel">
        <div class="panel-header"><span class="panel-title">CPU Load History (Real-Time)</span></div>
        <div class="panel-body"><canvas class="chart-canvas" id="chart-cpu"></canvas></div>
      </div>
      <div class="hud-panel">
        <div class="panel-header"><span class="panel-title">Memory Usage History (Real-Time)</span></div>
        <div class="panel-body"><canvas class="chart-canvas" id="chart-ram"></canvas></div>
      </div>
    </div>

    <div class="monitor-details">
      <div class="hud-panel">
        <div class="panel-header"><span class="panel-title">Host Diagnostics</span></div>
        <div class="panel-body kv-list" id="mon-host-kv"></div>
      </div>
      <div class="hud-panel">
        <div class="panel-header"><span class="panel-title">Network &amp; Subsystems</span></div>
        <div class="panel-body kv-list" id="mon-net-kv"></div>
      </div>
    </div>
  `;

  const cpuHistory = [];
  const ramHistory = [];

  function update(snap, staticInfo, appState) {
    if (!snap) return;

    cpuHistory.push(snap.cpu.usagePercent);
    ramHistory.push(snap.memory.usagePercent);
    if (cpuHistory.length > 40) cpuHistory.shift();
    if (ramHistory.length > 40) ramHistory.shift();

    drawRadialGauge(container.querySelector('#gauge-cpu'), {
      value: snap.cpu.usagePercent,
      label: 'CPU Load',
    });
    container.querySelector('#sub-cpu').textContent = `${snap.cpu.cores} cores${snap.cpuTempC ? ` · ${snap.cpuTempC}°C` : ''}`;

    drawRadialGauge(container.querySelector('#gauge-ram'), {
      value: snap.memory.usagePercent,
      label: 'RAM Used',
    });
    container.querySelector('#sub-ram').textContent = `${formatBytes(snap.memory.usedBytes)} / ${formatBytes(snap.memory.totalBytes)}`;

    if (snap.disk) {
      drawRadialGauge(container.querySelector('#gauge-disk'), {
        value: snap.disk.usePercent,
        label: `Disk ${snap.disk.mount}`,
      });
      container.querySelector('#sub-disk').textContent = `${formatBytes(snap.disk.usedBytes)} / ${formatBytes(snap.disk.sizeBytes)}`;
    } else {
      drawRadialGauge(container.querySelector('#gauge-disk'), { label: 'Disk', na: true });
      container.querySelector('#sub-disk').textContent = 'Unavailable';
    }

    if (snap.battery?.available) {
      drawRadialGauge(container.querySelector('#gauge-bat'), {
        value: snap.battery.percent,
        label: snap.battery.isCharging ? 'Charging' : 'Battery',
        color: snap.battery.isCharging ? '#00f59b' : null,
      });
      container.querySelector('#sub-bat').textContent = snap.battery.timeRemaining
        ? `~${snap.battery.timeRemaining} min remaining`
        : snap.battery.isCharging
          ? 'AC power connected'
          : 'Discharging';
    } else {
      drawRadialGauge(container.querySelector('#gauge-bat'), { label: 'Battery', na: true });
      container.querySelector('#sub-bat').textContent = 'No battery detected (AC desktop)';
    }

    drawSparkline(container.querySelector('#chart-cpu'), cpuHistory, { label: 'CPU', unit: '%' });
    drawSparkline(container.querySelector('#chart-ram'), ramHistory, { label: 'RAM', unit: '%', stroke: '#2997ff' });

    const hostEl = container.querySelector('#mon-host-kv');
    hostEl.innerHTML = [
      ['Hostname', snap.hostname],
      ['OS', staticInfo?.distro ? `${staticInfo.distro} (${staticInfo.osBuild || ''})` : `${snap.platform} ${staticInfo?.release || ''}`],
      ['CPU Model', snap.cpu.model],
      ['Architecture', staticInfo?.arch || '--'],
      ['Uptime', formatUptime(snap.uptimeSeconds)],
      ['Runtime', `Node ${staticInfo?.nodeVersion || '--'}`],
    ]
      .map(([k, v]) => `<div class="kv-row"><span class="kv-label">${escapeHtml(k)}</span><span class="kv-val selectable">${escapeHtml(v)}</span></div>`)
      .join('');

    const rx = snap.network.speed?.rxSec != null ? `${formatBytes(snap.network.speed.rxSec)}/s` : 'N/A';
    const tx = snap.network.speed?.txSec != null ? `${formatBytes(snap.network.speed.txSec)}/s` : 'N/A';
    const primaryIf = snap.network.interfaces?.[0];

    const netEl = container.querySelector('#mon-net-kv');
    netEl.innerHTML = [
      ['Internet', snap.network.online ? 'ONLINE' : 'OFFLINE'],
      ['Interface', primaryIf ? `${primaryIf.name} (${primaryIf.address})` : 'None'],
      ['Down / Up', `${rx} / ${tx}`],
      ['AI Brain', appState.aiStatus?.connected ? `ONLINE (${appState.config.ai.provider})` : 'OFFLINE / NOT CONFIGURED'],
      ['Microphone', appState.micMode !== 'off' ? appState.micMode.toUpperCase() : 'STANDBY'],
      ['Helmet Bridge', appState.helmetStatus?.running ? `LISTENING :${appState.helmetStatus.port}` : 'DISABLED'],
    ]
      .map(([k, v]) => `<div class="kv-row"><span class="kv-label">${escapeHtml(k)}</span><span class="kv-val selectable">${escapeHtml(v)}</span></div>`)
      .join('');
  }

  return { update };
}
