/**
 * Shared Money and Payment Utilities
 * Handles currency formatting, parsing, and auto-splitting across contract & estimate workflows.
 */

export function formatMoney(
  val: string | number | undefined | null,
  options?: { decimals?: boolean }
): string {
  if (val === undefined || val === null || val === '') return '$0.00';
  const n = typeof val === 'number' ? val : parseFloat(String(val).replace(/[^0-9.-]/g, ''));
  if (isNaN(n)) return '$0.00';
  const showDecimals = options?.decimals ?? true;
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(n);
}

export function parseMoney(val: string | number | undefined | null): number {
  if (val === undefined || val === null) return 0;
  if (typeof val === 'number') return isNaN(val) ? 0 : val;
  const cleaned = String(val).replace(/[^0-9.-]/g, '');
  const parsed = parseFloat(cleaned);
  return isNaN(parsed) ? 0 : parsed;
}

export function sumPayments(rows: Array<{ amount: string | number }>): number {
  if (!Array.isArray(rows)) return 0;
  return rows.reduce((acc, r) => {
    const raw =
      typeof r.amount === 'number'
        ? r.amount
        : parseFloat(String(r.amount).replace(/[^0-9.]/g, ''));
    return acc + (isNaN(raw) ? 0 : raw);
  }, 0);
}

export interface PaymentScheduleRow {
  number: string;
  description: string;
  amount: string;
}

export function autoSplitPayments(priceInput: string | number): PaymentScheduleRow[] {
  const price =
    typeof priceInput === 'number'
      ? priceInput
      : parseFloat(String(priceInput).replace(/[^0-9.]/g, ''));
  if (isNaN(price) || price <= 0) return [];

  // Downpayment milestone: $1,000 or 10% if price < $10,000 per CSLB limit
  const p1 = Math.min(1000, Math.round(price * 0.1));
  const rem = Math.max(0, price - p1);
  const p2 = Math.round(rem * 0.3);
  const p3 = Math.round(rem * 0.3);
  const p4 = Math.max(0, Math.round((price - p1 - p2 - p3) * 100) / 100);

  return [
    { number: '1', description: 'Initial Downpayment (Contract execution / scheduling)', amount: String(p1) },
    { number: '2', description: 'Progress Payment 1 (Teardown & delivery of materials)', amount: String(p2) },
    { number: '3', description: 'Progress Payment 2 (Underlayment & waterproofing complete)', amount: String(p3) },
    { number: '4', description: 'Final Payment (Installation complete & walkthrough)', amount: String(p4) },
  ];
}
