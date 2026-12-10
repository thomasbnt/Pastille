<!-- Tall enough for the title, the text and the badges to stay beside the logo. -->
<img src="public/icon.svg" alt="Logo de Pastille" width="200" height="200" align="left" hspace="12">

<!-- A level 3 heading: GitHub underlines higher levels, and the line would cross the logo. -->
<h3>Pastille</h3>

<p>
  <strong>Lire, écrire et gérer des tags NFC depuis le navigateur.</strong><br>
  Sans compte, sans serveur : les données restent sur le téléphone.<br>
  <a href="https://pastille.thomasbnt.dev/"><strong>pastille.thomasbnt.dev</strong></a>
</p>

<p>
  <a href="https://github.com/thomasbnt/Pastille/actions/workflows/ci.yml"><img src="https://github.com/thomasbnt/Pastille/actions/workflows/ci.yml/badge.svg" alt="État de la CI"></a>
  <img src="https://img.shields.io/badge/Astro-7-BC52EE?logo=astro&logoColor=white" alt="Astro 7">
  <img src="https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white" alt="TypeScript 6">
  <img src="https://img.shields.io/badge/Node.js-%E2%89%A5%2022.23.4-5FA04E?logo=nodedotjs&logoColor=white" alt="Node.js 22.23.4 ou plus récent">
  <img src="https://img.shields.io/badge/pnpm-9-F69220?logo=pnpm&logoColor=white" alt="pnpm 9">
  <br>
  <img src="https://img.shields.io/badge/Web%20NFC-Chrome%20Android-4285F4?logo=googlechrome&logoColor=white" alt="Web NFC, Chrome sur Android">
  <img src="https://img.shields.io/badge/PWA-hors%20ligne-5A0FC8?logo=pwa&logoColor=white" alt="Application web installable, utilisable hors ligne">
  <img src="https://img.shields.io/badge/Cloudflare-Workers-F38020?logo=cloudflare&logoColor=white" alt="Déploiement sur Cloudflare Workers">
</p>

<br clear="left">

<p>
  <a href="#utiliser">Utiliser</a> ·
  <a href="#fonctions">Fonctions</a> ·
  <a href="#limites">Limites</a> ·
  <a href="#sécurité">Sécurité</a> ·
  <a href="#développer">Développer</a> ·
  <a href="#mise-en-production">Mise en production</a>
</p>

<p align="center">
  <img src="docs/lire.png" alt="Onglet Lire, avec le bouton pour scanner un tag" width="250">
  <img src="docs/exemples.png" alt="Onglet Exemples, avec l'exemple de Wi-Fi invité ouvert" width="250">
  <img src="docs/securite.png" alt="Onglet Sécurité, avec les trois moyens d'identification" width="250">
</p>

> [!IMPORTANT]
> La lecture et l'écriture NFC fonctionnent uniquement avec **Chrome sur Android**. Sur ordinateur et sur iPhone, l'application s'affiche mais ses commandes sont désactivées. Un iPhone XS ou plus récent lit en revanche les tags écrits par Pastille (voir [Scan sur iPhone](#scan-sur-iphone)).

## Utiliser

1. Ouvrir [pastille.thomasbnt.dev](https://pastille.thomasbnt.dev/) dans Chrome sur Android, puis toucher « Installer » (facultatif).
2. Dans **Exemples**, choisir ce que le tag doit faire. Ou remplir directement **Écrire**.
3. Toucher « Écrire sur le tag », puis approcher le tag du dos du téléphone.
4. Fermer Pastille et approcher à nouveau le tag pour essayer le résultat.

Il faut :

| Élément | Détail |
| --- | --- |
| Téléphone | Android avec une puce NFC, activée dans les réglages |
| Navigateur | Chrome pour Android |
| Tags | Compatibles NDEF, par exemple NTAG213, NTAG215 ou NTAG216 |
| Adresse | HTTPS ou `http://localhost` |

Aucune clé n'est nécessaire : un tag non verrouillé peut être lu et réécrit par n'importe quel téléphone. La signature et la protection de Pastille sont facultatives.

## Fonctions

| Onglet | Ce qu'on y fait |
| --- | --- |
| **Lire** | Voir le contenu et l'état de la signature, modifier le contenu, copier le texte, réécrire sur un autre tag, vider le tag, nommer le tag |
| **Écrire** | Créer un ou plusieurs contenus par tag, vérifier après écriture, écrire en série, copier, tester ou vider un tag, générer un QR code |
| **Exemples** | Voir ce qu'un tag peut faire et ses limites, préremplir « Écrire » avec un exemple, l'enregistrer comme modèle (sans mot de passe). Les exemples sont dans [examples.ts](src/lib/examples.ts) |
| **Mes tags** | Modèles, inventaire, historique désactivable, sauvegarde et import en JSON (inventaire, modèles, clés de confiance) |
| **Sécurité** | Protection de l'écriture, signature, clés de confiance |

**Contenus pris en charge** : texte affiché au scan, texte brut, lien, appel, e-mail, SMS, position, Wi-Fi, Bluetooth, contact, événement d'agenda, application Android et type MIME libre.

**Thème** : apparence automatique, claire ou sombre, et quatre couleurs, depuis le bouton en haut de l'écran. Le choix reste sur le téléphone, hors sauvegarde.

**En tant qu'application** : installable, utilisable hors ligne (la copie en cache prend le relais après 3 secondes sur un réseau lent) et proposée dans le menu « Partager » d'Android (version construite et installée, en HTTPS).

### Texte et affichage au scan

| Type | Application fermée, le scan | Contenu du tag |
| --- | --- | --- |
| Texte | Ouvre le navigateur sur le texte | Un lien `https://pastille.thomasbnt.dev/t/#…` |
| Texte brut | N'affiche rien : Android n'ouvre aucune application pour du texte brut | Le texte seul |
| Appel, e-mail, SMS, position | Ouvre la page Pastille, qui lance l'application (Téléphone, messagerie, Messages, cartes) avec le contenu prérempli | Un lien `https://pastille.thomasbnt.dev/a/#tel:…` |
| Contact | Ouvre la fiche, avec « Ajouter aux contacts » (fichier `.vcf`) | Un lien `https://pastille.thomasbnt.dev/c/#n=…` |
| Événement d'agenda | Ouvre l'événement, avec Google Agenda ou le fichier `.ics` | Un lien `https://pastille.thomasbnt.dev/e/#t=…` |

Android n'ouvre que les liens `http(s)` d'un tag : un lien `tel:`, `mailto:`, `sms:` ou `geo:` écrit tel quel ne fait rien au scan, faute d'application qui le réclame. La page `/a` le relaie et n'accepte que ces quatre schémas. Une fiche vCard écrite telle quelle est ignorée par l'iPhone et par beaucoup de téléphones Android : le contact passe donc lui aussi par une page. Pour un événement, aucun téléphone n'ouvre d'agenda depuis un tag. L'heure d'un événement suit le fuseau du téléphone qui scanne. Le QR code d'un appel, d'un e-mail, d'un SMS, d'une position ou d'un contact garde le contenu direct, que l'appareil photo sait ouvrir. Un ancien tag (lien direct ou vCard) se recharge dans son formulaire : le réécrire le met à jour.

Les clés courtes des liens (`n`, `t`, `e`…) sont écrites sur les tags : les changer rendrait les tags existants illisibles.

### Scan sur iPhone

Un iPhone XS ou plus récent lit un tag en arrière-plan quand il contient un lien `https`. Les contenus qui passent par une page de Pastille fonctionnent donc : texte, lien, appel, e-mail, SMS, position, contact et événement. La page adapte la position (Plans d'Apple) et le SMS au format de l'iPhone. Le Wi-Fi, le Bluetooth, l'application Android, le texte brut et le type MIME libre restent sans effet. Safari ne donne pas accès au NFC : l'écriture se fait toujours depuis Chrome sur Android.

### Tester un tag

« Tester un tag » lit le tag, y écrit un texte de test, le relit après l'avoir retiré et rapproché, puis remet le contenu d'origine. Le résultat indique si le tag se lit, accepte l'écriture, relit fidèlement, son numéro de série et la taille estimée de son contenu. Si le test est interrompu avant la remise, le contenu d'origine est prêt dans « Copier un tag ». Le navigateur ne donne ni le modèle de la puce ni sa capacité réelle.

Le texte ou l'action suit le `#` : le navigateur ne l'envoie pas au serveur. Toute personne qui scanne le tag peut le lire. L'adresse occupe environ 27 octets, et une lettre accentuée en occupe 6. L'adresse du site de production est fixée dans [tagpages.ts](src/lib/tagpages.ts) : la changer rend les tags déjà écrits dépendants de l'ancienne.

Écrire ne demande aucune confirmation : il suffit d'approcher le tag, ou d'appuyer sur « Arrêter ». Vider, tester ou supprimer se confirme en glissant. Pastille ne verrouille jamais un tag.

## Limites

- Le Wi-Fi et le Bluetooth dépendent de la version d'Android et du fabricant. Ils s'activent en approchant le tag quand l'application est fermée.
- Le mot de passe Wi-Fi est écrit en clair sur le tag.
- Pas de WPA3 : le [lecteur NFC d'Android](https://android.googlesource.com/platform/packages/modules/Nfc/+/refs/heads/main/NfcNci/src/com/android/nfc/NfcWifiProtectedSetup.java) ne connaît que les réseaux ouverts, WPA et WPA2. Un réseau mixte WPA2/WPA3 reste à essayer avec le choix WPA2.
- La copie porte sur le contenu NDEF, pas sur le numéro de série : un badge ne peut pas être cloné.
- La taille affichée avant écriture est une estimation.
- « Modifier le contenu » n'est pas proposé pour un contenu sans équivalent dans le formulaire (image, donnée binaire, smart poster) : il reste copiable.
- Les mots de passe de puce (NTAG) restent hors de portée du navigateur.
- Toutes les données restent dans le navigateur du téléphone : aucun compte, aucun cookie, aucune mesure d'audience, rien côté serveur. Effacer les données du site les supprime.

## Sécurité

### Protection de l'écriture

Au choix : mot de passe, code 2FA à 6 chiffres (TOTP), passkey ou clé de sécurité. Un seul moyen suffit, sans limite d'essais. Une fois la protection active :

| Action | Protection active, identification de plus de 30 minutes | Sinon |
| --- | --- | --- |
| Écrire, copier | Identification | Rien |
| Vider ou tester un tag, supprimer un moyen d'identification ou une clé | Identification | Glissement |
| Autres réglages de sécurité | Identification | Rien |

Une identification vaut pour toutes ces actions pendant 30 minutes. Recharger la page la redemande.

> [!WARNING]
> Cette protection agit dans Pastille seulement. La vérification a lieu dans le navigateur et le tag ne reçoit aucun mot de passe (Web NFC ne le permet pas) : une autre application NFC peut écrire sur un tag non verrouillé. Une personne qui peut effacer les données du site ou ouvrir les outils de développement contourne la protection.

La clé 2FA est enregistrée sur le téléphone. Les passkeys exigent HTTPS ou `http://localhost`, pas une adresse IP.

### Signature

Une clé ECDSA P-256 est créée dans le navigateur, sans export possible de la partie privée. La signature couvre le contenu et le numéro de série du tag, et occupe environ 90 octets.

| État à la lecture | Signification |
| --- | --- |
| Valide | Contenu intact, signé par une clé connue |
| Invalide | Contenu modifié, ou copié sur un autre tag |
| Clé inconnue | Signé par une clé absente des clés de confiance |
| Non signé | Aucune signature sur le tag |

Pour vérifier un tag sur un autre téléphone, y ajouter la clé publique aux clés de confiance.

Une signature ne prouve pas que le contenu est le plus récent (un ancien contenu signé peut être réécrit sur le même tag), et certains tags spéciaux permettent de choisir leur numéro de série. Effacer les données du site détruit la clé privée.

## Développer

| Outil | Version | Remarque |
| --- | --- | --- |
| [Node.js](https://nodejs.org/) | 22.23.4 ou plus récent | Exécute aussi les tests TypeScript |
| [pnpm](https://pnpm.io/) | 9 | Gestionnaire de paquets du projet |

```sh
pnpm install
pnpm dev
```

L'application répond sur `http://localhost:4330`.

| Commande | Rôle |
| --- | --- |
| `pnpm dev` | Serveur de développement, accessible sur le réseau local |
| `pnpm build` | Site statique dans `dist/` |
| `pnpm preview` | Sert `dist/`, avec le mode hors ligne |
| `pnpm test` | Tests unitaires |
| `pnpm check` | Vérification des types |

La [CI](.github/workflows/ci.yml) lance les tests, la vérification des types et la construction à chaque push sur `main` et pour chaque pull request.

### Tester sur le téléphone

Web NFC exige un contexte sécurisé : `http://localhost` convient, `http://192.168.x.x` non.

#### Par USB (recommandé)

1. Sur le téléphone, activer les options pour les développeurs puis le débogage USB.
2. Brancher le téléphone et lancer `pnpm dev`.
3. Dans Chrome sur l'ordinateur, ouvrir `chrome://inspect/#devices`.
4. Dans **Port forwarding**, ajouter `4330` vers `localhost:4330` et cocher l'activation.
5. Accepter la demande de débogage sur le téléphone, puis y ouvrir `http://localhost:4330`.

<details>
<summary><strong>Sous WSL2</strong></summary>

Utiliser le Chrome de Windows. En mode réseau `mirrored`, ouvrir l'application sur le PC avec `http://127.0.0.1:4330` : l'adresse IP du PC expire, et `localhost` peut expirer aussi. Si le port forwarding vers `localhost:4330` ne charge pas, viser `127.0.0.1:4330`.

</details>

<details>
<summary><strong>Sans câble</strong></summary>

Sur le téléphone, ouvrir `chrome://flags/#unsafely-treat-insecure-origin-as-secure`, ajouter `http://IP-DU-PC:4330`, activer, puis relancer Chrome. Désactiver ce réglage après les tests. Sous WSL2, le réseau doit en plus être configuré pour rendre le port accessible (mode réseau `mirrored` ou redirection de port).

</details>

### Structure

```text
src/
  components/   un composant Astro par onglet
  lib/          logique sans navigateur (NDEF, contenus, stockage, signature)
  pages/        l'application et les pages ouvertes au scan (`t` : texte, `a` : action, `c` : contact, `e` : événement)
  scripts/      NFC et interface
  styles/       feuilles de style et icônes
public/         manifeste, service worker, thème, logo, en-têtes de sécurité
docs/           captures du README
test/           tests unitaires
```

Les identifiants enregistrés sur le téléphone ou écrits sur les tags (`effleure:sig`, par exemple) reprennent l'ancien nom du projet. Les modifier rendrait illisibles les données et les signatures existantes.

## Mise en production

Le site de production est [pastille.thomasbnt.dev](https://pastille.thomasbnt.dev/). `pnpm build` produit un site statique dans `dist/`. [wrangler.jsonc](wrangler.jsonc) le déploie en static assets sur Cloudflare Workers (HTTPS inclus), avec les en-têtes de sécurité de [public/_headers](public/_headers) :

```sh
pnpm build
pnpm dlx wrangler deploy
```

Les données locales, la clé de signature et les passkeys sont liées à l'adresse du site : elles ne suivent pas de `localhost` vers la production.

## Crédits

- Icônes [Lucide](https://lucide.dev/), licence ISC.
- QR codes générés avec [qrcode](https://github.com/soldair/node-qrcode).
