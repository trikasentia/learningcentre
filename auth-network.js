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

    window.tsAuth = {
        getUser: function() {
            try {
                var raw = sessionStorage.getItem(SESSION_KEY) || localStorage.getItem(SESSION_KEY);
                if (!raw) return null;
                var parsed = JSON.parse(raw);
                var users = window.tsDB.get("users") || {};
                if (parsed && parsed.username && users[parsed.username] && users[parsed.username].active !== false) {
                    return users[parsed.username];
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
            var sessionPayload = JSON.stringify({
                username: found.username,
                role: found.role,
                loginAt: new Date().toISOString()
            });
            sessionStorage.setItem(SESSION_KEY, sessionPayload);
            localStorage.setItem(SESSION_KEY, sessionPayload);
            return { ok: true, user: found };
        },
        logout: function() {
            sessionStorage.removeItem(SESSION_KEY);
            localStorage.removeItem(SESSION_KEY);
        }
    };

    window.tsNetwork = {
        detectPublicIP: async function(forceRefresh) {
            if (!forceRefresh && _cachedIp && (Date.now() - _cachedIpTime < 120000)) {
                return _cachedIp;
            }
            try {
                var controller = new AbortController();
                var timer = setTimeout(function() { controller.abort(); }, 3500);
                var res = await fetch("https://api.ipify.org?format=json", { signal: controller.signal });
                clearTimeout(timer);
                if (res.ok) {
                    var data = await res.json();
                    if (data && data.ip) {
                        _cachedIp = String(data.ip).trim();
                        _cachedIpTime = Date.now();
                        return _cachedIp;
                    }
                }
            } catch (e) {}
            return _cachedIp || "LOCAL-DEV";
        },

        isEmergencyActive: function() {
            var cfg = window.tsDB.get("config") || {};
            var em = (cfg.network && cfg.network.emergencyMode) ? cfg.network.emergencyMode : null;
            if (!em || !em.active) return false;
            if (em.expiresAt && Date.now() > Number(em.expiresAt)) {
                em.active = false;
                window.tsDB.set("config", cfg);
                return false;
            }
            return true;
        },

        activateEmergencyMode: async function(durationHours) {
            if (!window.tsAuth.canTriggerEmergency()) {
                return { ok: false, message: "Hanya Miss Ratna (Manager) & Miss Alifa (Admin) yang dapat mengaktifkan Mode Darurat." };
            }
            var user = window.tsAuth.getUser();
            var ip = await this.detectPublicIP(true);
            var hours = Number(durationHours) || 4;
            var pin = String(Math.floor(1000 + Math.random() * 9000));

            var cfg = window.tsDB.get("config");
            cfg.network = cfg.network || { strictWifiForAttendance: false, wifiWhitelistIps: [], emergencyMode: {} };
            cfg.network.emergencyMode = {
                active: true,
                activatedBy: user.nama,
                activatedAt: new Date().toISOString(),
                expiresAt: Date.now() + (hours * 3600 * 1000),
                allowedIp: ip,
                emergencyPin: pin
            };
            window.tsDB.set("config", cfg);
            return { ok: true, ip: ip, pin: pin, hours: hours };
        },

        deactivateEmergencyMode: function() {
            if (!window.tsAuth.canTriggerEmergency()) return false;
            var cfg = window.tsDB.get("config");
            if (cfg.network && cfg.network.emergencyMode) {
                cfg.network.emergencyMode.active = false;
                window.tsDB.set("config", cfg);
            }
            return true;
        },

        registerCurrentIpAsTrikaWifi: async function() {
            if (!window.tsAuth.canTriggerEmergency()) {
                return { ok: false, message: "Hanya Manager/Admin yang dapat mendaftarkan IP Wi-Fi Trika." };
            }
            var ip = await this.detectPublicIP(true);
            if (!ip || ip === "LOCAL-DEV") {
                return { ok: false, message: "Tidak dapat mendeteksi IP publik. Pastikan perangkat terhubung internet." };
            }
            var cfg = window.tsDB.get("config");
            cfg.network = cfg.network || { strictWifiForAttendance: true, wifiWhitelistIps: [], emergencyMode: {} };
            if (!Array.isArray(cfg.network.wifiWhitelistIps)) cfg.network.wifiWhitelistIps = [];
            if (cfg.network.wifiWhitelistIps.indexOf(ip) === -1) cfg.network.wifiWhitelistIps.push(ip);
            cfg.network.strictWifiForAttendance = true;
            window.tsDB.set("config", cfg);
            return { ok: true, ip: ip };
        },

        // === PELACAK GPS GEOFENCING (RADIUS 100 METER BIMBEL) ===
        getCurrentPositionPromise: function() {
            return new Promise(function(resolve, reject) {
                if (!navigator.geolocation) {
                    reject(new Error("Browser perangkat ini tidak mendukung GPS Geolocation."));
                    return;
                }
                navigator.geolocation.getCurrentPosition(
                    function(pos) {
                        resolve({
                            lat: pos.coords.latitude,
                            lng: pos.coords.longitude,
                            accuracy: Math.round(pos.coords.accuracy || 0)
                        });
                    },
                    function(err) {
                        var msg = "Gagal membaca lokasi GPS.";
                        if (err && err.code === 1) msg = "Izin akses lokasi (GPS) ditolak. Mohon izinkan lokasi di browser HP/Laptop Anda.";
                        else if (err && err.code === 2) msg = "Sinyal GPS tidak tersedia. Pastikan GPS/Location di perangkat aktif.";
                        else if (err && err.code === 3) msg = "Waktu pembacaan GPS habis. Coba lagi di area terbuka/dekat jendela.";
                        reject(new Error(msg));
                    },
                    { enableHighAccuracy: true, timeout: 9000, maximumAge: 0 }
                );
            });
        },

        verifyGpsRadius: async function() {
            var cfg = window.tsDB.get("config") || {};
            var gps = cfg.gps || { enabled: false, lat: 0, lng: 0, radiusMeters: 100 };
            var maxRadius = Number(gps.radiusMeters) || 100;

            if (!gps.enabled) {
                return {
                    allowed: true,
                    mode: "GPS_OPTIONAL",
                    distance: null,
                    label: "📍 GPS Bebas (Mode Lokal)"
                };
            }

            if (!gps.lat || !gps.lng) {
                return {
                    allowed: false,
                    mode: "GPS_NOT_SET",
                    message: "Koordinat GPS bimbel belum diatur oleh Manager di menu Pengaturan."
                };
            }

            try {
                var pos = await this.getCurrentPositionPromise();
                var dist = haversineMeters(pos.lat, pos.lng, Number(gps.lat), Number(gps.lng));
                if (dist <= maxRadius) {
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
                    message: "Anda berada di luar jangkauan bimbel!\n\nJarak terdeteksi: " + dist + " meter dari Trika Sentia (batas maksimal " + maxRadius + " meter). Harap lakukan Check-in/Check-out langsung di lokasi bimbel."
                };
            } catch (err) {
                return {
                    allowed: false,
                    mode: "GPS_ERROR",
                    message: err.message
                };
            }
        },

        verifyAttendanceAccess: async function(inputPinOptional) {
            var cfg = window.tsDB.get("config") || {};
            var net = cfg.network || { strictWifiForAttendance: false, wifiWhitelistIps: [], emergencyMode: {} };
            var currentIp = await this.detectPublicIP(false);

            if (!net.strictWifiForAttendance || !net.wifiWhitelistIps || net.wifiWhitelistIps.length === 0) {
                return {
                    allowed: true,
                    mode: "OPEN_DEV",
                    ip: currentIp,
                    label: "🔓 Wi-Fi Uji Coba (IP: " + currentIp + ")"
                };
            }

            if (net.wifiWhitelistIps.indexOf(currentIp) !== -1) {
                return {
                    allowed: true,
                    mode: "TRIKA_WIFI",
                    ip: currentIp,
                    label: "📶 Wi-Fi Trika Terverifikasi"
                };
            }

            if (this.isEmergencyActive()) {
                var em = net.emergencyMode;
                if (em.allowedIp === currentIp || (inputPinOptional && String(inputPinOptional).trim() === String(em.emergencyPin))) {
                    return {
                        allowed: true,
                        mode: "EMERGENCY_BACKUP",
                        ip: currentIp,
                        label: "⚡ Mode Darurat Aktif (" + em.activatedBy + ")"
                    };
                }
                return {
                    allowed: false,
                    needPin: true,
                    mode: "EMERGENCY_NEED_PIN",
                    ip: currentIp,
                    message: "Mode Darurat aktif oleh " + em.activatedBy + ". Masukkan PIN Darurat atau hubungkan ke hotspot " + em.activatedBy + "."
                };
            }

            return {
                allowed: false,
                needPin: false,
                mode: "BLOCKED",
                ip: currentIp,
                message: "Akses ditolak! Sambungkan perangkat ke Wi-Fi Trika Sentia. Jika mati lampu, minta Miss Ratna atau Miss Alifa mengaktifkan Mode Darurat."
            };
        }
    };
})();