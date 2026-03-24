// Background service worker — handles dead link checking via fetch
// and full bookmark scans that run independently of the popup.

importScripts('bookmarks-core.js');

// In-memory guard to prevent concurrent scans within a single service-worker lifetime.
let isScanning = false;

// Number of URL checks to run in parallel.
const DEFAULT_CONCURRENCY = 6;

// ---- Message handling ----
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'CHECK_URL') {
    checkUrl(message.url).then(sendResponse);
    return true; // keep channel open for async
  }

  if (message.type === 'START_BACKGROUND_SCAN') {
    const alreadyRunning = isScanning;
    if (!alreadyRunning) {
      startBackgroundScan();
    }
    sendResponse({ alreadyRunning });
    return false;
  }

  if (message.type === 'GET_SCAN_STATUS') {
    sendResponse({ isScanning });
    return false;
  }

  if (message.type === 'SET_SCAN_SCHEDULE') {
    setScanSchedule(message.intervalMinutes).then(sendResponse);
    return true;
  }
});

// ---- Periodic scan via alarms ----
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'background-scan' && !isScanning) {
    startBackgroundScan();
  }
});

async function setScanSchedule(intervalMinutes) {
  await chrome.alarms.clear('background-scan');
  if (intervalMinutes > 0) {
    chrome.alarms.create('background-scan', { periodInMinutes: intervalMinutes });
    await chrome.storage.local.set({ scanScheduleMinutes: intervalMinutes });
  } else {
    await chrome.storage.local.remove('scanScheduleMinutes');
  }
  return { ok: true };
}

// ---- Background scan orchestration ----
async function startBackgroundScan() {
  if (isScanning) return;
  isScanning = true;

  try {
    const startedAt = Date.now();
    await chrome.storage.local.set({
      scanProgress: { phase: 'loading', checked: 0, total: 0, startedAt }
    });

    const tree = await chrome.bookmarks.getTree();
    const { bookmarks } = flattenTree(tree);

    await chrome.storage.local.set({
      scanProgress: { phase: 'analyzing', checked: 0, total: bookmarks.length, startedAt }
    });

    const dupGroups = findDuplicates(bookmarks);
    const emptyFolders = findEmptyFolders(tree);
    const dupCount = dupGroups.reduce((s, g) => s + g.length - 1, 0);

    await chrome.storage.local.set({
      scanProgress: { phase: 'checking', checked: 0, total: bookmarks.length, startedAt }
    });

    const deadLinks = await findDeadLinksInBackground(bookmarks, async (checked, total) => {
      await chrome.storage.local.set({
        scanProgress: { phase: 'checking', checked, total, startedAt }
      });
    });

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
    await chrome.storage.local.remove('scanProgress');
  } catch (e) {
    await chrome.storage.local.set({
      scanProgress: { phase: 'error', error: e.message, startedAt: Date.now() }
    });
  } finally {
    isScanning = false;
  }
}

/**
 * Dead-link checker for use inside the service worker — calls checkUrl() directly
 * instead of going through chrome.runtime.sendMessage.
 */
async function findDeadLinksInBackground(bookmarks, onProgress, concurrency = DEFAULT_CONCURRENCY) {
  const dead = [];
  let checked = 0;
  const total = bookmarks.length;

  for (let i = 0; i < bookmarks.length; i += concurrency) {
    const batch = bookmarks.slice(i, i + concurrency);
    const results = await Promise.all(
      batch.map(bm =>
        checkUrl(bm.url)
          .catch(() => ({ alive: false, status: 0 }))
          .then(result => ({ bm, result: result || { alive: false, status: 0 } }))
      )
    );
    for (const { bm, result } of results) {
      if (!result.alive) dead.push({ ...bm, _status: result.status });
    }
    checked += batch.length;
    if (onProgress) await onProgress(checked, total);
  }
  return dead;
}

async function checkUrl(url) {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    const response = await fetch(url, {
      method: 'HEAD',
      signal: controller.signal,
      redirect: 'follow'
    });
    clearTimeout(timeout);
    return { alive: response.ok || (response.status >= 200 && response.status < 400), status: response.status };
  } catch (e) {
    // Try GET as fallback (some servers block HEAD)
    try {
      const controller2 = new AbortController();
      const timeout2 = setTimeout(() => controller2.abort(), 8000);
      const response2 = await fetch(url, {
        method: 'GET',
        signal: controller2.signal,
        redirect: 'follow'
      });
      clearTimeout(timeout2);
      return { alive: response2.ok || (response2.status >= 200 && response2.status < 400), status: response2.status };
    } catch (e2) {
      return { alive: false, status: 0, error: e2.message };
    }
  }
}
