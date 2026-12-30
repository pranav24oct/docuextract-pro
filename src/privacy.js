const SENSITIVE_KEY_RE = /(account|acct|iban|cif|tax|pan|gstin|ssn|ein|tin|email|phone|mobile|tel|card|lastfour|passport|license|idnumber)/i;

function maskEmail(val) {
  const s = String(val);
  const [local, domain] = s.split('@');
  if (!domain) return s;
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${domain}`;
}

function maskGeneric(val) {
  const s = String(val).trim();
  if (s.length <= 4) return '****';
  return 'X'.repeat(Math.max(4, s.length - 4)) + s.slice(-4);
}

/**
 * Returns a deep-cloned copy of records with sensitive PII fields masked.
 */
function maskRecordsPII(records) {
  return (records || []).map((rec) => {
    const maskedFields = {};
    for (const [k, v] of Object.entries(rec.fields || {})) {
      if (v === null || v === undefined || v === '') {
        maskedFields[k] = v;
        continue;
      }
      const str = String(v);
      if (/email/i.test(k) || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(str)) {
        maskedFields[k] = str
          .split(',')
          .map((part) => maskEmail(part.trim()))
          .join(', ');
      } else if (SENSITIVE_KEY_RE.test(k)) {
        maskedFields[k] = maskGeneric(str);
      } else {
        maskedFields[k] = v;
      }
    }
    return {
      ...rec,
      fields: maskedFields,
      piiMasked: true
    };
  });
}

module.exports = {
  maskRecordsPII
};
