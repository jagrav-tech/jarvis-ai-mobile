/**
 * Holographic Canvas Gauges & Rolling Telemetry Sparkline Charts
 */

export function drawRadialGauge(canvas, { value = 0, label = '', unit = '%', color = null, na = false }) {
  if (!canvas) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const size = 150;
  if (canvas.width !== size * dpr) {
    canvas.width = size * dpr;
    canvas.height = size * dpr;
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, size, size);

  const cx = size / 2;
  const cy = size / 2;
  const r = 56;
  const styles = getComputedStyle(document.body);
  const accent = color || styles.getPropertyValue('--accent').trim() || '#00e5ff';
  const accentRgb = styles.getPropertyValue('--accent-rgb').trim() || '0, 229, 255';

  const start = Math.PI * 0.78;
  const sweep = Math.PI * 1.44;

  // Background track
  ctx.strokeStyle = `rgba(${accentRgb}, 0.14)`;
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx, cy, r, start, start + sweep);
  ctx.stroke();

  // Value arc
  if (!na) {
    const pct = Math.max(0, Math.min(100, Number(value) || 0)) / 100;
    const strokeCol = pct > 0.88 ? '#ff3b5c' : pct > 0.7 ? '#ffab2e' : accent;
    ctx.strokeStyle = strokeCol;
    ctx.shadowColor = strokeCol;
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(cx, cy, r, start, start + sweep * pct);
    ctx.stroke();
    ctx.shadowBlur = 0;
  }

  // Value text
  ctx.fillStyle = '#e8f6ff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 22px Orbitron, Segoe UI, sans-serif';
  ctx.fillText(na ? 'N/A' : `${Math.round(value)}${unit}`, cx, cy - 2);

  // Label
  ctx.fillStyle = 'rgba(176, 224, 246, 0.7)';
  ctx.font = '600 10.5px "Share Tech Mono", Consolas, monospace';
  ctx.fillText(label.toUpperCase(), cx, cy + 24);
}

export function drawSparkline(canvas, data = [], { max = 100, label = '', unit = '%', stroke = null } = {}) {
  if (!canvas) return;
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(240, rect.width || 420);
  const h = Math.max(120, rect.height || 150);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);

  const styles = getComputedStyle(document.body);
  const accent = stroke || styles.getPropertyValue('--accent').trim() || '#00e5ff';
  const accentRgb = styles.getPropertyValue('--accent-rgb').trim() || '0, 229, 255';
  const pad = { top: 20, right: 12, bottom: 18, left: 36 };
  const iw = w - pad.left - pad.right;
  const ih = h - pad.top - pad.bottom;

  // Grid lines
  ctx.strokeStyle = `rgba(${accentRgb}, 0.12)`;
  ctx.lineWidth = 1;
  ctx.font = '10px "Share Tech Mono", Consolas, monospace';
  ctx.fillStyle = 'rgba(140, 190, 220, 0.55)';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';

  for (let i = 0; i <= 4; i++) {
    const y = pad.top + (ih * i) / 4;
    ctx.beginPath();
    ctx.moveTo(pad.left, y);
    ctx.lineTo(w - pad.right, y);
    ctx.stroke();
    const tickVal = Math.round(max - (max * i) / 4);
    ctx.fillText(`${tickVal}${unit}`, pad.left - 6, y);
  }

  if (data.length < 2) return;

  const stepX = iw / Math.max(1, data.length - 1);
  ctx.beginPath();
  data.forEach((v, i) => {
    const x = pad.left + i * stepX;
    const clamped = Math.max(0, Math.min(max, v));
    const y = pad.top + ih - (clamped / max) * ih;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });

  ctx.strokeStyle = accent;
  ctx.lineWidth = 2;
  ctx.shadowColor = accent;
  ctx.shadowBlur = 8;
  ctx.stroke();
  ctx.shadowBlur = 0;

  // Gradient fill beneath
  ctx.lineTo(pad.left + (data.length - 1) * stepX, pad.top + ih);
  ctx.lineTo(pad.left, pad.top + ih);
  ctx.closePath();
  const grad = ctx.createLinearGradient(0, pad.top, 0, pad.top + ih);
  grad.addColorStop(0, `rgba(${accentRgb}, 0.28)`);
  grad.addColorStop(1, `rgba(${accentRgb}, 0.01)`);
  ctx.fillStyle = grad;
  ctx.fill();

  // Current value tag
  const last = data[data.length - 1];
  ctx.fillStyle = '#e8f6ff';
  ctx.textAlign = 'left';
  ctx.font = '600 11px "Share Tech Mono", Consolas, monospace';
  ctx.fillText(`${label}: ${last.toFixed(1)}${unit}`, pad.left, 10);
}
