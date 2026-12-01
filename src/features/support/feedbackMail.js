/** @param {string | undefined} recipient @param {string} subject @param {string} body */
export function feedbackMailUrl(recipient, subject, body) {
  const inbox = recipient?.trim();
  if (!inbox || !/^[A-Za-z0-9._+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/.test(inbox)) return null;
  const [local, domain] = inbox.split('@');
  const title = subject.replace(/[\r\n]+/g, ' ').trim();
  // A text field can truncate a surrogate pair at its character limit.
  const encode = (/** @type {string} */ text) => encodeURIComponent(text.replace(/[\uD800-\uDFFF]/gu, '\uFFFD'));
  return `mailto:${encode(local)}@${domain}?subject=${encode(title)}&body=${encode(body)}`;
}
