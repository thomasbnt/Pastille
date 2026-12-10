// Pure NDEF helpers: no DOM, no browser-only API, so they can be tested with Node.

import { formatLocal } from './calendar.ts';
import { actionFromUrl, contactFromUrl, eventFromUrl, textFromUrl, type EventFields } from './tagpages.ts';

/** A record read from a tag, detached from the Web NFC objects. */
export interface RawRecord {
  recordType: string;
  mediaType?: string;
  id?: string;
  encoding?: string;
  lang?: string;
  data?: Uint8Array;
  /** Nested records (smart poster). */
  records?: RawRecord[];
}

/** A record ready to be written, structurally compatible with NDEFRecordInit. */
export interface WriteRecord {
  recordType: string;
  mediaType?: string;
  id?: string;
  lang?: string;
  data?: string | Uint8Array | { records: WriteRecord[] };
}

export interface DetailField {
  label: string;
  value: string;
  /** Hidden by default and never stored in the history. */
  secret?: boolean;
  /** Set only for schemes that are safe to open. */
  href?: string;
}

export interface Description {
  title: string;
  fields: DetailField[];
}

export const MIME_WIFI = 'application/vnd.wfa.wsc';
export const MIME_BLUETOOTH = 'application/vnd.bluetooth.ep.oob';
export const RECORD_ANDROID_APP = 'android.com:pkg';

const ACTION_TITLES: Record<string, string> = {
  tel: 'Appel téléphonique',
  mailto: 'E-mail',
  sms: 'SMS',
  geo: 'Position GPS',
};

const SAFE_SCHEMES = new Set(['http:', 'https:', 'mailto:', 'tel:']);
const HEX_PREVIEW_BYTES = 256;

export function safeHref(value: string): string | undefined {
  try {
    return SAFE_SCHEMES.has(new URL(value).protocol) ? value : undefined;
  } catch {
    return undefined;
  }
}

export function toHex(bytes: Uint8Array, separator = ' '): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join(separator);
}

export function decodeText(data: Uint8Array | undefined, encoding = 'utf-8'): string {
  if (!data) return '';
  let label = encoding.toLowerCase();
  if (label === 'utf-16') {
    // NDEF text without a byte order mark is big endian.
    label = data[0] === 0xff && data[1] === 0xfe ? 'utf-16le' : 'utf-16be';
  }
  return new TextDecoder(label).decode(data);
}

/** Converts a record read from a tag into something that can be written to another tag. */
export function toWriteRecord(raw: RawRecord): WriteRecord {
  const base: WriteRecord = { recordType: raw.recordType };
  if (raw.id) base.id = raw.id;

  switch (raw.recordType) {
    case 'empty':
      return { recordType: 'empty' };
    case 'text':
      return { ...base, data: decodeText(raw.data, raw.encoding), ...(raw.lang ? { lang: raw.lang } : {}) };
    case 'url':
    case 'absolute-url':
      return { ...base, data: decodeText(raw.data) };
    case 'smart-poster':
      return { ...base, data: { records: (raw.records ?? []).map(toWriteRecord) } };
    case 'mime':
      return {
        ...base,
        mediaType: raw.mediaType || 'application/octet-stream',
        data: raw.data ?? new Uint8Array(),
      };
    default:
      // unknown, external and local records are copied byte for byte.
      return { ...base, data: raw.data ?? new Uint8Array() };
  }
}

function canonical(record: WriteRecord): unknown {
  const { data } = record;
  let content: unknown = '';
  if (typeof data === 'string') {
    content = ['text', data];
  } else if (data instanceof Uint8Array) {
    content = ['bytes', toHex(data, '')];
  } else if (data) {
    content = ['records', data.records.map(canonical)];
  }
  // The language tag is ignored: the browser fills it in when it is not provided.
  return [record.recordType, record.mediaType?.toLowerCase() ?? '', content];
}

/** Stable representation of a content, identical before writing and after reading. */
export function contentFingerprint(records: WriteRecord[]): string {
  // An erased tag may be reported with an empty record or with no record at all.
  return JSON.stringify(records.filter((record) => record.recordType !== 'empty').map(canonical));
}

export function sameRecords(written: WriteRecord[], read: RawRecord[]): boolean {
  return contentFingerprint(written) === contentFingerprint(read.map(toWriteRecord));
}

// --- Binary and text format decoders ---

export interface WifiCredential {
  ssid: string;
  password: string;
  open: boolean;
}

const WSC_CREDENTIAL = 0x100e;
const WSC_SSID = 0x1045;
const WSC_NETWORK_KEY = 0x1027;
const WSC_AUTH_TYPE = 0x1003;
const WSC_AUTH_OPEN = 0x0001;

function readTlv(bytes: Uint8Array): Map<number, Uint8Array> {
  const attributes = new Map<number, Uint8Array>();
  let offset = 0;
  while (offset + 4 <= bytes.length) {
    const type = (bytes[offset]! << 8) | bytes[offset + 1]!;
    const length = (bytes[offset + 2]! << 8) | bytes[offset + 3]!;
    const end = offset + 4 + length;
    if (end > bytes.length) break;
    attributes.set(type, bytes.subarray(offset + 4, end));
    offset = end;
  }
  return attributes;
}

export function decodeWifi(bytes: Uint8Array): WifiCredential | null {
  const credential = readTlv(bytes).get(WSC_CREDENTIAL);
  if (!credential) return null;
  const attributes = readTlv(credential);
  const ssid = attributes.get(WSC_SSID);
  if (!ssid) return null;
  const auth = attributes.get(WSC_AUTH_TYPE);
  return {
    ssid: decodeText(ssid),
    password: decodeText(attributes.get(WSC_NETWORK_KEY)),
    open: auth !== undefined && ((auth[0]! << 8) | auth[1]!) === WSC_AUTH_OPEN,
  };
}

export interface BluetoothDevice {
  mac: string;
  name: string;
}

export function decodeBluetooth(bytes: Uint8Array): BluetoothDevice | null {
  if (bytes.length < 8) return null;
  const mac = toHex(bytes.slice(2, 8).reverse(), ':').toUpperCase();
  let name = '';
  let offset = 8;
  while (offset < bytes.length) {
    const length = bytes[offset]!;
    if (length === 0 || offset + 1 + length > bytes.length) break;
    const type = bytes[offset + 1];
    // 0x09: complete local name, 0x08: shortened local name.
    if (type === 0x09 || (type === 0x08 && !name)) {
      name = decodeText(bytes.subarray(offset + 2, offset + 1 + length));
    }
    offset += 1 + length;
  }
  return { mac, name };
}

export interface Contact {
  name: string;
  phone: string;
  email: string;
  org: string;
  url: string;
}

export function decodeVcard(text: string): Contact {
  const contact: Contact = { name: '', phone: '', email: '', org: '', url: '' };
  const keys: Record<string, keyof Contact> = { FN: 'name', TEL: 'phone', EMAIL: 'email', ORG: 'org', URL: 'url' };
  // Long lines are folded with a leading space or tab.
  for (const line of text.replace(/\r?\n[ \t]/g, '').split(/\r?\n/)) {
    const colon = line.indexOf(':');
    if (colon < 0) continue;
    const property = line.slice(0, colon).split(';')[0]!.toUpperCase();
    const key = keys[property];
    if (!key || contact[key]) continue;
    contact[key] = line
      .slice(colon + 1)
      .replace(/\\([\\;,nN])/g, (_, char: string) => (char === 'n' || char === 'N' ? '\n' : char));
  }
  return contact;
}

// --- Human readable description ---

function field(label: string, value: string, extra: Partial<DetailField> = {}): DetailField {
  return { label, value, ...extra };
}

function linkField(label: string, value: string): DetailField {
  const href = safeHref(value);
  return href ? field(label, value, { href }) : field(label, value);
}

const present = (fields: (DetailField | '')[]) => fields.filter((item): item is DetailField => Boolean(item));

export function describeContact(contact: Contact): Description {
  return {
    title: 'Contact',
    fields: present([
      contact.name && field('Nom', contact.name),
      contact.phone && linkField('Téléphone', `tel:${contact.phone.replace(/\s/g, '')}`),
      contact.email && linkField('E-mail', `mailto:${contact.email}`),
      contact.org && field('Organisation', contact.org),
      contact.url && linkField('Site web', contact.url),
    ]),
  };
}

export function describeEvent(event: EventFields): Description {
  return {
    title: 'Événement',
    fields: present([
      field('Titre', event.title),
      field('Début', formatLocal(event.start)),
      event.end && field('Fin', formatLocal(event.end)),
      event.location && field('Lieu', event.location),
      event.notes && field('Notes', event.notes),
    ]),
  };
}

function hexDescription(title: string, raw: RawRecord): Description {
  const data = raw.data ?? new Uint8Array();
  const preview = toHex(data.subarray(0, HEX_PREVIEW_BYTES));
  return {
    title,
    fields: [
      field('Taille', `${data.length} octets`),
      field('Contenu (hexadécimal)', data.length > HEX_PREVIEW_BYTES ? `${preview} …` : preview),
    ],
  };
}

function describeMime(raw: RawRecord): Description {
  const mediaType = (raw.mediaType ?? '').toLowerCase();
  const data = raw.data ?? new Uint8Array();

  if (mediaType === MIME_WIFI) {
    const wifi = decodeWifi(data);
    if (wifi) {
      return {
        title: 'Wi-Fi',
        fields: [
          field('Réseau', wifi.ssid),
          field('Sécurité', wifi.open ? 'Ouvert' : 'Protégé par mot de passe'),
          ...(wifi.password ? [field('Mot de passe', wifi.password, { secret: true })] : []),
        ],
      };
    }
  }
  if (mediaType === MIME_BLUETOOTH) {
    const device = decodeBluetooth(data);
    if (device) {
      return {
        title: 'Bluetooth',
        fields: [field('Nom', device.name || 'Non renseigné'), field('Adresse MAC', device.mac)],
      };
    }
  }
  if (mediaType === 'text/vcard' || mediaType === 'text/x-vcard') {
    return describeContact(decodeVcard(decodeText(data)));
  }
  if (mediaType.startsWith('text/') || mediaType.includes('json')) {
    let text = decodeText(data);
    if (mediaType.includes('json')) {
      try {
        text = JSON.stringify(JSON.parse(text), null, 2);
      } catch {
        // Invalid JSON is shown as is.
      }
    }
    return { title: mediaType, fields: [field('Contenu', text)] };
  }
  return hexDescription(mediaType || 'Donnée binaire', raw);
}

export function describeRecord(raw: RawRecord): Description {
  switch (raw.recordType) {
    case 'empty':
      return { title: 'Vide', fields: [] };
    case 'text':
      return { title: 'Texte brut', fields: [field('Texte', decodeText(raw.data, raw.encoding))] };
    case 'url':
    case 'absolute-url': {
      const url = decodeText(raw.data);
      const text = textFromUrl(url);
      if (text !== null) return { title: 'Texte', fields: [field('Texte', text)] };
      const contact = contactFromUrl(url);
      if (contact) return describeContact(contact);
      const event = eventFromUrl(url);
      if (event) return describeEvent(event);
      // Older tags hold the "tel:" link itself instead of the link to the action page.
      const target = actionFromUrl(url) ?? url;
      const title = ACTION_TITLES[target.slice(0, target.indexOf(':')).toLowerCase()] ?? 'Lien';
      return { title, fields: [linkField('Adresse', target)] };
    }
    case 'mime':
      return describeMime(raw);
    case 'smart-poster':
      return {
        title: 'Smart poster',
        fields: (raw.records ?? []).flatMap((record) => describeRecord(record).fields),
      };
    case RECORD_ANDROID_APP:
      return { title: 'Application Android', fields: [field('Paquet', decodeText(raw.data))] };
    default:
      return hexDescription(raw.recordType, raw);
  }
}

/** Content of a tag as plain text, without secrets. */
export function plainText(records: Description[]): string {
  return records
    .map((record) => {
      const fields = record.fields.filter((item) => !item.secret);
      return fields.length === 1
        ? fields[0]!.value
        : fields.map((item) => `${item.label} : ${item.value}`).join('\n');
    })
    .filter(Boolean)
    .join('\n\n');
}
