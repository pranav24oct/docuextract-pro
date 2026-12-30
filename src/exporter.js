const XLSX = require('xlsx');

function csvEscape(val) {
  if (val === null || val === undefined) return '';
  const str = String(val);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Flattens extraction records into summary rows (one row per document).
 */
function buildSummaryRows(records) {
  const allKeys = new Set();
  for (const r of records) {
    Object.keys(r.fields || {}).forEach((k) => allKeys.add(k));
  }
  const fieldKeys = Array.from(allKeys);

  return records.map((r) => {
    const row = {
      id: r.id,
      filename: r.filename,
      templateName: r.templateName || r.templateId,
      engine: r.engine,
      processedAt: r.processedAt
    };
    for (const k of fieldKeys) {
      row[k] = r.fields && r.fields[k] !== undefined && r.fields[k] !== null ? r.fields[k] : '';
    }
    row.lineItemCount = Array.isArray(r.lineItems) ? r.lineItems.length : 0;
    return row;
  });
}

/**
 * Flattens line items across all records.
 */
function buildLineItemRows(records) {
  const rows = [];
  for (const r of records) {
    for (const item of r.lineItems || []) {
      const row = {
        documentId: r.id,
        filename: r.filename,
        description: item.description ?? '',
        quantity: item.quantity ?? '',
        unitPrice: item.unitPrice ?? '',
        amount: item.amount ?? ''
      };
      if (item.postDate !== undefined) row.postDate = item.postDate;
      if (item.valueDate !== undefined) row.valueDate = item.valueDate;
      if (item.details !== undefined) row.details = item.details;
      if (item.balance !== undefined) row.balance = item.balance;
      rows.push(row);
    }
  }
  return rows;
}

function generateCSV(records) {
  const rows = buildSummaryRows(records);
  if (rows.length === 0) return '';
  const headers = Object.keys(rows[0]);
  const lines = [
    headers.map(csvEscape).join(','),
    ...rows.map((row) => headers.map((h) => csvEscape(row[h])).join(','))
  ];
  return lines.join('\r\n');
}

function generateXLSXBuffer(records) {
  const wb = XLSX.utils.book_new();
  const summaryRows = buildSummaryRows(records);
  const summarySheet = XLSX.utils.json_to_sheet(summaryRows.length ? summaryRows : [{ message: 'No records' }]);
  XLSX.utils.book_append_sheet(wb, summarySheet, 'Summary');

  const lineItemRows = buildLineItemRows(records);
  if (lineItemRows.length > 0) {
    const lineSheet = XLSX.utils.json_to_sheet(lineItemRows);
    XLSX.utils.book_append_sheet(wb, lineSheet, 'Line Items');
  }

  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
}

module.exports = {
  generateCSV,
  generateXLSXBuffer
};
