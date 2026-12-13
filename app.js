'use strict';
const $ = id => document.getElementById(id);
const sample = 'Product SKU,Product Name,Regular Price,Category\nMUG-001,"Everyday mug, oat",18.00,Kitchen\nLIN-002,Linen tea towel,12.50,Kitchen\nMUG-001,Everyday mug — moss,18.00,Kitchen\nBWL-004,Stoneware bowl,twenty-four,Kitchen\nVSE-005,,32.00,Home\nTRAY-006,Oak serving tray,45.00,Home\nTEA-007,Thé vert — gift tin,16.50,Pantry\n';
let dataset = null, onlyIssues = false;
function announce(message) { $('announcement').textContent = message; }
function load(text, name) {
  $('source-error').hidden = true;
  try {
    const parsed = ImportCheck.importCSV(text);
    if (parsed.records.length > 5000) throw new Error('This demo supports up to 5,000 products. Split the file and try again.');
    dataset = parsed; onlyIssues = false;
    $('filename').textContent = name;
    $('source-message').textContent = `${dataset.records.length} products loaded. Edit fields in the checklist; changes apply when you leave a field.`;
    render(); announce('File checked. Review the product checklist.');
  } catch (error) {
    $('source-error').textContent = error.message;
    $('source-error').hidden = false;
    $('source-message').textContent = dataset ? 'The previous checklist is still shown. Fix your source and check again.' : '';
  }
}
function render(rebuild = true) {
  const results = ImportCheck.validate(dataset);
  const flagged = results.filter(record => record.issues.length).length;
  $('total').textContent = results.length;
  $('flagged').textContent = flagged;
  $('ready').textContent = results.length - flagged;
  $('all-count').textContent = results.length;
  $('attention-count').textContent = flagged;
  const issueTotal = results.reduce((sum, record) => sum + record.issues.length, 0);
  $('issue-count').textContent = `${issueTotal} ${issueTotal === 1 ? 'issue' : 'issues'} to resolve`;
  for (const [id, selected] of [['all-tab', !onlyIssues], ['issues-tab', onlyIssues]]) {
    $(id).classList.toggle('selected', selected); $(id).setAttribute('aria-pressed', selected);
  }
  const visible = rebuild ? results.filter(record => !onlyIssues || record.issues.length) : results.filter(record => $('products').querySelector(`[data-row="${record.id}"]`));
  if (rebuild) $('products').replaceChildren();
  for (const record of visible) {
    if (!rebuild) {
      const existing = $('products').querySelector(`[data-row="${record.id}"]`);
      for (const [index, field] of ['sku', 'title', 'price'].entries()) {
        const input = existing.querySelectorAll('input')[index];
        const issue = record.issues.find(issue => issue.field === field);
        input.classList.toggle('invalid', Boolean(issue));
        input.setAttribute('aria-invalid', Boolean(issue));
        input.title = issue ? issue.message : `Edit ${field}`;
      }
      const badge = existing.querySelector('.status');
      badge.className = `status${record.issues.length ? ' problem' : ''}`;
      badge.textContent = record.issues.length ? `! ${record.issues.length > 1 ? record.issues.length + ' issues' : record.issues[0].message}` : '✓ Ready';
      badge.title = record.issues.map(issue => issue.message).join('; ');
      continue;
    }
    const tr = document.createElement('tr');
    tr.dataset.row = record.id;
    const rowNumber = document.createElement('td'); rowNumber.textContent = String(record.id).padStart(2, '0'); tr.append(rowNumber);
    for (const field of ['sku', 'title', 'price']) {
      const td = document.createElement('td'), input = document.createElement('input');
      input.type = 'text'; input.value = record.cells[dataset.columns[field]];
      input.setAttribute('aria-label', `Row ${record.id} ${field}`);
      const issue = record.issues.find(issue => issue.field === field);
      input.className = issue ? 'invalid' : '';
      input.setAttribute('aria-invalid', Boolean(issue));
      input.title = issue ? issue.message : `Edit ${field}`;
      input.placeholder = field === 'title' ? 'Add a product title' : field === 'price' ? '0.00' : 'Add SKU';
      if (field === 'price') input.inputMode = 'decimal';
      input.addEventListener('change', () => {
        dataset.records.find(item => item.id === record.id).cells[dataset.columns[field]] = input.value;
        render(false); announce(`Row ${record.id} updated. ${$('flagged').textContent} products need attention.`);
      });
      input.addEventListener('keydown', event => { if (event.key === 'Enter') input.blur(); });
      td.append(input); tr.append(td);
    }
    const status = document.createElement('td'), badge = document.createElement('span');
    badge.className = `status${record.issues.length ? ' problem' : ''}`;
    badge.textContent = record.issues.length ? `! ${record.issues.length > 1 ? record.issues.length + ' issues' : record.issues[0].message}` : '✓ Ready';
    badge.title = record.issues.map(issue => issue.message).join('; ');
    status.append(badge); tr.append(status);
    const actions = document.createElement('td'), remove = document.createElement('button');
    remove.className = 'delete'; remove.textContent = '×'; remove.title = `Remove row ${record.id}`; remove.setAttribute('aria-label', `Remove row ${record.id}`);
    remove.addEventListener('click', () => {
      dataset.records = dataset.records.filter(item => item.id !== record.id); render(); announce(`Row ${record.id} removed. Reload the source file to restore it.`);
    });
    actions.append(remove); tr.append(actions); $('products').append(tr);
  }
  $('empty').hidden = visible.length > 0;
  $('empty').textContent = results.length ? 'All clear. No products need attention.' : 'No products left. Load a file or try the sample.';
  $('showing').textContent = `${visible.length} of ${results.length} products`;
  $('export').disabled = flagged > 0 || results.length === 0;
  $('export-title').textContent = !results.length ? 'Start with a product file.' : flagged ? 'A little cleanup, then you’re ready.' : 'All clear. Your file is ready.';
  $('export-message').textContent = flagged ? 'Resolve the highlighted fields to unlock your validated CSV.' : results.length ? `${results.length} products passed the checks. Download your cleaned file.` : 'Upload a CSV or load the sample to begin.';
}
$('sample').addEventListener('click', () => { $('csv-text').value = sample; $('csv-file').value = ''; load(sample, 'Sample catalog · synthetic product data'); });
$('audit').addEventListener('click', () => {
  const text = $('csv-text').value;
  if (new Blob([text]).size > 2 * 1024 * 1024) { $('source-error').textContent = 'Please use a CSV smaller than 2 MB.'; $('source-error').hidden = false; return; }
  load(text, 'Pasted CSV · current review');
});
$('csv-file').addEventListener('change', async event => {
  const file = event.target.files[0]; if (!file) return;
  if (file.size > 2 * 1024 * 1024) { $('source-error').textContent = 'Please use a CSV smaller than 2 MB.'; $('source-error').hidden = false; return; }
  try { const text = await file.text(); $('csv-text').value = text; load(text, file.name); }
  catch { $('source-error').textContent = 'This file could not be read. Try another UTF-8 CSV.'; $('source-error').hidden = false; }
});
$('all-tab').addEventListener('click', () => { onlyIssues = false; render(); });
$('issues-tab').addEventListener('click', () => { onlyIssues = true; render(); });
$('export').addEventListener('click', () => {
  try {
    const csv = ImportCheck.exportCSV(dataset);
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'products-validated.csv'; anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    $('export-message').textContent = 'Clean CSV downloaded. Check the destination store’s required columns before importing.';
    announce('Validated CSV downloaded.');
  } catch (error) { announce(error.message); }
});
$('csv-text').value = sample;
load(sample, 'Sample catalog · synthetic product data');
