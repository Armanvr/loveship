# Loveship

Une lettre d'amour vivante, privée, pour Victoria : une enveloppe ivoire, une lettre qui se révèle au fil de la lecture, une seconde enveloppe bordeaux et sa promesse, deux fleurs qui deviennent un bouquet, puis une carte souvenir à garder.

Le dépôt ne contient que des contenus **provisoires** (textes et images de remplissage). Les contenus définitifs (textes, photographies, aquarelles, fleurs, musique) vivent dans un store Vercel Blob privé et se remplacent sans toucher au code : voir [Remplacer les placeholders](#remplacer-les-placeholders).

## Sommaire

- [Technique](#technique)
- [Installation et commandes](#installation-et-commandes)
- [Variables d'environnement](#variables-denvironnement)
- [Mot de passe et sessions](#mot-de-passe-et-sessions)
- [Remplacer les placeholders](#remplacer-les-placeholders)
- [Musique](#musique)
- [Déploiement sur Vercel](#déploiement-sur-vercel)
- [Limites du forfait Hobby](#limites-du-forfait-hobby)
- [Archivage](#archivage)
- [Code historique](#code-historique)

## Technique

- [Preact](https://preactjs.com/) et TypeScript, construits avec [Vite](https://vite.dev/)
- [Tailwind CSS](https://tailwindcss.com/) 4 (thème et jetons dans `src/index.css`)
- [GSAP](https://gsap.com/) et ScrollTrigger pour les animations
- Polices locales : Cormorant Garamond et Lora (paquets `@fontsource-variable/*`, aucune requête vers un CDN)
- Vercel Functions (`api/`) pour l'authentification et les ressources privées, Vercel Blob privé pour les contenus définitifs
- [Biome](https://biomejs.dev/) pour le lint et le formatage, `node:test` pour les tests

```
api/        Vercel Functions : auth/login, auth/logout, auth/session, content, assets (5 sur les 12 du forfait Hobby)
server/     logique serveur : auth/ (hash, session), security/ (garde), content/ (placeholder, chargement, ressources)
scripts/    hash-password, encode-audio, optimize-images, upload-asset
src/
  types/content.ts        contrat client/serveur (modèle de contenu, liste des endpoints)
  features/authentication écran d'accès et contexte de session
  features/experience     moteur narratif (reducer pur) et page de l'expérience
  components/             envelopes, letter, memories, illustrations, promise, bouquet, keepsake, audio, common
  animations/             paramètres et timelines GSAP
  lib/                    api, storage (localStorage sûr), audio (moteur Web Audio)
  legacy/                 ancien parcours de la Saint-Valentin (hors production)
public/     placeholders génériques, texture, icônes, manifest : rien de personnel ici
```

Le moteur narratif connaît les étapes `INTRODUCTION → LETTER → SECOND_ENVELOPE → PROMISE → BOUQUET → KEEPSAKE`. Il retient l'étape la plus avancée atteinte : tout ce qui a été découvert reste dans la page, le défilement est natif et libre. L'authentification en est indépendante (`AUTHENTICATION` est simplement l'absence de session).

Avant le 6 décembre 2026 à minuit (heure de l'appareil, `OPENING` dans `src/config/index.ts`), le site n'affiche que le compte à rebours (`src/components/waiting.tsx`) et n'appelle pas le serveur. À zéro, la page bascule d'elle-même sur le site (écran d'accès sans session ouverte) ; ensuite le compte à rebours n'est plus jamais monté. Ce n'est qu'un rideau côté navigateur : la protection reste le mot de passe.

La promesse s'ouvre en feuille modale par-dessus la page. La refermer (bouton ou Échap) fait passer à `BOUQUET` ; un onglet sur le bord droit permet ensuite de la relire sans rien relancer.

## Installation et commandes

Node 24 ou plus récent.

```bash
npm install
npm run dev            # serveur de développement, avec les vraies Functions de api/ montées par un plugin Vite
npm run build          # vérification des types (client et serveur) puis build dans dist/
npm run lint           # lint et formatage (Biome)
npm test               # tests serveur et logique pure (node:test)
npm run hash-password  # génère la ligne LOVESHIP_PASSWORD_HASH (saisie masquée)
npm run encode-audio                                  # assets/audio/ (WAV) -> private/audio/ (AAC), macOS
npm run optimize-images [-- --upload]                 # assets/ (PNG) -> private/assets/ (WebP), puis Blob privé
npm run upload-asset -- <assetId|content> <fichier>   # envoie une ressource vers le Blob privé
```

En développement, l'authentification est la vraie : il n'existe aucun contournement. Il faut donc un `.env.local` (voir ci-dessous) avec un mot de passe de test. Sans stockage Blob configuré, le serveur sert le contenu provisoire du dépôt et, pour les images, `private/assets/` s'il a été généré (`npm run optimize-images`), sinon `public/placeholders/`.

`npm run preview` ne sert que les fichiers statiques : les routes `/api` n'y existent pas. Pour tester un build complet en local, utiliser `vercel dev`.

## Variables d'environnement

Toutes sont lues côté serveur uniquement. Aucune ne doit être préfixée `VITE_`. Le modèle est dans `.env.example` ; en local, le copier en `.env.local` (ignoré par Git).

| Variable                             | Rôle                                                           | Obligatoire |
| ------------------------------------ | -------------------------------------------------------------- | ----------- |
| `LOVESHIP_PASSWORD_HASH`             | Hash scrypt du mot de passe, au format `scrypt:N:r:p:sel:hash` | oui         |
| `LOVESHIP_SESSION_SECRET`            | Secret de signature des sessions, 32 caractères minimum        | oui         |
| `BLOB_READ_WRITE_TOKEN`              | Jeton du store Blob privé, pour le local et `upload-asset`     | non         |
| `BLOB_STORE_ID`, `VERCEL_OIDC_TOKEN` | Injectées par Vercel quand le store est connecté au projet     | automatique |

Si une variable obligatoire manque ou est invalide, les endpoints répondent par une erreur 500 générique et la cause est écrite dans les journaux de la fonction.

## Mot de passe et sessions

Générer le hash, puis un secret :

```bash
npm run hash-password
```

```bash
openssl rand -base64 48
```

Le mot de passe n'est jamais passé en argument ni affiché. Seul son hash (scrypt, N=32768, r=8, p=1, sel aléatoire) est stocké, dans les variables d'environnement.

**Politique de session**

- Après un mot de passe correct, le serveur pose un cookie `loveship_session` : `HttpOnly`, `SameSite=Strict`, `Path=/`, `Secure` hors développement local, durée 365 jours.
- Le cookie contient un jeton signé (HMAC-SHA256) avec sa date d'émission et d'expiration. Rien n'est stocké côté serveur ; l'expiration est vérifiée à chaque requête.
- Renouvellement glissant : à chaque visite, si le jeton a plus de 30 jours, un nouveau cookie de 365 jours est émis. Une visite au moins une fois par an suffit donc à ne jamais ressaisir le mot de passe sur un même appareil.
- La clé de signature dérive du secret **et** du hash du mot de passe. Changer le mot de passe ou faire tourner `LOVESHIP_SESSION_SECRET` (puis redéployer) invalide toutes les sessions existantes, sur tous les appareils.
- Rien n'est écrit dans le `localStorage` pour l'authentification. Il ne contient que `loveship:v2:introductionSeen`, `loveship:v2:audioEnabled` et `loveship:v2:audioVolume`.

Tous les endpoints privés (`/api/content`, `/api/assets/*`) vérifient la session eux-mêmes et répondent avec `Cache-Control: private, no-store`.

## Remplacer les placeholders

Le contenu provisoire vit dans `server/content/placeholder.ts` (jamais envoyé au navigateur sans session). Les contenus définitifs ne vont **ni dans le dépôt, ni dans `public/`** : ils vont dans le store Vercel Blob privé. Un dossier local `private/` est prévu pour les préparer ; il est ignoré par Git.

### Textes, inscriptions et date

1. Copier la structure de `server/content/placeholder.ts` dans un fichier `private/loveship.json` conforme à `LoveshipContent` (`src/types/content.ts`).
2. Y écrire les textes définitifs et passer `"placeholder": false`.
3. L'envoyer :

```bash
npm run upload-asset -- content private/loveship.json
```

| Champ                             | Contenu                                                                                 |
| --------------------------------- | --------------------------------------------------------------------------------------- |
| `recipient`, `sender`             | Prénoms affichés sur la carte souvenir                                                  |
| `anniversaryDate`                 | Date de la carte, en texte libre affiché tel quel. `null` affiche un libellé provisoire. À répéter dans ce fichier : il remplace entièrement le placeholder |
| `introduction.envelopeText`       | Inscription de l'enveloppe ivoire                                                       |
| `letter`                          | Blocs ordonnés de la lettre (voir ci-dessous)                                           |
| `transition.content`              | Phrase de transition vers la seconde enveloppe                                          |
| `promise.envelopeText`            | Inscription de l'enveloppe bordeaux                                                     |
| `promise.content`                 | Promesse ; paragraphes séparés par une ligne vide                                       |
| `promise.signature`               | Signature finale                                                                        |
| `bouquet.lily`, `bouquet.gerbera` | `assetId`, `alt` et, facultatifs, `width` / `height` (px) de chaque fleur               |
| `bouquet.final`                   | Obligatoire : bouquet composé (les deux fleurs liées par un fil doré), même forme       |
| `audio.layers`                    | Couches musicales disponibles (vide = silence)                                          |

Blocs de la lettre :

- `text` : un paragraphe. `poetry` : une strophe, un vers par ligne (`\n`).
- `mood` (facultatif, sur un bloc de texte) : `playful`, `tender`, `intimate`, `admiring` ou `luminous`. Il fait évoluer la lumière de la page et la musique à partir de ce bloc.
- `photograph` et `watercolor` : `assetId` et `alt` (texte alternatif lu par les lecteurs d'écran). Facultatifs : `width` / `height` (px du fichier servi, ils réservent le ratio avant le chargement) et `widths` (largeurs des variantes réduites disponibles, voir ci-dessous).

La phrase de l'écran d'accès (« Notre histoire continue. ») est affichée avant toute session : elle se trouve dans `src/config/index.ts` et ne doit rien contenir de personnel.

### Images

Chaque ressource se remplace indépendamment, par son identifiant. Tant qu'un identifiant n'a pas de fichier dans le Blob, son placeholder public est servi.

Les originaux (PNG) vivent dans `assets/` : `memories/1..6.png`, `aquarelles/1..6.png` et `flowers/{lys,gerbera,bouquet}.png`. Ce dossier est privé, ignoré par Git, et jamais modifié par les scripts. La correspondance fichier → identifiant est la table en tête de `scripts/optimize-images.ts`.

```bash
brew install webp                      # une fois : fournit cwebp et dwebp
npm run optimize-images                # assets/ -> private/assets/, aucun accès réseau
npm run optimize-images -- --upload    # idem, puis envoie private/assets/*.webp vers le Blob privé
```

Le script produit, pour chaque identifiant, `<id>.webp` à la résolution d'origine (jamais agrandie) et des variantes réduites `<id>@<largeur>.webp` (photographies 640 et 960 px, aquarelles 768 et 1152 px ; une variante n'existe que si elle est nettement plus petite que l'original, donc `photo-londres`, en portrait, n'a que 640 px). Les fleurs n'ont pas de variante : WebP sans perte, alpha conservé. Il redécode ensuite chaque fichier pour vérifier les dimensions, contrôle la transparence des fleurs (boîte du contenu, marges, fond résiduel) et écrit `private/assets/dimensions.json` (dimensions, `widths` et boîte des fleurs de chaque identifiant). Il s'arrête en erreur à la moindre vérification manquée. `--upload` publie chaque fichier sous `assets/<nom sans extension>` (`assets/<id>` et `assets/<id>@<largeur>`).

Variantes : `GET /api/assets/<id>?w=<largeur>` sert `assets/<id>@<largeur>` et, si elle n'existe pas, `assets/<id>`. Un `w` qui n'est pas un entier de 100 à 9999 est ignoré. Le champ `widths` du bloc de la lettre liste les largeurs disponibles : il doit refléter ce que le script a produit (`dimensions.json`).

En développement (`VERCEL` absent), si le Blob ne renvoie rien, le serveur sert directement `private/assets/<id>@<largeur>.webp` puis `private/assets/<id>.webp` quand ils existent, toujours derrière la session : on voit les vraies images sans rien envoyer. Un seul fichier peut aussi être remplacé à la main :

```bash
npm run upload-asset -- photo-versailles private/assets/photo-versailles.webp
```

| Identifiant                 | Emplacement                                                |
| --------------------------- | ---------------------------------------------------------- |
| `photo-versailles`          | Premier voyage à Versailles (`memories/1.png`)             |
| `photo-velo`                | Première balade à vélo (`memories/2.png`)                  |
| `photo-londres`             | Premier voyage à Londres (`memories/3.png`, portrait)      |
| `photo-bretagne`            | Premières vacances en Bretagne (`memories/4.png`)          |
| `photo-aujourdhui`          | Notre couple aujourd'hui (`memories/5.png`)                |
| `photo-commencement`        | Le souvenir de nos débuts (`memories/6.png`)               |
| `aquarelle-repas`           | La complicité en cuisine (`aquarelles/1.png`)              |
| `aquarelle-film`            | Un film sous le plaid (`aquarelles/2.png`)                 |
| `aquarelle-jeux`            | Une soirée de jeux vidéo (`aquarelles/3.png`)              |
| `aquarelle-astronomie-lego` | La construction du LEGO de la Voie lactée (`aquarelles/4`) |
| `aquarelle-tendresse`       | La tendresse silencieuse (`aquarelles/5.png`)              |
| `aquarelle-horizon`         | Tous nos lendemains (`aquarelles/6.png`)                   |
| `fleur-lys`                 | Lys blanc avec sa tige, fond transparent (`flowers/lys`)   |
| `fleur-gerbera`             | Gerbera rose poudré, tige, fond transparent                |
| `fleur-bouquet`             | Les deux fleurs liées par un fil doré, fond transparent    |

Formats acceptés pour un envoi manuel : AVIF, WebP, PNG, JPEG, SVG. Le ratio d'origine est respecté. `fleur-bouquet` est référencé par `bouquet.final` (obligatoire).

Pour ajouter, retirer ou déplacer une image, modifier les blocs de `letter` : seuls les identifiants référencés par le contenu peuvent être servis.

## Musique

Sans fichier audio, le site est silencieux : aucun contrôle n'est affiché et aucune requête audio n'est émise.

La composition est livrée en cinq pistes instrumentales de 240 s (`piano`, `guitar`, `drums`, `bass`, `other`), jouées ensemble et dosées selon la progression du récit. La piste `vocals` est quasi silencieuse : elle n'est ni encodée, ni envoyée, ni chargée.

1. Déposer les WAV d'origine dans `assets/audio/` (ignoré par git, jamais modifié), puis encoder :

```bash
npm run encode-audio
```

Le script (macOS, `afconvert`) écrit dans `private/audio/` les cinq pistes en AAC-LC 192 kbps, 44,1 kHz, stéréo, plus `mix.m4a`, la somme des cinq à gain unité. Il n'applique ni gain, ni normalisation, ni coupe. Chaque fichier est redécodé et comparé à sa source : même nombre d'échantillons et décalage nul, sinon le script échoue.

2. Envoyer les six fichiers dans le Blob privé :

```bash
npm run upload-asset -- audio-piano private/audio/piano.m4a
```

```bash
npm run upload-asset -- audio-guitar private/audio/guitar.m4a
```

```bash
npm run upload-asset -- audio-drums private/audio/drums.m4a
```

```bash
npm run upload-asset -- audio-bass private/audio/bass.m4a
```

```bash
npm run upload-asset -- audio-other private/audio/other.m4a
```

```bash
npm run upload-asset -- audio-mix private/audio/mix.m4a
```

3. Les déclarer dans le contenu (`private/loveship.json`), puis renvoyer celui-ci :

```json
"audio": {
	"layers": [
		{ "id": "piano", "assetId": "audio-piano" },
		{ "id": "guitar", "assetId": "audio-guitar" },
		{ "id": "drums", "assetId": "audio-drums" },
		{ "id": "bass", "assetId": "audio-bass" },
		{ "id": "other", "assetId": "audio-other" }
	],
	"fallback": { "assetId": "audio-mix" }
}
```

Les fichiers ne sont servis que par `/api/assets/:id`, derrière la session.

### Mixage

Tout se règle dans `src/config/audio.ts` : les profils de mixage (un gain par piste, valeurs provisoires), la correspondance entre la progression du récit et les profils, les durées de fondu et le limiteur.

| Moment du récit                         | Profil           |
| --------------------------------------- | ---------------- |
| Première enveloppe                      | `introduction`   |
| Lettre, ambiance `playful`              | `complicity`     |
| Lettre, à partir de l'ambiance `tender` | `tenderness`     |
| Seconde enveloppe                       | `secondEnvelope` |
| Promesse                                | `promise`        |
| Bouquet et carte souvenir               | `bouquet`        |

- Les pistes partent au même instant sur l'horloge d'un seul `AudioContext`, chacune avec son gain, puis passent par un gain général et un limiteur. La somme des cinq pistes à gain unité culmine à −0,2 dBFS : aucun profil ne sature, le limiteur n'est qu'une sécurité.
- Un changement de profil est une rampe de 6 s depuis le niveau courant. La progression ne recule jamais : remonter dans la lettre ne change pas la musique.
- Un profil ne fait que doser ce que la composition joue. Le piano est seul pendant les 40 premières secondes, la guitare entre vers 0:40, la batterie vers 0:50, la basse vers 1:00, le reste vers 1:30 : avant ces instants, monter une piste ne fait rien entendre.
- La pièce se termine par un fondu jusqu'au silence et reprend au piano seul : elle boucle à 240 s exactement, sans raccord artificiel.
- Pause, onglet masqué et reprise suspendent le contexte entier : les pistes restent alignées.
- La musique est activée par défaut et démarre dès le mot de passe accepté : le contexte audio est débloqué dans le geste d'envoi du formulaire, puis les pistes se chargent à l'affichage de la page. Lors d'une visite de retour avec session déjà ouverte, elle part au premier clic, appui ou touche, les navigateurs interdisant tout son sans geste. Couper la musique et le volume sont mémorisés.

### Mémoire

Une piste décodée occupe environ 85 à 92 Mo (240 s, stéréo, 32 bits flottants), soit 425 à 460 Mo pour les cinq : trop pour Safari iOS et les téléphones modestes. Sur iPhone, iPad et Android à 4 Go ou moins, le site charge donc uniquement `fallback` (environ 90 Mo décodés) : la composition d'origine, sans mixage adaptatif. Le même repli sert si aucune piste n'a pu être décodée.

### Banc d'essai (développement)

`npm run dev`, puis `/?audio-bench&real` joue les fichiers de `private/audio/` et permet d'essayer chaque profil ; `&mix` joue le repli, `&offset=230` démarre dix secondes avant la boucle. Le banc affiche la durée décodée de chaque piste : à contrôler dans Safari et Firefox, dont le décodeur AAC peut conserver 2112 échantillons d'amorce (le moteur décale alors les points de boucle).

### Conclusion florale (développement)

Tous les réglages (ancres des têtes, poses de départ, fil doré, durées, courbes) sont dans `src/config/finale.ts`. `npm run dev`, puis `/?finale-bench` joue la scène et la carte sans authentification, avec les images de `assets/flowers/` ; « Rejouer » relance la scène. Pour figer un instant : `gsap.getById('finale').pause().time(6)` dans la console.

## Déploiement sur Vercel

Rien n'est déployé automatiquement par ce dépôt. Étapes manuelles, dans l'ordre :

1. **Projet** : importer le dépôt dans Vercel (préréglage Vite, commande `npm run build`, dossier `dist`). Les fichiers de `api/` deviennent des Functions ; `vercel.json` gère le repli SPA, le routage `/api/assets/:id` et l'en-tête `X-Robots-Tag: noindex, nofollow`.
2. **Variables** : Project Settings → Environment Variables → ajouter `LOVESHIP_PASSWORD_HASH` et `LOVESHIP_SESSION_SECRET` pour Production et Preview (utiliser un mot de passe différent en Preview si l'on veut).
3. **Blob privé** : Storage → Create Storage → Blob → **Private**, puis connecter le store au projet. L'accès privé se choisit à la création et ne se change pas ensuite. Pour envoyer des fichiers depuis sa machine : `vercel env pull .env.local`, ou copier le jeton du store dans `BLOB_READ_WRITE_TOKEN`.
4. **Firewall** (anti-bruteforce) : Projet → Firewall → ⋯ → Configure → Add New… → Rule.
   - Si : `Request Path` _Equals_ `/api/auth/login` **ET** `Method` _Equals_ `POST`
   - Alors : **Rate Limit**, Fixed Window, fenêtre `600` secondes, limite `5` requêtes, clé `IP`, action `429`
   - Save Rule → Review Changes → Publish
5. **Preview d'abord** : déployer sur une URL de preview et valider la liste ci-dessous avant toute mise en production.

### À valider sur le déploiement preview

Ces points dépendent de la plateforme et n'ont pas pu être vérifiés en local :

- les imports `.js` de `api/` vers `server/` se résolvent (sinon : erreur `ERR_MODULE_NOT_FOUND` dans les journaux) ;
- `/api/assets/photo-versailles` répond bien après connexion (rewrite `/api/assets/:id`) et renvoie 401 sans session ;
- le store Blob est lu via OIDC sans jeton ;
- les requêtes `Range` sur l'audio privé (déplacement dans la piste) : le serveur les relaie, mais Vercel ne documente pas leur prise en charge pour les blobs privés. Le moteur audio télécharge chaque couche en entier, donc la lecture ne dépend pas de ce point ;
- la règle Firewall : six mauvais mots de passe en moins de dix minutes doivent donner un 429.

## Limites du forfait Hobby

Vérifiées dans la documentation Vercel le 24 novembre 2026 :

- **Firewall** : une seule règle de limitation de débit par projet, fenêtre fixe de 10 minutes au maximum, clé IP. La configuration souhaitée (5 tentatives / 10 minutes) est donc possible. Deux réserves : les compteurs sont tenus par région, et le blocage prolongé au-delà de la fenêtre (« persistent actions ») est réservé aux forfaits payants. Le refus dure donc jusqu'à la fin de la fenêtre en cours. La règle se configure uniquement dans le dashboard, pas dans `vercel.json`. Elle compte toutes les requêtes de connexion, y compris les réussies.
- **Blob** : 1 Go de stockage, 10 000 opérations simples et 2 000 avancées par mois, 10 Go de transfert. En cas de dépassement, le service est suspendu 30 jours. Parcourir le store dans le dashboard consomme des opérations avancées.
- **Functions** : 12 par déploiement (5 utilisées), 1 million d'invocations par mois, réponses de plus de 4,5 Mo uniquement en streaming (c'est le cas des ressources).
- **Usage** : le forfait Hobby est réservé à un usage personnel et non commercial.

Chaque image ou couche audio passe par une Function et une lecture Blob. Pour deux lecteurs, on reste très loin des quotas. Aucun service payant n'est nécessaire.

## Archivage

Pour conserver Loveship indépendamment de Vercel :

1. **Code** : `git bundle create loveship.bundle --all` produit un fichier unique contenant tout l'historique.
2. **Contenus** : conserver le dossier `private/` (le `loveship.json` et les fichiers d'origine des images et de la musique). Si la source locale a été perdue, les télécharger depuis Storage → le store Blob dans le dashboard Vercel.
3. **Secrets** : noter le mot de passe en lieu sûr. Le hash et le secret de session se régénèrent, ils n'ont pas à être archivés.
4. Ranger le tout (bundle, `private/`, une copie de ce README) dans une archive chiffrée, sur deux supports.

**Faire revivre le projet ailleurs** : la partie cliente est un site statique (`dist/`). La partie serveur tient en cinq handlers au standard Web (`Request` → `Response`) qui tournent sur tout hébergeur Node, Deno ou Bun ; le plugin de `vite.config.ts` montre comment les brancher sur un serveur HTTP Node. La seule dépendance à Vercel est la lecture du Blob dans `server/content/load.ts` et `server/content/assets.ts` : la remplacer par une lecture de fichiers du dossier `private/` suffit.

**Version hors ligne** : la carte souvenir exportée en PNG depuis le site est le souvenir autonome le plus simple à conserver.

## Code historique

L'ancien parcours de la Saint-Valentin (intro, trois énigmes, lettre) est conservé tel quel dans `src/legacy/`. Il ne fait pas partie de la nouvelle expérience et n'est **pas inclus dans le build de production**. Pour le revoir en développement : `npm run dev`, puis ouvrir `http://localhost:5173/?legacy`.

Les évolutions sont consignées dans le [CHANGELOG](CHANGELOG.md).
