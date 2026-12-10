// Content types offered in the form: field definitions, validation and encoding.

import { MIME_BLUETOOTH, MIME_WIFI, RECORD_ANDROID_APP, type WriteRecord } from './ndef.ts';
import { isLocalDate, type CalendarEvent } from './calendar.ts';
import { actionPageUrl, contactPageUrl, eventPageUrl, textPageUrl } from './tagpages.ts';

export type ContentType =
  | 'page'
  | 'text'
  | 'url'
  | 'tel'
  | 'email'
  | 'sms'
  | 'geo'
  | 'wifi'
  | 'bluetooth'
  | 'contact'
  | 'event'
  | 'app'
  | 'custom';

export type Values = Record<string, string>;

export interface Content {
  type: ContentType;
  values: Values;
}

export interface FieldDefinition {
  name: string;
  label: string;
  control?: 'input' | 'textarea' | 'select';
  inputType?: 'text' | 'url' | 'tel' | 'email' | 'password' | 'datetime-local';
  inputMode?: 'decimal';
  required?: boolean;
  hint?: string;
  options?: { value: string; label: string }[];
  /** Identifiers and codes: no autocorrect or automatic capitals. */
  raw?: boolean;
  secret?: boolean;
}

export interface TypeDefinition {
  label: string;
  fields: FieldDefinition[];
  warning?: string;
}

export const CONTENT_TYPES: Record<ContentType, TypeDefinition> = {
  page: {
    label: 'Texte',
    fields: [
      {
        name: 'text',
        label: 'Texte',
        control: 'textarea',
        required: true,
        hint: 'Le scan ouvre pastille.thomasbnt.dev, qui affiche ce texte. Toute personne qui scanne le tag peut le lire.',
      },
    ],
  },
  text: {
    label: 'Texte brut (sans affichage)',
    fields: [
      {
        name: 'text',
        label: 'Texte',
        control: 'textarea',
        required: true,
        hint: 'Application fermée, le scan n’affiche rien, sur Android comme sur iPhone. Utile pour une application qui lit le tag. Pour un affichage au scan, choisis « Texte ».',
      },
    ],
  },
  url: {
    label: 'Lien (URL)',
    fields: [
      { name: 'url', label: 'Adresse', inputType: 'url', required: true, raw: true, hint: 'https:// ajouté si absent.' },
    ],
  },
  tel: {
    label: 'Appel téléphonique',
    fields: [{ name: 'number', label: 'Numéro', inputType: 'tel', required: true, hint: 'Le scan ouvre pastille.thomasbnt.dev, qui lance l’appli Téléphone.' }],
  },
  email: {
    label: 'E-mail',
    fields: [
      {
        name: 'address',
        label: 'Destinataire',
        inputType: 'email',
        required: true,
        raw: true,
        hint: 'Le scan ouvre pastille.thomasbnt.dev, qui lance la messagerie.',
      },
      { name: 'subject', label: 'Objet' },
      { name: 'body', label: 'Message', control: 'textarea' },
    ],
  },
  sms: {
    label: 'SMS',
    fields: [
      { name: 'number', label: 'Numéro', inputType: 'tel', required: true, hint: 'Le scan ouvre pastille.thomasbnt.dev, qui lance l’appli Messages.' },
      { name: 'body', label: 'Message', control: 'textarea' },
    ],
  },
  geo: {
    label: 'Position GPS',
    fields: [
      { name: 'latitude', label: 'Latitude', inputMode: 'decimal', required: true, raw: true, hint: 'Entre -90 et 90. Le scan ouvre pastille.thomasbnt.dev, qui lance l’appli de cartes.' },
      { name: 'longitude', label: 'Longitude', inputMode: 'decimal', required: true, raw: true, hint: 'Entre -180 et 180.' },
    ],
  },
  wifi: {
    label: 'Wi-Fi',
    warning: 'Le mot de passe est stocké en clair : toute personne qui scanne le tag peut le lire. Sans effet sur iPhone.',
    fields: [
      { name: 'ssid', label: 'Nom du réseau (SSID)', required: true, raw: true },
      {
        name: 'security',
        label: 'Sécurité',
        control: 'select',
        options: [
          { value: 'wpa2', label: 'WPA2 (mot de passe)' },
          { value: 'open', label: 'Réseau ouvert' },
        ],
      },
      {
        name: 'password',
        label: 'Mot de passe',
        inputType: 'password',
        raw: true,
        secret: true,
        hint: '8 à 63 caractères. Laisser vide pour un réseau ouvert.',
      },
    ],
  },
  bluetooth: {
    label: 'Bluetooth',
    warning: 'Appairage en Bluetooth classique. Le résultat dépend du téléphone et de l’appareil. Sans effet sur iPhone.',
    fields: [
      { name: 'mac', label: 'Adresse MAC', required: true, raw: true, hint: 'Format AA:BB:CC:DD:EE:FF.' },
      { name: 'name', label: 'Nom de l’appareil' },
    ],
  },
  contact: {
    label: 'Contact',
    fields: [
      {
        name: 'name',
        label: 'Nom complet',
        required: true,
        hint: 'Le scan ouvre pastille.thomasbnt.dev, qui propose d’ajouter la fiche aux contacts.',
      },
      { name: 'phone', label: 'Téléphone', inputType: 'tel' },
      { name: 'email', label: 'E-mail', inputType: 'email', raw: true },
      { name: 'org', label: 'Organisation' },
      { name: 'url', label: 'Site web', inputType: 'url', raw: true },
    ],
  },
  event: {
    label: 'Événement d’agenda',
    fields: [
      {
        name: 'title',
        label: 'Titre',
        required: true,
        hint: 'Le scan ouvre pastille.thomasbnt.dev, qui propose d’ajouter l’événement à l’agenda.',
      },
      { name: 'start', label: 'Début', inputType: 'datetime-local', required: true },
      { name: 'end', label: 'Fin', inputType: 'datetime-local', hint: 'Laisser vide pour une durée d’une heure.' },
      { name: 'location', label: 'Lieu' },
      { name: 'notes', label: 'Notes', control: 'textarea' },
    ],
  },
  app: {
    label: 'Application Android',
    warning: 'Android seulement : sans effet sur iPhone.',
    fields: [
      { name: 'packageName', label: 'Nom du paquet', required: true, raw: true, hint: 'Exemple : org.mozilla.firefox' },
    ],
  },
  custom: {
    label: 'Personnalisé (MIME)',
    warning: 'Seule une application qui connaît ce type le lit : le scan n’ouvre rien, sur Android comme sur iPhone.',
    fields: [
      { name: 'mediaType', label: 'Type MIME', required: true, raw: true, hint: 'Exemple : application/json' },
      { name: 'data', label: 'Contenu', control: 'textarea', required: true, raw: true },
    ],
  },
};

export function isContentType(value: unknown): value is ContentType {
  return typeof value === 'string' && Object.hasOwn(CONTENT_TYPES, value);
}

// --- Normalization ---

const encoder = new TextEncoder();
const byteLength = (value: string) => encoder.encode(value).length;

export function normalizeUrl(value: string): string {
  const trimmed = value.trim();
  // "example.com:8080/path" is a host with a port, not a scheme.
  const hasScheme = /^[a-z][a-z0-9+.-]*:(?!\d+(\/|$))/i.test(trimmed);
  return hasScheme ? trimmed : `https://${trimmed}`;
}

const normalizePhone = (value: string) => value.replace(/[\s.()-]/g, '');
const normalizeCoordinate = (value: string) => value.trim().replace(',', '.');
const normalizeMac = (value: string) => value.trim().replace(/-/g, ':').toUpperCase();

function value(values: Values, name: string): string {
  return values[name] ?? '';
}

// --- Validation ---

const EMAIL = /^[^\s@?&#]+@[^\s@?&#]+\.[^\s@?&#]+$/;
const PHONE = /^\+?[\d*#]{2,20}$/;

/** Returns one message per invalid field. An empty object means the content is valid. */
export function validate({ type, values }: Content): Values {
  const errors: Values = {};
  for (const definition of CONTENT_TYPES[type].fields) {
    if (definition.required && !value(values, definition.name).trim()) {
      errors[definition.name] = `Champ requis : ${definition.label.toLowerCase()}.`;
    }
  }
  const check = (name: string, valid: (input: string) => boolean, message: string) => {
    const input = value(values, name);
    if (!errors[name] && input.trim() && !valid(input)) errors[name] = message;
  };
  const checkRange = (name: string, limit: number) =>
    check(
      name,
      (input) => {
        const text = normalizeCoordinate(input);
        return /^-?\d+(\.\d+)?$/.test(text) && Math.abs(Number(text)) <= limit;
      },
      `Saisir un nombre entre -${limit} et ${limit}.`,
    );
  const checkUrl = (name: string) =>
    check(
      name,
      (input) => {
        const url = normalizeUrl(input);
        return !/\s/.test(url) && !/^(javascript|data):/i.test(url) && URL.canParse(url);
      },
      'Adresse invalide. Exemple : https://exemple.fr',
    );
  const checkPhone = (name: string) =>
    check(name, (input) => PHONE.test(normalizePhone(input)), 'Numéro invalide. Exemple : +33 6 12 34 56 78');
  const checkEmail = (name: string) =>
    check(name, (input) => EMAIL.test(input.trim()), 'Adresse invalide. Exemple : nom@exemple.fr');

  switch (type) {
    case 'url':
      checkUrl('url');
      break;
    case 'tel':
    case 'sms':
      checkPhone('number');
      break;
    case 'email':
      checkEmail('address');
      break;
    case 'geo':
      checkRange('latitude', 90);
      checkRange('longitude', 180);
      break;
    case 'wifi': {
      check('ssid', (input) => byteLength(input) <= 32, 'Nom de réseau trop long (32 octets maximum).');
      if (value(values, 'security') !== 'open') {
        const password = value(values, 'password');
        const valid = /^[0-9a-f]{64}$/i.test(password) || (byteLength(password) >= 8 && byteLength(password) <= 63);
        if (!valid) errors.password = 'Le mot de passe WPA2 doit contenir 8 à 63 caractères.';
      }
      break;
    }
    case 'bluetooth':
      check(
        'mac',
        (input) => /^([0-9A-F]{2}:){5}[0-9A-F]{2}$/.test(normalizeMac(input)),
        'Adresse MAC invalide. Format : AA:BB:CC:DD:EE:FF',
      );
      check('name', (input) => byteLength(input) <= 248, 'Nom trop long (248 octets maximum).');
      break;
    case 'contact':
      checkPhone('phone');
      checkEmail('email');
      checkUrl('url');
      break;
    case 'event': {
      const local = 'Date invalide.';
      check('start', isLocalDate, local);
      check('end', isLocalDate, local);
      const end = value(values, 'end').trim();
      if (!errors.start && !errors.end && end && end <= value(values, 'start').trim()) {
        errors.end = 'La fin doit venir après le début.';
      }
      break;
    }
    case 'app':
      check(
        'packageName',
        (input) => /^[a-z]\w*(\.[a-z]\w*)+$/i.test(input.trim()),
        'Nom de paquet invalide. Exemple : org.mozilla.firefox',
      );
      break;
    case 'custom':
      check(
        'mediaType',
        (input) => /^[\w.+-]+\/[\w.+-]+$/.test(input.trim()),
        'Type MIME invalide. Exemple : text/plain',
      );
      if (value(values, 'mediaType').includes('json')) {
        check(
          'data',
          (input) => {
            try {
              JSON.parse(input);
              return true;
            } catch {
              return false;
            }
          },
          'JSON invalide.',
        );
      }
      break;
  }
  return errors;
}

// --- Encoders ---

function concat(...parts: Uint8Array[]): Uint8Array {
  const result = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.length;
  }
  return result;
}

const uint16 = (number: number) => new Uint8Array([number >> 8, number & 0xff]);
const tlv = (type: number, data: Uint8Array) => concat(uint16(type), uint16(data.length), data);

/** Wi-Fi Simple Configuration credential, as read by the Android NFC service. */
export function encodeWifi(ssid: string, password: string, open: boolean): Uint8Array {
  return tlv(
    0x100e, // Credential
    concat(
      tlv(0x1026, new Uint8Array([1])), // Network index
      tlv(0x1045, encoder.encode(ssid)),
      tlv(0x1003, uint16(open ? 0x0001 : 0x0020)), // Authentication: open or WPA2 personal
      tlv(0x100f, uint16(open ? 0x0001 : 0x0008)), // Encryption: none or AES
      tlv(0x1027, encoder.encode(open ? '' : password)),
      tlv(0x1020, new Uint8Array(6).fill(0xff)), // MAC address: any
    ),
  );
}

/** Bluetooth out-of-band data: total length, reversed address, then the device name. */
export function encodeBluetooth(mac: string, name: string): Uint8Array {
  const address = new Uint8Array(normalizeMac(mac).split(':').map((part) => parseInt(part, 16))).reverse();
  const encodedName = encoder.encode(name);
  const nameBlock = encodedName.length
    ? concat(new Uint8Array([encodedName.length + 1, 0x09]), encodedName)
    : new Uint8Array();
  const length = 2 + address.length + nameBlock.length;
  return concat(new Uint8Array([length & 0xff, length >> 8]), address, nameBlock);
}

/** Contact fields as written in the vCard: phone and site normalized. */
function contactValues(values: Values): Values {
  const phone = value(values, 'phone').trim();
  const url = value(values, 'url').trim();
  return {
    name: value(values, 'name'),
    phone: phone && normalizePhone(phone),
    email: value(values, 'email'),
    org: value(values, 'org'),
    url: url && normalizeUrl(url),
  };
}

export function eventOf(values: Values): CalendarEvent {
  const [title, start, end, location, notes] = ['title', 'start', 'end', 'location', 'notes'].map((name) =>
    value(values, name),
  ) as [string, string, string, string, string];
  return { title, start, end, location, notes };
}

const escapeVcard = (input: string) => input.replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n');

export function encodeVcard(values: Values): string {
  const name = escapeVcard(value(values, 'name').trim());
  const lines = ['BEGIN:VCARD', 'VERSION:3.0', `N:;${name};;;`, `FN:${name}`];
  // A contact page can be opened by any link: a line break must not slip in another property.
  const single = (name: string) => value(values, name).replace(/[\u0000-\u001f\u007f]/g, '').trim();
  const org = value(values, 'org').trim();
  const phone = single('phone');
  const email = single('email');
  const url = single('url') && normalizeUrl(single('url'));
  if (org) lines.push(`ORG:${escapeVcard(org)}`);
  if (phone) lines.push(`TEL;TYPE=CELL:${normalizePhone(phone)}`);
  if (email) lines.push(`EMAIL:${email}`);
  if (/^https?:\/\//i.test(url)) lines.push(`URL:${url}`);
  lines.push('END:VCARD');
  return `${lines.join('\r\n')}\r\n`;
}

/** URI of the content types stored as a plain URL record. */
function toUri({ type, values }: Content): string {
  switch (type) {
    case 'page':
      return textPageUrl(value(values, 'text'));
    case 'tel':
      return `tel:${normalizePhone(value(values, 'number')).replace(/#/g, '%23')}`;
    case 'email': {
      const query = ['subject', 'body']
        .filter((name) => value(values, name))
        .map((name) => `${name}=${encodeURIComponent(value(values, name))}`)
        .join('&');
      return `mailto:${value(values, 'address').trim()}${query ? `?${query}` : ''}`;
    }
    case 'sms': {
      const number = normalizePhone(value(values, 'number')).replace(/#/g, '%23');
      const body = value(values, 'body');
      return `sms:${number}${body ? `?body=${encodeURIComponent(body)}` : ''}`;
    }
    case 'geo':
      return `geo:${normalizeCoordinate(value(values, 'latitude'))},${normalizeCoordinate(value(values, 'longitude'))}`;
    default:
      return normalizeUrl(value(values, 'url'));
  }
}

/** Builds the record to write. Call validate() first. */
export function buildRecord(content: Content): WriteRecord {
  const { type, values } = content;
  switch (type) {
    case 'text':
      return { recordType: 'text', lang: 'fr', data: value(values, 'text') };
    case 'page':
    case 'url':
      return { recordType: 'url', data: toUri(content) };
    // Android opens nothing for these links on a tag: a page of the app opens them instead.
    case 'tel':
    case 'email':
    case 'sms':
    case 'geo':
      return { recordType: 'url', data: actionPageUrl(toUri(content)) };
    case 'wifi':
      return {
        recordType: 'mime',
        mediaType: MIME_WIFI,
        data: encodeWifi(value(values, 'ssid'), value(values, 'password'), value(values, 'security') === 'open'),
      };
    case 'bluetooth':
      return {
        recordType: 'mime',
        mediaType: MIME_BLUETOOTH,
        data: encodeBluetooth(value(values, 'mac'), value(values, 'name').trim()),
      };
    // A vCard on a tag is ignored by iPhones and by many Android phones: a page offers the file.
    case 'contact':
      return { recordType: 'url', data: contactPageUrl(contactValues(values)) };
    case 'event':
      return { recordType: 'url', data: eventPageUrl(eventOf(values)) };
    case 'app':
      return { recordType: RECORD_ANDROID_APP, data: encoder.encode(value(values, 'packageName').trim()) };
    case 'custom':
      return {
        recordType: 'mime',
        mediaType: value(values, 'mediaType').trim().toLowerCase(),
        data: encoder.encode(value(values, 'data')),
      };
  }
}

// --- Size estimation ---

// Prefixes that the URI record type stores as a single byte, longest first.
const URI_PREFIXES = ['https://www.', 'http://www.', 'https://', 'http://', 'mailto:', 'tel:'];

function recordSize(record: WriteRecord): number {
  const { recordType, data } = record;
  if (recordType === 'empty') return 3;

  let typeLength: number;
  if (recordType === 'text' || recordType === 'url' || recordType === 'absolute-url') typeLength = 1;
  else if (recordType === 'mime') typeLength = byteLength(record.mediaType ?? '');
  else if (recordType === 'smart-poster') typeLength = 2;
  else if (recordType === 'unknown') typeLength = 0;
  else typeLength = byteLength(recordType.replace(/^:/, ''));

  let payload = 0;
  if (typeof data === 'string') {
    if (recordType === 'text') payload = 1 + byteLength(record.lang ?? 'fr') + byteLength(data);
    else if (recordType === 'url') {
      const prefix = URI_PREFIXES.find((candidate) => data.startsWith(candidate)) ?? '';
      payload = 1 + byteLength(data.slice(prefix.length));
    } else {
      // An absolute URL is stored in the type field.
      typeLength = byteLength(data);
    }
  } else if (data instanceof Uint8Array) {
    payload = data.length;
  } else if (data) {
    payload = data.records.reduce((total, nested) => total + recordSize(nested), 0);
  }

  const id = record.id ? 1 + byteLength(record.id) : 0;
  return 2 + (payload > 255 ? 4 : 1) + id + typeLength + payload;
}

/** Bytes used in the tag memory: the NDEF message and its envelope. */
export function estimateSize(records: WriteRecord[]): number {
  const message = records.reduce((total, record) => total + recordSize(record), 0);
  return message + (message > 254 ? 4 : 2) + 1;
}

export const TAG_CAPACITIES = [
  { name: 'NTAG213', bytes: 144 },
  { name: 'NTAG215', bytes: 504 },
  { name: 'NTAG216', bytes: 888 },
];

export function describeSize(records: WriteRecord[]): string {
  const size = estimateSize(records);
  const fitting = TAG_CAPACITIES.find((tag) => size <= tag.bytes);
  return fitting
    ? `Environ ${size} octets (${fitting.name} ou plus grand).`
    : `Environ ${size} octets : trop grand pour un NTAG216.`;
}

// --- QR code ---

const escapeWifiQr = (input: string) => input.replace(/[\\;,:"]/g, '\\$&');

/** Text to put in a QR code, or null when there is no standard QR equivalent. */
export function qrText(content: Content): string | null {
  const { type, values } = content;
  switch (type) {
    case 'text':
      return value(values, 'text');
    case 'page':
    case 'url':
    case 'tel':
    case 'email':
    case 'geo':
      return toUri(content);
    case 'sms':
      return `SMSTO:${normalizePhone(value(values, 'number'))}:${value(values, 'body')}`;
    case 'wifi': {
      const ssid = escapeWifiQr(value(values, 'ssid'));
      return value(values, 'security') === 'open'
        ? `WIFI:T:nopass;S:${ssid};;`
        : `WIFI:T:WPA;S:${ssid};P:${escapeWifiQr(value(values, 'password'))};;`;
    }
    case 'contact':
      return encodeVcard(values);
    case 'event':
      return eventPageUrl(eventOf(values));
    default:
      return null;
  }
}

// --- Sharing from another app ---

/** Query parameters declared by share_target in the web app manifest. */
export const SHARE_PARAMETERS = ['title', 'text', 'url'];

export function contentFromShare(parameters: URLSearchParams): Content | null {
  const [title, text, url] = SHARE_PARAMETERS.map((name) => parameters.get(name)?.trim() ?? '');
  if (url) return { type: 'url', values: { url } };
  // Android apps usually put the shared link in "text".
  if (text && /^https?:\/\/\S+$/i.test(text)) return { type: 'url', values: { url: text } };
  const shared = text || title;
  return shared ? { type: 'page', values: { text: shared } } : null;
}
