'use strict';

const assert = require('node:assert/strict');
const { readFile } = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const playwright = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { importCSV, validate } = require('./core.js');

const engine = process.env.BROWSER_ENGINE || (process.env.CHROMIUM_PATH ? 'chromium' : 'webkit');
const saveScreenshots = process.argv.includes('--screenshots');
const address = pathToFileURL(path.join(__dirname, 'index.html')).href;

async function checkRows(page, expected) {
  assert.deepEqual(await page.locator('#products tr').evaluateAll(rows => rows.map(row => Number(row.dataset.row))), expected);
}
async function edit(page, name, value) {
  const field = page.getByRole('textbox', { name, exact: true });
  await field.fill(value);
  await field.press('Tab');
}
async function downloadCSV(page) {
  const pending = page.waitForEvent('download');
  await page.locator('#export').click();
  const download = await pending;
  assert.equal(download.suggestedFilename(), 'products-validated.csv');
  const csv = await readFile(await download.path(), 'utf8');
  assert.ok(csv.startsWith('\uFEFF'));
  return importCSV(csv);
}
async function check(page, text) {
  await page.locator('#csv-text').fill(text);
  await page.locator('#audit').click();
}
async function run() {
  const executablePath = process.env.BROWSER_EXECUTABLE || (engine === 'chromium' && process.env.CHROMIUM_PATH);
  const browser = await playwright[engine].launch({ headless: true, ...(executablePath && { executablePath }) });
  const problems = [], requests = [];
  function record(context) {
    context.on('request', request => { if (/^https?:/.test(request.url())) requests.push(request.url()); });
    context.on('page', page => page.on('pageerror', error => problems.push(error.message)));
  }
  try {
    const desktop = await browser.newContext({ viewport: { width: 1200, height: 1000 }, deviceScaleFactor: 4 / 3 });
    record(desktop);
    const page = await desktop.newPage();
    await page.goto(address, { waitUntil: 'networkidle' });
    assert.equal(await page.locator('#flagged').textContent(), '4');
    assert.equal(await page.locator('#export').isDisabled(), true);
    if (saveScreenshots) {
      const cover = await page.screenshot({ path: path.join(__dirname, 'cover.png') });
      assert.equal(cover.readUInt32BE(16), 1600);
      assert.ok([1333, 1334].includes(cover.readUInt32BE(20)));
    }

    const contrast = await page.evaluate(() => {
      function luminance(rgb) {
        const [r,g,b] = rgb.match(/[\d.]+/g).slice(0,3).map(component => {
          const x = Number(component) / 255;
          return x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4;
        });
        return r * .2126 + g * .7152 + b * .0722;
      }
      function ratio(node, background, pseudo) {
        const a = luminance(getComputedStyle(node, pseudo).color);
        const b = luminance(getComputedStyle(background).backgroundColor);
        return Number(((Math.max(a,b) + .05) / (Math.min(a,b) + .05)).toFixed(2));
      }
      const heading = document.querySelector('th:nth-child(3)');
      const ready = document.querySelector('.status:not(.problem)');
      const missingTitle = document.querySelector('[aria-label="Row 5 title"]');
      return {
        headings: ratio(heading, document.querySelector('thead')),
        ready: ratio(ready, ready),
        placeholder: ratio(missingTitle, missingTitle, '::placeholder')
      };
    });
    for (const value of Object.values(contrast)) assert.ok(value >= 4.5);

    await page.locator('#issues-tab').click();
    await checkRows(page, [1,3,4,5]);
    await edit(page, 'Row 3 sku', 'MUG-003');
    await checkRows(page, [4,5]);
    assert.equal(await page.locator('#showing').textContent(), '2 of 7 products');
    await page.waitForFunction(() => document.activeElement !== document.body);
    await edit(page, 'Row 4 sku', 'LIN-002');
    await checkRows(page, [2,4,5]);
    await edit(page, 'Row 4 sku', 'BWL-004');
    await edit(page, 'Row 4 price', '24.50');
    await edit(page, 'Row 5 title', 'Ribbed glass vase');
    await checkRows(page, []);
    assert.equal(await page.locator('#ready').textContent(), '7');
    const corrected = await downloadCSV(page);
    assert.equal(corrected.records.length, 7);
    assert.deepEqual(corrected.records[2].cells, ['MUG-003', 'Everyday mug, moss', '18.00', 'Kitchen']);
    assert.deepEqual(corrected.records[3].cells, ['BWL-004','Stoneware bowl','24.50','Kitchen']);
    assert.equal(corrected.records[4].cells[1], 'Ribbed glass vase');
    assert.ok(validate(corrected).every(row => row.issues.length === 0));

    await check(page, 'SKU,Title,Price\nq,"broken,2');
    assert.match(await page.locator('#source-error').textContent(), /unclosed/i);
    assert.match(await page.locator('#filename').textContent(), /sample/i);
    assert.equal(await page.locator('#total').textContent(), '7');
    await check(page, "SKU,Title,Price\n-A,Tea,1\n'-a,Cup,2");
    assert.equal(await page.locator('#flagged').textContent(), '2');
    assert.equal(await page.locator('#export').isDisabled(), true);
    await edit(page, 'Row 2 sku', 'B');
    assert.ok(validate(await downloadCSV(page)).every(row => row.issues.length === 0));

    const picker = page.locator('#csv-file');
    const invalid = Buffer.concat([Buffer.from('SKU,Title,Price\nA,Caf'),Buffer.from([0xe9]),Buffer.from(',9')]);
    await picker.setInputFiles({ name: 'legacy.csv', mimeType: 'text/csv', buffer: invalid });
    await page.waitForFunction(() => document.getElementById('source-error').textContent.includes('invalid UTF-8'));
    assert.equal(await page.locator('#filename').textContent(), 'Pasted CSV');
    assert.equal(await page.locator('#total').textContent(), '2');
    await picker.setInputFiles({
      name: 'catalog.csv', mimeType: 'text/csv',
      buffer: Buffer.from('\uFEFFItem Code,Name,Unit Price,Note\r\nx,"Café, small\r\nGift",9.5,"Two, extra\r\nlines"')
    });
    await page.waitForFunction(() => document.getElementById('filename').textContent === 'catalog.csv');
    const title = page.getByRole('textbox', { name: 'Row 1 title', exact: true });
    assert.equal(await title.inputValue(), 'Café, small\nGift');
    await edit(page, 'Row 1 title', 'Café, small\nGift set');
    assert.deepEqual((await downloadCSV(page)).records[0].cells, ['x','Café, small\r\nGift set','9.50','Two, extra\r\nlines']);
    await page.getByRole('button', { name: 'Remove row 1', exact: true }).click();
    assert.equal(await page.locator('#export').isDisabled(), true);
    await check(page, 'SKU,Title,Price\nA,<em>Tea & cups</em>,2');
    assert.equal(await title.inputValue(), '<em>Tea & cups</em>');
    assert.equal(await page.locator('#products em').count(), 0);

    await page.evaluate(() => {
      const read = File.prototype.arrayBuffer;
      File.prototype.arrayBuffer = function() {
        File.prototype.arrayBuffer = read;
        return new Promise(resolve => { window.releaseCSV = async () => resolve(await read.call(this)); });
      };
    });
    await picker.setInputFiles({ name: 'earlier.csv', mimeType: 'text/csv', buffer: Buffer.from('SKU,Title,Price\nOLD,Tea,1') });
    await page.waitForFunction(() => typeof window.releaseCSV === 'function');
    await page.locator('#sample').click();
    await page.evaluate(() => window.releaseCSV());
    assert.match(await page.locator('#filename').textContent(), /sample/i);
    assert.equal(await page.locator('#total').textContent(), '7');
    const sourceVersionName = await page.locator('#filename').textContent();
    await picker.setInputFiles({ name: 'too-large.csv', mimeType: 'text/csv', buffer: Buffer.alloc(2 * 1024 * 1024 + 1, 'A') });
    assert.match(await page.locator('#source-error').textContent(), /exceeds 2 MB/);
    assert.equal(await page.locator('#filename').textContent(), sourceVersionName);

    await page.getByRole('textbox', { name: 'Row 3 sku', exact: true }).fill('MUG-003');
    const nextField = page.getByRole('textbox', { name: 'Row 4 price', exact: true });
    await nextField.click();
    assert.ok(await nextField.evaluate(el => el === document.activeElement));

    const speed = await page.evaluate(() => {
      const source = document.getElementById('csv-text');
      source.value = 'SKU,Title,Price\n' + Array.from({length:5000}, (_,i) => 'id' + (i+1) + ',Tea,1').join('\n');
      const start = performance.now();
      document.getElementById('audit').click();
      const loadMs = performance.now() - start;
      const field = document.querySelector('#products input');
      const editsMs = [];
      for (let i = 0; i < 5; i++) {
        const begin = performance.now();
        field.value = 'first' + i;
        field.dispatchEvent(new Event('change', { bubbles: true }));
        editsMs.push(Math.round((performance.now() - begin) * 10) / 10);
      }
      return { loadMs: Math.round(loadMs), editsMs };
    });
    assert.equal(await page.locator('#total').textContent(), '5000');
    assert.equal(await page.locator('#products tr').count(), 50);
    assert.ok(Math.max(...speed.editsMs) < 1000, JSON.stringify(speed));
    await page.locator('#next').click();
    assert.match(await page.locator('#showing').textContent(), /51 to 100 of 5000/);
    await page.locator('#previous').click();
    await edit(page, 'Row 1 sku', 'id5000');
    await page.locator('#issues-tab').click();
    await checkRows(page, [1,5000]);
    await edit(page, 'Row 5000 sku', 'last');
    await checkRows(page, []);
    assert.equal((await downloadCSV(page)).records.length, 5000);
    const overLimit = await page.locator('#csv-text').inputValue() + '\nextra,Tea,1';
    await picker.setInputFiles({ name: 'too-many.csv', mimeType: 'text/csv', buffer: Buffer.from(overLimit) });
    await page.waitForFunction(() => document.getElementById('source-error').textContent.includes('over 5,000'));
    assert.equal(await page.locator('#total').textContent(), '5000');

    const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
    record(mobile);
    const small = await mobile.newPage();
    await small.goto(address, { waitUntil: 'networkidle' });
    await small.locator('#issues-tab').click();
    for (const width of [320, 768, 390]) {
      await small.setViewportSize({ width, height: 844 });
      assert.equal(await small.evaluate(() => document.documentElement.scrollWidth), width);
    }
    const table = small.locator('.table-wrap');
    await table.evaluate(el => { el.scrollLeft = el.scrollWidth; });
    assert.ok(await table.evaluate(el => el.scrollLeft > 0));
    await table.evaluate(el => { el.scrollLeft = 0; });
    await small.locator('#issues-tab').evaluate(el => el.blur());
    if (saveScreenshots) await small.screenshot({ path: path.join(__dirname, 'mobile.png'), fullPage: true });
    assert.deepEqual(problems, []);
    assert.deepEqual(requests, []);
    console.log(JSON.stringify({ engine, browser: browser.version(), contrast, speed, pageErrors: problems.length, httpRequests: requests.length, result: 'passed' }));
  } finally {
    await browser.close();
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
