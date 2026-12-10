// Examples shown in the "Exemples" panel. Adding an entry here is enough: the panel is built from
// this list and test/examples.test.ts checks every entry. All values are placeholders to replace.

import type { Content } from './payloads.ts';

export interface Example {
  /** Unique, used to link the buttons of the panel to the entry. */
  id: string;
  /** Also the name of the template saved from this example. */
  title: string;
  /** What happens when the tag is scanned, in plain words. */
  effect: string;
  content: Content;
  limits: string[];
}

/** For what neither the code nor the README can establish. */
const NOT_VERIFIED = 'Le résultat dépend d’Android et des applications installées : essaie sur le téléphone visé.';

export const EXAMPLES: Example[] = [
  {
    id: 'web',
    title: 'Ouvrir une page web',
    effect: 'Le tag contient une adresse web. Au scan, le téléphone est invité à l’ouvrir.',
    content: { type: 'url', values: { url: 'https://example.com' } },
    limits: ['La page doit rester en ligne : le tag ne contient que son adresse.', NOT_VERIFIED],
  },
  {
    id: 'app',
    title: 'Ouvrir une application Android',
    effect: 'Le tag désigne une application par son nom de paquet. Android s’en sert pour la lancer au scan.',
    content: { type: 'app', values: { packageName: 'org.mozilla.firefox' } },
    limits: [
      'Réservé à Android.',
      'Le comportement quand l’application n’est pas installée n’est pas vérifié par Pastille.',
      NOT_VERIFIED,
    ],
  },
  {
    id: 'wifi',
    title: 'Partager un Wi-Fi invité',
    effect: 'Le tag contient le nom du réseau et son mot de passe, pour connecter le téléphone qui scanne.',
    content: { type: 'wifi', values: { ssid: 'Invites', security: 'wpa2', password: 'a-remplacer' } },
    limits: [
      'Le résultat dépend de la version d’Android et du fabricant.',
      'La connexion se déclenche en approchant le tag quand Pastille est fermée.',
      'Le mot de passe est écrit en clair : toute personne qui scanne le tag peut le lire.',
    ],
  },
  {
    id: 'tel',
    title: 'Appeler un numéro',
    effect: 'Le tag contient un numéro sous forme de lien téléphonique, pour l’appeler sans le saisir.',
    content: { type: 'tel', values: { number: '01 99 00 00 00' } },
    limits: ['Pastille ne décide pas si l’appel part seul ou attend ta validation.', NOT_VERIFIED],
  },
  {
    id: 'email',
    title: 'Préparer un e-mail',
    effect: 'Le tag contient un destinataire, un objet et un message, pour préparer un e-mail déjà rempli.',
    content: {
      type: 'email',
      values: { address: 'contact@example.com', subject: 'Question', body: 'Bonjour,' },
    },
    limits: ['Le tag n’envoie rien : l’envoi se fait dans l’application de messagerie.', NOT_VERIFIED],
  },
  {
    id: 'sms',
    title: 'Préparer un SMS',
    effect: 'Le tag contient un numéro et un message, pour préparer un SMS déjà rempli.',
    content: { type: 'sms', values: { number: '06 39 98 00 00', body: 'Je suis arrivé.' } },
    limits: ['Le tag n’envoie rien : l’envoi se fait dans l’application de messages.', NOT_VERIFIED],
  },
  {
    id: 'geo',
    title: 'Ouvrir une position',
    effect: 'Le tag contient des coordonnées GPS, pour afficher ce lieu dans une application de cartes.',
    content: { type: 'geo', values: { latitude: '48.8584', longitude: '2.2945' } },
    limits: ['Le tag contient seulement la latitude et la longitude, sans nom de lieu.', NOT_VERIFIED],
  },
  {
    id: 'contact',
    title: 'Ajouter un contact',
    effect: 'Le tag contient une fiche de contact (vCard) avec un nom et un numéro.',
    content: { type: 'contact', values: { name: 'Camille Martin', phone: '06 39 98 00 00' } },
    limits: [
      'Au scan, une page de Pastille propose d’ajouter la fiche aux contacts.',
      'Chaque champ ajouté (e-mail, organisation, site) prend de la place sur le tag.',
      NOT_VERIFIED,
    ],
  },
  {
    id: 'event',
    title: 'Ajouter un événement',
    effect: 'Au scan, une page de Pastille propose d’ajouter l’événement à l’agenda du téléphone.',
    content: {
      type: 'event',
      values: { title: 'Atelier NFC', start: '2027-03-15T18:30', end: '', location: 'Salle 2', notes: '' },
    },
    limits: [
      'L’heure suit le fuseau du téléphone qui scanne.',
      'Sur Android, l’ajout passe par Google Agenda ou par le fichier .ics.',
      NOT_VERIFIED,
    ],
  },
  {
    id: 'page',
    title: 'Afficher un texte',
    effect: 'Au scan, le navigateur s’ouvre sur pastille.thomasbnt.dev, qui affiche ton texte.',
    content: { type: 'page', values: { text: 'Bienvenue !' } },
    limits: [
      'Le type « Texte brut » n’affiche rien au scan : c’est pourquoi cet exemple utilise « Texte ».',
      'Toute personne qui scanne le tag peut lire le texte.',
      'Garde un texte court : une lettre accentuée occupe 6 octets.',
    ],
  },
  {
    id: 'notion',
    title: 'Ouvrir un lien Notion',
    effect: 'Le tag contient l’adresse d’une page Notion. Au scan, le téléphone est invité à l’ouvrir.',
    content: { type: 'url', values: { url: 'https://www.notion.so/ma-page' } },
    limits: [
      'Remplace l’adresse par celle de ta page. Une adresse longue peut demander un tag plus grand.',
      'Pastille ne vérifie pas les droits d’accès à la page.',
      'L’ouverture dans l’application Notion ou dans le navigateur n’est pas garantie.',
    ],
  },
];
