const CACHE_NAME = 'chess-timer-v61';
const FILES_TO_CACHE = [
    './',
    './index.html',
    './style.css',
    './i18n.js',
    './manifest.json',
    './icon.png',
    './js/main.js',
    './js/state.js',
    './js/hooks.js',
    './js/core.js',
    './js/audio.js',
    './js/timer.js',
    './js/players.js',
    './js/history.js',
    './js/tournament.js',
    './js/statistics.js',
    './js/results.js',
    './js/settings.js',
    './js/backup.js',
    './js/animations.js',
    './js/accessibility.js',
    './js/minigames.js',
    './js/notationTrainer.js',
    './js/chess.js',
    './js/cointoss.js',
    './js/avatarImage.js',
    './js/logic/streak.js',
    './js/logic/coords.js',
    './js/logic/notation.js',
    './js/logic/chess.js',
    './js/logic/cointoss.js',
    './js/logic/avatars.js',
    './js/logic/elo.js',
    './js/logic/tournament.js',
    './js/logic/stats.js',
    './js/logic/history.js',
    './js/logic/review.js'
];

self.addEventListener('install', (event) => {
    self.skipWaiting();
    event.waitUntil(
        caches.open(CACHE_NAME).then((cache) => cache.addAll(FILES_TO_CACHE))
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then((keys) => Promise.all(
                keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
            ))
            .then(() => self.clients.claim())
    );
});

// Lädt bei Internetverbindung immer die neueste Version (HTTP-Cache wird revalidiert)
// und nutzt nur bei Offline-Fehler den aktuellen Cache.
self.addEventListener('fetch', (event) => {
    if (event.request.method !== 'GET') return;
    event.respondWith(
        fetch(event.request, { cache: 'no-cache' })
            .then((response) => {
                if (response && response.ok && new URL(event.request.url).origin === self.location.origin) {
                    const resClone = response.clone();
                    caches.open(CACHE_NAME).then((cache) => cache.put(event.request, resClone));
                }
                return response;
            })
            .catch(() =>
                caches.open(CACHE_NAME).then((cache) => cache.match(event.request))
                    .then((cached) => cached || Response.error())
            )
    );
});
