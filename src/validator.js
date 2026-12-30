function toNumber(val) {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'number') return Number.isFinite(val) ? val : null;
  const cleaned = String(val).replace(/[^0-9.-]/g, '');
  const n = parseFloat(cleaned);
  return Number.isFinite(n) ? n : null;
}

/**
 * Runs automated data-quality & cross-field validation checks on an extracted document.
 * Returns { score: 0..100, status: 'pass'|'warn'|'review', checks: [...] }
 */
function validateExtraction(record) {
  const fields = record.fields || {};
  const confidence = record.confidence || {};
  const lineItems = record.lineItems || [];
  const checks = [];

  const keys = Object.keys(fields);
  const populatedKeys = keys.filter((k) => fields[k] !== null && fields[k] !== undefined && String(fields[k]).trim() !== '');
  const highCount = populatedKeys.filter((k) => confidence[k] === 'high').length;
  const mediumCount = populatedKeys.filter((k) => confidence[k] === 'medium').length;
  const lowCount = populatedKeys.filter((k) => confidence[k] === 'low').length;

  // 1. Field completeness / coverage check
  const coveragePct = keys.length > 0 ? Math.round((populatedKeys.length / keys.length) * 100) : 0;
  checks.push({
    name: 'Field Coverage',
    status: coveragePct >= 60 ? 'pass' : coveragePct >= 30 ? 'warn' : 'info',
    message: `${populatedKeys.length} of ${keys.length} fields populated (${coveragePct}%).`
  });

  // 2. Invoice / Receipt / PO arithmetic cross-check
  const subtotal = toNumber(fields.subtotal);
  const tax = toNumber(fields.taxAmount) ?? 0;
  const tip = toNumber(fields.tipAmount) ?? 0;
  const shipping = toNumber(fields.shippingAmount) ?? 0;
  const total = toNumber(fields.totalAmount);

  if (subtotal !== null && total !== null) {
    const expected = +(subtotal + tax + tip + shipping).toFixed(2);
    const diff = Math.abs(expected - total);
    if (diff <= 0.05) {
      checks.push({
        name: 'Total Math Check',
        status: 'pass',
        message: `Subtotal + Tax/Fees (${expected.toFixed(2)}) matches Total (${total.toFixed(2)}).`
      });
    } else {
      checks.push({
        name: 'Total Math Check',
        status: 'warn',
        message: `Expected ${expected.toFixed(2)} (Subtotal + Tax/Fees), but Total is ${total.toFixed(2)} (diff: ${diff.toFixed(2)}).`
      });
    }
  }

  // 3. Line items sum check (skip for bank statements)
  if (record.detectedType !== 'bank_statement' && subtotal !== null && lineItems.length > 0) {
    const itemsSum = +lineItems.reduce((acc, item) => acc + (toNumber(item.amount) ?? 0), 0).toFixed(2);
    const diff = Math.abs(itemsSum - subtotal);
    if (diff <= 0.05) {
      checks.push({
        name: 'Line Items Sum',
        status: 'pass',
        message: `Sum of ${lineItems.length} line item(s) (${itemsSum.toFixed(2)}) matches Subtotal (${subtotal.toFixed(2)}).`
      });
    } else {
      checks.push({
        name: 'Line Items Sum',
        status: 'warn',
        message: `Line items sum to ${itemsSum.toFixed(2)}, while Subtotal is ${subtotal.toFixed(2)}.`
      });
    }
  }

  // 4. Bank statement IFSC format check
  const ifscVal = fields.ifscCode || fields.ifscRouting;
  if (ifscVal) {
    const validIfsc = /^[A-Z]{4}0[A-Z0-9]{6}$/i.test(String(ifscVal).trim());
    checks.push({
      name: 'IFSC Code Format',
      status: validIfsc ? 'pass' : 'warn',
      message: validIfsc
        ? `Valid IFSC format (${String(ifscVal).trim()}).`
        : `IFSC "${ifscVal}" does not match standard 11-character format.`
    });
  }

  // 5. Email syntax check
  const emailVal = fields.email || fields.branchEmail;
  if (emailVal) {
    const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(emailVal).trim());
    checks.push({
      name: 'Email Format',
      status: validEmail ? 'pass' : 'warn',
      message: validEmail ? `Valid email (${emailVal}).` : `Email "${emailVal}" may be malformed.`
    });
  }

  // 6. Transaction / table extraction check
  if (lineItems.length > 0) {
    checks.push({
      name: 'Table Rows Extracted',
      status: 'pass',
      message: `Extracted ${lineItems.length} structured row(s).`
    });
  }

  // Compute weighted Quality Score (0..100)
  let score = 0;
  if (populatedKeys.length > 0) {
    const confWeight = (highCount * 1.0 + mediumCount * 0.72 + lowCount * 0.45) / populatedKeys.length;
    score = Math.round(confWeight * 70 + (Math.min(coveragePct, 100) / 100) * 30);
  }
  const hasWarn = checks.some((c) => c.status === 'warn');
  if (hasWarn) score = Math.max(40, score - 6);
  if (record.ocrConfidence !== null && record.ocrConfidence !== undefined) {
    score = Math.round(score * 0.8 + record.ocrConfidence * 0.2);
  }

  score = Math.max(0, Math.min(100, score));

  return {
    score,
    status: score >= 80 && !hasWarn ? 'pass' : score >= 55 ? 'warn' : 'review',
    populatedFields: populatedKeys.length,
    totalFields: keys.length,
    highConfidenceCount: highCount,
    checks
  };
}

module.exports = {
  validateExtraction
};
