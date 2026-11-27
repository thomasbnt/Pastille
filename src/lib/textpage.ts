// "Texte à afficher": phones ignore a plain text tag, so the text travels in a link to a page of
// this app. It follows the "#", which the browser never sends to the server.

/** Always the production site: a tag written during development must work on any phone. */
export const TEXT_PAGE = 'https://pastille.thomasbnt.dev/t/#';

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
