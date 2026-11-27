import assert from 'node:assert/strict';
import { test } from 'node:test';
import { describeRecord } from '../src/lib/ndef.ts';
import { TEXT_PAGE, textFromHash, textFromUrl, textPageUrl } from '../src/lib/textpage.ts';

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
    title: 'Texte à afficher',
    fields: [{ label: 'Texte', value: 'Bienvenue' }],
  });
});
