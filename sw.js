// CineGo önbellek ayarları
const PREFIX = "cinego-";

const SHELL = PREFIX + "shell-v1";
const DATA = PREFIX + "data-v1";
const IMAGES = PREFIX + "images-v1";


const ASSETS = [
    "./",
    "./index.html",
    "./style.css",
    "./app.js",
    "./manifest.webmanifest",
    "./icons/icon-192.png",
    "./icons/icon-512.png"
];



// API adresleri
const API_URLS = new Set([
    "https://api.tvmaze.com/shows?page=0",
    "https://ghibliapi.vercel.app/films"
]);

// 1. Kurulum: temel dosyaları önbelleğe al
self.addEventListener("install", event => {
    event.waitUntil(
        caches.open(SHELL).then(cache => cache.addAll(ASSETS))
    );

    self.skipWaiting();
});

// 2. Etkinleştirme: eski CineGo önbelleklerini temizle
self.addEventListener("activate", event => {
    event.waitUntil((async () => {
        const keys = await caches.keys();

        await Promise.all(
            keys
                .filter(key =>
                    key.startsWith(PREFIX) &&
                    ![SHELL, DATA, IMAGES].includes(key)
                )
                .map(key => caches.delete(key))
        );

        await self.clients.claim();
    })());
});

// 3. API istekleri: önce internet, hata olursa önbellek
async function networkFirst(request) {
    const cache = await caches.open(DATA);

    try {
        const response = await fetch(request);

        if (!response.ok) {
            throw new Error("Ağ yanıtı başarısız");
        }

        await cache.put(request, response.clone()).catch(() => {});

        return response;
    } catch {
        return await cache.match(request) ||
            new Response("[]", {
                status: 503,
                headers: {
                    "Content-Type": "application/json"
                }
            });
    }
}

// 4. Görseller: önce önbellek, yoksa internet
async function cacheFirst(request) {
    const cache = await caches.open(IMAGES);

    const saved = await cache.match(request);

    if (saved) return saved;

    try {
        const response = await fetch(request);

        if (response.ok || response.type === "opaque") {
            await cache.put(request, response.clone()).catch(() => {});
        }

        return response;
    } catch {
        return Response.error();
    }
}

// 5. İstekleri yönet
self.addEventListener("fetch", event => {
    const request = event.request;

    if (request.method !== "GET") return;

    const url = new URL(request.url);

    if (API_URLS.has(url.href)) {
        event.respondWith(networkFirst(request));
        return;
    }

    if (request.destination === "image") {
        event.respondWith(cacheFirst(request));
        return;
    }

    if (url.origin === self.location.origin) {
        event.respondWith(
            caches.match(request).then(saved =>
                saved || fetch(request)
            )
        );
    }
});