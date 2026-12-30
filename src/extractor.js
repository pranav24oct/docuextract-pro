const pdfParse = require('pdf-parse');
const XLSX = require('xlsx');
const mammoth = require('mammoth');
const { BUILTIN_TEMPLATES } = require('./templates');

let tesseractModule = null;

async function getTesseract() {
  if (!tesseractModule) {
    tesseractModule = require('tesseract.js');
  }
  return tesseractModule;
}

function stripHtml(html) {
  return String(html || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|tr|li|h[1-6])>/gi, '\n')
    .replace(/<\/(td|th)>/gi, '  |  ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Extracts raw text (and optional spreadsheet rows) from ANY supported file format — 100% free & local.
 */
async function extractRawText(file, options = {}) {
  const name = (file.originalname || '').toLowerCase();
  const mime = (file.mimetype || '').toLowerCase();
  const ocrLang = options.ocrLang || 'eng';

  // Excel spreadsheets (.xlsx / .xls)
  if (
    name.endsWith('.xlsx') ||
    name.endsWith('.xls') ||
    mime === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
    mime === 'application/vnd.ms-excel'
  ) {
    try {
      const wb = XLSX.read(file.buffer, { type: 'buffer' });
      const textParts = [];
      const tableItems = [];

      for (const sheetName of wb.SheetNames) {
        const ws = wb.Sheets[sheetName];
        const csv = XLSX.utils.sheet_to_csv(ws);
        textParts.push(`=== Sheet: ${sheetName} ===\n${csv}`);
        const jsonRows = XLSX.utils.sheet_to_json(ws, { defval: '' });
        for (const row of jsonRows.slice(0, 100)) {
          const vals = Object.values(row);
          if (vals.length >= 2) {
            tableItems.push({
              description: Object.entries(row)
                .map(([k, v]) => `${k}: ${v}`)
                .join(' | '),
              quantity: 1,
              unitPrice: 0,
              amount: 0
            });
          }
        }
      }

      return {
        text: textParts.join('\n\n'),
        method: 'excel-local',
        pages: wb.SheetNames.length,
        extractedTables: tableItems
      };
    } catch (err) {
      return { text: '', method: 'excel-error', error: err.message, pages: 0 };
    }
  }

  // Word documents (.docx)
  if (
    name.endsWith('.docx') ||
    mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    try {
      const result = await mammoth.extractRawText({ buffer: file.buffer });
      return {
        text: (result.value || '').trim(),
        method: 'docx-local',
        pages: 1
      };
    } catch (err) {
      return { text: '', method: 'docx-error', error: err.message, pages: 0 };
    }
  }

  // HTML / XML
  if (name.endsWith('.html') || name.endsWith('.htm') || name.endsWith('.xml') || mime === 'text/html' || mime.includes('xml')) {
    const rawHtml = file.buffer.toString('utf8');
    return {
      text: stripHtml(rawHtml),
      method: 'html-xml-local',
      pages: 1
    };
  }

  // Plain text / CSV / JSON / Markdown / EML / LOG
  if (
    mime.startsWith('text/') ||
    mime === 'application/json' ||
    name.endsWith('.txt') ||
    name.endsWith('.csv') ||
    name.endsWith('.json') ||
    name.endsWith('.md') ||
    name.endsWith('.eml') ||
    name.endsWith('.log')
  ) {
    return {
      text: file.buffer.toString('utf8'),
      method: 'text-local',
      pages: 1
    };
  }

  // PDF
  if (mime === 'application/pdf' || name.endsWith('.pdf')) {
    try {
      const parsed = await pdfParse(file.buffer);
      const text = (parsed.text || '').trim();
      return {
        text,
        method: text.length > 20 ? 'pdf-text-local' : 'pdf-scanned',
        pages: parsed.numpages || 1
      };
    } catch (err) {
      return { text: '', method: 'pdf-error', error: err.message, pages: 0 };
    }
  }

  // Image -> Free local OCR via Tesseract.js
  if (
    mime.startsWith('image/') ||
    name.endsWith('.png') ||
    name.endsWith('.jpg') ||
    name.endsWith('.jpeg') ||
    name.endsWith('.webp') ||
    name.endsWith('.bmp') ||
    name.endsWith('.tif') ||
    name.endsWith('.tiff')
  ) {
    try {
      const Tesseract = await getTesseract();
      const result = await Tesseract.recognize(file.buffer, ocrLang, {
        logger: () => {}
      });
      return {
        text: (result.data && result.data.text ? result.data.text : '').trim(),
        method: `ocr-local (${ocrLang})`,
        confidence: result.data ? Math.round(result.data.confidence || 0) : null,
        pages: 1
      };
    } catch (err) {
      return { text: '', method: 'ocr-error', error: err.message, pages: 1 };
    }
  }

  // Generic UTF-8 fallback
  return {
    text: file.buffer.toString('utf8'),
    method: 'fallback-text',
    pages: 1
  };
}

/**
 * Classifies document type across all built-in business document types.
 */
function classifyDocument(text) {
  const lower = (text || '').toLowerCase();
  const scores = {
    invoice: 0,
    receipt: 0,
    purchase_order: 0,
    contract: 0,
    resume: 0,
    bank_statement: 0,
    payslip: 0,
    kyc_id: 0
  };

  if (/\btax invoice\b|\binvoice\b/.test(lower)) scores.invoice += 5;
  if (/\binvoice\s*(#|no|number)\b/.test(lower)) scores.invoice += 4;
  if (/\bdue date\b|\bamount due\b|\bbill to\b/.test(lower)) scores.invoice += 3;

  if (/\breceipt\b/.test(lower)) scores.receipt += 5;
  if (/\bthank you for visiting\b|\bcard ending\b|\bauth code\b/.test(lower)) scores.receipt += 4;
  if (/\btip\b|\bgratuity\b|\bmerchant\b|\bvisa\b|\bmastercard\b/.test(lower)) scores.receipt += 3;

  if (/\bpurchase order\b|\bpo\s*(#|no|number)\b/.test(lower)) scores.purchase_order += 6;
  if (/\bship to\b|\bexpected delivery\b|\bdeliver to\b|\bbuyer\b/.test(lower)) scores.purchase_order += 3;

  if (/\bnon-disclosure\b|\bnda\b|\bconfidential information\b|\bgoverning law\b/.test(lower)) scores.contract += 6;
  if (/\bagreement\b|\bdisclosing party\b|\breceiving party\b|\beffective date\b/.test(lower)) scores.contract += 4;

  if (/\bresume\b|\bcurriculum vitae\b|\bwork experience\b|\btechnical skills\b/.test(lower)) scores.resume += 5;
  if (/\beducation\b/.test(lower) && /\bskills\b/.test(lower)) scores.resume += 4;
  if (/\blinkedin\b|\bgithub\b|\bexperience\b/.test(lower)) scores.resume += 2;

  if (/\bbank statement\b|\bstatement of account\b|\baccount statement\b|\bopening balance\b|\bclosing balance\b/.test(lower)) scores.bank_statement += 6;
  if (/\baccount number\b|\baccount no\b|\biban\b|\bifsc\b|\bcif no\b|\bwithdrawals\b|\bdeposits\b/.test(lower)) scores.bank_statement += 3;

  if (/\bpay slip\b|\bpayslip\b|\bsalary slip\b|\bgross pay\b|\bnet pay\b/.test(lower)) scores.payslip += 6;
  if (/\bemployee id\b|\bpay period\b|\bdeductions\b/.test(lower)) scores.payslip += 4;

  if (/\bpassport\b|\bdriver.?s? license\b|\bkyc\b|\bdate of birth\b|\bcertificate of incorporation\b/.test(lower)) scores.kyc_id += 5;
  if (/\bpan\b|\bgstin\b|\bssn\b|\bnationality\b/.test(lower)) scores.kyc_id += 2;

  let bestType = 'universal';
  let bestScore = 0;
  for (const [type, score] of Object.entries(scores)) {
    if (score > bestScore) {
      bestType = type;
      bestScore = score;
    }
  }

  return bestScore >= 3 ? bestType : 'universal';
}

function detectCurrency(text) {
  if (/₹|\bINR\b|\bRs\.?\s?\d/i.test(text)) return 'INR';
  if (/€|\bEUR\b/i.test(text)) return 'EUR';
  if (/£|\bGBP\b/i.test(text)) return 'GBP';
  if (/¥|\bJPY\b/i.test(text)) return 'JPY';
  if (/\bCAD\b|C\$/i.test(text)) return 'CAD';
  if (/\bAUD\b|A\$/i.test(text)) return 'AUD';
  if (/\$|\bUSD\b/i.test(text)) return 'USD';
  return null;
}

function parseAmount(raw) {
  if (raw === null || raw === undefined) return null;
  const cleaned = String(raw).replace(/[^0-9.,-]/g, '');
  if (!cleaned) return null;
  const normalized = cleaned.replace(/,/g, '');
  const num = parseFloat(normalized);
  return Number.isFinite(num) ? num : null;
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function toCamelKey(label) {
  return label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+(.)/g, (_, chr) => chr.toUpperCase())
    .replace(/[^a-zA-Z0-9]/g, '') || 'field';
}

function findValueByHints(lines, hints, fieldType) {
  const sortedHints = [...hints].sort((a, b) => b.length - a.length);

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    for (const hint of sortedHints) {
      const pattern = new RegExp(`^\\s*${escapeRegex(hint)}\\s*(?:\\([^)]*\\))?\\s*[:#\\-=]\\s*(.+)$`, 'i');
      const m = trimmed.match(pattern);
      if (m && m[1]) {
        const raw = m[1].trim();
        if (fieldType === 'currency' || fieldType === 'number') {
          const amt = parseAmount(raw);
          if (amt !== null) return { value: amt, confidence: 'high', source: 'local' };
        } else {
          return { value: raw, confidence: 'high', source: 'local' };
        }
      }
    }
  }

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    for (const hint of sortedHints) {
      const pattern = new RegExp(`\\b${escapeRegex(hint)}\\b(?:\\s*\\([^)]*\\))?\\s*[:#\\-=]\\s*([^\\n]+)`, 'i');
      const m = trimmed.match(pattern);
      if (m && m[1]) {
        const raw = m[1].trim().split(/\s{2,}/)[0].trim();
        if (!raw) continue;
        if (fieldType === 'currency' || fieldType === 'number') {
          const amt = parseAmount(raw);
          if (amt !== null) return { value: amt, confidence: 'medium', source: 'local' };
        } else {
          return { value: raw, confidence: 'medium', source: 'local' };
        }
      }
    }
  }

  return null;
}

function findBlockAfterLabel(lines, labels) {
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    for (const label of labels) {
      const re = new RegExp(`^${escapeRegex(label)}\\s*:\\s*(.*)$`, 'i');
      const m = line.match(re);
      if (m) {
        if (m[1] && m[1].trim().length > 1) {
          return { value: m[1].trim(), confidence: 'high', source: 'local' };
        }
        const collected = [];
        for (let j = i + 1; j < Math.min(i + 4, lines.length); j++) {
          const next = lines[j].trim();
          if (!next || /^[a-z\s]+:/i.test(next)) break;
          collected.push(next);
        }
        if (collected.length) {
          return { value: collected.join(', '), confidence: 'medium', source: 'local' };
        }
      }
    }
  }
  return null;
}

function extractLineItems(lines) {
  const items = [];
  const rowPattern = /^(.+?)\s{2,}(\d+(?:\.\d+)?)\s+\$?[€£₹]?\s*([0-9,]+\.\d{2})\s+\$?[€£₹]?\s*([0-9,]+\.\d{2})\s*$/;
  const fallbackRowPattern = /^(.+?)\s+(\d+(?:\.\d+)?)\s+[\$€£₹]?([0-9,]+\.\d{2})\s+[\$€£₹]?([0-9,]+\.\d{2})\s*$/;
  const skipWords = /^(subtotal|sub total|tax|vat|gst|tip|shipping|freight|total|grand total|amount due|balance due|description|item)/i;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.length < 8) continue;
    if (skipWords.test(trimmed)) continue;

    const match = trimmed.match(rowPattern) || trimmed.match(fallbackRowPattern);
    if (match) {
      const description = match[1].trim();
      const qty = parseFloat(match[2]);
      const unitPrice = parseAmount(match[3]);
      const amount = parseAmount(match[4]);
      if (description && Number.isFinite(qty) && unitPrice !== null && amount !== null) {
        items.push({ description, quantity: qty, unitPrice, amount });
      }
    }
  }

  return items;
}

/**
 * Cleans OCR noise symbols (from icons/borders) at the start of a line.
 */
function cleanOcrLine(line) {
  return String(line || '')
    .replace(/^[\s|¦!•·©®™\[\]{}()<>~—–_=+]+(?=[A-Za-z0-9])/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Dynamically extracts ALL Key: Value pairs from a document (supports 2-column OCR lines).
 */
function extractAllKeyValues(text, maxFields = 150) {
  const rawLines = (text || '').split(/\r?\n/);
  const found = [];
  const seenKeys = new Set();

  const skipLabels = /^(http|https|mailto|note|warning|important|page|post date|value date)$/i;

  for (const rawLine of rawLines) {
    if (found.length >= maxFields) break;
    const cleaned = cleanOcrLine(rawLine);
    if (!cleaned || cleaned.length > 260) continue;

    // Match one or more "Label : Value" pairs on a single line (handles 2-column PDFs/OCR)
    const pairRegex = /([A-Za-z][A-Za-z0-9\s/&#().-]{1,36}?)\s*[:=]\s*([^:=]+?)(?=(?:\s{2,}[A-Za-z][A-Za-z0-9\s/&#().-]{1,30}\s*[:=])|$)/g;
    let match;
    while ((match = pairRegex.exec(rawLine)) !== null) {
      if (found.length >= maxFields) break;
      const label = cleanOcrLine(match[1]).replace(/\s+/g, ' ').trim();
      const val = match[2].replace(/\s+/g, ' ').replace(/[|¦]+$/g, '').trim();
      if (!label || !val) continue;
      if (skipLabels.test(label)) continue;
      if (/^https?$/i.test(label)) continue;
      if (label.length < 2 || label.length > 40 || val.length > 180) continue;
      // Avoid accidental time matches like "09:42"
      if (/^\d+$/.test(label)) continue;

      const key = toCamelKey(label);
      if (!key || key.length < 2 || seenKeys.has(key)) continue;
      seenKeys.add(key);
      found.push({ key, label, value: val });
    }
  }

  return found;
}

/**
 * Extracts bank/account statement transaction rows (handles multi-line descriptions & Indian amounts).
 */
function extractBankTransactions(lines) {
  const transactions = [];
  const dateStartRe = /^\s*(\d{2}[/-]\d{2}[/-]\d{4})(?:\s+(\d{2}[/-]\d{2}[/-]\d{4}))?\s+(.+)$/;
  const amountTokenRe = /([0-9,]+\.\d{2}(?:\s*(?:DR|CR))?)/gi;

  let current = null;

  const flush = () => {
    if (current) {
      current.description = current.description.replace(/\s+/g, ' ').trim();
      transactions.push(current);
      current = null;
    }
  };

  for (const rawLine of lines) {
    const line = cleanOcrLine(rawLine);
    if (!line) continue;

    // Stop or skip header lines
    if (/^(post date|value date|statement\s*:|page\s+\d)/i.test(line)) continue;

    const dm = line.match(dateStartRe);
    if (dm) {
      flush();
      const postDate = dm[1];
      const valueDate = dm[2] || postDate;
      const rest = dm[3].trim();

      const amounts = Array.from(rest.matchAll(amountTokenRe)).map((m) => m[1].trim());
      let balance = '';
      let txAmount = '';
      let desc = rest;

      if (amounts.length >= 2) {
        balance = amounts[amounts.length - 1];
        txAmount = amounts[amounts.length - 2];
        const firstAmtIdx = rest.indexOf(txAmount);
        if (firstAmtIdx > 0) desc = rest.slice(0, firstAmtIdx).trim();
      } else if (amounts.length === 1) {
        const amt = amounts[0];
        if (/DR|CR/i.test(amt)) {
          balance = amt;
        } else {
          txAmount = amt;
        }
        const idx = rest.indexOf(amt);
        if (idx > 0) desc = rest.slice(0, idx).trim();
      }

      // Clean trailing dash placeholders ("- -")
      desc = desc.replace(/(?:\s+-\s*)+$/g, '').trim();

      current = {
        postDate,
        valueDate,
        description: desc,
        refNo: '-',
        amount: txAmount || '-',
        balance: balance || '-'
      };
    } else if (current) {
      // Continuation line of the transaction description (ignore pure dashes or footer noise)
      if (!/^[-=_|]+$/.test(line) && line.length < 120) {
        const trailingAmounts = Array.from(line.matchAll(amountTokenRe)).map((m) => m[1].trim());
        if (trailingAmounts.length >= 1 && current.balance === '-') {
          current.balance = trailingAmounts[trailingAmounts.length - 1];
          if (trailingAmounts.length >= 2 && current.amount === '-') {
            current.amount = trailingAmounts[trailingAmounts.length - 2];
          }
          const stripped = line.replace(amountTokenRe, '').replace(/\s+-\s*/g, ' ').trim();
          if (stripped) current.description += ' ' + stripped;
        } else {
          current.description += ' ' + line;
        }
      }
    }
  }

  flush();

  return transactions.map((t) => ({
    description: `[${t.postDate}] ${t.description}${t.balance && t.balance !== '-' ? ` (Bal: ${t.balance})` : ''}`,
    quantity: 1,
    unitPrice: parseAmount(t.amount) ?? 0,
    amount: parseAmount(t.amount) ?? 0,
    // Extra raw columns for table view / JSON
    postDate: t.postDate,
    valueDate: t.valueDate,
    details: t.description,
    balance: t.balance
  }));
}

/**
 * Universal free extractor for ANY document type:
 * Automatically discovers ALL Key: Value pairs, entities, dates, amounts, URLs, emails, phones, and tables.
 */
function extractUniversal(text, existingTables = []) {
  const lines = (text || '').split(/\r?\n/);
  const fields = {};
  const confidence = {};
  const sources = {};
  const fieldDefs = [];

  const addField = (key, label, value, conf = 'high', type = 'text') => {
    if (value === null || value === undefined || value === '') return;
    if (key in fields) return;
    fields[key] = value;
    confidence[key] = conf;
    sources[key] = 'local';
    fieldDefs.push({ key, label, type });
  };

  // Document title (first non-empty short line)
  const titleLine = lines.map((l) => cleanOcrLine(l)).find((l) => l.length > 2 && l.length < 90 && !l.startsWith('==='));
  if (titleLine) {
    addField('documentTitle', 'Document Title', titleLine, 'medium');
  }

  // Extract ALL Key: Value pairs found anywhere in the document (no tiny cap!)
  const dynamicPairs = extractAllKeyValues(text, 150);
  for (const pair of dynamicPairs) {
    addField(pair.key, pair.label, pair.value, 'high');
  }

  // Smart Entity Extraction
  const emails = Array.from(new Set((text || '').match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) || []));
  if (emails.length) addField('detectedEmails', 'Detected Emails', emails.join(', '), 'high');

  const phones = Array.from(new Set((text || '').match(/(?:\+?\d{1,3}[\s.-]?)?\(?\d{3,5}\)?[\s.-]?\d{3,4}[\s.-]?\d{3,4}/g) || []))
    .filter((p) => p.replace(/\D/g, '').length >= 7 && p.replace(/\D/g, '').length <= 15);
  if (phones.length) addField('detectedPhones', 'Detected Phones', phones.slice(0, 8).join(', '), 'medium');

  const ifsc = Array.from(new Set((text || '').match(/\b[A-Z]{4}0[A-Z0-9]{6}\b/g) || []));
  if (ifsc.length) addField('detectedIfscCodes', 'Detected IFSC Codes', ifsc.join(', '), 'high');

  const dates = Array.from(new Set((text || '').match(/\b(?:\d{4}-\d{2}-\d{2}|\d{1,2}[/-]\d{1,2}[/-]\d{2,4})\b/g) || []));
  if (dates.length) addField('detectedDates', 'Detected Dates', dates.slice(0, 12).join(', '), 'medium');

  const amounts = Array.from(new Set((text || '').match(/(?:[$€£₹]\s?)?[0-9,]+\.\d{2}(?:\s?(?:DR|CR))?/gi) || []));
  if (amounts.length) addField('detectedAmounts', 'Detected Amounts', amounts.slice(0, 15).join(', '), 'medium');

  const urls = Array.from(new Set((text || '').match(/https?:\/\/[^\s)>"']+/gi) || []));
  if (urls.length) addField('detectedUrls', 'Detected URLs', urls.slice(0, 5).join(', '), 'high');

  const currency = detectCurrency(text || '');
  if (currency) addField('currency', 'Currency', currency, 'high');

  const wordCount = (text || '').trim().split(/\s+/).filter(Boolean).length;
  addField('wordCount', 'Word Count', wordCount, 'high', 'number');

  const lineItems = existingTables.length
    ? existingTables
    : (extractBankTransactions(lines).length ? extractBankTransactions(lines) : extractLineItems(lines));

  return {
    fields,
    confidence,
    sources,
    fieldDefs,
    lineItems,
    engine: 'local-free'
  };
}

/**
 * Extracts structured fields using local rules and heuristics (100% free).
 * ALSO automatically appends ALL extra Key: Value pairs found in the document
 * so NO data is ever left behind!
 */
function extractLocal(text, template, existingTables = []) {
  if (template.isUniversal) {
    return extractUniversal(text, existingTables);
  }

  const lines = (text || '').split(/\r?\n/);
  const fields = {};
  const confidence = {};
  const sources = {};
  const fieldDefs = [...(template.fields || [])];

  const currency = detectCurrency(text || '');

  for (const fieldDef of template.fields || []) {
    const hints = Array.isArray(fieldDef.hints) && fieldDef.hints.length > 0
      ? fieldDef.hints
      : [fieldDef.label || fieldDef.key];

    let match = null;

    if (fieldDef.key === 'currency' && currency) {
      match = { value: currency, confidence: 'high', source: 'local' };
    } else if (fieldDef.key === 'customerName' || fieldDef.key === 'shipTo') {
      match = findBlockAfterLabel(lines, hints) || findValueByHints(lines, hints, fieldDef.type);
    } else if (fieldDef.key === 'email') {
      const m = (text || '').match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
      if (m) match = { value: m[0], confidence: 'high', source: 'local' };
    } else if (fieldDef.key === 'phone') {
      const m = (text || '').match(/(?:\+?\d{1,3}[\s.-]?)?\(?\d{3,5}\)?[\s.-]?\d{3,4}[\s.-]?\d{3,4}/);
      if (m && m[0].replace(/\D/g, '').length >= 7) {
        match = { value: m[0], confidence: 'medium', source: 'local' };
      }
    } else if (fieldDef.key === 'linkedin') {
      const m = (text || '').match(/https?:\/\/[^\s)>"']+/i);
      if (m) match = { value: m[0], confidence: 'high', source: 'local' };
    } else if (
      fieldDef.key === 'vendorName' ||
      fieldDef.key === 'merchantName' ||
      fieldDef.key === 'fullName' ||
      fieldDef.key === 'companyName' ||
      fieldDef.key === 'bankName'
    ) {
      match = findValueByHints(lines, hints, fieldDef.type);
      if (!match) {
        const firstLine = lines
          .map((l) => cleanOcrLine(l))
          .find((l) => l.length > 2 && !/^(tax invoice|invoice|receipt|purchase order|page \d|resume|cv|statement of account)/i.test(l));
        if (firstLine) {
          match = { value: firstLine, confidence: 'low', source: 'local' };
        }
      }
    } else {
      match = findValueByHints(lines, hints, fieldDef.type);
    }

    if (match) {
      fields[fieldDef.key] = match.value;
      confidence[fieldDef.key] = match.confidence;
      sources[fieldDef.key] = match.source;
    } else {
      fields[fieldDef.key] = null;
      confidence[fieldDef.key] = 'missing';
      sources[fieldDef.key] = 'local';
    }
  }

  // 🔥 Dynamically capture ALL additional Key: Value pairs present in the document!
  const knownHints = new Set();
  for (const fd of template.fields || []) {
    knownHints.add(fd.key.toLowerCase());
    knownHints.add((fd.label || '').toLowerCase());
    (fd.hints || []).forEach((h) => knownHints.add(h.toLowerCase()));
  }

  const allPairs = extractAllKeyValues(text, 150);
  for (const pair of allPairs) {
    if (pair.key in fields) continue;
    // Skip if it's already represented as a non-null template field
    const labelLower = pair.label.toLowerCase();
    const alreadyMapped = (template.fields || []).some(
      (fd) => fields[fd.key] !== null && fields[fd.key] !== '' && (
        fd.key.toLowerCase() === pair.key.toLowerCase() ||
        (fd.hints || []).some((h) => h.toLowerCase() === labelLower)
      )
    );
    if (alreadyMapped) continue;

    fields[pair.key] = pair.value;
    confidence[pair.key] = 'high';
    sources[pair.key] = 'local-dynamic';
    fieldDefs.push({ key: pair.key, label: pair.label, type: 'text' });
  }

  // Capture bank statement emails/IFSC if missed
  const allEmails = Array.from(new Set((text || '').match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) || []));
  if (allEmails.length && !('detectedEmails' in fields)) {
    fields.detectedEmails = allEmails.join(', ');
    confidence.detectedEmails = 'high';
    sources.detectedEmails = 'local-dynamic';
    fieldDefs.push({ key: 'detectedEmails', label: 'All Emails Found', type: 'text' });
  }

  if ('date' in fields && !fields.date) {
    const dm = (text || '').match(/\b(\d{4}-\d{2}-\d{2}|\d{1,2}[/-]\d{1,2}[/-]\d{2,4})\b/);
    if (dm) {
      fields.date = dm[1];
      confidence.date = 'low';
    }
  }

  const bankTx = extractBankTransactions(lines);
  const lineItems = template.hasLineItems !== false
    ? (existingTables.length ? existingTables : (bankTx.length ? bankTx : extractLineItems(lines)))
    : (bankTx.length ? bankTx : []);

  return {
    fields,
    confidence,
    sources,
    fieldDefs,
    lineItems,
    engine: 'local-free'
  };
}

function resolveTemplate(templateId, customSchemas, text) {
  if (!templateId || templateId === 'auto') {
    const detected = classifyDocument(text);
    if (BUILTIN_TEMPLATES[detected]) {
      return { template: BUILTIN_TEMPLATES[detected], detectedType: detected };
    }
    return { template: BUILTIN_TEMPLATES.universal, detectedType: 'universal' };
  }

  if (BUILTIN_TEMPLATES[templateId]) {
    return { template: BUILTIN_TEMPLATES[templateId], detectedType: templateId };
  }

  const custom = (customSchemas || []).find((s) => s.id === templateId);
  if (custom) {
    return { template: custom, detectedType: custom.id };
  }

  return { template: BUILTIN_TEMPLATES.universal, detectedType: 'universal' };
}

module.exports = {
  extractRawText,
  classifyDocument,
  extractLocal,
  resolveTemplate
};
