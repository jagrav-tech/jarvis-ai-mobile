import { escapeHtml, formatTimeShort } from '../utils.js';

export function mountMemoryView(container, app) {
  container.innerHTML = `
    <div class="hud-panel" style="padding:12px;">
      <div class="memory-toolbar">
        <input class="hud-input" id="mem-search" placeholder="Search memories..." style="max-width:260px;" />
        <select class="hud-select" id="mem-filter-cat" style="max-width:170px;">
          <option value="all">All Categories</option>
          <option value="preference">Preference</option>
          <option value="fact">Fact</option>
          <option value="project">Project</option>
          <option value="routine">Routine</option>
          <option value="note">Note</option>
        </select>
        <span class="status-pill" id="mem-count-pill">0 items</span>
      </div>
    </div>

    <div class="hud-panel" style="padding:12px;">
      <div class="mono" style="font-size:11px;color:var(--accent);margin-bottom:8px;">SAVE USER-APPROVED MEMORY (sensitive secrets are automatically blocked)</div>
      <div style="display:grid;grid-template-columns:140px 200px 1fr auto;gap:8px;align-items:center;">
        <select class="hud-select" id="mem-cat">
          <option value="preference">Preference</option>
          <option value="fact">Fact</option>
          <option value="project">Project</option>
          <option value="routine">Routine</option>
          <option value="note">Note</option>
        </select>
        <input class="hud-input" id="mem-key" placeholder="Key (e.g. Preferred units)" />
        <input class="hud-input" id="mem-val" placeholder="Value (e.g. Metric system)" />
        <button class="btn-hud primary" id="mem-save-btn">Store</button>
      </div>
      <input type="hidden" id="mem-edit-id" value="" />
    </div>

    <div class="hud-panel" style="flex:1;min-height:0;display:flex;flex-direction:column;">
      <div class="panel-header"><span class="panel-title">Local SQLite Memory Vault</span></div>
      <div class="panel-body" style="flex:1;">
        <div class="memory-grid" id="mem-grid"></div>
      </div>
    </div>
  `;

  const searchEl = container.querySelector('#mem-search');
  const filterCatEl = container.querySelector('#mem-filter-cat');
  const gridEl = container.querySelector('#mem-grid');
  const countPill = container.querySelector('#mem-count-pill');

  const keyEl = container.querySelector('#mem-key');
  const valEl = container.querySelector('#mem-val');
  const catEl = container.querySelector('#mem-cat');
  const editIdEl = container.querySelector('#mem-edit-id');
  const saveBtn = container.querySelector('#mem-save-btn');

  async function refresh() {
    const items = await window.jarvisAPI.memory.list({
      category: filterCatEl.value,
      query: searchEl.value.trim(),
    });
    app.state.memoryStats = await window.jarvisAPI.memory.stats();
    app.views.core?.updateStatuses();
    countPill.textContent = `${items.length} item${items.length === 1 ? '' : 's'}`;

    if (items.length === 0) {
      gridEl.innerHTML = `<div style="color:var(--text-muted);font-size:13px;">No stored memories match this filter. Add a preference or context fact above.</div>`;
      return;
    }

    gridEl.innerHTML = items
      .map(
        (m) => `
        <div class="memory-card">
          <div class="memory-card-head">
            <span class="status-pill">${escapeHtml(m.category)}</span>
            <span class="mono" style="font-size:9.5px;color:var(--text-muted);">${formatTimeShort(m.updated_at)}</span>
          </div>
          <div class="memory-key">${escapeHtml(m.key)}</div>
          <div class="memory-val selectable">${escapeHtml(m.value)}</div>
          <div style="display:flex;gap:6px;margin-top:6px;">
            <button class="btn-hud sm" data-toggle="${m.id}" data-approved="${m.approved}">${m.approved ? 'Active' : 'Paused'}</button>
            <button class="btn-hud sm" data-edit="${m.id}">Edit</button>
            <button class="btn-hud sm danger" data-del="${m.id}">Delete</button>
          </div>
        </div>`
      )
      .join('');

    gridEl.querySelectorAll('button[data-del]').forEach((b) => {
      b.addEventListener('click', async () => {
        await window.jarvisAPI.memory.delete(Number(b.dataset.del));
        app.toast('Memory deleted.', 'info');
        refresh();
      });
    });

    gridEl.querySelectorAll('button[data-toggle]').forEach((b) => {
      b.addEventListener('click', async () => {
        const next = b.dataset.approved === '1' ? 0 : 1;
        await window.jarvisAPI.memory.update({ id: Number(b.dataset.toggle), approved: next });
        refresh();
      });
    });

    gridEl.querySelectorAll('button[data-edit]').forEach((b) => {
      b.addEventListener('click', () => {
        const item = items.find((x) => x.id === Number(b.dataset.edit));
        if (!item) return;
        editIdEl.value = String(item.id);
        catEl.value = item.category;
        keyEl.value = item.key;
        valEl.value = item.value;
        saveBtn.textContent = 'Update';
        keyEl.focus();
      });
    });
  }

  saveBtn.addEventListener('click', async () => {
    try {
      if (editIdEl.value) {
        await window.jarvisAPI.memory.update({
          id: Number(editIdEl.value),
          category: catEl.value,
          key: keyEl.value,
          value: valEl.value,
        });
        app.toast('Memory updated.', 'ok');
      } else {
        await window.jarvisAPI.memory.create({
          category: catEl.value,
          key: keyEl.value,
          value: valEl.value,
        });
        app.toast('Memory saved to local vault.', 'ok');
      }
      editIdEl.value = '';
      keyEl.value = '';
      valEl.value = '';
      saveBtn.textContent = 'Store';
      refresh();
    } catch (err) {
      app.toast(err.message, 'err');
    }
  });

  searchEl.addEventListener('input', refresh);
  filterCatEl.addEventListener('change', refresh);

  function prefill(valueText) {
    editIdEl.value = '';
    saveBtn.textContent = 'Store';
    catEl.value = 'note';
    keyEl.value = 'Saved Insight';
    valEl.value = valueText;
    keyEl.focus();
  }

  return { refresh, prefill };
}
