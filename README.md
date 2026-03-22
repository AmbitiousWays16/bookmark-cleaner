# Bookmark Cleaner — Chrome & Edge Extension

A browser extension to find and remove **duplicate bookmarks**, **dead/broken links**, and **empty folders** — with a review-before-delete dashboard.

---

## Features

- **Duplicate detection** — Finds bookmarks sharing the same URL. Marks originals vs. copies.
- **Dead link checker** — Tests every bookmarked URL and flags unreachable / 404 pages.
- **Empty folder detection** — Finds folders with no bookmarks (recursively empty).
- **Review dashboard** — Full-page UI to approve what to delete before anything is removed.
- **Export backup** — Download your full bookmark tree as an HTML file before cleaning.
- **Bulk delete** — Select all or pick individual bookmarks to remove.

---

## Install (Unpacked / Developer Mode)

### Chrome

1. Open Chrome → go to `chrome://extensions`
2. Enable **Developer mode** (toggle in top-right)
3. Click **"Load unpacked"**
4. Select the `bookmark-cleaner` folder (the one containing `manifest.json`)
5. The extension icon appears in your toolbar

### Microsoft Edge

1. Open Edge → go to `edge://extensions`
2. Enable **Developer mode** (toggle in bottom-left sidebar)
3. Click **"Load unpacked"**
4. Select the `bookmark-cleaner` folder
5. The extension icon appears in your toolbar

---

## How to Use

1. **Click the extension icon** in your toolbar
2. Click **"Scan Bookmarks"** — it will check duplicates, empty folders, and test all URLs for dead links (this may take a few minutes for large bookmark libraries)
3. The popup shows counts for each issue type
4. Click **"Review & Clean Up"** to open the full dashboard
5. In the dashboard:
   - Review each section (Duplicates / Dead Links / Empty Folders)
   - Check boxes next to items you want to remove
   - Or use **"Select All"** for bulk selection
   - Click **"Delete Selected"** — a confirmation dialog appears before any deletion
6. Optionally click **"⬇ Export Backup"** to save your bookmarks first

---

## Notes

- **Dead link checking** sends HTTP HEAD requests from the extension background. Some sites block automated requests, so a small number of false positives is possible.
- **Duplicates**: The first bookmark in a group is marked "Original" — all others are marked "Duplicate" and can be selected for deletion.
- **No remote servers**: All analysis runs locally in your browser. No data leaves your machine.
- Works on **Chrome 109+** and **Edge 109+** (Manifest V3).

---

## Permissions Used

| Permission | Why |
|---|---|
| `bookmarks` | Read and delete bookmarks |
| `storage` | Cache scan results between popup and dashboard |
| `<all_urls>` | Check if bookmarked URLs are reachable (HEAD requests) |

---

*Built with Perplexity Computer · [perplexity.ai/computer](https://www.perplexity.ai/computer)*
