# DocuExtract Pro

A full-stack **hybrid document data extractor** for companies. Extract structured fields and line items from invoices, receipts, purchase orders, or any custom document type — with inline editing and one-click **CSV / Excel (.xlsx) / JSON** export.

## Features
- **Built-in Business Templates**: Auto-detects and extracts **Invoices**, **Receipts**, and **Purchase Orders** (including line items tables).
- **Custom Schema Builder**: Define your own fields (`text`, `currency`, `number`, `date`) and label aliases for contracts, NDAs, KYC forms, or any company document.
- **Hybrid Extraction Engine**:
  - **Local Engine (Offline, Free)**: Digital PDF text parsing (`pdf-parse`), image OCR (`tesseract.js`), and rule-based field/table extraction with confidence badges.
  - **Optional Gemini AI Mode**: Add a `GEMINI_API_KEY` (in `.env` or via the **AI Settings** modal in the UI) for multimodal vision extraction on scanned PDFs, complex tables, and arbitrary layouts. Automatically falls back to local extraction if unconfigured.
- **Batch Processing & History**: Upload up to 10 documents at once, search/filter processed history, and batch-export to Excel or CSV.
- **One-Click Exports**: Real `.xlsx` workbooks (with separate **Summary** and **Line Items** sheets), properly escaped `.csv`, and formatted `.json`.

## Quick Start

```powershell
cd document-extractor
npm install
npm start
```

Open **http://localhost:3080** in your browser.

## Optional AI Configuration

Copy `.env.example` to `.env` and add your Gemini API key:

```env
PORT=3080
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=gemini-2.5-flash
```

Or click **AI Settings** in the top bar of the web app to enter your key (stored locally in your browser).
