import { chromium } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mkdir, writeFile } from 'node:fs/promises';

const out = 'qa/proposal-studio/phase-07a';
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage();
await page.emulateMedia({reducedMotion:'reduce'});
const failures = [];
page.on('pageerror', error => failures.push(error.message));
const url = 'http://127.0.0.1:5173/qa/proposal-studio-editor.html';
const observations = [];
try {
  await page.goto(url);
  await page.getByRole('heading', { name: 'Proposal controls' }).waitFor();
  await page.frameLocator('iframe').locator('.sheet').waitFor();
  await page.locator('.ps-mini-rendered img').first().waitFor({timeout:60000});
  for (const [width, height, label] of [[1280, 800, 'desktop-1280'], [1440, 900, 'desktop-1440'], [1920, 1080, 'desktop-1920'], [1024, 768, 'tablet'], [375, 812, 'mobile-document']]) {
    await page.setViewportSize({ width, height });
    await page.screenshot({ path: `${out}/${label}.png` });
    observations.push({ label, width, height, overflow: await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), visibleControls: await page.getByRole('heading', { name: 'Proposal controls' }).isVisible() });
  }
  await page.getByRole('navigation', { name: 'Studio workspace' }).getByRole('button', { name: 'Controls' }).click();
  await page.screenshot({ path: `${out}/mobile-controls.png` });
  await page.getByRole('navigation', { name: 'Studio workspace' }).getByRole('button', { name: 'Assistant' }).click();
  await page.screenshot({ path: `${out}/mobile-assistant.png` });
  await page.setViewportSize({ width: 1440, height: 900 });
  const title = page.getByLabel('Proposal title', { exact: true });
  const originalTitle = await title.inputValue();
  await title.fill('Manual recovery review');
  await page.getByRole('button', { name: 'Undo edit', exact: true }).click();
  if (await title.inputValue() !== originalTitle) throw new Error('Undo did not restore title');
  await page.getByRole('button', { name: 'Redo edit', exact: true }).click();
  if (await title.inputValue() !== 'Manual recovery review') throw new Error('Redo did not restore edit');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByRole('button', { name: 'Save', exact: true }).waitFor({ state: 'visible' });
  await page.waitForFunction(() => document.querySelector('.ps-save-status')?.textContent === ' Saved');
  await page.getByLabel('Message the proposal assistant').fill('Change the repair price to $750');
  await page.getByRole('button', { name: 'Send request', exact: true }).click();
  await page.locator('.ps-error').waitFor();
  await title.fill('Manual editing still works after assistant failure');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.waitForFunction(() => document.querySelector('.ps-save-status')?.textContent === ' Saved');
  await page.getByRole('button', { name: 'History', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Restore', exact: true }).last().click();
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
  if (await title.inputValue() !== originalTitle) throw new Error('Restoring did not preserve the earlier title');
  await page.getByRole('tab', {name:'Images', exact:true}).click();
  await page.getByRole('button', {name:'Map image', exact:true}).click();
  await page.locator('input[type=file]').setInputFiles(`${out}/synthetic-map.png`);
  await page.getByText('Attached', {exact:true}).waitFor({timeout:60000});
  await page.locator('.ps-media-row').last().click();
  await page.getByRole('button', {name:'Show full image', exact:true}).waitFor();
  if (await page.getByRole('button', {name:'Show full image', exact:true}).getAttribute('aria-pressed') !== 'true') throw new Error('Map did not default to contain');
  await page.getByLabel('Caption', {exact:true}).fill('Uploaded marked map — preserved in full');
  await page.getByRole('button', {name:'Save', exact:true}).click();
  await page.waitForFunction(() => document.querySelector('.ps-save-status')?.textContent === ' Saved');
  const mapButton = page.getByRole('navigation', {name:'Proposal pages'}).getByRole('button').filter({hasText:'map'}).last();
  await mapButton.click();
  await page.frameLocator('iframe').locator('[data-layout="map.full"]').waitFor();
  await page.screenshot({path:`${out}/map-upload.png`});
  const audits = [];
  for (const theme of ['light','dark']) {
    await page.evaluate(theme => document.documentElement.classList.toggle('dark', theme === 'dark'), theme);
    for (const tab of ['Details','Services','Images','Offers','Terms','Review']) {
      await page.getByRole('tab',{name:tab,exact:true}).click();
      const audit = await new AxeBuilder({ page }).include('.proposal-studio').exclude('iframe').withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
      audits.push({theme,tab,violations:audit.violations});
    }
    if (theme === 'dark') await page.screenshot({path:`${out}/dark-desktop.png`});
  }
  await writeFile(`${out}/accessibility.json`, JSON.stringify(audits, null, 2));
  const issues = audits.flatMap(audit => audit.violations.map(({id,impact,nodes}) => ({theme:audit.theme,tab:audit.tab,id,impact,count:nodes.length})));
  await writeFile(`${out}/browser-review.json`, JSON.stringify({ observations, pageErrors: failures, manualUndoRedoSaveRestore: true, assistantFailureManualRecovery: true, mapUploadContainCaptionRoundTrip:true, accessibilityViolations: issues }, null, 2));
  console.log(JSON.stringify({ observations, pageErrors: failures, accessibility: issues }, null, 2));
} finally { await browser.close(); }
