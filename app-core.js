/* =========================================================================
   TRIKA SENTIA — CORE ROUTER, PORTAL SHELL (4 ROLE), DIALOG, & ALERTS
   ========================================================================= */

(function() {
    var _activeView = "public";
    var _activeTab = "dashboard";
    var _dialogCallback = null;
    var _dialogType = "alert";

    var _dashSubTab = "beranda"; // "beranda" atau "tugas" (untuk Admin & Full Timer)
    var _dashCalScope = "MINE";  // "MINE" (Jadwal Saya) atau "ALL" (Semua Jadwal)
    var _dashCalMode = "TODAY";  // "TODAY" (Kalender Harian 15m) atau "WEEK" (Mingguan)
    var _dashCalDate = "";

    var MENU_CONFIG = {
        manager: [
            { id: "dashboard",    label: "Dashboard",         icon: "🏠", bottom: true },
            { id: "siswa-mutasi", label: "Akademik & Jadwal", icon: "👥", bottom: true },
            { id: "spp-keuangan", label: "Keuangan & SPP",    icon: "💳", bottom: true },
            { id: "dokumen-eval", label: "Dokumen & Rapor",   icon: "📂", bottom: true },
            { id: "admin-ops",    label: "Tim & Evaluasi",    icon: "📋", bottom: false },
            { id: "pengaturan",   label: "Pengaturan",        icon: "⚙️", bottom: false },
            { id: "sesiku",       label: "Sesiku",            icon: "📚", bottom: false }
        ],
        admin: [
            { id: "dashboard",    label: "Dashboard",         icon: "🏠", bottom: true },
            { id: "siswa-mutasi", label: "Akademik & Jadwal", icon: "👥", bottom: true },
            { id: "spp-keuangan", label: "Keuangan & SPP",    icon: "💳", bottom: true },
            { id: "dokumen-eval", label: "Dokumen & Rapor",   icon: "📂", bottom: true },
            { id: "pengaturan",   label: "Pengaturan",        icon: "⚙️", bottom: false },
            { id: "sesiku",       label: "Sesiku",            icon: "📚", bottom: true }
        ],
        fulltimer: [
            { id: "dashboard",    label: "Dashboard",         icon: "🏠", bottom: true },
            { id: "siswa-mutasi", label: "Akademik & Jadwal", icon: "👥", bottom: true },
            { id: "spp-keuangan", label: "Keuangan & SPP",    icon: "💳", bottom: true },
            { id: "dokumen-eval", label: "Dokumen & Rapor",   icon: "📂", bottom: true },
            { id: "pengaturan",   label: "Pengaturan",        icon: "⚙️", bottom: false },
            { id: "sesiku",       label: "Sesiku",            icon: "📚", bottom: true }
        ],
        tutor: [
            { id: "dashboard",    label: "Dashboard",         icon: "🏠", bottom: true },
            { id: "dokumen-eval", label: "Dokumen & Rapor",   icon: "📂", bottom: true },
            { id: "sesiku",       label: "Sesiku",            icon: "📚", bottom: true }
        ]
    };

    var MOOD_OPTIONS = [
        { key: "happy",    emoji: "😄", label: "Senang",   bg: "#FDE047" },
        { key: "calm",     emoji: "😊", label: "Tenang",   bg: "#4ADE80" },
        { key: "okay",     emoji: "🙂", label: "Biasa",    bg: "#BEF264" },
        { key: "tired",    emoji: "😮‍💨", label: "Lelah",    bg: "#FDBA74" },
        { key: "sad",      emoji: "😢", label: "Sedih",    bg: "#7DD3FC" },
        { key: "stressed", emoji: "😣", label: "Stres",    bg: "#C084FC" },
        { key: "angry",    emoji: "😡", label: "Kesal",    bg: "#F87171" }
    ];
    var _moodPickerCallback = null;
    var _moodPickerTargetDate = "";
    var _moodPickerSelectedKey = "";
    var _moodPickerReturnToCal = false;
    var _moodViewMonth = "";

    window.tsApp = {
        escapeHtml: function(str) {
            return String(str === undefined || str === null ? "" : str)
                .replace(/&/g, "&amp;")
                .replace(/</g, "&lt;")
                .replace(/>/g, "&gt;")
                .replace(/"/g, "&quot;")
                .replace(/'/g, "&#39;");
        },
        escapeJsStr: function(str) {
            return String(str === undefined || str === null ? "" : str)
                .replace(/\\/g, "\\\\")
                .replace(/'/g, "\\'")
                .replace(/"/g, "&quot;")
                .replace(/\r?\n/g, " ");
        },
        restoreFocusById: function(inputId) {
            setTimeout(function() {
                var el = document.getElementById(inputId);
                if (!el) return;
                el.focus();
                try {
                    var len = el.value.length;
                    el.setSelectionRange(len, len);
                } catch (e) {}
            }, 0);
        },
        formatRupiah: function(num) {
            var n = Number(num) || 0;
            return "Rp" + n.toLocaleString("id-ID");
        },
        getTodayISO: function() {
            var d = new Date();
            return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
        },
        getMonthKey: function(dateObj) {
            var d = dateObj || new Date();
            return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
        },
        getIndonesianDayName: function(isoDateStr) {
            var parts = String(isoDateStr || this.getTodayISO()).split("T")[0].split("-");
            var d = parts.length === 3
                ? new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10))
                : new Date();
            var map = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
            return map[d.getDay()] || "Senin";
        },
        formatTanggalIndo: function(isoStr) {
            if (!isoStr) return "-";
            var parts = String(isoStr).split("T")[0].split("-");
            if (parts.length !== 3) return isoStr;
            var bulan = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
            var mIdx = parseInt(parts[1], 10) - 1;
            return parseInt(parts[2], 10) + " " + (bulan[mIdx] || parts[1]) + " " + parts[0];
        },
        openWhatsApp: function(phoneRaw, messageText) {
            var cleanPhone = String(phoneRaw || "").replace(/[^0-9]/g, "");
            if (cleanPhone.indexOf("0") === 0) cleanPhone = "62" + cleanPhone.slice(1);
            if (!cleanPhone) {
                var cfg = window.tsDB.get("config") || {};
                cleanPhone = cfg.whatsappNumber || "6287882412877";
            }
            window.open("https://wa.me/" + cleanPhone + "?text=" + encodeURIComponent(messageText || ""), "_blank");
        },

        toast: function(msg, type) {
            var cont = document.getElementById("ts-toast-container");
            if (!cont) return;
            var div = document.createElement("div");
            div.className = "ts-toast " + (type || "");
            div.textContent = msg;
            cont.appendChild(div);
            setTimeout(function() {
                div.style.opacity = "0";
                div.style.transition = "opacity 0.3s";
                setTimeout(function() { if (div.parentNode) div.remove(); }, 300);
            }, 3000);
        },
        openModal: function(id) {
            var el = document.getElementById(id);
            if (el) el.style.display = "flex";
        },
        closeModal: function(id) {
            var el = document.getElementById(id);
            if (el) el.style.display = "none";
        },
        openDynamicModal: function(title, bodyHtml, maxWidthPx) {
            var titleEl = document.getElementById("modal-ts-dynamic-title");
            var bodyEl = document.getElementById("modal-ts-dynamic-body");
            var boxEl = document.getElementById("modal-ts-dynamic-box");
            if (titleEl) titleEl.innerHTML = title;
            if (bodyEl) bodyEl.innerHTML = bodyHtml;
            if (boxEl) boxEl.style.maxWidth = (maxWidthPx || 640) + "px";
            this.openModal("modal-ts-dynamic");
        },
        dialog: function(type, title, msg, defaultVal, callback) {
            _dialogType = type;
            _dialogCallback = callback;
            document.getElementById("ts-dialog-title").textContent = title || "Informasi";
            document.getElementById("ts-dialog-msg").textContent = msg || "";
            var inp = document.getElementById("ts-dialog-input");
            var cancelBtn = document.getElementById("ts-dialog-cancel");
            if (type === "prompt") {
                inp.style.display = "block";
                inp.value = defaultVal || "";
                cancelBtn.style.display = "inline-flex";
            } else if (type === "confirm") {
                inp.style.display = "none";
                cancelBtn.style.display = "inline-flex";
            } else {
                inp.style.display = "none";
                cancelBtn.style.display = "none";
            }
            this.openModal("modal-ts-dialog");
            if (type === "prompt") setTimeout(function() { inp.focus(); }, 60);
        },
        resolveDialog: function(isOk) {
            var inp = document.getElementById("ts-dialog-input");
            var cb = _dialogCallback;
            var t = _dialogType;
            _dialogCallback = null;
            this.closeModal("modal-ts-dialog");
            if (!cb) return;
            if (t === "prompt") cb(isOk ? inp.value : null);
            else if (t === "confirm") cb(Boolean(isOk));
            else cb();
        },

        // === NOTIFIKASI PRIORITAS (ALPHA >= 5, KUOTA PENUH, WAITING LIST, & IZIN PULANG CEPAT) ===
        getPriorityAlerts: function() {
            var alerts = [];
            var cfg = window.tsDB.get("config") || {};
            var threshold = Number(cfg.alphaThreshold) || 5;
            var user = window.tsAuth.getUser();
            var isTutor = Boolean(user && user.role === "tutor");

            // 0. Permintaan Konfirmasi Pulang Lebih Cepat (Khusus Manager)
            if (user && user.role === "manager") {
                var checkins = window.tsDB.get("adminCheckins") || [];
                checkins.forEach(function(c) {
                    if (c.earlyCheckoutStatus === "pending") {
                        alerts.push({
                            type: "warning",
                            icon: "⏳",
                            title: "Konfirmasi Pulang Cepat: " + c.nama,
                            desc: "Check-out jam " + c.checkOut + " WIB (jadwal pulang " + (c.scheduledCheckout || "-") + " WIB). Alasan: " + (c.earlyCheckoutReason || "-"),
                            actionTab: "admin-ops"
                        });
                    }
                });
            }

            // 1. Siswa Alpha >= batas (default 5x)
            (window.tsDB.get("students") || []).forEach(function(s) {
                if (s.status !== "Aktif") return;
                var alpha = window.tsDB.getStudentAlphaCount(s.id);
                if (alpha >= threshold) {
                    alerts.push({
                        type: "danger",
                        icon: "🚨",
                        title: "Tindak Lanjut Alpha: " + s.nama,
                        desc: "Sudah Alpha " + alpha + "x. Segera hubungi orang tua (" + s.ortuNama + ").",
                        actionTab: "siswa-mutasi"
                    });
                }
            });

            // 2 & 3. Waiting List & Kuota Penuh TIDAK ditampilkan pada akun Tutor
            if (!isTutor) {
                var wl = (window.tsDB.get("waitingList") || []).filter(function(w) { return w.status !== "Sudah Diterima"; });
                if (wl.length > 0) {
                    alerts.push({
                        type: "info",
                        icon: "⏳",
                        title: wl.length + " Calon Siswa di Waiting List",
                        desc: "Menunggu ketersediaan kursi atau pembukaan kelas baru.",
                        actionTab: "siswa-mutasi"
                    });
                }

                var allSchAlert = window.tsDB.get("schedules") || [];
                (window.tsDB.get("programs") || []).forEach(function(p) {
                    var q = window.tsDB.getProgramQuota(p.id);
                    if (q.isFull) {
                        alerts.push({
                            type: "warning",
                            icon: "📌",
                            title: "Semua Sesi Penuh: " + p.nama + " (" + q.filled + "/" + q.max + ")",
                            desc: "Seluruh sesi program ini penuh. Pendaftar baru otomatis masuk Waiting List.",
                            actionTab: "siswa-mutasi"
                        });
                    } else if (q.fullSessions > 0) {
                        var fullList = allSchAlert.filter(function(sch) {
                            return sch.programId === p.id && window.tsDB.getSessionQuota(sch).isFull;
                        }).map(function(sch) {
                            var sq = window.tsDB.getSessionQuota(sch);
                            return sch.hari.slice(0, 3) + " " + sch.jamMulai + " " + sch.ruangan + " (" + sq.filled + "/" + sq.max + ")";
                        });
                        alerts.push({
                            type: "info",
                            icon: "📍",
                            title: "Sesi Penuh (" + p.nama + "): " + fullList.length + " Sesi Full",
                            desc: fullList.join(", ") + " • Masih tersedia " + q.openSessions + " sesi lain (" + q.openSeats + " kursi).",
                            actionTab: "siswa-mutasi"
                        });
                    }
                });
            }

            return alerts;
        },

        updateAlertBadge: function() {
            var alerts = this.getPriorityAlerts();
            var badge = document.getElementById("portal-alert-count");
            if (!badge) return;
            if (alerts.length > 0) {
                badge.textContent = String(alerts.length);
                badge.style.display = "inline-block";
            } else {
                badge.style.display = "none";
            }
        },

        openAlertsModal: function() {
            var alerts = this.getPriorityAlerts();
            var html = "";
            if (alerts.length === 0) {
                html = '<div class="ts-text-center" style="padding:28px; color:var(--ts-muted);">✅ Semua operasional aman. Tidak ada peringatan prioritas saat ini.</div>';
            } else {
                html = '<div style="display:flex; flex-direction:column; gap:10px;">';
                alerts.forEach(function(a) {
                    var borderCol = a.type === "danger" ? "var(--ts-coral)" : (a.type === "warning" ? "var(--ts-orange)" : "var(--ts-blue)");
                    var bgCol = a.type === "danger" ? "var(--ts-coral-soft)" : (a.type === "warning" ? "#FFF7EA" : "var(--ts-blue-soft)");
                    html += '<div style="background:' + bgCol + '; border-left:4px solid ' + borderCol + '; padding:12px 14px; border-radius:10px; display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap;">' +
                        '<div style="flex:1; min-width:200px;">' +
                            '<div style="font-weight:800; font-size:13.5px; color:var(--ts-brown-dark);">' + a.icon + ' ' + window.tsApp.escapeHtml(a.title) + '</div>' +
                            '<div style="font-size:12px; color:var(--ts-muted); margin-top:2px;">' + window.tsApp.escapeHtml(a.desc) + '</div>' +
                        '</div>' +
                        '<button type="button" class="ts-btn ts-btn-xs ts-btn-brown" onclick="window.tsApp.closeModal(\'modal-ts-dynamic\'); window.tsApp.openPortalTab(\'' + a.actionTab + '\');">Buka ➔</button>' +
                    '</div>';
                });
                html += '</div>';
            }
            this.openDynamicModal("🔔 Pusat Notifikasi Prioritas", html, 580);
        },

        // === CATATANKU: TO-DO LIST PRIBADI (TERPISAH TIAP AKUN, SEMUA PERAN) ===
        updateMyNotesBadge: function() {
            var user = window.tsAuth.getUser();
            var badge = document.getElementById("portal-mynotes-count");
            if (!badge) return;
            if (!user) { badge.style.display = "none"; return; }

            var allTodos = window.tsDB.get("personalTodos") || {};
            var myList = Array.isArray(allTodos[user.username]) ? allTodos[user.username] : [];
            var pendingCnt = myList.filter(function(item) { return !item.done; }).length;
            if (pendingCnt > 0) {
                badge.textContent = String(pendingCnt);
                badge.style.display = "inline-flex";
            } else {
                badge.style.display = "none";
            }
        },

        openMyNotesModal: function() {
            var user = window.tsAuth.getUser();
            if (!user) return;
            var esc = this.escapeHtml;
            var allTodos = window.tsDB.get("personalTodos") || {};
            var myList = Array.isArray(allTodos[user.username]) ? allTodos[user.username] : [];
            var doneCnt = myList.filter(function(it) { return it.done; }).length;

            var itemsHtml = myList.map(function(it) {
                return '<div class="task-check-card' + (it.done ? " done" : "") + '" style="padding:10px 12px;">' +
                    '<label style="display:flex; align-items:flex-start; gap:10px; flex:1; cursor:pointer; min-width:180px;">' +
                        '<input type="checkbox" ' + (it.done ? "checked" : "") + ' style="width:18px; height:18px; accent-color:var(--ts-teal); margin-top:2px; cursor:pointer;" onchange="window.tsApp.toggleMyTodo(\'' + esc(it.id) + '\')">' +
                        '<div style="font-size:13px; font-weight:700; color:var(--ts-brown-dark); word-break:break-word;' + (it.done ? " text-decoration:line-through; opacity:0.72;" : "") + '">' + esc(it.text) + '</div>' +
                    '</label>' +
                    '<div style="display:flex; gap:5px; flex-shrink:0;">' +
                        '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsApp.editMyTodo(\'' + esc(it.id) + '\')" title="Edit">✏️</button>' +
                        '<button type="button" class="ts-btn ts-btn-danger ts-btn-xs" onclick="window.tsApp.deleteMyTodo(\'' + esc(it.id) + '\')" title="Hapus">🗑️</button>' +
                    '</div>' +
                '</div>';
            }).join("");

            var bodyHtml =
                '<div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:12px;">' +
                    '<span class="ts-badge ts-badge-brown">👤 Catatan Pribadi: ' + esc(user.nama) + '</span>' +
                    '<span class="ts-badge ts-badge-green">✅ Selesai: ' + doneCnt + ' / ' + myList.length + '</span>' +
                '</div>' +
                '<form onsubmit="window.tsApp.addMyTodo(event)" style="display:flex; gap:8px; margin-bottom:14px;">' +
                    '<input type="text" id="ts-mynotes-input" class="ts-input" placeholder="Tulis to-do list baru..." required style="flex:1;">' +
                    '<button type="submit" class="ts-btn ts-btn-primary ts-btn-sm">➕ Tambah</button>' +
                '</form>' +
                '<div style="display:flex; flex-direction:column; gap:8px; max-height:52vh; overflow-y:auto;">' +
                    (itemsHtml || '<div class="ts-text-center ts-text-muted" style="padding:24px;">Belum ada to-do list. Tambahkan catatan pribadi Anda di atas.</div>') +
                '</div>';

            this.openDynamicModal("📝 Catatanku (To-Do List)", bodyHtml, 560);
            setTimeout(function() {
                var inp = document.getElementById("ts-mynotes-input");
                if (inp) inp.focus();
            }, 60);
        },

        addMyTodo: function(e) {
            e.preventDefault();
            var user = window.tsAuth.getUser();
            var inp = document.getElementById("ts-mynotes-input");
            var val = inp ? inp.value.trim() : "";
            if (!user || !val) return;

            var allTodos = window.tsDB.get("personalTodos") || {};
            if (!Array.isArray(allTodos[user.username])) allTodos[user.username] = [];
            allTodos[user.username].unshift({
                id: "todo_" + Date.now(),
                text: val,
                done: false,
                createdAt: new Date().toISOString()
            });
            window.tsDB.set("personalTodos", allTodos);
            this.updateMyNotesBadge();
            this.openMyNotesModal();
        },

        toggleMyTodo: function(todoId) {
            var user = window.tsAuth.getUser();
            if (!user) return;
            var allTodos = window.tsDB.get("personalTodos") || {};
            var list = Array.isArray(allTodos[user.username]) ? allTodos[user.username] : [];
            var item = list.find(function(x) { return x.id === todoId; });
            if (!item) return;
            item.done = !item.done;
            window.tsDB.set("personalTodos", allTodos);
            this.updateMyNotesBadge();
            this.openMyNotesModal();
        },

        editMyTodo: function(todoId) {
            var user = window.tsAuth.getUser();
            if (!user) return;
            var allTodos = window.tsDB.get("personalTodos") || {};
            var list = Array.isArray(allTodos[user.username]) ? allTodos[user.username] : [];
            var item = list.find(function(x) { return x.id === todoId; });
            if (!item) return;
            var self = this;

            this.dialog("prompt", "✏️ Edit To-Do List", "Ubah isi catatan Anda:", item.text, function(newText) {
                if (newText === null) return;
                var clean = String(newText).trim();
                if (!clean) return;
                item.text = clean;
                window.tsDB.set("personalTodos", allTodos);
                self.toast("Catatan diperbarui!", "success");
                self.openMyNotesModal();
            });
        },

        deleteMyTodo: function(todoId) {
            var user = window.tsAuth.getUser();
            if (!user) return;
            var allTodos = window.tsDB.get("personalTodos") || {};
            var list = Array.isArray(allTodos[user.username]) ? allTodos[user.username] : [];
            allTodos[user.username] = list.filter(function(x) { return x.id !== todoId; });
            window.tsDB.set("personalTodos", allTodos);
            this.updateMyNotesBadge();
            this.openMyNotesModal();
        },

        // === PROFIL & GANTI PASSWORD MANDIRI (SEMUA AKUN) ===
        openProfilePasswordModal: function() {
            var user = window.tsAuth.getUser();
            if (!user) return;
            var esc = this.escapeHtml;
            var roleLbl = user.role === "manager" ? "Manager" : (user.role === "admin" ? "Admin" : (user.role === "fulltimer" ? "Full Timer" : "Tutor"));

            var todayIso = this.getTodayISO();
            var myMoods = ((window.tsDB.get("moodLogs") || {})[user.username]) || {};
            var todayMood = myMoods[todayIso] ? MOOD_OPTIONS.find(function(m) { return m.key === myMoods[todayIso].moodKey; }) : null;
            var isSundayToday = this.getIndonesianDayName(todayIso) === "Minggu";

            var html =
                '<div style="background:var(--ts-cream); border:1px solid var(--ts-border); border-radius:12px; padding:12px 14px; margin-bottom:12px; font-size:13px;">' +
                    '<div><strong>👤 ' + esc(user.nama) + '</strong> <span class="ts-badge ts-badge-brown" style="font-size:10.5px;">' + roleLbl + '</span></div>' +
                    '<div class="ts-text-muted" style="font-size:12px; margin-top:3px;">Username Login: <code>' + esc(user.username) + '</code></div>' +
                '</div>' +
                '<div style="margin-bottom:14px;">' +
                    '<button type="button" class="ts-btn ts-btn-gold ts-w-full" onclick="window.tsApp.openMoodTrackerModal()" style="justify-content:space-between; padding:11px 16px;">' +
                        '<span>🌈 My Mood Tracker' + (isSundayToday ? ' (Bisa Isi Mood Minggu!)' : '') + '</span>' +
                        '<span class="ts-badge ts-badge-brown" style="background:#ffffff;">' + (todayMood ? (todayMood.emoji + ' ' + todayMood.label) : 'Lihat Kalender ➔') + '</span>' +
                    '</button>' +
                '</div>' +
                '<form onsubmit="window.tsApp.saveOwnPassword(event)">' +
                    '<div class="ts-form-group"><label class="ts-label">Password Lama *</label><input type="password" id="f-pwd-old" class="ts-input" required autocomplete="current-password"></div>' +
                    '<div class="ts-form-group"><label class="ts-label">Password Baru (Minimal 5 karakter) *</label><input type="password" id="f-pwd-new" class="ts-input" minlength="5" required autocomplete="new-password"></div>' +
                    '<div class="ts-form-group"><label class="ts-label">Ulangi Password Baru *</label><input type="password" id="f-pwd-conf" class="ts-input" minlength="5" required autocomplete="new-password"></div>' +
                    '<div style="display:flex; justify-content:flex-end; gap:8px; margin-top:10px;">' +
                        '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsApp.closeModal(\'modal-ts-dynamic\')">Batal</button>' +
                        '<button type="submit" class="ts-btn ts-btn-primary ts-btn-sm">🔐 Simpan Password Baru</button>' +
                    '</div>' +
                '</form>';
            this.openDynamicModal("🔐 Profil Akun &amp; Ganti Password", html, 460);
        },

        saveOwnPassword: function(e) {
            e.preventDefault();
            var user = window.tsAuth.getUser();
            if (!user) return;
            var oldP = document.getElementById("f-pwd-old").value;
            var newP = document.getElementById("f-pwd-new").value.trim();
            var confP = document.getElementById("f-pwd-conf").value.trim();

            if (String(oldP) !== String(user.password)) {
                this.toast("Password lama tidak sesuai.", "error");
                return;
            }
            if (newP.length < 5) {
                this.toast("Password baru minimal 5 karakter.", "error");
                return;
            }
            if (newP !== confP) {
                this.toast("Konfirmasi password baru tidak cocok.", "error");
                return;
            }

            var users = window.tsDB.get("users") || {};
            if (users[user.username]) {
                users[user.username].password = newP;
                window.tsDB.set("users", users);
                window.tsDB.logAudit("Ganti Password", user.nama + " mengubah password akunnya sendiri.");
                this.closeModal("modal-ts-dynamic");
                this.toast("Password berhasil diperbarui!", "success");
            }
        },

        // === MOOD TRACKER: SEBELUM CHECK-OUT, KALENDER PROFIL, & BEBAS ISI HARI MINGGU ===
        getMoodMeta: function(moodKey) {
            return MOOD_OPTIONS.find(function(m) { return m.key === moodKey; }) || null;
        },

        selectMoodChoice: function(moodKey) {
            _moodPickerSelectedKey = moodKey;
            document.querySelectorAll(".mood-pick-btn").forEach(function(btn) {
                btn.classList.toggle("selected", btn.getAttribute("data-mood-key") === moodKey);
            });
            var submitBtn = document.getElementById("ts-mood-submit-btn");
            if (submitBtn) submitBtn.disabled = false;
        },

        openCheckoutMoodPrompt: function(onProceedCheckout) {
            var user = window.tsAuth.getUser();
            if (!user) { if (onProceedCheckout) onProceedCheckout(); return; }
            var today = this.getTodayISO();
            var existing = (((window.tsDB.get("moodLogs") || {})[user.username]) || {})[today] || null;
            this._openMoodPickerModal(today, existing, true, false, onProceedCheckout);
        },

        openSundayMoodPicker: function(dateISO) {
            var user = window.tsAuth.getUser();
            if (!user || !dateISO) return;
            if (this.getIndonesianDayName(dateISO) !== "Minggu") {
                this.toast("Pengisian manual dari kalender khusus untuk hari Minggu. Hari kerja diisi otomatis sebelum Check-out.", "");
                return;
            }
            var existing = (((window.tsDB.get("moodLogs") || {})[user.username]) || {})[dateISO] || null;
            this._openMoodPickerModal(dateISO, existing, false, true, null);
        },

        _openMoodPickerModal: function(targetDateISO, existingRec, isCheckoutFlow, returnToCal, callbackFn) {
            var esc = this.escapeHtml;
            _moodPickerTargetDate = targetDateISO;
            _moodPickerSelectedKey = existingRec ? existingRec.moodKey : "";
            _moodPickerReturnToCal = Boolean(returnToCal);
            _moodPickerCallback = callbackFn || null;

            var pickerBtns = MOOD_OPTIONS.map(function(m) {
                var isSel = (_moodPickerSelectedKey === m.key);
                return '<button type="button" class="mood-pick-btn' + (isSel ? " selected" : "") + '" data-mood-key="' + m.key + '" onclick="window.tsApp.selectMoodChoice(\'' + m.key + '\')">' +
                    '<span class="mood-emoji-bubble" style="background:' + m.bg + ';">' + m.emoji + '</span>' +
                    '<span class="mood-pick-label">' + esc(m.label) + '</span>' +
                '</button>';
            }).join("");

            var titleText = isCheckoutFlow
                ? "🌈 Bagaimana Mood Kamu Hari Ini?"
                : ("☀️ Isi Mood Hari Minggu — " + this.formatTanggalIndo(targetDateISO));
            var subText = isCheckoutFlow
                ? "Pilih emoji yang paling menggambarkan perasaanmu hari ini sebelum melanjutkan Check-out."
                : "Hari Minggu bebas diisi kapan saja tanpa perlu Check-in.";
            var submitText = isCheckoutFlow ? "✅ Simpan Mood &amp; Lanjut Check-out" : "💾 Simpan Mood Minggu";

            var html =
                '<div style="background:var(--ts-cream); border:1px solid var(--ts-border); border-radius:12px; padding:10px 14px; font-size:12.5px; color:var(--ts-brown); margin-bottom:10px;">' +
                    '<b>📅 ' + esc(this.getIndonesianDayName(targetDateISO)) + ', ' + this.formatTanggalIndo(targetDateISO) + '</b> — ' + subText +
                '</div>' +
                '<div class="mood-picker-grid">' + pickerBtns + '</div>' +
                '<div class="ts-form-group" style="margin-top:8px;">' +
                    '<label class="ts-label">Catatan Singkat Mood (Opsional)</label>' +
                    '<input type="text" id="ts-mood-note-inp" class="ts-input" value="' + esc(existingRec ? (existingRec.note || "") : "") + '" placeholder="Misal: Kelas hari ini seru banget! / Agak capek tapi puas">' +
                '</div>' +
                '<div style="display:flex; justify-content:flex-end; gap:8px; margin-top:12px;">' +
                    '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="' + (returnToCal ? 'window.tsApp.openMoodTrackerModal()' : 'window.tsApp.closeModal(\'modal-ts-dynamic\')') + '">Batal</button>' +
                    '<button type="button" id="ts-mood-submit-btn" class="ts-btn ts-btn-primary ts-btn-sm" ' + (_moodPickerSelectedKey ? '' : 'disabled') + ' onclick="window.tsApp.commitMoodSelection()">' + submitText + '</button>' +
                '</div>';

            this.openDynamicModal(titleText, html, 560);
        },

        commitMoodSelection: function() {
            var user = window.tsAuth.getUser();
            if (!user || !_moodPickerSelectedKey || !_moodPickerTargetDate) {
                this.toast("Pilih salah satu emoji mood terlebih dahulu.", "error");
                return;
            }
            var noteVal = ((document.getElementById("ts-mood-note-inp") || {}).value || "").trim();
            var allMoods = window.tsDB.get("moodLogs") || {};
            if (!allMoods[user.username]) allMoods[user.username] = {};
            allMoods[user.username][_moodPickerTargetDate] = {
                moodKey: _moodPickerSelectedKey,
                note: noteVal,
                savedAt: new Date().toISOString()
            };
            window.tsDB.set("moodLogs", allMoods);

            var cb = _moodPickerCallback;
            var backToCal = _moodPickerReturnToCal;
            _moodPickerCallback = null;
            _moodPickerReturnToCal = false;

            var chosen = this.getMoodMeta(_moodPickerSelectedKey);
            this.toast("Mood " + (chosen ? chosen.emoji + " " + chosen.label : "") + " tersimpan!", "success");

            if (typeof cb === "function") {
                this.closeModal("modal-ts-dynamic");
                cb();
            } else if (backToCal) {
                this.openMoodTrackerModal(_moodPickerTargetDate.slice(0, 7));
            } else {
                this.closeModal("modal-ts-dynamic");
            }
        },

        shiftMoodMonth: function(deltaMonths) {
            var mk = _moodViewMonth || this.getMonthKey();
            var p = mk.split("-");
            var d = new Date(parseInt(p[0], 10), parseInt(p[1], 10) - 1 + deltaMonths, 1);
            var nextMk = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
            this.openMoodTrackerModal(nextMk);
        },

        openMoodTrackerModal: function(monthKeyOpt) {
            var user = window.tsAuth.getUser();
            if (!user) return;
            var esc = this.escapeHtml;
            var mk = monthKeyOpt || _moodViewMonth || this.getMonthKey();
            _moodViewMonth = mk;

            var parts = mk.split("-");
            var yearNum = parseInt(parts[0], 10);
            var monthNum = parseInt(parts[1], 10);
            var monthNames = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
            var monthTitle = (monthNames[monthNum - 1] || mk) + " " + yearNum;

            var firstDayOfWeek = new Date(yearNum, monthNum - 1, 1).getDay(); // 0=Minggu
            var daysInMonth = new Date(yearNum, monthNum, 0).getDate();
            var myMoods = ((window.tsDB.get("moodLogs") || {})[user.username]) || {};
            var todayIso = this.getTodayISO();

            var cellsHtml = "";
            for (var b = 0; b < firstDayOfWeek; b++) {
                cellsHtml += '<div class="mood-cal-cell"></div>';
            }

            var moodCounts = {};
            var filledCount = 0;
            for (var day = 1; day <= daysInMonth; day++) {
                var dateIso = yearNum + "-" + String(monthNum).padStart(2, "0") + "-" + String(day).padStart(2, "0");
                var dow = new Date(yearNum, monthNum - 1, day).getDay();
                var isSunday = (dow === 0);
                var rec = myMoods[dateIso] || null;
                var meta = rec ? this.getMoodMeta(rec.moodKey) : null;
                if (meta) {
                    filledCount++;
                    moodCounts[meta.key] = (moodCounts[meta.key] || 0) + 1;
                }

                var dotStyle = meta ? ('background:' + meta.bg + '; color:#2B1D12;') : '';
                var dotInner = meta ? meta.emoji : (isSunday ? '+' : '•');
                var tipTitle = meta
                    ? (this.formatTanggalIndo(dateIso) + ': ' + meta.label + (rec.note ? ' — ' + rec.note : ''))
                    : (isSunday ? 'Hari Minggu — klik untuk isi mood kapan saja' : 'Diisi saat Check-out');
                var clickAttr = isSunday ? (' onclick="window.tsApp.openSundayMoodPicker(\'' + dateIso + '\')"') : '';
                var todayRing = (dateIso === todayIso) ? ' style="box-shadow:0 0 0 2px var(--ts-orange);"' : '';

                cellsHtml +=
                    '<div class="mood-cal-cell' + (isSunday ? ' is-sunday' : '') + '" title="' + esc(tipTitle) + '"' + clickAttr + todayRing + '>' +
                        '<div class="mood-cal-dot" style="' + dotStyle + '">' + dotInner + '</div>' +
                        '<div class="mood-cal-daynum">' + day + '</div>' +
                    '</div>';
            }

            var summaryPills = MOOD_OPTIONS.filter(function(m) { return moodCounts[m.key] > 0; }).map(function(m) {
                return '<span class="ts-badge ts-badge-brown" style="background:' + m.bg + '; border-color:rgba(0,0,0,0.08); color:#2B1D12;">' + m.emoji + ' ' + esc(m.label) + ': ' + moodCounts[m.key] + '</span>';
            }).join(" ");

            var isTodaySunday = this.getIndonesianDayName(todayIso) === "Minggu";

            var html =
                '<div class="mood-cal-shell">' +
                    '<div style="text-align:center; margin-bottom:12px;">' +
                        '<div style="font-family:var(--ts-font-display); font-size:21px; font-weight:700; color:#7A3B00;">🌈 Mood Tracker — ' + esc(user.nama) + '</div>' +
                        '<div style="font-size:12px; font-weight:700; color:#8B5A2B;">Track Your Daily Mood! (' + filledCount + ' hari tercatat bulan ini)</div>' +
                    '</div>' +

                    '<div class="mood-cal-card">' +
                        '<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:12px;">' +
                            '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsApp.shiftMoodMonth(-1)">◀</button>' +
                            '<strong style="font-size:15px; color:var(--ts-brown);">' + esc(monthTitle) + '</strong>' +
                            '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsApp.shiftMoodMonth(1)">▶</button>' +
                        '</div>' +
                        '<div class="mood-cal-weekdays"><div>MIN</div><div>SEN</div><div>SEL</div><div>RAB</div><div>KAM</div><div>JUM</div><div>SAB</div></div>' +
                        '<div class="mood-cal-days">' + cellsHtml + '</div>' +
                    '</div>' +

                    '<div style="display:flex; flex-wrap:wrap; gap:6px; justify-content:center; margin-top:12px;">' +
                        (summaryPills || '<span class="ts-text-muted" style="font-size:12px;">Belum ada catatan mood di bulan ini.</span>') +
                    '</div>' +

                    '<div style="margin-top:12px; padding:9px 12px; background:rgba(255,255,255,0.75); border-radius:10px; font-size:11.5px; color:var(--ts-brown); text-align:center;">' +
                        '💡 Hari Senin–Sabtu terisi otomatis sebelum <b>Check-out</b>. Khusus kotak <b>Hari Minggu (MIN)</b> bisa diklik dan diisi kapan saja!' +
                    '</div>' +
                '</div>' +
                '<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-top:12px; flex-wrap:wrap;">' +
                    '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsApp.openProfilePasswordModal()">← Kembali ke Profil</button>' +
                    (isTodaySunday ? '<button type="button" class="ts-btn ts-btn-primary ts-btn-sm" onclick="window.tsApp.openSundayMoodPicker(\'' + todayIso + '\')">☀️ Isi Mood Minggu Hari Ini</button>' : '<button type="button" class="ts-btn ts-btn-brown ts-btn-sm" onclick="window.tsApp.closeModal(\'modal-ts-dynamic\')">Tutup</button>') +
                '</div>';

            this.openDynamicModal("🌈 My Mood Tracker", html, 540);
        },

        fillDemoLogin: function(u, p) {
            document.getElementById("login-username").value = u;
            document.getElementById("login-password").value = p;
        },
        openLoginOrPortal: function() {
            if (window.tsAuth.isLoggedIn()) this.switchView("portal");
            else this.openModal("modal-login-staf");
        },
        handleLoginSubmit: function(e) {
            e.preventDefault();
            var u = document.getElementById("login-username").value;
            var p = document.getElementById("login-password").value;
            var res = window.tsAuth.login(u, p);
            if (!res.ok) {
                this.toast(res.message, "error");
                return;
            }
            this.closeModal("modal-login-staf");
            this.toast("Selamat datang, " + res.user.nama + "!", "success");
            this.switchView("portal");
            if (typeof window.tsApp.checkResetVerificationHash === "function") {
                window.tsApp.checkResetVerificationHash();
            }
        },
        handleLogout: function() {
            var self = this;
            this.dialog("confirm", "Keluar Portal", "Yakin ingin keluar dari Staff Portal?", "", function(ok) {
                if (!ok) return;
                window.tsAuth.logout();
                self.toast("Anda telah keluar dari portal.", "");
                self.switchView("public");
            });
        },

        switchView: function(targetView) {
            var vPub = document.getElementById("view-public");
            var vPor = document.getElementById("view-portal");

            if (targetView === "portal") {
                if (!window.tsAuth.isLoggedIn()) {
                    this.openModal("modal-login-staf");
                    return;
                }
                _activeView = "portal";
                vPub.style.display = "none";
                vPor.style.display = "block";
                this.renderPortalShell();
            } else {
                _activeView = "public";
                vPor.style.display = "none";
                vPub.style.display = "block";
                if (typeof window.renderPublicSite === "function") window.renderPublicSite();
            }
            window.scrollTo({ top: 0, behavior: "smooth" });
        },

        toggleMobileSidebar: function(forceState) {
            var sb = document.getElementById("portal-sidebar");
            var bd = document.getElementById("portal-sidebar-backdrop");
            if (!sb || !bd) return;
            var next = typeof forceState === "boolean" ? forceState : !sb.classList.contains("open");
            sb.classList.toggle("open", next);
            bd.classList.toggle("open", next);
        },

        refreshNetworkStatusUI: async function() {
            var pill = document.getElementById("portal-network-pill");
            var banner = document.getElementById("portal-emergency-banner");
            var status = await window.tsNetwork.verifyAttendanceAccess();
            var cfg = window.tsDB.get("config") || {};
            var gpsActive = Boolean(cfg.gps && cfg.gps.enabled);

            if (pill) {
                pill.textContent = (status.allowed ? status.label : "⛔ Di Luar Wi-Fi Trika") + (gpsActive ? " • 📍GPS 100m" : "");
                pill.className = "ts-badge " + (status.allowed ? (status.mode === "EMERGENCY_BACKUP" ? "ts-badge-orange" : "ts-badge-green") : "ts-badge-red");
            }

            if (banner) {
                if (window.tsNetwork.isEmergencyActive()) {
                    var em = cfg.network.emergencyMode;
                    var sisaMenit = Math.max(1, Math.round((em.expiresAt - Date.now()) / 60000));
                    banner.style.display = "flex";
                    banner.innerHTML =
                        '<span>⚡ MODE DARURAT MATI LAMPU AKTIF oleh <b>' + this.escapeHtml(em.activatedBy) + '</b> • PIN Akses: <b>' + em.emergencyPin + '</b> (Sisa ~' + sisaMenit + ' menit)</span>' +
                        (window.tsAuth.canTriggerEmergency()
                            ? '<button type="button" class="ts-btn ts-btn-xs ts-btn-danger" onclick="window.tsApp.stopEmergencyMode()">Matikan Mode Darurat</button>'
                            : '');
                } else {
                    banner.style.display = "none";
                }
            }
        },

        triggerEmergencyMode: async function() {
            var res = await window.tsNetwork.activateEmergencyMode(4);
            if (!res.ok) {
                this.toast(res.message, "error");
                return;
            }
            this.toast("Mode Darurat Aktif 4 Jam! PIN: " + res.pin, "success");
            this.refreshNetworkStatusUI();
        },

        stopEmergencyMode: function() {
            window.tsNetwork.deactivateEmergencyMode();
            this.toast("Mode Darurat dimatikan.", "");
            this.refreshNetworkStatusUI();
        },

        renderPortalShell: function() {
            var user = window.tsAuth.getUser();
            if (!user) return;

            var menus = MENU_CONFIG[user.role] || MENU_CONFIG.tutor;
            var roleLabelMap = {
                manager: "Manager (Akses Penuh)",
                admin: "Admin Operasional",
                fulltimer: "Full Timer Staff",
                tutor: "Tutor Pengajar"
            };

            document.getElementById("portal-role-badge").textContent = roleLabelMap[user.role] || user.role;
            document.getElementById("portal-user-name").textContent = user.nama;
            document.getElementById("portal-user-role").textContent = roleLabelMap[user.role] || user.role;
            document.getElementById("portal-user-initial").textContent = (user.nama || "T").charAt(0).toUpperCase();

            var isValidTab = menus.some(function(m) { return m.id === _activeTab; });
            if (!isValidTab) _activeTab = menus[0].id;

            var navHtml = "";
            var bottomHtml = "";
            menus.forEach(function(m) {
                var act = m.id === _activeTab ? " active" : "";
                navHtml += '<button type="button" class="portal-nav-item' + act + '" onclick="window.tsApp.openPortalTab(\'' + m.id + '\')"><span>' + m.icon + ' ' + m.label + '</span></button>';
                if (m.bottom) {
                    bottomHtml += '<button type="button" class="portal-bottom-btn' + act + '" onclick="window.tsApp.openPortalTab(\'' + m.id + '\')"><span style="font-size:18px;">' + m.icon + '</span><span>' + m.label.split(" ")[0] + '</span></button>';
                }
            });

            document.getElementById("portal-sidebar-nav").innerHTML = navHtml;
            document.getElementById("portal-bottom-nav").innerHTML = bottomHtml;

            this.updateAlertBadge();
            this.updateMyNotesBadge();
            this.refreshNetworkStatusUI();
            this.openPortalTab(_activeTab);
        },

        setDashboardState: function(subTab, scopeVal, modeVal, dateVal) {
            if (subTab !== null && subTab !== undefined) _dashSubTab = subTab;
            if (scopeVal !== null && scopeVal !== undefined) _dashCalScope = scopeVal;
            if (modeVal !== null && modeVal !== undefined) _dashCalMode = modeVal;
            if (dateVal !== null && dateVal !== undefined) _dashCalDate = dateVal;
            this.openPortalTab("dashboard");
        },

        // Klik blok kelas di Kalender Harian -> langsung masuk ke Absensi & Teaching Journal kelas tersebut
        openAbsensiFromSchedule: function(classId, dateStr, slotId) {
            if (window.tsAbsensiJurnal && typeof window.tsAbsensiJurnal.openDirectSession === "function") {
                window.tsAbsensiJurnal.openDirectSession(classId, dateStr || this.getTodayISO(), slotId || "");
            }
            this.openPortalTab("absensi-tutor");
        },

        renderUnifiedDashboard: function(container) {
            if (!container) return;
            var user = window.tsAuth.getUser();
            if (!user) return;
            var esc = this.escapeHtml;
            var today = this.getTodayISO();
            if (!_dashCalDate) _dashCalDate = today;

            var isManager = user.role === "manager";
            var isTutor = user.role === "tutor";
            var hasDailyTaskTab = (user.role === "admin" || user.role === "fulltimer");

            if (!hasDailyTaskTab && _dashSubTab === "tugas") _dashSubTab = "beranda";

            // Sub-tab khusus Admin & Full Timer (Beranda + Daily Task/Kalender Kosong dalam 1 room Dashboard)
            var subTabsHtml = hasDailyTaskTab
                ? '<div class="portal-subtabs">' +
                    '<button type="button" class="portal-subtab-btn' + (_dashSubTab === "beranda" ? " active" : "") + '" onclick="window.tsApp.setDashboardState(\'beranda\', null, null, null)">🏠 Beranda, Check-in &amp; Jadwal</button>' +
                    '<button type="button" class="portal-subtab-btn' + (_dashSubTab === "tugas" ? " active" : "") + '" onclick="window.tsApp.setDashboardState(\'tugas\', null, null, null)">✅ Daily Task &amp; Daily Report</button>' +
                  '</div>'
                : '';

            if (hasDailyTaskTab && _dashSubTab === "tugas") {
                container.innerHTML = subTabsHtml + '<div id="dash-admin-ops-host"></div>';
                var host = document.getElementById("dash-admin-ops-host");
                if (host && typeof window.renderTabAdminOps === "function") {
                    window.renderTabAdminOps(host);
                }
                return;
            }

            // 1. KARTU CHECK-IN & CHECK-OUT (BERLAKU UNTUK SEMUA PERAN)
            var todayDayName = this.getIndonesianDayName(today);
            var checkins = window.tsDB.get("adminCheckins") || [];
            var myRec = checkins.find(function(x) { return x.date === today && x.username === user.username; });
            var hasIn = Boolean(myRec && myRec.checkIn);
            var hasOut = Boolean(myRec && myRec.checkOut && myRec.earlyCheckoutStatus !== "rejected");

            var earlyBadge = "";
            if (myRec && myRec.earlyCheckoutStatus === "pending") {
                earlyBadge = '<span style="display:inline-flex; align-items:center; gap:5px; padding:4px 10px; border-radius:999px; font-size:11px; font-weight:700; background:#E5E7EB; color:#4B5563; border:1px solid #9CA3AF;">⏳ Menunggu Konfirmasi Manager</span>';
            } else if (myRec && myRec.earlyCheckoutStatus === "approved") {
                earlyBadge = '<span class="ts-badge ts-badge-green">✅ Pulang Cepat Disetujui</span>';
            } else if (myRec && myRec.earlyCheckoutStatus === "rejected") {
                earlyBadge = '<span class="ts-badge ts-badge-red">❌ Pulang Cepat Ditolak</span>';
            }

            var ruleInfo = "";
            var checkInAction = isTutor ? "window.tsAbsensiJurnal.handleTutorCheckInOut('in')" : "window.tsAdminOps.handleCheckInOut('in')";
            var checkOutAction = isTutor ? "window.tsAbsensiJurnal.handleTutorCheckInOut('out')" : "window.tsAdminOps.handleCheckInOut('out')";

            if (isTutor) {
                var win = window.tsDB.getTutorDayWindow(user.username, today);
                ruleInfo = win.hasSchedule
                    ? 'Part-Time • Paling lambat Check-in: <b>' + esc(win.firstStart) + ' WIB</b> • Paling cepat Pulang: <b>' + esc(win.lastEnd) + ' WIB</b>'
                    : 'Hari ' + esc(todayDayName) + ' tidak ada jadwal mengajar aktif (bisa check-in untuk kelas pengganti).';
            } else {
                var shiftNow = window.tsDB.getUserWorkShiftForDay(user, today);
                ruleInfo = shiftNow.active
                    ? 'Jadwal Hari ' + esc(todayDayName) + ': <b>' + esc(shiftNow.start) + '–' + esc(shiftNow.end) + ' WIB</b> • Validasi GPS 100m &amp; Wi-Fi Trika'
                    : 'Hari ' + esc(todayDayName) + ': <b>Hari Libur Kerja</b> (Check-in tetap bisa jika lembur) • GPS 100m &amp; Wi-Fi Trika';
            }

            var checkinCardHtml =
                '<div class="ts-card" style="margin-bottom:16px; background:linear-gradient(135deg, #FFF9F2, #FCE7CC); border:1.5px solid var(--ts-orange);">' +
                    '<div style="display:flex; justify-content:space-between; align-items:center; gap:12px; flex-wrap:wrap;">' +
                        '<div>' +
                            '<div style="display:flex; gap:6px; flex-wrap:wrap; margin-bottom:5px;">' +
                                '<span class="ts-badge ts-badge-brown">📅 ' + esc(todayDayName) + ', ' + this.formatTanggalIndo(today) + '</span>' +
                                (myRec && Number(myRec.lateMinutes) > 0 ? '<span class="ts-badge ts-badge-red">⚠️ Terlambat ' + myRec.lateMinutes + ' mnt</span>' : '') +
                                earlyBadge +
                            '</div>' +
                            '<h3 style="margin:0 0 3px; font-size:19px;">Halo, ' + esc(user.nama) + '!</h3>' +
                            '<div style="font-size:12.5px; color:var(--ts-brown);">' + ruleInfo + '</div>' +
                            '<div style="font-size:12.5px; color:var(--ts-muted); margin-top:4px;">Check-in: <b>' + (hasIn ? esc(myRec.checkIn) + ' WIB' : 'Belum') + '</b> • Check-out: <b>' + (myRec && myRec.checkOut ? esc(myRec.checkOut) + ' WIB' : 'Belum') + '</b></div>' +
                        '</div>' +
                        '<div style="display:flex; gap:8px; flex-wrap:wrap;">' +
                            '<button type="button" class="ts-btn ts-btn-success ts-btn-sm" ' + (hasIn ? "disabled" : "") + ' onclick="' + checkInAction + '">🟢 Check-in</button>' +
                            '<button type="button" class="ts-btn ts-btn-danger ts-btn-sm" ' + (!hasIn || hasOut ? "disabled" : "") + ' onclick="' + checkOutAction + '">🔴 Check-out</button>' +
                            (window.tsAuth.canTriggerEmergency() ? '<button type="button" class="ts-btn ts-btn-gold ts-btn-sm" onclick="window.tsApp.triggerEmergencyMode()">⚡ Mode Darurat</button>' : '') +
                        '</div>' +
                    '</div>' +
                '</div>';

            // 2. PANEL PEMBERITAHUAN PRIORITAS (+ PERSETUJUAN PULANG CEPAT KHUSUS MANAGER)
            var alerts = this.getPriorityAlerts();
            var visibleAlerts = isTutor
                ? alerts.filter(function(a) { return a.type === "danger"; })
                : alerts;

            var pendingEarly = isManager ? checkins.filter(function(c) { return c.earlyCheckoutStatus === "pending"; }) : [];
            var notifItemsHtml = "";

            pendingEarly.forEach(function(req) {
                notifItemsHtml +=
                    '<div style="display:flex; justify-content:space-between; align-items:center; gap:10px; padding:8px 10px; background:#FFFBEB; border:1px solid #F59E0B; border-radius:10px; flex-wrap:wrap; font-size:12.5px;">' +
                        '<div><b>⏳ Izin Pulang Cepat: ' + esc(req.nama) + '</b> (' + esc(req.role) + ') • Check-out <b>' + esc(req.checkOut) + ' WIB</b> (Jadwal: ' + esc(req.scheduledCheckout || "-") + ') • <i>"' + esc(req.earlyCheckoutReason || "-") + '"</i></div>' +
                        '<div style="display:flex; gap:6px;">' +
                            '<button type="button" class="ts-btn ts-btn-success ts-btn-xs" onclick="window.tsAdminOps.reviewEarlyCheckout(\'' + esc(req.id) + '\', \'approved\'); window.tsApp.openPortalTab(\'dashboard\')">✅ Setujui</button>' +
                            '<button type="button" class="ts-btn ts-btn-danger ts-btn-xs" onclick="window.tsAdminOps.reviewEarlyCheckout(\'' + esc(req.id) + '\', \'rejected\'); window.tsApp.openPortalTab(\'dashboard\')">❌ Tolak</button>' +
                        '</div>' +
                    '</div>';
            });

            visibleAlerts.filter(function(a) { return a.title.indexOf("Pulang Cepat") === -1; }).slice(0, 4).forEach(function(a) {
                var bg = a.type === "danger" ? "var(--ts-coral-soft)" : (a.type === "warning" ? "#FFF7EA" : "var(--ts-blue-soft)");
                notifItemsHtml +=
                    '<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; padding:8px 12px; background:' + bg + '; border-radius:10px; font-size:12.5px; flex-wrap:wrap;">' +
                        '<div><b>' + a.icon + ' ' + esc(a.title) + '</b> <span class="ts-text-muted">— ' + esc(a.desc) + '</span></div>' +
                        (!isTutor ? '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsApp.openPortalTab(\'' + a.actionTab + '\')">Lihat ➔</button>' : '') +
                    '</div>';
            });

            var notifCardHtml =
                '<div class="ts-card" style="margin-bottom:16px; padding:14px 16px;">' +
                    '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">' +
                        '<strong style="font-size:14.5px; color:var(--ts-brown);">🔔 Pemberitahuan Hari Ini</strong>' +
                        '<span class="ts-badge ' + (visibleAlerts.length > 0 ? "ts-badge-red" : "ts-badge-green") + '">' + (visibleAlerts.length > 0 ? visibleAlerts.length + ' Info' : 'Semua Aman') + '</span>' +
                    '</div>' +
                    '<div style="display:flex; flex-direction:column; gap:7px;">' +
                        (notifItemsHtml || '<div class="ts-text-muted">✅ Tidak ada pemberitahuan mendesak hari ini.</div>') +
                    '</div>' +
                '</div>';

            // 2.5 PANEL PRESENSI MENGAJAR (TEPAT DI ANTARA PEMBERITAHUAN & KALENDER JADWAL)
            var isMgrOrAdm = (user.role === "manager" || user.role === "admin");
            var todayTeachSlots = window.tsDB.getEffectiveSessionsForDate(today, isMgrOrAdm ? null : user.username);
            var staffNameMap = window.tsDB.getStaffNameMap();
            var allAttSess = window.tsDB.get("attendanceSessions") || [];

            var presensiSlotsHtml = todayTeachSlots.map(function(sl) {
                var recId = "att_" + sl.baseScheduleId + "_" + today + (sl.overrideId ? "_" + sl.overrideId : "");
                var saved = allAttSess.some(function(a) { return a.id === recId; });
                var tNames = window.tsDB.getSlotTutors(sl).map(function(u) { return staffNameMap[u] || u; }).join(", ");
                var q = window.tsDB.getSessionQuota(sl);
                var cardCls = "presensi-slot-card" + (saved ? " is-saved" : "") + (sl.isOverride ? " is-override" : "") + (sl.isCancelled ? " is-cancelled" : "");
                var statusBadge = sl.isCancelled
                    ? '<span class="cancel-pill-tag">' + esc(sl.cancelBadge) + '</span>'
                    : (saved ? '<span class="ts-badge ts-badge-green" style="font-size:10px;">✓ Sudah</span>' : '<span class="ts-badge ts-badge-orange" style="font-size:10px;">Isi Presensi</span>');
                return '<button type="button" class="' + cardCls + '" onclick="window.tsApp.openAbsensiFromSchedule(\'' + esc(sl.baseScheduleId) + '\', \'' + esc(today) + '\', \'' + esc(sl.overrideId || '') + '\')">' +
                    '<div style="display:flex; justify-content:space-between; align-items:center; gap:6px; width:100%;">' +
                        '<strong style="font-size:12px; color:var(--ts-brown);">⏰ ' + esc(sl.jamMulai) + '–' + window.tsDB.getSlotEndTime(sl) + '</strong>' +
                        statusBadge +
                    '</div>' +
                    '<div style="font-size:13.5px; font-weight:800; color:var(--ts-brown-dark);' + (sl.isCancelled ? " text-decoration:line-through; opacity:0.75;" : "") + '">' + esc(window.tsDB.getScheduleLabel(sl)) + '</div>' +
                    '<div style="font-size:11px; color:var(--ts-muted);">🏠 ' + esc(sl.ruangan) + ' • 👩‍🏫 ' + esc(tNames) + ' • 👥 ' + q.filled + ' siswa</div>' +
                    (sl.isOverride && !sl.isCancelled ? '<div><span class="override-pill-tag">' + esc(sl.overrideBadge) + '</span></div>' : '') +
                '</button>';
            }).join("");

            var presensiCardHtml =
                '<div class="ts-card" style="margin-bottom:16px; padding:14px 16px; border-color:var(--ts-teal); background:#FAFDFC;">' +
                    '<div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; margin-bottom:10px;">' +
                        '<div>' +
                            '<strong style="font-size:15px; color:var(--ts-brown);">📝 Presensi Mengajar Hari Ini (' + esc(todayDayName) + ')</strong>' +
                            '<div class="ts-text-muted" style="font-size:11.5px;">Klik slot jadwal di bawah untuk langsung mencentang siswa &amp; mengisi materi.</div>' +
                        '</div>' +
                        '<div style="display:flex; gap:6px; flex-wrap:wrap;">' +
                            '<button type="button" class="ts-btn ts-btn-success ts-btn-xs" onclick="window.tsAbsensiJurnal && window.tsAbsensiJurnal.openPresensiHub()">📝 Buka Presensi Mengajar</button>' +
                            '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsAbsensiJurnal.setSubTab(\'rekap\'); window.tsApp.openPortalTab(\'absensi-tutor\')">📊 Rekap Presensi</button>' +
                        '</div>' +
                    '</div>' +
                    (todayTeachSlots.length > 0
                        ? '<div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(230px, 1fr)); gap:10px;">' + presensiSlotsHtml + '</div>'
                        : '<div class="ts-text-muted" style="font-size:12.5px;">Tidak ada slot jadwal mengajar pada hari ' + esc(todayDayName) + '. Klik "Buka Presensi Mengajar" untuk memilih tanggal lain atau melihat Rekap Presensi.</div>') +
                '</div>';

            // 3. KALENDER JADWAL MENGAJAR (SINKRON V5: VIVARA, FLORIA, SEMAYA, AKARA & SESI PENGGANTI)
            var calHtml = this.buildDashboardScheduleCalendar(user);

            // 4. RINGKASAN KPI KHUSUS MANAGER DI BAGIAN BAWAH DASHBOARD
            var managerSummaryHtml = "";
            if (isManager) {
                var monthKey = this.getMonthKey();
                var activeStudents = (window.tsDB.get("students") || []).filter(function(s) { return s.status === "Aktif"; });
                var waitingPending = (window.tsDB.get("waitingList") || []).filter(function(w) { return w.status !== "Sudah Diterima"; });
                var sppMonth = (window.tsDB.get("sppRecords") || {})[monthKey] || {};
                var sppMasuk = 0;
                activeStudents.forEach(function(s) { if (sppMonth[s.id] && sppMonth[s.id].paid) sppMasuk += (Number(sppMonth[s.id].amount) || 0); });
                var sesiBulan = 0;
                (window.tsDB.get("tutorAttendance") || []).forEach(function(r) { if (String(r.date || "").indexOf(monthKey) === 0) sesiBulan += (Number(r.sesiValue) || 0); });

                managerSummaryHtml =
                    '<div class="portal-kpi-grid" style="margin-top:16px;">' +
                        '<div class="portal-kpi-card brown"><div class="portal-kpi-label">Siswa Aktif</div><div class="portal-kpi-value">' + activeStudents.length + ' Siswa</div></div>' +
                        '<div class="portal-kpi-card"><div class="portal-kpi-label">Waiting List</div><div class="portal-kpi-value">' + waitingPending.length + ' Calon</div></div>' +
                        '<div class="portal-kpi-card teal"><div class="portal-kpi-label">SPP Masuk (' + monthKey + ')</div><div class="portal-kpi-value">' + this.formatRupiah(sppMasuk) + '</div></div>' +
                        '<div class="portal-kpi-card blue"><div class="portal-kpi-label">Total Sesi (' + monthKey + ')</div><div class="portal-kpi-value">' + sesiBulan + ' Sesi</div></div>' +
                    '</div>';
            }

            container.innerHTML = subTabsHtml + checkinCardHtml + notifCardHtml + presensiCardHtml + calHtml + managerSummaryHtml;
        },

        getActiveTab: function() {
            return _activeTab;
        },

        getWeekDateMap: function(refIsoDate) {
            var parts = String(refIsoDate || this.getTodayISO()).split("-");
            var base = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
            var dayIdx = base.getDay(); // 0=Min, 1=Sen, ...
            var diffToMon = dayIdx === 0 ? -6 : (1 - dayIdx);
            var monday = new Date(base.getTime());
            monday.setDate(base.getDate() + diffToMon);

            var map = {};
            ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"].forEach(function(dName, idx) {
                var d = new Date(monday.getTime());
                d.setDate(monday.getDate() + idx);
                map[dName] = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
            });
            return map;
        },

        buildDashboardScheduleCalendar: function(user) {
            var esc = this.escapeHtml;
            var targetDate = _dashCalDate || this.getTodayISO();
            var targetDayName = this.getIndonesianDayName(targetDate);
            var weekDateMap = window.tsDB.getWeekDateMap(targetDate);
            var canFillEmptySlot = (user.role === "admin" || user.role === "fulltimer" || user.role === "manager");

            var progsMap = {}; (window.tsDB.get("programs") || []).forEach(function(p) { progsMap[p.id] = p; });
            var staffMap = window.tsDB.getStaffNameMap();

            var isWeek = (_dashCalMode === "WEEK");
            var scopeUser = (_dashCalScope === "MINE") ? user.username : null;
            var filtered = isWeek
                ? window.tsDB.getEffectiveSessionsForWeek(targetDate, scopeUser)
                : window.tsDB.getEffectiveSessionsForDate(targetDate, scopeUser);

            var cfg = window.tsDB.get("config") || {};
            var rooms = (Array.isArray(cfg.rooms) && cfg.rooms.length > 0) ? cfg.rooms.slice() : window.tsDB.DEFAULT_ROOMS.slice();
            filtered.forEach(function(s) { if (s.ruangan && rooms.indexOf(s.ruangan) === -1) rooms.push(s.ruangan); });

            var columns = isWeek
                ? window.tsDB.DAYS_ORDER.slice(0, 6).map(function(d) {
                    return { key: d, label: d, type: "day", dateStr: weekDateMap[d] || targetDate, room: rooms[0] };
                })
                : rooms.map(function(rm) {
                    return { key: rm, label: "🏠 " + rm, type: "room", dateStr: targetDate, room: rm };
                });

            var calLogs = window.tsDB.get("staffCalendarLogs") || {};
            var customList = [];
            Object.keys(calLogs).forEach(function(logKey) {
                var parts = logKey.split("__");
                if (parts.length !== 2) return;
                var lDate = parts[0], lUser = parts[1];
                if (_dashCalScope === "MINE" && lUser !== user.username) return;
                if (user.role === "tutor" && lUser !== user.username) return;
                var arr = Array.isArray(calLogs[logKey]) ? calLogs[logKey] : [];
                arr.forEach(function(ce) {
                    customList.push(Object.assign({}, ce, {
                        _date: lDate,
                        _username: lUser,
                        _userName: staffMap[lUser] || lUser,
                        _room: ce.ruangan || rooms[0]
                    }));
                });
            });

            var ROW_H = 22, startMin = 8 * 60, endMin = 21 * 60;
            var slotCount = (endMin - startMin) / 15;

            var axisHtml = "";
            for (var i = 0; i < slotCount; i++) {
                var cm = startMin + (i * 15), m60 = cm % 60;
                var tCls = "sched-time-tick" + (m60 === 0 ? " is-hour-start" : "") + (m60 === 15 ? " half-line" : "") + (m60 === 45 ? " hour-line" : "");
                axisHtml += '<div class="' + tCls + '">' + window.tsDB.minutesToTime(cm) + '</div>';
            }

            var headerHtml = '<div class="sched-cal-time-head">Jam</div>' + columns.map(function(col) {
                var cntCls = filtered.filter(function(s) { return col.type === "room" ? (s.ruangan === col.key) : (s.occurrenceDate === col.dateStr); }).length;
                var cntAct = customList.filter(function(ce) {
                    return col.type === "room" ? (ce._date === col.dateStr && ce._room === col.key) : (ce._date === col.dateStr);
                }).length;
                return '<div class="sched-cal-col-head">' + esc(col.label) + ' <span style="font-size:10px; opacity:0.85;">(' + (cntCls + cntAct) + ')</span></div>';
            }).join("");

            var colsHtml = columns.map(function(col) {
                var empties = "";
                for (var r = 0; r < slotCount; r++) {
                    var cMin = startMin + (r * 15), cTime = window.tsDB.minutesToTime(cMin), modC = cMin % 60;
                    var cCls = "sched-empty-cell" + (modC === 15 ? " half-line" : "") + (modC === 45 ? " hour-line" : "");
                    if (canFillEmptySlot) {
                        empties += '<div class="' + cCls + '" data-hover-time="+ Isi ' + cTime + '" onclick="window.tsAdminOps.openFormStaffCalendarEntry(\'' + esc(col.dateStr) + '\', \'' + esc(user.username) + '\', \'' + cTime + '\', \'\', \'' + esc(col.room) + '\')"></div>';
                    } else {
                        empties += '<div class="' + cCls + '" style="cursor:default;"></div>';
                    }
                }

                var colItems = [];
                filtered.forEach(function(ev) {
                    var match = col.type === "room" ? (ev.ruangan === col.key) : (ev.occurrenceDate === col.dateStr);
                    if (!match) return;
                    var st = window.tsDB.timeToMinutes(ev.jamMulai);
                    colItems.push({ kind: "class", data: ev, start: st, end: st + (Number(ev.durasiMenit) || 60) });
                });
                customList.forEach(function(ce) {
                    var match = col.type === "room" ? (ce._date === col.dateStr && ce._room === col.key) : (ce._date === col.dateStr);
                    if (!match) return;
                    var st = window.tsDB.timeToMinutes(ce.jamMulai);
                    colItems.push({ kind: "custom", data: ce, start: st, end: st + (Number(ce.durasiMenit) || 30) });
                });

                colItems.sort(function(a, b) { return a.start - b.start; });
                var colEnds = [];
                colItems.forEach(function(it) {
                    var placed = false;
                    for (var c = 0; c < colEnds.length; c++) {
                        if (colEnds[c] <= it.start) { it.col = c; colEnds[c] = it.end; placed = true; break; }
                    }
                    if (!placed) { it.col = colEnds.length; colEnds.push(it.end); }
                });
                var maxCol = Math.max(1, colEnds.length);

                var blocks = colItems.map(function(it) {
                    if (it.end <= startMin || it.start >= endMin) return "";
                    var cSt = Math.max(it.start, startMin), cEn = Math.min(it.end, endMin);
                    var topPx = ((cSt - startMin) / 15) * ROW_H + 2;
                    var heightPx = Math.max(38, ((cEn - cSt) / 15) * ROW_H - 4);
                    var wPct = 100 / maxCol, lPct = it.col * wPct;

                    if (it.kind === "class") {
                        var ev = it.data, prog = progsMap[ev.programId];
                        var colorCls = "col-" + (prog && prog.warnaTag ? prog.warnaTag : "orange") + (ev.isOverride ? " is-override-session" : "") + (ev.isCancelled ? " is-cancelled-session" : "");
                        var tNames = window.tsDB.getSlotTutors(ev).map(function(u) { return staffMap[u] || u; }).join(", ");
                        var rightTag = ev.isCancelled
                            ? '<span class="cancel-pill-tag">' + esc(ev.cancelBadge) + '</span>'
                            : (ev.isOverride ? '<span class="override-pill-tag">' + esc(ev.overrideBadge) + '</span>' : '📝 Presensi');
                        return '<div class="sched-event-block ' + colorCls + '" style="top:' + topPx + 'px; height:' + heightPx + 'px; left:calc(' + lPct + '% + 3px); width:calc(' + wPct + '% - 6px);" ' +
                            'onclick="event.stopPropagation(); window.tsApp.openAbsensiFromSchedule(\'' + esc(ev.baseScheduleId) + '\', \'' + esc(ev.occurrenceDate) + '\', \'' + esc(ev.overrideId || '') + '\')" ' +
                            'title="Klik untuk masuk ke Presensi Mengajar sesi ini">' +
                            '<div class="sched-ev-time"><span>⏰ ' + esc(ev.jamMulai) + '–' + window.tsDB.getSlotEndTime(ev) + '</span><span>' + rightTag + '</span></div>' +
                            '<div class="sched-ev-title">' + esc(window.tsDB.getScheduleLabel(ev)) + '</div>' +
                            '<div class="sched-ev-meta">👩‍🏫 ' + esc(tNames) + '</div>' +
                        '</div>';
                    }

                    var ce = it.data;
                    return '<div class="sched-event-block col-teal" style="top:' + topPx + 'px; height:' + heightPx + 'px; left:calc(' + lPct + '% + 3px); width:calc(' + wPct + '% - 6px); border-left-style:dashed;" ' +
                        'onclick="event.stopPropagation(); window.tsAdminOps.openFormStaffCalendarEntry(\'' + esc(ce._date) + '\', \'' + esc(ce._username) + '\', \'\', \'' + esc(ce.id) + '\', \'' + esc(ce._room) + '\')">' +
                        '<div class="sched-ev-time"><span>✍️ ' + esc(ce.jamMulai) + '–' + window.tsDB.getSlotEndTime(ce) + '</span><span>' + (ce.foto ? "📷 Foto" : "Aktivitas") + '</span></div>' +
                        '<div class="sched-ev-title">' + esc(ce.judul) + '</div>' +
                        '<div class="sched-ev-meta">👤 ' + esc(ce._userName) + '</div>' +
                    '</div>';
                }).join("");

                return '<div class="sched-cal-col">' + empties + blocks + '</div>';
            }).join("");

            return '' +
                '<div class="portal-toolbar" style="margin-bottom:12px;">' +
                    '<div class="portal-toolbar-filters">' +
                        '<strong style="color:var(--ts-brown); font-size:14px;">📅 Kalender Jadwal</strong>' +
                        '<select class="ts-select" onchange="window.tsApp.setDashboardState(null, this.value, null, null)">' +
                            '<option value="MINE"' + (_dashCalScope === "MINE" ? " selected" : "") + '>👤 Jadwal Saya</option>' +
                            '<option value="ALL"' + (_dashCalScope === "ALL" ? " selected" : "") + '>🌍 Jadwal Keseluruhan</option>' +
                        '</select>' +
                        '<select class="ts-select" onchange="window.tsApp.setDashboardState(null, null, this.value, null)">' +
                            '<option value="TODAY"' + (_dashCalMode === "TODAY" ? " selected" : "") + '>🗓️ Harian (' + esc(targetDayName) + ')</option>' +
                            '<option value="WEEK"' + (_dashCalMode === "WEEK" ? " selected" : "") + '>📆 Mingguan (Senin–Sabtu)</option>' +
                        '</select>' +
                        '<input type="date" class="ts-input" value="' + esc(targetDate) + '" onchange="window.tsApp.setDashboardState(null, null, null, this.value)">' +
                    '</div>' +
                    '<span class="ts-badge ts-badge-orange">' + (canFillEmptySlot ? '💡 Klik sesi ➔ Presensi | Slot kosong ➔ Catatan' : '💡 Klik sesi ➔ Presensi Mengajar') + '</span>' +
                '</div>' +
                '<div class="sched-cal-shell">' +
                    '<div class="sched-cal-legend">' +
                        '<div><b>' + (!isWeek ? ('Kalender ' + esc(targetDayName) + ', ' + this.formatTanggalIndo(targetDate)) : ('Kalender Minggu: ' + this.formatTanggalIndo(weekDateMap["Senin"]) + ' – ' + this.formatTanggalIndo(weekDateMap["Sabtu"]))) + '</b> • ' + filtered.length + ' sesi mengajar.</div>' +
                        '<div style="display:flex; gap:6px; flex-wrap:wrap;"><span class="override-pill-tag">🔄 Sesi Pengganti</span>' + (canFillEmptySlot ? '<span class="ts-badge ts-badge-green">✍️ Catatan Slot Kosong</span>' : '') + '</div>' +
                    '</div>' +
                    '<div class="sched-cal-scroll"><div class="sched-cal-board">' +
                        '<div class="sched-cal-header-row">' + headerHtml + '</div>' +
                        '<div class="sched-cal-body-row"><div class="sched-cal-time-axis">' + axisHtml + '</div>' + colsHtml + '</div>' +
                    '</div></div>' +
                '</div>';
        },

        openPortalTab: function(tabId) {
            var user = window.tsAuth.getUser();
            if (!user) return;
            _activeTab = tabId;
            this.toggleMobileSidebar(false);

            var menus = MENU_CONFIG[user.role] || [];
            var currentMenu = menus.find(function(m) { return m.id === tabId; });
            if (!currentMenu) {
                currentMenu = (tabId === "absensi-tutor")
                    ? { label: "Presensi Mengajar & Rekap", icon: "📝" }
                    : { label: "Dashboard", icon: "🏠" };
            }

            document.getElementById("portal-page-title").textContent = currentMenu.icon + " " + currentMenu.label;
            document.getElementById("portal-page-subtitle").textContent = "Trika Sentia Learning Centre • " + this.getIndonesianDayName(this.getTodayISO()) + ", " + this.formatTanggalIndo(this.getTodayISO());

            document.querySelectorAll("#portal-sidebar-nav .portal-nav-item, #portal-bottom-nav .portal-bottom-btn").forEach(function(btn) {
                var onclickAttr = btn.getAttribute("onclick") || "";
                btn.classList.toggle("active", onclickAttr.indexOf("'" + tabId + "'") !== -1);
            });

            var container = document.getElementById("portal-main-content");
            if (!container) return;

            if (tabId === "dashboard") {
                this.renderUnifiedDashboard(container);
            } else {
                var dispatchMap = {
                    "siswa-mutasi": window.renderTabSiswaMutasi,
                    "absensi-tutor": window.renderTabAbsensiTutor,
                    "admin-ops": window.renderTabAdminOps,
                    "spp-keuangan": window.renderTabSppKeuangan,
                    "rapor-pdf": window.renderTabRaporPdf,
                    "dokumen-eval": window.renderTabDokumenEval,
                    "pengaturan": window.renderTabPengaturanManager,
                    "sesiku": window.renderTabSesiku
                };
                var renderFn = dispatchMap[tabId];
                if (typeof renderFn === "function") renderFn(container);
            }
            this.updateAlertBadge();
        }
    };

    window.tsApp.checkResetVerificationHash = function() {
        var h = String(window.location.hash || "");
        if (h.indexOf("#confirm-reset=") === 0) {
            var token = decodeURIComponent(h.slice("#confirm-reset=".length)).trim();
            if (token && window.tsManager && typeof window.tsManager.handleResetVerificationHash === "function") {
                if (window.tsAuth.isLoggedIn()) {
                    window.tsApp.switchView("portal");
                }
                setTimeout(function() {
                    window.tsManager.handleResetVerificationHash(token);
                }, 150);
                return true;
            }
        }
        return false;
    };

    document.addEventListener("DOMContentLoaded", function() {
        window.tsDB.init();
        if (window.tsApp.checkResetVerificationHash()) return;
        if (window.tsAuth.isLoggedIn() && window.location.hash === "#portal") {
            window.tsApp.switchView("portal");
        } else {
            window.tsApp.switchView("public");
        }
    });

    window.addEventListener("hashchange", function() {
        window.tsApp.checkResetVerificationHash();
    });
})();