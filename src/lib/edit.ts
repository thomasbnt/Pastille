// Turns the records of a scanned tag back into form contents, to edit them.

import { decodeBluetooth, decodeText, decodeVcard, decodeWifi, MIME_BLUETOOTH, MIME_WIFI } from './ndef.ts';
import { RECORD_ANDROID_APP, sameRecords, type RawRecord } from './ndef.ts';
import { buildRecord, validate, type Content, type Values } from './payloads.ts';
import { actionFromUrl, contactFromUrl, eventFromUrl, textFromUrl } from './tagpages.ts';

export interface Editable {
  contents: Content[];
  /** Writing the form back would not give exactly the same tag. */
  lossy: boolean;
}

/** Parameters of a "mailto:" or "sms:" link. A "+" stays a "+". */
function parameters(query: string): Values {
  const values: Values = {};
  for (const part of query.split('&')) {
    const [name, ...rest] = part.split('=');
    if (name) values[name] = decodeURIComponent(rest.join('='));
  }
  return values;
}

function fromLink(url: string): Content | null {
  const text = textFromUrl(url);
  if (text !== null) return { type: 'page', values: { text } };
  const contact = contactFromUrl(url);
  if (contact) return { type: 'contact', values: { ...contact } };
  const event = eventFromUrl(url);
  if (event) return { type: 'event', values: { ...event } };
  const match = /^(tel|mailto|sms|geo):([^?]*)(?:\?(.*))?$/.exec(actionFromUrl(url) ?? url);
  if (!match) return null;
  const [, scheme, target = '', query = ''] = match;
  try {
    const { subject = '', body = '' } = parameters(query);
    if (scheme === 'tel') return { type: 'tel', values: { number: decodeURIComponent(target) } };
    if (scheme === 'sms') return { type: 'sms', values: { number: decodeURIComponent(target), body } };
    if (scheme === 'mailto') return { type: 'email', values: { address: target, subject, body } };
    const [latitude = '', longitude = ''] = target.split(',');
    return { type: 'geo', values: { latitude, longitude } };
  } catch {
    return null;
  }
}

function fromMime(mediaType: string, data: Uint8Array): Content | null {
  if (mediaType === MIME_WIFI) {
    const wifi = decodeWifi(data);
    if (!wifi) return null;
    const { ssid, password, open } = wifi;
    return { type: 'wifi', values: { ssid, password, security: open ? 'open' : 'wpa2' } };
  }
  if (mediaType === MIME_BLUETOOTH) {
    const device = decodeBluetooth(data);
    return device && { type: 'bluetooth', values: { ...device } };
  }
  if (mediaType === 'text/vcard' || mediaType === 'text/x-vcard') {
    return { type: 'contact', values: { ...decodeVcard(decodeText(data)) } };
  }
  if (mediaType.startsWith('text/') || mediaType.includes('json')) {
    return { type: 'custom', values: { mediaType, data: decodeText(data) } };
  }
  return null;
}

function fromRecord(record: RawRecord): Content | null {
  switch (record.recordType) {
    case 'text':
      return { type: 'text', values: { text: decodeText(record.data, record.encoding) } };
    case 'url':
    case 'absolute-url': {
      const url = decodeText(record.data);
      const link: Content = { type: 'url', values: { url } };
      const specific = fromLink(url);
      // A link the specific form cannot reproduce stays a plain link.
      // An older tag holding the "tel:" link itself is upgraded when written back.
      const unwrap = (link: string) => actionFromUrl(link) ?? link;
      const built = specific && !Object.keys(validate(specific)).length && buildRecord(specific).data;
      const exact = typeof built === 'string' && unwrap(built) === unwrap(url);
      return exact ? specific : link;
    }
    case 'mime':
      return fromMime((record.mediaType ?? '').toLowerCase(), record.data ?? new Uint8Array());
    case RECORD_ANDROID_APP:
      return { type: 'app', values: { packageName: decodeText(record.data) } };
    default:
      return null;
  }
}

/** Null when a record has no equivalent in the form: such a tag can only be copied. */
export function editableContents(records: RawRecord[]): Editable | null {
  const filled = records.filter((record) => record.recordType !== 'empty');
  const contents: Content[] = [];
  for (const record of filled) {
    const content = fromRecord(record);
    if (!content || Object.keys(validate(content)).length) return null;
    contents.push(content);
  }
  if (!contents.length) return null;
  return { contents, lossy: !sameRecords(contents.map(buildRecord), filled) };
}
