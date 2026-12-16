/**
 * sw.js — Service Worker (Architecture V2 Static-First & 100 % hors-ligne)
 * Met en cache l'ensemble des pages, données JSON, modules ES6 et assets locaux
 * afin de garantir un fonctionnement résilient hors connexion.
 */

const CACHE_VERSION = 'odyssee-v2-2026-12';

const CORE_ASSETS = [
    './',
    './index.html',
    './manifest.json',
    './pages/globe.html',
    './pages/musee.html',
    './pages/projet.html',
    './data/corpus.json',
    './data/periods.json',
    './data/themes.json',
    './data/ui-i18n.json',
    './data/geo/countries-110m.geojson',
    './assets/css/theme.css',
    './assets/css/tailwind.min.css',
    './assets/vendor/globe.gl.min.js',
    './src/js/core/data-loader.js',
    './src/js/core/i18n.js',
    './src/js/core/layout.js',
    './src/js/core/pwa-register.js',
    './src/js/globe/globe-engine.js',
    './src/js/globe/sea-level-blend.js',
    './src/js/museum/museum-spa.js',
    './src/js/museum/image-hotspots.js',
    './src/js/museum/comparator.js',
    './src/js/museum/audio-player.js',
    './src/js/museum/citation-export.js',
];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches
            .open(CACHE_VERSION)
            .then((cache) =>
                Promise.allSettled(
                    CORE_ASSETS.map((url) =>
                        cache.add(new Request(url, { cache: 'reload' })).catch(() => null)
                    )
                )
            )
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches
            .keys()
            .then((keys) =>
                Promise.all(
                    keys
                        .filter((key) => key !== CACHE_VERSION)
                        .map((key) => caches.delete(key))
                )
            )
            .then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', (event) => {
    const { request } = event;
    if (request.method !== 'GET') return;

    const url = new URL(request.url);
    const isSameOrigin = url.origin === self.location.origin;

    if (!isSameOrigin) {
        // Pour les ressources externes optionnelles (polices / CDN si non rapatriés) : réseau puis cache
        event.respondWith(
            fetch(request)
                .then((res) => {
                    if (res && res.ok) {
                        const clone = res.clone();
                        caches.open(CACHE_VERSION).then((c) => c.put(request, clone)).catch(() => { });
                    }
                    return res;
                })
                .catch(() => caches.match(request))
        );
        return;
    }

    // Stratégie Cache-First pour l'autonomie hors-ligne sur l'origine du site
    event.respondWith(
        caches.match(request, { ignoreSearch: true }).then((cached) => {
            if (cached) {
                return cached;
            }

            return fetch(request)
                .then((networkRes) => {
                    if (networkRes && networkRes.ok && networkRes.type !== 'opaque') {
                        const clone = networkRes.clone();
                        caches.open(CACHE_VERSION).then((c) => c.put(request, clone)).catch(() => { });
                    }
                    return networkRes;
                })
                .catch(async () => {
                    if (request.mode === 'navigate') {
                        return (await caches.match('./index.html')) || Response.error();
                    }
                    return Response.error();
                });
        })
    );
});
