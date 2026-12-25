import { escapeHtml, formatBytes, formatTimeShort } from '../utils.js';

export function mountMainCoreView(container, app) {
  container.innerHTML = `
    <!-- LEFT TELEMETRY RAIL -->
    <aside class="rail-col">
      <div class="hud-panel clock-box">
        <div class="clock-time" id="hud-clock">--:--:--</div>
        <div class="clock-date" id="hud-date">INITIALIZING</div>
      </div>

      <div class="hud-panel" style="flex:0 0 auto;">
        <div class="panel-header"><span class="panel-title">System Status</span></div>
        <div class="panel-body kv-list">
          <div class="kv-row"><span class="kv-label">System</span><span class="kv-val" id="rail-sys-status">ONLINE</span></div>
          <div class="kv-row"><span class="kv-label">AI Core</span><span class="kv-val" id="rail-ai-status">STANDBY</span></div>
          <div class="kv-row"><span class="kv-label">Provider</span><span class="kv-val" id="rail-ai-provider">--</span></div>
          <div class="kv-row"><span class="kv-label">Microphone</span><span class="kv-val" id="rail-mic-status">IDLE</span></div>
          <div class="kv-row"><span class="kv-label">Wake Word</span><span class="kv-val" id="rail-wake-status">STANDBY</span></div>
          <div class="kv-row"><span class="kv-label">Internet</span><span class="kv-val" id="rail-net-status">--</span></div>
          <div class="kv-row"><span class="kv-label">Helmet Link</span><span class="kv-val" id="rail-helmet-status">OFFLINE</span></div>
        </div>
      </div>

      <div class="hud-panel" style="flex:1;min-height:0;display:flex;flex-direction:column;">
        <div class="panel-header"><span class="panel-title">Live Telemetry</span></div>
        <div class="panel-body" style="display:flex;flex-direction:column;gap:12px;">
          <div class="mini-meter">
            <div class="mini-meter-head"><span>CPU LOAD</span><span id="rail-cpu-val">--%</span></div>
            <div class="mini-bar"><div class="mini-bar-fill" id="rail-cpu-bar"></div></div>
          </div>
          <div class="mini-meter">
            <div class="mini-meter-head"><span>MEMORY</span><span id="rail-ram-val">--%</span></div>
            <div class="mini-bar"><div class="mini-bar-fill" id="rail-ram-bar"></div></div>
          </div>
          <div class="mini-meter" id="rail-bat-wrap">
            <div class="mini-meter-head"><span>POWER / BATTERY</span><span id="rail-bat-val">N/A</span></div>
            <div class="mini-bar"><div class="mini-bar-fill" id="rail-bat-bar"></div></div>
          </div>
          <div style="margin-top:auto;display:flex;justify-content:space-between;font-family:var(--font-mono);font-size:10px;color:var(--text-muted);">
            <span id="rail-ram-detail">-- / --</span>
            <span id="rail-mem-count">0 memories</span>
          </div>
        </div>
      </div>
    </aside>

    <!-- CENTRAL JARVIS CORE -->
    <section class="core-stage">
      <div class="core-hud-banner">
        <span>MARK-VII HUD</span>
        <span class="core-state-badge" id="core-state-badge">IDLE</span>
        <span id="core-model-tag">--</span>
      </div>

      <div class="core-canvas-wrap">
        <canvas id="jarvis-core-canvas" title="Click core to toggle microphone listening"></canvas>
      </div>

      <div class="core-live-caption">
        <div class="caption-role" id="caption-role">J.A.R.V.I.S. STANDBY</div>
        <div class="caption-text selectable" id="caption-text">Systems initialized. Click the core, press the microphone, or type a command below.</div>
      </div>

      <div class="quick-chips">
        <button class="quick-chip" data-prompt="Give me a concise status briefing of my system and capabilities.">System Briefing</button>
        <button class="quick-chip" data-cmd="sys.report">Live Hardware Report</button>
        <button class="quick-chip" data-nav="vision">Analyze Screen</button>
        <button class="quick-chip" data-nav="internet">Web Radar</button>
        <button class="quick-chip" data-nav="settings">Configure AI Key</button>
      </div>
    </section>

    <!-- RIGHT ACTIVITY RAIL -->
    <aside class="rail-col">
      <div class="hud-panel" style="flex:0.9;min-height:0;display:flex;flex-direction:column;">
        <div class="panel-header">
          <span class="panel-title">Recent Conversations</span>
          <button class="btn-hud sm" id="rail-open-chat">Open</button>
        </div>
        <div class="panel-body feed-list" id="rail-conversations" style="flex:1;"></div>
      </div>

      <div class="hud-panel" style="flex:1.1;min-height:0;display:flex;flex-direction:column;">
        <div class="panel-header">
          <span class="panel-title">Activity &amp; Alerts</span>
          <button class="btn-hud sm" id="rail-clear-logs">Clear</button>
        </div>
        <div class="panel-body feed-list" id="rail-activity" style="flex:1;"></div>
      </div>
    </aside>
  `;

  container.querySelector('#jarvis-core-canvas').addEventListener('click', () => {
    app.toggleMic();
  });
  container.querySelector('#rail-open-chat').addEventListener('click', () => app.switchView('chat'));
  container.querySelector('#rail-clear-logs').addEventListener('click', async () => {
    await window.jarvisAPI.logs.clear();
    app.state.logs = [];
    updateActivity();
  });

  container.querySelectorAll('.quick-chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.dataset.prompt) app.submitUserMessage(btn.dataset.prompt);
      else if (btn.dataset.cmd) app.executeCommand(btn.dataset.cmd);
      else if (btn.dataset.nav) app.switchView(btn.dataset.nav);
    });
  });

  function updateClock() {
    const now = new Date();
    const tEl = container.querySelector('#hud-clock');
    const dEl = container.querySelector('#hud-date');
    if (tEl) tEl.textContent = now.toLocaleTimeString('en-US', { hour12: false });
    if (dEl)
      dEl.textContent = now.toLocaleDateString('en-US', {
        weekday: 'short',
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      });
  }
  updateClock();
  setInterval(updateClock, 1000);

  function updateTelemetry(snap) {
    if (!snap) return;
    const set = (id, text) => {
      const el = container.querySelector(id);
      if (el) el.textContent = text;
    };
    const setBar = (id, pct) => {
      const el = container.querySelector(id);
      if (el) el.style.width = `${Math.max(0, Math.min(100, pct))}%`;
    };

    set('#rail-cpu-val', `${snap.cpu.usagePercent.toFixed(1)}%`);
    setBar('#rail-cpu-bar', snap.cpu.usagePercent);
    set('#rail-ram-val', `${snap.memory.usagePercent.toFixed(1)}%`);
    setBar('#rail-ram-bar', snap.memory.usagePercent);
    set('#rail-ram-detail', `${formatBytes(snap.memory.usedBytes)} / ${formatBytes(snap.memory.totalBytes)}`);

    if (snap.battery?.available) {
      set('#rail-bat-val', `${snap.battery.percent}%${snap.battery.isCharging ? ' CHG' : ''}`);
      setBar('#rail-bat-bar', snap.battery.percent);
    } else {
      set('#rail-bat-val', 'AC / N/A');
      setBar('#rail-bat-bar', 100);
    }

    const netEl = container.querySelector('#rail-net-status');
    if (netEl) {
      netEl.textContent = snap.network.online ? 'ONLINE' : 'OFFLINE';
      netEl.style.color = snap.network.online ? 'var(--online)' : 'var(--danger)';
    }
    set('#rail-sys-status', snap.network.online ? 'ONLINE' : 'LOCAL ONLY');
  }

  function updateStatuses() {
    const ai = app.state.aiStatus;
    const aiEl = container.querySelector('#rail-ai-status');
    if (aiEl) {
      aiEl.textContent = ai?.connected ? 'CONNECTED' : ai?.configured === false ? 'NO API KEY' : 'OFFLINE';
      aiEl.style.color = ai?.connected ? 'var(--online)' : ai?.configured === false ? 'var(--warn)' : 'var(--danger)';
    }
    const prov = app.state.config?.ai?.provider || '--';
    const model = app.state.config?.ai?.model || '--';
    container.querySelector('#rail-ai-provider').textContent = prov.toUpperCase();
    container.querySelector('#core-model-tag').textContent = `${prov.toUpperCase()} / ${model}`;

    const micEl = container.querySelector('#rail-mic-status');
    if (micEl) {
      micEl.textContent =
        app.state.micMode === 'command'
          ? 'RECORDING'
          : app.state.micMode === 'transcribing'
            ? 'TRANSCRIBING'
            : app.state.micMode === 'wake'
              ? 'ARMED'
              : 'IDLE';
      micEl.style.color =
        app.state.micMode === 'command'
          ? 'var(--online)'
          : app.state.micMode === 'transcribing'
            ? 'var(--warn)'
            : app.state.micMode === 'wake'
              ? 'var(--accent)'
              : 'var(--text-muted)';
    }

    const wakeEl = container.querySelector('#rail-wake-status');
    if (wakeEl) {
      const enabled = app.state.config?.voice?.wakeWordEnabled;
      wakeEl.textContent = enabled ? `"${app.state.config.voice.wakeWord}"` : 'DISABLED';
    }

    const hStatus = app.state.helmetStatus;
    const hEl = container.querySelector('#rail-helmet-status');
    if (hEl) {
      if (hStatus?.connectedCount > 0) {
        hEl.textContent = `${hStatus.connectedCount} LINKED`;
        hEl.style.color = 'var(--online)';
      } else if (hStatus?.running) {
        hEl.textContent = 'LISTENING';
        hEl.style.color = 'var(--accent)';
      } else {
        hEl.textContent = 'STANDBY';
        hEl.style.color = 'var(--text-muted)';
      }
    }

    const memEl = container.querySelector('#rail-mem-count');
    if (memEl) {
      memEl.textContent = `${app.state.memoryStats?.memories ?? 0} memories`;
    }
  }

  function updateConversations() {
    const list = container.querySelector('#rail-conversations');
    if (!list) return;
    const convs = app.state.conversations || [];
    if (convs.length === 0) {
      list.innerHTML = `<div class="feed-item"><div class="feed-text" style="color:var(--text-muted);">No conversations recorded yet.</div></div>`;
      return;
    }
    list.innerHTML = convs
      .slice(0, 8)
      .map(
        (c) => `
        <div class="feed-item clickable" data-conv-id="${escapeHtml(c.id)}">
          <div class="feed-meta"><span>${c.message_count || 0} msgs</span><span>${formatTimeShort(c.updated_at)}</span></div>
          <div class="feed-text">${escapeHtml(c.title)}</div>
        </div>`
      )
      .join('');
    list.querySelectorAll('.feed-item.clickable').forEach((el) => {
      el.addEventListener('click', () => {
        app.openConversation(el.dataset.convId);
      });
    });
  }

  function updateActivity() {
    const list = container.querySelector('#rail-activity');
    if (!list) return;
    const logs = app.state.logs || [];
    if (logs.length === 0) {
      list.innerHTML = `<div class="feed-item"><div class="feed-text" style="color:var(--text-muted);">Activity buffer empty.</div></div>`;
      return;
    }
    list.innerHTML = logs
      .slice(0, 16)
      .map(
        (l) => `
        <div class="feed-item ${escapeHtml(l.level)}">
          <div class="feed-meta"><span>${escapeHtml(l.subsystem)}</span><span>${formatTimeShort(l.timestamp)}</span></div>
          <div class="feed-text">${escapeHtml(l.message)}</div>
        </div>`
      )
      .join('');
  }

  function setCaption(role, text) {
    const r = container.querySelector('#caption-role');
    const t = container.querySelector('#caption-text');
    if (r) r.textContent = role;
    if (t) t.textContent = text;
  }

  function setStateBadge(stateName) {
    const badge = container.querySelector('#core-state-badge');
    if (!badge) return;
    badge.className = `core-state-badge ${stateName}`;
    badge.textContent = String(stateName || 'idle').replace(/_/g, ' ').toUpperCase();
  }

  return {
    updateTelemetry,
    updateStatuses,
    updateConversations,
    updateActivity,
    setCaption,
    setStateBadge,
  };
}
