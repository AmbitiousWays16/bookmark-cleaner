// ---- State ----
let results = null;
let tree = null;

// Selected IDs per section
const selected = {
  dup: new Set(),
  dead: new Set(),
  empty: new Set()
};

// ---- DOM refs ----
const chipDup   = document.getElementById('chip-dup');
const chipDead  = document.getElementById('chip-dead');
const chipEmpty = document.getElementById('chip-empty');
const badgeDup   = document.getElementById('badge-dup');
const badgeDead  = document.getElementById('badge-dead');
const badgeEmpty = document.getElementById('badge-empty');
const scannedAt  = document.getElementById('scanned-at');

const dupWrap   = document.getElementById('dup-table-wrap');
const deadWrap  = document.getElementById('dead-table-wrap');
const emptyWrap = document.getElementById('empty-table-wrap');

const btnDeleteDup   = document.getElementById('btn-delete-dup');
const btnDeleteDead  = document.getElementById('btn-delete-dead');
const btnDeleteEmpty = document.getElementById('btn-delete-empty');

const btnSelectAllDup   = document.getElementById('btn-select-all-dup');
const btnSelectAllDead  = document.getElementById('btn-select-all-dead');
const btnSelectAllEmpty = document.getElementById('btn-select-all-empty');

const btnExport = document.getElementById('btn-export');
const btnRescan = document.getElementById('btn-rescan');

const toast = document.getElementById('toast');
const modalBackdrop = document.getElementById('modal-backdrop');
const modalTitle    = document.getElementById('modal-title');
const modalBody     = document.getElementById('modal-body');
const modalConfirm  = document.getElementById('modal-confirm');
const modalCancel   = document.getElementById('modal-cancel');

// ---- Toast ----
let toastTimer;
function showToast(msg) {
  toast.textContent = msg;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 3500);
}

// ---- Modal ----
function confirmAction(title, body, onConfirm) {
  modalTitle.textContent = title;
  modalBody.innerHTML = body;
  modalBackdrop.classList.remove('hidden');
  const cleanup = () => modalBackdrop.classList.add('hidden');
  modalConfirm.onclick = () => { cleanup(); onConfirm(); };
  modalCancel.onclick = cleanup;
}

// ---- Format ----
function timeAgo(ts) {
  const d = Math.floor((Date.now() - ts) / 1000);
  if (d < 60) return 'just now';
  if (d < 3600) return `${Math.floor(d/60)}m ago`;
  if (d < 86400) return `${Math.floor(d/3600)}h ago`;
  return `${Math.floor(d/86400)}d ago`;
}

// ---- Render ----
function renderDuplicates(dupGroups) {
  if (!dupGroups || dupGroups.length === 0) {
    dupWrap.innerHTML = '<div class="empty-state"><div class="icon">✅</div>No duplicate bookmarks found.</div>';
    btnSelectAllDup.disabled = true;
    return;
  }

  const rows = [];
  // For each group: keep first, mark rest as duplicates
  for (const group of dupGroups) {
    for (let i = 0; i < group.length; i++) {
      const bm = group[i];
      const isDupe = i > 0;
      rows.push({ bm, isDupe, groupUrl: bm.url });
    }
  }

  const table = document.createElement('table');
  table.innerHTML = `
    <thead><tr>
      <th><input type="checkbox" id="chk-all-dup-hdr" title="Select all duplicates"></th>
      <th>Title</th>
      <th>URL</th>
      <th>Status</th>
    </tr></thead>
    <tbody id="tbody-dup"></tbody>
  `;

  dupWrap.innerHTML = '';
  dupWrap.appendChild(table);

  const tbody = document.getElementById('tbody-dup');

  for (const { bm, isDupe } of rows) {
    const tr = document.createElement('tr');
    if (isDupe && selected.dup.has(bm.id)) tr.classList.add('selected');

    const chk = isDupe
      ? `<input type="checkbox" data-id="${bm.id}" class="chk-dup" ${selected.dup.has(bm.id) ? 'checked' : ''}>`
      : `<input type="checkbox" disabled title="Keep original">`;

    tr.innerHTML = `
      <td>${chk}</td>
      <td><div class="bm-title" title="${escHtml(bm.title || '')}">${escHtml(bm.title || '(no title)')}</div></td>
      <td><div class="bm-url"><a href="${escHtml(bm.url)}" target="_blank">${escHtml(truncate(bm.url, 60))}</a></div></td>
      <td><span class="status-badge ${isDupe ? 'dupe' : 'keep'}">${isDupe ? 'Duplicate' : 'Original'}</span></td>
    `;
    tbody.appendChild(tr);
  }

  // Checkbox events
  tbody.querySelectorAll('.chk-dup').forEach(chk => {
    chk.addEventListener('change', () => {
      const id = chk.dataset.id;
      if (chk.checked) selected.dup.add(id);
      else selected.dup.delete(id);
      updateDeleteButtons();
      chk.closest('tr').classList.toggle('selected', chk.checked);
    });
  });

  document.getElementById('chk-all-dup-hdr').addEventListener('change', (e) => {
    tbody.querySelectorAll('.chk-dup').forEach(chk => {
      chk.checked = e.target.checked;
      const id = chk.dataset.id;
      if (e.target.checked) selected.dup.add(id);
      else selected.dup.delete(id);
      chk.closest('tr').classList.toggle('selected', e.target.checked);
    });
    updateDeleteButtons();
  });

  updateDeleteButtons();
}

function renderDeadLinks(deadLinks) {
  if (!deadLinks || deadLinks.length === 0) {
    deadWrap.innerHTML = '<div class="empty-state"><div class="icon">✅</div>No dead links found.</div>';
    btnSelectAllDead.disabled = true;
    return;
  }

  const table = document.createElement('table');
  table.innerHTML = `
    <thead><tr>
      <th><input type="checkbox" id="chk-all-dead-hdr" title="Select all dead links"></th>
      <th>Title</th>
      <th>URL</th>
      <th>Status Code</th>
    </tr></thead>
    <tbody id="tbody-dead"></tbody>
  `;

  deadWrap.innerHTML = '';
  deadWrap.appendChild(table);

  const tbody = document.getElementById('tbody-dead');

  for (const bm of deadLinks) {
    const tr = document.createElement('tr');
    if (selected.dead.has(bm.id)) tr.classList.add('selected');

    tr.innerHTML = `
      <td><input type="checkbox" data-id="${bm.id}" class="chk-dead" ${selected.dead.has(bm.id) ? 'checked' : ''}></td>
      <td><div class="bm-title" title="${escHtml(bm.title || '')}">${escHtml(bm.title || '(no title)')}</div></td>
      <td><div class="bm-url"><a href="${escHtml(bm.url)}" target="_blank">${escHtml(truncate(bm.url, 60))}</a></div></td>
      <td><span class="status-badge dead">${bm._status === 0 ? 'Unreachable' : 'HTTP ' + bm._status}</span></td>
    `;
    tbody.appendChild(tr);
  }

  tbody.querySelectorAll('.chk-dead').forEach(chk => {
    chk.addEventListener('change', () => {
      const id = chk.dataset.id;
      if (chk.checked) selected.dead.add(id);
      else selected.dead.delete(id);
      updateDeleteButtons();
      chk.closest('tr').classList.toggle('selected', chk.checked);
    });
  });

  document.getElementById('chk-all-dead-hdr').addEventListener('change', (e) => {
    tbody.querySelectorAll('.chk-dead').forEach(chk => {
      chk.checked = e.target.checked;
      const id = chk.dataset.id;
      if (e.target.checked) selected.dead.add(id);
      else selected.dead.delete(id);
      chk.closest('tr').classList.toggle('selected', e.target.checked);
    });
    updateDeleteButtons();
  });

  updateDeleteButtons();
}

function renderEmptyFolders(emptyFolders) {
  if (!emptyFolders || emptyFolders.length === 0) {
    emptyWrap.innerHTML = '<div class="empty-state"><div class="icon">✅</div>No empty folders found.</div>';
    btnSelectAllEmpty.disabled = true;
    return;
  }

  const table = document.createElement('table');
  table.innerHTML = `
    <thead><tr>
      <th><input type="checkbox" id="chk-all-empty-hdr" title="Select all empty folders"></th>
      <th>Folder Name</th>
      <th>ID</th>
    </tr></thead>
    <tbody id="tbody-empty"></tbody>
  `;

  emptyWrap.innerHTML = '';
  emptyWrap.appendChild(table);

  const tbody = document.getElementById('tbody-empty');

  for (const folder of emptyFolders) {
    const tr = document.createElement('tr');
    if (selected.empty.has(folder.id)) tr.classList.add('selected');

    tr.innerHTML = `
      <td><input type="checkbox" data-id="${folder.id}" class="chk-empty" ${selected.empty.has(folder.id) ? 'checked' : ''}></td>
      <td><div class="bm-title">📁 ${escHtml(folder.title || '(unnamed folder)')}</div></td>
      <td><span style="font-size:11px;color:var(--text-muted)">${escHtml(folder.id)}</span></td>
    `;
    tbody.appendChild(tr);
  }

  tbody.querySelectorAll('.chk-empty').forEach(chk => {
    chk.addEventListener('change', () => {
      const id = chk.dataset.id;
      if (chk.checked) selected.empty.add(id);
      else selected.empty.delete(id);
      updateDeleteButtons();
      chk.closest('tr').classList.toggle('selected', chk.checked);
    });
  });

  document.getElementById('chk-all-empty-hdr').addEventListener('change', (e) => {
    tbody.querySelectorAll('.chk-empty').forEach(chk => {
      chk.checked = e.target.checked;
      const id = chk.dataset.id;
      if (e.target.checked) selected.empty.add(id);
      else selected.empty.delete(id);
      chk.closest('tr').classList.toggle('selected', e.target.checked);
    });
    updateDeleteButtons();
  });

  updateDeleteButtons();
}

function updateDeleteButtons() {
  btnDeleteDup.disabled   = selected.dup.size === 0;
  btnDeleteDead.disabled  = selected.dead.size === 0;
  btnDeleteEmpty.disabled = selected.empty.size === 0;

  btnDeleteDup.textContent   = `🗑 Delete Selected${selected.dup.size > 0 ? ' (' + selected.dup.size + ')' : ''}`;
  btnDeleteDead.textContent  = `🗑 Delete Selected${selected.dead.size > 0 ? ' (' + selected.dead.size + ')' : ''}`;
  btnDeleteEmpty.textContent = `🗑 Delete Selected${selected.empty.size > 0 ? ' (' + selected.empty.size + ')' : ''}`;
}

// ---- Load and render ----
async function loadResults() {
  return new Promise(resolve => {
    chrome.storage.local.get(['scanResults'], ({ scanResults }) => {
      resolve(scanResults || null);
    });
  });
}

async function init() {
  results = await loadResults();
  if (!results) {
    dupWrap.innerHTML = '<div class="empty-state"><div class="icon">🔍</div>No scan data — run a scan from the extension popup first.</div>';
    deadWrap.innerHTML = '<div class="empty-state"><div class="icon">🔍</div>No scan data yet.</div>';
    emptyWrap.innerHTML = '<div class="empty-state"><div class="icon">🔍</div>No scan data yet.</div>';
    return;
  }

  // Summary chips
  chipDup.textContent   = results.dupCount   || 0;
  chipDead.textContent  = results.deadCount  || 0;
  chipEmpty.textContent = results.emptyCount || 0;
  badgeDup.textContent   = results.dupCount   || 0;
  badgeDead.textContent  = results.deadCount  || 0;
  badgeEmpty.textContent = results.emptyCount || 0;

  if (results.scannedAt) {
    scannedAt.textContent = 'Last scanned ' + timeAgo(results.scannedAt);
  }

  renderDuplicates(results.dupGroups);
  renderDeadLinks(results.deadLinks);
  renderEmptyFolders(results.emptyFolders);
}

// ---- Select All buttons ----
btnSelectAllDup.addEventListener('click', () => {
  document.querySelectorAll('.chk-dup').forEach(chk => {
    chk.checked = true;
    selected.dup.add(chk.dataset.id);
    chk.closest('tr').classList.add('selected');
  });
  updateDeleteButtons();
});

btnSelectAllDead.addEventListener('click', () => {
  document.querySelectorAll('.chk-dead').forEach(chk => {
    chk.checked = true;
    selected.dead.add(chk.dataset.id);
    chk.closest('tr').classList.add('selected');
  });
  updateDeleteButtons();
});

btnSelectAllEmpty.addEventListener('click', () => {
  document.querySelectorAll('.chk-empty').forEach(chk => {
    chk.checked = true;
    selected.empty.add(chk.dataset.id);
    chk.closest('tr').classList.add('selected');
  });
  updateDeleteButtons();
});

// ---- Delete actions ----
btnDeleteDup.addEventListener('click', () => {
  const n = selected.dup.size;
  confirmAction(
    'Delete Duplicate Bookmarks',
    `You are about to delete <strong>${n} duplicate bookmark${n !== 1 ? 's' : ''}</strong>. This cannot be undone (unless you restore from a backup). Continue?`,
    async () => {
      const count = await deleteBookmarks([...selected.dup]);
      selected.dup.clear();
      showToast(`Deleted ${count} duplicate bookmark${count !== 1 ? 's' : ''}`);
      await refreshResults();
    }
  );
});

btnDeleteDead.addEventListener('click', () => {
  const n = selected.dead.size;
  confirmAction(
    'Delete Dead Links',
    `You are about to delete <strong>${n} dead link${n !== 1 ? 's' : ''}</strong>. This cannot be undone. Continue?`,
    async () => {
      const count = await deleteBookmarks([...selected.dead]);
      selected.dead.clear();
      showToast(`Deleted ${count} dead link${count !== 1 ? 's' : ''}`);
      await refreshResults();
    }
  );
});

btnDeleteEmpty.addEventListener('click', () => {
  const n = selected.empty.size;
  confirmAction(
    'Delete Empty Folders',
    `You are about to delete <strong>${n} empty folder${n !== 1 ? 's' : ''}</strong>. This cannot be undone. Continue?`,
    async () => {
      const count = await deleteFolders([...selected.empty]);
      selected.empty.clear();
      showToast(`Deleted ${count} empty folder${count !== 1 ? 's' : ''}`);
      await refreshResults();
    }
  );
});

// After deletion, re-run analysis on remaining bookmarks (no dead-link re-check)
async function refreshResults() {
  const newTree = await chrome.bookmarks.getTree();
  const { bookmarks } = flattenTree(newTree);
  const dupGroups = findDuplicates(bookmarks);
  const emptyFolders = findEmptyFolders(newTree);
  const dupCount = dupGroups.reduce((s, g) => s + g.length - 1, 0);

  // Preserve dead links from original scan (remove any that were just deleted)
  const currentIds = new Set(bookmarks.map(b => b.id));
  const deadLinks = (results.deadLinks || []).filter(b => currentIds.has(b.id));

  results = {
    dupGroups, dupCount,
    deadLinks, deadCount: deadLinks.length,
    emptyFolders, emptyCount: emptyFolders.length,
    scannedAt: results.scannedAt
  };

  await chrome.storage.local.set({ scanResults: results });

  chipDup.textContent   = dupCount;
  chipDead.textContent  = deadLinks.length;
  chipEmpty.textContent = emptyFolders.length;
  badgeDup.textContent   = dupCount;
  badgeDead.textContent  = deadLinks.length;
  badgeEmpty.textContent = emptyFolders.length;

  renderDuplicates(dupGroups);
  renderDeadLinks(deadLinks);
  renderEmptyFolders(emptyFolders);
}

// ---- Export backup ----
btnExport.addEventListener('click', async () => {
  const tree = await chrome.bookmarks.getTree();
  const html = exportBookmarksHTML(tree);
  const blob = new Blob([html], { type: 'text/html' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `bookmarks-backup-${new Date().toISOString().slice(0,10)}.html`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('Backup exported successfully!');
});

// ---- Re-scan ----
btnRescan.addEventListener('click', () => {
  // Clear cached results and open popup for a new scan
  chrome.storage.local.remove(['scanResults'], () => {
    showToast('Cache cleared. Open the extension popup to run a new scan.');
    // Reset UI
    chipDup.textContent = chipDead.textContent = chipEmpty.textContent = '—';
    dupWrap.innerHTML = '<div class="empty-state"><div class="icon">🔍</div>Run a fresh scan from the popup.</div>';
    deadWrap.innerHTML = '<div class="empty-state"><div class="icon">🔍</div>Run a fresh scan from the popup.</div>';
    emptyWrap.innerHTML = '<div class="empty-state"><div class="icon">🔍</div>Run a fresh scan from the popup.</div>';
  });
});

// ---- Helpers ----
function escHtml(str) {
  return String(str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function truncate(str, n) {
  return str.length > n ? str.slice(0, n) + '…' : str;
}

// ---- Boot ----
init();
