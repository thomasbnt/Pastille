// Inventory, scan history and templates, kept on the device only.

import type { Description } from './ndef.ts';
import { CONTENT_TYPES, isContentType, type Content, type Values } from './payloads.ts';
import { exportPublicKey, fromBase64Url, parsePublicKey, type TrustedKey } from './signature.ts';

export type KeyValueStore = Pick<Storage, 'getItem' | 'setItem'>;

export interface InventoryEntry {
  serialNumber: string;
  name: string;
}

export interface HistoryEntry {
  date: string;
  serialNumber: string;
  records: Description[];
}

export interface Template extends Content {
  id: string;
  name: string;
}

export const HISTORY_LIMIT = 50;

export type ImportResult = { tags: number; templates: number } | 'invalid' | 'storage';

const KEYS = {
  inventory: 'effleure.inventory',
  history: 'effleure.history',
  templates: 'effleure.templates',
  settings: 'effleure.settings',
  trusted: 'effleure.trusted',
} as const;

const isObject = (input: unknown): input is Record<string, unknown> =>
  typeof input === 'object' && input !== null && !Array.isArray(input);

const isStringRecord = (input: unknown): input is Values =>
  isObject(input) && Object.values(input).every((item) => typeof item === 'string');

const isInventoryEntry = (input: unknown): input is InventoryEntry =>
  isObject(input) && typeof input.serialNumber === 'string' && typeof input.name === 'string';

const isDescription = (input: unknown): input is Description =>
  isObject(input) &&
  typeof input.title === 'string' &&
  Array.isArray(input.fields) &&
  input.fields.every((item) => isObject(item) && typeof item.label === 'string' && typeof item.value === 'string');

const isHistoryEntry = (input: unknown): input is HistoryEntry =>
  isObject(input) &&
  typeof input.date === 'string' &&
  typeof input.serialNumber === 'string' &&
  Array.isArray(input.records) &&
  input.records.every(isDescription);

const isTemplate = (input: unknown): input is Template =>
  isObject(input) &&
  typeof input.id === 'string' &&
  typeof input.name === 'string' &&
  isContentType(input.type) &&
  isStringRecord(input.values);

const isTrustedKey = (input: unknown): input is TrustedKey =>
  isObject(input) &&
  typeof input.id === 'string' &&
  typeof input.name === 'string' &&
  typeof input.publicKey === 'string';

/**
 * Trusted keys of a backup. Trusting a key is a security choice, so they are not part of
 * importData(): the caller asks first. Identifiers are computed again from each key.
 */
export async function backupKeys(text: string): Promise<TrustedKey[]> {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return [];
  }
  if (!isObject(data) || data.app !== 'effleure' || !Array.isArray(data.trusted)) return [];
  const keys = new Map<string, TrustedKey>();
  for (const item of data.trusted.filter(isTrustedKey)) {
    const name = item.name.trim();
    let parsed: Awaited<ReturnType<typeof parsePublicKey>> = null;
    try {
      parsed = await parsePublicKey(exportPublicKey(fromBase64Url(item.publicKey)));
    } catch {
      // Not a key: ignored.
    }
    if (parsed && name) keys.set(parsed.id, { ...parsed, name });
  }
  return [...keys.values()];
}

export function createLibrary(store: KeyValueStore) {
  /** Missing or corrupted data is treated as empty. */
  function load<T>(key: string, isValid: (input: unknown) => input is T): T[] {
    try {
      const parsed: unknown = JSON.parse(store.getItem(key) ?? '[]');
      return Array.isArray(parsed) ? parsed.filter(isValid) : [];
    } catch {
      return [];
    }
  }

  /** Returns false when the device refuses to store the data. */
  function save(key: string, items: unknown[]): boolean {
    try {
      store.setItem(key, JSON.stringify(items));
      return true;
    } catch {
      return false;
    }
  }

  const inventory = () => load(KEYS.inventory, isInventoryEntry);
  const history = () => load(KEYS.history, isHistoryEntry);
  const templates = () => load(KEYS.templates, isTemplate);
  /** Public keys of other signers. */
  const trustedKeys = () => load(KEYS.trusted, isTrustedKey);

  /** The history is recorded unless it was explicitly turned off. */
  function historyEnabled(): boolean {
    try {
      const settings: unknown = JSON.parse(store.getItem(KEYS.settings) ?? '{}');
      return !isObject(settings) || settings.history !== false;
    } catch {
      return true;
    }
  }

  const byName = (a: InventoryEntry, b: InventoryEntry) => a.name.localeCompare(b.name, 'fr');

  return {
    historyEnabled,

    setHistoryEnabled(enabled: boolean): boolean {
      try {
        store.setItem(KEYS.settings, JSON.stringify({ history: enabled }));
        return true;
      } catch {
        return false;
      }
    },

    /** Backup of the inventory, templates and trusted keys. The history is left out. */
    exportData(): string {
      const data = { inventory: inventory(), templates: templates(), trusted: trustedKeys() };
      return JSON.stringify({ app: 'effleure', version: 1, ...data }, null, 2);
    },

    /** Merges a backup: an imported tag or template replaces the one with the same serial number or name. */
    importData(text: string): ImportResult {
      let data: unknown;
      try {
        data = JSON.parse(text);
      } catch {
        return 'invalid';
      }
      if (!isObject(data) || data.app !== 'effleure' || data.version !== 1) return 'invalid';
      if (!Array.isArray(data.inventory) || !Array.isArray(data.templates)) return 'invalid';

      const newTags = new Map(
        data.inventory
          .filter(isInventoryEntry)
          .filter((entry) => entry.serialNumber && entry.name.trim())
          .map((entry) => [entry.serialNumber, entry]),
      );
      const newTemplates = [
        ...new Map(
          data.templates
            .filter(isTemplate)
            .filter((item) => item.name.trim())
            .map((item) => [item.name, item]),
        ).values(),
      ];
      const tags = [...inventory().filter((entry) => !newTags.has(entry.serialNumber)), ...newTags.values()];
      const kept = templates().filter(
        (item) => !newTemplates.some((other) => other.name === item.name || other.id === item.id),
      );
      const saved = save(KEYS.inventory, tags.sort(byName)) && save(KEYS.templates, [...kept, ...newTemplates]);
      return saved ? { tags: newTags.size, templates: newTemplates.length } : 'storage';
    },

    inventory,
    history,
    templates,
    trustedKeys,

    trustKey(key: TrustedKey): boolean {
      return save(KEYS.trusted, [...trustedKeys().filter((item) => item.id !== key.id), key]);
    },

    untrustKey(id: string): boolean {
      return save(
        KEYS.trusted,
        trustedKeys().filter((item) => item.id !== id),
      );
    },

    tagName(serialNumber: string): string {
      return inventory().find((entry) => entry.serialNumber === serialNumber)?.name ?? '';
    },

    /** An empty name removes the tag from the inventory. */
    setTagName(serialNumber: string, name: string): boolean {
      if (!serialNumber) return false;
      const entries = inventory().filter((entry) => entry.serialNumber !== serialNumber);
      if (name.trim()) entries.push({ serialNumber, name: name.trim() });
      entries.sort(byName);
      return save(KEYS.inventory, entries);
    },

    addHistory(entry: HistoryEntry): boolean {
      if (!historyEnabled()) return true;
      const records = entry.records.map((record) => ({
        title: record.title,
        // Secrets such as Wi-Fi passwords are never stored.
        fields: record.fields.filter((field) => !field.secret),
      }));
      return save(KEYS.history, [{ ...entry, records }, ...history()].slice(0, HISTORY_LIMIT));
    },

    clearHistory(): boolean {
      return save(KEYS.history, []);
    },

    /** A template with the same name is replaced. */
    saveTemplate(template: Template, includeSecrets: boolean): boolean {
      const values = { ...template.values };
      if (!includeSecrets) {
        for (const field of CONTENT_TYPES[template.type].fields) {
          if (field.secret) delete values[field.name];
        }
      }
      const others = templates().filter((item) => item.name !== template.name);
      return save(KEYS.templates, [...others, { ...template, values }]);
    },

    deleteTemplate(id: string): boolean {
      return save(
        KEYS.templates,
        templates().filter((item) => item.id !== id),
      );
    },
  };
}

export type Library = ReturnType<typeof createLibrary>;
