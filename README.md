# Import Check

An independent portfolio concept for preparing product CSV files before a store migration. Fictional sample products; no client work or commercial outcomes are claimed.

Open `index.html` in a modern browser. No installation, build, server, accounts, external fonts or network requests are required. Paste CSV, choose a UTF-8 file, or use the built-in sample. Edit highlighted cells and leave the field to apply the change. Duplicates can be renamed or removed. Export unlocks when every remaining record passes validation.

## Scope

- Handles UTF-8 BOM, Unicode, comma-delimited CSV, CRLF/LF, quoted commas, escaped quotes, and multiline quoted fields.
- Recognizes SKU / Product SKU / Stock Code / Item Code, Title / Name / Product Title / Product Name, and Price / Regular Price / Unit Price / Selling Price (case, spaces, underscores and hyphens ignored in headers).
- Flags missing SKUs/titles, duplicate SKUs (case-insensitive, NFKC-normalized), and prices that are not nonnegative plain decimals with at most two decimal places.
- Rejects malformed quoting, ambiguous/missing/duplicate headers, and mismatched field counts rather than dropping data.
- Preserves source column order and extra columns. Export trims SKU/title/price, normalizes prices to two decimals without floating-point rounding, and adds a UTF-8 BOM.
- Export prefixes formula-like text with an apostrophe, including in extra columns and headers. This intentionally changes such cells to reduce spreadsheet formula execution risk; review those values for your destination.
- Limits: 2 MB input and 5,000 products. CSV only; no XLSX, currency symbols, decimal commas, store API, or persistent storage. Editing is in memory; reloading the source discards edits. Deleted rows can be restored by rechecking the source. Row numbers refer to product order, excluding the header and blank lines.
- This is a general data-quality check, not a guarantee that a destination platform will accept a file. Check its schema and import rules separately.

## Verification

Node 22+ (test tooling only; zero runtime dependencies):

```sh
npm test
npm run check
```

`core.test.cjs` covers parsing, header mapping, validation, duplicate matching, export blocking, precision, round trips, and spreadsheet-safe output. `cover.png` is an actual headless browser rendering of the sample review screen at 1600 × 1200. See `VERIFICATION.md` for recorded browser checks.

Optional browser checks: run `node browser-smoke.cjs` with a locally available Playwright installation. Set `PLAYWRIGHT_MODULE` to its module path and `CHROMIUM_PATH` to a compatible Chromium executable if these are not installed in their default locations. The script uses a background browser, tests the complete workflow and regenerates both screenshots. Neither Playwright nor Chromium is a runtime dependency of the demo.

## Portfolio caption

**Import Check — Product CSV Cleanup Before a Store Migration**

A browser-based tool for small businesses preparing product data for a new store. Upload or paste a CSV, find duplicate SKUs, missing titles and invalid prices, correct the records in an editable checklist, and export a validated file. Quoted fields, Unicode and common header aliases are supported. Processing stays entirely in the browser. Independent concept demo using fictional sample products.

Created 14 December 2026.
