import { escapeHtml } from '../utils.js';

export function mountSettingsView(container, app) {
  container.innerHTML = `
    <!-- DEDICATED PRIMARY STACK: GOOGLE GEMINI, GROQ CLOUD & TAVILY -->
    <div class="hud-panel">
      <div class="panel-header">
        <span class="panel-title">Primary Stack · Google Gemini · Groq Cloud · Tavily</span>
        <span class="status-pill ok">ENCRYPTED VAULT</span>
      </div>
      <div class="panel-body">
        <div class="stack-grid" id="primary-stack-grid"></div>
      </div>
    </div>

    <div class="settings-grid">
      <!-- AI BRAIN CONFIG -->
      <div class="hud-panel">
        <div class="panel-header">
          <span class="panel-title">AI Brain &amp; All API Keys</span>
          <span class="status-pill" id="set-enc-pill">ENCRYPTED</span>
        </div>
        <div class="panel-body">
          <div class="form-group">
            <label class="form-label">Active Provider</label>
            <select class="hud-select" id="set-ai-provider"></select>
          </div>
          <div class="form-group">
            <label class="form-label">Model ID <span id="set-model-hint"></span></label>
            <input class="hud-input" id="set-ai-model" list="set-model-list" placeholder="e.g. gemini-2.0-flash" />
            <datalist id="set-model-list"></datalist>
          </div>
          <div class="form-group">
            <label class="form-label">Base URL Override (optional / Ollama / Custom)</label>
            <input class="hud-input" id="set-ai-baseurl" placeholder="Leave blank for provider default" />
          </div>
          <div class="form-row">
            <div class="form-group" style="flex:1;">
              <label class="form-label">User Title</label>
              <input class="hud-input" id="set-user-title" placeholder="Sir" />
            </div>
            <div class="form-group" style="flex:1;">
              <label class="form-label">Temperature</label>
              <input class="hud-input" type="number" step="0.1" min="0" max="1.5" id="set-ai-temp" />
            </div>
          </div>
          <label class="checkbox-row"><input type="checkbox" id="set-ai-stream" /> Enable streaming responses</label>
          <label class="checkbox-row"><input type="checkbox" id="set-ai-autosearch" /> Always attach live web search context</label>

          <hr style="border:none;border-top:1px dashed var(--border-thin);margin:12px 0;" />
          <div class="mono" style="font-size:10.5px;color:var(--accent);margin-bottom:8px;">SECURE API KEY VAULT (Keys are never sent back to UI)</div>
          <div id="set-secret-slots"></div>

          <div style="display:flex;gap:8px;margin-top:10px;">
            <button class="btn-hud primary" id="set-save-ai">Save AI Settings</button>
            <button class="btn-hud" id="set-test-ai">Test AI Connection</button>
          </div>
          <div id="set-test-result" class="mono" style="font-size:11px;margin-top:8px;color:var(--text-muted);"></div>
        </div>
      </div>

      <!-- VOICE, WAKE WORD & SEARCH -->
      <div style="display:flex;flex-direction:column;gap:14px;">
        <div class="hud-panel">
          <div class="panel-header"><span class="panel-title">Voice, Speech &amp; Wake Word</span></div>
          <div class="panel-body">
            <div class="mono" style="font-size:10.5px;color:var(--text-muted);margin-bottom:8px;" id="set-stt-status">STT ENGINE: Checking...</div>
            <div class="form-row">
              <div class="form-group" style="flex:1;">
                <label class="form-label">Sarvam Speech Language</label>
                <select class="hud-select" id="set-sarvam-lang">
                  <option value="unknown">Auto-Detect (Hindi / English / Indic)</option>
                  <option value="hi-IN">Hindi (hi-IN)</option>
                  <option value="en-IN">English — India (en-IN)</option>
                </select>
              </div>
              <div class="form-group" style="flex:1;">
                <label class="form-label">Sarvam Output Mode</label>
                <select class="hud-select" id="set-sarvam-mode">
                  <option value="transcribe">Transcribe (Devanagari / native)</option>
                  <option value="codemix">Code-Mix (Hinglish)</option>
                  <option value="translit">Transliterate (Romanized Hindi)</option>
                  <option value="translate">Translate to English</option>
                </select>
              </div>
            </div>
            <div class="form-group">
              <label class="form-label">Wake Word Phrase</label>
              <input class="hud-input" id="set-wake-word" placeholder="Hey JARVIS" />
            </div>
            <label class="checkbox-row"><input type="checkbox" id="set-wake-enabled" /> Enable wake-word detection</label>
            <label class="checkbox-row"><input type="checkbox" id="set-auto-speak" /> Speak AI replies aloud automatically</label>
            <label class="checkbox-row"><input type="checkbox" id="set-interrupt" /> Interrupt speech when user starts speaking</label>
            <label class="checkbox-row"><input type="checkbox" id="set-sfx" /> Futuristic HUD audio cues</label>

            <div class="form-group">
              <label class="form-label">TTS Voice</label>
              <select class="hud-select" id="set-tts-voice"></select>
            </div>
            <div class="form-row">
              <div class="form-group" style="flex:1;">
                <label class="form-label">Speed <span id="lbl-rate">1.0</span></label>
                <input type="range" min="0.7" max="1.5" step="0.05" id="set-tts-rate" />
              </div>
              <div class="form-group" style="flex:1;">
                <label class="form-label">Volume <span id="lbl-vol">0.9</span></label>
                <input type="range" min="0" max="1" step="0.05" id="set-tts-vol" />
              </div>
            </div>
            <div style="display:flex;gap:8px;">
              <button class="btn-hud primary" id="set-save-voice">Save Voice Settings</button>
              <button class="btn-hud" id="set-test-voice">Test Voice</button>
            </div>
          </div>
        </div>

        <div class="hud-panel">
          <div class="panel-header"><span class="panel-title">Search, Vision, HUD &amp; Helmet</span></div>
          <div class="panel-body">
            <div class="form-group">
              <label class="form-label">Internet Search Provider</label>
              <select class="hud-select" id="set-search-provider"></select>
            </div>
            <label class="checkbox-row"><input type="checkbox" id="set-search-images" /> Include image results in web search</label>
            <div class="form-row">
              <div class="form-group" style="flex:1;">
                <label class="form-label">Vision Model Override</label>
                <input class="hud-input" id="set-vision-model" placeholder="Blank = use AI model" />
              </div>
              <div class="form-group" style="flex:1;">
                <label class="form-label">HUD Accent</label>
                <select class="hud-select" id="set-accent">
                  <option value="cyan">Stark Cyan</option>
                  <option value="amber">Mark-VII Amber</option>
                  <option value="ice">Stealth Ice</option>
                </select>
              </div>
            </div>
            <div class="form-row">
              <div class="form-group" style="flex:1;">
                <label class="form-label">Helmet Bridge Host</label>
                <input class="hud-input" id="set-helmet-host" placeholder="127.0.0.1" />
              </div>
              <div class="form-group" style="width:110px;">
                <label class="form-label">Port</label>
                <input class="hud-input" type="number" id="set-helmet-port" />
              </div>
            </div>
            <label class="checkbox-row"><input type="checkbox" id="set-skip-startup" /> Skip cinematic startup sequence</label>
            <label class="checkbox-row"><input type="checkbox" id="set-reduced-motion" /> Reduced motion mode</label>
            <button class="btn-hud primary" id="set-save-misc">Save System Preferences</button>
          </div>
        </div>
      </div>
    </div>
  `;

  const PRIMARY_STACK = [
    {
      id: 'gemini',
      title: 'GOOGLE GEMINI',
      subtitle: 'AI Brain · Vision · Google AI Mode · Audio STT',
      secretKey: 'geminiApiKey',
      placeholder: 'AIza...',
      actionLabel: 'Set Active Brain',
      activate: async () => {
        app.state.config = await window.jarvisAPI.config.update({
          ai: { provider: 'gemini', model: 'gemini-2.0-flash', baseUrl: '' },
        });
      },
    },
    {
      id: 'groq',
      title: 'GROQ CLOUD',
      subtitle: 'Ultra-Fast Llama 3.3 · Whisper Turbo Voice STT',
      secretKey: 'groqApiKey',
      placeholder: 'gsk_...',
      actionLabel: 'Set Active Brain',
      activate: async () => {
        app.state.config = await window.jarvisAPI.config.update({
          ai: { provider: 'groq', model: 'llama-3.3-70b-versatile', baseUrl: '' },
        });
      },
    },
    {
      id: 'tavily',
      title: 'TAVILY SEARCH',
      subtitle: 'Live Web · Images · AI Overview Sources',
      secretKey: 'tavilyApiKey',
      placeholder: 'tvly-...',
      actionLabel: 'Set Active Search',
      activate: async () => {
        app.state.config = await window.jarvisAPI.config.update({
          search: { provider: 'tavily', includeImages: true },
        });
      },
    },
  ];

  const SECRET_SLOTS = [
    { key: 'geminiApiKey', label: 'Google Gemini API Key' },
    { key: 'groqApiKey', label: 'Groq Cloud API Key' },
    { key: 'tavilyApiKey', label: 'Tavily Search API Key' },
    { key: 'sarvamApiKey', label: 'Sarvam AI API Key (Hindi STT)' },
    { key: 'openaiApiKey', label: 'OpenAI API Key' },
    { key: 'anthropicApiKey', label: 'Anthropic API Key' },
    { key: 'customAiApiKey', label: 'Custom AI API Key' },
    { key: 'braveApiKey', label: 'Brave Search Key' },
    { key: 'serpapiApiKey', label: 'SerpAPI Key' },
    { key: 'helmetBridgeToken', label: 'Helmet Bridge Auth Token' },
  ];

  const aiProvSel = container.querySelector('#set-ai-provider');
  const searchProvSel = container.querySelector('#set-search-provider');
  const modelList = container.querySelector('#set-model-list');
  const rateSlider = container.querySelector('#set-tts-rate');
  const volSlider = container.querySelector('#set-tts-vol');

  rateSlider.addEventListener('input', () => (container.querySelector('#lbl-rate').textContent = rateSlider.value));
  volSlider.addEventListener('input', () => (container.querySelector('#lbl-vol').textContent = volSlider.value));

  aiProvSel.addEventListener('change', () => {
    const def = app.state.providers?.ai?.[aiProvSel.value];
    if (def) {
      modelList.innerHTML = (def.suggestedModels || []).map((m) => `<option value="${escapeHtml(m)}"></option>`).join('');
      container.querySelector('#set-ai-model').placeholder = def.defaultModel;
      container.querySelector('#set-model-hint').textContent = def.requiresKey ? '(API key required)' : '(No key required)';
    }
  });

  function renderPrimaryStack() {
    const grid = container.querySelector('#primary-stack-grid');
    const statusMap = app.state.config?.secretStatus || {};
    const activeAi = app.state.config?.ai?.provider;
    const activeSearch = app.state.config?.search?.provider;

    grid.innerHTML = PRIMARY_STACK.map((item) => {
      const st = statusMap[item.secretKey] || { configured: false, hint: '' };
      const isActive = activeAi === item.id || activeSearch === item.id;
      return `
        <div class="stack-card">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
            <span class="stack-card-title">${escapeHtml(item.title)}</span>
            <span class="status-pill ${st.configured ? 'ok' : 'warn'}">${st.configured ? escapeHtml(st.hint || 'SET') : 'NOT SET'}</span>
          </div>
          <div class="stack-card-sub">${escapeHtml(item.subtitle)}</div>
          <div class="form-row">
            <input class="hud-input" type="password" data-stack-input="${item.secretKey}" placeholder="${escapeHtml(item.placeholder)}" autocomplete="off" />
            <button class="btn-hud sm primary" data-stack-save="${item.secretKey}">Save</button>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <button class="btn-hud sm ${isActive ? 'primary' : ''}" data-stack-activate="${item.id}">${isActive ? '✓ Active' : escapeHtml(item.actionLabel)}</button>
            ${st.configured ? `<button class="btn-hud sm danger" data-stack-clear="${item.secretKey}">Clear</button>` : ''}
          </div>
        </div>`;
    }).join('');

    grid.querySelectorAll('button[data-stack-save]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const key = btn.dataset.stackSave;
        const input = grid.querySelector(`input[data-stack-input="${key}"]`);
        const val = input.value.trim();
        if (!val) return app.toast('Paste your API key before clicking Save.', 'warn');
        await window.jarvisAPI.config.setSecret(key, val);
        input.value = '';
        app.state.config = await window.jarvisAPI.config.get();

        // Auto-activate this provider when the current provider has no key saved yet
        const item = PRIMARY_STACK.find((x) => x.secretKey === key);
        const activeAi = app.state.config?.ai?.provider;
        const aiSecretMap = {
          openai: 'openaiApiKey',
          anthropic: 'anthropicApiKey',
          gemini: 'geminiApiKey',
          groq: 'groqApiKey',
          custom: 'customAiApiKey',
        };
        const currentAiHasKey =
          activeAi === 'ollama' ||
          Boolean(app.state.config?.secretStatus?.[aiSecretMap[activeAi]]?.configured);

        if (item && (item.id === 'tavily' || !currentAiHasKey)) {
          await item.activate();
        }

        renderPrimaryStack();
        renderSecrets();
        await refreshSttBadge();
        app.views.core?.updateStatuses();
        app.views.vision?.sync();
        app.views.internet?.renderHistory();
        app.toast(`${item ? item.title : key} key encrypted & ready!`, 'ok');
      });
    });

    grid.querySelectorAll('button[data-stack-clear]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const key = btn.dataset.stackClear;
        await window.jarvisAPI.config.setSecret(key, '');
        app.state.config = await window.jarvisAPI.config.get();
        renderPrimaryStack();
        renderSecrets();
        await refreshSttBadge();
      });
    });

    grid.querySelectorAll('button[data-stack-activate]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const item = PRIMARY_STACK.find((x) => x.id === btn.dataset.stackActivate);
        if (!item) return;
        await item.activate();
        populate();
        app.views.core?.updateStatuses();
        app.views.vision?.sync();
        app.views.internet?.renderHistory();
        app.toast(`${item.title} set as active.`, 'ok');
      });
    });
  }

  function renderSecrets() {
    const statusMap = app.state.config?.secretStatus || {};
    const wrap = container.querySelector('#set-secret-slots');
    wrap.innerHTML = SECRET_SLOTS.map((slot) => {
      const st = statusMap[slot.key] || { configured: false, hint: '' };
      return `
        <div class="form-group">
          <label class="form-label">
            <span>${escapeHtml(slot.label)}</span>
            <span style="color:${st.configured ? 'var(--online)' : 'var(--text-muted)'};">${st.configured ? `STORED ${escapeHtml(st.hint)} (${st.source})` : 'NOT SET'}</span>
          </label>
          <div class="form-row">
            <input class="hud-input" type="password" data-secret-input="${slot.key}" placeholder="Enter new key to store securely..." autocomplete="off" />
            <button class="btn-hud sm primary" data-secret-save="${slot.key}">Save</button>
            ${st.configured ? `<button class="btn-hud sm danger" data-secret-clear="${slot.key}">Clear</button>` : ''}
          </div>
        </div>`;
    }).join('');

    wrap.querySelectorAll('button[data-secret-save]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const key = btn.dataset.secretSave;
        const input = wrap.querySelector(`input[data-secret-input="${key}"]`);
        const val = input.value.trim();
        if (!val) return app.toast('Enter a value before saving.', 'warn');
        await window.jarvisAPI.config.setSecret(key, val);
        input.value = '';
        app.state.config = await window.jarvisAPI.config.get();
        renderPrimaryStack();
        renderSecrets();
        await refreshSttBadge();
        app.toast(`Encrypted credential saved: ${key}`, 'ok');
      });
    });

    wrap.querySelectorAll('button[data-secret-clear]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const key = btn.dataset.secretClear;
        await window.jarvisAPI.config.setSecret(key, '');
        app.state.config = await window.jarvisAPI.config.get();
        renderPrimaryStack();
        renderSecrets();
        await refreshSttBadge();
        app.toast(`Credential cleared: ${key}`, 'info');
      });
    });
  }

  async function refreshSttBadge() {
    const el = container.querySelector('#set-stt-status');
    if (!el) return;
    try {
      const caps = await window.jarvisAPI.voice.capabilities();
      el.style.color = caps.sttAvailable ? 'var(--online)' : 'var(--warn)';
      el.textContent = caps.sttAvailable
        ? `ACTIVE VOICE TRANSCRIPTION: ${caps.activeStt.toUpperCase()}`
        : 'VOICE STT: ADD GROQ CLOUD, GEMINI, OR OPENAI KEY ABOVE';
    } catch {
      el.textContent = 'VOICE STT: READY';
    }
  }

  function populateVoices() {
    const sel = container.querySelector('#set-tts-voice');
    const voices = app.audio.getVoices();
    const current = app.state.config?.voice?.ttsVoiceName || '';
    sel.innerHTML =
      `<option value="">Auto (Refined English voice)</option>` +
      voices.map((v) => `<option value="${escapeHtml(v.name)}" ${v.name === current ? 'selected' : ''}>${escapeHtml(v.name)} (${escapeHtml(v.lang)})</option>`).join('');
  }

  function populate() {
    const cfg = app.state.config;
    const provs = app.state.providers;
    if (!cfg || !provs) return;

    container.querySelector('#set-enc-pill').textContent =
      cfg.encryptionMode === 'electron-dpapi' ? 'WINDOWS DPAPI' : 'AES-256-GCM';

    aiProvSel.innerHTML = Object.values(provs.ai)
      .map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.label)}</option>`)
      .join('');
    aiProvSel.value = cfg.ai.provider;
    aiProvSel.dispatchEvent(new Event('change'));

    searchProvSel.innerHTML = Object.values(provs.search)
      .map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.label)}</option>`)
      .join('');
    searchProvSel.value = cfg.search.provider;
    container.querySelector('#set-search-images').checked = cfg.search.includeImages !== false;

    container.querySelector('#set-ai-model').value = cfg.ai.model || '';
    container.querySelector('#set-ai-baseurl').value =
      cfg.ai.provider === 'ollama' ? cfg.ai.ollamaBaseUrl || '' : cfg.ai.baseUrl || '';
    container.querySelector('#set-user-title').value = cfg.ai.userTitle || 'Sir';
    container.querySelector('#set-ai-temp').value = cfg.ai.temperature ?? 0.6;
    container.querySelector('#set-ai-stream').checked = Boolean(cfg.ai.streaming);
    container.querySelector('#set-ai-autosearch').checked = Boolean(cfg.ai.autoWebSearch);

    container.querySelector('#set-sarvam-lang').value = cfg.voice.sarvamLanguage || 'unknown';
    container.querySelector('#set-sarvam-mode').value = cfg.voice.sarvamMode || 'transcribe';
    container.querySelector('#set-wake-word').value = cfg.voice.wakeWord || 'Hey JARVIS';
    container.querySelector('#set-wake-enabled').checked = Boolean(cfg.voice.wakeWordEnabled);
    container.querySelector('#set-auto-speak').checked = Boolean(cfg.voice.autoSpeak);
    container.querySelector('#set-interrupt').checked = Boolean(cfg.voice.interruptOnSpeech);
    container.querySelector('#set-sfx').checked = Boolean(cfg.voice.soundEffects);
    rateSlider.value = cfg.voice.ttsRate ?? 1.0;
    volSlider.value = cfg.voice.ttsVolume ?? 0.9;
    container.querySelector('#lbl-rate').textContent = rateSlider.value;
    container.querySelector('#lbl-vol').textContent = volSlider.value;

    container.querySelector('#set-vision-model').value = cfg.vision?.model || '';
    container.querySelector('#set-accent').value = cfg.ui?.hudAccent || 'cyan';
    container.querySelector('#set-helmet-host').value = cfg.helmet?.host || '127.0.0.1';
    container.querySelector('#set-helmet-port').value = cfg.helmet?.port || 8765;
    container.querySelector('#set-skip-startup').checked = Boolean(cfg.ui?.skipStartup);
    container.querySelector('#set-reduced-motion').checked = Boolean(cfg.ui?.reducedMotion);

    renderPrimaryStack();
    populateVoices();
    renderSecrets();
    refreshSttBadge();
  }

  if (window.speechSynthesis) {
    window.speechSynthesis.onvoiceschanged = populateVoices;
  }

  container.querySelector('#set-save-ai').addEventListener('click', async () => {
    const provider = aiProvSel.value;
    const baseUrlInput = container.querySelector('#set-ai-baseurl').value.trim();
    const patch = {
      ai: {
        provider,
        model: container.querySelector('#set-ai-model').value.trim() || app.state.providers.ai[provider].defaultModel,
        userTitle: container.querySelector('#set-user-title').value.trim() || 'Sir',
        temperature: Number(container.querySelector('#set-ai-temp').value || 0.6),
        streaming: container.querySelector('#set-ai-stream').checked,
        autoWebSearch: container.querySelector('#set-ai-autosearch').checked,
      },
    };
    if (provider === 'ollama') patch.ai.ollamaBaseUrl = baseUrlInput || 'http://127.0.0.1:11434';
    else patch.ai.baseUrl = baseUrlInput;

    app.state.config = await window.jarvisAPI.config.update(patch);
    renderPrimaryStack();
    app.views.core?.updateStatuses();
    app.views.vision?.sync();
    app.toast('AI configuration saved.', 'ok');
  });

  container.querySelector('#set-test-ai').addEventListener('click', async () => {
    const resEl = container.querySelector('#set-test-result');
    resEl.style.color = 'var(--accent)';
    resEl.textContent = 'Probing AI neural link...';
    const status = await window.jarvisAPI.ai.checkConnection();
    app.state.aiStatus = status;
    resEl.style.color = status.connected ? 'var(--online)' : 'var(--warn)';
    resEl.textContent = status.message;
    app.views.core?.updateStatuses();
    app.toast(status.message, status.connected ? 'ok' : 'warn');
  });

  container.querySelector('#set-save-voice').addEventListener('click', async () => {
    const voice = {
      sarvamLanguage: container.querySelector('#set-sarvam-lang').value,
      sarvamMode: container.querySelector('#set-sarvam-mode').value,
      wakeWord: container.querySelector('#set-wake-word').value.trim() || 'Hey JARVIS',
      wakeWordEnabled: container.querySelector('#set-wake-enabled').checked,
      autoSpeak: container.querySelector('#set-auto-speak').checked,
      interruptOnSpeech: container.querySelector('#set-interrupt').checked,
      soundEffects: container.querySelector('#set-sfx').checked,
      ttsVoiceName: container.querySelector('#set-tts-voice').value,
      ttsRate: Number(rateSlider.value),
      ttsVolume: Number(volSlider.value),
    };
    app.state.config = await window.jarvisAPI.config.update({ voice });
    app.audio.updateSettings(voice);
    app.updateWakeIndicator();
    app.views.core?.updateStatuses();
    app.toast('Voice settings updated.', 'ok');
  });

  container.querySelector('#set-test-voice').addEventListener('click', () => {
    app.audio.updateSettings({
      ttsVoiceName: container.querySelector('#set-tts-voice').value,
      ttsRate: Number(rateSlider.value),
      ttsVolume: Number(volSlider.value),
    });
    app.audio.speak('Good day, Sir. J.A.R.V.I.S. vocal synthesis is calibrated and online.', { force: true });
  });

  container.querySelector('#set-save-misc').addEventListener('click', async () => {
    const accent = container.querySelector('#set-accent').value;
    const reduced = container.querySelector('#set-reduced-motion').checked;
    app.state.config = await window.jarvisAPI.config.update({
      search: {
        provider: searchProvSel.value,
        includeImages: container.querySelector('#set-search-images').checked,
      },
      vision: { model: container.querySelector('#set-vision-model').value.trim() },
      ui: {
        hudAccent: accent,
        skipStartup: container.querySelector('#set-skip-startup').checked,
        reducedMotion: reduced,
      },
      helmet: {
        host: container.querySelector('#set-helmet-host').value.trim() || '127.0.0.1',
        port: Number(container.querySelector('#set-helmet-port').value || 8765),
      },
    });
    document.body.dataset.accent = accent;
    app.visualizer?.refreshThemeColors();
    app.visualizer?.setReducedMotion(reduced);
    app.views.vision?.sync();
    app.views.internet?.renderHistory();
    renderPrimaryStack();
    app.toast('System preferences saved.', 'ok');
  });

  return { populate };
}
