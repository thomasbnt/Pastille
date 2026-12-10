import assert from 'node:assert/strict';
import { test } from 'node:test';
import { describeRecord } from '../src/lib/ndef.ts';
import {
  ACTION_PAGE,
  actionFromHash,
  actionFromUrl,
  actionPageUrl,
  TEXT_PAGE,
  textFromHash,
  textFromUrl,
  textPageUrl,
} from '../src/lib/textpage.ts';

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
