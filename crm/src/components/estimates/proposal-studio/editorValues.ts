import type { ScopeItem } from './document.types';

export function moneyInput(cents: number | null): string {
  return cents === null
    ? ''
    : `${String(Math.trunc(cents / 100))}.${String(cents % 100).padStart(2, '0')}`;
}
export function parseMoney(value: string): number | null {
  const cleaned = value.trim().replaceAll(',', '').replace(/^\$/, '');
  if (!cleaned) return null;
  if (!/^\d{1,9}(\.\d{0,2})?$/.test(cleaned))
    throw new Error('Enter a dollar amount with up to two decimal places.');
  const [dollars, fraction = ''] = cleaned.split('.');
  const cents = Number(dollars) * 100 + Number(fraction.padEnd(2, '0'));
  if (cents > 99_999_999_999) throw new Error('The amount exceeds the supported limit.');
  return cents;
}
export function formatMoney(cents: number | null): string {
  return cents === null
    ? 'Price needed'
    : new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(cents / 100);
}
export function scopeLines(value: string, previous: ScopeItem[]): ScopeItem[] {
  const lines = value
    .split('\n')
    .map((text) => text.trim())
    .filter(Boolean);
  const unused = new Set(previous.map((item) => item.id));
  const reserved = new Set(
    previous.filter((item) => lines.includes(item.text)).map((item) => item.id),
  );
  return lines.map((text, index) => {
    const match = previous.find((item) => item.text === text && unused.has(item.id));
    if (match) {
      unused.delete(match.id);
      return { ...match };
    }
    const existing = previous.at(index);
    if (existing && unused.has(existing.id) && !reserved.has(existing.id)) {
      unused.delete(existing.id);
      return { id: existing.id, text };
    }
    return { id: crypto.randomUUID(), text };
  });
}
export function errorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : 'The change could not be completed. Your work is still here.';
}
export function downloadPdf(blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'RiseUp-proposal.pdf';
  link.click();
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}
