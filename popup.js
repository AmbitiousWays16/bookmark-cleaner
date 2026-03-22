const btnScan = document.getElementById('btn-scan');
const btnDashboard = document.getElementById('btn-dashboard');
const countDup = document.getElementById('count-dup');
const countDead = document.getElementById('count-dead');
const countEmpty = document.getElementById('count-empty');
const scanStatus = document.getElementById('scan-status');
const overlay = document.getElementById('scanning-overlay');
const overlayLabel = document.getElementById('overlay-label');
const overlayProgress = document.getElementById('overlay-progress');
const loadingBar = document.getElementById('loading-bar');
const loadingFill = document.getElementById('loading-fill');
const loadingText = document.getElementById('loading-text');

function setCount(el, n) {
  el.textContent = n;
  el.className = 'stat-count' + (n > 0 ? (el === countDead ? ' danger' : ' warn') : ' safe');
}

// Load cached results on open
chrome.storage.local.get(['scanResults'], ({ scanResults }) => {
  if (scanResults) {
    setCount(countDup, scanResults.dupCount || 0);
    setCount(countDead, scanResults.deadCount || 0);
    setCount(countEmpty, scanResults.emptyCount || 0);
    const total = (scanResults.dupCount || 0) + (scanResults.deadCount || 0) + (scanResults.emptyCount || 0);
    scanStatus.textContent = total > 0
      ? `${total} issue${total !== 1 ? 's' : ''} found — review in dashboard.`
      : 'No issues found. Your bookmarks look clean!';
    btnDashboard.disabled = total === 0;
  }
});

btnScan.addEventListener('click', async () => {
  btnScan.disabled = true;
  btnDashboard.disabled = true;
  overlay.classList.add('visible');
  overlayLabel.textContent = 'Loading bookmarks…';
  overlayProgress.textContent = '';

  try {
    const tree = await chrome.bookmarks.getTree();
    const { bookmarks, folders } = flattenTree(tree);

    overlayLabel.textContent = 'Finding duplicates & empty folders…';
    const dupGroups = findDuplicates(bookmarks);
    const emptyFolders = findEmptyFolders(tree);
    const dupCount = dupGroups.reduce((s, g) => s + g.length - 1, 0); // extra copies

    overlayLabel.textContent = `Checking ${bookmarks.length} links for dead URLs…`;

    let deadLinks = [];
    if (bookmarks.length > 0) {
      deadLinks = await findDeadLinks(bookmarks, (checked, total) => {
        overlayProgress.textContent = `${checked} / ${total} checked`;
      });
    }

    overlay.classList.remove('visible');

    // Store full results for dashboard
    const results = {
      dupGroups,
      dupCount,
      deadLinks,
      deadCount: deadLinks.length,
      emptyFolders,
      emptyCount: emptyFolders.length,
      scannedAt: Date.now()
    };

    await chrome.storage.local.set({ scanResults: results });

    setCount(countDup, dupCount);
    setCount(countDead, deadLinks.length);
    setCount(countEmpty, emptyFolders.length);

    const total = dupCount + deadLinks.length + emptyFolders.length;
    if (total > 0) {
      scanStatus.textContent = `${total} issue${total !== 1 ? 's' : ''} found — review in dashboard.`;
      btnDashboard.disabled = false;
    } else {
      scanStatus.textContent = 'No issues found. Your bookmarks look clean!';
      btnDashboard.disabled = true;
    }
  } catch (err) {
    overlay.classList.remove('visible');
    scanStatus.textContent = 'Scan failed: ' + err.message;
  }

  btnScan.disabled = false;
});

btnDashboard.addEventListener('click', () => {
  chrome.tabs.create({ url: chrome.runtime.getURL('pages/dashboard.html') });
  window.close();
});
