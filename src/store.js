const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', 'data');
const STORE_PATH = path.join(DATA_DIR, 'store.json');

function ensureStore() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(STORE_PATH)) {
    const initial = {
      history: [],
      customSchemas: [
        {
          id: 'custom-nda',
          name: 'Contract / NDA',
          description: 'Sample custom schema for extracting key legal agreement metadata.',
          builtin: false,
          hasLineItems: false,
          fields: [
            { key: 'agreementTitle', label: 'Agreement Title', type: 'text', hints: ['title', 'agreement', 'contract'] },
            { key: 'partyA', label: 'Party A / Disclosing Party', type: 'text', hints: ['party a', 'disclosing party', 'between', 'company'] },
            { key: 'partyB', label: 'Party B / Receiving Party', type: 'text', hints: ['party b', 'receiving party', 'vendor', 'client'] },
            { key: 'effectiveDate', label: 'Effective Date', type: 'date', hints: ['effective date', 'dated', 'start date'] },
            { key: 'expirationDate', label: 'Expiration Date', type: 'date', hints: ['expiration date', 'end date', 'term'] },
            { key: 'governingLaw', label: 'Governing Law', type: 'text', hints: ['governing law', 'jurisdiction'] },
            { key: 'contractValue', label: 'Contract Value', type: 'currency', hints: ['value', 'fee', 'total fee', 'amount'] }
          ]
        }
      ]
    };
    fs.writeFileSync(STORE_PATH, JSON.stringify(initial, null, 2), 'utf8');
  }
}

function readStore() {
  ensureStore();
  try {
    return JSON.parse(fs.readFileSync(STORE_PATH, 'utf8'));
  } catch {
    return { history: [], customSchemas: [] };
  }
}

function writeStore(store) {
  ensureStore();
  fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), 'utf8');
}

function addHistoryRecord(record) {
  const store = readStore();
  store.history.unshift(record);
  if (store.history.length > 200) {
    store.history = store.history.slice(0, 200);
  }
  writeStore(store);
  return record;
}

function getHistory() {
  return readStore().history || [];
}

function deleteHistoryRecord(id) {
  const store = readStore();
  const before = store.history.length;
  store.history = store.history.filter((r) => r.id !== id);
  writeStore(store);
  return store.history.length < before;
}

function updateHistoryStatus(id, status) {
  const allowed = ['pending', 'approved', 'flagged', 'exported'];
  if (!allowed.includes(status)) return null;
  const store = readStore();
  const rec = store.history.find((r) => r.id === id);
  if (!rec) return null;
  rec.reviewStatus = status;
  rec.updatedAt = new Date().toISOString();
  writeStore(store);
  return rec;
}

function getCustomSchemas() {
  return readStore().customSchemas || [];
}

function saveCustomSchema(schema) {
  const store = readStore();
  const existingIdx = store.customSchemas.findIndex((s) => s.id === schema.id);
  if (existingIdx >= 0) {
    store.customSchemas[existingIdx] = schema;
  } else {
    store.customSchemas.push(schema);
  }
  writeStore(store);
  return schema;
}

function deleteCustomSchema(id) {
  const store = readStore();
  const before = store.customSchemas.length;
  store.customSchemas = store.customSchemas.filter((s) => s.id !== id);
  writeStore(store);
  return store.customSchemas.length < before;
}

module.exports = {
  readStore,
  addHistoryRecord,
  getHistory,
  deleteHistoryRecord,
  updateHistoryStatus,
  getCustomSchemas,
  saveCustomSchema,
  deleteCustomSchema
};
