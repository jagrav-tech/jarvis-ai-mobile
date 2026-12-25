/**
 * J.A.R.V.I.S. Renderer Main Controller
 */

import { CoreVisualizer } from './coreVisualizer.js';
import { AudioEngine } from './audioEngine.js';
import { runStartupSequence } from './startup.js';
import { mountMainCoreView } from './views/mainCore.js';
import { mountAiChatView } from './views/aiChat.js';
import { mountSystemMonitorView } from './views/systemMonitor.js';
import { mountCommandCentreView } from './views/commandCentre.js';
import { mountMemoryView } from './views/memoryView.js';
import { mountVisionView } from './views/visionView.js';
import { mountInternetView } from './views/internetView.js';
import { mountSettingsView } from './views/settingsView.js';

class JarvisApp {
  constructor() {
    this.state = {
      activeView: 'core',
      assistantState: 'idle',
      micMode: 'off',
      webSearchArmed: false,
      activeConversationId: null,
      config: null,
      providers: null,
      aiStatus: null,
      helmetStatus: null,
      staticInfo: null,
      telemetry: null,
      logs: [],
      conversations: [],
      memoryStats: { memories: 0, conversations: 0, messages: 0 },
      commands: [],
    };
    this.views = {};
    this.visualizer = null;
    this.audio = null;
    this._telemetryTimer = null;
  }

  async init() {
    // Wire frameless window buttons
    document.getElementById('btn-win-min').addEventListener('click', () => window.jarvisAPI.window.minimize());
    document.getElementById('btn-win-max').addEventListener('click', () => window.jarvisAPI.window.toggleMaximize());
    document.getElementById('btn-win-close').addEventListener('click', () => window.jarvisAPI.window.close());

    // Navigation rail
    document.querySelectorAll('#main-nav .nav-btn').forEach((btn) => {
      btn.addEventListener('click', () => this.switchView(btn.dataset.view));
    });

    // Mount all 8 screens
    this.views.core = mountMainCoreView(document.getElementById('view-core'), this);
    this.views.chat = mountAiChatView(document.getElementById('view-chat'), this);
    this.views.monitor = mountSystemMonitorView(document.getElementById('view-monitor'), this);
    this.views.commands = mountCommandCentreView(document.getElementById('view-commands'), this);
    this.views.memory = mountMemoryView(document.getElementById('view-memory'), this);
    this.views.vision = mountVisionView(document.getElementById('view-vision'), this);
    this.views.internet = mountInternetView(document.getElementById('view-internet'), this);
    this.views.settings = mountSettingsView(document.getElementById('view-settings'), this);

    // Initialize holographic core canvas visualizer
    this.visualizer = new CoreVisualizer(
      document.getElementById('jarvis-core-canvas'),
      document.getElementById('data-stream-canvas')
    );
    this.visualizer.start();

    // Initialize voice & wake-word engine
    this.audio = new AudioEngine({
      onTranscript: (text, isFinal) => {
        this.views.core?.setCaption('USER (VOICE)', text);
        document.getElementById('dock-input').value = text;
        if (isFinal && text.trim()) {
          this.submitUserMessage(text.trim());
        }
      },
      onWake: (command, isFinal) => {
        this.setAssistantState('wake_detected');
        this.views.core?.setCaption('WAKE DETECTED', command || 'Listening for your command, Sir...');
        this.visualizer?.triggerPulse();
        if (isFinal && command) {
          this.submitUserMessage(command);
        } else {
          this.setAssistantState('listening');
        }
      },
      onStatusChange: (status) => {
        this.state.micMode = status.mode;
        this._syncMicUI();
        this.views.core?.updateStatuses();
        if (status.mode === 'transcribing') {
          this.setAssistantState('thinking');
          this.views.core?.setCaption('VOICE SUBSYSTEM', 'Transcribing audio...');
        } else if (status.mode === 'off' && this.state.assistantState === 'listening') {
          this.setAssistantState('idle');
        }
      },
      onAudioLevel: (lvl) => {
        this.visualizer?.setAudioLevel(lvl);
      },
      onError: (msg) => {
        this.toast(msg, 'warn');
        this.views.core?.setCaption('VOICE SUBSYSTEM', msg);
        if (this.state.assistantState === 'listening' || this.state.assistantState === 'thinking') {
          this.setAssistantState('idle');
        }
      },
      onSpeakChange: (speaking) => {
        const micBtn = document.getElementById('btn-mic');
        const stopBtn = document.getElementById('btn-stop-speak');
        micBtn.classList.toggle('speaking', speaking);
        stopBtn.classList.toggle('hidden', !speaking);
        if (speaking) {
          this.setAssistantState('speaking');
        } else if (this.state.assistantState === 'speaking') {
          this.setAssistantState(this.state.micMode === 'command' ? 'listening' : 'idle');
        }
      },
    });

    // Bind bottom command dock
    this._bindDock();

    // Subscribe to main-process push events
    this._bindBackendEvents();

    // Keyboard shortcut: Ctrl+Shift+M to toggle mic
    window.addEventListener('keydown', (e) => {
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'm') {
        e.preventDefault();
        this.toggleMic();
      }
    });

    // Fetch backend bootstrap payload
    const boot = await window.jarvisAPI.app.getBootstrap();
    this.state.config = boot.config;
    this.state.providers = boot.providers;
    this.state.staticInfo = boot.staticInfo;
    this.state.telemetry = boot.telemetry;
    this.state.helmetStatus = boot.helmetStatus;
    this.state.logs = boot.logs || [];
    this.state.conversations = boot.conversations || [];
    this.state.memoryStats = boot.memoryStats;
    this.state.commands = boot.commands || [];

    // Apply theme & motion prefs
    document.body.dataset.accent = boot.config.ui?.hudAccent || 'cyan';
    this.visualizer.refreshThemeColors();
    this.visualizer.setReducedMotion(boot.config.ui?.reducedMotion);
    this.audio.updateSettings(boot.config.voice);
    if (boot.config.voice?.wakeWordEnabled) {
      this.audio.startWakeWordLoop();
      // Mobile WebViews may require a user gesture before mic/SpeechRecognition starts
      const armOnce = () => {
        if (this.state.config?.voice?.wakeWordEnabled) this.audio.startWakeWordLoop();
        window.removeEventListener('pointerdown', armOnce);
      };
      window.addEventListener('pointerdown', armOnce, { passive: true });
    }

    // Run AI connection probe during startup sequence
    const aiCheck = await window.jarvisAPI.ai.checkConnection();
    this.state.aiStatus = aiCheck;

    // Populate initial UI
    this.updateWakeIndicator();
    this.updateOnlineBadge(boot.telemetry?.network?.online);
    this.views.core.updateTelemetry(boot.telemetry);
    this.views.core.updateStatuses();
    this.views.core.updateConversations();
    this.views.core.updateActivity();
    this.views.chat.renderSessions();
    this.views.chat.renderMessages([]);
    this.views.monitor.update(boot.telemetry, boot.staticInfo, this.state);
    this.views.commands.render();
    this.views.memory.refresh();
    this.views.vision.sync();
    this.views.internet.renderHistory();
    this.views.settings.populate();

    // Start live telemetry polling (every 2.5s)
    this._telemetryTimer = setInterval(() => this._pollTelemetry(), 2500);

    // Cinematic startup sequence
    await runStartupSequence({
      skip: Boolean(boot.config.ui?.skipStartup),
      checks: [
        {
          label: `AI LINK (${boot.config.ai.provider.toUpperCase()})`,
          status: aiCheck.connected ? 'CONNECTED' : aiCheck.configured === false ? 'NO KEY' : 'OFFLINE',
          ok: aiCheck.connected,
        },
        {
          label: 'NETWORK UPLINK',
          status: boot.telemetry?.network?.online ? 'ONLINE' : 'OFFLINE',
          ok: Boolean(boot.telemetry?.network?.online),
        },
        {
          label: 'HELMET BRIDGE',
          status: boot.helmetStatus?.running ? `PORT ${boot.helmetStatus.port}` : 'STANDBY',
          ok: true,
        },
      ],
    });

    if (!aiCheck.connected) {
      this.views.core.setCaption(
        'AI CONFIGURATION REQUIRED',
        aiCheck.message || 'Open Settings → AI Brain to link your API key or local Ollama server.'
      );
    }
  }

  _bindDock() {
    const input = document.getElementById('dock-input');
    const sendBtn = document.getElementById('btn-send');
    const micBtn = document.getElementById('btn-mic');
    const webBtn = document.getElementById('btn-toggle-search');
    const stopBtn = document.getElementById('btn-stop-speak');

    const doSend = () => {
      const text = input.value.trim();
      if (!text) return;
      input.value = '';
      this.submitUserMessage(text);
    };

    sendBtn.addEventListener('click', doSend);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        doSend();
      }
    });

    micBtn.addEventListener('click', () => this.toggleMic());

    webBtn.addEventListener('click', () => {
      this.state.webSearchArmed = !this.state.webSearchArmed;
      webBtn.classList.toggle('active', this.state.webSearchArmed);
      this.toast(
        this.state.webSearchArmed ? 'Live web search attached to next query.' : 'Web search detached.',
        'info'
      );
    });

    stopBtn.addEventListener('click', () => {
      this.audio.stopSpeaking();
      window.jarvisAPI.ai.abort();
      this.setAssistantState('idle');
    });
  }

  _bindBackendEvents() {
    window.jarvisAPI.logs.onEntry((entry) => {
      this.state.logs.unshift(entry);
      if (this.state.logs.length > 200) this.state.logs.length = 200;
      this.views.core?.updateActivity();
    });

    window.jarvisAPI.helmet.onStatus((status) => {
      this.state.helmetStatus = status;
      this.views.core?.updateStatuses();
      this.views.commands?.renderHelmet();
    });

    window.jarvisAPI.helmet.onCommand(({ text }) => {
      this.toast(`Helmet command received: "${text}"`, 'info');
      this.submitUserMessage(text);
    });

    window.jarvisAPI.ai.onStreamChunk(({ chunk }) => {
      this.views.chat?.pushStreamChunk(chunk);
    });

    window.jarvisAPI.ai.onStreamDone(() => {
      this.views.chat?.endAssistantStream();
    });

    window.jarvisAPI.ai.onStreamError(() => {
      this.views.chat?.endAssistantStream();
    });
  }

  async _pollTelemetry() {
    try {
      const snap = await window.jarvisAPI.system.snapshot();
      this.state.telemetry = snap;
      this.updateOnlineBadge(snap.network?.online);
      this.views.core?.updateTelemetry(snap);
      if (this.state.activeView === 'monitor') {
        this.views.monitor?.update(snap, this.state.staticInfo, this.state);
      }
    } catch {
      // non-fatal polling error
    }
  }

  switchView(viewId) {
    this.state.activeView = viewId;
    document.querySelectorAll('#main-nav .nav-btn').forEach((b) => {
      const active = b.dataset.view === viewId;
      b.classList.toggle('active', active);
      if (active) b.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    });
    const vp = document.getElementById('viewport');
    if (vp) vp.scrollTop = 0;
    document.querySelectorAll('.view-screen').forEach((s) => {
      s.classList.toggle('active', s.id === `view-${viewId}`);
    });
    if (viewId === 'monitor') {
      this.views.monitor?.update(this.state.telemetry, this.state.staticInfo, this.state);
    } else if (viewId === 'commands') {
      this.views.commands?.render();
    } else if (viewId === 'memory') {
      this.views.memory?.refresh();
    } else if (viewId === 'internet') {
      this.views.internet?.renderHistory();
    } else if (viewId === 'settings') {
      this.views.settings?.populate();
    }
  }

  setAssistantState(next) {
    this.state.assistantState = next;
    this.visualizer?.setState(next);
    this.views.core?.setStateBadge(next);
    document.getElementById('dock-state-label').textContent = String(next).replace(/_/g, ' ').toUpperCase();
  }

  updateOnlineBadge(online) {
    const badge = document.getElementById('system-online-badge');
    const txt = document.getElementById('system-online-text');
    if (online) {
      badge.classList.remove('offline');
      txt.textContent = 'SYSTEM ONLINE';
    } else {
      badge.classList.add('offline');
      txt.textContent = 'NETWORK OFFLINE';
    }
  }

  updateWakeIndicator() {
    const ind = document.getElementById('wake-indicator');
    const lbl = document.getElementById('wake-label');
    const enabled = this.state.config?.voice?.wakeWordEnabled;
    ind.classList.toggle('armed', Boolean(enabled));
    lbl.textContent = enabled ? `WAKE: "${this.state.config.voice.wakeWord}"` : 'WAKE DISABLED';
  }

  _syncMicUI() {
    const btn = document.getElementById('btn-mic');
    btn.classList.toggle('listening', this.state.micMode === 'command');
    btn.title =
      this.state.micMode === 'command'
        ? 'Stop listening'
        : this.state.micMode === 'wake'
          ? 'Wake word armed — click for direct command'
          : 'Activate voice input (Ctrl+Shift+M)';
  }

  async toggleMic() {
    if (this.state.micMode === 'command') {
      this.audio.finishAndTranscribe();
      this.setAssistantState('thinking');
      this.views.core?.setCaption('VOICE SUBSYSTEM', 'Transcribing audio...');
      return;
    }
    if (this.state.micMode === 'transcribing') {
      return;
    }
    const started = await this.audio.startListening('command');
    if (started) {
      this.setAssistantState('listening');
      this.views.core?.setCaption('MICROPHONE ACTIVE', 'Speak now — click mic again or pause to transcribe...');
    }
  }

  async newConversation() {
    const conv = await window.jarvisAPI.memory.createConversation('New Session');
    this.state.activeConversationId = conv.id;
    await this.refreshConversations();
    return conv;
  }

  async refreshConversations() {
    this.state.conversations = await window.jarvisAPI.memory.listConversations(30);
    this.views.core?.updateConversations();
    this.views.chat?.renderSessions();
  }

  async openConversation(convId) {
    this.state.activeConversationId = convId;
    const msgs = await window.jarvisAPI.memory.getMessages(convId);
    this.switchView('chat');
    this.views.chat?.renderSessions();
    this.views.chat?.renderMessages(msgs);
  }

  async submitUserMessage(text, { useSearch = null } = {}) {
    const clean = String(text || '').trim();
    if (!clean) return;

    this.audio.playTone('send');
    const shouldSearch = useSearch !== null ? useSearch : this.state.webSearchArmed;
    this.state.webSearchArmed = false;
    document.getElementById('btn-toggle-search').classList.remove('active');

    this.views.core?.setCaption('USER', clean);
    this.views.chat?.appendUserBubble(clean);
    this.views.chat?.beginAssistantStream();
    this.setAssistantState(shouldSearch ? 'searching' : 'thinking');
    document.getElementById('btn-stop-speak').classList.remove('hidden');

    try {
      const res = await window.jarvisAPI.ai.chat({
        conversationId: this.state.activeConversationId,
        message: clean,
        useSearch: shouldSearch,
      });

      this.state.activeConversationId = res.conversationId;
      this.state.aiStatus = {
        connected: true,
        provider: res.provider,
        model: res.model,
        configured: true,
        message: `${res.provider} online`,
      };

      this.views.core?.setCaption(
        res.liveKnowledgeUsed ? 'J.A.R.V.I.S. (LIVE WEB)' : 'J.A.R.V.I.S.',
        res.text
      );
      this.views.core?.updateStatuses();

      await this.refreshConversations();
      const msgs = await window.jarvisAPI.memory.getMessages(res.conversationId);
      this.views.chat?.renderMessages(msgs);

      this.audio.speak(res.text);
      if (!this.audio.isSpeaking) {
        this.setAssistantState('idle');
      }
    } catch (err) {
      this.audio.playTone('err');
      this.setAssistantState('error');
      this.views.core?.setCaption('SYSTEM NOTICE', err.message);
      this.toast(err.message, 'err');
      this.views.chat?.endAssistantStream();
      setTimeout(() => {
        if (this.state.assistantState === 'error') this.setAssistantState('idle');
      }, 3200);
    } finally {
      if (!this.audio.isSpeaking) {
        document.getElementById('btn-stop-speak').classList.add('hidden');
      }
    }
  }

  async executeCommand(commandId, confirmationToken = null) {
    this.setAssistantState('executing');
    try {
      const res = await window.jarvisAPI.control.execute({ commandId, confirmationToken });
      if (res.status === 'confirmation_required') {
        this.setAssistantState('idle');
        const approved = await this.confirmModal(
          'AUTHORIZATION REQUIRED',
          `${res.message}\n\nCommand: ${res.command.label} (${res.command.type}: ${res.command.target})`
        );
        if (approved) {
          return this.executeCommand(commandId, res.confirmationToken);
        }
        this.toast(`Command cancelled: ${res.command.label}`, 'info');
        return null;
      }

      this.toast(res.result?.summary || `Executed ${res.command.label}`, 'ok');
      this.views.core?.setCaption('COMMAND EXECUTED', res.result?.summary || res.command.label);
      this.audio.speak(res.result?.summary || `${res.command.label} completed.`);
      return res;
    } catch (err) {
      this.toast(err.message, 'err');
      this.views.core?.setCaption('COMMAND FAILED', err.message);
      return null;
    } finally {
      setTimeout(() => {
        if (this.state.assistantState === 'executing') this.setAssistantState('idle');
      }, 900);
    }
  }

  confirmModal(title, message) {
    return new Promise((resolve) => {
      const backdrop = document.getElementById('modal-backdrop');
      document.getElementById('modal-title').textContent = title;
      document.getElementById('modal-message').textContent = message;
      backdrop.classList.remove('hidden');

      const cleanup = (val) => {
        backdrop.classList.add('hidden');
        document.getElementById('modal-confirm').onclick = null;
        document.getElementById('modal-cancel').onclick = null;
        resolve(val);
      };
      document.getElementById('modal-confirm').onclick = () => cleanup(true);
      document.getElementById('modal-cancel').onclick = () => cleanup(false);
    });
  }

  toast(message, level = 'info') {
    const cleanMsg = String(message || '').replace(/^Error invoking remote method '[^']+':\s*(Error:\s*)?/i, '');
    const container = document.getElementById('toast-container');
    const el = document.createElement('div');
    el.className = `toast ${level === 'ok' ? 'ok' : level === 'warn' ? 'warn' : level === 'err' ? 'err' : ''}`;
    el.textContent = cleanMsg;
    container.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.3s';
      setTimeout(() => el.remove(), 320);
    }, 4200);
  }
}

window.addEventListener('DOMContentLoaded', () => {
  const app = new JarvisApp();
  window.__jarvisApp = app;
  app.init().catch((err) => {
    console.error('J.A.R.V.I.S. failed to initialize:', err);
  });
});
