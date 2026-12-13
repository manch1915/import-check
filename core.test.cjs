const test = require('node:test');
const assert = require('node:assert/strict');
const { parseCSV, importCSV, validate, exportCSV } = require('./core.js');
test('parses BOM, Unicode, CRLF, quoted comma, escaped quotes and embedded newline', () => {
  assert.deepEqual(parseCSV('\uFEFFSKU,Title,Price\r\nx,"Thé, ""vert""\nGift",2.50\r\n'), [['SKU', 'Title', 'Price'], ['x', 'Thé, "vert"\nGift', '2.50']]);
});
test('handles empty trailing fields and skips blank lines', () => {
  assert.deepEqual(parseCSV('a,b,c\n\n1,2,\n'), [['a','b','c'],['1','2','']]);
  assert.deepEqual(parseCSV('a,b,c\n,,\n'), [['a','b','c'],['','','']]);
});
test('rejects malformed quoting without silently corrupting data', () => {
  for (const value of ['a,b\n1,"bad', 'a,b\n1,b"ad', 'a,b\n1,"bad"text']) assert.throws(() => parseCSV(value));
});
test('maps header aliases and preserves unrelated columns', () => {
  const data = importCSV('Stock Code,Product Name,Regular Price,Category\nx,Tea,2.5,Home');
  assert.deepEqual(data.columns, {sku:0,title:1,price:2});
  assert.match(exportCSV(data), /"x","Tea","2.50","Home"/);
});
test('rejects absent, duplicate, blank and ambiguous headers', () => {
  for (const text of ['SKU,Price\nx,2', 'SKU,Title,Price,Name\nx,Tea,2,Tea', 'SKU,Title,Price,\nx,Tea,2,', 'SKU,Title,Price,Other,Other\nx,Tea,2,a,b']) assert.throws(() => importCSV(text));
});
test('rejects inconsistent row widths and header-only files', () => {
  assert.throws(() => importCSV('SKU,Title,Price\nx,Tea,2,extra'));
  assert.throws(() => importCSV('SKU,Title,Price'));
});
test('flags every duplicate, including Unicode and surrounding-space equivalents', () => {
  const data = importCSV('SKU,Title,Price\n AB,Tea,2\nab,Tea,3\nＡＢ,Tea,4');
  assert.deepEqual(validate(data).map(row => row.issues[0].code), Array(3).fill('duplicate-sku'));
});
test('flags missing titles and SKUs, rejects invalid price forms', () => {
  for (const price of ['-1', '2.555', '$2', '1,50', 'Infinity', '1e3', '']) {
    const data = importCSV(`SKU,Title,Price\n, ,"${price}"`);
    assert.deepEqual(validate(data)[0].issues.map(issue => issue.code), ['missing-sku', 'missing-title', 'invalid-price']);
  }
});
test('allows zero and normal decimal prices; edits clear duplicate flags', () => {
  const data = importCSV('SKU,Title,Price\nx,Tea,0\nx,Cup,002.5');
  data.records[1].cells[0] = 'y';
  assert.equal(validate(data).flatMap(row => row.issues).length, 0);
  assert.match(exportCSV(data), /"y","Cup","2.50"/);
});
test('blocks export with unresolved issues or no records', () => {
  const data = importCSV('SKU,Title,Price\nx,,2');
  assert.throws(() => exportCSV(data)); data.records = []; assert.throws(() => exportCSV(data));
});
test('export trims key fields, preserves exact large prices and round trips quoted values', () => {
  const data = importCSV('SKU,Title,Price,Note\n x ," Tea, green ",9999999999999999.9,"A ""quote"""');
  const back = importCSV(exportCSV(data));
  assert.deepEqual(back.records[0].cells, ['x', 'Tea, green', '9999999999999999.90', 'A "quote"']);
});
test('export neutralizes formula-like text in headers and cells', () => {
  const data = importCSV('SKU,Title,Price,=note\nx,=SUM(A1),2,  @danger');
  const rows = parseCSV(exportCSV(data));
  assert.equal(rows[0][3], "'=note"); assert.equal(rows[1][1], "'=SUM(A1)"); assert.equal(rows[1][3], "'  @danger");
});

test('records a quoted empty field so a product with the wrong width is rejected', () => {
  assert.deepEqual(parseCSV('a\n\n""\n"  "\n  \n'), [['a'], [''], ['  '], ['  ']]);
  assert.throws(() => importCSV('SKU,Title,Price\nA,Tea,1\n""\nB,Cup,2'), /row 2 has 1 field/i);
});

test('blocks SKUs that would collide after export and unlocks when corrected', () => {
  const data = importCSV("SKU,Title,Price\n -A ,Tea,1\n'-a,Cup,2");
  assert.deepEqual(validate(data).map(row => row.issues[0]?.code), ['export-sku-collision', 'export-sku-collision']);
  assert.throws(() => exportCSV(data));
  data.records[1].cells[0] = 'B';
  const back = importCSV(exportCSV(data));
  assert.deepEqual(back.records.map(row => row.cells[0]), ["'-A", 'B']);
  assert.ok(validate(back).every(row => row.issues.length === 0));
});

test('rejects header collisions and changes to required aliases caused by export', () => {
  assert.throws(() => importCSV("SKU,Title,Price,-Other,'-Other\nA,Tea,1,X,Y"), /export/i);
  assert.throws(() => importCSV('-SKU,Title,Price\nA,Tea,1'), /export/i);
  assert.throws(() => importCSV('\tSKU,Title,Price\nA,Tea,1'), /export/i);
  const data = importCSV('Product-SKU,Title,Price,-Notes\nA,Tea,1,lunch');
  assert.deepEqual(importCSV(exportCSV(data)).columns, data.columns);
});
