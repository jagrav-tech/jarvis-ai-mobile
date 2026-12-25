/**
 * J.A.R.V.I.S. Voice, Wake Word, TTS & HUD Sound Engine
 *
 * IMPORTANT (Electron Fix):
 * Stock Electron builds do NOT ship Google Chrome's proprietary Web Speech API
 * key, which causes Chromium to fail continuously with:
 *   ERROR:chunked_data_pipe_upload_data_stream.cc(217) OnSizeReceived failed with Error: -2
 *
 * This engine uses:
 * - MediaRecorder + Web Audio AnalyserNode VU meter + automatic silence detection
 * - Main-process transcription via OpenAI Whisper or Google Gemini Audio (encrypted keys)
 * - Natural Text-to-Speech via SpeechSynthesis with configurable voice, rate, pitch, volume
 * - Subtle synthesized futuristic HUD confirmation/activation tones
 */

export class AudioEngine {
  constructor({ onTranscript, onWake, onStatusChange, onAudioLevel, onError, onSpeakChange }) {
    this.onTranscript = onTranscript;
    this.onWake = onWake;
    this.onStatusChange = onStatusChange;
    this.onAudioLevel = onAudioLevel;
    this.onError = onError;
    this.onSpeakChange = onSpeakChange;

    this.settings = {
      wakeWord: 'Hey JARVIS',
      wakeWordEnabled: true,
      autoSpeak: true,
      ttsVoiceName: '',
      ttsRate: 1.0,
      ttsPitch: 0.92,
      ttsVolume: 0.9,
      interruptOnSpeech: true,
      soundEffects: true,
    };

    this.supported = Boolean(navigator.mediaDevices && window.MediaRecorder);
    this.listeningMode = 'off'; // 'off' | 'command' | 'transcribing'
    this.micStream = null;
    this.audioCtx = null;
    this.analyser = null;
    this.levelTimer = null;
    this.mediaRecorder = null;
    this.recordedChunks = [];
    this.speechDetected = false;
    this.lastLoudAt = 0;
    this.recordStartedAt = 0;
    this.isSpeaking = false;
    this.lastError = null;
    this._cancelOnStop = false;
    this._caps = null;
    this._wakeRec = null;
    this._wakeRunning = false;
  }

  updateSettings(next = {}) {
    const prevWake = this.settings.wakeWordEnabled;
    this.settings = { ...this.settings, ...next };
    if (prevWake && !this.settings.wakeWordEnabled) {
      this.stopWakeWordLoop();
    } else if (!prevWake && this.settings.wakeWordEnabled && this.listeningMode === 'off') {
      this.startWakeWordLoop();
    }
  }

  startWakeWordLoop() {
    if (!this.settings.wakeWordEnabled) return false;
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR || this._wakeRunning) return false;
    if (this.listeningMode === 'command' || this.listeningMode === 'transcribing') return false;

    try {
      const rec = new SR();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = 'en-US';
      this._wakeRec = rec;
      this._wakeRunning = true;

      rec.onresult = (event) => {
        if (this.listeningMode !== 'off' && this.listeningMode !== 'wake') return;
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const res = event.results[i];
          const text = String(res[0]?.transcript || '').trim();
          if (!text) continue;
          const wake = matchWakeWordClient(text, this.settings.wakeWord);
          if (wake.matched) {
            if (this.isSpeaking && this.settings.interruptOnSpeech) {
              this.stopSpeaking();
            }
            if (res.isFinal) {
              this.playTone('wake');
              if (wake.command) {
                this.onWake?.(wake.command, true);
              } else {
                this.stopWakeWordLoop();
                this.onWake?.('', false);
                this.startListening();
              }
            }
            break;
          }
        }
      };

      rec.onerror = (ev) => {
        if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
          this._wakeRunning = false;
          this._wakeRec = null;
        }
      };

      rec.onend = () => {
        const shouldRestart = this._wakeRunning && this.settings.wakeWordEnabled && this.listeningMode === 'off';
        this._wakeRec = null;
        this._wakeRunning = false;
        if (shouldRestart) {
          setTimeout(() => this.startWakeWordLoop(), 350);
        }
      };

      rec.start();
      return true;
    } catch {
      this._wakeRunning = false;
      this._wakeRec = null;
      return false;
    }
  }

  stopWakeWordLoop() {
    this._wakeRunning = false;
    if (this._wakeRec) {
      try {
        this._wakeRec.onend = null;
        this._wakeRec.stop();
      } catch {
        // ignore
      }
      this._wakeRec = null;
    }
  }

  async refreshCapabilities() {
    try {
      this._caps = await window.jarvisAPI.voice.capabilities();
    } catch {
      this._caps = null;
    }
    return this._caps;
  }

  getVoices() {
    if (!window.speechSynthesis) return [];
    return window.speechSynthesis.getVoices().map((v) => ({
      name: v.name,
      lang: v.lang,
      default: v.default,
    }));
  }

  playTone(type = 'ack') {
    if (!this.settings.soundEffects) return;
    try {
      const ctx = this.audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      this.audioCtx = ctx;
      if (ctx.state === 'suspended') ctx.resume();
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);

      if (type === 'wake') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(520, now);
        osc.frequency.exponentialRampToValueAtTime(880, now + 0.14);
        gain.gain.setValueAtTime(0.06, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
        osc.start(now);
        osc.stop(now + 0.23);
      } else if (type === 'send') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(640, now);
        osc.frequency.exponentialRampToValueAtTime(960, now + 0.08);
        gain.gain.setValueAtTime(0.04, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
        osc.start(now);
        osc.stop(now + 0.13);
      } else if (type === 'err') {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(240, now);
        osc.frequency.linearRampToValueAtTime(160, now + 0.18);
        gain.gain.setValueAtTime(0.04, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
        osc.start(now);
        osc.stop(now + 0.22);
      } else {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(740, now);
        gain.gain.setValueAtTime(0.035, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
        osc.start(now);
        osc.stop(now + 0.11);
      }
    } catch {
      // Non-critical SFX
    }
  }

  async startMicAnalyser() {
    if (this.micStream) return true;
    try {
      this.micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const ctx = this.audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      this.audioCtx = ctx;
      if (ctx.state === 'suspended') await ctx.resume();
      const source = ctx.createMediaStreamSource(this.micStream);
      this.analyser = ctx.createAnalyser();
      this.analyser.fftSize = 128;
      source.connect(this.analyser);

      const data = new Uint8Array(this.analyser.frequencyBinCount);
      this.levelTimer = setInterval(() => {
        if (!this.analyser) return;
        this.analyser.getByteFrequencyData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i];
        const norm = Math.min(1, sum / (data.length * 145));
        this.onAudioLevel?.(norm);

        // Simple silence-based auto-stop after user speaks in command mode
        if (this.listeningMode === 'command' && this.mediaRecorder && this.mediaRecorder.state === 'recording') {
          const now = Date.now();
          if (norm > 0.08) {
            this.speechDetected = true;
            this.lastLoudAt = now;
          }
          const elapsed = now - this.recordStartedAt;
          const silenceMs = now - this.lastLoudAt;
          if ((this.speechDetected && silenceMs > 1600) || elapsed > 20_000) {
            this.finishAndTranscribe();
          }
        }
      }, 45);
      return true;
    } catch (err) {
      this.onError?.(
        `Microphone access denied or unavailable (${err.message}). Enable microphone permission in Windows Settings → Privacy → Microphone.`
      );
      return false;
    }
  }

  stopMicAnalyser() {
    if (this.levelTimer) {
      clearInterval(this.levelTimer);
      this.levelTimer = null;
    }
    if (this.micStream) {
      this.micStream.getTracks().forEach((t) => t.stop());
      this.micStream = null;
    }
    this.analyser = null;
    this.onAudioLevel?.(0);
  }

  async startListening() {
    this.stopWakeWordLoop();
    const caps = await this.refreshCapabilities();
    if (!caps?.sttAvailable) {
      this.onError?.(
        'Voice transcription needs a Gemini, Groq, OpenAI, or Sarvam API key in Settings → API Keys.'
      );
      return false;
    }

    // Zero-key Web Speech fallback when no cloud STT key is configured
    if (caps.activeStt === 'webspeech') {
      const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SR) {
        this.onError?.('Speech recognition unavailable on this device.');
        return false;
      }
      this.playTone('wake');
      this.listeningMode = 'command';
      this.onStatusChange?.({ mode: 'command', active: true, supported: true, sttProvider: 'webspeech', error: null });
      try {
        const rec = new SR();
        rec.continuous = false;
        rec.interimResults = true;
        rec.lang = 'en-US';
        rec.onresult = (ev) => {
          const last = ev.results[ev.results.length - 1];
          const text = String(last[0]?.transcript || '').trim();
          if (text) this.onTranscript?.(text, last.isFinal);
        };
        rec.onerror = (ev) => {
          this.listeningMode = 'off';
          this.onStatusChange?.({ mode: 'off', active: false, supported: true, error: ev.error });
          this.onError?.(`Voice recognition error: ${ev.error}`);
        };
        rec.onend = () => {
          this.listeningMode = 'off';
          this.onStatusChange?.({ mode: 'off', active: false, supported: true, error: null });
          if (this.settings.wakeWordEnabled) this.startWakeWordLoop();
        };
        rec.start();
        return true;
      } catch (err) {
        this.listeningMode = 'off';
        this.onStatusChange?.({ mode: 'off', active: false, supported: true, error: err.message });
        return false;
      }
    }

    if (!this.supported) {
      this.onError?.('Microphone recording API (MediaRecorder) is unavailable in this runtime.');
      return false;
    }

    const okMic = await this.startMicAnalyser();
    if (!okMic) return false;

    this.playTone('wake');
    this._cancelOnStop = false;
    this.recordedChunks = [];
    this.speechDetected = false;
    this.recordStartedAt = Date.now();
    this.lastLoudAt = this.recordStartedAt;
    this.listeningMode = 'command';
    this.lastError = null;

    const preferredTypes = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus'];
    const mimeType = preferredTypes.find((t) => window.MediaRecorder.isTypeSupported?.(t)) || '';

    try {
      const mr = mimeType
        ? new MediaRecorder(this.micStream, { mimeType })
        : new MediaRecorder(this.micStream);

      mr.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) this.recordedChunks.push(ev.data);
      };

      mr.onstop = async () => {
        const shouldCancel = this._cancelOnStop;
        const chunks = this.recordedChunks;
        const actualMime = mr.mimeType || mimeType || 'audio/webm';
        this.recordedChunks = [];
        this.mediaRecorder = null;
        this.stopMicAnalyser();

        if (shouldCancel || chunks.length === 0) {
          this.listeningMode = 'off';
          this.onStatusChange?.({ mode: 'off', active: false, supported: true, error: null });
          return;
        }

        this.listeningMode = 'transcribing';
        this.onStatusChange?.({ mode: 'transcribing', active: false, supported: true, error: null });

        try {
          const blob = new Blob(chunks, { type: actualMime });
          const base64 = await blobToBase64(blob);
          const result = await window.jarvisAPI.voice.transcribe({
            audioBase64: base64,
            mimeType: actualMime,
          });
          this.listeningMode = 'off';
          this.onStatusChange?.({ mode: 'off', active: false, supported: true, error: null });

          const transcript = String(result?.text || '').trim();
          if (!transcript) {
            this.onError?.('No clear speech detected. Click the mic and try again.');
            return;
          }

          if (this.settings.wakeWordEnabled) {
            const wake = matchWakeWordClient(transcript, this.settings.wakeWord);
            if (wake.matched && wake.command) {
              this.onWake?.(wake.command, true);
              return;
            }
          }
          this.onTranscript?.(transcript, true);
        } catch (err) {
          this.lastError = err.message;
          this.listeningMode = 'off';
          this.onStatusChange?.({ mode: 'off', active: false, supported: true, error: err.message });
          this.onError?.(err.message);
        }
      };

      this.mediaRecorder = mr;
      mr.start(250);
      this.onStatusChange?.({
        mode: 'command',
        active: true,
        supported: true,
        sttProvider: caps.activeStt,
        error: null,
      });
      return true;
    } catch (err) {
      this.stopMicAnalyser();
      this.listeningMode = 'off';
      this.onError?.(`Unable to start audio recorder: ${err.message}`);
      return false;
    }
  }

  finishAndTranscribe() {
    this._cancelOnStop = false;
    if (this.mediaRecorder && this.mediaRecorder.state === 'recording') {
      try {
        this.mediaRecorder.stop();
      } catch {
        this.stopListening();
      }
    } else {
      this.stopListening();
    }
  }

  stopListening() {
    this._cancelOnStop = true;
    this.listeningMode = 'off';
    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      try {
        this.mediaRecorder.stop();
      } catch {
        // ignore
      }
    }
    this.mediaRecorder = null;
    this.recordedChunks = [];
    this.stopMicAnalyser();
    this.onStatusChange?.({
      mode: 'off',
      active: false,
      supported: this.supported,
      error: this.lastError,
    });
  }

  speak(text, { force = false } = {}) {
    if (!window.speechSynthesis) return;
    if (!force && !this.settings.autoSpeak) return;

    const clean = stripMarkdownForSpeech(text);
    if (!clean) return;

    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(clean);
    utter.rate = Math.max(0.6, Math.min(1.6, Number(this.settings.ttsRate || 1.0)));
    utter.pitch = Math.max(0.5, Math.min(1.5, Number(this.settings.ttsPitch || 0.92)));
    utter.volume = Math.max(0, Math.min(1, Number(this.settings.ttsVolume ?? 0.9)));

    const voices = window.speechSynthesis.getVoices();
    if (this.settings.ttsVoiceName) {
      const selected = voices.find((v) => v.name === this.settings.ttsVoiceName);
      if (selected) utter.voice = selected;
    } else {
      const preferred =
        voices.find((v) => /en-GB/i.test(v.lang) && /george|daniel|ryan|libby|sonia/i.test(v.name)) ||
        voices.find((v) => /en-GB/i.test(v.lang)) ||
        voices.find((v) => /^en/i.test(v.lang));
      if (preferred) utter.voice = preferred;
    }

    utter.onstart = () => {
      this.isSpeaking = true;
      this.onSpeakChange?.(true);
    };
    utter.onend = () => {
      this.isSpeaking = false;
      this.onSpeakChange?.(false);
    };
    utter.onerror = () => {
      this.isSpeaking = false;
      this.onSpeakChange?.(false);
    };

    window.speechSynthesis.speak(utter);
  }

  stopSpeaking() {
    if (window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
    if (this.isSpeaking) {
      this.isSpeaking = false;
      this.onSpeakChange?.(false);
    }
  }
}

export function matchWakeWordClient(transcript, wakeWord = 'Hey JARVIS') {
  const raw = String(transcript || '').trim();
  if (!raw) return { matched: false, command: '' };
  const normalized = wakeWord.toLowerCase().replace(/[^a-z0-9\s]/g, '').trim();
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = normalized
    .split(/\s+/)
    .map((tok) => {
      if (tok === 'jarvis') return '(?:jarvis|j\\.a\\.r\\.v\\.i\\.s\\.?|jarves|javis|garvis)';
      if (tok === 'hey') return '(?:hey|ok|okay|hi)';
      return esc(tok);
    })
    .join('[\\s,]+');
  const match = raw.match(new RegExp(`\\b${pattern}\\b[,:\\s]*([\\s\\S]*)$`, 'i'));
  if (!match) return { matched: false, command: '' };
  return { matched: true, command: (match[1] || '').trim() };
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const str = String(reader.result || '');
      const idx = str.indexOf(',');
      resolve(idx >= 0 ? str.slice(idx + 1) : '');
    };
    reader.onerror = () => reject(new Error('Failed to encode audio buffer.'));
    reader.readAsDataURL(blob);
  });
}

function stripMarkdownForSpeech(md) {
  return String(md || '')
    .replace(/```[\s\S]*?```/g, ' code block omitted. ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[*_`#>~]+/g, '')
    .replace(/https?:\/\/\S+/g, 'link')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 900);
}
