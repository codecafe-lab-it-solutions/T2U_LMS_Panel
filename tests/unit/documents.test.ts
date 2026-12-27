import test from 'node:test';
import assert from 'node:assert/strict';
import { buildInvoiceHtml } from '../../src/utils/invoiceDocument';
import { buildPayslipHtml } from '../../src/utils/payslipDocument';
import { buildGstReportHtml, buildTdsReportHtml } from '../../src/utils/reportDocument';

test('buildInvoiceHtml: renders correct DD/MM/YYYY date and invoice breakdown', () => {
  const inv = {
    invoice_number: 'INV-2026-001',
    type: 'purchase',
    status: 'paid',
    description: 'Course Bundle Purchase',
    created_at: '2026-10-15T10:00:00.000Z',
    subtotal: 10000,
    gst_rate: 18,
    gst_amount: 1800,
    gst_category: 'Services',
    tds_rate: null,
    tds_amount: null,
    admin_charge: null,
    total_amount: 11800,
  };
  const customer = { name: 'Rahul Sharma', email: 'rahul@example.com' };

  const html = buildInvoiceHtml(inv, customer);
  assert.ok(html.includes('INV-2026-001'), 'HTML contains invoice number');
  assert.ok(html.includes('Rahul Sharma'), 'HTML contains customer name');
  assert.ok(html.includes('15/10/2026'), 'Invoice date must be DD/MM/YYYY');
  assert.match(html, /Generated on \d{2}\/\d{2}\/\d{4}/, 'Generated on footer must be DD/MM/YYYY');
});

test('buildInvoiceHtml: renders multi-product itemized table and mixed GST inclusive summary', () => {
  const inv = {
    invoice_number: 'INV-P-26-MULTI',
    type: 'purchase',
    status: 'pending',
    description: 'Wellness Capsule × 2, Student Journal × 1',
    created_at: '2026-12-27T10:00:00.000Z',
    subtotal: 1705.84,
    gst_rate: null,
    gst_amount: 173.16,
    gst_category: 'Mixed GST',
    total_amount: 1879,
    items: [
      { name: 'Wellness Capsule', quantity: 2, unit_price: 540, line_total: 1080, gst_rate: 5 },
      { name: 'Student Journal', quantity: 1, unit_price: 799, line_total: 799, gst_rate: 18 },
    ],
  };
  const html = buildInvoiceHtml(inv, { name: 'Rajesh Kumar', email: 'rajesh@example.com' });
  assert.ok(html.includes('class="items"'), 'HTML includes line-items table');
  assert.ok(html.includes('Wellness Capsule'), 'HTML includes first product');
  assert.ok(html.includes('Student Journal'), 'HTML includes second product');
  assert.ok(html.includes('Taxable Value (Excl. GST)'), 'HTML labels taxable value');
  assert.ok(html.includes('Mixed GST (Included)'), 'HTML labels mixed GST as included');
  assert.ok(html.includes('1,879.00'), 'HTML displays inclusive total');
});

test('buildPayslipHtml: renders employee payslip with DD/MM/YYYY footer', () => {
  const payslip = {
    month: 10,
    year: 2026,
    basic: 30000,
    hra: 15000,
    other_allowances: 5000,
    gross_earnings: 50000,
    pf_deduction: 1800,
    other_deductions: 200,
    total_deductions: 2000,
    net_pay: 48000,
    status: 'paid',
  };

  const html = buildPayslipHtml(payslip, 'Pooja Verma', 'EMP-007');
  assert.ok(html.includes('Pooja Verma'), 'HTML contains employee name');
  assert.ok(html.includes('October 2026'), 'HTML contains period');
  assert.match(html, /Generated on \d{2}\/\d{2}\/\d{4}/, 'Generated on footer must be DD/MM/YYYY');
});

test('buildTdsReportHtml: formats row dates as DD/MM/YYYY', () => {
  const rows = [
    {
      invoice_number: 'TDS-001',
      user: { full_name: 'Amit Patel' },
      subtotal: 5000,
      tds_rate: 10,
      tds_amount: 500,
      admin_charge: 100,
      total_amount: 4400,
      created_at: '2026-09-20',
    },
  ];

  const html = buildTdsReportHtml(rows, 'September 2026');
  assert.ok(html.includes('TDS-001'), 'HTML contains invoice number');
  assert.ok(html.includes('Amit Patel'), 'HTML contains user name');
  assert.ok(html.includes('20/09/2026'), 'Row date must be DD/MM/YYYY');
  assert.match(html, /Generated on \d{2}\/\d{2}\/\d{4}/, 'Generated on footer must be DD/MM/YYYY');
});
