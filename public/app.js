const state = {
  templates: { builtin: [], custom: [] },
  samples: [],
  pendingFiles: [],
  batchResults: [],
  activeResultIndex: 0,
  history: [],
  hasServerGeminiKey: false,
  geminiKey: localStorage.getItem('docuextract_gemini_key') || '',
  geminiModel: localStorage.getItem('docuextract_gemini_model') || 'gemini-2.5-flash',
  previewUrls: {}
};

// DOM Elements
const els = {
  navTabs: document.querySelectorAll('.nav-tab'),
  views: document.querySelectorAll('.view'),
  historyBadge: document.getElementById('historyBadge'),
  aiDot: document.getElementById('aiDot'),
  settingsBtn: document.getElementById('settingsBtn'),
  settingsModal: document.getElementById('settingsModal'),
  closeSettingsBtn: document.getElementById('closeSettingsBtn'),
  geminiKeyInput: document.getElementById('geminiKeyInput'),
  geminiModelInput: document.getElementById('geminiModelInput'),
  serverKeyNotice: document.getElementById('serverKeyNotice'),
  saveSettingsBtn: document.getElementById('saveSettingsBtn'),
  clearSettingsBtn: document.getElementById('clearSettingsBtn'),

  templateSelect: document.getElementById('templateSelect'),
  ocrLangSelect: document.getElementById('ocrLangSelect'),
  themeToggleBtn: document.getElementById('themeToggleBtn'),
  useAiToggle: document.getElementById('useAiToggle'),
  dropzone: document.getElementById('dropzone'),
  fileInput: document.getElementById('fileInput'),
  browseBtn: document.getElementById('browseBtn'),
  fileList: document.getElementById('fileList'),
  extractBtn: document.getElementById('extractBtn'),
  sampleButtons: document.getElementById('sampleButtons'),
  statusMessage: document.getElementById('statusMessage'),

  activeDocMeta: document.getElementById('activeDocMeta'),
  activeStatusSelect: document.getElementById('activeStatusSelect'),
  maskPiiToggle: document.getElementById('maskPiiToggle'),
  reextractBtn: document.getElementById('reextractBtn'),
  exportCsvBtn: document.getElementById('exportCsvBtn'),
  exportXlsxBtn: document.getElementById('exportXlsxBtn'),
  exportJsonBtn: document.getElementById('exportJsonBtn'),
  batchSwitcher: document.getElementById('batchSwitcher'),
  emptyResults: document.getElementById('emptyResults'),
  resultsContent: document.getElementById('resultsContent'),
  notesBanner: document.getElementById('notesBanner'),
  validationPanel: document.getElementById('validationPanel'),
  fieldsCountLabel: document.getElementById('fieldsCountLabel'),
  fieldFilterInput: document.getElementById('fieldFilterInput'),
  subtabs: document.querySelectorAll('.subtab'),
  subtabPanes: document.querySelectorAll('.subtab-pane'),
  fieldsGrid: document.getElementById('fieldsGrid'),
  itemsCount: document.getElementById('itemsCount'),
  tableSubtitle: document.getElementById('tableSubtitle'),
  lineItemsTableHead: document.getElementById('lineItemsTableHead'),
  lineItemsTableBody: document.querySelector('#lineItemsTable tbody'),
  docPreviewBox: document.getElementById('docPreviewBox'),
  addLineItemBtn: document.getElementById('addLineItemBtn'),
  rawJsonOutput: document.getElementById('rawJsonOutput'),
  copyJsonBtn: document.getElementById('copyJsonBtn'),
  parseMethodLabel: document.getElementById('parseMethodLabel'),
  rawTextOutput: document.getElementById('rawTextOutput'),

  schemaFormTitle: document.getElementById('schemaFormTitle'),
  schemaId: document.getElementById('schemaId'),
  schemaName: document.getElementById('schemaName'),
  schemaDesc: document.getElementById('schemaDesc'),
  schemaHasItems: document.getElementById('schemaHasItems'),
  schemaFieldsList: document.getElementById('schemaFieldsList'),
  addSchemaFieldBtn: document.getElementById('addSchemaFieldBtn'),
  saveSchemaBtn: document.getElementById('saveSchemaBtn'),
  resetSchemaBtn: document.getElementById('resetSchemaBtn'),
  savedSchemasList: document.getElementById('savedSchemasList'),

  historySearch: document.getElementById('historySearch'),
  historyStatusFilter: document.getElementById('historyStatusFilter'),
  historyTableBody: document.querySelector('#historyTable tbody'),
  exportAllCsvBtn: document.getElementById('exportAllCsvBtn'),
  exportAllXlsxBtn: document.getElementById('exportAllXlsxBtn'),
  kpiDocs: document.getElementById('kpiDocs'),
  kpiQuality: document.getElementById('kpiQuality'),
  kpiFields: document.getElementById('kpiFields'),
  kpiItems: document.getElementById('kpiItems'),
  typeBreakdown: document.getElementById('typeBreakdown')
};

function getAuthHeaders() {
  const headers = {};
  if (state.geminiKey) headers['x-gemini-api-key'] = state.geminiKey;
  if (state.geminiModel) headers['x-gemini-model'] = state.geminiModel;
  return headers;
}

function updateAiIndicator() {
  const ready = Boolean(state.geminiKey || state.hasServerGeminiKey);
  els.aiDot.className = `status-dot ${ready ? 'on' : 'off'}`;
}

function setStatus(msg, isError = false) {
  if (!msg) {
    els.statusMessage.classList.add('hidden');
    return;
  }
  els.statusMessage.textContent = msg;
  els.statusMessage.className = `status-banner${isError ? ' error' : ''}`;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// --- Initialization ---
async function init() {
  if (localStorage.getItem('docuextract_theme') === 'dark') {
    document.body.classList.add('dark');
    if (els.themeToggleBtn) els.themeToggleBtn.textContent = 'Light';
  }
  bindEvents();
  resetSchemaForm();

  try {
    const healthRes = await fetch('/api/health');
    const health = await healthRes.json();
    state.hasServerGeminiKey = Boolean(health.hasServerGeminiKey);
    if (!localStorage.getItem('docuextract_gemini_model') && health.defaultModel) {
      state.geminiModel = health.defaultModel;
    }
    updateAiIndicator();
    if (state.hasServerGeminiKey) {
      els.serverKeyNotice.textContent = 'A server-side GEMINI_API_KEY is configured in .env.';
      els.serverKeyNotice.classList.remove('hidden');
    }
  } catch {}

  await Promise.all([loadTemplates(), loadSamples(), loadHistory()]);
}

async function loadTemplates() {
  const res = await fetch('/api/templates');
  state.templates = await res.json();
  renderTemplateSelect();
  renderSavedSchemas();
}

async function loadSamples() {
  const res = await fetch('/api/samples');
  const data = await res.json();
  state.samples = data.samples || [];
  els.sampleButtons.innerHTML = state.samples
    .map(
      (s) => `
      <button type="button" class="sample-btn" data-sample-id="${escapeHtml(s.id)}">
        <span>${escapeHtml(s.title)}</span>
        <span class="pill">${escapeHtml(s.type.replace('_', ' '))}</span>
      </button>
    `
    )
    .join('');

  els.sampleButtons.querySelectorAll('.sample-btn').forEach((btn) => {
    btn.addEventListener('click', () => runSampleExtraction(btn.dataset.sampleId));
  });
}

async function loadHistory() {
  const [histRes, statsRes] = await Promise.all([fetch('/api/history'), fetch('/api/stats')]);
  const data = await histRes.json();
  state.history = data.history || [];
  els.historyBadge.textContent = state.history.length;
  renderHistory();
  if (statsRes.ok) {
    const stats = await statsRes.json();
    renderStats(stats);
  }
}

function renderStats(stats) {
  if (!els.kpiDocs) return;
  els.kpiDocs.textContent = stats.totalDocs ?? 0;
  els.kpiQuality.textContent = stats.avgQuality !== null && stats.avgQuality !== undefined ? `${stats.avgQuality}%` : '—';
  els.kpiFields.textContent = stats.totalFields ?? 0;
  els.kpiItems.textContent = stats.totalItems ?? 0;

  const entries = Object.entries(stats.byType || {});
  if (entries.length) {
    els.typeBreakdown.classList.remove('hidden');
    els.typeBreakdown.innerHTML = entries
      .map(([name, count]) => `<span class="pill">${escapeHtml(name)}: ${count}</span>`)
      .join('');
  } else {
    els.typeBreakdown.classList.add('hidden');
  }
}

function renderTemplateSelect() {
  const current = els.templateSelect.value;
  let html = '<option value="auto">Auto-Detect (Any Document — Free Local)</option>';
  if (state.templates.builtin.length) {
    html += '<optgroup label="Built-in Templates">';
    for (const t of state.templates.builtin) {
      html += `<option value="${escapeHtml(t.id)}">${escapeHtml(t.name)}</option>`;
    }
    html += '</optgroup>';
  }
  if (state.templates.custom.length) {
    html += '<optgroup label="Custom Schemas">';
    for (const t of state.templates.custom) {
      html += `<option value="${escapeHtml(t.id)}">${escapeHtml(t.name)}</option>`;
    }
    html += '</optgroup>';
  }
  els.templateSelect.innerHTML = html;
  if (current) els.templateSelect.value = current;
}

// --- Events ---
function bindEvents() {
  els.navTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      const target = tab.dataset.view;
      els.navTabs.forEach((t) => t.classList.toggle('active', t === tab));
      els.views.forEach((v) => v.classList.toggle('active', v.id === `view-${target}`));
    });
  });

  els.subtabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      const target = tab.dataset.subtab;
      els.subtabs.forEach((t) => t.classList.toggle('active', t === tab));
      els.subtabPanes.forEach((p) => p.classList.toggle('active', p.id === `subtab-${target}`));
    });
  });

  // Dark mode toggle
  if (els.themeToggleBtn) {
    els.themeToggleBtn.addEventListener('click', () => {
      const isDark = document.body.classList.toggle('dark');
      localStorage.setItem('docuextract_theme', isDark ? 'dark' : 'light');
      els.themeToggleBtn.textContent = isDark ? 'Light' : 'Dark';
    });
  }

  // Re-extract with currently selected template
  if (els.reextractBtn) {
    els.reextractBtn.addEventListener('click', runReextract);
  }

  // Settings Modal
  els.settingsBtn.addEventListener('click', () => {
    els.geminiKeyInput.value = state.geminiKey;
    els.geminiModelInput.value = state.geminiModel;
    els.settingsModal.classList.remove('hidden');
  });
  els.closeSettingsBtn.addEventListener('click', () => els.settingsModal.classList.add('hidden'));
  els.settingsModal.querySelector('.modal-backdrop').addEventListener('click', () => els.settingsModal.classList.add('hidden'));
  els.saveSettingsBtn.addEventListener('click', () => {
    state.geminiKey = els.geminiKeyInput.value.trim();
    state.geminiModel = els.geminiModelInput.value.trim() || 'gemini-2.5-flash';
    localStorage.setItem('docuextract_gemini_key', state.geminiKey);
    localStorage.setItem('docuextract_gemini_model', state.geminiModel);
    updateAiIndicator();
    els.settingsModal.classList.add('hidden');
    if (state.geminiKey) els.useAiToggle.checked = true;
  });
  els.clearSettingsBtn.addEventListener('click', () => {
    state.geminiKey = '';
    localStorage.removeItem('docuextract_gemini_key');
    els.geminiKeyInput.value = '';
    updateAiIndicator();
  });

  // Upload
  els.browseBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    els.fileInput.click();
  });
  els.dropzone.addEventListener('click', () => els.fileInput.click());
  els.fileInput.addEventListener('change', (e) => addFiles(e.target.files));

  ['dragenter', 'dragover'].forEach((evt) => {
    els.dropzone.addEventListener(evt, (e) => {
      e.preventDefault();
      els.dropzone.classList.add('dragover');
    });
  });
  ['dragleave', 'drop'].forEach((evt) => {
    els.dropzone.addEventListener(evt, (e) => {
      e.preventDefault();
      els.dropzone.classList.remove('dragover');
    });
  });
  els.dropzone.addEventListener('drop', (e) => {
    if (e.dataTransfer?.files?.length) addFiles(e.dataTransfer.files);
  });

  els.extractBtn.addEventListener('click', runBatchExtraction);

  // Line items
  els.addLineItemBtn.addEventListener('click', () => {
    const active = state.batchResults[state.activeResultIndex];
    if (!active) return;
    active.lineItems.push({ description: '', quantity: 1, unitPrice: 0, amount: 0 });
    renderActiveResult();
  });

  // JSON copy
  els.copyJsonBtn.addEventListener('click', async () => {
    const active = state.batchResults[state.activeResultIndex];
    if (!active) return;
    const payload = buildCleanExportRecord(active);
    await navigator.clipboard.writeText(JSON.stringify(payload, null, 2));
    const old = els.copyJsonBtn.textContent;
    els.copyJsonBtn.textContent = 'Copied!';
    setTimeout(() => (els.copyJsonBtn.textContent = old), 1200);
  });

  // Exports
  els.exportCsvBtn.addEventListener('click', () => exportRecords('/api/export/csv', state.batchResults, 'extracted-documents.csv'));
  els.exportXlsxBtn.addEventListener('click', () => exportRecords('/api/export/xlsx', state.batchResults, 'extracted-documents.xlsx'));
  els.exportJsonBtn.addEventListener('click', () => exportRecords('/api/export/json', state.batchResults.map(buildCleanExportRecord), 'extracted-documents.json'));
  els.exportAllCsvBtn.addEventListener('click', () => exportRecords('/api/export/csv', state.history, 'all-extracted-documents.csv'));
  els.exportAllXlsxBtn.addEventListener('click', () => exportRecords('/api/export/xlsx', state.history, 'all-extracted-documents.xlsx'));

  // Schema builder
  els.addSchemaFieldBtn.addEventListener('click', () => addSchemaFieldRow());
  els.saveSchemaBtn.addEventListener('click', saveSchema);
  els.resetSchemaBtn.addEventListener('click', resetSchemaForm);

  // History search & status filter
  els.historySearch.addEventListener('input', renderHistory);
  if (els.historyStatusFilter) els.historyStatusFilter.addEventListener('change', renderHistory);
  if (els.activeStatusSelect) {
    els.activeStatusSelect.addEventListener('change', async () => {
      const rec = state.batchResults[state.activeResultIndex];
      if (!rec) return;
      const newStatus = els.activeStatusSelect.value;
      const res = await fetch(`/api/history/${encodeURIComponent(rec.id)}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus })
      });
      if (res.ok) {
        rec.reviewStatus = newStatus;
        await loadHistory();
      }
    });
  }
  if (els.fieldFilterInput) {
    els.fieldFilterInput.addEventListener('input', () => {
      const active = state.batchResults[state.activeResultIndex];
      if (active) renderFieldsGrid(active);
    });
  }
}

function addFiles(fileList) {
  for (const file of Array.from(fileList)) {
    if (state.pendingFiles.length >= 10) break;
    state.pendingFiles.push(file);
  }
  els.fileInput.value = '';
  renderFileList();
}

function renderFileList() {
  els.extractBtn.disabled = state.pendingFiles.length === 0;
  els.fileList.innerHTML = state.pendingFiles
    .map(
      (f, idx) => `
      <div class="file-chip">
        <span class="file-chip-name" title="${escapeHtml(f.name)}">${escapeHtml(f.name)}</span>
        <button type="button" class="btn btn-ghost btn-sm" data-remove-idx="${idx}">✕</button>
      </div>
    `
    )
    .join('');

  els.fileList.querySelectorAll('[data-remove-idx]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.pendingFiles.splice(Number(btn.dataset.removeIdx), 1);
      renderFileList();
    });
  });
}

async function runBatchExtraction() {
  if (!state.pendingFiles.length) return;
  const formData = new FormData();
  const uploadedFiles = [...state.pendingFiles];
  uploadedFiles.forEach((f) => formData.append('files', f));
  formData.append('templateId', els.templateSelect.value);
  formData.append('ocrLang', els.ocrLangSelect ? els.ocrLangSelect.value : 'eng');
  formData.append('useAi', String(els.useAiToggle.checked));

  els.extractBtn.disabled = true;
  setStatus(`Extracting data from ${state.pendingFiles.length} document(s)... (Images use local OCR if AI is off)`);

  try {
    const res = await fetch('/api/extract', {
      method: 'POST',
      headers: getAuthHeaders(),
      body: formData
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Extraction failed');

    state.batchResults = data.results || [];
    // Attach client-side preview URLs for images & PDFs
    state.batchResults.forEach((rec, i) => {
      const f = uploadedFiles[i];
      if (f && (f.type.startsWith('image/') || f.type === 'application/pdf')) {
        state.previewUrls[rec.id] = { url: URL.createObjectURL(f), type: f.type };
      }
    });
    state.activeResultIndex = 0;
    state.pendingFiles = [];
    renderFileList();
    renderBatchResults();
    await loadHistory();
    setStatus(`Successfully processed ${state.batchResults.length} document(s).`);
  } catch (err) {
    setStatus(err.message, true);
  } finally {
    els.extractBtn.disabled = state.pendingFiles.length === 0;
  }
}

async function runReextract() {
  const active = state.batchResults[state.activeResultIndex];
  if (!active || !active.rawText) return;
  setStatus(`Re-extracting "${active.filename}" with selected template...`);
  try {
    const res = await fetch('/api/reextract', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        rawText: active.rawText,
        templateId: els.templateSelect.value,
        filename: active.filename,
        parseMethod: active.parseMethod,
        pages: active.pages,
        ocrConfidence: active.ocrConfidence
      })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Re-extraction failed');
    // Carry over preview URL
    if (state.previewUrls[active.id]) {
      state.previewUrls[data.result.id] = state.previewUrls[active.id];
    }
    state.batchResults[state.activeResultIndex] = data.result;
    renderBatchResults();
    await loadHistory();
    setStatus(`Re-extracted using "${data.result.templateName}".`);
  } catch (err) {
    setStatus(err.message, true);
  }
}

async function runSampleExtraction(sampleId) {
  setStatus('Extracting sample document...');
  try {
    const res = await fetch('/api/extract-sample', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getAuthHeaders()
      },
      body: JSON.stringify({
        sampleId,
        templateId: els.templateSelect.value,
        useAi: els.useAiToggle.checked
      })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Sample extraction failed');

    state.batchResults = data.results || [];
    state.activeResultIndex = 0;
    renderBatchResults();
    await loadHistory();
    setStatus('Sample document extracted. Try editing fields or exporting to Excel/CSV.');
  } catch (err) {
    setStatus(err.message, true);
  }
}

function buildCleanExportRecord(record) {
  return {
    id: record.id,
    filename: record.filename,
    templateId: record.templateId,
    templateName: record.templateName,
    engine: record.engine,
    processedAt: record.processedAt,
    fields: record.fields,
    lineItems: record.lineItems
  };
}

function renderBatchResults() {
  const hasResults = state.batchResults.length > 0;
  els.emptyResults.classList.toggle('hidden', hasResults);
  els.resultsContent.classList.toggle('hidden', !hasResults);
  els.exportCsvBtn.disabled = !hasResults;
  els.exportXlsxBtn.disabled = !hasResults;
  els.exportJsonBtn.disabled = !hasResults;
  if (els.reextractBtn) els.reextractBtn.disabled = !hasResults;
  if (els.activeStatusSelect) els.activeStatusSelect.disabled = !hasResults;

  if (!hasResults) return;

  if (state.batchResults.length > 1) {
    els.batchSwitcher.classList.remove('hidden');
    els.batchSwitcher.innerHTML = state.batchResults
      .map(
        (r, i) => `
        <button class="batch-chip ${i === state.activeResultIndex ? 'active' : ''}" data-idx="${i}">
          ${escapeHtml(r.filename)}
        </button>
      `
      )
      .join('');
    els.batchSwitcher.querySelectorAll('.batch-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        state.activeResultIndex = Number(chip.dataset.idx);
        renderBatchResults();
      });
    });
  } else {
    els.batchSwitcher.classList.add('hidden');
  }

  renderActiveResult();
}

function renderActiveResult() {
  const record = state.batchResults[state.activeResultIndex];
  if (!record) return;

  const engineLabel = record.engine === 'gemini-ai' ? `Gemini AI (${record.model || 'flash'})` : 'Local Engine';
  els.activeDocMeta.textContent = `${record.filename} • ${record.templateName} • ${engineLabel}`;
  if (els.activeStatusSelect) {
    els.activeStatusSelect.value = record.reviewStatus || 'pending';
  }

  const notices = [];
  if (record.isDuplicate && record.duplicateOf) {
    notices.push(`⚠ Duplicate file detected (SHA-256 match with "${record.duplicateOf.filename}" processed on ${new Date(record.duplicateOf.processedAt).toLocaleString()}). Marked as Flagged.`);
  }
  if (record.notes) notices.push(record.notes);

  if (notices.length) {
    els.notesBanner.textContent = notices.join(' • ');
    els.notesBanner.classList.remove('hidden');
  } else {
    els.notesBanner.classList.add('hidden');
  }

  // Validation & Quality Score panel
  if (record.validation) {
    const v = record.validation;
    const statusLabel = v.status === 'pass' ? 'Verified' : v.status === 'warn' ? 'Review Warnings' : 'Needs Review';
    els.validationPanel.innerHTML = `
      <div class="validation-head">
        <span class="quality-pill quality-${escapeHtml(v.status)}">Quality Score: ${v.score}% • ${statusLabel}</span>
        <span class="muted">${v.populatedFields}/${v.totalFields} fields • ${v.highConfidenceCount} high confidence</span>
      </div>
      <div class="checks-list">
        ${(v.checks || [])
          .map((c) => `<span class="check-chip ${escapeHtml(c.status)}" title="${escapeHtml(c.message)}">${c.status === 'pass' ? '✓' : c.status === 'warn' ? '⚠' : '•'} ${escapeHtml(c.name)}: ${escapeHtml(c.message)}</span>`)
          .join('')}
      </div>
    `;
    els.validationPanel.classList.remove('hidden');
  } else {
    els.validationPanel.classList.add('hidden');
  }

  renderFieldsGrid(record);

  // Line items / Dynamic bank statement table
  const items = record.lineItems || [];
  const isBankTx = items.length > 0 && items[0].postDate !== undefined;
  els.itemsCount.textContent = items.length;

  if (els.lineItemsTableHead) {
    if (isBankTx) {
      els.lineItemsTableHead.innerHTML = `
        <tr>
          <th style="width:110px">Post Date</th>
          <th style="width:110px">Value Date</th>
          <th>Details</th>
          <th style="width:120px">Amount</th>
          <th style="width:130px">Balance</th>
          <th style="width:44px"></th>
        </tr>
      `;
      if (els.tableSubtitle) els.tableSubtitle.textContent = 'Detected bank statement transactions with dynamic columns.';
    } else {
      els.lineItemsTableHead.innerHTML = `
        <tr>
          <th>Description</th>
          <th style="width:90px">Qty</th>
          <th style="width:120px">Unit Price</th>
          <th style="width:120px">Amount</th>
          <th style="width:52px"></th>
        </tr>
      `;
      if (els.tableSubtitle) els.tableSubtitle.textContent = 'Review or edit line items before exporting to Excel/CSV.';
    }
  }

  if (isBankTx) {
    els.lineItemsTableBody.innerHTML = items
      .map(
        (item, i) => `
        <tr>
          <td><input class="cell-input" data-item-idx="${i}" data-item-key="postDate" value="${escapeHtml(item.postDate)}" /></td>
          <td><input class="cell-input" data-item-idx="${i}" data-item-key="valueDate" value="${escapeHtml(item.valueDate)}" /></td>
          <td><input class="cell-input" data-item-idx="${i}" data-item-key="details" value="${escapeHtml(item.details || item.description)}" /></td>
          <td><input class="cell-input" data-item-idx="${i}" data-item-key="amount" type="number" step="any" value="${escapeHtml(item.amount)}" /></td>
          <td><input class="cell-input" data-item-idx="${i}" data-item-key="balance" value="${escapeHtml(item.balance)}" /></td>
          <td><button class="btn btn-ghost btn-sm" data-del-item="${i}">✕</button></td>
        </tr>
      `
      )
      .join('');
  } else {
    els.lineItemsTableBody.innerHTML = items.length
      ? items
          .map(
            (item, i) => `
            <tr>
              <td><input class="cell-input" data-item-idx="${i}" data-item-key="description" value="${escapeHtml(item.description)}" /></td>
              <td><input class="cell-input" data-item-idx="${i}" data-item-key="quantity" type="number" step="any" value="${escapeHtml(item.quantity)}" /></td>
              <td><input class="cell-input" data-item-idx="${i}" data-item-key="unitPrice" type="number" step="any" value="${escapeHtml(item.unitPrice)}" /></td>
              <td><input class="cell-input" data-item-idx="${i}" data-item-key="amount" type="number" step="any" value="${escapeHtml(item.amount)}" /></td>
              <td><button class="btn btn-ghost btn-sm" data-del-item="${i}">✕</button></td>
            </tr>
          `
          )
          .join('')
      : `<tr><td colspan="5" class="muted" style="text-align:center;padding:20px">No line items detected. Click "+ Add Row" to add manually.</td></tr>`;
  }

  els.lineItemsTableBody.querySelectorAll('[data-item-key]').forEach((input) => {
    input.addEventListener('input', () => {
      const idx = Number(input.dataset.itemIdx);
      const key = input.dataset.itemKey;
      const isText = ['description', 'postDate', 'valueDate', 'details', 'balance'].includes(key);
      record.lineItems[idx][key] = isText ? input.value : parseFloat(input.value) || 0;
      updateJsonPreview(record);
    });
  });
  els.lineItemsTableBody.querySelectorAll('[data-del-item]').forEach((btn) => {
    btn.addEventListener('click', () => {
      record.lineItems.splice(Number(btn.dataset.delItem), 1);
      renderActiveResult();
    });
  });

  // Document preview tab
  if (els.docPreviewBox) {
    const preview = state.previewUrls[record.id];
    if (preview && preview.type.startsWith('image/')) {
      els.docPreviewBox.innerHTML = `<img src="${preview.url}" alt="${escapeHtml(record.filename)}" />`;
    } else if (preview && preview.type === 'application/pdf') {
      els.docPreviewBox.innerHTML = `<iframe src="${preview.url}" title="${escapeHtml(record.filename)}"></iframe>`;
    } else {
      els.docPreviewBox.innerHTML = `<p class="muted">No visual preview available for this sample or text file. View the <strong>Source Text</strong> tab to inspect raw text.</p>`;
    }
  }

  updateJsonPreview(record);

  const ocrInfo = record.ocrConfidence !== null && record.ocrConfidence !== undefined
    ? ` • OCR confidence: ${record.ocrConfidence}%`
    : '';
  els.parseMethodLabel.textContent = `Method: ${record.parseMethod} • Pages: ${record.pages}${ocrInfo}`;
  els.rawTextOutput.textContent = record.rawText || '(No text extracted)';
}

function renderFieldsGrid(record) {
  const defs = record.fieldDefs && record.fieldDefs.length
    ? record.fieldDefs
    : Object.keys(record.fields || {}).map((key) => ({ key, label: key, type: 'text' }));

  const q = (els.fieldFilterInput?.value || '').toLowerCase().trim();
  const filtered = defs.filter((def) => {
    if (!q) return true;
    const val = String(record.fields?.[def.key] ?? '').toLowerCase();
    return (def.label || '').toLowerCase().includes(q) || def.key.toLowerCase().includes(q) || val.includes(q);
  });

  if (els.fieldsCountLabel) {
    els.fieldsCountLabel.textContent = q
      ? `Showing ${filtered.length} of ${defs.length} fields`
      : `${defs.length} extracted fields`;
  }

  els.fieldsGrid.innerHTML = filtered.length
    ? filtered
        .map((def) => {
          const val = record.fields?.[def.key] ?? '';
          const conf = record.confidence?.[def.key] || (val !== '' ? 'medium' : 'missing');
          return `
            <div class="field-card">
              <div class="field-card-head">
                <span class="field-label">${escapeHtml(def.label || def.key)}</span>
                <span class="conf-badge conf-${escapeHtml(conf)}">${escapeHtml(conf)}</span>
              </div>
              <input
                class="field-input"
                data-field-key="${escapeHtml(def.key)}"
                value="${escapeHtml(val)}"
                placeholder="Not found"
              />
            </div>
          `;
        })
        .join('')
    : '<p class="muted">No fields match your filter.</p>';

  els.fieldsGrid.querySelectorAll('[data-field-key]').forEach((input) => {
    input.addEventListener('input', () => {
      const key = input.dataset.fieldKey;
      record.fields[key] = input.value === '' ? null : input.value;
      updateJsonPreview(record);
    });
  });
}

function updateJsonPreview(record) {
  els.rawJsonOutput.textContent = JSON.stringify(buildCleanExportRecord(record), null, 2);
}

// --- Exports ---
async function exportRecords(url, records, filename) {
  if (!records || !records.length) return;
  const maskPii = Boolean(els.maskPiiToggle && els.maskPiiToggle.checked);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ records, maskPii })
    });
    if (!res.ok) throw new Error('Export failed');
    const blob = await res.blob();
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(link.href);
  } catch (err) {
    setStatus(err.message, true);
  }
}

// --- Custom Schema Builder ---
function resetSchemaForm() {
  els.schemaFormTitle.textContent = 'Create Custom Schema';
  els.schemaId.value = '';
  els.schemaName.value = '';
  els.schemaDesc.value = '';
  els.schemaHasItems.checked = false;
  els.schemaFieldsList.innerHTML = '';
  addSchemaFieldRow({ label: 'Company Name', type: 'text', hints: 'company, vendor, from' });
  addSchemaFieldRow({ label: 'Reference Number', type: 'text', hints: 'ref, id, number' });
  addSchemaFieldRow({ label: 'Date', type: 'date', hints: 'date, dated' });
}

function addSchemaFieldRow(field = {}) {
  const row = document.createElement('div');
  row.className = 'schema-field-row';
  const hints = Array.isArray(field.hints) ? field.hints.join(', ') : field.hints || '';
  row.innerHTML = `
    <input class="input" data-sf="label" placeholder="Field Label" value="${escapeHtml(field.label || '')}" />
    <select class="input" data-sf="type">
      <option value="text" ${field.type === 'text' ? 'selected' : ''}>Text</option>
      <option value="currency" ${field.type === 'currency' ? 'selected' : ''}>Currency</option>
      <option value="number" ${field.type === 'number' ? 'selected' : ''}>Number</option>
      <option value="date" ${field.type === 'date' ? 'selected' : ''}>Date</option>
    </select>
    <input class="input" data-sf="hints" placeholder="Aliases (comma-sep)" value="${escapeHtml(hints)}" />
    <button type="button" class="btn btn-ghost btn-sm" title="Remove">✕</button>
  `;
  row.querySelector('button').addEventListener('click', () => row.remove());
  els.schemaFieldsList.appendChild(row);
}

async function saveSchema() {
  const name = els.schemaName.value.trim();
  const fields = Array.from(els.schemaFieldsList.querySelectorAll('.schema-field-row'))
    .map((row) => ({
      label: row.querySelector('[data-sf="label"]').value.trim(),
      type: row.querySelector('[data-sf="type"]').value,
      hints: row.querySelector('[data-sf="hints"]').value
    }))
    .filter((f) => f.label);

  if (!name || !fields.length) {
    alert('Please provide a schema name and at least one field.');
    return;
  }

  const res = await fetch('/api/schemas', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      id: els.schemaId.value || undefined,
      name,
      description: els.schemaDesc.value.trim(),
      hasLineItems: els.schemaHasItems.checked,
      fields
    })
  });
  if (!res.ok) {
    const err = await res.json();
    alert(err.error || 'Could not save schema.');
    return;
  }

  resetSchemaForm();
  await loadTemplates();
}

function renderSavedSchemas() {
  const list = state.templates.custom || [];
  if (!list.length) {
    els.savedSchemasList.innerHTML = '<p class="muted">No custom schemas yet. Create one on the left to extract fields from any document.</p>';
    return;
  }
  els.savedSchemasList.innerHTML = list
    .map(
      (s) => `
      <div class="saved-item">
        <div>
          <h3>${escapeHtml(s.name)}</h3>
          <p>${escapeHtml(s.description || 'Custom extraction schema')}</p>
          <div>
            ${(s.fields || []).map((f) => `<span class="field-tag">${escapeHtml(f.label)}</span>`).join('')}
          </div>
        </div>
        <div class="export-group">
          <button class="btn btn-outline btn-sm" data-edit-schema="${escapeHtml(s.id)}">Edit</button>
          <button class="btn btn-danger btn-sm" data-del-schema="${escapeHtml(s.id)}">Delete</button>
        </div>
      </div>
    `
    )
    .join('');

  els.savedSchemasList.querySelectorAll('[data-edit-schema]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const schema = list.find((s) => s.id === btn.dataset.editSchema);
      if (!schema) return;
      els.schemaFormTitle.textContent = `Edit: ${schema.name}`;
      els.schemaId.value = schema.id;
      els.schemaName.value = schema.name;
      els.schemaDesc.value = schema.description || '';
      els.schemaHasItems.checked = Boolean(schema.hasLineItems);
      els.schemaFieldsList.innerHTML = '';
      (schema.fields || []).forEach((f) => addSchemaFieldRow(f));
    });
  });

  els.savedSchemasList.querySelectorAll('[data-del-schema]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await fetch(`/api/schemas/${encodeURIComponent(btn.dataset.delSchema)}`, { method: 'DELETE' });
      await loadTemplates();
    });
  });
}

// --- History ---
function renderHistory() {
  const query = (els.historySearch.value || '').toLowerCase().trim();
  const statusFilter = els.historyStatusFilter ? els.historyStatusFilter.value : 'all';
  const filtered = state.history.filter((r) => {
    const matchesStatus = statusFilter === 'all' || (r.reviewStatus || 'pending') === statusFilter;
    const matchesQuery =
      !query ||
      (r.filename || '').toLowerCase().includes(query) ||
      (r.templateName || '').toLowerCase().includes(query) ||
      JSON.stringify(r.fields || {}).toLowerCase().includes(query);
    return matchesStatus && matchesQuery;
  });

  els.historyTableBody.innerHTML = filtered.length
    ? filtered
        .map((r) => {
          const total = r.fields?.totalAmount ?? r.fields?.contractValue ?? '—';
          const currency = r.fields?.currency ? `${r.fields.currency} ` : '';
          const summary = total !== '—' ? `${currency}${total}` : `${Object.values(r.fields || {}).filter(Boolean).length} fields`;
          const date = new Date(r.processedAt).toLocaleString();
          const status = r.reviewStatus || 'pending';
          const dupBadge = r.isDuplicate ? ' <span class="status-badge status-flagged" title="Duplicate SHA-256 hash">DUP</span>' : '';
          return `
            <tr>
              <td><strong>${escapeHtml(r.filename)}</strong>${dupBadge}</td>
              <td><span class="pill">${escapeHtml(r.templateName || r.templateId)}</span></td>
              <td><span class="status-badge status-${escapeHtml(status)}">${escapeHtml(status)}</span></td>
              <td>${escapeHtml(summary)}</td>
              <td>${escapeHtml(r.engine)}</td>
              <td class="muted">${escapeHtml(date)}</td>
              <td>
                <div class="export-group">
                  <button class="btn btn-outline btn-sm" data-open-hist="${escapeHtml(r.id)}">View</button>
                  <button class="btn btn-danger btn-sm" data-del-hist="${escapeHtml(r.id)}">Del</button>
                </div>
              </td>
            </tr>
          `;
        })
        .join('')
    : `<tr><td colspan="7" class="muted" style="text-align:center;padding:24px">No processed documents yet.</td></tr>`;

  els.historyTableBody.querySelectorAll('[data-open-hist]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const rec = state.history.find((r) => r.id === btn.dataset.openHist);
      if (!rec) return;
      state.batchResults = [JSON.parse(JSON.stringify(rec))];
      state.activeResultIndex = 0;
      renderBatchResults();
      document.querySelector('.nav-tab[data-view="extract"]').click();
    });
  });

  els.historyTableBody.querySelectorAll('[data-del-hist]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await fetch(`/api/history/${encodeURIComponent(btn.dataset.delHist)}`, { method: 'DELETE' });
      await loadHistory();
    });
  });
}

init();

// --- PWA Service Worker & Install App prompt ---
let deferredInstallPrompt = null;
const installAppBtn = document.getElementById('installAppBtn');

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
  if (installAppBtn) installAppBtn.classList.remove('hidden');
});

if (installAppBtn) {
  installAppBtn.addEventListener('click', async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    installAppBtn.classList.add('hidden');
  });
}

window.addEventListener('appinstalled', () => {
  if (installAppBtn) installAppBtn.classList.add('hidden');
  deferredInstallPrompt = null;
});

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}
