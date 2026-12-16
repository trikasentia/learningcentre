/* =========================================================================
   TRIKA SENTIA — MODUL PUSH NOTIFIKASI REALTIME, IZIN PERANGKAT (GPS & NOTIF),
   & BROADCAST PENGUMUMAN MANAGER KE SEMUA KARYAWAN (MOBILE-FIXED)
   File: modul-notifikasi.js
   ========================================================================= */

(function() {
    var SEEN_STORAGE_PREFIX = "ts_notif_seen_v1_";
    var GPS_STORAGE_KEY = "ts_device_gps_v1";
    var PROMPT_DISMISSED_KEY = "ts_perm_prompt_dismissed_v1";

    var _fbListenerBound = false;
    var _pollTimer = null;
    var _modalTab = "inbox"; // "inbox" | "compose" | "permissions"
    var _knownIds = {};
    var _initializedForUser = "";
    var _lastRenderedNotifSig = "";

    function esc(s) {
        return window.tsApp ? window.tsApp.escapeHtml(s) : String(s || "");
    }

    function escJs(s) {
        return window.tsApp ? window.tsApp.escapeJsStr(s) : String(s || "").replace(/\\/g, "\\\\").replace(/'/g, "\\'");
    }

    function getCurrentUser() {
        return (window.tsAuth && typeof window.tsAuth.getUser === "function") ? window.tsAuth.getUser() : null;
    }

    function getUserId(u) {
        return u ? String(u.id || u.username || "").trim() : "";
    }

    function isManager() {
        var u = getCurrentUser();
        return Boolean(u && String(u.role || "").trim().toLowerCase() === "manager");
    }

    function getTotalUsersCount() {
        var uRaw = window.tsDB ? window.tsDB.get("users") : null;
        if (Array.isArray(uRaw)) return uRaw.filter(Boolean).length;
        if (uRaw && typeof uRaw === "object") {
            return Object.keys(uRaw).filter(function(k) {
                return uRaw[k] && uRaw[k].active !== false;
            }).length;
        }
        return 0;
    }

    function getNotifications() {
        var arr = window.tsDB ? window.tsDB.get("notifications") : [];
        return Array.isArray(arr) ? arr.filter(Boolean) : [];
    }

    function saveNotifications(list) {
        if (window.tsDB) window.tsDB.set("notifications", list);
    }

    function buildNotifSignature(list) {
        return (list || []).map(function(n) {
            if (!n) return "";
            var rc = (n.readBy && typeof n.readBy === "object") ? Object.keys(n.readBy).length : 0;
            return String(n.id || "") + ":" + rc;
        }).join("|");
    }

    function isModalInputFocused() {
        var root = document.getElementById("ts-notif-modal-root");
        var act = document.activeElement;
        if (!root || !act || !root.contains(act)) return false;
        var tag = String(act.tagName || "").toUpperCase();
        return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
    }

    function isTargetedToUser(notif, user) {
        if (!notif || !user) return false;
        if (String(user.role || "").toLowerCase() === "manager") return true;
        var target = String(notif.target || "ALL");
        if (target === "ALL") return true;
        return target === user.role;
    }

    function isReadByUser(notif, uid) {
        return Boolean(notif && notif.readBy && notif.readBy[uid]);
    }

    function getSeenMap(uid) {
        try {
            var raw = localStorage.getItem(SEEN_STORAGE_PREFIX + uid);
            return raw ? JSON.parse(raw) : {};
        } catch (e) { return {}; }
    }

    function saveSeenMap(uid, map) {
        try {
            localStorage.setItem(SEEN_STORAGE_PREFIX + uid, JSON.stringify(map || {}));
        } catch (e) {}
    }

    function getSavedGps() {
        try {
            var raw = localStorage.getItem(GPS_STORAGE_KEY);
            return raw ? JSON.parse(raw) : null;
        } catch (e) { return null; }
    }

    function formatDateTime(ts) {
        if (!ts) return "-";
        var d = new Date(ts);
        if (isNaN(d.getTime())) return String(ts);
        var pad = function(n) { return String(n).padStart(2, "0"); };
        return pad(d.getDate()) + "/" + pad(d.getMonth() + 1) + "/" + d.getFullYear() + " " + pad(d.getHours()) + ":" + pad(d.getMinutes());
    }

    function getCategoryMeta(cat) {
        var map = {
            urgent: { label: "🚨 Penting / Urgent",  badge: "ts-badge-red",    border: "#EA5B4F" },
            jadwal: { label: "📅 Perubahan Jadwal",  badge: "ts-badge-orange", border: "#F58A1F" },
            stars:  { label: "⭐ Info Trika Stars",  badge: "ts-badge-brown",  border: "#B45309" },
            ops:    { label: "📝 Tugas Operasional", badge: "ts-badge-blue",   border: "#2563EB" },
            umum:   { label: "📢 Pengumuman Umum",   badge: "ts-badge-green",  border: "#1D9A78" }
        };
        return map[cat] || map.umum;
    }

    // =========================================================================
    // 1. SUARA NOTIFIKASI RINGAN (WEB AUDIO API) & OS SYSTEM NOTIFICATION
    // =========================================================================
    function playNotificationChime() {
        try {
            var AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (!AudioCtx) return;
            var ctx = new AudioCtx();
            var osc = ctx.createOscillator();
            var gain = ctx.createGain();
            osc.type = "sine";
            osc.frequency.setValueAtTime(880, ctx.currentTime);
            osc.frequency.setValueAtTime(1174, ctx.currentTime + 0.11);
            gain.gain.setValueAtTime(0.08, ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start();
            osc.stop(ctx.currentTime + 0.36);
        } catch (e) {}
    }

    function fireDeviceNotification(notif) {
        if (!notif) return;
        var cat = getCategoryMeta(notif.category);
        var title = "Trika Sentia — " + (notif.title || "Pemberitahuan Baru");
        var body = (notif.message || "").slice(0, 180) + (notif.senderName ? ("\n— " + notif.senderName) : "");

        playNotificationChime();

        if (window.tsApp && typeof window.tsApp.toast === "function") {
            window.tsApp.toast("📢 " + (notif.title || "Notifikasi baru dari Manager"), notif.category === "urgent" ? "error" : "success");
        }

        if (!("Notification" in window) || Notification.permission !== "granted") return;

        var options = {
            body: body,
            icon: "./icon-192.png",
            badge: "./icon-192.png",
            tag: "ts_notif_" + (notif.id || Date.now()),
            renotify: true,
            requireInteraction: notif.category === "urgent",
            vibrate: notif.category === "urgent" ? [250, 100, 250, 100, 250] : [180, 90, 180],
            data: { notifId: notif.id, category: cat.label }
        };

        if ("serviceWorker" in navigator) {
            navigator.serviceWorker.ready.then(function(reg) {
                if (reg && typeof reg.showNotification === "function") {
                    reg.showNotification(title, options);
                } else {
                    new Notification(title, options);
                }
            }).catch(function() {
                try { new Notification(title, options); } catch (e) {}
            });
        } else {
            try { new Notification(title, options); } catch (e) {}
        }
    }

    // =========================================================================
    // 2. MESIN IZIN PERANGKAT (PUSH NOTIFIKASI + GPS GEOLOCATION)
    // =========================================================================
    function getNotificationPermStatus() {
        if (!("Notification" in window)) return "unsupported";
        return Notification.permission;
    }

    async function getGpsPermStatus() {
        if (!("geolocation" in navigator)) return "unsupported";
        if (navigator.permissions && navigator.permissions.query) {
            try {
                var res = await navigator.permissions.query({ name: "geolocation" });
                return res.state;
            } catch (e) {}
        }
        return getSavedGps() ? "granted" : "prompt";
    }

    function requestNotificationPermission() {
        return new Promise(function(resolve) {
            if (!("Notification" in window)) {
                resolve("unsupported");
                return;
            }
            if (Notification.permission === "granted") {
                resolve("granted");
                return;
            }
            try {
                var p = Notification.requestPermission(function(status) {
                    resolve(status);
                });
                if (p && typeof p.then === "function") {
                    p.then(resolve).catch(function() { resolve(Notification.permission); });
                }
            } catch (e) {
                resolve(Notification.permission || "denied");
            }
        });
    }

    function requestGpsPermission() {
        return new Promise(function(resolve) {
            if (!("geolocation" in navigator)) {
                resolve({ ok: false, status: "unsupported", message: "Perangkat tidak mendukung GPS." });
                return;
            }
            navigator.geolocation.getCurrentPosition(
                function(pos) {
                    var info = {
                        lat: Number(pos.coords.latitude.toFixed(6)),
                        lng: Number(pos.coords.longitude.toFixed(6)),
                        accuracy: Math.round(pos.coords.accuracy || 0),
                        updatedAt: Date.now()
                    };
                    try { localStorage.setItem(GPS_STORAGE_KEY, JSON.stringify(info)); } catch (e) {}
                    resolve({ ok: true, status: "granted", coords: info });
                },
                function(err) {
                    var msg = err && err.code === 1
                        ? "Izin GPS ditolak oleh perangkat/browser."
                        : (err && err.code === 2 ? "Sinyal GPS tidak tersedia." : "Waktu pencarian lokasi GPS habis.");
                    resolve({ ok: false, status: err && err.code === 1 ? "denied" : "error", message: msg });
                },
                { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 }
            );
        });
    }

    // =========================================================================
    // 3. REALTIME LISTENER (AMAN: TIDAK PERNAH MERESET FORM SAAT MENGETIK!)
    // =========================================================================
    function processIncomingNotifications(list, isInitialLoad) {
        var user = getCurrentUser();
        if (!user) return;
        var uid = getUserId(user);
        if (!uid) return;

        var seen = getSeenMap(uid);
        var seenChanged = false;

        (list || []).forEach(function(n) {
            if (!n || !n.id) return;
            if (!isTargetedToUser(n, user)) return;

            var alreadyKnown = Boolean(_knownIds[n.id] || seen[n.id]);
            _knownIds[n.id] = true;

            if (isInitialLoad) {
                var isFresh = (Date.now() - (Number(n.createdAt) || 0)) < 900000;
                if (!seen[n.id] && (!isFresh || n.senderId === uid || isReadByUser(n, uid))) {
                    seen[n.id] = true;
                    seenChanged = true;
                } else if (!seen[n.id] && isFresh && n.senderId !== uid && !isReadByUser(n, uid)) {
                    seen[n.id] = true;
                    seenChanged = true;
                    fireDeviceNotification(n);
                }
            } else if (!alreadyKnown) {
                seen[n.id] = true;
                seenChanged = true;
                if (n.senderId !== uid) {
                    fireDeviceNotification(n);
                }
            }
        });

        if (seenChanged) saveSeenMap(uid, seen);
        updateBellBadge();

        // Hanya render ulang modal jika sedang di tab "inbox", tidak sedang mengetik, DAN ada perubahan data
        var sig = buildNotifSignature(list);
        if (
            document.getElementById("ts-notif-modal-root") &&
            _modalTab === "inbox" &&
            !isModalInputFocused() &&
            sig !== _lastRenderedNotifSig
        ) {
            renderNotificationModalContent();
        }
    }

    function bindRealtimeListener() {
        if (_fbListenerBound) return;
        _fbListenerBound = true;

        var initial = getNotifications();
        processIncomingNotifications(initial, true);

        try {
            if (window.firebase && typeof window.firebase.database === "function") {
                var ref = window.firebase.database().ref("notifications");
                ref.on("value", function(snap) {
                    var val = snap ? snap.val() : null;
                    if (!val) return;
                    var arr = Array.isArray(val) ? val.filter(Boolean) : (typeof val === "object" ? Object.values(val).filter(Boolean) : []);
                    try {
                        var cur = getNotifications();
                        if (JSON.stringify(cur) !== JSON.stringify(arr) && window.tsDB && typeof window.tsDB.getAll === "function") {
                            var all = window.tsDB.getAll();
                            if (all) all.notifications = arr;
                        }
                    } catch (e) {}
                    processIncomingNotifications(arr, false);
                });
            }
        } catch (e) {}

        clearInterval(_pollTimer);
        _pollTimer = setInterval(function() {
            if (!getCurrentUser()) return;
            ensureBellButtonMounted();
            processIncomingNotifications(getNotifications(), false);
        }, 3000);
    }

    // =========================================================================
    // 4. CSS & TOMBOL PENGUMUMAN 📢 DI PORTAL TOPBAR (BEDA DARI LONCENG 🔔)
    // =========================================================================
    function injectStyles() {
        if (document.getElementById("ts-notif-css")) return;
        var st = document.createElement("style");
        st.id = "ts-notif-css";
        st.textContent =
            "#ts-notif-bell-btn { position:relative; border:1.5px solid var(--ts-border); background:#FFFFFF; color:var(--ts-brown-dark); border-radius:999px; padding:6px 12px; font-family:var(--ts-font-body); font-size:12.5px; font-weight:800; cursor:pointer; display:inline-flex; align-items:center; gap:6px; transition:0.15s; box-shadow:var(--ts-shadow-sm); touch-action:manipulation; }" +
            "#ts-notif-bell-btn:hover { border-color:var(--ts-orange); background:var(--ts-cream); }" +
            "#ts-notif-bell-btn.has-unread { border-color:#EA5B4F; background:#FFF5F5; color:#B91C1C; }" +
            "#ts-notif-bell-badge { display:none; min-width:19px; height:19px; padding:0 5px; border-radius:999px; background:#EA5B4F; color:#FFFFFF; font-size:11px; font-weight:800; align-items:center; justify-content:center; }" +
            "#ts-notif-bell-badge.show { display:inline-flex; }" +
            ".ts-notif-tabs { display:flex; gap:6px; flex-wrap:nowrap; overflow-x:auto; padding-bottom:4px; margin-bottom:12px; scrollbar-width:none; -webkit-overflow-scrolling:touch; }" +
            ".ts-notif-tabs::-webkit-scrollbar { display:none; }" +
            ".ts-notif-tab { border:1.5px solid var(--ts-border); background:#FFFFFF; color:var(--ts-brown); border-radius:999px; padding:7px 12px; font-size:12px; font-weight:700; cursor:pointer; white-space:nowrap; flex-shrink:0; touch-action:manipulation; }" +
            ".ts-notif-tab.active { background:var(--ts-brown); color:#FFFFFF; border-color:var(--ts-brown); }" +
            ".ts-notif-item { background:#FFFFFF; border:1.5px solid var(--ts-border); border-left:4px solid #1D9A78; border-radius:12px; padding:11px 13px; margin-bottom:9px; transition:0.14s; }" +
            ".ts-notif-item.unread { background:#FFFBF2; box-shadow:0 3px 12px rgba(245,138,31,0.12); }" +
            ".ts-perm-row { display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap; background:#FFFDF9; border:1.5px solid var(--ts-border); border-radius:12px; padding:11px 13px; margin-bottom:10px; }" +
            ".ts-notif-floating-wrap { position:fixed; top:12px; right:16px; z-index:920; }" +
            "@media (max-width: 768px) {" +
                "#ts-notif-modal-root .ts-input, #ts-notif-modal-root .ts-select, #ts-notif-modal-root .ts-textarea { font-size:16px !important; padding:10px 12px !important; height:auto !important; }" +
                "#ts-notif-modal-root .ts-notif-tab { padding:6px 10px; font-size:11.5px; }" +
            "}";
        document.head.appendChild(st);
    }

    function ensureBellButtonMounted() {
        var user = getCurrentUser();
        var existing = document.getElementById("ts-notif-bell-btn");
        if (!user) {
            if (existing) existing.remove();
            return;
        }
        if (existing && document.body.contains(existing)) return;

        var btn = document.createElement("button");
        btn.type = "button";
        btn.id = "ts-notif-bell-btn";
        btn.title = "Pengumuman Tim, Buat Notifikasi (Manager), & Izin Perangkat";
        btn.innerHTML = '<span>📢</span><span>Notifikasi</span><span id="ts-notif-bell-badge">0</span>';
        btn.onclick = function() { window.tsNotif.openCenter("inbox"); };

        var topbarRight = document.querySelector(".portal-topbar-right, .portal-header-actions, .portal-topbar");
        if (topbarRight) {
            if (topbarRight.classList.contains("portal-topbar")) {
                var lastChild = topbarRight.lastElementChild;
                if (lastChild) lastChild.insertBefore(btn, lastChild.firstChild);
                else topbarRight.appendChild(btn);
            } else {
                topbarRight.insertBefore(btn, topbarRight.firstChild);
            }
        } else {
            btn.className = "ts-notif-floating-wrap";
            document.body.appendChild(btn);
        }
        updateBellBadge();
    }

    function updateBellBadge() {
        var user = getCurrentUser();
        if (!user) return;
        var uid = getUserId(user);
        var unread = getNotifications().filter(function(n) {
            return isTargetedToUser(n, user) && !isReadByUser(n, uid);
        }).length;

        var btn = document.getElementById("ts-notif-bell-btn");
        var badge = document.getElementById("ts-notif-bell-badge");
        if (badge) {
            badge.textContent = unread > 99 ? "99+" : String(unread);
            badge.classList.toggle("show", unread > 0);
        }
        if (btn) {
            btn.classList.toggle("has-unread", unread > 0);
        }
    }

    // =========================================================================
    // 5. RENDER MODAL PUSAT NOTIFIKASI, BUAT BROADCAST MANAGER, & IZIN PERANGKAT
    // =========================================================================
    async function renderNotificationModalContent() {
        var root = document.getElementById("ts-notif-modal-root");
        if (!root) return;

        var user = getCurrentUser();
        if (!user) return;
        var uid = getUserId(user);
        var mgr = isManager();
        if (!mgr && _modalTab === "compose") _modalTab = "inbox";

        var allList = getNotifications();
        _lastRenderedNotifSig = buildNotifSignature(allList);

        var list = allList.filter(function(n) { return isTargetedToUser(n, user); }).slice().reverse();
        var unreadCount = list.filter(function(n) { return !isReadByUser(n, uid); }).length;

        var tabsHtml =
            '<div class="ts-notif-tabs">' +
                '<button type="button" class="ts-notif-tab' + (_modalTab === "inbox" ? " active" : "") + '" onclick="window.tsNotif.setModalTab(\'inbox\')">📥 Kotak Masuk' + (unreadCount > 0 ? (' (' + unreadCount + ')') : '') + '</button>' +
                (mgr ? '<button type="button" class="ts-notif-tab' + (_modalTab === "compose" ? " active" : "") + '" onclick="window.tsNotif.setModalTab(\'compose\')">📢 Buat Notifikasi</button>' : '') +
                '<button type="button" class="ts-notif-tab' + (_modalTab === "permissions" ? " active" : "") + '" onclick="window.tsNotif.setModalTab(\'permissions\')">📱 Izin GPS &amp; Notif</button>' +
            '</div>';

        var bodyHtml = "";

        if (_modalTab === "compose" && mgr) {
            bodyHtml =
                '<form id="ts-notif-compose-form" onsubmit="window.tsNotif.sendBroadcast(event)">' +
                    '<div style="background:var(--ts-cream); border:1px solid var(--ts-border); border-radius:10px; padding:9px 11px; font-size:12px; margin-bottom:10px; line-height:1.45;">' +
                        '🚀 Pesan langsung masuk secara <b>realtime</b> ke perangkat seluruh karyawan &amp; status membacanya tercatat otomatis.' +
                    '</div>' +
                    '<div class="portal-form-grid">' +
                        '<div class="ts-form-group"><label class="ts-label">Kategori / Prioritas *</label>' +
                            '<select id="ts-nf-cat" class="ts-select">' +
                                '<option value="umum">📢 Pengumuman Umum</option>' +
                                '<option value="urgent">🚨 Penting / Urgent</option>' +
                                '<option value="jadwal">📅 Perubahan Jadwal</option>' +
                                '<option value="stars">⭐ Info Trika Stars</option>' +
                                '<option value="ops">📝 Tugas Operasional</option>' +
                            '</select>' +
                        '</div>' +
                        '<div class="ts-form-group"><label class="ts-label">Target Penerima *</label>' +
                            '<select id="ts-nf-target" class="ts-select">' +
                                '<option value="ALL">👥 Semua Karyawan</option>' +
                                '<option value="tutor">👩‍🏫 Khusus Tutor</option>' +
                                '<option value="admin">🗂️ Khusus Admin</option>' +
                                '<option value="fulltimer">💼 Khusus Fulltimer</option>' +
                            '</select>' +
                        '</div>' +
                    '</div>' +
                    '<div class="ts-form-group"><label class="ts-label">Judul Notifikasi *</label><input type="text" id="ts-nf-title" class="ts-input" placeholder="Contoh: Rapat Evaluasi Jam 19.00 WIB" autocomplete="off" required></div>' +
                    '<div class="ts-form-group"><label class="ts-label">Isi Pesan Pemberitahuan *</label><textarea id="ts-nf-msg" class="ts-textarea" rows="4" placeholder="Tuliskan detail informasi yang perlu dibaca karyawan..." required></textarea></div>' +
                    '<div style="display:flex; justify-content:flex-end; gap:8px; flex-wrap:wrap;">' +
                        '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsNotif.setModalTab(\'inbox\')">Batal</button>' +
                        '<button type="submit" class="ts-btn ts-btn-primary ts-btn-sm" style="flex:1; min-width:170px;">🚀 Kirim Notifikasi Realtime</button>' +
                    '</div>' +
                '</form>';
        } else if (_modalTab === "permissions") {
            var nPerm = getNotificationPermStatus();
            var gPerm = await getGpsPermStatus();
            var gpsData = getSavedGps();

            var nBadge = nPerm === "granted"
                ? '<span class="ts-badge ts-badge-green">✅ Diizinkan</span>'
                : (nPerm === "denied" ? '<span class="ts-badge ts-badge-red">❌ Diblokir Browser</span>' : '<span class="ts-badge ts-badge-orange">⏳ Belum Aktif</span>');

            var gBadge = gPerm === "granted"
                ? '<span class="ts-badge ts-badge-green">✅ Aktif</span>'
                : (gPerm === "denied" ? '<span class="ts-badge ts-badge-red">❌ Diblokir Browser</span>' : '<span class="ts-badge ts-badge-orange">⏳ Belum Aktif</span>');

            bodyHtml =
                '<div style="background:linear-gradient(135deg,#4A2B13,#9A5316); color:#FFF9F2; border-radius:12px; padding:12px 14px; margin-bottom:12px;">' +
                    '<div style="font-weight:800; font-size:14.5px;">📱 Aktivasi Izin Perangkat Trika Sentia</div>' +
                    '<div style="font-size:12px; color:#FCE7CC; margin-top:3px;">Aktifkan izin <b>GPS Lokasi</b> dan <b>Push Notifikasi</b> agar pengumuman Manager masuk realtime ke layar HP Anda.</div>' +
                    '<button type="button" class="ts-btn ts-btn-gold ts-btn-sm" style="margin-top:9px; width:100%;" onclick="window.tsNotif.requestAllDevicePermissions()">⚡ Aktifkan GPS &amp; Notifikasi Sekaligus</button>' +
                '</div>' +

                '<div class="ts-perm-row">' +
                    '<div style="flex:1; min-width:180px;">' +
                        '<div style="font-weight:800; font-size:13px;">🔔 Push Notifikasi Perangkat ' + nBadge + '</div>' +
                        '<div class="ts-text-muted" style="font-size:11.5px; margin-top:2px;">Memungkinkan pesan Manager muncul di bilah notifikasi HP/Laptop.</div>' +
                    '</div>' +
                    (nPerm === "granted"
                        ? '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsNotif.sendTestLocalNotif()">🔔 Tes Bunyi</button>'
                        : '<button type="button" class="ts-btn ts-btn-primary ts-btn-xs" onclick="window.tsNotif.enableNotificationOnly()">Izinkan Notif</button>') +
                '</div>' +

                '<div class="ts-perm-row">' +
                    '<div style="flex:1; min-width:180px;">' +
                        '<div style="font-weight:800; font-size:13px;">📍 Izin GPS / Lokasi Perangkat ' + gBadge + '</div>' +
                        '<div class="ts-text-muted" style="font-size:11.5px; margin-top:2px;">' +
                            (gpsData
                                ? ('Lokasi terakhir: <b>' + gpsData.lat + ', ' + gpsData.lng + '</b> (±' + gpsData.accuracy + 'm)')
                                : 'Digunakan untuk verifikasi lokasi presensi & Check-in.') +
                        '</div>' +
                    '</div>' +
                    '<button type="button" class="ts-btn ts-btn-success ts-btn-xs" onclick="window.tsNotif.enableGpsOnly()">' + (gPerm === "granted" ? '🔄 Perbarui' : '📍 Aktifkan') + '</button>' +
                '</div>' +

                ((nPerm === "denied" || gPerm === "denied")
                    ? '<div style="background:#FEE2E2; border:1px solid #FCA5A5; color:#991B1B; border-radius:10px; padding:9px 11px; font-size:11.5px;">⚠️ Izin sedang diblokir browser. Buka Pengaturan Situs browser HP Anda, ubah <b>Notifications</b> &amp; <b>Location</b> ke <b>Izinkan</b>, lalu muat ulang.</div>'
                    : '');
        } else {
            var usersTotal = getTotalUsersCount();
            var headerTools =
                '<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:10px;">' +
                    '<span class="ts-text-muted" style="font-size:12px;"><b>' + list.length + '</b> pesan' + (unreadCount > 0 ? (' • <b>' + unreadCount + ' baru</b>') : '') + '</span>' +
                    '<div style="display:flex; gap:6px; flex-wrap:wrap;">' +
                        (unreadCount > 0 ? '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsNotif.markAllAsRead()">✅ Baca Semua</button>' : '') +
                        (mgr ? '<button type="button" class="ts-btn ts-btn-primary ts-btn-xs" onclick="window.tsNotif.setModalTab(\'compose\')">➕ Buat Notifikasi</button>' : '') +
                    '</div>' +
                '</div>';

            var itemsHtml = list.length === 0
                ? '<div class="portal-empty-box" style="padding:22px 14px;">Belum ada pengumuman dari Manager.' + (mgr ? '<div style="margin-top:10px;"><button type="button" class="ts-btn ts-btn-primary ts-btn-sm" onclick="window.tsNotif.setModalTab(\'compose\')">📢 Buat Notifikasi Pertama</button></div>' : '') + '</div>'
                : list.map(function(n) {
                    var cat = getCategoryMeta(n.category);
                    var unread = !isReadByUser(n, uid);
                    var readers = n.readBy ? Object.keys(n.readBy).map(function(k) { return n.readBy[k].nama; }) : [];
                    var targetLbl = n.target === "ALL" ? "Semua Karyawan" : ("Khusus " + String(n.target || "").toUpperCase());

                    return '<div class="ts-notif-item' + (unread ? ' unread' : '') + '" style="border-left-color:' + cat.border + ';">' +
                        '<div style="display:flex; justify-content:space-between; align-items:flex-start; gap:6px; flex-wrap:wrap; margin-bottom:5px;">' +
                            '<div style="display:flex; align-items:center; gap:5px; flex-wrap:wrap;">' +
                                '<span class="ts-badge ' + cat.badge + '" style="font-size:10px;">' + cat.label + '</span>' +
                                '<span class="ts-badge ts-badge-brown" style="font-size:10px;">' + esc(targetLbl) + '</span>' +
                                (unread ? '<span class="ts-badge ts-badge-red" style="font-size:10px;">BARU</span>' : '') +
                            '</div>' +
                            '<span class="ts-text-muted" style="font-size:10.5px;">' + formatDateTime(n.createdAt) + '</span>' +
                        '</div>' +
                        '<div style="font-weight:800; font-size:14px; color:var(--ts-brown-dark); margin-bottom:4px;">' + esc(n.title) + '</div>' +
                        '<div style="font-size:13px; color:var(--ts-text); line-height:1.5; white-space:pre-line; word-break:break-word;">' + esc(n.message) + '</div>' +
                        '<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-top:9px; padding-top:8px; border-top:1px dashed var(--ts-border); font-size:11.5px;">' +
                            '<span class="ts-text-muted">Pengirim: <b>' + esc(n.senderName || "Manager") + '</b>' + (mgr ? (' • Dibaca: <b>' + readers.length + '/' + usersTotal + '</b>' + (readers.length ? (' (' + esc(readers.join(", ")) + ')') : '')) : '') + '</span>' +
                            '<div style="display:flex; gap:5px;">' +
                                (unread ? '<button type="button" class="ts-btn ts-btn-success ts-btn-xs" onclick="window.tsNotif.markAsRead(\'' + escJs(n.id) + '\')">✓ Dibaca</button>' : '<span style="color:#15803D; font-weight:700;">✓ Dibaca</span>') +
                                (mgr ? '<button type="button" class="ts-btn ts-btn-danger ts-btn-xs" onclick="window.tsNotif.deleteNotification(\'' + escJs(n.id) + '\')">🗑️</button>' : '') +
                            '</div>' +
                        '</div>' +
                    '</div>';
                }).join("");

            bodyHtml = headerTools + '<div style="max-height:54vh; overflow-y:auto; padding-right:2px;">' + itemsHtml + '</div>';
        }

        root.innerHTML = tabsHtml + bodyHtml;
    }

    // =========================================================================
    // 6. AUTO-ONBOARDING IZIN PERANGKAT SAAT MASUK PORTAL
    // =========================================================================
    async function maybeShowPermissionPrompt() {
        var user = getCurrentUser();
        if (!user) return;
        if (sessionStorage.getItem(PROMPT_DISMISSED_KEY) === "1") return;

        var nPerm = getNotificationPermStatus();
        var gPerm = await getGpsPermStatus();
        if ((nPerm === "granted" || nPerm === "unsupported") && (gPerm === "granted" || gPerm === "unsupported")) return;
        if (nPerm === "denied" && gPerm === "denied") return;

        var dyn = document.getElementById("modal-ts-dynamic");
        if (dyn && dyn.style.display === "flex") return;

        sessionStorage.setItem(PROMPT_DISMISSED_KEY, "1");

        var html =
            '<div style="text-align:center; padding:6px 4px;">' +
                '<div style="font-size:38px; margin-bottom:6px;">📍🔔</div>' +
                '<h3 style="margin:0 0 8px; color:var(--ts-brown-dark);">Aktifkan Izin Perangkat</h3>' +
                '<p class="ts-text-muted" style="font-size:13px; line-height:1.5; margin:0 0 14px;">Aktifkan <b>Push Notifikasi Realtime</b> dan <b>Lokasi GPS</b> agar pengumuman Manager langsung masuk ke layar perangkat Anda.</p>' +
                '<div style="display:flex; justify-content:center; gap:8px; flex-wrap:wrap;">' +
                    '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsApp.closeModal(\'modal-ts-dynamic\')">Nanti Saja</button>' +
                    '<button type="button" class="ts-btn ts-btn-primary ts-btn-sm" onclick="window.tsNotif.requestAllDevicePermissions(true)">⚡ Izinkan GPS &amp; Notifikasi</button>' +
                '</div>' +
            '</div>';

        if (window.tsApp && typeof window.tsApp.openDynamicModal === "function") {
            window.tsApp.openDynamicModal("📱 Izin Perangkat (GPS & Notifikasi)", html, 460);
        }
    }

    // =========================================================================
    // 7. PUBLIC API window.tsNotif
    // =========================================================================
    window.tsNotif = {
        openCenter: function(tabName) {
            _modalTab = tabName || "inbox";
            window.tsApp.openDynamicModal("📢 Pengumuman Tim & Izin Perangkat", '<div id="ts-notif-modal-root">Memuat...</div>', 700);
            renderNotificationModalContent();
        },

        setModalTab: function(tabName) {
            _modalTab = tabName || "inbox";
            renderNotificationModalContent();
        },

        enableNotificationOnly: async function() {
            var res = await requestNotificationPermission();
            if (res === "granted") {
                window.tsApp.toast("✅ Push Notifikasi perangkat berhasil diaktifkan!", "success");
                this.sendTestLocalNotif();
            } else if (res === "denied") {
                window.tsApp.toast("❌ Izin notifikasi ditolak. Aktifkan lewat pengaturan situs browser.", "error");
            }
            renderNotificationModalContent();
        },

        enableGpsOnly: async function() {
            window.tsApp.toast("📍 Meminta izin lokasi GPS perangkat...", "");
            var res = await requestGpsPermission();
            if (res.ok) {
                window.tsApp.toast("✅ GPS aktif (" + res.coords.lat + ", " + res.coords.lng + ")", "success");
            } else {
                window.tsApp.toast("⚠️ " + (res.message || "Gagal mengaktifkan GPS."), "error");
            }
            renderNotificationModalContent();
        },

        requestAllDevicePermissions: async function(closeOnFinish) {
            var nRes = await requestNotificationPermission();
            var gRes = await requestGpsPermission();

            var msgs = [];
            msgs.push("Notifikasi: " + (nRes === "granted" ? "✅ Aktif" : "❌ " + nRes));
            msgs.push("GPS: " + (gRes.ok ? "✅ Aktif" : "⚠️ " + gRes.status));
            window.tsApp.toast(msgs.join(" • "), (nRes === "granted" && gRes.ok) ? "success" : "");

            if (nRes === "granted") {
                this.sendTestLocalNotif();
            }
            if (closeOnFinish) {
                window.tsApp.closeModal("modal-ts-dynamic");
            } else {
                renderNotificationModalContent();
            }
        },

        sendTestLocalNotif: function() {
            fireDeviceNotification({
                id: "test_" + Date.now(),
                category: "umum",
                title: "Push Notifikasi Aktif!",
                message: "Perangkat Anda siap menerima pemberitahuan realtime dari Trika Sentia Learning Centre.",
                senderName: "Sistem Trika Sentia"
            });
        },

        sendBroadcast: function(e) {
            e.preventDefault();
            if (!isManager()) {
                window.tsApp.toast("Hanya Manager yang dapat membuat notifikasi tim.", "error");
                return;
            }
            var user = getCurrentUser();
            var uid = getUserId(user);
            var cat = (document.getElementById("ts-nf-cat") || {}).value || "umum";
            var target = (document.getElementById("ts-nf-target") || {}).value || "ALL";
            var title = ((document.getElementById("ts-nf-title") || {}).value || "").trim();
            var msg = ((document.getElementById("ts-nf-msg") || {}).value || "").trim();
            if (!title || !msg) {
                window.tsApp.toast("Lengkapi judul dan isi pesan terlebih dahulu.", "error");
                return;
            }

            var list = getNotifications();
            var readInit = {};
            readInit[uid] = { nama: user.nama, readAt: Date.now() };

            var newNotif = {
                id: "nf_" + Date.now() + "_" + Math.floor(Math.random() * 999),
                category: cat,
                target: target,
                title: title,
                message: msg,
                senderId: uid,
                senderName: user.nama,
                createdAt: Date.now(),
                readBy: readInit
            };

            list.push(newNotif);
            if (list.length > 100) list = list.slice(list.length - 100);
            saveNotifications(list);

            var seen = getSeenMap(uid);
            seen[newNotif.id] = true;
            saveSeenMap(uid, seen);
            _knownIds[newNotif.id] = true;

            window.tsApp.toast("🚀 Notifikasi realtime terkirim ke karyawan!", "success");
            _modalTab = "inbox";
            renderNotificationModalContent();
            updateBellBadge();
        },

        markAsRead: function(notifId) {
            var user = getCurrentUser();
            if (!user) return;
            var uid = getUserId(user);
            var list = getNotifications();
            var changed = false;
            list.forEach(function(n) {
                if (n && n.id === notifId) {
                    if (!n.readBy || typeof n.readBy !== "object") n.readBy = {};
                    if (!n.readBy[uid]) {
                        n.readBy[uid] = { nama: user.nama, readAt: Date.now() };
                        changed = true;
                    }
                }
            });
            if (changed) saveNotifications(list);
            updateBellBadge();
            renderNotificationModalContent();
        },

        markAllAsRead: function() {
            var user = getCurrentUser();
            if (!user) return;
            var uid = getUserId(user);
            var list = getNotifications();
            var changed = false;
            list.forEach(function(n) {
                if (n && isTargetedToUser(n, user)) {
                    if (!n.readBy || typeof n.readBy !== "object") n.readBy = {};
                    if (!n.readBy[uid]) {
                        n.readBy[uid] = { nama: user.nama, readAt: Date.now() };
                        changed = true;
                    }
                }
            });
            if (changed) saveNotifications(list);
            window.tsApp.toast("✅ Semua notifikasi ditandai sudah dibaca.", "success");
            updateBellBadge();
            renderNotificationModalContent();
        },

        deleteNotification: function(notifId) {
            if (!isManager()) return;
            window.tsApp.dialog("confirm", "🗑️ Hapus Notifikasi?", "Hapus pemberitahuan ini untuk semua karyawan?", "", function(ok) {
                if (!ok) return;
                var next = getNotifications().filter(function(n) { return n && n.id !== notifId; });
                saveNotifications(next);
                window.tsApp.toast("Notifikasi dihapus.", "");
                updateBellBadge();
                renderNotificationModalContent();
            });
        },

        getSavedGps: getSavedGps
    };

    // =========================================================================
    // 8. AUTO-INIT SAAT KARYAWAN LOGIN KE PORTAL
    // =========================================================================
    function bootWhenLoggedIn() {
        injectStyles();
        var user = getCurrentUser();
        var uid = getUserId(user);
        if (!user || !uid) return;

        ensureBellButtonMounted();
        if (_initializedForUser !== uid) {
            _initializedForUser = uid;
            _knownIds = {};
            bindRealtimeListener();
            setTimeout(maybeShowPermissionPrompt, 1200);
        }
        updateBellBadge();
    }

    document.addEventListener("DOMContentLoaded", function() {
        setTimeout(bootWhenLoggedIn, 600);
        setInterval(bootWhenLoggedIn, 2500);
    });
})();