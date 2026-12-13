'use strict';

const $ = id => document.getElementById(id);
const sample = [
  'Product SKU,Product Name,Regular Price,Category',
  'MUG-001,"Everyday mug, oat",18.00,Kitchen',
  'LIN-002,Linen tea towel,12.50,Kitchen',
  'MUG-001,"Everyday mug, moss",18.00,Kitchen',
  'BWL-004,Stoneware bowl,twenty-four,Kitchen',
  'VSE-005,,32.00,Home',
  'TRAY-006,Oak serving tray,45.00,Home',
  'TEA-007,Thé vert gift tin,16.50,Pantry'
].join('\n');
const fields = ['sku', 'title', 'price'];
const placeholders = { sku: 'Add SKU', title: 'Add title', price: '0.00' };
const maxBytes = 2 * 1024 * 1024;
const pageSize = 50;
const rowViews = new Map();
let dataset, onlyIssues = false, pageIndex = 0, sourceVersion = 0;

function announce(message) {
  $('announcement').textContent = message;
}
function showSourceError(message) {
  $('source-error').textContent = message;
  $('source-error').hidden = false;
  $('source-message').textContent = dataset ? 'The checklist still shows the previous source.' : '';
}
function load(text, name) {
  try {
    const parsed = ImportCheck.importCSV(text);
    if (parsed.records.length > 5000) throw new Error('This file has over 5,000 products. Split it into smaller files.');
    dataset = parsed;
  } catch (error) {
    showSourceError(error.message);
    return;
  }
  onlyIssues = false;
  pageIndex = 0;
  rowViews.clear();
  $('products').replaceChildren();
  $('filename').textContent = name;
  $('source-error').hidden = true;
  $('source-message').textContent = '';
  render();
  announce(name + ' loaded. ' + $('flagged').textContent + ' rows need attention.');
}

function restoreFocusAfterRemoval(control, id) {
  if (control.isConnected) return;
  const savedDataset = dataset;
  // Let a click or Tab finish moving focus before choosing a fallback.
  setTimeout(() => {
    if (dataset !== savedDataset || document.activeElement !== document.body) return;
    const next = Array.from(rowViews.values()).find(view => view.id >= id) || rowViews.values().next().value;
    if (next) (next.row.querySelector('[aria-invalid="true"]') || next.editors.sku).focus();
    else ($('export').disabled ? $('all-tab') : $('export')).focus();
  }, 0);
}
function retainLineEndings(edited, original) {
  // Textareas expose LF even when the original quoted field contains CRLF or CR.
  const endings = original.match(/\r\n|\r|\n/g);
  if (!endings) return edited;
  let index = 0;
  return edited.replace(/\n/g, () => endings[Math.min(index++, endings.length - 1)]);
}
function makeRow(record) {
  const row = document.createElement('tr');
  row.dataset.row = record.id;
  const number = row.insertCell();
  number.textContent = record.id;
  const editors = {};
  const descriptions = {};
  for (const field of fields) {
    const cell = row.insertCell();
    const column = dataset.columns[field];
    const value = record.cells[column];
    const multiline = field === 'title' || /[\r\n]/.test(value);
    const editor = document.createElement(multiline ? 'textarea' : 'input');
    if (multiline) editor.rows = Math.min(4, value.split(/\r\n|\r|\n/).length);
    else editor.type = 'text';
    editor.className = 'cell-editor';
    editor.value = value;
    editor.spellcheck = false;
    editor.placeholder = placeholders[field];
    editor.setAttribute('aria-label', 'Row ' + record.id + ' ' + field);
    if (field === 'price') editor.inputMode = 'decimal';
    const description = document.createElement('span');
    description.className = 'sr-only';
    description.id = 'issue-' + record.id + '-' + field;
    editor.setAttribute('aria-describedby', description.id);
    editor.addEventListener('change', () => {
      record.cells[column] = multiline ? retainLineEndings(editor.value, record.cells[column]) : editor.value;
      if (multiline) editor.rows = Math.min(4, editor.value.split('\n').length);
      render();
      announce('Row ' + record.id + ' updated. ' + $('flagged').textContent + ' rows need attention.');
      restoreFocusAfterRemoval(editor, record.id);
    });
    if (!multiline) editor.addEventListener('keydown', event => {
      if (event.key === 'Enter') editor.blur();
    });
    cell.append(editor, description);
    editors[field] = editor;
    descriptions[field] = description;
  }
  const badge = document.createElement('span');
  row.insertCell().append(badge);
  const remove = document.createElement('button');
  remove.className = 'delete';
  remove.textContent = '×';
  remove.title = 'Remove row ' + record.id;
  remove.setAttribute('aria-label', remove.title);
  remove.addEventListener('click', () => {
    dataset.records = dataset.records.filter(item => item.id !== record.id);
    render();
    announce('Row ' + record.id + ' removed.');
    restoreFocusAfterRemoval(remove, record.id);
  });
  row.insertCell().append(remove);
  return { id: record.id, row, editors, descriptions, badge, signature: null };
}
function showIssues(view, issues) {
  const signature = issues.map(issue => issue.code).join('/');
  if (view.signature === signature) return;
  view.signature = signature;
  for (const field of fields) {
    const issue = issues.find(item => item.field === field);
    const editor = view.editors[field];
    editor.setAttribute('aria-invalid', Boolean(issue));
    editor.title = issue ? issue.message : 'Edit ' + field;
    view.descriptions[field].textContent = issue ? issue.message : '';
  }
  view.badge.className = issues.length ? 'status problem' : 'status';
  view.badge.textContent = issues.length ? issues.map(issue => issue.message).join(' / ') : 'Ready';
}
function render() {
  const results = ImportCheck.validate(dataset);
  const flagged = results.filter(record => record.issues.length);
  const visible = onlyIssues ? flagged : results;
  const pages = Math.max(1, Math.ceil(visible.length / pageSize));
  pageIndex = Math.min(pageIndex, pages - 1);
  const start = pageIndex * pageSize;
  const page = visible.slice(start, start + pageSize);
  const ids = new Set(page.map(record => record.id));

  for (const [id, view] of rowViews) {
    if (!ids.has(id)) {
      view.row.remove();
      rowViews.delete(id);
    }
  }
  const body = $('products');
  let cursor = body.firstElementChild;
  for (const record of page) {
    let view = rowViews.get(record.id);
    if (!view) {
      view = makeRow(record);
      rowViews.set(record.id, view);
    }
    showIssues(view, record.issues);
    if (view.row !== cursor) body.insertBefore(view.row, cursor);
    cursor = view.row.nextElementSibling;
  }
  $('total').textContent = results.length;
  $('flagged').textContent = flagged.length;
  $('ready').textContent = results.length - flagged.length;
  $('all-count').textContent = results.length;
  $('attention-count').textContent = flagged.length;
  for (const [id, selected] of [['all-tab', !onlyIssues], ['issues-tab', onlyIssues]]) {
    $(id).setAttribute('aria-pressed', selected);
  }
  $('empty').hidden = page.length > 0;
  $('empty').textContent = results.length ? 'Every product passed the checks.' : 'The checklist is empty. Choose a CSV or reload the sample.';
  $('showing').textContent = pages > 1
    ? 'Showing ' + (start + 1) + ' to ' + (start + page.length) + ' of ' + visible.length
    : page.length + ' of ' + results.length + ' products';
  $('pagination').hidden = pages === 1;
  $('previous').disabled = pageIndex === 0;
  $('next').disabled = pageIndex === pages - 1;
  $('export').disabled = flagged.length > 0 || results.length === 0;
  $('export-message').textContent = !results.length ? 'Load a CSV to export products.' : flagged.length
    ? 'Correct the highlighted fields to export.'
    : results.length + (results.length === 1 ? ' product is' : ' products are') + ' ready to export.';
}

function selectFilter(issues) {
  onlyIssues = issues;
  pageIndex = 0;
  render();
}
function loadSample() {
  sourceVersion++;
  $('csv-text').value = sample;
  $('csv-file').value = '';
  load(sample, 'Sample catalog (fictional)');
}
$('sample').addEventListener('click', loadSample);
$('csv-text').addEventListener('input', () => { sourceVersion++; });
$('audit').addEventListener('click', () => {
  sourceVersion++;
  const text = $('csv-text').value;
  if (new Blob([text]).size > maxBytes) showSourceError('This CSV exceeds 2 MB. Split it into smaller files.');
  else load(text, 'Pasted CSV');
});
$('csv-file').addEventListener('change', async event => {
  const selection = ++sourceVersion;
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  if (file.size > maxBytes) {
    showSourceError('This CSV exceeds 2 MB. Split it into smaller files.');
    return;
  }
  let bytes;
  try {
    bytes = await file.arrayBuffer();
  } catch {
    if (selection === sourceVersion) showSourceError('The file could not be read. Choose it again.');
    return;
  }
  if (selection !== sourceVersion) return;
  let text;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    showSourceError('This file contains invalid UTF-8. Save a UTF-8 copy and choose it again.');
    return;
  }
  $('csv-text').value = text;
  load(text, file.name);
});
$('all-tab').addEventListener('click', () => selectFilter(false));
$('issues-tab').addEventListener('click', () => selectFilter(true));
$('previous').addEventListener('click', () => { pageIndex--; render(); });
$('next').addEventListener('click', () => { pageIndex++; render(); });
$('export').addEventListener('click', () => {
  try {
    const csv = ImportCheck.exportCSV(dataset);
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'products-validated.csv';
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    $('export-message').textContent = 'Downloaded products-validated.csv.';
    announce($('export-message').textContent);
  } catch (error) {
    announce(error.message);
  }
});
loadSample();
