/* =========================================================================
   TRIKA SENTIA — FIREBASE REALTIME ADAPTER
   Mesin sinkronisasi 2 arah. Mencegat proses simpan lokal (localStorage)
   dan mengunggahnya ke Cloud, serta mendengarkan perubahan dari perangkat lain.
   ========================================================================= */

/* =========================================================================
   TRIKA SENTIA — FIREBASE REALTIME ADAPTER (STABIL & ANTI-HILANG SAAT REFRESH)
   Menyinkronkan seluruh perubahan data (set, importAll, resetDefault) ke
   Firebase Realtime Database dengan sanitasi otomatis nilai undefined.
   ========================================================================= */

(function() {
    var _isFirebaseInitialized = false;
    var _isSyncingFromCloud = false;
    var _fbDb = null;
    var _lastLocalWriteTs = 0;
    var _hasInitialSync = false;

    function cleanForFirebase(val) {
        if (val === undefined) return null;
        try {
            return JSON.parse(JSON.stringify(val));
        } catch (e) {
            return val;
        }
    }

    function isUserBusyEditing() {
        if (document.body.classList.contains("is-editing-public")) return true;
        var modDyn = document.getElementById("modal-ts-dynamic");
        if (modDyn && modDyn.style.display === "flex") return true;
        var modDlg = document.getElementById("modal-ts-dialog");
        if (modDlg && modDlg.style.display === "flex") return true;
        var activeEl = document.activeElement;
        if (activeEl && (activeEl.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/i.test(activeEl.tagName))) return true;
        return false;
    }

    function initFirebase() {
        if (_isFirebaseInitialized) return;
        if (!window.tsDB || typeof window.firebase === "undefined" || typeof firebase.database !== "function") {
            return;
        }

        window.tsDB.init();
        var dbCfg = window.tsDB.get("config");
        if (!dbCfg || !dbCfg.firebase || !dbCfg.firebase.enabled) return;

        var fb = dbCfg.firebase;
        if (!fb.apiKey || !fb.projectId || !fb.databaseURL || fb.apiKey.indexOf("ISI_") === 0) return;

        // 1. Inisialisasi SDK Firebase Compat (v10 dari index.html)
        if (!firebase.apps.length) {
            firebase.initializeApp({
                apiKey: fb.apiKey,
                authDomain: fb.authDomain || (fb.projectId + ".firebaseapp.com"),
                databaseURL: fb.databaseURL,
                projectId: fb.projectId,
                storageBucket: fb.storageBucket || (fb.projectId + ".firebasestorage.app")
            });
        }

        _fbDb = firebase.database();
        _isFirebaseInitialized = true;

        // 2. Bajak (Override) set(), importAll(), dan resetDefault() agar semua tersinkron ke Cloud
        var originalSet = window.tsDB.set;
        var originalImportAll = window.tsDB.importAll;
        var originalResetDefault = window.tsDB.resetDefault;

        function pushKeyToCloud(key, val) {
            if (_isSyncingFromCloud || !_fbDb) return;
            _lastLocalWriteTs = Date.now();
            var safeVal = cleanForFirebase(val);
            _fbDb.ref(key).set(safeVal).catch(function(err) {
                console.error("Firebase Sync Error (" + key + "):", err);
                if (window.tsApp && window.tsApp.toast) {
                    window.tsApp.toast("⚠️ Gagal simpan ke Cloud (" + key + "). Cek koneksi internet.", "error");
                }
            });
        }

        window.tsDB.set = function(key, value) {
            var safeVal = cleanForFirebase(value);
            var result = originalSet.call(window.tsDB, key, safeVal);
            pushKeyToCloud(key, safeVal);
            return result;
        };

        window.tsDB.importAll = function(newObj) {
            var res = originalImportAll.call(window.tsDB, newObj);
            if (!_isSyncingFromCloud && _fbDb) {
                _lastLocalWriteTs = Date.now();
                _fbDb.ref("/").set(cleanForFirebase(res)).catch(function(err) {
                    console.error("Firebase Import Sync Error:", err);
                });
            }
            return res;
        };

        window.tsDB.resetDefault = function() {
            var res = originalResetDefault.call(window.tsDB);
            if (!_isSyncingFromCloud && _fbDb) {
                _lastLocalWriteTs = Date.now();
                _fbDb.ref("/").set(cleanForFirebase(res)).catch(function(err) {
                    console.error("Firebase Reset Sync Error:", err);
                });
            }
            return res;
        };

        // 3. Pengecekan Awal: Seeding jika Cloud kosong, atau tarik data Cloud jika sudah ada
        _fbDb.ref("/").once("value").then(function(snapshot) {
            var cloudData = snapshot.val();
            if (!cloudData || !cloudData.config) {
                console.log("🔥 Firebase kosong. Mengunggah data lokal pertama kali...");
                _lastLocalWriteTs = Date.now();
                _fbDb.ref("/").set(cleanForFirebase(window.tsDB.getAll()));
                _hasInitialSync = true;
                mulaiDengarkanPerubahan(originalSet);
            } else {
                console.log("🔥 Menyinkronkan data awal dari Cloud ke Lokal...");
                _isSyncingFromCloud = true;
                Object.keys(cloudData).forEach(function(k) {
                    originalSet.call(window.tsDB, k, cloudData[k]);
                });
                var migrated = (typeof window.tsDB.runMigration === "function") ? window.tsDB.runMigration() : false;
                _isSyncingFromCloud = false;

                // Jika ada struktur baru (program baru / sinkron tutor), dorong pembaruan ke Cloud
                if (migrated) {
                    _lastLocalWriteTs = Date.now();
                    ["config", "programs", "tutors", "users", "scheduleSwaps", "rbPages", "rbContents", "rbTPs", "trikaStarsConfig", "trikaStarsLogs", "trikaStarsRedemptions", "notifications"].forEach(function(mk) {
                        _fbDb.ref(mk).set(cleanForFirebase(window.tsDB.get(mk))).catch(function() {});
                    });
                }

                _hasInitialSync = true;
                mulaiDengarkanPerubahan(originalSet);
                segarkanLayar(true);
            }
        }).catch(function(err) {
            console.error("Koneksi Firebase gagal:", err);
        });
    }

    // 4. Dengarkan perubahan real-time dari perangkat lain
    function mulaiDengarkanPerubahan(originalSet) {
    _fbDb.ref("/").on("value", function(snapshot) {
        if (!_hasInitialSync) return;
        var cloudData = snapshot.val() || {};
        if (!cloudData) return;
        if (Date.now() - _lastLocalWriteTs < 1200) return;

        // === FORCE CLEAR HANDLER ===
        // Jika Manager mengirim system/forceClearTs baru, semua perangkat
        // akan mengosongkan key yang disebut di system/forceClearKeys.
        var cloudSys = cloudData.system || {};
        var localSys = window.tsDB.get("system") || {};
        if (cloudSys.forceClearTs && cloudSys.forceClearTs > (localSys.forceClearTs || 0)) {
            var clearKeys = cloudSys.forceClearKeys || [];
            clearKeys.forEach(function(k) {
                var cur = window.tsDB.get(k);
                originalSet.call(window.tsDB, k, Array.isArray(cur) ? [] : null);
            });
            console.log("🧹 Force clear:", clearKeys.join(", "));
        }
        // === END FORCE CLEAR ===

        _isSyncingFromCloud = true;
        Object.keys(cloudData).forEach(function(k) {
            originalSet.call(window.tsDB, k, cloudData[k]);
        });
        if (typeof window.tsDB.runMigration === "function") {
            window.tsDB.runMigration();
        }
        _isSyncingFromCloud = false;
        segarkanLayar(false);
    });
    console.log("📡 Firebase Realtime Sync Aktif!");
}

    function segarkanLayar(forceRefresh) {
        if (!forceRefresh && isUserBusyEditing()) return;

        var vPub = document.getElementById("view-public");
        var vPor = document.getElementById("view-portal");

        if (vPor && vPor.style.display !== "none" && window.tsApp && window.tsAuth && window.tsAuth.isLoggedIn()) {
            var activeTab = window.tsApp.getActiveTab();
            window.tsApp.openPortalTab(activeTab);
            window.tsApp.updateAlertBadge();
        } else if (vPub && vPub.style.display !== "none" && typeof window.renderPublicSite === "function") {
            window.renderPublicSite();
        }
    }

    document.addEventListener("DOMContentLoaded", function() {
        initFirebase();
    });
})();