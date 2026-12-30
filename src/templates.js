const BUILTIN_TEMPLATES = {
  universal: {
    id: 'universal',
    name: 'Any Document (Universal Auto-Extract)',
    description: 'Works free on ANY document — auto-extracts key-value pairs, entities (emails, phones, dates, amounts, IDs), and tables.',
    builtin: true,
    hasLineItems: true,
    isUniversal: true,
    fields: []
  },
  invoice: {
    id: 'invoice',
    name: 'Invoice',
    description: 'Vendor invoices with totals, tax, dates, billing details, and line items.',
    builtin: true,
    hasLineItems: true,
    fields: [
      { key: 'invoiceNumber', label: 'Invoice Number', type: 'text', hints: ['invoice #', 'invoice no', 'inv no', 'invoice number', 'inv #'] },
      { key: 'vendorName', label: 'Vendor / Supplier', type: 'text', hints: ['from', 'vendor', 'supplier', 'seller', 'company'] },
      { key: 'vendorTaxId', label: 'Vendor Tax ID / GST / VAT', type: 'text', hints: ['gstin', 'gst', 'vat', 'tax id', 'ein', 'tin', 'pan'] },
      { key: 'customerName', label: 'Bill To / Customer', type: 'text', hints: ['bill to', 'billed to', 'customer', 'client', 'buyer'] },
      { key: 'invoiceDate', label: 'Invoice Date', type: 'date', hints: ['invoice date', 'date of issue', 'issue date', 'dated', 'date'] },
      { key: 'dueDate', label: 'Due Date', type: 'date', hints: ['due date', 'payment due', 'pay by'] },
      { key: 'poNumber', label: 'PO Reference', type: 'text', hints: ['po #', 'po no', 'purchase order', 'po number'] },
      { key: 'currency', label: 'Currency', type: 'text', hints: ['currency'] },
      { key: 'subtotal', label: 'Subtotal', type: 'currency', hints: ['subtotal', 'sub total', 'sub-total', 'net amount', 'taxable amount'] },
      { key: 'taxAmount', label: 'Tax Amount', type: 'currency', hints: ['tax', 'vat', 'gst', 'sales tax', 'cgst', 'sgst', 'igst'] },
      { key: 'totalAmount', label: 'Total Amount', type: 'currency', hints: ['total due', 'grand total', 'amount due', 'balance due', 'total amount', 'total'] },
      { key: 'paymentTerms', label: 'Payment Terms', type: 'text', hints: ['payment terms', 'terms', 'net'] },
      { key: 'email', label: 'Contact Email', type: 'text', hints: ['email', 'e-mail'] },
      { key: 'phone', label: 'Contact Phone', type: 'text', hints: ['phone', 'tel', 'telephone', 'mobile'] }
    ]
  },
  receipt: {
    id: 'receipt',
    name: 'Receipt',
    description: 'Expense receipts with merchant, date, payment method, tax, total, and items.',
    builtin: true,
    hasLineItems: true,
    fields: [
      { key: 'receiptNumber', label: 'Receipt Number', type: 'text', hints: ['receipt #', 'receipt no', 'receipt number', 'order #', 'transaction id', 'txn'] },
      { key: 'merchantName', label: 'Merchant Name', type: 'text', hints: ['merchant', 'store', 'vendor', 'company'] },
      { key: 'date', label: 'Date', type: 'date', hints: ['date', 'transaction date', 'purchased on'] },
      { key: 'time', label: 'Time', type: 'text', hints: ['time'] },
      { key: 'currency', label: 'Currency', type: 'text', hints: ['currency'] },
      { key: 'subtotal', label: 'Subtotal', type: 'currency', hints: ['subtotal', 'sub total', 'sub-total'] },
      { key: 'taxAmount', label: 'Tax', type: 'currency', hints: ['tax', 'vat', 'gst', 'sales tax'] },
      { key: 'tipAmount', label: 'Tip', type: 'currency', hints: ['tip', 'gratuity'] },
      { key: 'totalAmount', label: 'Total Paid', type: 'currency', hints: ['total paid', 'amount paid', 'grand total', 'total', 'balance'] },
      { key: 'paymentMethod', label: 'Payment Method', type: 'text', hints: ['payment method', 'paid via', 'payment', 'card', 'visa', 'mastercard', 'amex', 'cash', 'upi'] },
      { key: 'lastFourDigits', label: 'Card Last 4', type: 'text', hints: ['ending in', 'card no', 'xxxx'] }
    ]
  },
  purchase_order: {
    id: 'purchase_order',
    name: 'Purchase Order',
    description: 'Company purchase orders with PO number, vendor, ship-to, dates, and items.',
    builtin: true,
    hasLineItems: true,
    fields: [
      { key: 'poNumber', label: 'PO Number', type: 'text', hints: ['po #', 'po no', 'p.o. number', 'purchase order #', 'purchase order no', 'po number'] },
      { key: 'vendorName', label: 'Vendor / Supplier', type: 'text', hints: ['vendor', 'supplier', 'to'] },
      { key: 'buyerName', label: 'Buyer / Company', type: 'text', hints: ['buyer', 'company', 'ordered by', 'bill to'] },
      { key: 'shipTo', label: 'Ship To Address', type: 'text', hints: ['ship to', 'deliver to', 'delivery address'] },
      { key: 'orderDate', label: 'Order Date', type: 'date', hints: ['order date', 'po date', 'date'] },
      { key: 'expectedDelivery', label: 'Expected Delivery', type: 'date', hints: ['delivery date', 'expected delivery', 'required by', 'ship date'] },
      { key: 'currency', label: 'Currency', type: 'text', hints: ['currency'] },
      { key: 'subtotal', label: 'Subtotal', type: 'currency', hints: ['subtotal', 'sub total', 'sub-total'] },
      { key: 'taxAmount', label: 'Tax Amount', type: 'currency', hints: ['tax', 'vat', 'gst'] },
      { key: 'shippingAmount', label: 'Shipping / Freight', type: 'currency', hints: ['shipping', 'freight', 'delivery fee'] },
      { key: 'totalAmount', label: 'Total Amount', type: 'currency', hints: ['total', 'grand total', 'po total', 'total amount'] },
      { key: 'paymentTerms', label: 'Payment Terms', type: 'text', hints: ['payment terms', 'terms'] }
    ]
  },
  contract: {
    id: 'contract',
    name: 'Contract / Legal Agreement',
    description: 'Agreements, NDAs, MSAs, leases, and legal contracts.',
    builtin: true,
    hasLineItems: false,
    fields: [
      { key: 'agreementTitle', label: 'Agreement Title', type: 'text', hints: ['agreement title', 'title', 'agreement', 'contract'] },
      { key: 'contractNumber', label: 'Contract / Ref #', type: 'text', hints: ['contract number', 'agreement #', 'ref no', 'reference'] },
      { key: 'partyA', label: 'Party A / Disclosing Party', type: 'text', hints: ['party a', 'disclosing party', 'client', 'landlord', 'company'] },
      { key: 'partyB', label: 'Party B / Receiving Party', type: 'text', hints: ['party b', 'receiving party', 'contractor', 'tenant', 'vendor'] },
      { key: 'effectiveDate', label: 'Effective Date', type: 'date', hints: ['effective date', 'commencement date', 'start date', 'dated'] },
      { key: 'expirationDate', label: 'Expiration Date', type: 'date', hints: ['expiration date', 'end date', 'termination date', 'renewal date'] },
      { key: 'term', label: 'Term / Duration', type: 'text', hints: ['term', 'duration', 'validity'] },
      { key: 'contractValue', label: 'Contract Value / Fee', type: 'currency', hints: ['contract value', 'total fee', 'annual fee', 'rent', 'compensation', 'value'] },
      { key: 'governingLaw', label: 'Governing Law', type: 'text', hints: ['governing law', 'jurisdiction'] },
      { key: 'noticePeriod', label: 'Notice Period', type: 'text', hints: ['notice period', 'notice'] },
      { key: 'email', label: 'Contact Email', type: 'text', hints: ['email', 'e-mail'] }
    ]
  },
  resume: {
    id: 'resume',
    name: 'Resume / CV',
    description: 'Candidate resumes with contact details, role, skills, experience, and education.',
    builtin: true,
    hasLineItems: false,
    fields: [
      { key: 'fullName', label: 'Full Name', type: 'text', hints: ['name', 'full name', 'candidate'] },
      { key: 'email', label: 'Email', type: 'text', hints: ['email', 'e-mail'] },
      { key: 'phone', label: 'Phone', type: 'text', hints: ['phone', 'mobile', 'tel'] },
      { key: 'location', label: 'Location', type: 'text', hints: ['location', 'address', 'city'] },
      { key: 'headline', label: 'Title / Role', type: 'text', hints: ['title', 'role', 'position', 'headline', 'objective'] },
      { key: 'experience', label: 'Total Experience', type: 'text', hints: ['experience', 'years of experience'] },
      { key: 'skills', label: 'Key Skills', type: 'text', hints: ['skills', 'technical skills', 'core competencies'] },
      { key: 'education', label: 'Education', type: 'text', hints: ['education', 'degree', 'university', 'college'] },
      { key: 'linkedin', label: 'LinkedIn / Portfolio', type: 'text', hints: ['linkedin', 'portfolio', 'github', 'website'] }
    ]
  },
  bank_statement: {
    id: 'bank_statement',
    name: 'Bank Statement',
    description: 'Account statements with bank name, account number, period, and balances.',
    builtin: true,
    hasLineItems: true,
    fields: [
      { key: 'bankName', label: 'Bank Name', type: 'text', hints: ['bank', 'bank name', 'institution'] },
      { key: 'accountHolder', label: 'Account Holder', type: 'text', hints: ['account holder', 'account name', 'customer name', 'name'] },
      { key: 'accountNumber', label: 'Account Number', type: 'text', hints: ['account number', 'account no', 'acct no', 'a/c no', 'iban'] },
      { key: 'ifscRouting', label: 'IFSC / Routing / SWIFT', type: 'text', hints: ['ifsc', 'routing number', 'routing', 'swift', 'bic'] },
      { key: 'statementPeriod', label: 'Statement Period', type: 'text', hints: ['statement period', 'period', 'from date'] },
      { key: 'currency', label: 'Currency', type: 'text', hints: ['currency'] },
      { key: 'openingBalance', label: 'Opening Balance', type: 'currency', hints: ['opening balance', 'beginning balance', 'previous balance'] },
      { key: 'totalDeposits', label: 'Total Deposits / Credits', type: 'currency', hints: ['total deposits', 'total credits', 'credits', 'deposits'] },
      { key: 'totalWithdrawals', label: 'Total Withdrawals / Debits', type: 'currency', hints: ['total withdrawals', 'total debits', 'debits', 'withdrawals'] },
      { key: 'closingBalance', label: 'Closing Balance', type: 'currency', hints: ['closing balance', 'ending balance', 'current balance', 'available balance'] }
    ]
  },
  payslip: {
    id: 'payslip',
    name: 'Pay Slip / Salary Slip',
    description: 'Employee payroll slips with earnings, deductions, pay period, and net pay.',
    builtin: true,
    hasLineItems: false,
    fields: [
      { key: 'companyName', label: 'Employer / Company', type: 'text', hints: ['company', 'employer'] },
      { key: 'employeeName', label: 'Employee Name', type: 'text', hints: ['employee name', 'name'] },
      { key: 'employeeId', label: 'Employee ID', type: 'text', hints: ['employee id', 'emp id', 'emp no', 'staff id'] },
      { key: 'designation', label: 'Designation / Role', type: 'text', hints: ['designation', 'role', 'position', 'job title'] },
      { key: 'department', label: 'Department', type: 'text', hints: ['department', 'dept'] },
      { key: 'payPeriod', label: 'Pay Period', type: 'text', hints: ['pay period', 'salary month', 'month', 'period'] },
      { key: 'payDate', label: 'Pay Date', type: 'date', hints: ['pay date', 'payment date', 'date'] },
      { key: 'currency', label: 'Currency', type: 'text', hints: ['currency'] },
      { key: 'grossPay', label: 'Gross Pay', type: 'currency', hints: ['gross pay', 'gross salary', 'total earnings'] },
      { key: 'deductions', label: 'Total Deductions', type: 'currency', hints: ['total deductions', 'deductions', 'tax withheld'] },
      { key: 'netPay', label: 'Net Pay', type: 'currency', hints: ['net pay', 'net salary', 'take home'] }
    ]
  },
  kyc_id: {
    id: 'kyc_id',
    name: 'ID / KYC / Tax Form',
    description: 'Identity, KYC, registration, GST, PAN, EIN, and tax compliance forms.',
    builtin: true,
    hasLineItems: false,
    fields: [
      { key: 'documentTitle', label: 'Document Type / Title', type: 'text', hints: ['document type', 'form', 'title'] },
      { key: 'fullName', label: 'Full / Legal Name', type: 'text', hints: ['legal name', 'full name', 'name', 'entity name'] },
      { key: 'idNumber', label: 'ID / Registration Number', type: 'text', hints: ['id number', 'document no', 'registration no', 'license no', 'passport no'] },
      { key: 'taxId', label: 'Tax ID / PAN / GST / EIN', type: 'text', hints: ['gstin', 'pan', 'ein', 'tin', 'ssn', 'tax id', 'vat'] },
      { key: 'dateOfBirth', label: 'Date of Birth / Incorp.', type: 'date', hints: ['date of birth', 'dob', 'date of incorporation'] },
      { key: 'issueDate', label: 'Issue Date', type: 'date', hints: ['issue date', 'issued on', 'date of issue'] },
      { key: 'expiryDate', label: 'Expiry Date', type: 'date', hints: ['expiry date', 'valid until', 'valid thru', 'expiration'] },
      { key: 'address', label: 'Address', type: 'text', hints: ['address', 'registered address'] },
      { key: 'country', label: 'Country / Jurisdiction', type: 'text', hints: ['country', 'nationality', 'jurisdiction'] }
    ]
  }
};

const SAMPLE_DOCUMENTS = [
  {
    id: 'sample-invoice',
    title: 'Invoice — Acme Cloud Systems',
    type: 'invoice',
    filename: 'INV-2026-0482_AcmeCloud.txt',
    content: `Acme Cloud Systems Pvt. Ltd.
420 Market Street, Suite 900, San Francisco, CA 94105
Tax ID / EIN: 84-2910452
Email: billing@acmecloud.io
Phone: +1 (415) 555-0194

TAX INVOICE

Invoice Number: INV-2026-0482
Invoice Date: 2026-12-15
Due Date: 2027-01-14
PO Number: PO-7741
Payment Terms: Net 30

Bill To:
Meridian Logistics Corp.
88 Harbor Blvd, Seattle, WA 98101

Description                           Qty    Unit Price    Amount
Enterprise Cloud Hosting (Annual)       1      $4,200.00   $4,200.00
Dedicated Analytics Cluster             2      $1,150.00   $2,300.00
Priority SLA Support Add-on             1        $850.00     $850.00
Data Migration Services (Hours)        10        $120.00   $1,200.00

Subtotal: $8,550.00
Tax (8.5%): $726.75
Total Due: $9,276.75

Thank you for your business!
Please remit payment by wire transfer within 30 days.`
  },
  {
    id: 'sample-receipt',
    title: 'Receipt — Harbor Coffee & Bistro',
    type: 'receipt',
    filename: 'Receipt_HarborCoffee_2026-12-22.txt',
    content: `HARBOR COFFEE & BISTRO
215 Pine Street, Austin, TX 78701
Tel: (512) 555-0148

Receipt #: RCP-90341
Date: 12/22/2026
Time: 09:42 AM

Item                          Qty    Price    Total
Team Espresso Carafe            2   $18.00   $36.00
Assorted Croissant Box          1   $24.50   $24.50
Sparkling Water Case            1   $12.00   $12.00

Subtotal: $72.50
Tax: $5.98
Tip: $10.00
Total Paid: $88.48

Payment Method: Visa
Card Ending In: 4821
Auth Code: 048291
THANK YOU FOR VISITING!`
  },
  {
    id: 'sample-po',
    title: 'Purchase Order — Vertex Mfg',
    type: 'purchase_order',
    filename: 'PO-2026-1190_VertexMfg.txt',
    content: `PURCHASE ORDER

PO Number: PO-2026-1190
Order Date: 2026-12-10
Expected Delivery: 2027-01-05
Payment Terms: Net 45

Buyer: Meridian Industrial Group
Vendor: Vertex Manufacturing Solutions
Ship To: Warehouse 4B, 1450 Industrial Pkwy, Denver, CO 80216

Item Description                    Qty   Unit Price    Amount
Aluminum Enclosure Chassis           50       $48.00   $2,400.00
Industrial Power Supply 24V          50       $32.50   $1,625.00
Mounting Bracket Kit                100        $8.25     $825.00

Subtotal: $4,850.00
Shipping: $210.00
Tax: $388.00
Total Amount: $5,448.00

Authorized By: Rachel Lin, Procurement Lead`
  },
  {
    id: 'sample-contract',
    title: 'Contract / NDA — Northstar Labs',
    type: 'contract',
    filename: 'NDA_NorthstarLabs_2026.txt',
    content: `MUTUAL NON-DISCLOSURE AGREEMENT

Agreement Title: Mutual Non-Disclosure & Data Protection Agreement
Contract Number: NDA-2026-089
Disclosing Party: Northstar Labs Inc.
Receiving Party: Horizon Analytics LLC
Effective Date: 2026-12-01
Expiration Date: 2028-11-30
Term: 24 Months
Contract Value: $25,000.00
Governing Law: State of Delaware, USA
Notice Period: 30 days written notice
Email: legal@northstarlabs.io

Both parties agree to keep all confidential business and technical information strictly protected.`
  },
  {
    id: 'sample-resume',
    title: 'Resume — Priya Sharma (Engineer)',
    type: 'resume',
    filename: 'Priya_Sharma_Resume.txt',
    content: `Priya Sharma
Title: Senior Full-Stack Engineer
Email: priya.sharma@example.com
Phone: +91 98765 43210
Location: Bengaluru, India
Experience: 6 years
Skills: TypeScript, Node.js, React, PostgreSQL, Docker, AWS, Python
Education: B.Tech in Computer Science, NIT Surathkal
LinkedIn: https://linkedin.com/in/priyasharma-dev`
  }
];

module.exports = {
  BUILTIN_TEMPLATES,
  SAMPLE_DOCUMENTS
};
