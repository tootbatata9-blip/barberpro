# BarberPro — Système de Gestion de Salon (Electron)

## Installation

```bash
npm install
```

## Lancer en mode développement (Electron + rechargement à chaud)

```bash
npm run electron:dev
```

Cela lance Vite (serveur de dev) puis ouvre une fenêtre Electron qui pointe
vers ce serveur.

## Lancer juste le web (sans Electron, pour debug rapide dans le navigateur)

```bash
npm run dev
```

## Construire l'application desktop (.exe / .AppImage / .dmg)

```bash
npm run electron:build
```

Le résultat (installateur) se trouve dans le dossier `release/`.

## Notes

- Toutes les données (clients, services, coiffeurs, rendez-vous, caisse,
  paramètres) sont sauvegardées automatiquement dans une **vraie base de
  données SQLite** (`barberpro.db`), stockée dans le dossier de données de
  l'application (`app.getPath('userData')` — ex: `%APPDATA%/BarberPro` sous
  Windows). Ce fichier persiste après fermeture, redémarrage et mise à jour
  de l'app.
- Si l'app tourne dans un simple navigateur (`npm run dev`, sans Electron),
  elle utilise automatiquement `localStorage` à la place — utile pour le
  développement rapide, mais sans les avantages de SQLite.
- Une ancienne installation qui utilisait encore `localStorage` verra ses
  données migrées automatiquement vers SQLite au premier lancement après
  cette mise à jour — rien n'est perdu.
- **Sauvegarde manuelle** : pour sauvegarder ou transférer les données d'un
  salon, il suffit de copier le fichier `barberpro.db` (fermer l'app avant).
- L'application démarre complètement vide (aucun client/service/coiffeur de
  démonstration) — toutes les données affichées seront celles que vous
  créez vous-même.

## Important : module natif SQLite

`better-sqlite3` est un module natif (code C++ compilé). À chaque
`npm install`, le script `postinstall` (`electron-builder install-app-deps`)
le recompile automatiquement pour la version d'Electron utilisée. Si vous
obtenez une erreur du type *"was compiled against a different Node.js
version"*, lancez :

```bash
npx electron-builder install-app-deps
```

Sur Windows, la compilation nécessite les **Build Tools for Visual Studio**
(C++) ; sur macOS, les **Command Line Tools** (`xcode-select --install`) ;
sur Linux, `build-essential` et `python3`. Ces outils ne sont nécessaires
que sur la machine où vous développez/construisez l'app — les utilisateurs
finaux qui installent le `.exe`/`.dmg`/`.AppImage` n'ont besoin de rien.

- Langue par défaut : Français. Vous pouvez passer à l'arabe depuis
  Paramètres → Personnalisation.
- Devise par défaut : DA (Dinar Algérien). Modifiable depuis
  Paramètres → Informations Salon.
- Mode sombre par défaut, avec un mode clair disponible dans
  Paramètres → Personnalisation.

## Construire la version Mac (.dmg) sans posséder de Mac

Apple n'autorise la création d'un `.dmg` que depuis un vrai macOS. Ce dépôt
inclut un workflow GitHub Actions (`.github/workflows/build-desktop.yml`)
qui utilise un Mac virtuel gratuit fourni par GitHub pour le faire à votre
place — ainsi que les versions Windows et Linux, en bonus.

### Étapes (à faire une seule fois)

1. Créez un compte sur [github.com](https://github.com) si besoin.
2. Créez un nouveau dépôt (bouton **New repository**), vide, sans README.
3. Dans le dossier du projet :
   ```bash
   git init
   git add .
   git commit -m "Initial commit"
   git remote add origin https://github.com/VOTRE-NOM/barber-system.git
   git branch -M main
   git push -u origin main
   ```

### Pour lancer une construction (à chaque nouvelle version)

- Soit vous faites `git push` sur `main` (se déclenche automatiquement),
- Soit sur GitHub : onglet **Actions** → **Build Desktop App** →
  **Run workflow**.

Après ~5-10 minutes, ouvrez le run terminé → section **Artifacts** en bas
de page → téléchargez `BarberPro-mac` (contient le `.dmg`), ainsi que
`BarberPro-windows` et `BarberPro-linux` si besoin.

⚠️ Le dépôt GitHub ne doit contenir que le **code source** — jamais le
fichier `barberpro.db` d'un client. Le `.gitignore` fourni l'exclut déjà
automatiquement.

## Version 2.0 : maintenant un site web (PWA), plus besoin d'Electron

Depuis la version 2.0.0, l'application est un **PWA** (Progressive Web
App) : un vrai site web qui s'ouvre dans le navigateur (téléphone ou
ordinateur), s'installe sur l'écran d'accueil comme une app, et **continue
de fonctionner sans connexion internet** une fois ouvert au moins une
fois. Les données sont stockées dans le navigateur via IndexedDB (pas de
limite pratique de taille, contrairement à `localStorage`).

### Comment tester en local

```bash
npm install
npm run build
npm run preview
```

Ouvrez le lien affiché (ex: `http://localhost:4173`) — c'est exactement
ce que verra un client une fois le site publié.

### Comment publier le site (gratuit)

Le dossier `dist/` généré par `npm run build` est un site statique — il
n'a besoin d'aucun serveur backend, aucune base de données en ligne.
Vous pouvez l'héberger gratuitement sur, par exemple :

- **Netlify** (netlify.com) : glissez-déposez le dossier `dist/` sur
  app.netlify.com/drop — publié en quelques secondes, avec HTTPS
  automatique (obligatoire pour qu'un PWA fonctionne hors-ligne).
- **Vercel** (vercel.com) : `npx vercel --prod` depuis le dossier du
  projet, ou import du dépôt GitHub directement sur vercel.com.
- **GitHub Pages** : gratuit si le dépôt GitHub est déjà en place
  (voir section précédente).
- Ou n'importe quel hébergement web classique du client (OVH, o2switch,
  etc.) — il suffit d'uploader le contenu de `dist/` par FTP.

Une fois en ligne, le client ouvre le lien sur son téléphone → menu du
navigateur → **"Ajouter à l'écran d'accueil"** — l'app apparaît alors
comme une icône normale, en plein écran, sans barre d'adresse.

### Ce qui a changé par rapport à la version Electron (1.x)

- Plus besoin d'installer un `.exe`/`.dmg` — un simple lien suffit.
- Les données vivent dans le navigateur du téléphone/ordinateur utilisé
  (IndexedDB), pas dans un fichier `.db` séparé. **Chaque navigateur/
  appareil a sa propre copie des données** — ce n'est pas synchronisé
  entre plusieurs appareils automatiquement (cohérent avec la vente
  "un poste, une licence" demandée au départ).
- Le tiroir-caisse physique (port série) ne fonctionne que dans la
  version Electron — un navigateur web n'a pas accès au matériel série.
  Le bouton "Tester le tiroir-caisse" dans Paramètres affichera un
  message l'indiquant si utilisé depuis le site.
- Les dossiers `electron/` et les scripts `electron:*` restent présents
  dans le projet si vous souhaitez un jour reconstruire la version
  bureau, mais ne sont plus nécessaires pour le site.

### ⚠️ Limitation connue à corriger si besoin

L'interface (barre latérale fixe de 240px) a été conçue à l'origine pour
un écran d'ordinateur. Elle reste utilisable sur téléphone mais n'est pas
encore réorganisée pour un petit écran (ex: menu du bas au lieu d'une
barre latérale). Si l'usage principal est sur téléphone, il est
recommandé de faire adapter l'interface en une prochaine étape.

