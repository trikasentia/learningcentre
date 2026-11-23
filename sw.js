/* =========================================================================
   TRIKA SENTIA — SERVICE WORKER (NETWORK-FIRST STRATEGY)
   Aman untuk pengembangan lokal & siap untuk PWA saat deploy ke Netlify.
   ========================================================================= */

var CACHE_NAME = "trika-sentia-v1";
var CORE_ASSETS = [
    "./",
    "./index.html",
    "./style-base.css",
    "./style-public.css",
    "./style-portal.css",
    "./storage-local.js",
    "./auth-network.js",
    "./app-core.js",
    "./public-site.js",
    "./modul-siswa-mutasi.js",
    "./modul-absensi-jurnal.js",
    "./modul-admin-ops.js",
    "./modul-spp-keuangan.js",
    "./modul-manager-eval.js",
    "./modul-pdf-rapor.js",
    "./manifest.json",
    "./logo-trika.png",
    "./icon-192.png",
    "./icon-512.png"
];

self.addEventListener("install", function(event) {
    event.waitUntil(
        caches.open(CACHE_NAME).then(function(cache) {
            return cache.addAll(CORE_ASSETS).catch(function() {});
        })
    );
    self.skipWaiting();
});

self.addEventListener("activate", function(event) {
    event.waitUntil(
        caches.keys().then(function(keys) {
            return Promise.all(
                keys.map(function(key) {
                    if (key !== CACHE_NAME) return caches.delete(key);
                })
            );
        })
    );
    self.clients.claim();
});

self.addEventListener("fetch", function(event) {
    if (event.request.method !== "GET") return;
    event.respondWith(
        fetch(event.request)
            .then(function(networkRes) {
                if (networkRes && networkRes.status === 200) {
                    var resClone = networkRes.clone();
                    caches.open(CACHE_NAME).then(function(cache) {
                        cache.put(event.request, resClone);
                    });
                }
                return networkRes;
            })
            .catch(function() {
                return caches.match(event.request);
            })
    );
});