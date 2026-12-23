/* =========================================================================
   TRIKA SENTIA — AUTENTIKASI 4 PERAN (MANAGER, ADMIN, FULL TIMER, TUTOR),
   VALIDASI WI-FI TRIKA, MODE DARURAT, & PELACAK GPS RADIUS 100 METER
   ========================================================================= */

(function() {
    var SESSION_KEY = "trika_sentia_session_user";
    var _cachedIp = "";
    var _cachedIpTime = 0;

    function haversineMeters(lat1, lon1, lat2, lon2) {
        var R = 6371000;
        var toRad = function(deg) { return deg * Math.PI / 180; };
        var dLat = toRad(lat2 - lat1);
        var dLon = toRad(lon2 - lon1);
        var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
            Math.sin(dLon / 2) * Math.sin(dLon / 2);
        var c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        return Math.round(R * c);
    }

    function computeSessionSig(userObj) {
        var str = String((userObj && userObj.username) || "") + "|" +
            String((userObj && userObj.password) || "") + "|" +
            String((userObj && userObj.role) || "") + "|TS_PORTAL_SIG_2026";
        var h1 = 0x811c9dc5;
        var h2 = 0x01000193;
        for (var i = 0; i < str.length; i++) {
            var ch = str.charCodeAt(i);
            h1 ^= ch;
            h1 = Math.imul(h1, 0x01000193);
            h2 ^= (ch + i);
            h2 = Math.imul(h2, 0x85ebca6b);
        }
        return (h1 >>> 0).toString(36) + "_" + (h2 >>> 0).toString(36);
    }

    function saveVerifiedSession(found) {
        var sessionPayload = JSON.stringify({
            username: found.username,
            role: found.role,
            loginAt: new Date().toISOString(),
            sig: computeSessionSig(found)
        });
        sessionStorage.setItem(SESSION_KEY, sessionPayload);
        localStorage.setItem(SESSION_KEY, sessionPayload);
    }

    window.tsAuth = {
        getUser: function() {
            try {
                var raw = sessionStorage.getItem(SESSION_KEY) || localStorage.getItem(SESSION_KEY);
                if (!raw) return null;
                var parsed = JSON.parse(raw);
                var users = window.tsDB.get("users") || {};
                var u = (parsed && parsed.username) ? users[parsed.username] : null;
                if (u && u.active !== false && parsed.sig && parsed.sig === computeSessionSig(u)) {
                    return u;
                }
            } catch (e) {}
            return null;
        },
        isLoggedIn: function() {
            return Boolean(this.getUser());
        },
        hasRole: function(allowedRoles) {
            var u = this.getUser();
            if (!u) return false;
            if (typeof allowedRoles === "string") return u.role === allowedRoles;
            return Array.isArray(allowedRoles) && allowedRoles.indexOf(u.role) !== -1;
        },
        // Full Timer & Tutor TIDAK BOLEH membuka Mode Darurat
        canTriggerEmergency: function() {
            var u = this.getUser();
            if (!u || u.role === "fulltimer" || u.role === "tutor") return false;
            return Boolean(u.canEmergency || u.role === "manager" || u.username === "ratna" || u.username === "alifa");
        },
        // Full Timer & Tutor TIDAK BOLEH mencetak Laporan Pembayaran SPP
        canPrintSppReport: function() {
            var u = this.getUser();
            if (!u) return false;
            return u.role === "manager" || u.role === "admin";
        },
        login: function(username, password) {
            var cleanUser = String(username || "").trim().toLowerCase();
            var users = window.tsDB.get("users") || {};
            var found = users[cleanUser];
            if (!found || found.active === false) {
                return { ok: false, message: "Username tidak terdaftar atau akun dinonaktifkan." };
            }
            if (String(found.password) !== String(password)) {
                return { ok: false, message: "Password salah. Silakan periksa kembali." };
            }
            saveVerifiedSession(found);
            return { ok: true, user: found };
        },
        loginAsync: async function(username, password) {
            var cleanUser = String(username || "").trim().toLowerCase().replace(/[^a-z0-9_]/g, "");
            if (!cleanUser) return { ok: false, message: "Masukkan username yang valid." };

            var found = null;
            if (window.tsFirebase && window.tsFirebase.isReady()) {
                try {
                    found = await window.tsFirebase.fetchUserForLogin(cleanUser);
                } catch (err) {
                    return { ok: false, message: "Gagal terhubung ke server Cloud. Cek koneksi internet Anda." };
                }
            }
            if (!found) {
                var localUsers = window.tsDB.get("users") || {};
                found = localUsers[cleanUser] || null;
            }
            if (!found || found.active === false) {
                return { ok: false, message: "Username tidak terdaftar atau akun dinonaktifkan." };
            }
            if (String(found.password) !== String(password)) {
                return { ok: false, message: "Password salah. Silakan periksa kembali." };
            }

            if (window.tsFirebase && typeof window.tsFirebase.cacheSingleUserLocally === "function") {
                window.tsFirebase.cacheSingleUserLocally(cleanUser, found);
            }
            saveVerifiedSession(found);

            if (window.tsFirebase && window.tsFirebase.isReady()) {
                await window.tsFirebase.startPrivateSync();
            }
            return { ok: true, user: found };
        },
        logout: function() {
            sessionStorage.removeItem(SESSION_KEY);
            localStorage.removeItem(SESSION_KEY);
            if (window.tsFirebase && typeof window.tsFirebase.switchToPublicMode === "function") {
                window.tsFirebase.switchToPublicMode();
            }
        }
    };

    window.tsNetwork = {
        // === CEK STATUS IZIN LOKASI (UNTUK PROMPT PROAKTIF DI DASHBOARD) ===
        getGpsPermissionState: async function() {
            if (!navigator.geolocation) return "unsupported";
            if (navigator.permissions && typeof navigator.permissions.query === "function") {
                try {
                    var st = await navigator.permissions.query({ name: "geolocation" });
                    return st.state; // "granted", "prompt", atau "denied"
                } catch (e) {}
            }
            return "prompt";
        },

        // === PELACAK GPS GEOFENCING (FALLBACK OTOMATIS UNTUK DALAM RUANGAN/KELAS) ===
        getCurrentPositionPromise: function() {
            return new Promise(function(resolve, reject) {
                if (!navigator.geolocation) {
                    reject(new Error("Browser perangkat ini tidak mendukung GPS Geolocation."));
                    return;
                }

                var formatGpsError = function(err) {
                    if (err && err.code === 1) {
                        return new Error("Izin lokasi (GPS) ditolak oleh browser.\n\nCara mengaktifkan:\n• HP Android (Chrome): Ketuk ikon gembok/setelan di samping alamat web ➔ Izin ➔ Lokasi ➔ Izinkan.\n• iPhone (Safari): Pengaturan ➔ Privasi ➔ Layanan Lokasi ➔ Safari ➔ Saat Menggunakan Aplikasi.");
                    }
                    if (err && err.code === 2) {
                        return new Error("Sinyal GPS tidak terdeteksi. Pastikan tombol Lokasi / GPS di bar atas HP Anda sudah menyala, lalu coba lagi.");
                    }
                    return new Error("Pembacaan GPS habis waktu karena sinyal dalam ruangan lemah. Coba aktifkan Wi-Fi & GPS lalu ulangi (bisa dari dekat pintu/jendela jika di ruang tertutup).");
                };

                // Percobaan 1: Akurasi Tinggi (GPS Satelit)
                navigator.geolocation.getCurrentPosition(
                    function(pos) {
                        resolve({
                            lat: pos.coords.latitude,
                            lng: pos.coords.longitude,
                            accuracy: Math.round(pos.coords.accuracy || 0)
                        });
                    },
                    function(err1) {
                        if (err1 && err1.code === 1) {
                            reject(formatGpsError(err1));
                            return;
                        }
                        // Percobaan 2 (Fallback Indoor): Gunakan jaringan Wi-Fi/Seluler agar tidak timeout di dalam kelas
                        navigator.geolocation.getCurrentPosition(
                            function(pos2) {
                                resolve({
                                    lat: pos2.coords.latitude,
                                    lng: pos2.coords.longitude,
                                    accuracy: Math.round(pos2.coords.accuracy || 0)
                                });
                            },
                            function(err2) {
                                reject(formatGpsError(err2));
                            },
                            { enableHighAccuracy: false, timeout: 12000, maximumAge: 30000 }
                        );
                    },
                    { enableHighAccuracy: true, timeout: 10000, maximumAge: 15000 }
                );
            });
        },

        verifyGpsRadius: async function() {
            var cfg = window.tsDB.get("config") || {};
            var gps = cfg.gps || { enabled: false, lat: 0, lng: 0, radiusMeters: 100 };
            var maxRadius = Number(gps.radiusMeters) || 100;

            if (!gps.enabled) {
                return { allowed: true, mode: "GPS_OPTIONAL", distance: null, label: "📍 GPS Bebas" };
            }

            if (!gps.lat || !gps.lng) {
                return { allowed: false, mode: "GPS_NOT_SET", message: "Koordinat GPS bimbel belum diatur oleh Manager di menu Pengaturan ➔ Keamanan GPS." };
            }

            try {
                var pos = await this.getCurrentPositionPromise();
                var dist = haversineMeters(pos.lat, pos.lng, Number(gps.lat), Number(gps.lng));
                // Beri toleransi galat sinyal dalam ruangan (maks 50m) agar tetap bisa check-in di dalam kelas
                var indoorTolerance = Math.min(50, Math.round((pos.accuracy || 0) * 0.5));
                var effectiveDist = Math.max(0, dist - indoorTolerance);

                if (effectiveDist <= maxRadius) {
                    return {
                        allowed: true,
                        mode: "GPS_VERIFIED",
                        distance: dist,
                        lat: pos.lat,
                        lng: pos.lng,
                        label: "📍 Dalam Radius (" + dist + "m)"
                    };
                }
                return {
                    allowed: false,
                    mode: "GPS_OUT_OF_RANGE",
                    distance: dist,
                    lat: pos.lat,
                    lng: pos.lng,
                    message: "Anda berada di luar jangkauan bimbel!\n\nJarak terdeteksi: " + dist + " meter (akurasi ±" + pos.accuracy + "m) dari Trika Sentia (batas maksimal " + maxRadius + " meter).\n\nCatatan: Check-in tetap bisa dilakukan meski lewat jam masuk dan bisa dari seluruh area/kelas di dalam bimbel selama sinyal GPS aktif."
                };
            } catch (err) {
                return { allowed: false, mode: "GPS_ERROR", message: err.message };
            }
        },

        verifyAttendanceAccess: async function() {
            return {
                allowed: true,
                mode: "OPEN_NETWORK",
                label: "🌐 Jaringan Aktif"
            };
        }
    };
})();