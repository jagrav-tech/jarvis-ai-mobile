import { escapeHtml, formatTimeShort } from '../utils.js';

export function mountCommandCentreView(container, app) {
  container.innerHTML = `
    <!-- LEFT: COMPUTER CONTROL -->
    <div class="hud-panel" style="display:flex;flex-direction:column;min-height:0;">
      <div class="panel-header">
        <span class="panel-title">Computer Control (Permission-Gated)</span>
        <div style="display:flex;gap:6px;">
          <button class="btn-hud sm" id="cmd-read-file">Read Approved File</button>
        </div>
      </div>
      <div class="panel-body" style="flex:1;display:flex;flex-direction:column;gap:14px;">
        <div style="font-size:12.5px;color:var(--text-muted);border-left:2px solid var(--warn);padding-left:10px;">
          Security Policy: Unrestricted shell execution and silent file deletion are disabled. Sensitive commands require explicit one-time authorization.
        </div>

        <div class="cmd-grid" id="cmd-grid"></div>

        <div class="hud-panel" style="padding:12px;">
          <div class="mono" style="font-size:11px;color:var(--accent);margin-bottom:8px;">REGISTER CUSTOM APPROVED COMMAND</div>
          <div style="display:grid;grid-template-columns:1fr 120px 1fr;gap:8px;margin-bottom:8px;">
            <input class="hud-input" id="new-cmd-label" placeholder="Label (e.g. Open Docs)" />
            <select class="hud-select" id="new-cmd-type">
              <option value="open_url">Open URL</option>
              <option value="open_app">Launch App</option>
            </select>
            <input class="hud-input" id="new-cmd-target" placeholder="https://... or notepad.exe" />
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <label class="checkbox-row" style="margin:0;"><input type="checkbox" id="new-cmd-confirm" checked /> Require confirmation</label>
            <button class="btn-hud sm primary" id="new-cmd-save">Add Command</button>
          </div>
        </div>

        <div id="file-preview-box" class="hidden hud-panel" style="padding:10px;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
            <span class="mono" style="font-size:11px;color:var(--accent);" id="file-preview-name">FILE</span>
            <button class="btn-hud sm" id="file-analyze-btn">Send to AI Chat</button>
          </div>
          <pre id="file-preview-content" class="selectable" style="max-height:140px;overflow:auto;font-family:var(--font-mono);font-size:11.5px;background:rgba(0,0,0,0.5);padding:8px;"></pre>
        </div>

        <div>
          <div class="mono" style="font-size:10.5px;color:var(--text-muted);margin-bottom:6px;">EXECUTION AUDIT LOG</div>
          <div id="cmd-audit-list" class="feed-list"></div>
        </div>
      </div>
    </div>

    <!-- RIGHT: IRON MAN HELMET HARDWARE BRIDGE -->
    <div class="hud-panel" style="display:flex;flex-direction:column;min-height:0;">
      <div class="panel-header">
        <span class="panel-title">Mark-Series Helmet Bridge</span>
        <span class="status-pill" id="helmet-state-pill">STANDBY</span>
      </div>
      <div class="panel-body" style="flex:1;display:flex;flex-direction:column;gap:14px;">
        <p style="font-size:13px;color:var(--text-secondary);">
          Modular local WebSocket hardware interface (<span class="mono">Protocol v1.0</span>) for integrating a future physical Iron Man helmet (external mic, speaker, Bluetooth relay, micro-OLED HUD, camera, battery/IMU sensors) without modifying J.A.R.V.I.S. core.
        </p>

        <div class="kv-list" id="helmet-kv"></div>

        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="btn-hud primary" id="helmet-toggle-btn">Start Bridge</button>
          <button class="btn-hud" id="helmet-ping-btn">Broadcast Test HUD Alert</button>
        </div>

        <div>
          <div class="mono" style="font-size:10.5px;color:var(--text-muted);margin-bottom:6px;">PROTOCOL CAPABILITIES</div>
          <div class="helmet-cap-grid" id="helmet-caps"></div>
        </div>

        <div>
          <div class="mono" style="font-size:10.5px;color:var(--text-muted);margin-bottom:6px;">CONNECTED HARDWARE UNITS</div>
          <div id="helmet-devices" class="feed-list"></div>
        </div>
      </div>
    </div>
  `;

  let lastReadFile = null;

  container.querySelector('#cmd-read-file').addEventListener('click', async () => {
    try {
      const res = await window.jarvisAPI.control.pickAndReadFile();
      if (res.canceled) return;
      lastReadFile = res.file;
      container.querySelector('#file-preview-box').classList.remove('hidden');
      container.querySelector('#file-preview-name').textContent = `${res.file.name} (${res.file.sizeBytes} bytes${res.file.truncated ? ', truncated' : ''})`;
      container.querySelector('#file-preview-content').textContent = res.file.content;
      renderAudit();
      app.toast(`Read approved file: ${res.file.name}`, 'ok');
    } catch (err) {
      app.toast(err.message, 'err');
    }
  });

  container.querySelector('#file-analyze-btn').addEventListener('click', () => {
    if (!lastReadFile) return;
    const prompt = `Summarize and review this file (${lastReadFile.name}):\n\n\`\`\`\n${lastReadFile.content.slice(0, 6000)}\n\`\`\``;
    app.switchView('chat');
    app.submitUserMessage(prompt);
  });

  container.querySelector('#new-cmd-save').addEventListener('click', async () => {
    const label = container.querySelector('#new-cmd-label').value.trim();
    const type = container.querySelector('#new-cmd-type').value;
    const target = container.querySelector('#new-cmd-target').value.trim();
    const requiresConfirmation = container.querySelector('#new-cmd-confirm').checked;
    try {
      await window.jarvisAPI.control.addCommand({ label, type, target, requiresConfirmation });
      container.querySelector('#new-cmd-label').value = '';
      container.querySelector('#new-cmd-target').value = '';
      app.state.commands = await window.jarvisAPI.control.listCommands();
      renderCommands();
      app.toast(`Command "${label}" registered.`, 'ok');
    } catch (err) {
      app.toast(err.message, 'err');
    }
  });

  container.querySelector('#helmet-toggle-btn').addEventListener('click', async () => {
    const isRunning = app.state.helmetStatus?.running;
    const status = isRunning ? await window.jarvisAPI.helmet.stop() : await window.jarvisAPI.helmet.start();
    app.state.helmetStatus = status;
    renderHelmet();
    app.views.core?.updateStatuses();
    app.toast(status.running ? `Helmet Bridge active on ws://${status.host}:${status.port}` : 'Helmet Bridge stopped.', 'ok');
  });

  container.querySelector('#helmet-ping-btn').addEventListener('click', async () => {
    await window.jarvisAPI.helmet.broadcastHud({
      title: 'STARK HUD CHECK',
      message: 'All telemetry nominal. J.A.R.V.I.S. link verified.',
      severity: 'info',
    });
    app.toast('HUD broadcast dispatched to authenticated helmet units.', 'ok');
  });

  function renderCommands() {
    const grid = container.querySelector('#cmd-grid');
    const cmds = app.state.commands || [];
    grid.innerHTML = cmds
      .map(
        (c) => `
        <div class="cmd-card">
          <div>
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:4px;">
              <span class="cmd-title">${escapeHtml(c.label)}</span>
              ${c.requiresConfirmation ? '<span class="status-pill warn">CONFIRM</span>' : '<span class="status-pill ok">SAFE</span>'}
            </div>
            <div class="cmd-desc">${escapeHtml(c.description || `${c.type}: ${c.target}`)}</div>
          </div>
          <div style="display:flex;gap:6px;justify-content:space-between;align-items:center;">
            <button class="btn-hud sm primary" data-run="${escapeHtml(c.id)}">Execute</button>
            ${!c.builtin ? `<button class="btn-hud sm danger" data-del="${escapeHtml(c.id)}">✕</button>` : `<span class="mono" style="font-size:9.5px;color:var(--text-muted);">${escapeHtml(c.type)}</span>`}
          </div>
        </div>`
      )
      .join('');

    grid.querySelectorAll('button[data-run]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await app.executeCommand(btn.dataset.run);
        renderAudit();
      });
    });
    grid.querySelectorAll('button[data-del]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await window.jarvisAPI.control.deleteCommand(btn.dataset.del);
        app.state.commands = await window.jarvisAPI.control.listCommands();
        renderCommands();
      });
    });
  }

  async function renderAudit() {
    const rows = await window.jarvisAPI.control.auditLog(12);
    const el = container.querySelector('#cmd-audit-list');
    if (!rows.length) {
      el.innerHTML = `<div class="feed-item"><div class="feed-text" style="color:var(--text-muted);">No command history yet.</div></div>`;
      return;
    }
    el.innerHTML = rows
      .map(
        (r) => `
        <div class="feed-item ${r.status === 'executed' ? 'success' : r.status === 'failed' ? 'error' : 'warn'}">
          <div class="feed-meta"><span>${escapeHtml(r.label)} · ${escapeHtml(r.status)}</span><span>${formatTimeShort(r.created_at)}</span></div>
          <div class="feed-text">${escapeHtml(r.detail || '')}</div>
        </div>`
      )
      .join('');
  }

  function renderHelmet() {
    const st = app.state.helmetStatus;
    if (!st) return;
    const pill = container.querySelector('#helmet-state-pill');
    pill.className = `status-pill ${st.connectedCount > 0 ? 'ok' : st.running ? '' : 'warn'}`;
    pill.textContent = st.connectedCount > 0 ? `${st.connectedCount} CONNECTED` : st.running ? 'LISTENING' : 'STOPPED';

    container.querySelector('#helmet-toggle-btn').textContent = st.running ? 'Stop Bridge' : 'Start Bridge';

    container.querySelector('#helmet-kv').innerHTML = [
      ['Endpoint', `ws://${st.host}:${st.port}`],
      ['Protocol Version', `v${st.protocolVersion}`],
      ['Auth Token', st.tokenConfigured ? 'CONFIGURED (Encrypted)' : 'Not set (loopback dev)'],
      ['Connected Units', String(st.connectedCount)],
      ['Last Error', st.lastError || 'None'],
    ]
      .map(([k, v]) => `<div class="kv-row"><span class="kv-label">${escapeHtml(k)}</span><span class="kv-val selectable">${escapeHtml(v)}</span></div>`)
      .join('');

    container.querySelector('#helmet-caps').innerHTML = (st.supportedCapabilities || [])
      .map((cap) => `<span class="status-pill">${escapeHtml(cap)}</span>`)
      .join('');

    const devEl = container.querySelector('#helmet-devices');
    if (!st.devices || st.devices.length === 0) {
      devEl.innerHTML = `<div class="feed-item"><div class="feed-text" style="color:var(--text-muted);">No physical helmet hardware connected. Start the bridge and connect a Helmet Protocol v1.0 client to ws://${escapeHtml(st.host)}:${escapeHtml(st.port)}.</div></div>`;
    } else {
      devEl.innerHTML = st.devices
        .map(
          (d) => `
          <div class="feed-item success">
            <div class="feed-meta"><span>${escapeHtml(d.name)} · fw ${escapeHtml(d.firmware)}</span><span>${formatTimeShort(d.lastHeartbeat)}</span></div>
            <div class="feed-text">${d.telemetry ? escapeHtml(JSON.stringify(d.telemetry)) : 'Heartbeat active'}</div>
          </div>`
        )
        .join('');
    }
  }

  function render() {
    renderCommands();
    renderAudit();
    renderHelmet();
  }

  return { render, renderCommands, renderAudit, renderHelmet };
}
