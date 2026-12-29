/* =========================================================================
   TRIKA SENTIA — SERVICE WORKER (PWA & FIREBASE PUSH NOTIFICATIONS)
   ========================================================================= */

var CACHE_NAME = "trika-sentia-v10";
var CORE_ASSETS = [
    "./",
    "./index.html",
    "./style-base.css",
    "./style-public.css",
    "./style-portal.css",
    "./storage-local.js",
    "./firebase-adapter.js",
    "./auth-network.js",
    "./app-core.js",
    "./public-site.js",
    "./modul-siswa-mutasi.js",
    "./modul-absensi-jurnal.js",
    "./modul-admin-ops.js",
    "./modul-spp-keuangan.js",
    "./modul-manager-eval.js",
    "./modul-pdf-rapor.js",
    "./modul-import-engine.js",
    "./modul-sesiku.js",
    "./modul-my-files.js",
    "./modul-simulasi-bisnis.js",
    "./modul-bank-soal.js",
    "./modul-printer-ljk.js",
    "./modul-rb-mathjax.js",
    "./modul-rb-editor-pro.js",
    "./modul-rb-voice.js",
    "./modul-rb-blocks.js",
    "./modul-rb-katalog.js",
    "./modul-rb-latihan.js",
    "./modul-ruang-belajar.js",
    "./modul-trika-stars.js",
    "./modul-notifikasi.js",
    "./modul-menu-info.js",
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
    var reqUrl;
    try {
        reqUrl = new URL(event.request.url);
    } catch (e) {
        return;
    }
    // Hanya cache aset statis dari domain aplikasi sendiri (jangan cache API Firebase/Cloudinary/GDrive)
    if (reqUrl.origin !== self.location.origin) return;

    event.respondWith(
        fetch(event.request)
            .then(function(networkRes) {
                if (networkRes && networkRes.status === 200 && networkRes.type === "basic") {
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

// =========================================================================
// FIREBASE CLOUD MESSAGING (BACKGROUND PUSH NOTIFICATIONS — SDK v10 COMPAT)
// =========================================================================
importScripts("https://www.gstatic.com/firebasejs/10.8.0/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/10.8.0/firebase-messaging-compat.js");

firebase.initializeApp({
    apiKey: "AIzaSyCQB1IfInDdd82PmcTeirG_uBrcTUSMZYY",
    projectId: "trika-sentia",
    messagingSenderId: "394389832173",
    appId: "1:394389832173:web:128fed31b943261064e7e4"
});

var messaging = firebase.messaging();

messaging.onBackgroundMessage(function(payload) {
    var notif = (payload && payload.notification) ? payload.notification : {};
    var data = (payload && payload.data) ? payload.data : {};
    var notificationTitle = data.title || notif.title || "Trika Sentia";
    var isUrgent = data.category === "urgent";
    var notificationOptions = {
        body: data.body || notif.body || "Ada pembaruan baru di Trika Sentia.",
        icon: "./icon-192.png",
        badge: "./icon-192.png",
        tag: "ts_notif_" + (data.notifId || Date.now()),
        renotify: true,
        requireInteraction: isUrgent,
        vibrate: isUrgent ? [250, 100, 250, 100, 250] : [180, 90, 180],
        data: { url: data.url || "./#portal", notifId: data.notifId || "" }
    };
    return self.registration.showNotification(notificationTitle, notificationOptions);
});

self.addEventListener("notificationclick", function(event) {
    event.notification.close();
    var targetUrl = (event.notification && event.notification.data && event.notification.data.url) || "./#portal";
    event.waitUntil(
        clients.matchAll({ type: "window", includeUncontrolled: true }).then(function(clientList) {
            for (var i = 0; i < clientList.length; i++) {
                var c = clientList[i];
                if ("focus" in c) return c.focus();
            }
            if (clients.openWindow) return clients.openWindow(targetUrl);
        })
    );
});