import { renderMarkdownSafe, escapeHtml } from '../utils.js';

export function mountVisionView(container, app) {
  container.innerHTML = `
    <div class="hud-panel" style="display:flex;flex-direction:column;min-height:0;">
      <div class="panel-header">
        <span class="panel-title">Optical Input (Screenshot / Image)</span>
        <div style="display:flex;gap:8px;">
          <button class="btn-hud sm primary" id="vis-capture-btn">Capture Screen</button>
          <button class="btn-hud sm" id="vis-upload-btn">Upload Image</button>
          <button class="btn-hud sm danger hidden" id="vis-clear-btn">Clear</button>
        </div>
      </div>
      <div class="panel-body" style="flex:1;display:flex;flex-direction:column;gap:12px;">
        <input type="file" id="vis-file-input" accept="image/png,image/jpeg,image/webp" class="hidden" />
        <div class="vision-dropzone" id="vis-dropzone">
          <div class="mono" style="color:var(--accent);">DROP PNG / JPEG / WEBP HERE</div>
          <div style="font-size:12.5px;color:var(--text-muted);">Or click "Capture Screen" to analyze your live desktop display.</div>
        </div>

        <div class="form-group" style="margin:0;">
          <label class="form-label">Analysis Directive</label>
          <div class="form-row">
            <input class="hud-input" id="vis-prompt" value="Describe what you see in detail and highlight anything important." />
            <button class="btn-hud primary" id="vis-analyze-btn" disabled>Analyze</button>
          </div>
        </div>

        <label class="checkbox-row" style="margin:0;">
          <input type="checkbox" id="vis-camera-lock" checked />
          Helmet Camera Privacy Lock (blocks remote helmet camera frames until unlocked)
        </label>
      </div>
    </div>

    <div class="hud-panel" style="display:flex;flex-direction:column;min-height:0;">
      <div class="panel-header">
        <span class="panel-title">Vision AI Assessment</span>
        <span class="status-pill" id="vis-model-pill">--</span>
      </div>
      <div class="panel-body selectable" id="vis-output" style="flex:1;">
        <div style="color:var(--text-muted);font-size:13.5px;">
          Capture a screenshot or upload an image, then press <strong>Analyze</strong>. Uses your configured vision-capable AI provider (OpenAI, Anthropic, Gemini, or local Ollama LLaVA).
        </div>
      </div>
    </div>
  `;

  let currentImage = null;
  const dropzone = container.querySelector('#vis-dropzone');
  const fileInput = container.querySelector('#vis-file-input');
  const analyzeBtn = container.querySelector('#vis-analyze-btn');
  const clearBtn = container.querySelector('#vis-clear-btn');
  const outputEl = container.querySelector('#vis-output');
  const camLock = container.querySelector('#vis-camera-lock');

  function setImage(dataUrl, name, mimeType) {
    currentImage = { dataUrl, name, mimeType };
    const safeName = escapeHtml(name);
    dropzone.innerHTML = `<img src="${dataUrl}" alt="${safeName}" /><div class="mono" style="font-size:10.5px;color:var(--text-muted);">${safeName}</div>`;
    analyzeBtn.disabled = false;
    clearBtn.classList.remove('hidden');
  }

  function resetImage() {
    currentImage = null;
    dropzone.innerHTML = `<div class="mono" style="color:var(--accent);">DROP PNG / JPEG / WEBP HERE</div><div style="font-size:12.5px;color:var(--text-muted);">Or click "Capture Screen" to analyze your live desktop display.</div>`;
    analyzeBtn.disabled = true;
    clearBtn.classList.add('hidden');
  }

  function loadFile(file) {
    if (!file || !file.type.startsWith('image/')) {
      app.toast('Please select a PNG, JPEG, or WEBP image.', 'warn');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setImage(reader.result, file.name, file.type);
    reader.readAsDataURL(file);
  }

  container.querySelector('#vis-capture-btn').addEventListener('click', async () => {
    try {
      const cap = await window.jarvisAPI.vision.captureScreen();
      setImage(cap.dataUrl, `${cap.sourceName} (${cap.width}x${cap.height})`, cap.mimeType);
      app.toast('Desktop screenshot captured.', 'ok');
    } catch (err) {
      app.toast(err.message, 'err');
    }
  });

  container.querySelector('#vis-upload-btn').addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', () => loadFile(fileInput.files[0]));
  clearBtn.addEventListener('click', resetImage);

  dropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropzone.classList.add('dragover');
  });
  dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
  dropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropzone.classList.remove('dragover');
    loadFile(e.dataTransfer.files[0]);
  });

  camLock.addEventListener('change', async () => {
    app.state.config = await window.jarvisAPI.config.update({
      vision: { cameraPrivacyLocked: camLock.checked },
    });
    app.toast(camLock.checked ? 'Helmet camera privacy lock enabled.' : 'Helmet camera stream unlocked.', 'info');
  });

  analyzeBtn.addEventListener('click', async () => {
    if (!currentImage) return;
    analyzeBtn.disabled = true;
    app.setAssistantState('vision_analysis');
    outputEl.innerHTML = `<div class="radar-scanning"><div class="mini-radar"></div><div class="mono" style="color:var(--accent);">ANALYZING VISUAL DATA...</div></div>`;
    try {
      const res = await window.jarvisAPI.vision.analyze({
        dataUrl: currentImage.dataUrl,
        mimeType: currentImage.mimeType,
        name: currentImage.name,
        prompt: container.querySelector('#vis-prompt').value.trim(),
      });
      container.querySelector('#vis-model-pill').textContent = `${res.provider} / ${res.model}`;
      outputEl.innerHTML = renderMarkdownSafe(res.text);
      app.audio.speak(res.text);
      app.toast('Vision analysis complete.', 'ok');
    } catch (err) {
      outputEl.innerHTML = `<div style="color:var(--danger);font-family:var(--font-mono);font-size:12.5px;">${escapeHtml(err.message)}</div>`;
      app.toast(err.message, 'err');
    } finally {
      analyzeBtn.disabled = false;
      app.setAssistantState('idle');
    }
  });

  function sync() {
    const cfg = app.state.config;
    if (!cfg) return;
    camLock.checked = cfg.vision?.cameraPrivacyLocked !== false;
    const prov = cfg.vision?.provider || cfg.ai?.provider || '--';
    const mod = cfg.vision?.model || cfg.ai?.model || '--';
    container.querySelector('#vis-model-pill').textContent = `${prov} / ${mod}`;
  }

  return { sync };
}
