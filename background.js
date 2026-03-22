// Background service worker — handles dead link checking via fetch
// (content scripts can't reliably bypass CORS; background workers can attempt HEAD requests)

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'CHECK_URL') {
    checkUrl(message.url).then(sendResponse);
    return true; // keep channel open for async
  }
});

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
