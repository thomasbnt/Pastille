// Pages of this app opened by a tag. Phones ignore a plain text tag, and Android only opens
// http(s) links from a tag: "tel:", "mailto:", "sms:" and "geo:" links, contacts and events do
// nothing when scanned. iPhones only open links too. So the content travels in a link to a page of
// this app, after the "#", which the browser never sends to the server.

/** Always the production site: a tag written during development must work on any phone. */
const SITE = 'https://pastille.thomasbnt.dev';
export const TEXT_PAGE = `${SITE}/t/#`;
export const ACTION_PAGE = `${SITE}/a/#`;
export const CONTACT_PAGE = `${SITE}/c/#`;
export const EVENT_PAGE = `${SITE}/e/#`;

/**
 * Spaces become "+" and common punctuation stays as is, to spare the tag memory. The text page
 * keeps its first set: a different encoding would make tags already written look edited.
 */
function encode(text: string, kept = /%(2C|3A|3F)/g): string {
  // A lone surrogate cannot be encoded: it becomes a replacement character.
  const wellFormed = new TextDecoder().decode(new TextEncoder().encode(text));
  return encodeURIComponent(wellFormed)
    .replace(/%20/g, '+')
    .replace(kept, (match) => decodeURIComponent(match));
}

export function textPageUrl(text: string): string {
  return TEXT_PAGE + encode(text);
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

// --- Pages carrying several fields: "key=value&key=value", empty fields left out ---

/** Short keys spare the tag memory. They are written on tags: never change them. */
export const CONTACT_KEYS = { name: 'n', phone: 't', email: 'e', org: 'o', url: 'u' } as const;
export const EVENT_KEYS = { title: 't', start: 's', end: 'f', location: 'l', notes: 'd' } as const;

type Keys = Record<string, string>;
type Fields<K extends Keys> = Record<keyof K, string>;

function fieldsUrl<K extends Keys>(page: string, keys: K, values: Partial<Record<keyof K, string>>): string {
  const parts = Object.entries(keys)
    .filter(([name]) => values[name]?.trim())
    .map(([name, key]) => `${key}=${encode(values[name]!.trim(), /%(2C|3A|3F|40|2F)/g)}`);
  return page + parts.join('&');
}

/** Fields carried after the "#", or null when the link is damaged. Unknown keys are ignored. */
function fieldsFromHash<K extends Keys>(keys: K, hash: string): Fields<K> | null {
  const byKey = new Map(Object.entries(keys).map(([name, key]) => [key, name]));
  const values = Object.fromEntries(Object.keys(keys).map((name) => [name, ''])) as Fields<K>;
  for (const part of hash.replace(/^#/, '').split('&').filter(Boolean)) {
    const equal = part.indexOf('=');
    const name = byKey.get(equal < 0 ? part : part.slice(0, equal));
    const text = textFromHash(equal < 0 ? '' : part.slice(equal + 1));
    if (text === null) return null;
    if (name) values[name as keyof K] = text;
  }
  return values;
}

export type ContactFields = Fields<typeof CONTACT_KEYS>;
export type EventFields = Fields<typeof EVENT_KEYS>;

export const contactPageUrl = (values: Partial<ContactFields>) => fieldsUrl(CONTACT_PAGE, CONTACT_KEYS, values);
export const eventPageUrl = (values: Partial<EventFields>) => fieldsUrl(EVENT_PAGE, EVENT_KEYS, values);
export const contactFromHash = (hash: string) => fieldsFromHash(CONTACT_KEYS, hash);
export const eventFromHash = (hash: string) => fieldsFromHash(EVENT_KEYS, hash);

export function contactFromUrl(url: string): ContactFields | null {
  return url.startsWith(CONTACT_PAGE) ? contactFromHash(url.slice(CONTACT_PAGE.length)) : null;
}

export function eventFromUrl(url: string): EventFields | null {
  return url.startsWith(EVENT_PAGE) ? eventFromHash(url.slice(EVENT_PAGE.length)) : null;
}

/**
 * The URI an iPhone understands: it has no "geo:" scheme and reads the SMS body after "&".
 * Other systems get it unchanged.
 */
export function appleUri(uri: string): string {
  const geo = /^geo:(-?[\d.]+),(-?[\d.]+)/i.exec(uri);
  if (geo) return `https://maps.apple.com/?ll=${geo[1]},${geo[2]}&q=${geo[1]},${geo[2]}`;
  return uri.replace(/^(sms:[^?]*)\?/i, '$1&');
}
