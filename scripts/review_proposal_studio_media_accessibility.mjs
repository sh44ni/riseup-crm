import { chromium, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { readFile, writeFile } from 'node:fs/promises';

const out = 'qa/proposal-studio/phase-07b/media';
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage();
await page.emulateMedia({ reducedMotion: 'reduce' });
const errors = [], audits = [];
page.on('pageerror', error => errors.push(error.message));
try {
  await page.goto('http://127.0.0.1:5173/qa/proposal-studio-editor.html');
  await page.getByRole('tab', { name: 'Images', exact: true }).click();
  await page.locator('.ps-media-row').filter({ hasText: 'Independent copy' }).click();
  for (const [width, theme, label] of [[1440, 'light', 'image-light'], [1440, 'dark', 'image-dark'], [375, 'dark', 'image-mobile-dark'], [375, 'light', 'image-mobile-light']]) {
    await page.setViewportSize({ width, height: width === 375 ? 812 : 900 });
    await page.evaluate(theme => document.documentElement.classList.toggle('dark', theme === 'dark'), theme);
    if (width === 375) await page.getByRole('navigation', { name: 'Studio workspace' }).getByRole('button', { name: 'Controls' }).click();
    const audit = await new AxeBuilder({ page }).include('.proposal-studio').exclude('iframe').withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();
    audits.push({ label, violations: audit.violations });
    await page.screenshot({ path: `${out}/${label}.png` });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  const previous = JSON.parse(await readFile(`${out}/review.json`, 'utf8'));
  const issues = audits.flatMap(item => item.violations.map(v => ({ case: item.label, id: v.id, impact: v.impact, count: v.nodes.length })));
  await writeFile(`${out}/accessibility.json`, JSON.stringify(audits, null, 2));
  await writeFile(`${out}/review.json`, JSON.stringify({ ...previous, pageErrors: errors, accessibility: issues, cssOnlyReaudit: true }, null, 2));
  console.log(JSON.stringify({ pageErrors: errors, accessibility: issues }));
  expect(errors).toEqual([]); expect(issues).toEqual([]);
} finally { await browser.close(); }
