/* =========================================================================
   TRIKA SENTIA — FIREBASE REALTIME ADAPTER
   Mesin sinkronisasi 2 arah. Mencegat proses simpan lokal (localStorage)
   dan mengunggahnya ke Cloud, serta mendengarkan perubahan dari perangkat lain.
   ========================================================================= */

(function() {
    var _isFirebaseInitialized = false;
    var _isSyncingFromCloud = false;

    function initFirebase() {
        if (_isFirebaseInitialized) return;
        var dbCfg = window.tsDB.get("config");
        if (!dbCfg || !dbCfg.firebase || !dbCfg.firebase.enabled) return;

        var fb = dbCfg.firebase;
        if (!fb.apiKey || !fb.projectId || !fb.databaseURL) return;

        // 1. Inisialisasi SDK Firebase Compat (diambil dari CDN HTML)
        if (!firebase.apps.length) {
            firebase.initializeApp({
                apiKey: fb.apiKey,
                authDomain: fb.projectId + ".firebaseapp.com",
                databaseURL: fb.databaseURL,
                projectId: fb.projectId,
                storageBucket: fb.projectId + ".firebasestorage.app"
            });
        }

        var database = firebase.database();
        _isFirebaseInitialized = true;

        // 2. Bajak (Override) fungsi set() lokal agar otomatis nulis ke Firebase
        var originalSet = window.tsDB.set;
        window.tsDB.set = function(key, value) {
            var result = originalSet.call(window.tsDB, key, value); // Simpan lokal sbg backup/offline
            if (!_isSyncingFromCloud) {
                database.ref(key).set(value).catch(function(err) {
                    console.error("Firebase Sync Error:", err);
                });
            }
            return result;
        };

        // 3. Pengecekan Awal: Apakah Firebase masih kosong? 
        // Jika ya, unggah data lokal saat ini (Seeding). Jika tidak, tarik data dari cloud.
        database.ref('/').once('value').then(function(snapshot) {
            var cloudData = snapshot.val();
            if (!cloudData || !cloudData.config) {
                console.log("🔥 Firebase kosong. Mengunggah data lokal pertama kali...");
                database.ref('/').set(window.tsDB.getAll());
                mulaiDengarkanPerubahan(database, originalSet);
            } else {
                console.log("🔥 Menyinkronkan data awal dari Cloud ke Lokal...");
                _isSyncingFromCloud = true;
                Object.keys(cloudData).forEach(function(k) {
                    originalSet.call(window.tsDB, k, cloudData[k]);
                });
                _isSyncingFromCloud = false;
                mulaiDengarkanPerubahan(database, originalSet);
                segarkanLayar();
            }
        }).catch(function(err) {
            console.error("Koneksi Firebase gagal:", err);
        });
    }

    // 4. Dengarkan perubahan dari Firebase (Realtime 2 Arah untuk perangkat lain)
    function mulaiDengarkanPerubahan(database, originalSet) {
        database.ref('/').on('value', function(snapshot) {
            var cloudData = snapshot.val();
            if (!cloudData) return;

            _isSyncingFromCloud = true;
            Object.keys(cloudData).forEach(function(k) {
                originalSet.call(window.tsDB, k, cloudData[k]);
            });
            _isSyncingFromCloud = false;
            segarkanLayar();
        });
        console.log("📡 Firebase Realtime Sync Aktif!");
    }

    function segarkanLayar() {
        if (window.tsApp && window.tsAuth && window.tsAuth.isLoggedIn()) {
            var activeTab = window.tsApp.getActiveTab();
            window.tsApp.openPortalTab(activeTab);
            window.tsApp.updateAlertBadge();
        }
    }

    // Jalankan inisialisasi setelah DOM dan tsDB selesai memuat lokal
    document.addEventListener("DOMContentLoaded", function() {
        setTimeout(initFirebase, 600); // Beri jeda 0.6 detik agar inti sistem termuat dulu
    });

})();