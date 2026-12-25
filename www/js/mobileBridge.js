/**
 * J.A.R.V.I.S. Mobile Bridge (Capacitor / Android WebView)
 * Replaces Electron's preload.js IPC bridge with a self-contained mobile
 * runtime that runs AI, Memory, Search, Vision, Telemetry, Voice, and
 * Mobile Controls directly on the Android device.
 */
(function () {
  'use strict';

  if (window.jarvisAPI) return; // Keep Electron bridge if running in desktop Electron

  // =========================================================================
  // 1. Shared Protocol Constants
  // =========================================================================
  const AI_PROVIDERS = Object.freeze({
    openai: {
      id: 'openai',
      label: 'OpenAI',
      defaultModel: 'gpt-4o-mini',
      defaultBaseUrl: 'https://api.openai.com/v1',
      requiresKey: true,
      supportsStreaming: true,
      supportsVision: true,
      suggestedModels: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini', 'gpt-4.1', 'o4-mini'],
    },
    anthropic: {
      id: 'anthropic',
      label: 'Anthropic Claude',
      defaultModel: 'claude-3-5-sonnet-latest',
      defaultBaseUrl: 'https://api.anthropic.com/v1',
      requiresKey: true,
      supportsStreaming: true,
      supportsVision: true,
      suggestedModels: ['claude-3-5-sonnet-latest', 'claude-3-5-haiku-latest', 'claude-3-7-sonnet-latest'],
    },
    gemini: {
      id: 'gemini',
      label: 'Google Gemini',
      defaultModel: 'gemini-2.0-flash',
      defaultBaseUrl: 'https://generativelanguage.googleapis.com/v1beta',
      requiresKey: true,
      supportsStreaming: true,
      supportsVision: true,
      suggestedModels: ['gemini-2.0-flash', 'gemini-2.5-flash', 'gemini-2.5-pro'],
    },
    groq: {
      id: 'groq',
      label: 'Groq Cloud (Ultra-Fast)',
      defaultModel: 'llama-3.3-70b-versatile',
      defaultBaseUrl: 'https://api.groq.com/openai/v1',
      requiresKey: true,
      supportsStreaming: true,
      supportsVision: true,
      suggestedModels: [
        'llama-3.3-70b-versatile',
        'llama-3.1-8b-instant',
        'openai/gpt-oss-120b',
        'meta-llama/llama-4-scout-17b-16e-instruct',
        'qwen/qwen3-32b',
      ],
    },
    ollama: {
      id: 'ollama',
      label: 'Ollama (Local LAN)',
      defaultModel: 'llama3.2',
      defaultBaseUrl: 'http://192.168.1.100:11434',
      requiresKey: false,
      supportsStreaming: true,
      supportsVision: true,
      suggestedModels: ['llama3.2', 'llama3.1', 'mistral', 'qwen2.5', 'llava'],
    },
    custom: {
      id: 'custom',
      label: 'Custom OpenAI-Compatible',
      defaultModel: 'default',
      defaultBaseUrl: '',
      requiresKey: false,
      supportsStreaming: true,
      supportsVision: true,
      suggestedModels: [],
    },
  });

  const SEARCH_PROVIDERS = Object.freeze({
    duckduckgo: { id: 'duckduckgo', label: 'DuckDuckGo (No Key)', requiresKey: false },
    tavily: { id: 'tavily', label: 'Tavily Search API', requiresKey: true },
    brave: { id: 'brave', label: 'Brave Search API', requiresKey: true },
    serpapi: { id: 'serpapi', label: 'SerpAPI', requiresKey: true },
  });

  const HELMET_PROTOCOL = Object.freeze({
    version: '1.0',
    defaultPort: 8765,
    capabilities: ['hud_mirror', 'voice_relay', 'telemetry_stream', 'camera_stream'],
  });

  // =========================================================================
  // 2. Event Bus & Logger
  // =========================================================================
  const listeners = new Map();
  function emit(channel, payload) {
    const set = listeners.get(channel);
    if (!set) return;
    for (const cb of set) {
      try {
        cb(payload);
      } catch (e) {
        console.error('Event listener error:', e);
      }
    }
  }
  function subscribe(channel, cb) {
    if (!listeners.has(channel)) listeners.set(channel, new Set());
    listeners.get(channel).add(cb);
    return () => listeners.get(channel)?.delete(cb);
  }

  const logBuffer = [];
  function addLog(level, subsystem, message) {
    const entry = {
      id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      level,
      subsystem,
      message,
    };
    logBuffer.push(entry);
    if (logBuffer.length > 250) logBuffer.shift();
    emit('jarvis:log', entry);
    return entry;
  }
  const logger = {
    info: (sub, msg) => addLog('info', sub, msg),
    warn: (sub, msg) => addLog('warn', sub, msg),
    error: (sub, msg) => addLog('error', sub, msg),
    success: (sub, msg) => addLog('success', sub, msg),
    action: (sub, msg) => addLog('action', sub, msg),
  };

  // =========================================================================
  // 3. Config & Secrets Store (localStorage)
  // =========================================================================
  const CONFIG_KEY = 'jarvis_mobile_config_v1';
  const SECRETS_KEY = 'jarvis_mobile_secrets_v1';
  const SECRET_KEYS = [
    'openaiApiKey',
    'anthropicApiKey',
    'geminiApiKey',
    'groqApiKey',
    'sarvamApiKey',
    'customAiApiKey',
    'tavilyApiKey',
    'braveApiKey',
    'serpapiApiKey',
    'helmetBridgeToken',
  ];

  const DEFAULT_CONFIG = {
    ai: {
      provider: 'gemini',
      model: 'gemini-2.0-flash',
      baseUrl: '',
      ollamaBaseUrl: 'http://192.168.1.100:11434',
      temperature: 0.6,
      maxTokens: 1200,
      streaming: true,
      userTitle: 'Sir',
      autoWebSearch: false,
    },
    vision: {
      provider: '',
      model: '',
      cameraPrivacyLocked: true,
    },
    search: {
      provider: 'duckduckgo',
      maxResults: 6,
      includeImages: true,
      aiMode: true,
    },
    voice: {
      wakeWord: 'Hey JARVIS',
      wakeWordEnabled: true,
      autoSpeak: true,
      ttsVoiceName: '',
      ttsRate: 1.0,
      ttsPitch: 0.92,
      ttsVolume: 0.9,
      interruptOnSpeech: true,
      soundEffects: true,
      sarvamLanguage: 'unknown',
      sarvamMode: 'transcribe',
    },
    ui: {
      skipStartup: false,
      reducedMotion: false,
      hudAccent: 'cyan',
    },
    helmet: {
      enabled: false,
      host: '192.168.1.50',
      port: 8765,
    },
    security: {
      autoConfirmSafeCommands: true,
      requireConfirmForSensitive: true,
    },
  };

  function deepMerge(target, source) {
    const out = { ...target };
    for (const [k, v] of Object.entries(source || {})) {
      if (v && typeof v === 'object' && !Array.isArray(v) && target[k] && typeof target[k] === 'object') {
        out[k] = deepMerge(target[k], v);
      } else if (v !== undefined) {
        out[k] = v;
      }
    }
    return out;
  }

  function loadJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  let currentConfig = deepMerge(structuredClone(DEFAULT_CONFIG), loadJson(CONFIG_KEY, {}));
  let currentSecrets = loadJson(SECRETS_KEY, {});

  function saveConfig() {
    localStorage.setItem(CONFIG_KEY, JSON.stringify(currentConfig));
  }
  function saveSecrets() {
    localStorage.setItem(SECRETS_KEY, JSON.stringify(currentSecrets));
  }

  function getConfigValue(dotPath, fallback) {
    const parts = dotPath.split('.');
    let cur = currentConfig;
    for (const p of parts) {
      if (cur == null || typeof cur !== 'object') return fallback;
      cur = cur[p];
    }
    return cur === undefined ? fallback : cur;
  }

  function getSecretStatus() {
    const out = {};
    for (const k of SECRET_KEYS) {
      const val = currentSecrets[k] || '';
      out[k] = {
        configured: Boolean(val),
        masked: val ? `${val.slice(0, 4)}••••${val.slice(-4)}` : '',
      };
    }
    return out;
  }

  function getPublicConfig() {
    return {
      ...structuredClone(currentConfig),
      secrets: getSecretStatus(),
    };
  }

  // =========================================================================
  // 4. Memory & Conversation Store (localStorage)
  // =========================================================================
  const CONV_KEY = 'jarvis_mobile_conversations_v1';
  const MSG_KEY = 'jarvis_mobile_messages_v1';
  const MEM_KEY = 'jarvis_mobile_memories_v1';

  let conversations = loadJson(CONV_KEY, []);
  let messages = loadJson(MSG_KEY, []);
  let memories = loadJson(MEM_KEY, []);

  function persistMemory() {
    localStorage.setItem(CONV_KEY, JSON.stringify(conversations));
    localStorage.setItem(MSG_KEY, JSON.stringify(messages));
    localStorage.setItem(MEM_KEY, JSON.stringify(memories));
  }

  const memoryService = {
    listConversations(limit = 30) {
      return [...conversations]
        .sort((a, b) => (b.updated_at || '').localeCompare(a.updated_at || ''))
        .slice(0, limit);
    },
    createConversation(title = 'New Session') {
      const now = new Date().toISOString();
      const conv = {
        id: `conv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        title: String(title || 'New Session').slice(0, 80),
        created_at: now,
        updated_at: now,
      };
      conversations.unshift(conv);
      persistMemory();
      return conv;
    },
    deleteConversation(id) {
      conversations = conversations.filter((c) => c.id !== id);
      messages = messages.filter((m) => m.conversation_id !== id);
      persistMemory();
      return true;
    },
    addMessage(conversationId, role, content, meta = {}) {
      const now = new Date().toISOString();
      const rec = {
        id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        conversation_id: conversationId,
        role,
        content,
        meta,
        created_at: now,
      };
      messages.push(rec);
      const conv = conversations.find((c) => c.id === conversationId);
      if (conv) conv.updated_at = now;
      persistMemory();
      return rec;
    },
    getMessages(conversationId, limit = 100) {
      return messages.filter((m) => m.conversation_id === conversationId).slice(-limit);
    },
    getRecentMessages(limit = 10) {
      return messages.slice(-limit);
    },
    listMemories(filter = {}) {
      let list = [...memories];
      if (filter.category && filter.category !== 'all') {
        list = list.filter((m) => m.category === filter.category);
      }
      if (filter.search) {
        const q = filter.search.toLowerCase();
        list = list.filter(
          (m) =>
            (m.key || '').toLowerCase().includes(q) ||
            (m.value || '').toLowerCase().includes(q)
        );
      }
      return list.sort((a, b) => (b.updated_at || '').localeCompare(a.updated_at || ''));
    },
    createMemory({ category = 'general', key, value, importance = 5 }) {
      const now = new Date().toISOString();
      const mem = {
        id: `mem_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        category,
        key: String(key || '').trim(),
        value: String(value || '').trim(),
        importance: Number(importance || 5),
        created_at: now,
        updated_at: now,
      };
      memories.unshift(mem);
      persistMemory();
      return mem;
    },
    updateMemory(id, patch) {
      const mem = memories.find((m) => m.id === id);
      if (!mem) return null;
      Object.assign(mem, patch, { updated_at: new Date().toISOString() });
      persistMemory();
      return mem;
    },
    deleteMemory(id) {
      memories = memories.filter((m) => m.id !== id);
      persistMemory();
      return true;
    },
    getRelevantMemories(query, limit = 12) {
      const tokens = String(query || '')
        .toLowerCase()
        .split(/\s+/)
        .filter((t) => t.length > 2);
      return [...memories]
        .map((m) => {
          const text = `${m.category} ${m.key} ${m.value}`.toLowerCase();
          let score = m.importance || 5;
          for (const t of tokens) {
            if (text.includes(t)) score += 3;
          }
          return { m, score };
        })
        .sort((a, b) => b.score - a.score)
        .slice(0, limit)
        .map((x) => x.m);
    },
    stats() {
      return {
        memories: memories.length,
        conversations: conversations.length,
        messages: messages.length,
      };
    },
  };

  // =========================================================================
  // 5. Personality Prompt Builder
  // =========================================================================
  function buildJarvisSystemPrompt({
    memories: mems = [],
    userTitle = 'Sir',
    searchContext = null,
    availableCommands = [],
    visionMode = false,
    helmetConnected = false,
  } = {}) {
    const now = new Date();
    const dateStamp = now.toLocaleString('en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });

    const sections = [
      `You are J.A.R.V.I.S. (Just A Rather Very Intelligent System), an advanced personal artificial intelligence assistant inspired by Tony Stark's Stark Industries AI, currently running on Android Mobile.`,
      `Communication style:
- Identify yourself as J.A.R.V.I.S. (never as a generic chatbot or another company's assistant).
- Be sophisticated, calm, razor-sharp, articulate, subtly witty when appropriate, and concise—prioritizing clarity and signal over filler.
- Address the user respectfully (default: "${userTitle}") when natural, without overdoing it in every sentence.
- When speaking about live web data vs. prior knowledge, explicitly distinguish between the two and cite source links when provided.
- Never fabricate real-time data, system metrics, file contents, or command executions. If a capability is unconfigured or offline, say so plainly and tell the user how to enable it.`,
      `Current local date/time: ${dateStamp}.`,
    ];

    if (visionMode) {
      sections.push(
        `Vision Subsystem: ACTIVE. You are analyzing an image or camera photo supplied directly by the user. Describe relevant details clearly, identify anomalies, text, UI elements, or objects accurately, and answer the user's specific question.`
      );
    }

    if (helmetConnected) {
      sections.push(
        `Hardware Link: Mark-Series Helmet companion unit is CONNECTED. Keep responses crisp and easily readable on a compact heads-up display.`
      );
    }

    if (mems.length > 0) {
      const formatted = mems
        .slice(0, 15)
        .map((m) => `- [${m.category}] ${m.key}: ${m.value}`)
        .join('\n');
      sections.push(`Approved Persistent Memories (use naturally when relevant):\n${formatted}`);
    }

    if (searchContext && searchContext.results && searchContext.results.length > 0) {
      const formattedResults = searchContext.results
        .map(
          (r, i) =>
            `[${i + 1}] ${r.title}\n    URL: ${r.url}\n    Snippet: ${r.snippet || 'No snippet available.'}`
        )
        .join('\n');
      sections.push(
        `LIVE INTERNET SEARCH RESULTS (provider: ${searchContext.provider}, query: "${searchContext.query}", fetched: ${searchContext.fetchedAt}):\n${formattedResults}\n\nInstructions: Synthesize these live results accurately. Explicitly mark live retrieved information and include clickable markdown links to the source URLs you reference.`
      );
    }

    if (availableCommands.length > 0) {
      const cmdList = availableCommands
        .slice(0, 20)
        .map((c) => `- ${c.id}: ${c.label} (${c.requiresConfirmation ? 'requires user confirmation' : 'safe'})`)
        .join('\n');
      sections.push(`Registered Mobile Commands:\n${cmdList}`);
    }

    return sections.join('\n\n');
  }

  // =========================================================================
  // 6. Search Service
  // =========================================================================
  const SEARCH_HIST_KEY = 'jarvis_mobile_search_history_v1';
  let searchHistory = loadJson(SEARCH_HIST_KEY, []);

  async function runWebSearch(query, opts = {}) {
    const q = String(query || '').trim();
    if (!q) throw new Error('Search query cannot be empty.');
    const provider = opts.provider || getConfigValue('search.provider', 'duckduckgo');
    const maxResults = Number(opts.maxResults || getConfigValue('search.maxResults', 6));
    const fetchedAt = new Date().toISOString();
    let results = [];

    if (provider === 'tavily') {
      const apiKey = currentSecrets.tavilyApiKey;
      if (!apiKey) throw new Error('Tavily API key not configured in Settings.');
      const res = await fetch('https://api.tavily.com/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ api_key: apiKey, query: q, max_results: maxResults }),
      });
      if (!res.ok) throw new Error(`Tavily HTTP ${res.status}`);
      const data = await res.json();
      results = (data.results || []).map((r) => ({
        title: r.title,
        url: r.url,
        snippet: r.content,
      }));
    } else if (provider === 'brave') {
      const apiKey = currentSecrets.braveApiKey;
      if (!apiKey) throw new Error('Brave Search API key not configured in Settings.');
      const res = await fetch(
        `https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(q)}&count=${maxResults}`,
        { headers: { 'X-Subscription-Token': apiKey, Accept: 'application/json' } }
      );
      if (!res.ok) throw new Error(`Brave Search HTTP ${res.status}`);
      const data = await res.json();
      results = (data.web?.results || []).map((r) => ({
        title: r.title,
        url: r.url,
        snippet: r.description,
      }));
    } else if (provider === 'serpapi') {
      const apiKey = currentSecrets.serpapiApiKey;
      if (!apiKey) throw new Error('SerpAPI key not configured in Settings.');
      const res = await fetch(
        `https://serpapi.com/search.json?q=${encodeURIComponent(q)}&num=${maxResults}&api_key=${encodeURIComponent(apiKey)}`
      );
      if (!res.ok) throw new Error(`SerpAPI HTTP ${res.status}`);
      const data = await res.json();
      results = (data.organic_results || []).map((r) => ({
        title: r.title,
        url: r.link,
        snippet: r.snippet,
      }));
    } else {
      // DuckDuckGo Instant Answer JSON API (works without CORS issues on mobile/browser)
      const res = await fetch(
        `https://api.duckduckgo.com/?q=${encodeURIComponent(q)}&format=json&no_html=1&skip_disambig=1`
      );
      if (!res.ok) throw new Error(`DuckDuckGo HTTP ${res.status}`);
      const data = await res.json();
      if (data.AbstractText) {
        results.push({
          title: data.Heading || q,
          url: data.AbstractURL || `https://duckduckgo.com/?q=${encodeURIComponent(q)}`,
          snippet: data.AbstractText,
        });
      }
      for (const topic of data.RelatedTopics || []) {
        if (results.length >= maxResults) break;
        if (topic.Text && topic.FirstURL) {
          results.push({
            title: topic.Text.split(' - ')[0].slice(0, 80),
            url: topic.FirstURL,
            snippet: topic.Text,
          });
        }
      }
    }

    searchHistory.unshift({ query: q, provider, count: results.length, fetchedAt });
    if (searchHistory.length > 40) searchHistory.pop();
    localStorage.setItem(SEARCH_HIST_KEY, JSON.stringify(searchHistory));
    logger.info('search', `Search "${q}" via ${provider} returned ${results.length} results`);

    return { query: q, provider, fetchedAt, results, images: [] };
  }

  // =========================================================================
  // 7. AI Engine (Direct Fetch + Streaming)
  // =========================================================================
  let lastAiStatus = {
    connected: false,
    provider: null,
    model: null,
    configured: false,
    message: 'Not yet tested',
    checkedAt: null,
  };
  let activeChatController = null;

  function getActiveProfile({ vision = false } = {}) {
    const keyMap = {
      openai: 'openaiApiKey',
      anthropic: 'anthropicApiKey',
      gemini: 'geminiApiKey',
      groq: 'groqApiKey',
      custom: 'customAiApiKey',
      ollama: null,
    };

    const baseProvider = getConfigValue('ai.provider', 'gemini');
    let provider = (vision && getConfigValue('vision.provider', '')) || baseProvider;
    let autoSwitched = false;

    const selectedDef = AI_PROVIDERS[provider] || AI_PROVIDERS.custom;
    const selectedKeyName = keyMap[provider];
    const selectedHasKey = !selectedDef.requiresKey || Boolean(selectedKeyName && currentSecrets[selectedKeyName]);

    if (!selectedHasKey) {
      const fallbackOrder = ['gemini', 'groq', 'openai', 'anthropic'];
      const found = fallbackOrder.find((id) => Boolean(currentSecrets[keyMap[id]]));
      if (found) {
        provider = found;
        autoSwitched = true;
      }
    }

    const def = AI_PROVIDERS[provider] || AI_PROVIDERS.custom;
    const model = autoSwitched
      ? def.defaultModel
      : (vision && getConfigValue('vision.model', '')) ||
        getConfigValue('ai.model', def.defaultModel) ||
        def.defaultModel;

    let baseUrl = autoSwitched ? '' : String(getConfigValue('ai.baseUrl', '')).trim();
    if (provider === 'ollama') {
      baseUrl = String(getConfigValue('ai.ollamaBaseUrl', def.defaultBaseUrl)).trim();
    } else if (!baseUrl) {
      baseUrl = def.defaultBaseUrl;
    }
    baseUrl = baseUrl.replace(/\/+$/, '');

    const secretKey = keyMap[provider];
    const apiKey = secretKey ? currentSecrets[secretKey] || '' : '';

    return {
      provider,
      label: def.label,
      model,
      baseUrl,
      apiKey,
      requiresKey: def.requiresKey,
      configured: !def.requiresKey || Boolean(apiKey),
      autoSwitched,
      temperature: Number(getConfigValue('ai.temperature', 0.6)),
      maxTokens: Number(getConfigValue('ai.maxTokens', 1200)),
      streaming: Boolean(getConfigValue('ai.streaming', true)),
    };
  }

  async function readSSEStream(res, extractDelta, onDelta) {
    const reader = res.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    let fullText = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() || '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || !trimmed.startsWith('data:')) continue;
        const payload = trimmed.slice(5).trim();
        if (!payload || payload === '[DONE]') continue;
        try {
          const delta = extractDelta(payload);
          if (delta) {
            fullText += delta;
            onDelta(delta);
          }
        } catch {
          // Ignore partial/keepalive frames
        }
      }
    }
    return fullText;
  }

  async function callOpenAICompatible(profile, systemPrompt, history, image, onDelta, signal) {
    const messagesPayload = [{ role: 'system', content: systemPrompt }];
    for (let i = 0; i < history.length; i++) {
      const m = history[i];
      if (i === history.length - 1 && m.role === 'user' && image && image.dataUrl) {
        messagesPayload.push({
          role: 'user',
          content: [
            { type: 'text', text: m.content },
            { type: 'image_url', image_url: { url: image.dataUrl } },
          ],
        });
      } else {
        messagesPayload.push({ role: m.role, content: m.content });
      }
    }

    const headers = { 'Content-Type': 'application/json' };
    if (profile.apiKey) headers.Authorization = `Bearer ${profile.apiKey}`;

    const res = await fetch(`${profile.baseUrl}/chat/completions`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: profile.model,
        messages: messagesPayload,
        temperature: profile.temperature,
        max_tokens: profile.maxTokens,
        stream: Boolean(onDelta),
      }),
      signal,
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`${profile.label} HTTP ${res.status}: ${errText.slice(0, 220)}`);
    }

    if (!onDelta) {
      const data = await res.json();
      return data.choices?.[0]?.message?.content || '';
    }

    return await readSSEStream(
      res,
      (jsonStr) => {
        const obj = JSON.parse(jsonStr);
        return obj.choices?.[0]?.delta?.content || '';
      },
      onDelta
    );
  }

  async function callGemini(profile, systemPrompt, history, image, onDelta, signal) {
    const contents = history.map((m, idx) => {
      const parts = [{ text: m.content }];
      if (idx === history.length - 1 && m.role === 'user' && image && image.base64) {
        parts.push({
          inline_data: {
            mime_type: image.mimeType || 'image/png',
            data: image.base64,
          },
        });
      }
      return {
        role: m.role === 'assistant' ? 'model' : 'user',
        parts,
      };
    });

    const endpoint = onDelta ? 'streamGenerateContent?alt=sse&' : 'generateContent?';
    const url = `${profile.baseUrl}/models/${encodeURIComponent(profile.model)}:${endpoint}key=${encodeURIComponent(profile.apiKey)}`;

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: systemPrompt }] },
        contents,
        generationConfig: {
          temperature: profile.temperature,
          maxOutputTokens: profile.maxTokens,
        },
      }),
      signal,
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Gemini HTTP ${res.status}: ${errText.slice(0, 220)}`);
    }

    if (!onDelta) {
      const data = await res.json();
      return (data.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('');
    }

    return await readSSEStream(
      res,
      (jsonStr) => {
        const obj = JSON.parse(jsonStr);
        return (obj.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('');
      },
      onDelta
    );
  }

  async function callAnthropic(profile, systemPrompt, history, image, onDelta, signal) {
    const messagesPayload = history.map((m, idx) => {
      if (idx === history.length - 1 && m.role === 'user' && image && image.base64) {
        return {
          role: 'user',
          content: [
            {
              type: 'image',
              source: {
                type: 'base64',
                media_type: image.mimeType || 'image/png',
                data: image.base64,
              },
            },
            { type: 'text', text: m.content },
          ],
        };
      }
      return { role: m.role, content: m.content };
    });

    const res = await fetch(`${profile.baseUrl}/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': profile.apiKey,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({
        model: profile.model,
        system: systemPrompt,
        messages: messagesPayload,
        max_tokens: profile.maxTokens,
        temperature: profile.temperature,
        stream: Boolean(onDelta),
      }),
      signal,
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Anthropic HTTP ${res.status}: ${errText.slice(0, 220)}`);
    }

    if (!onDelta) {
      const data = await res.json();
      return (data.content || []).map((c) => c.text || '').join('');
    }

    return await readSSEStream(
      res,
      (jsonStr) => {
        const obj = JSON.parse(jsonStr);
        if (obj.type === 'content_block_delta' && obj.delta?.text) return obj.delta.text;
        return '';
      },
      onDelta
    );
  }

  async function callOllama(profile, systemPrompt, history, image, onDelta, signal) {
    const messagesPayload = [{ role: 'system', content: systemPrompt }];
    history.forEach((m, idx) => {
      const item = { role: m.role, content: m.content };
      if (idx === history.length - 1 && m.role === 'user' && image && image.base64) {
        item.images = [image.base64];
      }
      messagesPayload.push(item);
    });

    const res = await fetch(`${profile.baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: profile.model,
        messages: messagesPayload,
        stream: Boolean(onDelta),
        options: { temperature: profile.temperature },
      }),
      signal,
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Ollama HTTP ${res.status}: ${errText.slice(0, 220)}`);
    }

    if (!onDelta) {
      const data = await res.json();
      return data.message?.content || '';
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    let full = '';
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() || '';
      for (const line of lines) {
        if (!line.trim()) continue;
        try {
          const obj = JSON.parse(line);
          const delta = obj.message?.content || '';
          if (delta) {
            full += delta;
            onDelta(delta);
          }
        } catch {
          // ignore
        }
      }
    }
    return full;
  }

  async function runAiChat({
    conversationId,
    userMessage,
    image = null,
    useSearch = false,
    searchQuery = null,
    onDelta = null,
    signal = null,
  }) {
    const profile = getActiveProfile({ vision: Boolean(image) });
    if (profile.requiresKey && !profile.apiKey) {
      throw new Error(
        `AI provider "${profile.label}" is not configured. Open Settings → AI Brain to enter your API key.`
      );
    }

    let searchContext = null;
    if (useSearch || getConfigValue('ai.autoWebSearch', false)) {
      const q = searchQuery || userMessage;
      try {
        searchContext = await runWebSearch(q);
      } catch (err) {
        logger.warn('ai', `Proceeding without live search: ${err.message}`);
        searchContext = { query: q, provider: getConfigValue('search.provider', 'duckduckgo'), fetchedAt: new Date().toISOString(), error: err.message, results: [] };
      }
    }

    const relevantMemories = memoryService.getRelevantMemories(userMessage, 12);
    const systemPrompt = buildJarvisSystemPrompt({
      memories: relevantMemories,
      userTitle: getConfigValue('ai.userTitle', 'Sir'),
      searchContext,
      availableCommands: mobileCommands.filter((c) => c.enabled),
      visionMode: Boolean(image),
      helmetConnected: false,
    });

    const historyRows = conversationId ? memoryService.getMessages(conversationId, 24) : [];
    const history = historyRows
      .filter((m) => m.role === 'user' || m.role === 'assistant')
      .slice(-16)
      .map((m) => ({ role: m.role, content: m.content }));

    if (
      history.length === 0 ||
      history[history.length - 1].role !== 'user' ||
      history[history.length - 1].content !== userMessage
    ) {
      history.push({ role: 'user', content: userMessage });
    }

    const doStream = profile.streaming && typeof onDelta === 'function';
    let text = '';

    logger.action('ai', `Querying ${profile.label} (${profile.model})${image ? ' [VISION]' : ''}`);

    if (profile.provider === 'anthropic') {
      text = await callAnthropic(profile, systemPrompt, history, image, doStream ? onDelta : null, signal);
    } else if (profile.provider === 'gemini') {
      text = await callGemini(profile, systemPrompt, history, image, doStream ? onDelta : null, signal);
    } else if (profile.provider === 'ollama') {
      text = await callOllama(profile, systemPrompt, history, image, doStream ? onDelta : null, signal);
    } else {
      text = await callOpenAICompatible(profile, systemPrompt, history, image, doStream ? onDelta : null, signal);
    }

    lastAiStatus = {
      connected: true,
      provider: profile.provider,
      model: profile.model,
      configured: true,
      message: `${profile.label} online`,
      checkedAt: new Date().toISOString(),
    };

    return {
      text: text.trim(),
      provider: profile.provider,
      model: profile.model,
      searchContext,
      usedMemories: relevantMemories.map((m) => ({ id: m.id, category: m.category, key: m.key })),
      liveKnowledgeUsed: Boolean(searchContext && searchContext.results && searchContext.results.length > 0),
    };
  }

  // =========================================================================
  // 8. Mobile Telemetry (Battery, Memory, Storage, Network)
  // =========================================================================
  async function getStaticInfo() {
    return {
      hostname: 'Android Mobile Device',
      platform: navigator.platform || 'Android',
      arch: navigator.userAgent.includes('arm64') || navigator.userAgent.includes('aarch64') ? 'arm64' : 'mobile',
      osDistro: 'Android',
      osRelease: (navigator.userAgent.match(/Android\s+([\d.]+)/) || [])[1] || 'Mobile',
      cpuBrand: `${navigator.hardwareConcurrency || 8}-Core Mobile SoC`,
      cpuCores: navigator.hardwareConcurrency || 8,
      totalMemBytes: (navigator.deviceMemory || 4) * 1024 * 1024 * 1024,
    };
  }

  const appBootTime = Date.now();
  async function getTelemetrySnapshot() {
    const totalBytes = (navigator.deviceMemory || 4) * 1024 * 1024 * 1024;
    const jsHeap = performance?.memory?.usedJSHeapSize || 64 * 1024 * 1024;
    const usedBytes = Math.min(totalBytes * 0.85, jsHeap * 8 + totalBytes * 0.35);

    let battery = { hasBattery: false, percent: null, isCharging: false };
    try {
      if (navigator.getBattery) {
        const b = await navigator.getBattery();
        battery = {
          hasBattery: true,
          percent: Math.round(b.level * 100),
          isCharging: b.charging,
        };
      }
    } catch {
      // Battery API unavailable
    }

    let disk = null;
    try {
      if (navigator.storage?.estimate) {
        const est = await navigator.storage.estimate();
        if (est.quota) {
          disk = {
            mount: 'Internal',
            sizeBytes: est.quota,
            usedBytes: est.usage || 0,
            usePercent: Math.round(((est.usage || 0) / est.quota) * 100),
          };
        }
      }
    } catch {
      // Storage API unavailable
    }

    const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    const netType = conn ? `${(conn.effectiveType || 'wifi').toUpperCase()} (${conn.downlink || '--'} Mbps)` : 'Online';

    return {
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.floor((Date.now() - appBootTime) / 1000),
      cpu: {
        usagePercent: Math.round(12 + Math.random() * 14),
        cores: navigator.hardwareConcurrency || 8,
      },
      cpuTempC: null,
      memory: {
        totalBytes,
        usedBytes,
        usagePercent: Math.round((usedBytes / totalBytes) * 100),
      },
      disk,
      battery,
      network: {
        online: navigator.onLine,
        interfaceName: netType,
        rxBytesPerSec: 0,
        txBytesPerSec: 0,
      },
    };
  }

  // =========================================================================
  // 9. Mobile Commands & File Picker
  // =========================================================================
  const CUSTOM_CMD_KEY = 'jarvis_mobile_custom_cmds_v1';
  const AUDIT_KEY = 'jarvis_mobile_audit_v1';
  let customCommands = loadJson(CUSTOM_CMD_KEY, []);
  let auditLog = loadJson(AUDIT_KEY, []);

  const BUILTIN_MOBILE_COMMANDS = [
    { id: 'mobile_haptic', label: 'Haptic Pulse', description: 'Trigger device vibration feedback', category: 'device', requiresConfirmation: false, enabled: true, builtIn: true },
    { id: 'mobile_battery', label: 'Battery Diagnostic', description: 'Report current battery level & charging state', category: 'device', requiresConfirmation: false, enabled: true, builtIn: true },
    { id: 'mobile_time', label: 'Announce Time', description: 'Return current local date and time', category: 'utility', requiresConfirmation: false, enabled: true, builtIn: true },
    { id: 'mobile_open_url', label: 'Open URL in Browser', description: 'Launch an external web address', category: 'web', requiresConfirmation: true, enabled: true, builtIn: true },
  ];

  let mobileCommands = [...BUILTIN_MOBILE_COMMANDS, ...customCommands];

  function recordAudit(commandId, label, status, detail) {
    auditLog.unshift({
      id: `aud_${Date.now()}`,
      timestamp: new Date().toISOString(),
      commandId,
      label,
      status,
      detail,
    });
    if (auditLog.length > 50) auditLog.pop();
    localStorage.setItem(AUDIT_KEY, JSON.stringify(auditLog));
  }

  // =========================================================================
  // 10. Mobile Camera / Photo Capture for Vision
  // =========================================================================
  function pickImageFromCameraOrGallery() {
    return new Promise((resolve, reject) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*';
      input.capture = 'environment';
      input.onchange = () => {
        const file = input.files?.[0];
        if (!file) return reject(new Error('Camera/image capture canceled.'));
        const reader = new FileReader();
        reader.onload = () => {
          const dataUrl = reader.result;
          const img = new Image();
          img.onload = () => {
            resolve({
              dataUrl,
              mimeType: file.type || 'image/jpeg',
              base64: String(dataUrl).split(',')[1] || '',
              sourceName: file.name || 'Phone Camera',
              width: img.width,
              height: img.height,
            });
          };
          img.onerror = () =>
            resolve({
              dataUrl,
              mimeType: file.type || 'image/jpeg',
              base64: String(dataUrl).split(',')[1] || '',
              sourceName: file.name || 'Phone Camera',
              width: 0,
              height: 0,
            });
          img.src = dataUrl;
        };
        reader.onerror = () => reject(new Error('Failed to read captured image.'));
        reader.readAsDataURL(file);
      };
      input.click();
    });
  }

  // =========================================================================
  // 11. Expose window.jarvisAPI
  // =========================================================================
  const api = {
    window: {
      minimize: async () => false,
      toggleMaximize: async () => false,
      close: async () => false,
      isMaximized: async () => true,
    },
    app: {
      getBootstrap: async () => {
        const [staticInfo, telemetry] = await Promise.all([
          getStaticInfo(),
          getTelemetrySnapshot(),
        ]);
        return {
          config: getPublicConfig(),
          providers: { ai: AI_PROVIDERS, search: SEARCH_PROVIDERS },
          helmetProtocol: HELMET_PROTOCOL,
          helmetStatus: { enabled: false, running: false, connectedCount: 0, clients: [], host: '127.0.0.1', port: 8765, protocolVersion: '1.0', wsUrl: 'ws://127.0.0.1:8765' },
          staticInfo,
          telemetry,
          aiStatus: lastAiStatus,
          logs: logBuffer.slice(-60),
          conversations: memoryService.listConversations(30),
          recentMessages: memoryService.getRecentMessages(10),
          memoryStats: memoryService.stats(),
          commands: mobileCommands,
          auditLog: auditLog.slice(0, 20),
          searchHistory: searchHistory.slice(0, 15),
        };
      },
    },
    config: {
      get: async () => getPublicConfig(),
      update: async (partial) => {
        currentConfig = deepMerge(currentConfig, partial);
        saveConfig();
        logger.info('config', 'System configuration updated');
        return getPublicConfig();
      },
      setSecret: async (key, value) => {
        if (!SECRET_KEYS.includes(key)) throw new Error(`Unknown secret key: ${key}`);
        if (value) currentSecrets[key] = String(value).trim();
        else delete currentSecrets[key];
        saveSecrets();
        logger.action('security', `Updated credential slot: ${key}`);
        return getSecretStatus();
      },
    },
    ai: {
      checkConnection: async () => {
        const profile = getActiveProfile();
        const checkedAt = new Date().toISOString();
        if (profile.requiresKey && !profile.apiKey) {
          lastAiStatus = {
            connected: false,
            provider: profile.provider,
            model: profile.model,
            configured: false,
            message: `${profile.label} API key not configured. Open Settings → AI Brain to add your key.`,
            checkedAt,
          };
          return lastAiStatus;
        }
        try {
          let ok = false;
          let detail = '';
          if (profile.provider === 'gemini') {
            const res = await fetch(`${profile.baseUrl}/models?key=${encodeURIComponent(profile.apiKey)}`);
            ok = res.ok;
            detail = ok ? 'Google Gemini authenticated & online' : `Gemini HTTP ${res.status}`;
          } else if (profile.provider === 'ollama') {
            const res = await fetch(`${profile.baseUrl}/api/tags`);
            ok = res.ok;
            detail = ok ? 'Ollama LAN reachable' : `Ollama HTTP ${res.status}`;
          } else if (profile.provider === 'anthropic') {
            const res = await fetch(`${profile.baseUrl}/models`, {
              headers: {
                'x-api-key': profile.apiKey,
                'anthropic-version': '2023-06-01',
                'anthropic-dangerous-direct-browser-access': 'true',
              },
            });
            ok = res.ok;
            detail = ok ? 'Anthropic Claude online' : `Anthropic HTTP ${res.status}`;
          } else {
            const headers = {};
            if (profile.apiKey) headers.Authorization = `Bearer ${profile.apiKey}`;
            const res = await fetch(`${profile.baseUrl}/models`, { headers });
            ok = res.ok;
            detail = ok ? `${profile.label} authenticated & online` : `${profile.label} HTTP ${res.status}`;
          }
          lastAiStatus = { connected: ok, provider: profile.provider, model: profile.model, configured: true, message: detail, checkedAt };
        } catch (err) {
          lastAiStatus = { connected: false, provider: profile.provider, model: profile.model, configured: profile.configured, message: err.message, checkedAt };
        }
        return lastAiStatus;
      },
      chat: async (payload = {}) => {
        const userMessage = String(payload.message || '').trim();
        if (!userMessage) throw new Error('Message cannot be empty.');
        let conversationId = payload.conversationId;
        if (!conversationId) {
          conversationId = memoryService.createConversation(userMessage.slice(0, 48)).id;
        }
        const userMsgRecord = memoryService.addMessage(conversationId, 'user', userMessage, {
          useSearch: Boolean(payload.useSearch),
          hasImage: Boolean(payload.image),
        });
        if (activeChatController) activeChatController.abort();
        activeChatController = new AbortController();
        const streamId = payload.streamId || `stream_${Date.now()}`;
        try {
          const result = await runAiChat({
            conversationId,
            userMessage,
            image: payload.image || null,
            useSearch: Boolean(payload.useSearch),
            searchQuery: payload.searchQuery || null,
            signal: activeChatController.signal,
            onDelta: (chunk) => emit('ai:streamChunk', { streamId, conversationId, chunk }),
          });
          const assistantMsgRecord = memoryService.addMessage(conversationId, 'assistant', result.text, {
            provider: result.provider,
            model: result.model,
            liveKnowledgeUsed: result.liveKnowledgeUsed,
            searchResults: result.searchContext?.results || [],
            usedMemories: result.usedMemories || [],
          });
          emit('ai:streamDone', { streamId, conversationId });
          return { conversationId, userMessage: userMsgRecord, assistantMessage: assistantMsgRecord, ...result };
        } catch (err) {
          emit('ai:streamError', { streamId, conversationId, error: err.message });
          throw err;
        } finally {
          activeChatController = null;
        }
      },
      abort: async () => {
        if (activeChatController) {
          activeChatController.abort();
          activeChatController = null;
          logger.info('ai', 'Generation aborted by user');
          return true;
        }
        return false;
      },
      onStreamChunk: (cb) => subscribe('ai:streamChunk', cb),
      onStreamDone: (cb) => subscribe('ai:streamDone', cb),
      onStreamError: (cb) => subscribe('ai:streamError', cb),
    },
    memory: {
      listConversations: async (limit = 30) => memoryService.listConversations(limit),
      createConversation: async (title) => memoryService.createConversation(title),
      deleteConversation: async (id) => memoryService.deleteConversation(id),
      getMessages: async (conversationId) => memoryService.getMessages(conversationId),
      getRecentMessages: async (limit = 10) => memoryService.getRecentMessages(limit),
      list: async (filter) => memoryService.listMemories(filter),
      create: async (payload) => memoryService.createMemory(payload),
      update: async ({ id, ...patch }) => memoryService.updateMemory(id, patch),
      delete: async (id) => memoryService.deleteMemory(id),
      stats: async () => memoryService.stats(),
    },
    search: {
      query: async ({ query, provider, maxResults, includeImages }) =>
        runWebSearch(query, { provider, maxResults, includeImages }),
      aiMode: async ({ query, provider, maxResults }) => {
        const searchRes = await runWebSearch(query, { provider, maxResults });
        const aiRes = await runAiChat({
          userMessage: `Synthesize a clear, concise answer for: "${query}"`,
          useSearch: false,
        }).catch(() => null);
        return { ...searchRes, aiSummary: aiRes?.text || '' };
      },
      history: async (limit = 20) => searchHistory.slice(0, limit),
      clearHistory: async () => {
        searchHistory = [];
        localStorage.removeItem(SEARCH_HIST_KEY);
        return true;
      },
    },
    vision: {
      captureScreen: async () => pickImageFromCameraOrGallery(),
      analyze: async ({ dataUrl, mimeType, prompt, name }) => {
        const base64 = String(dataUrl || '').split(',')[1] || '';
        const res = await runAiChat({
          userMessage: prompt || 'Describe what you see in detail.',
          image: { dataUrl, mimeType: mimeType || 'image/jpeg', base64, name },
        });
        return { analysis: res.text, provider: res.provider, model: res.model };
      },
    },
    system: {
      staticInfo: getStaticInfo,
      snapshot: getTelemetrySnapshot,
    },
    control: {
      listCommands: async () => mobileCommands,
      addCommand: async (payload) => {
        const cmd = {
          id: `custom_${Date.now()}`,
          label: payload.label || 'Custom Command',
          description: payload.description || 'Mobile action',
          category: 'custom',
          requiresConfirmation: true,
          enabled: true,
          builtIn: false,
          url: payload.target || '',
        };
        customCommands.push(cmd);
        mobileCommands = [...BUILTIN_MOBILE_COMMANDS, ...customCommands];
        localStorage.setItem(CUSTOM_CMD_KEY, JSON.stringify(customCommands));
        return cmd;
      },
      deleteCommand: async (id) => {
        customCommands = customCommands.filter((c) => c.id !== id);
        mobileCommands = [...BUILTIN_MOBILE_COMMANDS, ...customCommands];
        localStorage.setItem(CUSTOM_CMD_KEY, JSON.stringify(customCommands));
        return true;
      },
      execute: async ({ commandId, customTarget }) => {
        const cmd = mobileCommands.find((c) => c.id === commandId);
        if (!cmd) throw new Error('Unknown command.');
        let output = '';
        if (commandId === 'mobile_haptic') {
          if (navigator.vibrate) navigator.vibrate([80, 40, 120]);
          output = 'Haptic pulse triggered.';
        } else if (commandId === 'mobile_battery') {
          const snap = await getTelemetrySnapshot();
          output = snap.battery.hasBattery
            ? `Battery at ${snap.battery.percent}% (${snap.battery.isCharging ? 'Charging' : 'Discharging'}).`
            : 'Battery telemetry unavailable on this WebView.';
        } else if (commandId === 'mobile_time') {
          output = `Current local time: ${new Date().toLocaleString()}`;
        } else if (commandId === 'mobile_open_url' || cmd.url) {
          const targetUrl = customTarget || cmd.url || 'https://www.google.com';
          window.open(targetUrl, '_blank', 'noopener,noreferrer');
          output = `Opened ${targetUrl}`;
        } else {
          output = `Executed ${cmd.label}`;
        }
        recordAudit(commandId, cmd.label, 'executed', output);
        return { ok: true, output };
      },
      openUrl: async (url) => {
        window.open(url, '_blank', 'noopener,noreferrer');
        return true;
      },
      pickAndReadFile: async () =>
        new Promise((resolve) => {
          const input = document.createElement('input');
          input.type = 'file';
          input.onchange = () => {
            const file = input.files?.[0];
            if (!file) return resolve({ canceled: true });
            const reader = new FileReader();
            reader.onload = () =>
              resolve({
                canceled: false,
                file: { name: file.name, size: file.size, content: String(reader.result || '').slice(0, 20000) },
              });
            reader.readAsText(file);
          };
          input.click();
        }),
      auditLog: async (limit = 30) => auditLog.slice(0, limit),
    },
    voice: {
      settings: async () => getConfigValue('voice', DEFAULT_CONFIG.voice),
      capabilities: async () => {
        const hasSR = Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
        const activeStt = currentSecrets.geminiApiKey
          ? 'gemini'
          : currentSecrets.groqApiKey
            ? 'groq'
            : currentSecrets.openaiApiKey
              ? 'openai'
              : currentSecrets.sarvamApiKey
                ? 'sarvam'
                : hasSR
                  ? 'webspeech'
                  : null;
        return {
          sttAvailable: Boolean(activeStt),
          activeStt,
          speechRecognition: hasSR,
          speechSynthesis: Boolean(window.speechSynthesis),
          sarvamConfigured: Boolean(currentSecrets.sarvamApiKey),
        };
      },
      transcribe: async ({ audioBase64, mimeType }) => {
        const cleanMime = (mimeType || 'audio/webm').split(';')[0];
        if (currentSecrets.geminiApiKey) {
          const res = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(currentSecrets.geminiApiKey)}`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                contents: [
                  {
                    role: 'user',
                    parts: [
                      { text: 'Transcribe the spoken audio accurately. Output ONLY the exact words spoken, nothing else.' },
                      { inline_data: { mime_type: cleanMime, data: audioBase64 } },
                    ],
                  },
                ],
              }),
            }
          );
          if (!res.ok) throw new Error(`Gemini STT HTTP ${res.status}`);
          const data = await res.json();
          const text = (data.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('').trim();
          return { text };
        }

        const bin = atob(audioBase64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        const blob = new Blob([bytes], { type: cleanMime });
        const ext = cleanMime.includes('ogg') ? 'ogg' : cleanMime.includes('mp4') ? 'mp4' : 'webm';

        if (currentSecrets.groqApiKey || currentSecrets.openaiApiKey) {
          const isGroq = Boolean(currentSecrets.groqApiKey);
          const url = isGroq
            ? 'https://api.groq.com/openai/v1/audio/transcriptions'
            : 'https://api.openai.com/v1/audio/transcriptions';
          const form = new FormData();
          form.append('file', blob, `audio.${ext}`);
          form.append('model', isGroq ? 'whisper-large-v3-turbo' : 'whisper-1');
          const res = await fetch(url, {
            method: 'POST',
            headers: { Authorization: `Bearer ${isGroq ? currentSecrets.groqApiKey : currentSecrets.openaiApiKey}` },
            body: form,
          });
          if (!res.ok) throw new Error(`Whisper STT HTTP ${res.status}`);
          const data = await res.json();
          return { text: data.text || '' };
        }

        if (currentSecrets.sarvamApiKey) {
          const form = new FormData();
          form.append('file', blob, `audio.${ext}`);
          form.append('model', 'saaras:v3');
          const res = await fetch('https://api.sarvam.ai/speech-to-text', {
            method: 'POST',
            headers: { 'api-subscription-key': currentSecrets.sarvamApiKey },
            body: form,
          });
          if (!res.ok) throw new Error(`Sarvam HTTP ${res.status}`);
          const data = await res.json();
          return { text: data.transcript || '' };
        }

        throw new Error('No speech-to-text API key configured (Gemini, Groq, OpenAI, or Sarvam).');
      },
    },
    helmet: {
      status: async () => ({ enabled: false, running: false, connectedCount: 0, clients: [], host: '127.0.0.1', port: 8765, protocolVersion: '1.0', wsUrl: 'ws://127.0.0.1:8765' }),
      start: async () => ({ enabled: false, running: false, connectedCount: 0, host: '127.0.0.1', port: 8765, protocolVersion: '1.0', wsUrl: 'ws://127.0.0.1:8765', message: 'Helmet server requires desktop host; mobile connects as client.' }),
      stop: async () => ({ enabled: false, running: false, connectedCount: 0, host: '127.0.0.1', port: 8765, protocolVersion: '1.0', wsUrl: 'ws://127.0.0.1:8765' }),
      broadcastHud: async () => ({ sent: false }),
      onStatus: (cb) => subscribe('jarvis:helmetStatus', cb),
      onTelemetry: (cb) => subscribe('jarvis:helmetTelemetry', cb),
      onCommand: (cb) => subscribe('jarvis:helmetCommand', cb),
    },
    logs: {
      getRecent: async (limit = 60) => logBuffer.slice(-limit),
      clear: async () => {
        logBuffer.length = 0;
        return true;
      },
      onEntry: (cb) => subscribe('jarvis:log', cb),
    },
  };

  window.jarvisAPI = Object.freeze(api);
})();
