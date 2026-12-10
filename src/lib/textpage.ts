// Pages of this app opened by a tag. Phones ignore a plain text tag, and Android only opens
// http(s) links from a tag: "tel:", "mailto:", "sms:" and "geo:" links do nothing when scanned.
// Both travel in a link to a page of this app, after the "#", which the browser never sends to
// the server.

/** Always the production site: a tag written during development must work on any phone. */
const SITE = 'https://pastille.thomasbnt.dev';
export const TEXT_PAGE = `${SITE}/t/#`;
export const ACTION_PAGE = `${SITE}/a/#`;

/** Spaces become "+" and common punctuation stays as is, to spare the tag memory. */
export function textPageUrl(text: string): string {
  // A lone surrogate cannot be encoded: it becomes a replacement character.
  const wellFormed = new TextDecoder().decode(new TextEncoder().encode(text));
  const encoded = encodeURIComponent(wellFormed)
    .replace(/%20/g, '+')
    .replace(/%(2C|3A|3F)/g, (match) => decodeURIComponent(match));
  return TEXT_PAGE + encoded;
}

/** Text carried after the "#", or null when the link is damaged. */
export function textFromHash(hash: string): string | null {
  try {
    return decodeURIComponent(hash.replace(/^#/, '').replace(/\+/g, ' '));
  } catch {
    return null;
  }
}

/** Text of a link made by textPageUrl(), or null for any other link. */
export function textFromUrl(url: string): string | null {
  return url.startsWith(TEXT_PAGE) ? textFromHash(url.slice(TEXT_PAGE.length)) : null;
}

/** Only these schemes are opened by the action page: anything else could run code. */
const ACTION = /^(tel|mailto|sms|geo):[^\s#]*$/i;

/** Link to the page that opens the "tel:", "mailto:", "sms:" or "geo:" URI. It is already encoded. */
export function actionPageUrl(uri: string): string {
  return ACTION_PAGE + uri;
}

/** URI carried after the "#", or null when it is not an allowed action. */
export function actionFromHash(hash: string): string | null {
  const uri = hash.replace(/^#/, '');
  return ACTION.test(uri) ? uri : null;
}

/** URI of a link made by actionPageUrl(), or null for any other link. */
export function actionFromUrl(url: string): string | null {
  return url.startsWith(ACTION_PAGE) ? actionFromHash(url.slice(ACTION_PAGE.length)) : null;
}
