const CACHE_NAME = 'chess-timer-v10';
const FILES_TO_CACHE = [
    './',
    './index.html',
    './style.css',
    './script.js',
    './i18n.js',
    './manifest.json',
    './icon.png'
];

self.addEventListener('install', (event) => {
    self.skipWaiting();
    event.waitUntil(
        caches.open(CACHE_NAME).then((cache) => cache.addAll(FILES_TO_CACHE))
    );
});

// Lädt bei Internetverbindung die neueste Version und nutzt sonst den Offline-Speicher
self.addEventListener('fetch', (event) => {
    event.respondWith(
        fetch(event.request)
            .then((response) => {
                const resClone = response.clone();
                caches.open(CACHE_NAME).then((cache) => cache.put(event.request, resClone));
                return response;
            })
            .catch(() => caches.match(event.request))
    );
});
