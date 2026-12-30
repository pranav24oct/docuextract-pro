const test = require('node:test');
const assert = require('node:assert/strict');
const { SAMPLE_DOCUMENTS } = require('../src/templates');
const { extractLocal, resolveTemplate, extractRawText } = require('../src/extractor');
const { validateExtraction } = require('../src/validator');
const { generateCSV, generateXLSXBuffer } = require('../src/exporter');
const { maskRecordsPII } = require('../src/privacy');

test('Sample invoice extracts all key fields, 4 line items, and passes validation', () => {
  const doc = SAMPLE_DOCUMENTS.find((d) => d.id === 'sample-invoice');
  const { template, detectedType } = resolveTemplate('auto', [], doc.content);
  assert.equal(detectedType, 'invoice');
  const res = extractLocal(doc.content, template);
  assert.equal(res.fields.invoiceNumber, 'INV-2026-0482');
  assert.equal(res.fields.totalAmount, 9276.75);
  assert.equal(res.lineItems.length, 4);
  const v = validateExtraction({ ...res, detectedType });
  assert.equal(v.status, 'pass');
  assert.ok(v.score >= 85);
});

test('Sample receipt extracts total paid and payment method', () => {
  const doc = SAMPLE_DOCUMENTS.find((d) => d.id === 'sample-receipt');
  const { template, detectedType } = resolveTemplate('auto', [], doc.content);
  assert.equal(detectedType, 'receipt');
  const res = extractLocal(doc.content, template);
  assert.equal(res.fields.receiptNumber, 'RCP-90341');
  assert.equal(res.fields.totalAmount, 88.48);
  assert.equal(res.fields.paymentMethod, 'Visa');
  assert.equal(res.lineItems.length, 3);
});

test('Sample purchase order extracts PO number and totals', () => {
  const doc = SAMPLE_DOCUMENTS.find((d) => d.id === 'sample-po');
  const { template, detectedType } = resolveTemplate('auto', [], doc.content);
  assert.equal(detectedType, 'purchase_order');
  const res = extractLocal(doc.content, template);
  assert.equal(res.fields.poNumber, 'PO-2026-1190');
  assert.equal(res.fields.totalAmount, 5448);
});

test('Sample contract and resume classify and extract accurately', () => {
  const contract = SAMPLE_DOCUMENTS.find((d) => d.id === 'sample-contract');
  const cRes = resolveTemplate('auto', [], contract.content);
  assert.equal(cRes.detectedType, 'contract');
  assert.equal(extractLocal(contract.content, cRes.template).fields.contractNumber, 'NDA-2026-089');

  const resume = SAMPLE_DOCUMENTS.find((d) => d.id === 'sample-resume');
  const rRes = resolveTemplate('auto', [], resume.content);
  assert.equal(rRes.detectedType, 'resume');
  assert.equal(extractLocal(resume.content, rRes.template).fields.email, 'priya.sharma@example.com');
});

test('Universal fallback extracts arbitrary Key:Value pairs and entities', () => {
  const text = 'QUARTERLY REPORT\nPrepared By: Finance\nRevenue: $1,250,000.00\nContact: cfo@acme.org';
  const { template, detectedType } = resolveTemplate('auto', [], text);
  assert.equal(detectedType, 'universal');
  const res = extractLocal(text, template);
  assert.equal(res.fields.preparedBy, 'Finance');
  assert.equal(res.fields.detectedEmails, 'cfo@acme.org');
});

test('Bank statement extracts dynamic loan fields and transaction rows', () => {
  const stmt = `STATEMENT OF ACCOUNT
Date of Statement : 23-12-2026   IFSC Code : SBIN0021443
Sanctioned Amount : 16,00,000.00   Account No : 44597120569
Currency : INR
22/12/2026 22/12/2026 ADVANCE TO GL - 47,750.00 - 7,12,509.00DR`;
  const { template, detectedType } = resolveTemplate('auto', [], stmt);
  assert.equal(detectedType, 'bank_statement');
  const res = extractLocal(stmt, template);
  assert.equal(res.fields.ifscCode, 'SBIN0021443');
  assert.equal(res.fields.sanctionedAmount, '16,00,000.00');
  assert.equal(res.lineItems.length, 1);
  assert.equal(res.lineItems[0].postDate, '22/12/2026');
  const v = validateExtraction({ ...res, detectedType });
  assert.ok(v.checks.some((c) => c.name === 'IFSC Code Format' && c.status === 'pass'));
});

test('HTML parsing strips tags cleanly', async () => {
  const raw = await extractRawText({
    originalname: 'memo.html',
    mimetype: 'text/html',
    buffer: Buffer.from('<h1>HR Notice</h1><p>Email: hr@test.com</p>')
  });
  assert.equal(raw.method, 'html-xml-local');
  assert.match(raw.text, /HR Notice/);
  assert.match(raw.text, /hr@test.com/);
});

test('CSV and Excel exporters return valid outputs', () => {
  const rec = {
    id: 'test-1',
    filename: 'inv.txt',
    templateId: 'invoice',
    templateName: 'Invoice',
    engine: 'local-free',
    processedAt: new Date().toISOString(),
    fields: { invoiceNumber: 'INV-1', totalAmount: 100 },
    lineItems: [{ description: 'Item A', quantity: 2, unitPrice: 50, amount: 100 }]
  };
  const csv = generateCSV([rec]);
  assert.ok(csv.includes('INV-1'));
  const xlsx = generateXLSXBuffer([rec]);
  assert.ok(xlsx.length > 5000);
});

test('PII masking redacts account numbers, emails, and tax IDs', () => {
  const [masked] = maskRecordsPII([{
    fields: {
      accountNumber: '44597120569',
      email: 'gajanan.bahekar3582@gmail.com',
      vendorTaxId: '84-2910452',
      product: 'Education Loan'
    }
  }]);
  assert.equal(masked.fields.accountNumber, 'XXXXXXX0569');
  assert.equal(masked.fields.email, 'ga***@gmail.com');
  assert.equal(masked.fields.vendorTaxId, 'XXXXXX0452');
  assert.equal(masked.fields.product, 'Education Loan');
});
