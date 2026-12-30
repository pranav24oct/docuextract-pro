/**
 * Optional Gemini AI extraction via REST API.
 * Works with both text and multimodal inputs (images / scanned PDFs).
 */
async function extractWithGemini({ apiKey, model, text, file, template }) {
  const targetModel = model || process.env.GEMINI_MODEL || 'gemini-2.5-flash';
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(targetModel)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const fieldSpecs = (template.fields || [])
    .map((f) => `- "${f.key}" (${f.type || 'text'}): ${f.label}${f.hints?.length ? ` [aliases: ${f.hints.join(', ')}]` : ''}`)
    .join('\n');

  const prompt = `You are a high-accuracy corporate document data extraction engine.
Extract structured data from the provided document strictly according to this template: "${template.name}".

Return ONLY valid JSON with this exact shape:
{
  "documentType": "${template.id}",
  "fields": {
    // Include every key listed below; use null if not present in the document.
    // Use numeric values (no currency symbols) for currency/number fields.
  },
  "lineItems": [
    // Array of { "description": string, "quantity": number, "unitPrice": number, "amount": number } if applicable, else []
  ],
  "confidence": {
    // Map each field key to "high", "medium", "low", or "missing"
  },
  "notes": "Brief 1-line summary or warning if any text was unclear"
}

Fields to extract:
${fieldSpecs}
${text ? `\nExtracted document text:\n"""\n${text.slice(0, 30000)}\n"""` : ''}`;

  const parts = [{ text: prompt }];

  // Attach image or PDF directly for multimodal vision extraction
  if (file && file.buffer) {
    const mime = (file.mimetype || '').toLowerCase();
    if (mime.startsWith('image/') || mime === 'application/pdf') {
      if (file.buffer.length <= 12 * 1024 * 1024) {
        parts.push({
          inline_data: {
            mime_type: mime,
            data: file.buffer.toString('base64')
          }
        });
      }
    }
  }

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts }],
      generationConfig: {
        temperature: 0.1,
        responseMimeType: 'application/json'
      }
    })
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Gemini API error (${response.status}): ${errText.slice(0, 240)}`);
  }

  const data = await response.json();
  const rawContent = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawContent) {
    throw new Error('Gemini API returned an empty response.');
  }

  const cleaned = rawContent.replace(/^```json\s*/i, '').replace(/```\s*$/, '').trim();
  const parsed = JSON.parse(cleaned);

  const fields = {};
  const confidence = {};
  const sources = {};

  for (const fieldDef of template.fields || []) {
    const val = parsed.fields ? parsed.fields[fieldDef.key] : null;
    fields[fieldDef.key] = val === undefined ? null : val;
    confidence[fieldDef.key] = parsed.confidence?.[fieldDef.key] || (fields[fieldDef.key] !== null ? 'high' : 'missing');
    sources[fieldDef.key] = 'gemini';
  }

  return {
    fields,
    confidence,
    sources,
    lineItems: Array.isArray(parsed.lineItems) ? parsed.lineItems : [],
    notes: parsed.notes || null,
    engine: 'gemini-ai',
    model: targetModel
  };
}

module.exports = {
  extractWithGemini
};
