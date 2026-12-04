# Changelog

Toutes les évolutions notables du projet sont consignées ici.
Format inspiré de [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/), versions selon [SemVer](https://semver.org/lang/fr/).

## [Non publié]

## [2.1.0] - 2026-12-04

La lettre est prête à être offerte : vraies images, musique à cinq pistes, conclusion florale à l'aquarelle, promesse en feuille modale. Les textes définitifs restent hors du dépôt, dans le Blob privé.

### Ajouté

- Images définitives : `npm run optimize-images` convertit les originaux en WebP, produit des variantes réduites et vérifie chaque fichier ; `GET /api/assets/<id>?w=<largeur>` sert la variante, et les images de la lettre utilisent `srcset` et réservent leur ratio avant le chargement.
- En développement, les images de `private/assets/` sont servies derrière la session quand le Blob ne renvoie rien.
- Musique : cinq pistes synchronisées (`piano`, `guitar`, `drums`, `bass`, `other`) dosées par un profil de mixage à chaque moment du récit, limiteur de sécurité, et mixage unique de repli (`audio.fallback`) sur les appareils à mémoire limitée. `npm run encode-audio` encode et contrôle les pistes.
- Conclusion florale à l'aquarelle : le lys et le gerbera se rejoignent puis laissent place au bouquet lié (`bouquet.final`, désormais obligatoire). Tous les réglages sont dans `src/config/finale.ts`.
- Aquarelle `aquarelle-tendresse`, et révélation des aquarelles en tache qui s'étend.
- Bancs d'essai de développement : `?audio-bench` et `?finale-bench`.
- Ouverture programmée : avant le 6 décembre 2026 à minuit (heure de l'appareil), seul le compte à rebours s'affiche. À zéro, la page bascule d'elle-même sur le site (écran d'accès sans session ouverte), et le compte à rebours ne réapparaît plus.
- Date de la carte souvenir : 06 décembre 2026.
- `npm run lint:fix`.

### Modifié

- La promesse s'ouvre en feuille modale. La refermer (bouton ou Échap) lance le bouquet ; un onglet sur le bord droit permet de la relire.
- La musique est activée par défaut et démarre dès le mot de passe accepté ; seul un choix explicite la coupe.
- Les couches audio `texture`, `harmony` et `pads` sont remplacées par `guitar`, `drums`, `bass` et `other`.
- Les aquarelles du bouquet se préchargent dès la seconde enveloppe, et le bouquet n'est monté qu'à son étape.
- README : pipeline des images, musique et mixage, mémoire, bancs d'essai.
- `@vercel/blob` déclaré en `^2.4.0`.

### Supprimé

- Bouton « Entrer quand même » de l'écran d'attente : il menait à l'ancien parcours, absent du build de production.
- Tiges et fil du bouquet dessinés en SVG (`src/components/bouquet/geometry.ts`), remplacés par les aquarelles.

## [2.0.0] - 2026-11-25

Loveship devient une lettre vivante et privée : l'ancien parcours à énigmes laisse la place à une expérience protégée par mot de passe, entièrement fonctionnelle avec des contenus provisoires.

### Ajouté

- Nouvelle expérience privée : écran d'accès par mot de passe, enveloppe ivoire, lettre révélée au fil de la lecture, seconde enveloppe et promesse, conclusion florale, carte souvenir exportable en PNG.
- Couche serveur (Vercel Functions) : mot de passe vérifié côté serveur (scrypt), session signée de 365 jours en cookie `HttpOnly`, contenus et ressources servis uniquement avec une session valide.
- Contenus définitifs prévus dans Vercel Blob privé, avec repli sur des placeholders génériques ; scripts `hash-password` et `upload-asset`.
- Moteur audio Web Audio à couches synchronisées, silencieux tant qu'aucune musique n'est fournie.
- Tests (`npm test`), manifest PWA, polices locales, désactivation de l'indexation.

### Modifié

- L'ancien parcours de la Saint-Valentin est déplacé dans `src/legacy/` : consultable en développement (`?legacy`), absent du build de production.
- README réécrit : variables d'environnement, sessions, remplacement des placeholders, musique, déploiement, limites du forfait Hobby, archivage.
- Mises à jour : Biome 2.6, GSAP 3.15, `@types/leaflet` 1.9.22.
- Configuration Biome migrée vers le format 2.6 (`preset` à la place de `recommended`).

### Corrigé

- `npm run lint` passe de nouveau : `dist/` est exclu de Biome (le lint échouait après chaque build) et `riddle3.tsx` est reformaté.

## [1.0.0] - 2026-11-22

Première version stable : le parcours complet (intro, trois énigmes, lettre) fonctionne sur ordinateur et sur mobile.

### Ajouté

- Énigme 3 : choix entre Orion (mini-jeu), Cassiopée et la Grande Ourse.
- Menu « Revivre le voyage », disponible une fois la lettre ouverte.

### Corrigé

- Énigme 1 : les fonds de carte s'affichent de nouveau (passage de CARTO, désormais soumis à clé d'API, à OpenStreetMap).
- Énigme 3 : Cassiopée et la Grande Ourse ne bloquent plus le jeu, le bouton pour continuer apparaît.
- Énigme 3 : à la victoire, seul le cœur des étoiles devient doré et leurs noms restent lisibles.
- Conclusion : l'enveloppe et le sceau tiennent dans l'écran sur mobile.
- Intro : le cœur caché reste accessible sur mobile.
- La page est déclarée en français (`lang="fr"`).

### Modifié

- Outil de build : Vite 8 officiel à la place de `rolldown-vite`.
- Mises à jour : Preact 11, TypeScript 7, Tailwind 4.3.

### Supprimé

- Vitest (aucun test dans le projet), police Montserrat inutilisée, tracé de lignes entre lieux jamais exécuté.

[Non publié]: https://github.com/Armanvr/loveship/compare/2.1.0...HEAD
[2.1.0]: https://github.com/Armanvr/loveship/compare/2.0.0...2.1.0
[2.0.0]: https://github.com/Armanvr/loveship/compare/1.0.0...2.0.0
[1.0.0]: https://github.com/Armanvr/loveship/releases/tag/1.0.0
