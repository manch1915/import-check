// Optional browser verification. Supply local Playwright module / Chromium paths
// with PLAYWRIGHT_MODULE and CHROMIUM_PATH, or install Playwright separately.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const { readFile } = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
(async () => {
  const browser = await chromium.launch({ headless: true, ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}) });
  try {
    const page = await browser.newPage({ viewport: { width: 1600, height: 1200 } });
    const errors = [], network = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('request', request => { if (/^https?:/.test(request.url())) network.push(request.url()); });
    await page.goto(pathToFileURL(path.join(__dirname, 'index.html')).href);
    assert.equal(await page.locator('#flagged').textContent(), '4');
    assert.equal(await page.locator('#export').isDisabled(), true);
    await page.screenshot({ path: path.join(__dirname, 'cover.png') });
    await page.locator('#issues-tab').click();
    assert.equal(await page.locator('#products tr').count(), 4);
    await page.locator('#all-tab').click();
    for (const [name, value] of [['Row 3 sku', 'MUG-003'], ['Row 4 price', '24.50'], ['Row 5 title', 'Ribbed glass vase']]) {
      const field = page.getByRole('textbox', { name, exact: true });
      await field.fill(value); await field.press('Tab');
    }
    assert.equal(await page.locator('#flagged').textContent(), '0');
    assert.equal(await page.locator('#ready').textContent(), '7');
    const pending = page.waitForEvent('download'); await page.locator('#export').click();
    const download = await pending;
    const csv = await readFile(await download.path(), 'utf8');
    for (const value of ['MUG-003', '24.50', 'Ribbed glass vase']) assert.ok(csv.includes(value));
    await page.locator('#issues-tab').click();
    assert.equal(await page.locator('#products tr').count(), 0);
    await page.locator('#sample').click();
    await page.locator('#csv-text').fill('SKU,Title,Price\nx,"broken,2'); await page.locator('#audit').click();
    assert.equal(await page.locator('#source-error').isVisible(), true);
    assert.equal(await page.locator('#total').textContent(), '7');
    await page.locator('#csv-file').setInputFiles({ name: 'unicode.csv', mimeType: 'text/csv', buffer: Buffer.from('\uFEFFItem Code,Name,Unit Price\nx,"Café, small",9.5') });
    await page.waitForFunction(() => document.getElementById('total').textContent === '1');
    assert.equal(await page.getByRole('textbox', { name: 'Row 1 title', exact: true }).inputValue(), 'Café, small');
    await page.getByRole('button', { name: 'Remove row 1', exact: true }).click();
    assert.equal(await page.locator('#export').isDisabled(), true);
    await page.locator('#sample').click();
    await page.locator('#csv-text').fill('SKU,Title,Price\nx,<img src=x onerror=alert(1)>,2'); await page.locator('#audit').click();
    assert.equal(await page.locator('#products img').count(), 0);
    await page.locator('#sample').click();
    await page.getByRole('textbox', { name: 'Row 3 sku', exact: true }).fill('MUG-003');
    await page.getByRole('textbox', { name: 'Row 4 price', exact: true }).click();
    assert.equal(await page.getByRole('textbox', { name: 'Row 4 price', exact: true }).evaluate(el => el === document.activeElement), true);
    const mobile = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await mobile.goto(pathToFileURL(path.join(__dirname, 'index.html')).href);
    assert.equal(await mobile.evaluate(() => document.documentElement.scrollWidth), 390);
    await mobile.locator('#issues-tab').click();
    assert.equal(await mobile.locator('#products tr').count(), 4);
    const table = mobile.locator('.table-wrap');
    await table.evaluate(el => { el.scrollLeft = el.scrollWidth; });
    assert.ok(await table.evaluate(el => el.scrollLeft > 0));
    await table.evaluate(el => { el.scrollLeft = 0; });
    await mobile.screenshot({ path: path.join(__dirname, 'mobile.png'), fullPage: true });
    assert.deepEqual(errors, []); assert.deepEqual(network, []);
    console.log('PASS: sample, filters, edits, export/download, malformed CSV, Unicode upload, removal, safe text rendering, stable focus, mobile overflow/scroll; no page errors or HTTP requests.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
