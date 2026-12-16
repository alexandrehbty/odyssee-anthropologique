# L'Homme et la Mer : Une Odyssée Anthropologique

Application web statique et progressive (*Progressive Web App*) dédiée aux relations entre les sociétés humaines et l'océan à travers le temps et l'espace. Conçue selon une architecture **V2 Static-First & FAIR**, elle fonctionne sans serveur applicatif ni dépendance au CDN Tailwind en production.

## Aperçu et fonctionnalités

* **Navigation multipages** :
  * **Accueil (`index.html`)** : point d'entrée de l'odyssée et accès aux différentes explorations.
  * **Globe 3D (`pages/globe.html`)** : visualisation interactive (`globe.gl`) associée à une frise chronologique et à l'affichage des dates (FR et `BCE / CE`).
  * **Musée Virtuel (`pages/musee.html`)** : consultation des notices d'œuvres (`#1..#15`), comparaison (`?compare=...`), fiches détaillées, repères visuels, bibliographie et exports structurés (citations APA 7 / Chicago, JSON / CSV).
  * **Le Projet (`pages/projet.html`)** : présentation méthodologique, démarche scientifique et cadre du projet.
* **Bilinguisme FR / EN** : bascule persistante entre le français et l'anglais sur l'interface, les époques, le corpus et les exports.
* **Approche Static-First & PWA** : données locales au format JSON (`data/`), feuille de style compilée localement (`assets/css/tailwind.min.css`), manifeste (`manifest.json`), icônes (`favicon.ico`, `assets/img/home/icon-192.png`, `assets/img/home/icon-512.png`) et mise en cache hors-ligne via Service Worker (`sw.js`).

## Structure du projet

```text
odyssee-anthropologique/
├── assets/
│   ├── audio/          # Fichiers audio (emplacements réservés à compléter)
│   ├── css/            # tailwind.min.css (généré) et theme.css
│   ├── docs/           # Documents de référence et exports (PDF, CSV)
│   ├── img/            # Icônes PWA et illustrations des œuvres
│   ├── textures/       # Textures du globe (emplacements réservés à compléter)
│   └── vendor/         # Librairies locales (dont globe.gl.min.js)
├── data/               # Corpus JSON, périodes, thèmes, traductions UI et géoJSON
├── pages/              # Vues secondaires (globe.html, musee.html, projet.html)
├── src/
│   ├── css/input.css   # Point d'entrée Tailwind CSS
│   └── js/             # Modules core, globe et museum
├── index.html          # Page d'accueil
├── manifest.json       # Métadonnées PWA
├── sw.js               # Service Worker pour le cache et le mode hors-ligne
├── tailwind.config.js  # Configuration Tailwind CSS
└── package.json        # Scripts de compilation CSS
```

## Installation et exécution en local

### 1. Installer les dépendances et compiler Tailwind CSS

Depuis la racine du dépôt :

```powershell
npm install
npm run build:css
```

Cette commande génère `assets/css/tailwind.min.css` à partir de `src/css/input.css` et de `tailwind.config.js`.

### 2. Lancer un serveur statique local

Les requêtes `fetch` vers les fichiers JSON et l'enregistrement du Service Worker nécessitent un serveur HTTP local :

```powershell
python -m http.server 8000
```

Ouvrez ensuite `http://localhost:8000/` dans votre navigateur.

## Déploiement

Le dépôt est prêt pour un hébergement statique tel que **GitHub Pages** (publication depuis la branche `main` à la racine `/`).

## Licence

Ce projet est distribué sous licence **MIT**. Consultez le fichier [LICENSE](LICENSE) pour plus de détails.