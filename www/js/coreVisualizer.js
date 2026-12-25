/**
 * J.A.R.V.I.S. Holographic Arc Reactor Core Visualizer (Canvas 2D)
 *
 * Features:
 * - Multiple counter-rotating holographic rings with segmented arcs & degree ticks
 * - Animated radar scanner cone (prominent in SEARCHING / LISTENING)
 * - Sound-reactive circular waveform ring driven by real microphone / TTS energy
 * - Radiating energy pulse rings on state transitions
 * - Ambient orbital Stark data particles
 * - Distinct animations for every assistant state
 */

export class CoreVisualizer {
  constructor(canvas, streamCanvas = null) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.streamCanvas = streamCanvas;
    this.streamCtx = streamCanvas ? streamCanvas.getContext('2d') : null;

    this.state = 'idle';
    this.audioLevel = 0;
    this.smoothLevel = 0;
    this.reducedMotion = false;
    this.time = 0;
    this.rafId = null;
    this.lastTs = 0;
    this.pulses = [];
    this.particles = [];
    this.streams = [];
    this.accentRgb = '0, 229, 255';
    this.accent2Rgb = '41, 151, 255';

    this._initParticles();
    this._initStreams();
    this.resize();
    this._bindResize = () => this.resize();
    window.addEventListener('resize', this._bindResize);
  }

  _initParticles() {
    this.particles = [];
    for (let i = 0; i < 64; i++) {
      this.particles.push({
        angle: Math.random() * Math.PI * 2,
        radiusFactor: 0.25 + Math.random() * 0.72,
        speed: (Math.random() - 0.5) * 0.35,
        size: 0.8 + Math.random() * 1.9,
        alpha: 0.2 + Math.random() * 0.65,
      });
    }
  }

  _initStreams() {
    this.streams = [];
    for (let i = 0; i < 26; i++) {
      this.streams.push({
        x: Math.random(),
        y: Math.random(),
        speed: 0.04 + Math.random() * 0.12,
        len: 40 + Math.random() * 120,
        alpha: 0.05 + Math.random() * 0.14,
      });
    }
  }

  refreshThemeColors() {
    const styles = getComputedStyle(document.body);
    this.accentRgb = styles.getPropertyValue('--accent-rgb').trim() || '0, 229, 255';
    this.accent2Rgb = styles.getPropertyValue('--accent-2-rgb').trim() || '41, 151, 255';
  }

  setState(newState) {
    if (this.state !== newState) {
      this.state = newState;
      this.triggerPulse();
    }
  }

  setAudioLevel(level) {
    this.audioLevel = Math.max(0, Math.min(1, level || 0));
  }

  setReducedMotion(flag) {
    this.reducedMotion = Boolean(flag);
  }

  triggerPulse() {
    this.pulses.push({ radius: 0.12, alpha: 0.85 });
    if (this.pulses.length > 6) this.pulses.shift();
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (this.canvas) {
      const rect = this.canvas.getBoundingClientRect();
      const w = Math.max(260, rect.width || 460);
      const h = Math.max(260, rect.height || 460);
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.w = w;
      this.h = h;
    }
    if (this.streamCanvas) {
      const sw = window.innerWidth;
      const sh = window.innerHeight;
      this.streamCanvas.width = Math.round(sw * dpr);
      this.streamCanvas.height = Math.round(sh * dpr);
      this.streamCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.sw = sw;
      this.sh = sh;
    }
  }

  start() {
    if (this.rafId) return;
    this.refreshThemeColors();
    this.lastTs = performance.now();
    const tick = (ts) => {
      const dt = Math.min(0.05, (ts - this.lastTs) / 1000);
      this.lastTs = ts;
      this.time += dt * (this.reducedMotion ? 0.25 : 1);
      this.smoothLevel += (this.audioLevel - this.smoothLevel) * 0.22;
      this._renderCore(dt);
      this._renderStreams(dt);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  stop() {
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.rafId = null;
    window.removeEventListener('resize', this._bindResize);
  }

  _getStatePalette() {
    switch (this.state) {
      case 'listening':
      case 'wake_detected':
        return { rgb: '0, 245, 155', speed: 1.45, radar: true, waveGain: 1.4 };
      case 'thinking':
      case 'vision_analysis':
        return { rgb: '255, 171, 46', speed: 2.3, radar: true, waveGain: 0.7 };
      case 'searching':
        return { rgb: '80, 210, 255', speed: 1.9, radar: true, waveGain: 0.85 };
      case 'speaking':
        return { rgb: this.accentRgb, speed: 1.35, radar: false, waveGain: 1.65 };
      case 'executing':
        return { rgb: '255, 196, 60', speed: 2.8, radar: true, waveGain: 1.1 };
      case 'error':
      case 'offline':
        return { rgb: '255, 59, 92', speed: 0.45, radar: false, waveGain: 0.2 };
      default:
        return { rgb: this.accentRgb, speed: 0.85, radar: false, waveGain: 0.45 };
    }
  }

  _renderCore(dt) {
    const ctx = this.ctx;
    const w = this.w;
    const h = this.h;
    const cx = w / 2;
    const cy = h / 2;
    const R = Math.min(w, h) * 0.44;
    const pal = this._getStatePalette();
    const t = this.time * pal.speed;

    ctx.clearRect(0, 0, w, h);

    // Ambient radial energy halo
    const halo = ctx.createRadialGradient(cx, cy, R * 0.05, cx, cy, R * 1.18);
    halo.addColorStop(0, `rgba(${pal.rgb}, ${0.22 + this.smoothLevel * 0.22})`);
    halo.addColorStop(0.45, `rgba(${this.accent2Rgb}, 0.09)`);
    halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cx, cy, R * 1.18, 0, Math.PI * 2);
    ctx.fill();

    // Expanding energy pulse waves
    for (let i = this.pulses.length - 1; i >= 0; i--) {
      const p = this.pulses[i];
      p.radius += dt * 0.65;
      p.alpha -= dt * 0.62;
      if (p.alpha <= 0) {
        this.pulses.splice(i, 1);
        continue;
      }
      ctx.strokeStyle = `rgba(${pal.rgb}, ${p.alpha * 0.65})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, R * p.radius * 1.4, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Ring 1: Outer crosshair compass & degree ticks
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(t * 0.08);
    ctx.strokeStyle = `rgba(${pal.rgb}, 0.22)`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * Math.PI * 2;
      const major = i % 6 === 0;
      const r1 = R - (major ? 12 : 5);
      const r2 = R + (major ? 3 : 0);
      ctx.strokeStyle = `rgba(${pal.rgb}, ${major ? 0.65 : 0.22})`;
      ctx.lineWidth = major ? 1.6 : 1;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r1, Math.sin(a) * r1);
      ctx.lineTo(Math.cos(a) * r2, Math.sin(a) * r2);
      ctx.stroke();
    }
    ctx.restore();

    // Radar sweep cone when listening/searching/thinking
    if (pal.radar || !this.reducedMotion) {
      const sweepSpeed = pal.radar ? 1.9 : 0.35;
      const sweepAlpha = pal.radar ? 0.24 : 0.055;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(this.time * sweepSpeed);
      const grad = ctx.createConicGradient(0, 0, 0);
      grad.addColorStop(0, `rgba(${pal.rgb}, ${sweepAlpha})`);
      grad.addColorStop(0.16, `rgba(${pal.rgb}, 0)`);
      grad.addColorStop(1, `rgba(${pal.rgb}, 0)`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, R * 0.96, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Ring 2: Counter-rotating heavy segmented holographic arcs
    this._drawArcSegments(cx, cy, R * 0.87, t * -0.35, 3, 0.72, 5, `rgba(${pal.rgb}, 0.55)`);
    this._drawArcSegments(cx, cy, R * 0.81, t * 0.52, 6, 0.34, 2, `rgba(${this.accent2Rgb}, 0.65)`);

    // Ring 3: Dashed orbital telemetry track
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(t * -0.22);
    ctx.setLineDash([4, 9]);
    ctx.strokeStyle = `rgba(${pal.rgb}, 0.42)`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, R * 0.72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // Ring 4: Circular Sound-Reactive Waveform Visualizer
    const bars = 96;
    const baseWaveR = R * 0.57;
    const simulatedSpeak =
      this.state === 'speaking'
        ? 0.28 + Math.abs(Math.sin(this.time * 9.5)) * 0.45 * (0.5 + 0.5 * Math.sin(this.time * 3.1))
        : 0;
    const energy = Math.max(this.smoothLevel, simulatedSpeak);

    ctx.save();
    ctx.translate(cx, cy);
    for (let i = 0; i < bars; i++) {
      const a = (i / bars) * Math.PI * 2 - Math.PI / 2;
      const harmonic =
        Math.sin(i * 0.45 + this.time * 5.2) * 0.45 +
        Math.cos(i * 0.9 - this.time * 3.7) * 0.35 +
        0.2;
      const idleBreath = 3 + Math.abs(harmonic) * 6;
      const reactive = energy * pal.waveGain * (14 + Math.abs(harmonic) * 32);
      const len = idleBreath + reactive;
      const inner = baseWaveR;
      const outer = baseWaveR + len;
      ctx.strokeStyle = `rgba(${pal.rgb}, ${0.32 + Math.min(0.65, energy * 0.9)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
      ctx.lineTo(Math.cos(a) * outer, Math.sin(a) * outer);
      ctx.stroke();
    }
    ctx.restore();

    // Ring 5: Inner precision turbine arcs
    this._drawArcSegments(cx, cy, R * 0.48, t * 0.95, 4, 0.55, 3, `rgba(${pal.rgb}, 0.8)`);
    this._drawArcSegments(cx, cy, R * 0.40, t * -1.15, 3, 0.82, 2, `rgba(255, 255, 255, 0.48)`);

    // Ambient orbital particles
    for (const pt of this.particles) {
      pt.angle += pt.speed * dt * (0.6 + pal.speed * 0.5);
      const px = cx + Math.cos(pt.angle) * R * pt.radiusFactor;
      const py = cy + Math.sin(pt.angle) * R * pt.radiusFactor;
      ctx.fillStyle = `rgba(${pal.rgb}, ${pt.alpha * (0.55 + energy * 0.45)})`;
      ctx.beginPath();
      ctx.arc(px, py, pt.size, 0, Math.PI * 2);
      ctx.fill();
    }

    // Center Arc Reactor Core Nucleus
    const pulse = 1 + Math.sin(this.time * (this.state === 'thinking' ? 7 : 2.6)) * 0.06 + energy * 0.16;
    const coreR = R * 0.25 * pulse;

    const coreGrad = ctx.createRadialGradient(cx, cy, coreR * 0.05, cx, cy, coreR * 1.45);
    coreGrad.addColorStop(0, 'rgba(255, 255, 255, 0.98)');
    coreGrad.addColorStop(0.28, `rgba(${pal.rgb}, 0.92)`);
    coreGrad.addColorStop(0.62, `rgba(${this.accent2Rgb}, 0.38)`);
    coreGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = coreGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, coreR * 1.45, 0, Math.PI * 2);
    ctx.fill();

    // Inner hexagonal Stark reticle
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(t * -0.4);
    ctx.strokeStyle = `rgba(255, 255, 255, 0.65)`;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const x = Math.cos(a) * R * 0.16 * pulse;
      const y = Math.sin(a) * R * 0.16 * pulse;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.restore();

    // Micro center label
    ctx.save();
    ctx.font = `600 ${Math.max(10, Math.round(R * 0.072))}px Orbitron, Segoe UI, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(2, 10, 20, 0.85)';
    ctx.fillText('J.A.R.V.I.S', cx, cy + 1);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
    ctx.fillText('J.A.R.V.I.S', cx, cy);
    ctx.restore();
  }

  _drawArcSegments(cx, cy, radius, rotation, count, spanFactor, lineWidth, color) {
    const ctx = this.ctx;
    const step = (Math.PI * 2) / count;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rotation);
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.lineCap = 'butt';
    for (let i = 0; i < count; i++) {
      const start = i * step;
      const end = start + step * spanFactor;
      ctx.beginPath();
      ctx.arc(0, 0, radius, start, end);
      ctx.stroke();
    }
    ctx.restore();
  }

  _renderStreams(dt) {
    if (!this.streamCtx || this.reducedMotion) return;
    const ctx = this.streamCtx;
    ctx.clearRect(0, 0, this.sw, this.sh);
    ctx.lineWidth = 1;
    for (const s of this.streams) {
      s.y += s.speed * dt;
      if (s.y > 1.2) {
        s.y = -0.2;
        s.x = Math.random();
      }
      const px = s.x * this.sw;
      const py = s.y * this.sh;
      const grad = ctx.createLinearGradient(px, py - s.len, px, py);
      grad.addColorStop(0, `rgba(${this.accentRgb}, 0)`);
      grad.addColorStop(1, `rgba(${this.accentRgb}, ${s.alpha})`);
      ctx.strokeStyle = grad;
      ctx.beginPath();
      ctx.moveTo(px, py - s.len);
      ctx.lineTo(px, py);
      ctx.stroke();
    }
  }
}
