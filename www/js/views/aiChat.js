import { escapeHtml, renderMarkdownSafe, formatTimeShort } from '../utils.js';

export function mountAiChatView(container, app) {
  container.innerHTML = `
    <aside class="hud-panel chat-sessions">
      <div class="panel-header">
        <span class="panel-title">Sessions</span>
        <button class="btn-hud sm primary" id="chat-new-btn">+ New</button>
      </div>
      <div id="chat-session-list" style="flex:1;overflow-y:auto;"></div>
    </aside>

    <section class="hud-panel chat-main">
      <div class="panel-header">
        <span class="panel-title" id="chat-active-title">AI Neural Link</span>
        <div style="display:flex;gap:8px;align-items:center;">
          <span class="status-pill" id="chat-provider-pill">--</span>
          <button class="btn-hud sm danger hidden" id="chat-abort-btn">Abort</button>
        </div>
      </div>
      <div class="chat-messages" id="chat-messages"></div>
    </section>
  `;

  const sessionListEl = container.querySelector('#chat-session-list');
  const messagesEl = container.querySelector('#chat-messages');
  const titleEl = container.querySelector('#chat-active-title');
  const provPill = container.querySelector('#chat-provider-pill');
  const abortBtn = container.querySelector('#chat-abort-btn');

  let streamingBubble = null;

  container.querySelector('#chat-new-btn').addEventListener('click', async () => {
    await app.newConversation();
    renderSessions();
    renderMessages([]);
  });

  abortBtn.addEventListener('click', () => {
    window.jarvisAPI.ai.abort();
    abortBtn.classList.add('hidden');
  });

  messagesEl.addEventListener('click', (e) => {
    const link = e.target.closest('a[data-external-url]');
    if (link) {
      e.preventDefault();
      window.jarvisAPI.control.openUrl(link.dataset.externalUrl);
      return;
    }
    const speakBtn = e.target.closest('button[data-speak]');
    if (speakBtn) {
      app.audio.speak(speakBtn.dataset.speak, { force: true });
      return;
    }
    const memBtn = e.target.closest('button[data-save-memory]');
    if (memBtn) {
      app.switchView('memory');
      app.views.memory?.prefill(memBtn.dataset.saveMemory.slice(0, 180));
    }
  });

  function renderSessions() {
    const convs = app.state.conversations || [];
    const activeId = app.state.activeConversationId;
    if (convs.length === 0) {
      sessionListEl.innerHTML = `<div style="padding:14px;font-size:12px;color:var(--text-muted);">No saved conversations yet. Start typing below.</div>`;
      return;
    }
    sessionListEl.innerHTML = convs
      .map(
        (c) => `
        <div class="session-item ${c.id === activeId ? 'active' : ''}" data-id="${escapeHtml(c.id)}">
          <div style="min-width:0;flex:1;">
            <div class="session-title">${escapeHtml(c.title)}</div>
            <div class="session-sub">${c.message_count || 0} msgs · ${formatTimeShort(c.updated_at)}</div>
          </div>
          <button class="btn-hud sm danger" data-del="${escapeHtml(c.id)}" title="Delete session">✕</button>
        </div>`
      )
      .join('');

    sessionListEl.querySelectorAll('.session-item').forEach((el) => {
      el.addEventListener('click', (e) => {
        if (e.target.closest('button[data-del]')) return;
        app.openConversation(el.dataset.id);
      });
    });
    sessionListEl.querySelectorAll('button[data-del]').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        await window.jarvisAPI.memory.deleteConversation(btn.dataset.del);
        await app.refreshConversations();
        if (app.state.activeConversationId === btn.dataset.del) {
          app.state.activeConversationId = null;
          renderMessages([]);
        }
        renderSessions();
      });
    });
  }

  function renderMessages(messages = []) {
    const cfg = app.state.config?.ai;
    provPill.textContent = cfg ? `${cfg.provider.toUpperCase()} · ${cfg.model}` : '--';

    const active = (app.state.conversations || []).find((c) => c.id === app.state.activeConversationId);
    titleEl.textContent = active ? active.title : 'AI Neural Link';

    if (!messages.length) {
      messagesEl.innerHTML = `
        <div style="margin:auto;text-align:center;max-width:460px;padding:24px;">
          <div class="display" style="color:var(--accent);letter-spacing:0.2em;font-size:15px;margin-bottom:8px;">J.A.R.V.I.S. READY</div>
          <p style="color:var(--text-secondary);font-size:13.5px;">
            Speak or type in the command dock below. Toggle <strong>WEB</strong> to ground replies with live internet sources.
          </p>
        </div>`;
      return;
    }

    messagesEl.innerHTML = messages.map((m) => buildMessageHtml(m)).join('');
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  function buildMessageHtml(m) {
    const isUser = m.role === 'user';
    const meta = m.meta || {};
    const badges = [];
    if (!isUser && meta.provider) {
      badges.push(`<span class="status-pill">${escapeHtml(meta.provider)} / ${escapeHtml(meta.model || '')}</span>`);
    }
    if (!isUser && meta.liveKnowledgeUsed) {
      badges.push(`<span class="status-pill ok">LIVE WEB</span>`);
    } else if (!isUser) {
      badges.push(`<span class="status-pill">MODEL KNOWLEDGE</span>`);
    }
    if (!isUser && Array.isArray(meta.usedMemories) && meta.usedMemories.length > 0) {
      badges.push(`<span class="status-pill">${meta.usedMemories.length} MEM</span>`);
    }

    const sourcesHtml =
      Array.isArray(meta.searchResults) && meta.searchResults.length > 0
        ? `<div style="margin-top:8px;padding-top:6px;border-top:1px dashed var(--border-thin);font-size:11.5px;color:var(--text-muted);">
             <div class="mono" style="margin-bottom:3px;font-size:10px;color:var(--accent);">SOURCES</div>
             ${meta.searchResults
               .slice(0, 4)
               .map(
                 (r) =>
                   `<div>• <a href="#" data-external-url="${escapeHtml(r.url)}">${escapeHtml(r.title)}</a> <span class="mono">(${escapeHtml(r.source || '')})</span></div>`
               )
               .join('')}
           </div>`
        : '';

    const actions = !isUser
      ? `<button class="btn-hud sm" data-speak="${escapeHtml(m.content)}">Speak</button>
         <button class="btn-hud sm" data-save-memory="${escapeHtml(m.content)}">Save Memory</button>`
      : '';

    return `
      <div class="chat-msg ${isUser ? 'user' : 'assistant'}">
        <div class="chat-msg-head">
          <span>${isUser ? 'USER' : 'J.A.R.V.I.S.'}</span>
          <span>${formatTimeShort(m.created_at)}</span>
        </div>
        <div class="chat-msg-body selectable">${renderMarkdownSafe(m.content)}${sourcesHtml}</div>
        ${badges.length || actions ? `<div class="chat-msg-footer">${badges.join('')}${actions}</div>` : ''}
      </div>
    `;
  }

  function appendUserBubble(text) {
    if (messagesEl.querySelector('div[style*="margin:auto"]')) {
      messagesEl.innerHTML = '';
    }
    messagesEl.insertAdjacentHTML(
      'beforeend',
      buildMessageHtml({ role: 'user', content: text, created_at: new Date().toISOString() })
    );
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  function beginAssistantStream() {
    abortBtn.classList.remove('hidden');
    const wrap = document.createElement('div');
    wrap.className = 'chat-msg assistant';
    wrap.innerHTML = `
      <div class="chat-msg-head"><span>J.A.R.V.I.S.</span><span class="mono">STREAMING...</span></div>
      <div class="chat-msg-body selectable"><span style="color:var(--accent);">Processing neural response...</span></div>
    `;
    messagesEl.appendChild(wrap);
    messagesEl.scrollTop = messagesEl.scrollHeight;
    streamingBubble = { el: wrap, body: wrap.querySelector('.chat-msg-body'), text: '' };
  }

  function pushStreamChunk(chunk) {
    if (!streamingBubble) return;
    streamingBubble.text += chunk;
    streamingBubble.body.innerHTML = renderMarkdownSafe(streamingBubble.text);
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  function endAssistantStream() {
    abortBtn.classList.add('hidden');
    streamingBubble = null;
  }

  return {
    renderSessions,
    renderMessages,
    appendUserBubble,
    beginAssistantStream,
    pushStreamChunk,
    endAssistantStream,
  };
}
