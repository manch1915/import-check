# Verification on 14 December 2026

## Recorded runs

| Check | Result |
| --- | --- |
| Node 22.23.1 unit suite | All 15 tests passed. The three new regression tests also failed against the original implementation before the fixes. |
| JavaScript syntax | Node parsed the runtime scripts and browser test script. |
| Headless browser suite | Playwright 1.65.0 with WebKit 27.2, build 2388 on Windows. All assertions passed. The suite observed zero page errors and zero HTTP or HTTPS requests. |
| Independent file upload | A Python Playwright check uploaded a 168,977-byte UTF-8 CSV through the file picker. It checked duplicates across the first and last rows, corrected them and read all 5,000 downloaded records with Python's CSV reader. A quoted title, a multiline extra column and a 16-digit price retained their values. |

## Cases exercised

- Checked duplicate SKUs in the source and in the exported form. Correcting the conflicting SKU unlocked an export that passed reimport.
- Rejected ambiguous headers, collisions after the spreadsheet prefix was added and aliases whose exported headers would change meaning. Empty physical lines were skipped, while an explicitly quoted empty record triggered the width check.
- Edited a title containing a quoted CRLF and verified the full title and untouched extra field in the download.
- Fixed sample rows under **Needs attention**, introduced a new conflict with a previously hidden row, and checked membership and counts after each edit. Keyboard focus moved to a remaining control when a row left the filter.
- Kept the last successful checklist after a malformed CSV, a file with invalid UTF-8, a file over 2 MiB and a file with 5,001 products. A delayed read completed after **Load sample** and the sample stayed selected.
- Tested a markup-like title as plain text, row removal, the empty checklist, file picker aliases, all seven sample records and the download filename.

## Performance and display

At 5,000 products the synchronous check and initial render took 239 ms in one local WebKit run. Five edits took 4, 6, 4, 4 and 3 ms. The original implementation took 23,594 ms for one edit on the same machine. The checklist now renders up to 50 rows at once. The tests checked navigation and duplicate detection across pages.

Measured text contrast was 6.25:1 for column headings, 6.63:1 for the ready label and 6.01:1 for the invalid-field placeholder. At widths of 320, 390 and 768 CSS pixels, the document stayed within the viewport. The table scrolled horizontally at mobile width.

The desktop cover came directly from a 1,200 by 1,000 CSS-pixel viewport. WebKit produced a 1,600 by 1,334 PNG. A 360 by 300 center-crop preview retained the title and working checklist. The mobile capture shows the issue filter at 390 CSS pixels. This run covered Windows WebKit and mobile-width emulation. Real-device and screen-reader checks remain open.
