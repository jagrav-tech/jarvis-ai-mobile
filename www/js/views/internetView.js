import { escapeHtml, formatTimeShort, renderMarkdownSafe } from '../utils.js';

export function mountInternetView(container, app) {
  container.innerHTML = `
    <div class="hud-panel" style="display:flex;flex-direction:column;min-height:0;">
      <div class="panel-header">
        <span class="panel-title">Global Information Radar · Google AI Mode</span>
        <div style="display:flex;gap:8px;align-items:center;">
          <label class="checkbox-row" style="margin:0;font-family:var(--font-mono);font-size:11px;">
            <input type="checkbox" id="web-ai-mode-toggle" checked />
            AI MODE
          </label>
          <label class="checkbox-row" style="margin:0;font-family:var(--font-mono);font-size:11px;">
            <input type="checkbox" id="web-images-toggle" checked />
            IMAGES
          </label>
          <span class="status-pill" id="net-provider-pill">TAVILY</span>
        </div>
      </div>
      <div class="panel-body" style="flex:1;display:flex;flex-direction:column;gap:10px;">
        <div class="search-bar-row">
          <input class="hud-input" id="web-query" placeholder="Search with Google AI Mode, live sources & images..." />
          <button class="btn-hud primary" id="web-ai-btn">✦ AI Mode</button>
          <button class="btn-hud" id="web-search-btn">Web Only</button>
          <button class="btn-hud" id="web-ask-ai-btn" title="Open full thread in AI Chat">Send to Chat</button>
        </div>

        <div id="web-scanning" class="radar-scanning hidden">
          <div class="mini-radar"></div>
          <div>
            <div class="display" style="font-size:12px;letter-spacing:0.16em;color:var(--accent);" id="web-scan-title">SCANNING GLOBAL NETWORK</div>
            <div class="mono" style="font-size:11px;color:var(--text-muted);">Retrieving live sources, images & AI overview...</div>
          </div>
        </div>

        <div id="web-results" style="flex:1;overflow-y:auto;"></div>
      </div>
    </div>

    <aside class="hud-panel" style="display:flex;flex-direction:column;min-height:0;">
      <div class="panel-header">
        <span class="panel-title">Search History</span>
        <button class="btn-hud sm danger" id="web-clear-history">Clear</button>
      </div>
      <div class="panel-body feed-list" id="web-history" style="flex:1;"></div>
    </aside>
  `;

  const queryEl = container.querySelector('#web-query');
  const resultsEl = container.querySelector('#web-results');
  const scanningEl = container.querySelector('#web-scanning');
  const scanTitleEl = container.querySelector('#web-scan-title');
  const historyEl = container.querySelector('#web-history');
  const provPill = container.querySelector('#net-provider-pill');
  const aiModeToggle = container.querySelector('#web-ai-mode-toggle');
  const imagesToggle = container.querySelector('#web-images-toggle');

  async function runSearch(query, { aiMode = null } = {}) {
    const q = String(query || queryEl.value).trim();
    if (!q) return;
    queryEl.value = q;
    const useAiMode = aiMode !== null ? aiMode : aiModeToggle.checked;

    scanTitleEl.textContent = useAiMode
      ? 'GOOGLE AI MODE — SYNTHESIZING OVERVIEW & IMAGES'
      : 'SCANNING GLOBAL NETWORK';
    scanningEl.classList.remove('hidden');
    resultsEl.innerHTML = '';
    app.setAssistantState('searching');

    try {
      const data = useAiMode
        ? await window.jarvisAPI.search.aiMode({ query: q })
        : await window.jarvisAPI.search.query({ query: q, includeImages: imagesToggle.checked });
      renderResults(data);
      await renderHistory();
    } catch (err) {
      resultsEl.innerHTML = `<div class="search-result-card" style="border-color:var(--danger);"><div style="color:var(--danger);font-family:var(--font-mono);font-size:12px;">${escapeHtml(err.message)}</div></div>`;
      app.toast(err.message, 'err');
    } finally {
      scanningEl.classList.add('hidden');
      app.setAssistantState('idle');
    }
  }

  function renderCitations(html, results) {
    return html.replace(/\[(\d+)\]/g, (match, numStr) => {
      const idx = Number(numStr) - 1;
      const src = results[idx];
      if (!src || !src.url) return match;
      return `<a class="ai-cite" href="#" data-url="${escapeHtml(src.url)}" title="${escapeHtml(src.title)}">${numStr}</a>`;
    });
  }

  function renderResults(data) {
    provPill.textContent = String(data.provider || 'tavily').toUpperCase();
    const results = data.results || [];
    const images = imagesToggle.checked ? data.images || [] : [];

    const header = `<div class="mono" style="font-size:10.5px;color:var(--online);margin-bottom:8px;">LIVE DATA · ${results.length} SOURCE(S) · ${images.length} IMAGE(S) · ${escapeHtml(data.provider)} · ${formatTimeShort(data.fetchedAt)}</div>`;
    const note = data.note
      ? `<div class="search-result-card" style="border-color:var(--warn);font-size:12.5px;color:var(--warn);">${escapeHtml(data.note)}</div>`
      : '';

    // Google AI Mode synthesized overview card
    let aiModeHtml = '';
    if (data.aiModeAnswer) {
      const rawHtml = renderMarkdownSafe(data.aiModeAnswer);
      const citedHtml = renderCitations(rawHtml, results);
      const providerBadge = `${data.aiModeProvider || 'ai'}${data.aiModeModel ? ` · ${data.aiModeModel}` : ''}${data.groundedByGoogle ? ' · GOOGLE GROUNDED' : ''}`;
      const followUpsHtml =
        Array.isArray(data.followUps) && data.followUps.length > 0
          ? `<div class="ai-followups">
               ${data.followUps
                 .map((q) => `<button class="quick-chip" data-followup="${escapeHtml(q)}">↳ ${escapeHtml(q)}</button>`)
                 .join('')}
             </div>`
          : '';
      aiModeHtml = `
        <div class="ai-mode-card">
          <div class="ai-mode-head">
            <span class="ai-mode-badge">✦ AI MODE OVERVIEW</span>
            <div style="display:flex;gap:6px;align-items:center;">
              <span class="status-pill ok">${escapeHtml(providerBadge.toUpperCase())}</span>
              <button class="btn-hud sm" id="ai-mode-speak">Speak</button>
            </div>
          </div>
          <div class="ai-mode-body selectable">${citedHtml}</div>
          ${followUpsHtml}
        </div>`;
    } else if (data.aiMode) {
      aiModeHtml = `
        <div class="search-result-card" style="border-color:var(--warn);font-size:12.5px;color:var(--text-secondary);">
          <strong style="color:var(--warn);">AI Mode Overview unavailable:</strong> Add a <strong>Google Gemini</strong>, <strong>Groq Cloud</strong>, or <strong>Tavily</strong> API key in <strong>Settings</strong> to generate live cited AI summaries.
        </div>`;
    }

    // Visual Image Gallery Strip
    let imagesHtml = '';
    if (images.length > 0) {
      imagesHtml = `
        <div class="web-images-section">
          <div class="mono" style="font-size:10px;color:var(--accent);letter-spacing:0.14em;margin-bottom:6px;">VISUAL RESULTS</div>
          <div class="web-images-grid">
            ${images
              .map(
                (im) => `
                <div class="web-img-card" data-url="${escapeHtml(im.sourceUrl || im.url)}" title="${escapeHtml(im.description || 'Open image source')}">
                  <img src="${escapeHtml(im.url)}" alt="${escapeHtml(im.description || 'search image')}" loading="lazy" />
                  <div class="web-img-cap">${escapeHtml(im.description || 'Image')}</div>
                </div>`
              )
              .join('')}
          </div>
        </div>`;
    }

    // Web source cards
    const cards = results
      .map(
        (r, i) => `
        <div class="search-result-card">
          <div style="display:flex;gap:8px;align-items:baseline;">
            <span class="status-pill" style="font-size:9.5px;padding:1px 6px;">${i + 1}</span>
            <a class="search-result-title" href="#" data-url="${escapeHtml(r.url)}">${escapeHtml(r.title)}</a>
          </div>
          <div class="search-result-url">${escapeHtml(r.url)}</div>
          <div style="font-size:13px;color:var(--text-secondary);">${escapeHtml(r.snippet || 'No preview snippet.')}</div>
        </div>`
      )
      .join('');

    resultsEl.innerHTML = header + note + aiModeHtml + imagesHtml + cards;

    // Bind links, image cards, follow-ups, speak button, broken image hide
    resultsEl.querySelectorAll('a[data-url], .web-img-card[data-url], a[data-external-url]').forEach((el) => {
      el.addEventListener('click', (e) => {
        e.preventDefault();
        const url = el.dataset.url || el.dataset.externalUrl;
        if (url) window.jarvisAPI.control.openUrl(url);
      });
    });
    resultsEl.querySelectorAll('img').forEach((img) => {
      img.addEventListener('error', () => {
        img.closest('.web-img-card')?.remove();
      });
    });
    resultsEl.querySelectorAll('button[data-followup]').forEach((btn) => {
      btn.addEventListener('click', () => runSearch(btn.dataset.followup, { aiMode: true }));
    });
    resultsEl.querySelector('#ai-mode-speak')?.addEventListener('click', () => {
      if (data.aiModeAnswer) app.audio.speak(data.aiModeAnswer, { force: true });
    });
  }

  async function renderHistory() {
    const prov = app.state.config?.search?.provider || 'tavily';
    provPill.textContent = prov.toUpperCase();
    const hist = await window.jarvisAPI.search.history(15);
    if (!hist.length) {
      historyEl.innerHTML = `<div class="feed-item"><div class="feed-text" style="color:var(--text-muted);">No searches yet.</div></div>`;
      return;
    }
    historyEl.innerHTML = hist
      .map(
        (h) => `
        <div class="feed-item clickable" data-q="${escapeHtml(h.query)}">
          <div class="feed-meta"><span>${escapeHtml(h.provider)} · ${h.results.length} hits</span><span>${formatTimeShort(h.created_at)}</span></div>
          <div class="feed-text">${escapeHtml(h.query)}</div>
        </div>`
      )
      .join('');
    historyEl.querySelectorAll('[data-q]').forEach((el) => {
      el.addEventListener('click', () => runSearch(el.dataset.q));
    });
  }

  container.querySelector('#web-ai-btn').addEventListener('click', () => runSearch(null, { aiMode: true }));
  container.querySelector('#web-search-btn').addEventListener('click', () => runSearch(null, { aiMode: false }));
  queryEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') runSearch();
  });
  container.querySelector('#web-ask-ai-btn').addEventListener('click', () => {
    const q = queryEl.value.trim();
    if (!q) return;
    app.switchView('chat');
    app.submitUserMessage(q, { useSearch: true });
  });
  container.querySelector('#web-clear-history').addEventListener('click', async () => {
    await window.jarvisAPI.search.clearHistory();
    renderHistory();
  });

  return { renderHistory, runSearch };
}
