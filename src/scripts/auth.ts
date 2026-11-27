// Identification before a change: password, one-time code or passkey. No limit on attempts.

import {
  hasProtection,
  parseProtection,
  verifyPassword,
  verifyTotp,
  type PasskeyRecord,
  type Protection,
} from '../lib/auth.ts';
import { fromBase64Url, toBase64Url } from '../lib/signature.ts';
import { $, confirmAction, store } from './ui.ts';

const KEY = 'effleure.protection';
const FLAG_USER_VERIFIED = 0x04;
const REUSE_MINUTES = 30;

/** Time of the last identification. Only kept in memory: reloading the page forgets it. */
let identifiedAt = 0;

function recentlyIdentified(): boolean {
  const elapsed = Date.now() - identifiedAt;
  return elapsed >= 0 && elapsed < REUSE_MINUTES * 60_000;
}

export function protection(): Protection {
  return parseProtection(store.getItem(KEY));
}

export function saveProtection(value: Protection): boolean {
  try {
    store.setItem(KEY, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export const isProtected = (): boolean => hasProtection(protection());

const randomBytes = (length: number) => crypto.getRandomValues(new Uint8Array(length));

export async function createPasskey(existing: PasskeyRecord[]): Promise<PasskeyRecord> {
  const credential = (await navigator.credentials.create({
    publicKey: {
      challenge: randomBytes(32),
      rp: { name: 'Pastille' },
      user: { id: randomBytes(16), name: 'pastille', displayName: 'Pastille' },
      pubKeyCredParams: [
        { type: 'public-key', alg: -7 },
        { type: 'public-key', alg: -257 },
      ],
      excludeCredentials: existing.map((item) => ({ type: 'public-key', id: fromBase64Url(item.id) })),
      // No attachment restriction: the phone itself or a security key.
      authenticatorSelection: { residentKey: 'preferred', userVerification: 'required' },
    },
  })) as PublicKeyCredential;
  return { id: toBase64Url(new Uint8Array(credential.rawId)), added: new Date().toISOString() };
}

/** Asks for one of the registered passkeys, with a fingerprint, a face or a PIN. */
async function checkPasskey(passkeys: PasskeyRecord[]): Promise<boolean> {
  const challenge = randomBytes(32);
  const credential = (await navigator.credentials.get({
    publicKey: {
      challenge,
      allowCredentials: passkeys.map((item) => ({ type: 'public-key', id: fromBase64Url(item.id) })),
      userVerification: 'required',
    },
  })) as PublicKeyCredential;
  const response = credential.response as AuthenticatorAssertionResponse;
  const client = JSON.parse(new TextDecoder().decode(response.clientDataJSON)) as Record<string, unknown>;
  const flags = new Uint8Array(response.authenticatorData)[32] ?? 0;
  return (
    passkeys.some((item) => item.id === toBase64Url(new Uint8Array(credential.rawId))) &&
    client.type === 'webauthn.get' &&
    client.challenge === toBase64Url(challenge) &&
    client.origin === location.origin &&
    (flags & FLAG_USER_VERIFIED) !== 0
  );
}

/** Opens the identification dialog. Resolves to false when it is dismissed. */
function authenticate(reason: string): Promise<boolean> {
  const dialog = $<HTMLDialogElement>('#auth');
  if (dialog.open) return Promise.resolve(false);
  const settings = protection();
  const error = $('#auth-error', dialog);
  const passwordForm = $<HTMLFormElement>('#auth-password-form', dialog);
  const totpForm = $<HTMLFormElement>('#auth-totp-form', dialog);
  const passkey = $<HTMLButtonElement>('#auth-passkey', dialog);
  const listeners = new AbortController();
  let accepted = false;
  let checking = false;

  passwordForm.reset();
  totpForm.reset();
  error.textContent = '';
  $('#auth-reason', dialog).textContent = reason;
  passwordForm.hidden = !settings.password;
  totpForm.hidden = !settings.totp;
  passkey.hidden = !settings.passkeys.length;

  const attempt = async (check: () => Promise<boolean>, failure: string, input?: HTMLInputElement) => {
    if (checking) return;
    checking = true;
    error.textContent = '';
    try {
      const valid = await check();
      // The dialog may have been dismissed during the check.
      if (listeners.signal.aborted) return;
      if (valid) {
        accepted = true;
        dialog.close();
        return;
      }
      error.textContent = failure;
    } catch {
      error.textContent = failure;
    } finally {
      checking = false;
    }
    input?.select();
  };

  const options = { signal: listeners.signal };
  passwordForm.addEventListener(
    'submit',
    (event) => {
      event.preventDefault();
      const input = $<HTMLInputElement>('#auth-password', dialog);
      void attempt(() => verifyPassword(input.value, settings.password!), 'Mot de passe incorrect.', input);
    },
    options,
  );
  totpForm.addEventListener(
    'submit',
    (event) => {
      event.preventDefault();
      const input = $<HTMLInputElement>('#auth-totp', dialog);
      void attempt(
        () => verifyTotp(settings.totp!, input.value),
        'Code incorrect. Vérifie aussi l’heure du téléphone.',
        input,
      );
    },
    options,
  );
  passkey.addEventListener(
    'click',
    () => void attempt(() => checkPasskey(settings.passkeys), 'Identification par passkey annulée ou refusée.'),
    options,
  );
  $('#auth-cancel', dialog).addEventListener('click', () => dialog.close(), options);

  dialog.showModal();
  return new Promise((resolve) => {
    dialog.addEventListener(
      'close',
      () => {
        listeners.abort();
        passwordForm.reset();
        totpForm.reset();
        resolve(accepted);
      },
      { once: true },
    );
  });
}

const needsIdentification = () => isProtected() && !recentlyIdentified();

/**
 * Passes immediately when nothing protects the app, or after an identification made in the last
 * 30 minutes. Otherwise asks for one.
 */
export async function guard(reason: string): Promise<boolean> {
  if (!needsIdentification()) return true;
  if (!(await authenticate(`${reason} Valable ${REUSE_MINUTES} minutes.`))) return false;
  identifiedAt = Date.now();
  return true;
}

/** Before something is lost: identification when it is due, otherwise a slide. Never both. */
export function authorizeLoss(title: string, message: string, slideLabel: string): Promise<boolean> {
  return needsIdentification() ? guard(`${title} ${message}`) : confirmAction(title, message, slideLabel);
}
