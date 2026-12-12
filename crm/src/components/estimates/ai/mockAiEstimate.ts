export const MOCK_DESIGNS = [
  { id: 'auto', label: 'Choose from my prompt' },
  { id: 'repair', label: 'Roof repair' },
  { id: 'gutters', label: 'Gutters & fascia' },
  { id: 'solar', label: 'Solar & tile maintenance' },
  { id: 'conversion', label: 'Roof conversion & exterior' },
] as const;
export type MockDesign = (typeof MOCK_DESIGNS)[number]['id'];
export interface MockBrief {
  prompt: string;
  design: MockDesign;
  client: string;
  address: string;
}
export interface MockPhoto {
  id: string;
  name: string;
  url: string;
}
export interface MockLineItem {
  description: string;
  quantity: number;
  rate: number;
}
export interface MockEstimate {
  title: string;
  client: string;
  address: string;
  summary: string;
  scope: string;
  items: MockLineItem[];
}

const concepts = {
  repair: {
    title: 'Roof repair proposal',
    items: [
      'Site preparation & roof inspection',
      'Tile and flashing repairs',
      'Weatherproofing & final cleanup',
    ],
    rates: [350, 1850, 450],
  },
  gutters: {
    title: 'Gutter & fascia proposal',
    items: [
      'Gutter removal & site preparation',
      'Gutter and downspout installation',
      'Fascia preparation & finish',
    ],
    rates: [450, 2400, 850],
  },
  solar: {
    title: 'Solar & tile maintenance proposal',
    items: [
      'Roof and solar area inspection',
      'Tile repairs & flashing maintenance',
      'Gutter cleaning & final walkthrough',
    ],
    rates: [400, 2200, 550],
  },
  conversion: {
    title: 'Roof conversion proposal',
    items: [
      'Site preparation & existing roof removal',
      'Roof system installation',
      'Exterior finishing & final cleanup',
    ],
    rates: [2200, 12500, 1800],
  },
};

/** Deliberately deterministic fixtures. This module never calls an AI or a CRM API. */
export function generateMockEstimate(brief: MockBrief): MockEstimate {
  const prompt = brief.prompt.trim();
  const inferred = /solar/i.test(prompt)
    ? 'solar'
    : /\b(conversion|reroof|re-roof|roof replacement)\b|\breplace\b.{0,40}\broof\b/i.test(prompt)
      ? 'conversion'
      : /gutter|fascia/i.test(prompt)
        ? 'gutters'
        : 'repair';
  const concept = concepts[brief.design === 'auto' ? inferred : brief.design];
  return {
    title: concept.title,
    client: brief.client.trim() || 'Sample client',
    address: brief.address.trim() || 'Property address to be confirmed',
    summary: prompt,
    scope: concept.items.map((item) => `${item}.`).join('\n'),
    items: concept.items.map((description, index) => ({
      description,
      quantity: 1,
      rate: concept.rates[index],
    })),
  };
}

export function mockTotal(estimate: MockEstimate) {
  return (
    estimate.items.reduce((sum, item) => sum + Math.round(item.quantity * item.rate * 100), 0) / 100
  );
}
export const mockMoney = (value: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(value);
const escapeHtml = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!,
  );

/** Only escaped user text and locally created blob image URLs enter the sandboxed preview. */
export function renderMockEstimate(estimate: MockEstimate, photos: MockPhoto[], page: number) {
  const text = (value: string) => escapeHtml(value);
  const gallery = photos
    .slice(0, 6)
    .map(
      (photo) =>
        `<figure><img src="${photo.url.startsWith('blob:') ? text(photo.url) : ''}" alt="Project photo"><figcaption>${text(photo.name)}</figcaption></figure>`,
    )
    .join('');
  const body =
    page === 1
      ? `
    <div class="eyebrow">PROJECT PROPOSAL / CONCEPT 01</div>
    <h1>${text(estimate.title)}</h1>
    <div class="client"><b>PREPARED FOR</b><h2>${text(estimate.client)}</h2><p>${text(estimate.address)}</p></div>
    <h3>Your project brief</h3><p class="brief">${text(estimate.summary)}</p>
    <h3>Proposed investment <small>ILLUSTRATIVE PRICING</small></h3>
    <table><thead><tr><th>Scope of work</th><th>Qty</th><th>Amount</th></tr></thead><tbody>${estimate.items.map((item) => `<tr><td>${text(item.description)}</td><td>${item.quantity}</td><td>${mockMoney(item.quantity * item.rate)}</td></tr>`).join('')}</tbody></table>
    <div class="total"><span>Sample total</span><strong>${mockMoney(mockTotal(estimate))}</strong></div>
    <p class="note">Illustrative amounts only. Confirm measurements, materials, labor, taxes, and project conditions before quoting.</p>`
      : `
    <div class="eyebrow">PROJECT DETAILS / CONCEPT 02</div><h1>Scope & project photos</h1>
    <h3>Proposed work</h3><p class="scope">${text(estimate.scope)}</p>
    <h3>Project photos <small>${photos.length} ATTACHED</small></h3>
    ${gallery ? `<div class="gallery">${gallery}</div>` : '<div class="placeholder">Your project photos will appear here.<br><small>Add photos in the project brief.</small></div>'}
    <p class="note">Photos are placed in upload order. This demo does not analyze images or validate the scope.</p>`;
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src blob:; style-src 'unsafe-inline'"><style>
    *{box-sizing:border-box}body{margin:0;width:816px;height:1056px;background:white;color:#142b3e;font:15px Arial,sans-serif;padding:48px 54px;position:relative;border-top:10px solid #087cae;overflow:hidden}
    header{display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #dce5ec;padding-bottom:25px;margin-bottom:38px}.brand{font-size:29px;font-weight:900;letter-spacing:1px;color:#087cae}.brand small{display:block;font-size:10px;letter-spacing:3px;margin-top:4px}.badge{font-size:10px;letter-spacing:1px;padding:8px 10px;border-radius:20px;background:#f0eaff;color:#6548a3}
    .eyebrow{font-size:11px;color:#087cae;letter-spacing:2px;font-weight:bold}h1{font-size:38px;line-height:1.12;margin:15px 0 26px;overflow-wrap:anywhere;max-height:130px;overflow:hidden}h2{font-size:23px;margin:8px 0}h3{font-size:16px;margin:28px 0 12px}h3 small{float:right;font-size:10px;font-weight:normal;color:#64748b;margin-top:4px}.client{border-left:4px solid #42b8e8;padding:16px 20px;background:#f1f7fb}.client b{font-size:10px;letter-spacing:1.5px;color:#567084}.client p{margin:0;max-height:36px;overflow:hidden}p{line-height:1.55;overflow-wrap:anywhere}.brief{max-height:116px;overflow:hidden;white-space:pre-wrap}.scope{white-space:pre-wrap;max-height:140px;overflow:hidden}
    table{width:100%;border-collapse:collapse;font-size:13px;table-layout:fixed}th{text-align:left;background:#edf5fa;padding:12px}td{padding:15px 12px;border-bottom:1px solid #e2e8f0;overflow-wrap:anywhere}th:first-child{width:65%}th:nth-child(2){width:10%}th:last-child,td:last-child{text-align:right}.total{display:flex;align-items:center;justify-content:space-between;background:#087cae;color:white;padding:20px;margin-top:20px}.total strong{font-size:26px}.note{font-size:11px;color:#64748b;line-height:1.5;margin-top:16px}
    .gallery{display:grid;grid-template-columns:1fr 1fr;gap:14px}figure{margin:0;min-width:0}figure img{width:100%;height:145px;object-fit:cover;border-radius:4px;background:#eef5f8}figcaption{font-size:10px;color:#64748b;white-space:nowrap;text-overflow:ellipsis;overflow:hidden;margin-top:5px}.placeholder{height:250px;background:#edf5fa;border:1px dashed #a9c3d6;border-radius:8px;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#567084;line-height:2}
    footer{position:absolute;bottom:28px;left:54px;right:54px;border-top:1px solid #dce5ec;padding-top:16px;display:flex;justify-content:space-between;font-size:10px;color:#64748b}
    </style></head><body><header><div class="brand">RISEUP<small>ROOFING & CONSTRUCTION</small></div><span class="badge">MOCK · NOT FOR CLIENT DELIVERY</span></header>${body}<footer><span>AI Template Design · Local demo · Content may be shortened in preview</span><span>${page} / 2</span></footer></body></html>`;
}
