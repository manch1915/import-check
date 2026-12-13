(function (root) {
  'use strict';
  const aliases = {
    sku: ['sku', 'productsku', 'stockcode', 'itemcode'],
    title: ['title', 'name', 'producttitle', 'productname'],
    price: ['price', 'regularprice', 'unitprice', 'sellingprice']
  };
  const headerKey = value => value.trim().toLowerCase().replace(/[\s_-]+/g, '');
  function parseCSV(source) {
    const text = String(source).replace(/^\uFEFF/, '');
    const rows = []; let row = [], field = '', state = 'start';
    function finishRow() {
      row.push(field);
      if (row.length > 1 || row[0].trim() !== '') rows.push(row);
      row = []; field = ''; state = 'start';
    }
    for (let i = 0; i < text.length; i++) {
      const char = text[i];
      if (state === 'quoted') {
        if (char === '"') {
          if (text[i + 1] === '"') { field += '"'; i++; }
          else state = 'closed';
        } else field += char;
        continue;
      }
      if (char === ',') { row.push(field); field = ''; state = 'start'; }
      else if (char === '\r' || char === '\n') {
        if (char === '\r' && text[i + 1] === '\n') i++;
        finishRow();
      } else if (char === '"') {
        if (state !== 'start') throw new Error('Unexpected quote. Quote the whole field and escape inner quotes as "".');
        state = 'quoted';
      } else {
        if (state === 'closed') throw new Error('Unexpected text after a closing quote.');
        field += char; state = 'plain';
      }
    }
    if (state === 'quoted') throw new Error('Unclosed quoted field. Check the last opening quote.');
    if (row.length || field || state !== 'start') finishRow();
    if (!rows.length) throw new Error('Add a CSV header and at least one product.');
    return rows;
  }
  function importCSV(source) {
    const [headers, ...data] = parseCSV(source);
    if (!data.length) throw new Error('The file has headers but no products.');
    const columns = {};
    for (const [key, names] of Object.entries(aliases)) {
      const matches = headers.map((h, i) => names.includes(headerKey(h)) ? i : -1).filter(i => i >= 0);
      if (matches.length !== 1) throw new Error(matches.length ? `More than one ${key} column. Keep one matching header.` : `Missing ${key} column. Use SKU, Title and Price (or their supported aliases).`);
      columns[key] = matches[0];
    }
    const names = headers.map(headerKey);
    if (names.some((name, i) => !name || names.indexOf(name) !== i)) throw new Error('Headers must be non-empty and unique.');
    data.forEach((row, i) => {
      if (row.length !== headers.length) throw new Error(`Product row ${i + 1} has ${row.length} fields; expected ${headers.length}. Check commas and quotes.`);
    });
    return { headers, columns, records: data.map((cells, i) => ({ id: i + 1, cells })) };
  }
  const skuKey = value => value.trim().normalize('NFKC').toLowerCase();
  function validate(dataset) {
    const { columns, records } = dataset;
    const counts = new Map();
    records.forEach(({ cells }) => {
      const key = skuKey(cells[columns.sku]);
      if (key) counts.set(key, (counts.get(key) || 0) + 1);
    });
    return records.map(record => {
      const issues = [];
      const sku = skuKey(record.cells[columns.sku]);
      if (!sku) issues.push({ field: 'sku', code: 'missing-sku', message: 'Add a SKU' });
      else if (counts.get(sku) > 1) issues.push({ field: 'sku', code: 'duplicate-sku', message: 'Duplicate SKU' });
      if (!record.cells[columns.title].trim()) issues.push({ field: 'title', code: 'missing-title', message: 'Add a title' });
      if (!/^\d+(?:\.\d{1,2})?$/.test(record.cells[columns.price].trim())) issues.push({ field: 'price', code: 'invalid-price', message: 'Use a price like 24.50' });
      return { ...record, issues };
    });
  }
  function safeCell(value) {
    // Spreadsheet apps may execute formula-like text, even inside CSV quotes.
    const safe = /^[\s]*[=+\-@]/.test(value) || /^[\t\r]/.test(value) ? "'" + value : value;
    return '"' + safe.replace(/"/g, '""') + '"';
  }
  function exportCSV(dataset) {
    if (!dataset.records.length || validate(dataset).some(record => record.issues.length)) throw new Error('Resolve all issues before exporting.');
    const rows = dataset.records.map(({ cells }) => {
      const copy = [...cells];
      for (const key of ['sku', 'title', 'price']) copy[dataset.columns[key]] = copy[dataset.columns[key]].trim();
      const index = dataset.columns.price;
      const [whole, fraction = ''] = copy[index].split('.');
      copy[index] = whole.replace(/^0+(?=\d)/, '') + '.' + fraction.padEnd(2, '0');
      return copy;
    });
    return '\uFEFF' + [dataset.headers, ...rows].map(row => row.map(safeCell).join(',')).join('\r\n') + '\r\n';
  }
  const api = { parseCSV, importCSV, validate, exportCSV };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ImportCheck = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
