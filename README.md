# Import Check

Check a product CSV before moving it into a store. The sample contains seven fictional products from a homeware catalog. Two mugs share a SKU, one price is written in words, and a vase has no title.

## Use the checker

Open `index.html` in a browser. Choose a UTF-8 CSV, paste its contents, or use the sample. Select **Needs attention** to see the affected products. Edit a field and leave it to save. Renaming or removing a duplicate updates both rows. The download button becomes available when every remaining product passes.

The checker works offline. Files and edits stay in the tab. Rechecking the original source restores removed rows and discards edits. The limit is 5,000 products and 2,097,152 input bytes (2 MiB). The checklist displays up to 50 rows per page and checks the whole catalog on every edit.

## Accepted files

| Field | Accepted headers |
| --- | --- |
| SKU | SKU, Product SKU, Stock Code, Item Code |
| Title | Title, Name, Product Title, Product Name |
| Price | Price, Regular Price, Unit Price, Selling Price |

Header matching ignores capitalization, spaces, hyphens and underscores. A file needs one match for each field. Extra columns keep their position. The checker reports ambiguous headers and headers that would collide or lose their meaning during export.

Comma-separated CSV can include a UTF-8 BOM, quoted commas, escaped quotes and quoted line breaks. The parser skips empty physical lines. Every other product record must have the full column count, including a record written as a single quoted empty field. Row numbers count product records from 1, excluding the header and empty physical lines. An unreadable or invalid file leaves the current checklist available.

## Validation and export

- Each SKU must be present and unique. Comparison trims whitespace, applies Unicode NFKC normalization and ignores case. The check also flags SKUs that would become identical after export.
- Each title needs text. The editor reuses a quoted field's original line endings in order when saving a change.
- Prices accept plain nonnegative numbers with up to two decimal places, such as `0`, `12.5` or `24.50`. Export formats them to two decimal places using string operations.
- Export keeps the source columns, trims the SKU, title and price, quotes every cell and writes a UTF-8 BOM. Formula-like text, including in headers and extra columns, gets a leading apostrophe for spreadsheet use. Review these values and the destination store's required columns before importing.

## Verification

Run `npm test` and `npm run check` with Node 22 or later. The browser checks use Playwright as an optional development tool. With Playwright and its WebKit browser installed, run `node browser-smoke.cjs`. Add `--screenshots` to refresh the desktop and mobile captures. `PLAYWRIGHT_MODULE` can point to a local Playwright package. Set `BROWSER_ENGINE` and `BROWSER_EXECUTABLE` to use another installed Playwright engine.

The portfolio cover is a desktop screenshot of the sample checklist at approximately 6:5. The project has no runtime dependencies. Recorded checks and the publication caption are in [VERIFICATION.md](VERIFICATION.md) and [CAPTION.md](CAPTION.md).

Created 14 December 2026.
