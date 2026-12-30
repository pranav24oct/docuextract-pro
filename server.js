require('dotenv').config();
const express = require('express');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const crypto = require('crypto');

const { BUILTIN_TEMPLATES, SAMPLE_DOCUMENTS } = require('./src/templates');
const { extractRawText, extractLocal, resolveTemplate } = require('./src/extractor');
const { extractWithGemini } = require('./src/geminiExtractor');
const { generateCSV, generateXLSXBuffer } = require('./src/exporter');
const { validateExtraction } = require('./src/validator');
const { maskRecordsPII } = require('./src/privacy');
const {
  addHistoryRecord,
  getHistory,
  deleteHistoryRecord,
  updateHistoryStatus,
  getCustomSchemas,
  saveCustomSchema,
  deleteCustomSchema
} = require('./src/store');

const app = express();
const PORT = process.env.PORT || 3080;

app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, 'public')));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024, files: 10 }
});

// Helper to run extraction for a single file buffer
async function processDocument({ file, templateId, useAi, apiKey, model, ocrLang }) {
  const fileHash = file.buffer
    ? crypto.createHash('sha256').update(file.buffer).digest('hex')
    : null;
  const existingDup = fileHash
    ? getHistory().find((r) => r.fileHash === fileHash)
    : null;

  const raw = await extractRawText(file, { ocrLang });
  const customSchemas = getCustomSchemas();
  const { template, detectedType } = resolveTemplate(templateId, customSchemas, raw.text);

  let extraction = null;
  let aiWarning = null;

  if (useAi && apiKey) {
    try {
      extraction = await extractWithGemini({
        apiKey,
        model,
        text: raw.text,
        file,
        template
      });
    } catch (err) {
      aiWarning = `Gemini AI fallback to local: ${err.message}`;
    }
  }

  if (!extraction) {
    extraction = extractLocal(raw.text, template, raw.extractedTables || []);
    if (useAi && !apiKey) {
      aiWarning = 'No Gemini API key provided; used 100% free local extraction engine.';
    }
  }

  const record = {
    id: crypto.randomUUID(),
    filename: file.originalname || 'document.txt',
    mimeType: file.mimetype || 'text/plain',
    sizeBytes: file.size || (file.buffer ? file.buffer.length : 0),
    templateId: template.id,
    templateName: template.name,
    detectedType,
    fieldDefs: (extraction.fieldDefs && extraction.fieldDefs.length ? extraction.fieldDefs : template.fields) || [],
    fields: extraction.fields,
    confidence: extraction.confidence,
    sources: extraction.sources,
    lineItems: extraction.lineItems || [],
    engine: extraction.engine,
    model: extraction.model || null,
    parseMethod: raw.method,
    pages: raw.pages || 1,
    ocrConfidence: raw.confidence || null,
    rawText: raw.text || '',
    notes: extraction.notes || aiWarning || raw.error || null,
    fileHash,
    isDuplicate: Boolean(existingDup),
    duplicateOf: existingDup
      ? { id: existingDup.id, filename: existingDup.filename, processedAt: existingDup.processedAt }
      : null,
    reviewStatus: existingDup ? 'flagged' : 'pending',
    processedAt: new Date().toISOString()
  };

  record.validation = validateExtraction(record);

  addHistoryRecord(record);
  return record;
}

// --- API Routes ---

app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    hasServerGeminiKey: Boolean(process.env.GEMINI_API_KEY),
    defaultModel: process.env.GEMINI_MODEL || 'gemini-2.5-flash'
  });
});

app.get('/api/templates', (req, res) => {
  res.json({
    builtin: Object.values(BUILTIN_TEMPLATES),
    custom: getCustomSchemas()
  });
});

app.post('/api/schemas', (req, res) => {
  const { id, name, description, hasLineItems, fields } = req.body || {};
  if (!name || !Array.isArray(fields) || fields.length === 0) {
    return res.status(400).json({ error: 'Schema name and at least one field are required.' });
  }

  const sanitizedFields = fields
    .filter((f) => f && (f.key || f.label))
    .map((f) => {
      const label = (f.label || f.key).trim();
      const key = (f.key || label)
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+(.)/g, (_, chr) => chr.toUpperCase())
        .replace(/[^a-zA-Z0-9]/g, '');
      return {
        key: key || 'field',
        label,
        type: f.type || 'text',
        hints: Array.isArray(f.hints)
          ? f.hints.map((h) => String(h).trim()).filter(Boolean)
          : String(f.hints || '')
              .split(',')
              .map((h) => h.trim())
              .filter(Boolean)
      };
    });

  const schema = {
    id: id || `custom-${Date.now().toString(36)}`,
    name: name.trim(),
    description: (description || '').trim(),
    builtin: false,
    hasLineItems: Boolean(hasLineItems),
    fields: sanitizedFields
  };

  saveCustomSchema(schema);
  res.json({ schema });
});

app.delete('/api/schemas/:id', (req, res) => {
  const deleted = deleteCustomSchema(req.params.id);
  if (!deleted) {
    return res.status(404).json({ error: 'Custom schema not found.' });
  }
  res.json({ ok: true });
});

app.get('/api/samples', (req, res) => {
  res.json({
    samples: SAMPLE_DOCUMENTS.map(({ id, title, type, filename }) => ({
      id,
      title,
      type,
      filename
    }))
  });
});

app.post('/api/extract', upload.array('files', 10), async (req, res) => {
  try {
    const files = req.files || [];
    if (files.length === 0) {
      return res.status(400).json({ error: 'Please upload at least one document.' });
    }

    const templateId = req.body.templateId || 'auto';
    const ocrLang = req.body.ocrLang || 'eng';
    const useAi = req.body.useAi === 'true' || req.body.useAi === true;
    const apiKey = req.headers['x-gemini-api-key'] || process.env.GEMINI_API_KEY || '';
    const model = req.body.model || req.headers['x-gemini-model'] || '';

    const results = [];
    for (const file of files) {
      const record = await processDocument({ file, templateId, useAi, apiKey, model, ocrLang });
      results.push(record);
    }

    res.json({ results });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Extraction failed.' });
  }
});

app.post('/api/extract-sample', async (req, res) => {
  try {
    const { sampleId, templateId, useAi, model } = req.body || {};
    const sample = SAMPLE_DOCUMENTS.find((s) => s.id === sampleId);
    if (!sample) {
      return res.status(404).json({ error: 'Sample document not found.' });
    }

    const buffer = Buffer.from(sample.content, 'utf8');
    const file = {
      originalname: sample.filename,
      mimetype: 'text/plain',
      size: buffer.length,
      buffer
    };

    const apiKey = req.headers['x-gemini-api-key'] || process.env.GEMINI_API_KEY || '';
    const record = await processDocument({
      file,
      templateId: templateId || 'auto',
      useAi: Boolean(useAi),
      apiKey,
      model
    });

    res.json({ results: [record] });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Sample extraction failed.' });
  }
});

app.post('/api/reextract', (req, res) => {
  try {
    const { rawText, templateId, filename, parseMethod, pages, ocrConfidence } = req.body || {};
    if (!rawText || typeof rawText !== 'string') {
      return res.status(400).json({ error: 'rawText is required for re-extraction.' });
    }
    const customSchemas = getCustomSchemas();
    const { template, detectedType } = resolveTemplate(templateId || 'auto', customSchemas, rawText);
    const extraction = extractLocal(rawText, template, []);

    const record = {
      id: crypto.randomUUID(),
      filename: filename || 'document.txt',
      mimeType: 'text/plain',
      sizeBytes: Buffer.byteLength(rawText, 'utf8'),
      templateId: template.id,
      templateName: template.name,
      detectedType,
      fieldDefs: (extraction.fieldDefs && extraction.fieldDefs.length ? extraction.fieldDefs : template.fields) || [],
      fields: extraction.fields,
      confidence: extraction.confidence,
      sources: extraction.sources,
      lineItems: extraction.lineItems || [],
      engine: extraction.engine,
      model: null,
      parseMethod: parseMethod || 're-extract',
      pages: pages || 1,
      ocrConfidence: ocrConfidence ?? null,
      rawText,
      notes: `Re-extracted using "${template.name}" template.`,
      processedAt: new Date().toISOString()
    };
    record.validation = validateExtraction(record);
    addHistoryRecord(record);
    res.json({ result: record });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Re-extraction failed.' });
  }
});

app.get('/api/history', (req, res) => {
  res.json({ history: getHistory() });
});

app.get('/api/stats', (req, res) => {
  const history = getHistory();
  const totalDocs = history.length;
  const totalFields = history.reduce((sum, r) => {
    const vals = Object.values(r.fields || {}).filter((v) => v !== null && v !== undefined && String(v).trim() !== '');
    return sum + vals.length;
  }, 0);
  const totalItems = history.reduce((sum, r) => sum + (Array.isArray(r.lineItems) ? r.lineItems.length : 0), 0);
  const scores = history
    .map((r) => (r.validation && typeof r.validation.score === 'number' ? r.validation.score : null))
    .filter((s) => s !== null);
  const avgQuality = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null;

  const byType = {};
  for (const r of history) {
    const t = r.templateName || r.detectedType || 'Unknown';
    byType[t] = (byType[t] || 0) + 1;
  }

  res.json({ totalDocs, totalFields, totalItems, avgQuality, byType });
});

app.delete('/api/history/:id', (req, res) => {
  const deleted = deleteHistoryRecord(req.params.id);
  if (!deleted) {
    return res.status(404).json({ error: 'Record not found.' });
  }
  res.json({ ok: true });
});

app.patch('/api/history/:id/status', (req, res) => {
  const { status } = req.body || {};
  const updated = updateHistoryStatus(req.params.id, status);
  if (!updated) {
    return res.status(400).json({ error: 'Invalid record ID or status (pending, approved, flagged, exported).' });
  }
  res.json({ record: updated });
});

app.post('/api/export/csv', (req, res) => {
  const { records, maskPii } = req.body || {};
  if (!Array.isArray(records) || records.length === 0) {
    return res.status(400).json({ error: 'No records provided for export.' });
  }
  const output = maskPii ? maskRecordsPII(records) : records;
  const csv = generateCSV(output);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="extracted-documents.csv"');
  res.send(csv);
});

app.post('/api/export/xlsx', (req, res) => {
  const { records, maskPii } = req.body || {};
  if (!Array.isArray(records) || records.length === 0) {
    return res.status(400).json({ error: 'No records provided for export.' });
  }
  const output = maskPii ? maskRecordsPII(records) : records;
  const buffer = generateXLSXBuffer(output);
  res.setHeader(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
  res.setHeader('Content-Disposition', 'attachment; filename="extracted-documents.xlsx"');
  res.send(buffer);
});

app.post('/api/export/json', (req, res) => {
  const { records, maskPii } = req.body || {};
  if (!Array.isArray(records) || records.length === 0) {
    return res.status(400).json({ error: 'No records provided for export.' });
  }
  const output = maskPii ? maskRecordsPII(records) : records;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="extracted-documents.json"');
  res.send(JSON.stringify(output, null, 2));
});

// SPA fallback
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`DocuExtract Pro running at http://localhost:${PORT}`);
});
