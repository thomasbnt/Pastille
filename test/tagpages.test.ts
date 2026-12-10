import assert from 'node:assert/strict';
import { test } from 'node:test';
import { describeRecord } from '../src/lib/ndef.ts';
import {
  ACTION_PAGE,
  actionFromHash,
  actionFromUrl,
  actionPageUrl,
  appleUri,
  contactFromUrl,
  contactPageUrl,
  eventFromHash,
  eventFromUrl,
  eventPageUrl,
  TEXT_PAGE,
  textFromHash,
  textFromUrl,
  textPageUrl,
} from '../src/lib/tagpages.ts';

test('any text survives the trip through the link', () => {
  const samples = [
    'Bonjour',
    'Clé sous le pot : 1+1=2, 100 % sûr ?',
    'Ligne 1\nLigne 2',
    '%20 %2C %3A littéraux',
    'a#b?c&d=e/f',
    'Émoticône 🙂 et عربي',
    '<img src=x onerror=alert(1)>',
  ];
  for (const text of samples) assert.equal(textFromUrl(textPageUrl(text)), text, text);
});

test('the link contains no space and stays short for plain sentences', () => {
  assert.equal(textPageUrl('Salut, ça va ?'), `${TEXT_PAGE}Salut,+%C3%A7a+va+?`);
});

test('a lone surrogate does not break writing', () => {
  assert.equal(textFromUrl(textPageUrl('a\ud800b')), 'a�b');
});

test('damaged and foreign links are not read as text', () => {
  assert.equal(textFromHash('#%E0%A4%A'), null);
  assert.equal(textFromUrl('https://exemple.fr/t/#Bonjour'), null);
  assert.equal(textFromUrl('https://pastille.thomasbnt.dev.exemple.fr/t/#Bonjour'), null);
});

test('a scanned link of this kind is shown as text', () => {
  const data = new TextEncoder().encode(textPageUrl('Bienvenue'));
  assert.deepEqual(describeRecord({ recordType: 'url', data }), {
    title: 'Texte',
    fields: [{ label: 'Texte', value: 'Bienvenue' }],
  });
});

test('an action link carries the URI as is', () => {
  const uri = 'mailto:nom@exemple.fr?subject=Un%20objet';
  assert.equal(actionPageUrl(uri), `${ACTION_PAGE}${uri}`);
  assert.equal(actionFromUrl(actionPageUrl(uri)), uri);
});

test('the action page only opens calls, e-mails, SMS and positions', () => {
  for (const uri of ['tel:+33612345678', 'sms:0612345678?body=Salut', 'geo:48.8566,2.3522']) {
    assert.equal(actionFromHash(`#${uri}`), uri);
  }
  for (const uri of ['javascript:alert(1)', 'https://exemple.fr', 'data:text/html,x', 'tel:1 2', '']) {
    assert.equal(actionFromHash(`#${uri}`), null, uri);
  }
  assert.equal(actionFromUrl('https://exemple.fr/a/#tel:1'), null);
});

test('a scanned action link is shown as its action', () => {
  const data = new TextEncoder().encode(actionPageUrl('tel:+33612345678'));
  assert.deepEqual(describeRecord({ recordType: 'url', data }), {
    title: 'Appel téléphonique',
    fields: [{ label: 'Adresse', value: 'tel:+33612345678', href: 'tel:+33612345678' }],
  });
});

test('contact and event fields survive the trip through the link', () => {
  const contact = { name: 'Zoé & Co = 1+1', phone: '+33612345678', email: 'z@exemple.fr', org: '', url: 'https://a.fr/b' };
  assert.deepEqual(contactFromUrl(contactPageUrl(contact)), contact);
  const event = { title: 'Fête', start: '2026-12-10T14:30', end: '', location: 'Ici, là', notes: 'a\nb' };
  assert.deepEqual(eventFromUrl(eventPageUrl(event)), event);
  assert.equal(contactFromUrl(eventPageUrl(event)), null);
  assert.equal(eventFromHash('#t=%E0%A4%A'), null);
});

test('an iPhone gets a map link and its own SMS form', () => {
  assert.equal(appleUri('geo:48.85,-2.3'), 'https://maps.apple.com/?ll=48.85,-2.3&q=48.85,-2.3');
  assert.equal(appleUri('sms:0612?body=Salut'), 'sms:0612&body=Salut');
  assert.equal(appleUri('tel:+33612'), 'tel:+33612');
});
