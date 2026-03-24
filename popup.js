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
const chkAutoScan = document.getElementById('chk-auto-scan');

// Maximum age (ms) before a stored scanProgress is considered stale (service worker may have died).
// Chrome MV3 service workers are kept alive by active fetch/message operations, so long scans can
// run for many minutes before timing out — 15 minutes is a safe upper bound for detecting orphans.
const SCAN_TIMEOUT_MS = 15 * 60 * 1000;

// How many minutes between automatic background scans (1 day = 1440 min).
const DAILY_INTERVAL_MINUTES = 1440;

let scanPollInterval = null;

function setCount(el, n) {
  el.textContent = n;
  el.className = 'stat-count' + (n > 0 ? (el === countDead ? ' danger' : ' warn') : ' safe');
}

// ---- Progress polling ----
function startProgressPolling() {
  if (scanPollInterval) return;
  overlay.classList.add('visible');
  btnScan.disabled = true;
  btnDashboard.disabled = true;

  scanPollInterval = setInterval(() => {
    chrome.storage.local.get(['scanProgress', 'scanResults'], ({ scanProgress, scanResults }) => {
      if (!scanProgress) {
        // Scan completed successfully
        stopProgressPolling();
        overlay.classList.remove('visible');
        btnScan.disabled = false;
        if (scanResults) updateUIWithResults(scanResults);
        return;
      }

      // Detect stale progress (service worker died mid-scan)
      const age = Date.now() - (scanProgress.startedAt || 0);
      if (age > SCAN_TIMEOUT_MS) {
        chrome.storage.local.remove('scanProgress');
        stopProgressPolling();
        overlay.classList.remove('visible');
        btnScan.disabled = false;
        scanStatus.textContent = 'Background scan timed out. Click to scan again.';
        return;
      }

      if (scanProgress.phase === 'error') {
        chrome.storage.local.remove('scanProgress');
        stopProgressPolling();
        overlay.classList.remove('visible');
        btnScan.disabled = false;
        scanStatus.textContent = 'Scan failed: ' + (scanProgress.error || 'Unknown error');
        return;
      }

      updateProgressDisplay(scanProgress);
    });
  }, 500);
}

function stopProgressPolling() {
  if (scanPollInterval) {
    clearInterval(scanPollInterval);
    scanPollInterval = null;
  }
}

function updateProgressDisplay(progress) {
  if (progress.phase === 'loading') {
    overlayLabel.textContent = 'Loading bookmarks…';
    overlayProgress.textContent = '';
  } else if (progress.phase === 'analyzing') {
    overlayLabel.textContent = 'Finding duplicates & empty folders…';
    overlayProgress.textContent = '';
  } else if (progress.phase === 'checking') {
    overlayLabel.textContent = `Checking ${progress.total} links for dead URLs…`;
    overlayProgress.textContent = progress.total > 0 ? `${progress.checked} / ${progress.total} checked` : '';
  }
}

function updateUIWithResults(scanResults) {
  setCount(countDup, scanResults.dupCount || 0);
  setCount(countDead, scanResults.deadCount || 0);
  setCount(countEmpty, scanResults.emptyCount || 0);
  const total = (scanResults.dupCount || 0) + (scanResults.deadCount || 0) + (scanResults.emptyCount || 0);
  scanStatus.textContent = total > 0
    ? `${total} issue${total !== 1 ? 's' : ''} found — review in dashboard.`
    : 'No issues found. Your bookmarks look clean!';
  btnDashboard.disabled = total === 0;
}

// ---- Load state on popup open ----
chrome.storage.local.get(['scanResults', 'scanProgress', 'scanScheduleMinutes'], ({ scanResults, scanProgress, scanScheduleMinutes }) => {
  if (scanProgress && scanProgress.phase !== 'error') {
    const age = Date.now() - (scanProgress.startedAt || 0);
    if (age <= SCAN_TIMEOUT_MS) {
      // A background scan is running — resume monitoring
      startProgressPolling();
    } else {
      // Stale — clean up silently
      chrome.storage.local.remove('scanProgress');
    }
  } else if (scanResults) {
    updateUIWithResults(scanResults);
  }

  if (chkAutoScan) {
    chkAutoScan.checked = !!scanScheduleMinutes;
  }
});

// ---- Scan button: delegates to background service worker ----
btnScan.addEventListener('click', () => {
  chrome.runtime.sendMessage({ type: 'START_BACKGROUND_SCAN' }, (response) => {
    // response.alreadyRunning is true if a scan was already in progress
    startProgressPolling();
  });
});

// ---- Dashboard button ----
btnDashboard.addEventListener('click', () => {
  chrome.tabs.create({ url: chrome.runtime.getURL('pages/dashboard.html') });
  window.close();
});

// ---- Auto-scan schedule toggle ----
if (chkAutoScan) {
  chkAutoScan.addEventListener('change', () => {
    const intervalMinutes = chkAutoScan.checked ? DAILY_INTERVAL_MINUTES : 0;
    chrome.runtime.sendMessage({ type: 'SET_SCAN_SCHEDULE', intervalMinutes });
  });
}
