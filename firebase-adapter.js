/* =========================================================================
   TRIKA SENTIA — FIREBASE REALTIME ADAPTER (ISOLASI PUBLIK VS PORTAL)
   - Pengunjung Web Publik HANYA mengunduh 7 node publik (tanpa data siswa,
     password staf, SPP, Buku Besar, maupun catatan internal).
   - Data internal & sinkronisasi penuh aktif otomatis setelah Staf Login.
   ========================================================================= */

(function() {
    var _isFirebaseInitialized = false;
    var _isSyncingFromCloud = false;
    var _fbDb = null;
    var _originalSet = null;
    var _lastLocalWriteTs = 0;
    var _hasInitialSync = false;
    var _privateSyncActive = false;
    var _publicListenersBound = false;

    var SESSION_KEY = "trika_sentia_session_user";
    var PUBLIC_KEYS = ["meta", "config", "programs", "schedules", "gallery", "testimonials", "faqs"];

    var SYNC_ARRAY_KEYS = [
        "programs", "tutors", "classes", "schedules", "scheduleOverrides",
        "cancelledSessions", "scheduleSwaps", "students", "waitingList",
        "attendanceSessions", "tutorAttendance", "journals", "adminCheckins",
        "adminTaskTemplates", "businessSimulations", "expenses", "otherIncomes",
        "raporList", "learningModules", "prePostResults", "rbPages",
        "trikaStarsLogs", "trikaStarsRedemptions", "notifications",
        "documents", "evaluations", "auditLogs", "testimonials", "faqs",
        "gallery", "lateNotifications"
    ];
    var SYNC_OBJECT_KEYS = [
        "users", "adminDailyLogs", "staffCalendarLogs", "personalTodos",
        "tutorStudentNotes", "moodLogs", "sessionNotes", "lessonPlans",
        "sppRecords", "sppKhususRecords", "monthlyClosings", "bankSoal",
        "bankPrePost", "rbContents", "rbTPs", "rbLatihanTp", "honorPayouts", "honorBonuses",
        "receiptCounters", "alphaResolutions", "raporSentStatus", "pendingReset"
    ];

    function hasStoredSession() {
        try {
            var raw = sessionStorage.getItem(SESSION_KEY) || localStorage.getItem(SESSION_KEY);
            if (!raw) return false;
            var parsed = JSON.parse(raw);
            return Boolean(parsed && parsed.username && parsed.sig);
        } catch (e) {
            return false;
        }
    }

    function cleanForFirebase(val) {
        if (val === undefined) return null;
        try {
            return JSON.parse(JSON.stringify(val));
        } catch (e) {
            return val;
        }
    }

    function clearPrivateLocalCache() {
        if (!_originalSet) return;
        _isSyncingFromCloud = true;
        SYNC_ARRAY_KEYS.forEach(function(k) {
            if (PUBLIC_KEYS.indexOf(k) === -1) _originalSet.call(window.tsDB, k, []);
        });
        SYNC_OBJECT_KEYS.forEach(function(k) {
            if (PUBLIC_KEYS.indexOf(k) === -1) _originalSet.call(window.tsDB, k, {});
        });
        _isSyncingFromCloud = false;
    }

    function applyCloudSnapshot(cloudData) {
        if (!cloudData || typeof cloudData !== "object" || !_originalSet) return;
        SYNC_ARRAY_KEYS.forEach(function(k) {
            if (cloudData[k] === undefined || cloudData[k] === null) {
                _originalSet.call(window.tsDB, k, []);
            }
        });
        SYNC_OBJECT_KEYS.forEach(function(k) {
            if (cloudData[k] === undefined || cloudData[k] === null) {
                _originalSet.call(window.tsDB, k, {});
            }
        });
        Object.keys(cloudData).forEach(function(k) {
            var v = cloudData[k];
            if (SYNC_ARRAY_KEYS.indexOf(k) !== -1 && v && typeof v === "object" && !Array.isArray(v)) {
                v = Object.values(v).filter(function(item) { return item !== null && item !== undefined; });
            }
            _originalSet.call(window.tsDB, k, v);
        });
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

    function detachPublicListeners() {
        if (!_fbDb || !_publicListenersBound) return;
        PUBLIC_KEYS.forEach(function(k) { _fbDb.ref(k).off(); });
        _publicListenersBound = false;
    }

    function startPublicSyncOnly() {
        if (!_fbDb || !_originalSet) return;
        _fbDb.ref("/").off();
        _privateSyncActive = false;
        clearPrivateLocalCache();

        Promise.all(PUBLIC_KEYS.map(function(k) {
            return _fbDb.ref(k).once("value").then(function(snap) {
                var val = snap.val();
                if (val === null || val === undefined) return;
                if (SYNC_ARRAY_KEYS.indexOf(k) !== -1 && typeof val === "object" && !Array.isArray(val)) {
                    val = Object.values(val).filter(Boolean);
                }
                _isSyncingFromCloud = true;
                _originalSet.call(window.tsDB, k, val);
                _isSyncingFromCloud = false;
            });
        })).then(function() {
            _hasInitialSync = true;
            segarkanLayar(true);
            if (!_publicListenersBound) {
                _publicListenersBound = true;
                PUBLIC_KEYS.forEach(function(k) {
                    _fbDb.ref(k).on("value", function(snap) {
                        if (_privateSyncActive || Date.now() - _lastLocalWriteTs < 1200) return;
                        var val = snap.val();
                        if (val === null || val === undefined) {
                            val = SYNC_ARRAY_KEYS.indexOf(k) !== -1 ? [] : {};
                        } else if (SYNC_ARRAY_KEYS.indexOf(k) !== -1 && typeof val === "object" && !Array.isArray(val)) {
                            val = Object.values(val).filter(Boolean);
                        }
                        _isSyncingFromCloud = true;
                        _originalSet.call(window.tsDB, k, val);
                        _isSyncingFromCloud = false;
                        segarkanLayar(false);
                    });
                });
            }
            console.log("🌐 Firebase Public Sync Aktif (Data Internal Terlindungi).");
        }).catch(function(err) {
            console.error("Public Sync gagal:", err);
        });
    }

    function startPrivateSync() {
        if (!_fbDb || !_originalSet) return Promise.resolve(false);
        detachPublicListeners();

        return _fbDb.ref("/").once("value").then(function(snapshot) {
            var cloudData = snapshot.val();
            if (!cloudData || !cloudData.config) {
                _lastLocalWriteTs = Date.now();
                _fbDb.ref("/").set(cleanForFirebase(window.tsDB.getAll()));
            } else {
                _isSyncingFromCloud = true;
                applyCloudSnapshot(cloudData);
                var migrated = (typeof window.tsDB.runMigration === "function") ? window.tsDB.runMigration() : false;
                _isSyncingFromCloud = false;

                if (migrated) {
                    _lastLocalWriteTs = Date.now();
                    ["meta", "config", "programs", "tutors", "users", "scheduleSwaps", "rbPages", "rbContents", "rbTPs", "trikaStarsConfig", "trikaStarsLogs", "trikaStarsRedemptions", "notifications", "bankSoal", "bankPrePost"].forEach(function(mk) {
                        _fbDb.ref(mk).set(cleanForFirebase(window.tsDB.get(mk))).catch(function() {});
                    });
                }
            }

            // Pastikan sesi tersimpan tetap sah terhadap data user terbaru dari Cloud
            if (window.tsAuth && !window.tsAuth.isLoggedIn()) {
                window.tsAuth.logout();
                startPublicSyncOnly();
                if (window.tsApp) window.tsApp.switchView("public");
                return false;
            }

            _hasInitialSync = true;
            if (!_privateSyncActive) {
                _privateSyncActive = true;
                _fbDb.ref("/").on("value", function(snap) {
                    if (!_hasInitialSync || !_privateSyncActive) return;
                    var cd = snap.val();
                    if (!cd) return;
                    if (Date.now() - _lastLocalWriteTs < 1200) return;

                    _isSyncingFromCloud = true;
                    applyCloudSnapshot(cd);
                    if (typeof window.tsDB.runMigration === "function") window.tsDB.runMigration();
                    _isSyncingFromCloud = false;
                    segarkanLayar(false);
                });
            }
            console.log("📡 Firebase Realtime Portal Sync Aktif!");
            segarkanLayar(true);
            return true;
        }).catch(function(err) {
            console.error("Koneksi Firebase gagal:", err);
            return false;
        });
    }

    function initFirebase() {
        if (_isFirebaseInitialized) return;
        if (!window.tsDB || typeof window.firebase === "undefined" || typeof firebase.database !== "function") return;

        window.tsDB.init();
        var dbCfg = window.tsDB.get("config");
        if (!dbCfg || !dbCfg.firebase || !dbCfg.firebase.enabled) return;

        var fb = dbCfg.firebase;
        if (!fb.apiKey || !fb.projectId || !fb.databaseURL || fb.apiKey.indexOf("ISI_") === 0) return;

        if (!firebase.apps.length) {
            firebase.initializeApp({
                apiKey: fb.apiKey,
                authDomain: fb.authDomain || (fb.projectId + ".firebaseapp.com"),
                databaseURL: fb.databaseURL,
                projectId: fb.projectId,
                storageBucket: fb.storageBucket || (fb.projectId + ".firebasestorage.app"),
                messagingSenderId: fb.messagingSenderId || "394389832173",
                appId: fb.appId || "1:394389832173:web:128fed31b943261064e7e4"
            });
        }

        _fbDb = firebase.database();
        _isFirebaseInitialized = true;

        _originalSet = window.tsDB.set;
        var originalImportAll = window.tsDB.importAll;
        var originalResetDefault = window.tsDB.resetDefault;

        function pushKeyToCloud(key, val) {
            if (_isSyncingFromCloud || !_fbDb) return;
            if (!_hasInitialSync || !_privateSyncActive) {
                if (window.tsApp && window.tsApp.toast) {
                    window.tsApp.toast("⏳ Sinkronisasi Cloud belum aktif atau Anda belum login.", "error");
                }
                return;
            }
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
            var result = _originalSet.call(window.tsDB, key, safeVal);
            pushKeyToCloud(key, safeVal);
            return result;
        };

        window.tsDB.importAll = function(newObj) {
            var res = originalImportAll.call(window.tsDB, newObj);
            if (!_isSyncingFromCloud && _fbDb && _privateSyncActive) {
                _lastLocalWriteTs = Date.now();
                _fbDb.ref("/").set(cleanForFirebase(res)).catch(function(err) {
                    console.error("Firebase Import Sync Error:", err);
                });
            }
            return res;
        };

        window.tsDB.resetDefault = function() {
            var res = originalResetDefault.call(window.tsDB);
            if (!_isSyncingFromCloud && _fbDb && _privateSyncActive) {
                _lastLocalWriteTs = Date.now();
                _fbDb.ref("/").set(cleanForFirebase(res)).catch(function(err) {
                    console.error("Firebase Reset Sync Error:", err);
                });
            }
            return res;
        };

        if (hasStoredSession()) startPrivateSync();
        else startPublicSyncOnly();
    }

    window.tsFirebase = {
        isReady: function() { return Boolean(_isFirebaseInitialized && _fbDb); },
        fetchUserForLogin: async function(cleanUsername) {
            if (!_fbDb || !cleanUsername) return null;
            var snap = await _fbDb.ref("users/" + cleanUsername).once("value");
            return snap.val() || null;
        },
        cacheSingleUserLocally: function(cleanUsername, userObj) {
            if (!_originalSet || !cleanUsername || !userObj) return;
            var users = window.tsDB.get("users") || {};
            users[cleanUsername] = userObj;
            _isSyncingFromCloud = true;
            _originalSet.call(window.tsDB, "users", users);
            _isSyncingFromCloud = false;
        },
        startPrivateSync: startPrivateSync,
        switchToPublicMode: startPublicSyncOnly,
        submitPublicWaitingList: async function(entry) {
            if (!_fbDb || !entry || !entry.id) return false;
            await _fbDb.ref("waitingList/" + entry.id).set(cleanForFirebase(entry));
            return true;
        }
    };

    document.addEventListener("DOMContentLoaded", function() {
        initFirebase();
    });
})();