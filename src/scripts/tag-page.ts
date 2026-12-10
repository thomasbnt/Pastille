// Helpers shared by the pages opened by scanning a tag. Their content comes from outside: only
// ever inserted as text, and links only for the schemes that are safe to open.

import { safeHref, type Description } from '../lib/ndef.ts';
import { $, el } from './dom.ts';

/** iPadOS presents itself as a Mac: the touch screen tells them apart. */
export const isApple = (): boolean =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

/** Shows the fields, or the error when the link carries nothing usable. */
export function showDescription(description: Description | null, error: string): void {
  $('#tag-fields').replaceChildren(
    ...(description?.fields ?? []).flatMap((field) => {
      const href = field.href && safeHref(field.href);
      return [el('dt', {}, field.label), el('dd', {}, href ? el('a', { href }, field.value) : field.value)];
    }),
  );
  const message = $('#page-error');
  message.textContent = description ? '' : error;
  message.hidden = Boolean(description);
}

let fileUrl = '';

/**
 * Offers a file made on the device. An iPhone opens it in place, which shows "Add to contacts" or
 * "Add to calendar". Other browsers download it, then open it from the notification.
 */
export function offerFile(link: HTMLAnchorElement, content: string | null, type: string, name: string): void {
  if (fileUrl) URL.revokeObjectURL(fileUrl);
  fileUrl = content === null ? '' : URL.createObjectURL(new Blob([content], { type }));
  link.hidden = !fileUrl;
  link.href = fileUrl;
  if (isApple()) link.removeAttribute('download');
  else link.download = name;
}

/** File name without characters that file systems refuse. */
export const fileName = (base: string, extension: string): string =>
  `${base.replace(/[\\/:*?"<>|\s]+/g, ' ').trim().slice(0, 60) || 'pastille'}.${extension}`;
