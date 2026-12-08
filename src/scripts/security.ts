// "Sécurité" panel: ways to identify, signing key and trusted keys.
// Once the app is protected, a change here asks for identification when it is due.

import QRCode from 'qrcode';
import {
  generateTotpSecret,
  hashPassword,
  hasProtection,
  otpauthUri,
  PASSWORD_MIN_LENGTH,
  verifyTotp,
  type Protection,
} from '../lib/auth.ts';
import { exportPublicKey, keyId, parsePublicKey } from '../lib/signature.ts';
import { authorizeLoss, createPasskey, guard, protection, saveProtection } from './auth.ts';
import { createSigningKey, deleteSigningKey, loadSigningKey } from './keys.ts';
import { $, button, copyText, el, library, setStatus } from './ui.ts';

const REASON = 'Modifier les réglages de sécurité.';
const STORAGE_ERROR = 'Impossible d’enregistrer sur cet appareil.';

let keysChanged: () => void = () => {};
/** Secret being set up, saved once a first code is confirmed. */
let pendingSecret = '';

const input = (selector: string) => $<HTMLInputElement>(selector);
const dateFormat = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium' });

function update(change: (settings: Protection) => void, message: string): void {
  const settings = protection();
  change(settings);
  if (saveProtection(settings)) setStatus(message, 'success');
  else setStatus(STORAGE_ERROR, 'error');
  // A 2FA setup left open before this change must not be completed afterwards.
  pendingSecret = '';
  renderProtection();
}

async function remove(title: string, message: string, change: (settings: Protection) => void): Promise<void> {
  if (!(await authorizeLoss(title, message, 'Glisser pour retirer'))) return;
  update(change, 'Moyen d’identification retiré.');
}

function renderProtection(): void {
  const settings = protection();
  const methods = [
    settings.password && 'mot de passe',
    settings.totp && 'code 2FA',
    settings.passkeys.length && `${settings.passkeys.length} passkey(s)`,
  ].filter(Boolean);
  const active = hasProtection(settings);
  const state = $('#protection-state');
  state.dataset.active = String(active);
  state.textContent = active
    ? `Active : ${methods.join(', ')}.`
    : 'Inactive : ajoute au moins un moyen d’identification.';

  $('#password-remove').hidden = !settings.password;
  $('#totp-remove').hidden = !settings.totp;
  $('#totp-generate').hidden = Boolean(settings.totp);
  $('#totp-setup').hidden = !pendingSecret;
  $('#passkeys').replaceChildren(
    ...settings.passkeys.map((passkey, index) =>
      el(
        'li',
        { class: 'card' },
        el('p', {}, `Passkey ${index + 1}, ajoutée le ${dateFormat.format(new Date(passkey.added))}`),
        button(
          'Retirer',
          () =>
            void remove('Retirer cette passkey ?', 'Elle ne permettra plus de s’identifier.', (value) => {
              value.passkeys = value.passkeys.filter((item) => item.id !== passkey.id);
            }),
          'danger',
        ),
      ),
    ),
  );
}

export const refreshTrusted = () => renderSignature();

async function renderSignature(): Promise<void> {
  const key = await loadSigningKey();
  $('#key-create').hidden = Boolean(key);
  $('#key-details').hidden = !key;
  if (key) {
    $('#key-id').textContent = await keyId(key.publicKey);
    $<HTMLTextAreaElement>('#key-public').value = exportPublicKey(key.publicKey);
  }
  const trusted = library.trustedKeys();
  $('#trusted').replaceChildren(
    ...(trusted.length
      ? trusted.map((item) =>
          el(
            'li',
            { class: 'card' },
            el('h3', {}, item.name),
            el('p', { class: 'muted' }, item.id),
            button('Retirer', () => void untrust(item.id, item.name), 'danger'),
          ),
        )
      : [el('li', { class: 'muted' }, 'Aucune autre clé.')]),
  );
}

async function untrust(id: string, name: string): Promise<void> {
  const message = `Les tags signés par « ${name} » seront signalés comme inconnus.`;
  if (!(await authorizeLoss('Retirer cette clé ?', message, 'Glisser pour retirer'))) return;
  if (!library.untrustKey(id)) setStatus(STORAGE_ERROR, 'error');
  await renderSignature();
}

async function savePassword(): Promise<void> {
  const password = input('#new-password').value;
  if (password.length < PASSWORD_MIN_LENGTH) {
    setStatus(`Le mot de passe doit faire au moins ${PASSWORD_MIN_LENGTH} caractères.`, 'error');
    input('#new-password').focus();
    return;
  }
  if (password !== input('#repeat-password').value) {
    setStatus('Les deux mots de passe sont différents.', 'error');
    input('#repeat-password').focus();
    return;
  }
  if (!(await guard(REASON))) return;
  const record = await hashPassword(password);
  $<HTMLFormElement>('#password-form').reset();
  input('#new-password').type = input('#repeat-password').type = 'password';
  update((settings) => (settings.password = record), 'Mot de passe enregistré.');
}

async function generateTotp(): Promise<void> {
  if (!(await guard(REASON))) return;
  pendingSecret = generateTotpSecret();
  const uri = otpauthUri(pendingSecret);
  $<HTMLAnchorElement>('#totp-link').href = uri;
  $('#totp-secret').textContent = pendingSecret.match(/.{1,4}/g)!.join(' ');
  $<HTMLImageElement>('#totp-qr').src = await QRCode.toDataURL(uri, { width: 384, margin: 2 });
  renderProtection();
}

async function activateTotp(): Promise<void> {
  const secret = pendingSecret;
  if (!secret || !(await verifyTotp(secret, input('#totp-check').value))) {
    setStatus('Code incorrect. Vérifie aussi l’heure du téléphone.', 'error');
    input('#totp-check').select();
    return;
  }
  pendingSecret = '';
  $<HTMLFormElement>('#totp-form').reset();
  update((settings) => (settings.totp = secret), 'Code 2FA activé.');
}

async function addPasskey(): Promise<void> {
  if (!(await guard(REASON))) return;
  try {
    const passkey = await createPasskey(protection().passkeys);
    update((settings) => settings.passkeys.push(passkey), 'Passkey ajoutée.');
  } catch (error) {
    const name = error instanceof Error ? error.name : '';
    const message =
      name === 'InvalidStateError'
        ? 'Cette clé est déjà enregistrée.'
        : name === 'SecurityError'
          ? 'Les passkeys exigent HTTPS ou http://localhost (pas une adresse IP).'
          : 'Ajout annulé ou refusé par l’appareil.';
    setStatus(message, 'error');
  }
}

async function createKey(): Promise<void> {
  if (!(await guard(REASON))) return;
  try {
    await createSigningKey();
    setStatus('Clé de signature créée.', 'success');
  } catch {
    setStatus('Impossible de créer la clé sur cet appareil.', 'error');
  }
  await renderSignature();
  keysChanged();
}

async function deleteKey(): Promise<void> {
  const confirmed = await authorizeLoss(
    'Supprimer ma clé de signature ?',
    'Elle ne peut pas être recréée. Pour continuer à vérifier tes anciens tags, ajoute d’abord sa clé publique aux clés de confiance.',
    'Glisser pour supprimer',
  );
  if (!confirmed) return;
  await deleteSigningKey().catch(() => setStatus(STORAGE_ERROR, 'error'));
  await renderSignature();
  keysChanged();
}

async function trust(): Promise<void> {
  const name = input('#trust-name').value.trim();
  const key = await parsePublicKey($<HTMLTextAreaElement>('#trust-key').value);
  if (!name || !key) {
    setStatus(name ? 'Ce texte n’est pas une clé publique Pastille.' : 'Donne un nom à cette clé.', 'error');
    return;
  }
  if (!(await guard(REASON))) return;
  if (!library.trustKey({ ...key, name })) {
    setStatus(STORAGE_ERROR, 'error');
    return;
  }
  $<HTMLFormElement>('#trust-form').reset();
  setStatus(`Clé de « ${name} » ajoutée.`, 'success');
  await renderSignature();
}

export function initSecurity(onKeysChanged: () => void): void {
  keysChanged = onKeysChanged;
  const submit = (selector: string, action: () => Promise<void>) =>
    $<HTMLFormElement>(selector).addEventListener('submit', (event) => {
      event.preventDefault();
      void action();
    });
  const click = (selector: string, action: () => unknown) => $(selector).addEventListener('click', () => void action());

  submit('#password-form', savePassword);
  submit('#totp-form', activateTotp);
  submit('#trust-form', trust);

  $('#show-new-password').addEventListener('change', (event) => {
    const type = (event.target as HTMLInputElement).checked ? 'text' : 'password';
    input('#new-password').type = input('#repeat-password').type = type;
  });
  click('#password-remove', () =>
    remove('Retirer le mot de passe ?', 'Il ne permettra plus de s’identifier.', (value) => delete value.password),
  );
  click('#totp-generate', generateTotp);
  click('#totp-copy', () => copyText(pendingSecret, 'Clé 2FA copiée.'));
  click('#totp-remove', () =>
    remove('Désactiver le code 2FA ?', 'Il ne permettra plus de s’identifier.', (value) => delete value.totp),
  );
  const passkeyButton = $<HTMLButtonElement>('#passkey-add');
  passkeyButton.disabled = !window.PublicKeyCredential;
  click('#passkey-add', addPasskey);
  click('#key-create', createKey);
  click('#key-delete', deleteKey);
  click('#key-copy', () => copyText($<HTMLTextAreaElement>('#key-public').value, 'Clé publique copiée.'));

  renderProtection();
  void renderSignature();
}
