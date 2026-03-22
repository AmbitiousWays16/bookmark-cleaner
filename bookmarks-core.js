// Shared bookmark analysis logic — used by both popup and dashboard

/**
 * Flatten the entire bookmark tree into a list of nodes.
 * Returns { bookmarks: [...], folders: [...] }
 */
function flattenTree(nodes, acc = { bookmarks: [], folders: [] }) {
  for (const node of nodes) {
    if (node.url) {
      acc.bookmarks.push(node);
    } else if (node.children !== undefined) {
      acc.folders.push(node);
      flattenTree(node.children, acc);
    }
  }
  return acc;
}

/** Detect duplicate URLs — returns array of groups (each group = array of bookmark nodes sharing a URL) */
function findDuplicates(bookmarks) {
  const urlMap = {};
  for (const bm of bookmarks) {
    const url = bm.url.trim().toLowerCase().replace(/\/$/, '');
    if (!urlMap[url]) urlMap[url] = [];
    urlMap[url].push(bm);
  }
  return Object.values(urlMap).filter(group => group.length > 1);
}

/** Detect empty folders — folders with no bookmark children (recursively empty) */
function findEmptyFolders(nodes) {
  function hasBookmark(node) {
    if (node.url) return true;
    if (!node.children || node.children.length === 0) return false;
    return node.children.some(hasBookmark);
  }

  const empty = [];
  function walk(nodes) {
    for (const node of nodes) {
      if (!node.url) {
        // It's a folder
        if (!hasBookmark(node)) {
          empty.push(node);
        } else if (node.children) {
          walk(node.children);
        }
      }
    }
  }
  walk(nodes);
  return empty;
}

/**
 * Check dead links by messaging background worker.
 * Takes an array of bookmark nodes, returns array of dead ones.
 * concurrency: how many parallel checks to run
 */
async function findDeadLinks(bookmarks, onProgress, concurrency = 6) {
  const dead = [];
  let checked = 0;
  const total = bookmarks.length;

  // Process in batches
  for (let i = 0; i < bookmarks.length; i += concurrency) {
    const batch = bookmarks.slice(i, i + concurrency);
    const results = await Promise.all(
      batch.map(bm =>
        new Promise(resolve => {
          chrome.runtime.sendMessage({ type: 'CHECK_URL', url: bm.url }, result => {
            resolve({ bm, result: result || { alive: false, status: 0 } });
          });
        })
      )
    );
    for (const { bm, result } of results) {
      if (!result.alive) dead.push({ ...bm, _status: result.status });
    }
    checked += batch.length;
    if (onProgress) onProgress(checked, total);
  }
  return dead;
}

/**
 * Export bookmarks as an HTML file (Netscape Bookmark Format).
 * Compatible with Chrome/Edge import.
 */
function exportBookmarksHTML(treeNodes) {
  const lines = [
    '<!DOCTYPE NETSCAPE-Bookmark-file-1>',
    '<!-- This is an automatically generated file. -->',
    '<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">',
    '<TITLE>Bookmarks</TITLE>',
    '<H1>Bookmarks</H1>',
    '<DL><p>'
  ];

  function renderNode(node, indent = 1) {
    const pad = '    '.repeat(indent);
    if (node.url) {
      const added = node.dateAdded ? Math.floor(node.dateAdded / 1000) : '';
      lines.push(`${pad}<DT><A HREF="${escapeHtml(node.url)}" ADD_DATE="${added}">${escapeHtml(node.title || '')}</A>`);
    } else if (node.children !== undefined) {
      // Skip root nodes
      if (node.id !== '0' && node.id !== '1' && node.id !== '2' && node.id !== 'root________') {
        lines.push(`${pad}<DT><H3>${escapeHtml(node.title || '')}</H3>`);
        lines.push(`${pad}<DL><p>`);
        for (const child of (node.children || [])) renderNode(child, indent + 1);
        lines.push(`${pad}</DL><p>`);
      } else {
        for (const child of (node.children || [])) renderNode(child, indent);
      }
    }
  }

  for (const root of treeNodes) renderNode(root, 1);
  lines.push('</DL><p>');
  return lines.join('\n');
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Delete an array of bookmark IDs. Returns count deleted. */
async function deleteBookmarks(ids) {
  let count = 0;
  for (const id of ids) {
    try {
      await chrome.bookmarks.remove(id);
      count++;
    } catch (e) { /* already deleted or folder */ }
  }
  return count;
}

/** Delete folders (removeTree) */
async function deleteFolders(ids) {
  let count = 0;
  for (const id of ids) {
    try {
      await chrome.bookmarks.removeTree(id);
      count++;
    } catch (e) {}
  }
  return count;
}
