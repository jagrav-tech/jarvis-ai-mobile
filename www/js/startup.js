/**
 * Cinematic Stark Industries Startup Initialization Sequence
 */

export async function runStartupSequence({ skip = false, checks = [] } = {}) {
  const overlay = document.getElementById('startup-overlay');
  const logEl = document.getElementById('startup-log');
  const bar = document.getElementById('startup-progress-bar');
  const skipBtn = document.getElementById('btn-skip-startup');

  if (!overlay) return;
  if (skip) {
    overlay.classList.add('fade-out');
    setTimeout(() => overlay.classList.add('hidden'), 50);
    return;
  }

  let aborted = false;
  const finish = () => {
    if (aborted) return;
    aborted = true;
    bar.style.width = '100%';
    overlay.classList.add('fade-out');
    setTimeout(() => overlay.classList.add('hidden'), 720);
  };

  skipBtn?.addEventListener('click', finish, { once: true });

  const defaultChecks = [
    { label: 'STARK CORE KERNEL', status: 'ONLINE', ok: true },
    { label: 'LOCAL SQLITE MEMORY VAULT', status: 'MOUNTED', ok: true },
    { label: 'TELEMETRY SENSORS', status: 'ACTIVE', ok: true },
    { label: 'VOICE & WAKE ENGINE', status: 'STANDBY', ok: true },
    ...checks,
  ];

  logEl.innerHTML = '';
  for (let i = 0; i < defaultChecks.length; i++) {
    if (aborted) return;
    const item = defaultChecks[i];
    const line = document.createElement('div');
    line.className = 'startup-log-line';
    line.innerHTML = `<span>&gt; ${escapeHtml(item.label)}</span><span class="${item.ok ? 'ok' : 'warn'}">[ ${escapeHtml(item.status)} ]</span>`;
    logEl.appendChild(line);
    bar.style.width = `${Math.round(((i + 1) / defaultChecks.length) * 100)}%`;
    await wait(290);
  }

  await wait(520);
  finish();
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function escapeHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}
