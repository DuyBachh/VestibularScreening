/** @param {string} base @param {string} language @param {string} test @param {number} attempt */
export function eyeCameraUrl(base, language, test, attempt) {
  try {
    const url = new URL(base.trim());
    if (url.protocol !== 'https:' || url.username || url.password) return null;
    if (url.hostname.endsWith('.github.io')) {
      if (url.pathname.endsWith('/')) url.pathname += 'index.html';
      url.searchParams.set('v', '24');
    }
    url.searchParams.set('lang', language);
    url.searchParams.set('test', test);
    if (attempt) url.searchParams.set('retry', String(attempt));
    return url.href;
  } catch { return null; }
}

/** @param {string} received @param {string} expected */
export function isEyeCameraPage(received, expected) {
  try {
    const actual = new URL(received);
    const target = new URL(expected);
    if (actual.protocol !== target.protocol || actual.host !== target.host ||
        actual.origin !== target.origin || actual.pathname !== target.pathname ||
        actual.username || actual.password || actual.hash) return false;
    actual.searchParams.sort();
    target.searchParams.sort();
    return actual.searchParams.toString() === target.searchParams.toString();
  } catch { return false; }
}
