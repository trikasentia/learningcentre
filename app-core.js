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
            { id: "dashboard",     label: "Beranda",        icon: "🏠", bottom: true },
            { id: "sesiku",        label: "Sesiku",         icon: "📚", bottom: false },
            { id: "siswa-mutasi",  label: "Jadwal & Siswa", icon: "👥", bottom: true },
            { id: "spp-keuangan",  label: "Keuangan",       icon: "💳", bottom: true },
            { id: "brosur-sop",    label: "Dokumen",        icon: "📂", bottom: true },
            { id: "rapor-siswa",   label: "Rapor",          icon: "📄", bottom: true },
            { id: "admin-ops",     label: "Tim",            icon: "📋", bottom: false },
            { id: "trika-stars",   label: "Trika Stars",    icon: "⭐", bottom: false },
            { id: "my-files",      label: "My Files",       icon: "🗂️", bottom: false },
            { id: "bank-soal",     label: "Ruang Belajar",  icon: "📖", bottom: false },
            { id: "pre-post-test", label: "Bank Soal",      icon: "📝", bottom: false },
            { id: "pengaturan",    label: "Pengaturan",     icon: "⚙️", bottom: false }
        ],
        admin: [
            { id: "dashboard",     label: "Beranda",        icon: "🏠", bottom: true },
            { id: "sesiku",        label: "Sesiku",         icon: "📚", bottom: true },
            { id: "siswa-mutasi",  label: "Jadwal & Siswa", icon: "👥", bottom: true },
            { id: "spp-keuangan",  label: "Keuangan",       icon: "💳", bottom: true },
            { id: "brosur-sop",    label: "Dokumen",        icon: "📂", bottom: true },
            { id: "rapor-siswa",   label: "Rapor",          icon: "📄", bottom: true },
            { id: "trika-stars",   label: "Trika Stars",    icon: "⭐", bottom: false },
            { id: "my-files",      label: "My Files",       icon: "🗂️", bottom: false },
            { id: "bank-soal",     label: "Ruang Belajar",  icon: "📖", bottom: false },
            { id: "pre-post-test", label: "Bank Soal",      icon: "📝", bottom: false },
            { id: "pengaturan",    label: "Pengaturan",     icon: "⚙️", bottom: false }
        ],
        fulltimer: [
            { id: "dashboard",     label: "Beranda",        icon: "🏠", bottom: true },
            { id: "sesiku",        label: "Sesiku",         icon: "📚", bottom: true },
            { id: "siswa-mutasi",  label: "Jadwal & Siswa", icon: "👥", bottom: true },
            { id: "spp-keuangan",  label: "Keuangan",       icon: "💳", bottom: true },
            { id: "brosur-sop",    label: "Dokumen",        icon: "📂", bottom: true },
            { id: "rapor-siswa",   label: "Rapor",          icon: "📄", bottom: true },
            { id: "trika-stars",   label: "Trika Stars",    icon: "⭐", bottom: false },
            { id: "my-files",      label: "My Files",       icon: "🗂️", bottom: false },
            { id: "bank-soal",     label: "Ruang Belajar",  icon: "📖", bottom: false },
            { id: "pre-post-test", label: "Bank Soal",      icon: "📝", bottom: false },
            { id: "pengaturan",    label: "Pengaturan",     icon: "⚙️", bottom: false }
        ],
        tutor: [
            { id: "dashboard",     label: "Beranda",        icon: "🏠", bottom: true },
            { id: "sesiku",        label: "Sesiku",         icon: "📚", bottom: true },
            { id: "brosur-sop",    label: "Dokumen",        icon: "📂", bottom: true },
            { id: "rapor-siswa",   label: "Rapor",          icon: "📄", bottom: true },
            { id: "trika-stars",   label: "Trika Stars",    icon: "⭐", bottom: false },
            { id: "my-files",      label: "My Files",       icon: "🗂️", bottom: false },
            { id: "bank-soal",     label: "Ruang Belajar",  icon: "📖", bottom: false },
            { id: "pre-post-test", label: "Bank Soal",      icon: "📝", bottom: false }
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
        parseBiayaNumeric: function(val) {
            if (typeof val === "number") return isNaN(val) ? 0 : val;
            var s = String(val === undefined || val === null ? "" : val).trim();
            if (!s) return 0;
            var firstPart = s.split(/\s*(?:-|–|—|s\/d|sd|hingga|sampai)\s*/i)[0] || s;
            var digits = firstPart.replace(/[^0-9]/g, "");
            return parseInt(digits, 10) || 0;
        },
        formatBiaya: function(val) {
            if (val === undefined || val === null || val === "") return "Rp0";
            if (typeof val === "number") return this.formatRupiah(val);
            var s = String(val).trim();
            if (!s) return "Rp0";
            var rangeMatch = s.match(/^(?:rp\.?\s*)?([0-9][0-9.,]*)\s*(?:-|–|—|s\/d|sd)\s*(?:rp\.?\s*)?([0-9][0-9.,]*)$/i);
            if (rangeMatch) {
                var n1 = parseInt(rangeMatch[1].replace(/[^0-9]/g, ""), 10) || 0;
                var n2 = parseInt(rangeMatch[2].replace(/[^0-9]/g, ""), 10) || 0;
                return this.formatRupiah(n1) + " – " + this.formatRupiah(n2);
            }
            if (/^(?:rp\.?\s*)?[0-9][0-9.,]*$/i.test(s)) {
                var n = parseInt(s.replace(/[^0-9]/g, ""), 10) || 0;
                return this.formatRupiah(n);
            }
            return s;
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

        // Mesin Pengirim File Universal ke Google Drive (Via Google Apps Script + Auto-Subfolder)
        uploadToGDrive: async function(base64Data, mimeType, fileName, category, folderPath) {
            var cfg = window.tsDB.get("config") || {};
            var scriptUrl = (cfg.gdrive && cfg.gdrive.scriptUrl)
                ? String(cfg.gdrive.scriptUrl).trim()
                : "https://script.google.com/macros/s/AKfycbwyxU3lp9_ZQF_NTI7gx25D8pTDb8F-fezm_AHsDWtd90SBrkM11J04KhGh7NXJmW0i/exec";
            var folderId = (cfg.gdrive && cfg.gdrive.folderId !== undefined)
                ? String(cfg.gdrive.folderId).trim()
                : "1mIXvhAZf2rP9U0j36Qo2mDf8TOdeimKi";
            if (!scriptUrl) throw new Error("URL Google Apps Script belum dikonfigurasi di menu Pengaturan.");

            var payload = {
                base64: base64Data,
                mimeType: mimeType,
                fileName: fileName,
                category: category,
                folderId: folderId,
                folderPath: Array.isArray(folderPath) ? folderPath : []
            };
            var res = await fetch(scriptUrl, {
                method: "POST",
                headers: { "Content-Type": "text/plain;charset=utf-8" },
                body: JSON.stringify(payload)
            });
            var data = await res.json();
            if (!data.success && !data.ok) throw new Error(data.error || "Upload ke Google Drive ditolak.");
            return data.url || data.fileUrl || data.viewUrl;
        },

        mountGDriveSettingsCard: function(container) {
            if (!container || container.querySelector("#ts-gdrive-settings-card")) return;
            var cfg = window.tsDB.get("config") || {};
            var gd = cfg.gdrive || {};
            var esc = this.escapeHtml;

            var card = document.createElement("div");
            card.id = "ts-gdrive-settings-card";
            card.className = "ts-card";
            card.style.cssText = "margin-bottom:16px; border:1.5px solid #38BDF8; background:linear-gradient(135deg,#F0F9FF 0%,#FFFFFF 100%);";
            card.innerHTML =
                '<form onsubmit="window.tsApp.saveGDriveSettings(event)">' +
                    '<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:10px;">' +
                        '<div>' +
                            '<h3 style="margin:0; font-size:15.5px; color:#072531;">☁️ Pengaturan Upload Google Drive (Apps Script)</h3>' +
                            '<div class="ts-text-muted" style="font-size:12px;">Dipakai untuk upload foto laporan presensi &amp; dokumen. Tersinkron otomatis ke seluruh perangkat tim.</div>' +
                        '</div>' +
                        '<span class="ts-badge ts-badge-blue">Cloud Sync</span>' +
                    '</div>' +
                    '<div class="portal-form-grid">' +
                        '<div class="ts-form-group full-span">' +
                            '<label class="ts-label">URL Web App Google Apps Script (/exec) *</label>' +
                            '<input type="url" id="ts-cfg-gdrive-url" class="ts-input" value="' + esc(gd.scriptUrl || "") + '" placeholder="https://script.google.com/macros/s/.../exec" required>' +
                        '</div>' +
                        '<div class="ts-form-group full-span">' +
                            '<label class="ts-label">Folder ID Google Drive Tujuan (Opsional — kosongkan untuk folder otomatis "Trika Sentia Uploads")</label>' +
                            '<input type="text" id="ts-cfg-gdrive-folder" class="ts-input" value="' + esc(gd.folderId || "") + '" placeholder="Contoh: 1mIXvhAZf2rP9U0j36Qo2mDf8TOdeimKi">' +
                        '</div>' +
                    '</div>' +
                    '<div id="ts-cfg-gdrive-status" style="font-size:12px; font-weight:700; margin-bottom:10px; display:none;"></div>' +
                    '<div style="display:flex; justify-content:flex-end; gap:8px; flex-wrap:wrap;">' +
                        '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsApp.testGDriveConnection()">🔍 Tes Koneksi</button>' +
                        '<button type="submit" class="ts-btn ts-btn-primary ts-btn-sm">💾 Simpan Link Google Drive</button>' +
                    '</div>' +
                '</form>';

            container.insertBefore(card, container.firstChild);
        },

        saveGDriveSettings: function(e) {
            e.preventDefault();
            var urlVal = ((document.getElementById("ts-cfg-gdrive-url") || {}).value || "").trim();
            var folderVal = ((document.getElementById("ts-cfg-gdrive-folder") || {}).value || "").trim();
            if (!urlVal) { this.toast("URL Web App Google Apps Script wajib diisi.", "error"); return; }

            var cfg = Object.assign({}, window.tsDB.get("config") || {});
            cfg.gdrive = Object.assign({}, cfg.gdrive || {}, {
                enabled: true,
                scriptUrl: urlVal,
                folderId: folderVal,
                folderUrl: folderVal ? ("https://drive.google.com/drive/folders/" + folderVal) : ""
            });
            window.tsDB.set("config", cfg);
            this.toast("✅ Link Google Drive tersimpan & tersinkron ke Cloud!", "success");
        },

        testGDriveConnection: async function() {
            var urlVal = ((document.getElementById("ts-cfg-gdrive-url") || {}).value || "").trim();
            var stEl = document.getElementById("ts-cfg-gdrive-status");
            if (!urlVal) { this.toast("Masukkan URL /exec terlebih dahulu.", "error"); return; }
            if (stEl) {
                stEl.style.display = "block";
                stEl.style.color = "#0284C7";
                stEl.textContent = "⏳ Menguji koneksi ke Google Apps Script...";
            }
            try {
                var res = await fetch(urlVal);
                var data = await res.json();
                if (data && (data.ok || data.success)) {
                    if (stEl) {
                        stEl.style.color = "#15803D";
                        stEl.textContent = "✅ Koneksi berhasil! (" + (data.service || "Google Drive Relay Aktif") + ")";
                    }
                    this.toast("✅ Koneksi Google Drive Apps Script berhasil!", "success");
                } else {
                    throw new Error((data && data.error) || "Respon tidak valid.");
                }
            } catch (err) {
                if (stEl) {
                    stEl.style.color = "#DC2626";
                    stEl.textContent = "❌ Gagal terhubung: " + (err ? err.message : "Periksa URL /exec & izin deployment.");
                }
            }
        },

        // Fungsi pembantu untuk notif WA Terlambat/Alpha yang auto-clear
        handleAlertAction: function(alertType, entityId, phone, parentName, studentName, alphaCount) {
            var msg = "";
            var cfg = window.tsDB.get("config") || {};
            var bimbelName = cfg.brandName || "Trika Sentia Learning Centre";
            var tpls = cfg.waTemplates || {};
            
            if (alertType === "LATE") {
                var lateTpl = tpls.late || "Halo [Ortu],\nKami dari *[Bimbel]* mengabarkan bahwa ananda *[Siswa]* belum hadir di kelas hingga lebih dari 10 menit sejak jadwal dimulai.\nMohon informasinya apakah ada kendala di perjalanan. Terima kasih.";
                msg = lateTpl.replace(/\[Ortu\]/g, parentName).replace(/\[Bimbel\]/g, bimbelName).replace(/\[Siswa\]/g, studentName);
                
                // Clear the pending late notification
                var lates = window.tsDB.get("lateNotifications") || [];
                var idx = lates.findIndex(function(l) { return l.id === entityId; });
                if (idx !== -1) {
                    lates[idx].status = "resolved";
                    window.tsDB.set("lateNotifications", lates);
                }
            } else if (alertType === "ALPHA") {
                var alphaTpl = tpls.alpha || "Halo [Ortu],\nKami dari *[Bimbel]* mengonfirmasi bahwa ananda *[Siswa]* sudah tercatat Alpha *[Total]* kali.\nMohon informasinya apakah ada kendala jadwal yang bisa kami bantu sesuaikan. Terima kasih.";
                msg = alphaTpl.replace(/\[Ortu\]/g, parentName).replace(/\[Bimbel\]/g, bimbelName).replace(/\[Siswa\]/g, studentName).replace(/\[Total\]/g, alphaCount);
                
                // Flag alpha notification as resolved
                var alphaRes = window.tsDB.get("alphaResolutions") || {};
                alphaRes[entityId] = { resolvedAt: new Date().toISOString(), alphaCount: alphaCount };
                window.tsDB.set("alphaResolutions", alphaRes);
            }
            
            this.openWhatsApp(phone, msg);
            this.renderPortalShell(); // Refresh dashboard to remove the alert
        },

        // === NOTIFIKASI PRIORITAS (ALPHA >= 5, TERLAMBAT, KUOTA PENUH, WAITING LIST, & IZIN PULANG CEPAT) ===
        getPriorityAlerts: function() {
            var alerts = [];
            var cfg = window.tsDB.get("config") || {};
            var threshold = Number(cfg.alphaThreshold) || 5;
            var user = window.tsAuth.getUser();
            var isTutor = Boolean(user && user.role === "tutor");
            var esc = window.tsApp.escapeHtml;

            // 0. Permintaan Konfirmasi Pulang Cepat (Khusus Manager)
            if (user && user.role === "manager") {
                var checkins = window.tsDB.get("adminCheckins") || [];
                checkins.forEach(function(c) {
                    if (c.earlyCheckoutStatus === "pending") {
                        alerts.push({
                            type: "warning",
                            icon: "⏳",
                            title: "Konfirmasi Pulang Cepat: " + c.nama,
                            desc: "Check-out jam " + c.checkOut + " WIB (jadwal pulang " + (c.scheduledCheckout || "-") + " WIB). Alasan: " + (c.earlyCheckoutReason || "-"),
                            actionTab: "admin-ops",
                            btnLabel: "Cek ACC ➔",
                            target: { kind: "early-checkout", highlightText: c.nama, recId: c.id },
                            customBtn: null
                        });
                    }
                });
            }

            // 0.2. Pengajuan Tukar Jadwal (Persetujuan Manager & Pengingat untuk Tutor Terkait)
            if (user) {
                var swaps = window.tsDB.get("scheduleSwaps") || [];
                swaps.forEach(function(sw) {
                    if (user.role === "manager" && sw.status === "pending") {
                        alerts.push({
                            type: "warning",
                            icon: "🔄",
                            title: "Persetujuan Tukar Jadwal: " + sw.fromNama + " ⇄ " + sw.toNama,
                            desc: (sw.mode === "permanent" ? "[Permanen] " : "[1x Tgl " + window.tsApp.formatTanggalIndo(sw.date) + "] ") + sw.summary + (sw.reason ? " • Alasan: " + sw.reason : ""),
                            actionTab: "siswa-mutasi",
                            btnLabel: "Tinjau ➔",
                            swapId: sw.id,
                            target: { kind: "swap-approval", swapId: sw.id },
                            customBtn:
                                '<div style="display:flex; gap:5px;">' +
                                    '<button type="button" class="ts-btn ts-btn-success ts-btn-xs" onclick="window.tsSiswaMutasi && window.tsSiswaMutasi.reviewSwapRequest(\'' + esc(sw.id) + '\', \'approved\')">✅ Setujui</button>' +
                                    '<button type="button" class="ts-btn ts-btn-danger ts-btn-xs" onclick="window.tsSiswaMutasi && window.tsSiswaMutasi.reviewSwapRequest(\'' + esc(sw.id) + '\', \'rejected\')">❌ Tolak</button>' +
                                '</div>'
                        });
                    } else if (sw.toUsername === user.username && !sw.targetDismissed && (sw.status === "pending" || sw.status === "approved")) {
                        var isApp = sw.status === "approved";
                        alerts.push({
                            type: "info",
                            icon: isApp ? "✅" : "🔔",
                            title: isApp
                                ? "Pengingat Tukar Jadwal Disetujui: dengan " + sw.fromNama
                                : "Pengingat Info Tukar Jadwal dari " + sw.fromNama,
                            desc: (sw.mode === "permanent" ? "[Permanen] " : "[1x Tgl " + window.tsApp.formatTanggalIndo(sw.date) + "] ") + sw.summary + (isApp ? " • Sudah disetujui Manager." : " • Info saja (menunggu ACC Manager)."),
                            actionTab: "dashboard",
                            btnLabel: "Lihat Detail ➔",
                            target: { kind: "swap-reminder", swapId: sw.id, date: sw.date || "" },
                            customBtn: '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsApp.dismissSwapReminder(\'' + esc(sw.id) + '\')">✓ Mengerti</button>'
                        });
                    }
                });
            }

            var allStudents = window.tsDB.get("students") || [];
            var todayD = new Date();
            var todayDay = todayD.getDate();
            var todayMonthKey = todayD.getFullYear() + "-" + String(todayD.getMonth() + 1).padStart(2, "0");

            var escJs = window.tsApp.escapeJsStr;
            var bulanShort = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

            // 0.5. Peringatan Cuti Akan Berakhir (Minggu ke-2 bulan terakhir cuti, Khusus Manager & Admin)
            if (user && (user.role === "manager" || user.role === "admin")) {
                allStudents.forEach(function(s) {
                    if (s.status === "Cuti" && s.cutiEnd) {
                        if (s.cutiEnd === todayMonthKey && todayDay >= 8 && todayDay <= 14) {
                            var nextMonthD = new Date(todayD.getFullYear(), todayD.getMonth() + 1, 1);
                            var nextMonthStr = bulanShort[nextMonthD.getMonth()] + " " + nextMonthD.getFullYear();
                            var cutiWaMsg = "Halo " + (s.ortuNama || "Bapak/Ibu") + ", kami dari Trika Sentia mengingatkan bahwa masa cuti ananda " + s.nama + " akan berakhir bulan ini. Apakah ananda akan aktif kembali mulai bulan depan?";
                            alerts.push({
                                type: "info",
                                icon: "🏖️",
                                title: "Cuti Akan Berakhir: " + s.nama,
                                desc: "Masa cuti ananda akan berakhir bulan ini. Dijadwalkan aktif kembali bulan " + nextMonthStr + ". Hubungi orang tua untuk konfirmasi.",
                                actionTab: "siswa-mutasi",
                                btnLabel: "Buka Cuti ➔",
                                target: { kind: "cuti-ending", studentId: s.id, highlightText: s.nama },
                                customBtn: '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsApp.openWhatsApp(\'' + escJs(s.ortuWa) + '\', decodeURIComponent(\'' + encodeURIComponent(cutiWaMsg) + '\'))">💬 WA Ortu</button>'
                            });
                        }
                    }
                });

                // 0.6. Pengingat SPP Bimbel Khusus (Mencapai 11x Pertemuan — Khusus Manager & Admin)
                allStudents.forEach(function(s) {
                    if (s.status !== "Aktif" || !s.isBimbelKhusus) return;
                    if (typeof window.tsDB.getKhususStudentProgress !== "function") return;
                    var progK = window.tsDB.getKhususStudentProgress(s.id);
                    if (!progK || !progK.needReminder || !progK.reminderPkg) return;

                    var actPkg = progK.activePkg;
                    var remPkg = progK.reminderPkg;
                    var waMsgK = "Halo " + (s.ortuNama || "Bapak/Ibu") + ",\nKami dari *" + (cfg.brandName || "Trika Sentia Learning Centre") + "* mengingatkan dengan hormat bahwa pertemuan Bimbel Khusus ananda *" + s.nama + "* sudah mencapai *" + actPkg.count + " dari 12 pertemuan* (Paket " + actPkg.pkgNum + ": " + actPkg.periodLabel + ").\n\n" +
                        (progK.isRenewalReminder
                            ? "Mohon konfirmasi untuk pembayaran perpanjangan *Paket " + remPkg.pkgNum + " (12x Pertemuan)* berikutnya. Terima kasih."
                            : "Mohon kesediaannya untuk melunasi pembayaran SPP *Paket " + remPkg.pkgNum + " (" + remPkg.periodLabel + ")*. Terima kasih.");

                    alerts.push({
                        type: "warning",
                        icon: "⭐",
                        title: "Pengingat SPP Khusus (" + actPkg.count + "/12): " + s.nama,
                        desc: (progK.isRenewalReminder
                            ? "Paket " + actPkg.pkgNum + " (" + actPkg.periodLabel + ") sudah " + actPkg.count + "/12 pertemuan. Siapkan perpanjangan Paket " + remPkg.pkgNum + "."
                            : "Paket " + remPkg.pkgNum + " (" + remPkg.periodLabel + ") sudah " + actPkg.count + "/12 pertemuan dan belum tercatat lunas."),
                        actionTab: "spp-keuangan",
                        btnLabel: "Cek SPP ➔",
                        target: { kind: "spp-khusus", studentId: s.id, highlightText: s.nama },
                        customBtn:
                            '<div style="display:flex; gap:5px;">' +
                                '<button type="button" class="ts-btn ts-btn-gold ts-btn-xs" onclick="window.tsApp.openWhatsApp(\'' + esc(s.ortuWa) + '\', decodeURIComponent(\'' + encodeURIComponent(waMsgK) + '\'))">💬 WA Ortu</button>' +
                                '<button type="button" class="ts-btn ts-btn-brown ts-btn-xs" onclick="window.tsApp.navigateToAlertTarget({kind:\'spp-khusus\', highlightText:\'' + window.tsApp.escapeJsStr(s.nama) + '\'})">💳 Cek SPP</button>' +
                            '</div>'
                    });
                });
            }

            // 0.7. Pengingat Tenggat Pembayaran SPP H-1 (dan Hari H) untuk Siswa Belum Bayar
            if (user && (user.role === "manager" || user.role === "admin")) {
                var sppDueDay = Math.min(28, Math.max(2, Number(cfg.sppDueDay) || 10));
                if (todayDay === sppDueDay - 1 || todayDay === sppDueDay) {
                    var sppMonthRec = (window.tsDB.get("sppRecords") || {})[todayMonthKey] || {};
                    var unpaidRegStudents = allStudents.filter(function(s) {
                        return s.status === "Aktif" && !s.isBimbelKhusus && !(sppMonthRec[s.id] && sppMonthRec[s.id].paid);
                    });
                    if (unpaidRegStudents.length > 0) {
                        var isHMinus1 = (todayDay === sppDueDay - 1);
                        var sampleNames = unpaidRegStudents.slice(0, 3).map(function(s) { return s.nama; }).join(", ") + (unpaidRegStudents.length > 3 ? " (+" + (unpaidRegStudents.length - 3) + " lainnya)" : "");
                        alerts.push({
                            type: "warning",
                            icon: "⏰",
                            title: (isHMinus1 ? "H-1 Tenggat SPP (Tgl " + sppDueDay + "): " : "Hari H Tenggat SPP (Tgl " + sppDueDay + "): ") + unpaidRegStudents.length + " Siswa Belum Bayar",
                            desc: "Siswa belum lunas bulan ini: " + sampleNames + ". Klik tombol untuk melihat daftar & kirim pengingat WA.",
                            actionTab: "spp-keuangan",
                            btnLabel: "Cek Belum Bayar ➔",
                            target: { kind: "spp-due-unpaid" },
                            customBtn: '<button type="button" class="ts-btn ts-btn-gold ts-btn-xs" onclick="window.tsApp.navigateToAlertTarget({kind:\'spp-due-unpaid\'})">💳 Cek Belum Bayar</button>'
                        });
                    }
                }
            }

            // 1A. Siswa Alpha >= batas (default 5x)
            var escJsSafe = window.tsApp.escapeJsStr;
            var alphaRes = window.tsDB.get("alphaResolutions") || {};
            allStudents.forEach(function(s) {
                if (s.status !== "Aktif") return;
                var alpha = window.tsDB.getStudentAlphaCount(s.id);
                if (alpha >= threshold) {
                    if (alphaRes[s.id] && alphaRes[s.id].alphaCount === alpha) return;

                    alerts.push({
                        type: "danger",
                        icon: "🚨",
                        title: "Tindak Lanjut Alpha: " + s.nama,
                        desc: "Sudah Alpha " + alpha + "x. Klik tombol WA untuk menghubungi orang tua (" + s.ortuNama + ").",
                        actionTab: "siswa-mutasi",
                        btnLabel: "Buka Mutasi ➔",
                        target: { kind: "alpha", studentId: s.id, programId: s.programId || "ALL", highlightText: s.nama },
                        customBtn: '<button type="button" class="ts-btn ts-btn-danger ts-btn-xs" onclick="window.tsApp.handleAlertAction(\'ALPHA\', \'' + escJsSafe(s.id) + '\', \'' + escJsSafe(s.ortuWa) + '\', \'' + escJsSafe(s.ortuNama) + '\', \'' + escJsSafe(s.nama) + '\', ' + alpha + ')">💬 WA Ortu</button>'
                    });
                }
            });

            // 1B. Panggilan Terlambat dari Tutor
            if (!isTutor) {
                var lates = window.tsDB.get("lateNotifications") || [];
                var pendingLates = lates.filter(function(l) { return l.status === "pending"; });
                pendingLates.forEach(function(l) {
                    var st = allStudents.find(function(s) { return s.id === l.studentId; });
                    if (!st) return;
                    alerts.push({
                        type: "warning",
                        icon: "⏰",
                        title: "Siswa Terlambat: " + st.nama,
                        desc: "Dilaporkan terlambat oleh " + (l.notifiedBy || "Tutor") + " hari ini. Hubungi orang tua (" + st.ortuNama + ").",
                        actionTab: "absensi-tutor",
                        btnLabel: "Buka Presensi ➔",
                        target: { kind: "late", slotId: l.slotId || l.classId || "", date: l.date || window.tsApp.getTodayISO(), highlightText: st.nama },
                        customBtn: '<button type="button" class="ts-btn ts-btn-orange ts-btn-xs" onclick="window.tsApp.handleAlertAction(\'LATE\', \'' + escJsSafe(l.id) + '\', \'' + escJsSafe(st.ortuWa) + '\', \'' + escJsSafe(st.ortuNama) + '\', \'' + escJsSafe(st.nama) + '\', 0)">💬 WA Ortu</button>'
                    });
                });
            }

            // 2 & 3. Waiting List & Kuota Penuh TIDAK ditampilkan pada akun Tutor
            if (!isTutor) {
                var wl = (window.tsDB.get("waitingList") || []).filter(function(w) { return w.status !== "Sudah Diterima"; });
                if (wl.length > 0) {
                    alerts.push({
                        type: "info",
                        icon: "⏳",
                        title: wl.length + " Calon Siswa di Waiting List",
                        desc: "Menunggu ketersediaan kursi atau pembukaan kelas baru.",
                        actionTab: "siswa-mutasi",
                        btnLabel: "Buka Antrean ➔",
                        target: { kind: "waiting-list" },
                        customBtn: '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsApp.navigateToAlertTarget({kind:\'waiting-list\'})">Lihat Daftar Tunggu</button>'
                    });
                }

                var allSchAlert = window.tsDB.get("schedules") || [];
                (window.tsDB.get("programs") || []).forEach(function(p) {
                    var q = window.tsDB.getProgramQuota(p.id);
                    var pIdJs = window.tsApp.escapeJsStr(p.id);
                    var pNameJs = window.tsApp.escapeJsStr(p.nama);

                    if (q.isFull) {
                        alerts.push({
                            type: "warning",
                            icon: "📌",
                            title: "Semua Sesi Penuh: " + p.nama + " (" + q.filled + "/" + q.max + ")",
                            desc: "Seluruh sesi program ini penuh. Pendaftar baru otomatis masuk Waiting List.",
                            actionTab: "siswa-mutasi",
                            btnLabel: "Cek Kuota ➔",
                            target: { kind: "program-full", programId: p.id, programName: p.nama },
                            customBtn: '<button type="button" class="ts-btn ts-btn-success ts-btn-xs" onclick="window.tsApp.navigateToAlertTarget({kind:\'program-full\', programId:\'' + pIdJs + '\', programName:\'' + pNameJs + '\', openNewSlot:true})">➕ Buat Sesi Baru</button>'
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
                            actionTab: "siswa-mutasi",
                            btnLabel: "Cek Sesi ➔",
                            target: { kind: "program-partial-full", programId: p.id, programName: p.nama },
                            customBtn: '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsApp.navigateToAlertTarget({kind:\'program-partial-full\', programId:\'' + pIdJs + '\', programName:\'' + pNameJs + '\'})">Cek Jadwal</button>'
                        });
                    }
                });
            }

            return alerts;
        },

        highlightElementInPortal: function(selector, matchText) {
            setTimeout(function() {
                var main = document.getElementById("portal-main-content");
                if (!main) return;
                var candidates = Array.from(main.querySelectorAll(selector || "tbody tr, .portal-class-card, .ts-card"));
                var needle = String(matchText || "").trim().toLowerCase();
                var targetEl = needle
                    ? candidates.find(function(el) { return String(el.textContent || "").toLowerCase().indexOf(needle) !== -1; })
                    : candidates[0];
                if (!targetEl) return;

                try { targetEl.scrollIntoView({ behavior: "smooth", block: "center" }); } catch (e) {}
                var prevOutline = targetEl.style.outline;
                var prevShadow = targetEl.style.boxShadow;
                targetEl.style.outline = "3px solid #F58A1F";
                targetEl.style.boxShadow = "0 0 0 6px rgba(245, 138, 31, 0.25)";
                setTimeout(function() {
                    targetEl.style.outline = prevOutline;
                    targetEl.style.boxShadow = prevShadow;
                }, 2600);
            }, 130);
        },

        navigateToAlertTarget: function(target, fallbackTab) {
            this.closeModal("modal-ts-dynamic");
            var t = target || {};
            var self = this;

            if (t.kind === "waiting-list") {
                this.openPortalTab("siswa-mutasi");
                if (window.tsSiswaMutasi) {
                    window.tsSiswaMutasi.setSubTab("waiting");
                    window.tsSiswaMutasi.setFilterWlProgram("ALL");
                }
                this.highlightElementInPortal(".ts-table-wrap, tbody tr", "");
                return;
            }

            if (t.kind === "program-full" || t.kind === "program-partial-full") {
                this.openPortalTab("siswa-mutasi");
                if (window.tsSiswaMutasi) {
                    window.tsSiswaMutasi.setSubTab("jadwal");
                    if (t.programId) {
                        window.tsSiswaMutasi.setProgCardFilter(t.programId);
                        window.tsSiswaMutasi.setCalendarFilter("ALL", t.programId, "ALL", "ALL");
                    }
                    if (t.openNewSlot) {
                        setTimeout(function() { window.tsSiswaMutasi.openFormSlotJadwal(); }, 80);
                        return;
                    }
                }
                if (t.programName) this.toast("📌 Menampilkan jadwal & kuota program " + t.programName, "success");
                this.highlightElementInPortal(".portal-class-card", t.programName || "");
                return;
            }

            if (t.kind === "alpha") {
                this.openPortalTab("siswa-mutasi");
                if (window.tsSiswaMutasi) {
                    window.tsSiswaMutasi.setSubTab("mutasi");
                    window.tsSiswaMutasi.setMutasiFilter(t.programId || "ALL", "ALL");
                }
                this.highlightElementInPortal("tbody tr", t.highlightText || "");
                return;
            }

            if (t.kind === "cuti-ending") {
                this.openPortalTab("siswa-mutasi");
                if (window.tsSiswaMutasi) window.tsSiswaMutasi.setSubTab("cuti");
                this.highlightElementInPortal("tbody tr", t.highlightText || "");
                return;
            }

            if (t.kind === "spp-due-unpaid") {
                this.openPortalTab("spp-keuangan");
                if (window.tsSpp) {
                    if (typeof window.tsSpp.setSubTab === "function") window.tsSpp.setSubTab("spp");
                    if (typeof window.tsSpp.setFilter === "function") window.tsSpp.setFilter(this.getMonthKey(), "ALL", "UNPAID", "");
                }
                return;
            }

            if (t.kind === "spp-khusus") {
                this.openPortalTab("spp-keuangan");
                if (window.tsSpp && typeof window.tsSpp.setSubTab === "function") {
                    window.tsSpp.setSubTab("spp-khusus");
                }
                this.highlightElementInPortal("tbody tr, .ts-card", t.highlightText || "");
                return;
            }

            if (t.kind === "early-checkout") {
                this.openPortalTab("admin-ops");
                if (window.tsAdminOps && typeof window.tsAdminOps.setSubTab === "function") {
                    window.tsAdminOps.setSubTab("riwayat");
                }
                this.highlightElementInPortal(".ts-card, tbody tr", t.highlightText || "");
                return;
            }

            if (t.kind === "swap-approval") {
                this.openPortalTab("siswa-mutasi");
                if (window.tsSiswaMutasi) {
                    window.tsSiswaMutasi.setSubTab("jadwal");
                    setTimeout(function() { window.tsSiswaMutasi.openSwapHistoryModal(); }, 90);
                }
                return;
            }

            if (t.kind === "swap-reminder") {
                this.setDashboardState("beranda", "MINE", "TODAY", t.date || this.getTodayISO());
                if (window.tsSiswaMutasi && typeof window.tsSiswaMutasi.openSwapHistoryModal === "function") {
                    setTimeout(function() { window.tsSiswaMutasi.openSwapHistoryModal(); }, 110);
                }
                return;
            }

            if (t.kind === "late") {
                if (t.slotId) {
                    this.openAbsensiFromSchedule(t.slotId, t.date || this.getTodayISO());
                } else {
                    this.openPortalTab("absensi-tutor");
                }
                this.highlightElementInPortal("tbody tr, .presensi-slot-card, .ts-card", t.highlightText || "");
                return;
            }

            this.openPortalTab(fallbackTab || "dashboard");
        },

        openPriorityAlertByIndex: function(idx) {
            var list = Array.isArray(this._lastPriorityAlerts) ? this._lastPriorityAlerts : this.getPriorityAlerts();
            var alertObj = list[Number(idx)];
            if (!alertObj) return;
            this.navigateToAlertTarget(alertObj.target, alertObj.actionTab);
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
            this._lastPriorityAlerts = alerts;
            var html = "";
            if (alerts.length === 0) {
                html = '<div class="ts-text-center" style="padding:28px; color:var(--ts-muted);">✅ Semua operasional aman. Tidak ada peringatan prioritas saat ini.</div>';
            } else {
                html = '<div style="display:flex; flex-direction:column; gap:10px;">';
                alerts.forEach(function(a, idx) {
                    var borderCol = a.type === "danger" ? "var(--ts-coral)" : (a.type === "warning" ? "var(--ts-orange)" : "var(--ts-blue)");
                    var bgCol = a.type === "danger" ? "var(--ts-coral-soft)" : (a.type === "warning" ? "#FFF7EA" : "var(--ts-blue-soft)");
                    var btnTxt = a.btnLabel || "Buka ➔";
                    html += '<div style="background:' + bgCol + '; border-left:4px solid ' + borderCol + '; padding:12px 14px; border-radius:10px; display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap;">' +
                        '<div style="flex:1; min-width:200px;">' +
                            '<div style="font-weight:800; font-size:13.5px; color:var(--ts-brown-dark);">' + a.icon + ' ' + window.tsApp.escapeHtml(a.title) + '</div>' +
                            '<div style="font-size:12px; color:var(--ts-muted); margin-top:2px;">' + window.tsApp.escapeHtml(a.desc) + '</div>' +
                        '</div>' +
                        '<button type="button" class="ts-btn ts-btn-xs ts-btn-brown" onclick="window.tsApp.openPriorityAlertByIndex(' + idx + ')">' + window.tsApp.escapeHtml(btnTxt) + '</button>' +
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

        // === TANDAI PENGINGAT TUKAR JADWAL SUDAH DIBACA ===
        dismissSwapReminder: function(swapId) {
            var swaps = window.tsDB.get("scheduleSwaps") || [];
            var item = swaps.find(function(x) { return x.id === swapId; });
            if (item) {
                item.targetDismissed = true;
                window.tsDB.set("scheduleSwaps", swaps);
            }
            this.updateAlertBadge();
            if (_activeTab === "dashboard") this.openPortalTab("dashboard");
        },

        // === ONBOARDING OTOMATIS (1x LOGIN PERTAMA) & MANUAL PANDUAN PENGGUNAAN ===
        checkFirstTimeOnboarding: function() {
            var user = window.tsAuth.getUser();
            if (!user) return;
            var key = "trika_onboarded_v2_" + user.username;
            if (!localStorage.getItem(key)) {
                var self = this;
                setTimeout(function() { self.openGuideModal(true); }, 350);
            }
        },

        finishOnboardingGuide: function(dontShowAgain) {
            var user = window.tsAuth.getUser();
            if (user && dontShowAgain) {
                localStorage.setItem("trika_onboarded_v2_" + user.username, "1");
            }
            this.closeModal("modal-ts-dynamic");
        },

        openGuideModal: function(isFirstTime) {
            var user = window.tsAuth.getUser();
            var esc = this.escapeHtml;
            var role = user ? user.role : "tutor";
            var roleTitle = role === "manager" ? "Manager" : (role === "admin" ? "Admin" : (role === "fulltimer" ? "Full Timer" : "Tutor"));
            var canManageSiswa = (role === "manager" || role === "admin" || role === "fulltimer");

            var menuGuideItems = [
                "<b>🏠 Beranda:</b> Check-in/Check-out, Mood Tracker harian, notifikasi prioritas, dan kalender jadwal mengajar.",
                "<b>📚 Sesiku:</b> Daftar kelas yang Anda ajar, catatan sesi, rencana pembelajaran, dan Room Dokumentasi."
            ];
            if (canManageSiswa) {
                menuGuideItems.push("<b>👥 Jadwal &amp; Siswa:</b> Kelola jadwal sesi, kuota kelas, tambah/edit siswa, Waiting List, cuti, dan mutasi.");
                menuGuideItems.push("<b>💳 Keuangan:</b> Input pembayaran SPP, diskon, bukti transfer" + (role === "manager" ? ", honor karyawan, dan Buku Besar." : "."));
            }
            menuGuideItems.push("<b>📄 Rapor &amp; 📂 Dokumen:</b> Cetak rapor perkembangan otomatis dari presensi serta buka SOP/brosur.");
            menuGuideItems.push("<b>📝 Bank Soal &amp; 🎯 Pre/Post Test:</b> Kelola bank soal, cetak LJK, dan evaluasi siswa.");

            var html =
                '<div style="background:linear-gradient(135deg, #FFF9F2, #FCE7CC); border:1.5px solid var(--ts-orange); border-radius:14px; padding:12px 14px; margin-bottom:14px;">' +
                    '<div style="font-size:15px; font-weight:800; color:var(--ts-brown);">👋 Selamat Datang, ' + esc(user ? user.nama : "Tim Trika") + '! <span class="ts-badge ts-badge-brown" style="font-size:10px;">' + roleTitle + '</span></div>' +
                    '<div style="font-size:12.5px; color:var(--ts-brown); margin-top:3px;">Panduan singkat fitur Trika Sentia Portal. Anda bisa membuka manual ini kapan saja lewat tombol <b>❓ Panduan</b> di kanan atas.</div>' +
                '</div>' +

                '<div style="display:flex; flex-direction:column; gap:10px; font-size:12.5px; max-height:52vh; overflow-y:auto; padding-right:4px;">' +
                    '<div class="ts-card" style="padding:11px 13px;">' +
                        '<div style="font-weight:800; color:var(--ts-brown); margin-bottom:5px;">1. Navigasi Menu Utama</div>' +
                        '<ul style="margin:0; padding-left:18px; display:flex; flex-direction:column; gap:4px;">' +
                            menuGuideItems.map(function(it) { return '<li>' + it + '</li>'; }).join("") +
                        '</ul>' +
                    '</div>' +

                    '<div class="ts-card" style="padding:11px 13px;">' +
                        '<div style="font-weight:800; color:var(--ts-brown); margin-bottom:5px;">2. Aturan Check-in &amp; GPS</div>' +
                        '<ul style="margin:0; padding-left:18px; display:flex; flex-direction:column; gap:4px;">' +
                            '<li><b>Tetap bisa Check-in walau lewat jam masuk</b> (misal lewat 09:00); sistem hanya mencatat status keterlambatan, tidak memblokir tombol.</li>' +
                            '<li><b>Bisa Check-in dari seluruh area &amp; ruang kelas bimbel</b> (tidak harus di satu titik pintu), cukup pastikan GPS HP menyala dan klik <b>📍 Aktifkan GPS</b> bila diminta browser.</li>' +
                        '</ul>' +
                    '</div>' +

                    '<div class="ts-card" style="padding:11px 13px;">' +
                        '<div style="font-weight:800; color:var(--ts-brown); margin-bottom:5px;">3. Tambah Siswa, Kelola Jadwal, &amp; Tukar Jadwal</div>' +
                        '<ul style="margin:0; padding-left:18px; display:flex; flex-direction:column; gap:4px;">' +
                            '<li><b>Tambah Siswa:</b> ' + (canManageSiswa ? 'Tersedia untuk <b>Manager, Admin, &amp; Full Timer</b> lewat tombol cepat <b>➕ Tambah Siswa</b> di Beranda atau menu <b>Jadwal &amp; Siswa</b>.' : 'Khusus <b>Manager, Admin, &amp; Full Timer</b>. Tutor dapat melihat data &amp; menulis catatan siswa di menu <b>Sesiku</b>.') + '</li>' +
                            '<li><b>Jadwal di Beranda:</b> Pilih filter <b>👤 Jadwal Saya</b> untuk melihat kelas Anda sendiri. Klik blok jadwal untuk masuk Presensi' + (canManageSiswa ? ', Edit/Hapus sesi, atau Tukar Jadwal.' : ' atau mengajukan Tukar Jadwal (hapus jadwal permanen khusus Manager/Admin/Full Timer).') + '</li>' +
                            '<li><b>🔄 Tukar Jadwal:</b> Semua pengajar bisa mengajukan tukar jadwal (1x atau permanen). Persetujuan dilakukan oleh <b>Manager</b>, sedangkan rekan tutor menerima notifikasi pengingat otomatis.</li>' +
                        '</ul>' +
                    '</div>' +

                    '<div class="ts-card" style="padding:11px 13px;">' +
                        '<div style="font-weight:800; color:var(--ts-brown); margin-bottom:5px;">4. Mood Tracker Harian (Senin–Minggu)</div>' +
                        '<div>Klik tombol <b>🌈 Isi Mood</b> di Beranda atau klik nama akun Anda di pojok kanan atas untuk mencatat mood kapan saja pada hari biasa maupun hari Minggu.</div>' +
                    '</div>' +
                '</div>' +

                '<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-top:14px; flex-wrap:wrap;">' +
                    (isFirstTime
                        ? '<label style="display:inline-flex; align-items:center; gap:6px; font-size:12px; font-weight:700; color:var(--ts-muted); cursor:pointer;"><input type="checkbox" id="ts-guide-noshow" checked style="accent-color:var(--ts-orange);"> Jangan tampilkan otomatis lagi</label>'
                        : '<span class="ts-text-muted" style="font-size:11.5px;">💡 Bisa dibuka ulang kapan saja via tombol ❓ Panduan</span>') +
                    '<button type="button" class="ts-btn ts-btn-primary ts-btn-sm" onclick="window.tsApp.finishOnboardingGuide(' + (isFirstTime ? 'document.getElementById(\'ts-guide-noshow\').checked' : 'true') + ')">✅ Mengerti, Mulai Gunakan</button>' +
                '</div>';

            this.openDynamicModal("📖 Panduan Penggunaan Trika Sentia", html, 640);
        },

        // === PROFIL & MOOD TRACKER (SEMUA AKUN) ===
        openProfilePasswordModal: function() {
            var user = window.tsAuth.getUser();
            if (!user) return;
            var esc = this.escapeHtml;
            var roleLbl = user.role === "manager" ? "Manager" : (user.role === "admin" ? "Admin" : (user.role === "fulltimer" ? "Full Timer" : "Tutor"));

            var todayIso = this.getTodayISO();
            var myMoods = ((window.tsDB.get("moodLogs") || {})[user.username]) || {};
            var todayMood = myMoods[todayIso] ? MOOD_OPTIONS.find(function(m) { return m.key === myMoods[todayIso].moodKey; }) : null;

            var html =
                '<div style="background:var(--ts-cream); border:1px solid var(--ts-border); border-radius:12px; padding:12px 14px; margin-bottom:12px; font-size:13px;">' +
                    '<div><strong>👤 ' + esc(user.nama) + '</strong> <span class="ts-badge ts-badge-brown" style="font-size:10.5px;">' + roleLbl + '</span></div>' +
                    '<div class="ts-text-muted" style="font-size:12px; margin-top:3px;">Username Login: <code>' + esc(user.username) + '</code></div>' +
                '</div>' +
                '<div style="display:flex; flex-direction:column; gap:8px; margin-bottom:14px;">' +
                    '<button type="button" class="ts-btn ts-btn-primary ts-w-full" onclick="window.tsApp.openDailyMoodPicker(\'' + todayIso + '\')" style="justify-content:space-between; padding:11px 16px;">' +
                        '<span>🌈 ' + (todayMood ? 'Ubah Mood Hari Ini' : 'Isi Mood Hari Ini') + '</span>' +
                        '<span class="ts-badge ts-badge-brown" style="background:#ffffff;">' + (todayMood ? (todayMood.emoji + ' ' + todayMood.label) : 'Isi Sekarang ➔') + '</span>' +
                    '</button>' +
                    '<button type="button" class="ts-btn ts-btn-gold ts-w-full" onclick="window.tsApp.openMoodTrackerModal()" style="justify-content:space-between; padding:11px 16px;">' +
                        '<span>📅 Kalender Mood Tracker (Senin–Minggu)</span>' +
                        '<span class="ts-badge ts-badge-brown" style="background:#ffffff;">Lihat Kalender ➔</span>' +
                    '</button>' +
                '</div>' +
                '<div style="display:flex; justify-content:flex-end; gap:8px; margin-top:10px;">' +
                    '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsApp.closeModal(\'modal-ts-dynamic\')">Tutup</button>' +
                '</div>';
            this.openDynamicModal("👤 Profil Akun", html, 460);
        },

        // === MOOD TRACKER: BISA DIISI SEMUA HARI (SENIN–MINGGU) ===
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
            // Jika sudah isi mood hari ini secara manual, langsung lanjut Check-out
            if (existing && existing.moodKey) {
                if (onProceedCheckout) onProceedCheckout();
                return;
            }
            this._openMoodPickerModal(today, existing, true, false, onProceedCheckout);
        },

        openDailyMoodPicker: function(dateISO, returnToCal) {
            var user = window.tsAuth.getUser();
            if (!user) return;
            var target = dateISO || this.getTodayISO();
            if (target > this.getTodayISO()) {
                this.toast("Belum bisa mengisi mood untuk tanggal yang akan datang.", "");
                return;
            }
            var existing = (((window.tsDB.get("moodLogs") || {})[user.username]) || {})[target] || null;
            this._openMoodPickerModal(target, existing, false, Boolean(returnToCal), null);
        },

        // Alias agar kompatibel jika ada pemanggilan lama
        openSundayMoodPicker: function(dateISO) {
            this.openDailyMoodPicker(dateISO, true);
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
                : ("🌈 Isi Mood — " + this.formatTanggalIndo(targetDateISO));
            var subText = isCheckoutFlow
                ? "Pilih emoji yang paling menggambarkan perasaanmu hari ini sebelum melanjutkan Check-out."
                : "Catat perasaanmu hari ini atau perbarui catatan mood pada tanggal terpilih.";
            var submitText = isCheckoutFlow ? "✅ Simpan Mood &amp; Lanjut Check-out" : "💾 Simpan Mood";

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
                if (_activeTab === "dashboard") this.openPortalTab("dashboard");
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

            var firstDayOfWeek = new Date(yearNum, monthNum - 1, 1).getDay();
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
                var isFuture = (dateIso > todayIso);
                var rec = myMoods[dateIso] || null;
                var meta = rec ? this.getMoodMeta(rec.moodKey) : null;
                if (meta) {
                    filledCount++;
                    moodCounts[meta.key] = (moodCounts[meta.key] || 0) + 1;
                }

                var dotStyle = meta ? ('background:' + meta.bg + '; color:#2B1D12;') : '';
                var dotInner = meta ? meta.emoji : (isFuture ? '•' : '+');
                var tipTitle = meta
                    ? (this.formatTanggalIndo(dateIso) + ': ' + meta.label + (rec.note ? ' — ' + rec.note : '') + ' (klik untuk ubah)')
                    : (isFuture ? 'Belum waktunya' : 'Klik untuk isi mood tanggal ' + this.formatTanggalIndo(dateIso));
                var clickAttr = isFuture ? '' : (' onclick="window.tsApp.openDailyMoodPicker(\'' + dateIso + '\', true)"');
                var cellStyle = (dateIso === todayIso ? 'box-shadow:0 0 0 2px var(--ts-orange); ' : '') + (isFuture ? 'opacity:0.45;' : 'cursor:pointer;');

                cellsHtml +=
                    '<div class="mood-cal-cell' + (!isFuture ? ' is-sunday' : '') + '" title="' + esc(tipTitle) + '"' + clickAttr + ' style="' + cellStyle + '">' +
                        '<div class="mood-cal-dot" style="' + dotStyle + '">' + dotInner + '</div>' +
                        '<div class="mood-cal-daynum">' + day + '</div>' +
                    '</div>';
            }

            var summaryPills = MOOD_OPTIONS.filter(function(m) { return moodCounts[m.key] > 0; }).map(function(m) {
                return '<span class="ts-badge ts-badge-brown" style="background:' + m.bg + '; border-color:rgba(0,0,0,0.08); color:#2B1D12;">' + m.emoji + ' ' + esc(m.label) + ': ' + moodCounts[m.key] + '</span>';
            }).join(" ");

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
                        '💡 Klik tanggal mana saja (<b>Senin–Minggu</b> hingga hari ini) untuk mengisi atau memperbarui mood harian Anda kapan saja.' +
                    '</div>' +
                '</div>' +
                '<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-top:12px; flex-wrap:wrap;">' +
                    '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsApp.openProfilePasswordModal()">← Kembali</button>' +
                    '<button type="button" class="ts-btn ts-btn-primary ts-btn-sm" onclick="window.tsApp.openDailyMoodPicker(\'' + todayIso + '\', true)">🌈 Isi / Ubah Mood Hari Ini</button>' +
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
        handleLoginSubmit: async function(e) {
            e.preventDefault();
            var u = document.getElementById("login-username").value;
            var p = document.getElementById("login-password").value;
            var btn = e.target ? e.target.querySelector('button[type="submit"]') : null;
            var oldTxt = btn ? btn.textContent : "";
            if (btn) { btn.disabled = true; btn.textContent = "⏳ Memverifikasi & Memuat Data..."; }

            try {
                var res = (typeof window.tsAuth.loginAsync === "function")
                    ? await window.tsAuth.loginAsync(u, p)
                    : window.tsAuth.login(u, p);
                if (!res.ok) {
                    this.toast(res.message, "error");
                    return;
                }
                this.closeModal("modal-login-staf");
                this.toast("Selamat datang, " + window.tsDB.getStaffGreetingName(res.user) + "!", "success");
                this.switchView("portal");
                if (typeof window.tsApp.checkResetVerificationHash === "function") {
                    window.tsApp.checkResetVerificationHash();
                }
            } finally {
                if (btn) { btn.disabled = false; btn.textContent = oldTxt || "Masuk ke Portal Tim ➔"; }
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
                document.body.classList.remove("rb-fullscreen-workspace");
                if (window.tsRuangBelajar && typeof window.tsRuangBelajar.cleanupWorkspace === "function") {
                    window.tsRuangBelajar.cleanupWorkspace();
                }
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
            // Info jaringan di navbar atas sudah ditiadakan di HTML
        },

        renderPortalShell: function() {
            var user = window.tsAuth.getUser();
            if (!user) return;

            var menus = MENU_CONFIG[user.role] || MENU_CONFIG.tutor;
            var roleLabelMap = {
                manager: "Manager",
                admin: "Admin",
                fulltimer: "Full Timer",
                tutor: "Tutor"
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
            this.checkFirstTimeOnboarding();
        },

        setDashboardState: function(subTab, scopeVal, modeVal, dateVal) {
            if (subTab !== null && subTab !== undefined) _dashSubTab = subTab;
            if (scopeVal !== null && scopeVal !== undefined) _dashCalScope = scopeVal;
            if (modeVal !== null && modeVal !== undefined) _dashCalMode = modeVal;
            if (dateVal !== null && dateVal !== undefined) _dashCalDate = dateVal;
            this.openPortalTab("dashboard");
        },

        // Prompt GPS proaktif agar izin lokasi aktif sebelum tombol Check-in ditekan
        checkAndShowGpsPromptBanner: async function() {
            var bar = document.getElementById("ts-gps-prompt-bar");
            if (!bar) return;
            var cfg = window.tsDB.get("config") || {};
            if (!cfg.gps || !cfg.gps.enabled) {
                bar.style.display = "none";
                return;
            }
            if (!window.tsNetwork || typeof window.tsNetwork.getGpsPermissionState !== "function") return;
            var perm = await window.tsNetwork.getGpsPermissionState();
            if (perm === "granted") {
                bar.style.display = "none";
                return;
            }
            bar.style.display = "flex";
            bar.innerHTML =
                '<div style="font-size:12px; color:#8A4300;">' +
                    (perm === "denied"
                        ? '⚠️ <b>Izin Lokasi (GPS) Diblokir Browser.</b> Nyalakan GPS &amp; ubah izin Lokasi situs ini menjadi <b>Izinkan</b> agar bisa Check-in.'
                        : '📍 <b>Check-in memerlukan akses GPS.</b> Aktifkan izin lokasi sekarang agar proses Check-in lancar dari ruang kelas.') +
                '</div>' +
                '<button type="button" class="ts-btn ts-btn-primary ts-btn-xs" onclick="window.tsApp.requestGpsPermissionNow()">📍 Aktifkan GPS</button>';
        },

        requestGpsPermissionNow: async function() {
            this.toast("Meminta izin lokasi GPS ke perangkat...", "");
            try {
                var check = await window.tsNetwork.verifyGpsRadius();
                var bar = document.getElementById("ts-gps-prompt-bar");
                if (check.allowed) {
                    if (bar) bar.style.display = "none";
                    this.toast("✅ GPS aktif! " + (check.label || "Siap Check-in."), "success");
                } else {
                    this.dialog("alert", "📍 Info Lokasi GPS", check.message, "");
                }
            } catch (err) {
                this.dialog("alert", "📍 Gagal Mengaktifkan GPS", (err && err.message) ? err.message : "Pastikan GPS menyala.", "");
            }
        },

        // Klik blok kelas di Kalender Beranda -> menu pilihan aksi (Presensi / Tukar Jadwal / Edit & Hapus)
        openDashboardSessionAction: function(slotId, dateStr, overrideId) {
            var user = window.tsAuth.getUser();
            if (!user) return;
            var esc = this.escapeHtml;
            var targetDate = dateStr || this.getTodayISO();
            var effList = window.tsDB.getEffectiveSessionsForDate(targetDate);
            var item = effList.find(function(x) {
                return overrideId ? (x.overrideId === overrideId) : (x.baseScheduleId === slotId && !x.isOverride);
            });
            if (!item) {
                var raw = (window.tsDB.get("schedules") || []).find(function(s) { return s.id === slotId; });
                if (!raw) { this.openAbsensiFromSchedule(slotId, targetDate, overrideId); return; }
                item = Object.assign({}, raw, { baseScheduleId: raw.id, occurrenceDate: targetDate, isOverride: false, overrideId: "" });
            }

            var staffMap = window.tsDB.getStaffNameMap();
            var tuts = window.tsDB.getSlotTutors(item);
            var tNames = tuts.map(function(u) { return staffMap[u] || u; }).join(", ");
            var isMySlot = tuts.indexOf(user.username) !== -1;
            var canManage = (user.role === "manager" || user.role === "admin" || user.role === "fulltimer");

            var html =
                '<div style="display:flex; gap:6px; flex-wrap:wrap; margin-bottom:10px;">' +
                    '<span class="ts-badge ts-badge-orange">⭐ ' + esc(window.tsDB.getScheduleLabel(item)) + '</span>' +
                    '<span class="ts-badge ts-badge-brown">🏠 ' + esc(item.ruangan || "-") + '</span>' +
                    '<span class="ts-badge ts-badge-blue">⏰ ' + esc(item.jamMulai) + '–' + window.tsDB.getSlotEndTime(item) + '</span>' +
                '</div>' +
                '<div style="background:var(--ts-cream); border:1px solid var(--ts-border); border-radius:12px; padding:11px 13px; margin-bottom:14px; font-size:12.5px;">' +
                    '<div>📅 <b>Hari &amp; Tanggal:</b> ' + esc(item.hari) + ', ' + this.formatTanggalIndo(targetDate) + '</div>' +
                    '<div>👩‍🏫 <b>Pengajar:</b> ' + esc(tNames) + '</div>' +
                '</div>' +
                '<div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(150px, 1fr)); gap:8px;">' +
                    '<button type="button" class="ts-btn ts-btn-success ts-btn-sm" onclick="window.tsApp.closeModal(\'modal-ts-dynamic\'); window.tsApp.openAbsensiFromSchedule(\'' + esc(item.baseScheduleId) + '\', \'' + esc(targetDate) + '\', \'' + esc(item.overrideId || '') + '\')">📝 Presensi Mengajar</button>' +
                    ((isMySlot || canManage) ? '<button type="button" class="ts-btn ts-btn-gold ts-btn-sm" onclick="window.tsApp.closeModal(\'modal-ts-dynamic\'); window.tsSiswaMutasi && window.tsSiswaMutasi.openSwapScheduleModal(\'' + esc(item.baseScheduleId) + '\', \'' + esc(targetDate) + '\')">🔄 Tukar Jadwal</button>' : '') +
                    (canManage ? '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsApp.closeModal(\'modal-ts-dynamic\'); window.tsSiswaMutasi && window.tsSiswaMutasi.openFormSlotJadwal(\'' + esc(item.baseScheduleId) + '\')">✏️ Edit / Hapus Sesi</button>' : '') +
                    (canManage ? '<button type="button" class="ts-btn ts-btn-primary ts-btn-sm" onclick="window.tsApp.closeModal(\'modal-ts-dynamic\'); window.tsSiswaMutasi && window.tsSiswaMutasi.openRescheduleModal(\'' + esc(item.baseScheduleId) + '\', \'' + esc(targetDate) + '\', \'' + esc(item.overrideId || '') + '\')">📅 Rencanakan Ulang</button>' : '') +
                '</div>' +
                (!canManage
                    ? '<div style="margin-top:12px; padding:9px 11px; background:#FFF7EA; border:1px dashed #F9CEA0; border-radius:10px; font-size:11.5px; color:#8A4300;">💡 Menghapus jadwal permanen hanya bisa dilakukan oleh <b>Manager, Admin, atau Full Timer</b>. Jika jadwal ini bukan milik Anda, pastikan filter kalender di Beranda disetel ke <b>👤 Jadwal Saya</b>.</div>'
                    : '');

            this.openDynamicModal("📌 Pilihan Aksi Jadwal", html, 540);
        },

        // Klik blok kelas -> langsung masuk ke Absensi & Teaching Journal kelas tersebut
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
            var canManageAcademic = (user.role === "manager" || user.role === "admin" || user.role === "fulltimer");
            var hasDailyTaskTab = (user.role === "admin" || user.role === "fulltimer" || user.role === "tutor");

            if (!hasDailyTaskTab && _dashSubTab === "tugas") _dashSubTab = "beranda";

            // Sub-tab khusus Admin & Full Timer (label singkat & jelas)
            var subTabsHtml = hasDailyTaskTab
                ? '<div class="portal-subtabs">' +
                    '<button type="button" class="portal-subtab-btn' + (_dashSubTab === "beranda" ? " active" : "") + '" onclick="window.tsApp.setDashboardState(\'beranda\', null, null, null)">🏠 Beranda</button>' +
                    '<button type="button" class="portal-subtab-btn' + (_dashSubTab === "tugas" ? " active" : "") + '" onclick="window.tsApp.setDashboardState(\'tugas\', null, null, null)">✅ Tugas Harian</button>' +
                    '<button type="button" class="portal-subtab-btn" onclick="window.tsApp.openPortalTab(\'absensi-tutor\')">📝 Presensi</button>' +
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

            // 1. KARTU CHECK-IN, CHECK-OUT, & MOOD HARIAN (BERLAKU UNTUK SEMUA PERAN)
            var todayDayName = this.getIndonesianDayName(today);
            var checkins = window.tsDB.get("adminCheckins") || [];
            var myRec = checkins.find(function(x) { return x.date === today && x.username === user.username; });
            var hasIn = Boolean(myRec && myRec.checkIn);
            var hasOut = Boolean(myRec && myRec.checkOut && myRec.earlyCheckoutStatus !== "rejected");
            var myMoodTodayRec = (((window.tsDB.get("moodLogs") || {})[user.username]) || {})[today] || null;
            var myMoodToday = myMoodTodayRec ? this.getMoodMeta(myMoodTodayRec.moodKey) : null;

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
                    ? 'Part-Time • Jam mulai: <b>' + esc(win.firstStart) + ' WIB</b> • Pulang: <b>' + esc(win.lastEnd) + ' WIB</b>'
                    : 'Hari ' + esc(todayDayName) + ' tidak ada jadwal mengajar aktif (tetap bisa check-in untuk kelas pengganti).';
            } else {
                var shiftNow = window.tsDB.getUserWorkShiftForDay(user, today);
                ruleInfo = shiftNow.active
                    ? 'Shift ' + esc(todayDayName) + ': <b>' + esc(shiftNow.start) + '–' + esc(shiftNow.end) + ' WIB</b>'
                    : 'Hari ' + esc(todayDayName) + ': <b>Hari Libur Kerja</b> (tetap bisa check-in jika lembur)';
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
                            '<h3 style="margin:0 0 3px; font-size:19px;">Halo, ' + esc(window.tsDB.getStaffGreetingName(user)) + '!</h3>' +
                            '<div style="font-size:12.5px; color:var(--ts-brown);">' + ruleInfo + '</div>' +
                            '<div style="font-size:12.5px; color:var(--ts-muted); margin-top:4px;">Check-in: <b>' + (hasIn ? esc(myRec.checkIn) + ' WIB' : 'Belum') + '</b> • Check-out: <b>' + (myRec && myRec.checkOut ? esc(myRec.checkOut) + ' WIB' : 'Belum') + '</b></div>' +
                            '<div class="ts-dash-gps-hint" style="font-size:11px; color:var(--ts-muted); margin-top:4px;">ℹ️ Check-in tetap bisa dilakukan meski lewat jam masuk &amp; dari ruang kelas selama GPS aktif.</div>' +
                        '</div>' +
                        '<div class="ts-dash-checkin-btns" style="display:flex; gap:8px; flex-wrap:wrap;">' +
                            '<button type="button" class="ts-btn ts-btn-success ts-btn-sm" ' + (hasIn ? "disabled" : "") + ' onclick="' + checkInAction + '">🟢 Check-in</button>' +
                            '<button type="button" class="ts-btn ts-btn-danger ts-btn-sm" ' + (!hasIn || hasOut ? "disabled" : "") + ' onclick="' + checkOutAction + '">🔴 Check-out</button>' +
                            '<button type="button" class="ts-btn ts-btn-gold ts-btn-sm" onclick="window.tsApp.openDailyMoodPicker(\'' + today + '\', false)" title="Isi atau ubah mood hari ini">' + (myMoodToday ? (myMoodToday.emoji + ' ' + esc(myMoodToday.label)) : '🌈 Isi Mood') + '</button>' +
                        '</div>' +
                    '</div>' +
                    '<div id="ts-gps-prompt-bar" style="display:none; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; margin-top:10px; padding:8px 12px; background:#FFFBEB; border:1px dashed #F59E0B; border-radius:10px;"></div>' +
                '</div>';

            // 1.5 PINTASAN AKSI CEPAT (TAMBAH SISWA, TUKAR JADWAL, PRESENSI)
            var quickActionsHtml =
                '<div class="ts-dash-quick-bar" style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:14px;">' +
                    (canManageAcademic ? '<button type="button" class="ts-btn ts-btn-primary ts-btn-sm" onclick="window.tsSiswaMutasi && window.tsSiswaMutasi.openFormSiswa()">➕ Tambah Siswa</button>' : '') +
                    '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsSiswaMutasi && window.tsSiswaMutasi.openSwapScheduleModal()">🔄 Tukar Jadwal</button>' +
                    '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsAbsensiJurnal && window.tsAbsensiJurnal.openPresensiHub()">📝 Presensi Mengajar</button>' +
                    '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsApp.openMoodTrackerModal()">📅 Kalender Mood</button>' +
                '</div>';

            // 2. PANEL PEMBERITAHUAN PRIORITAS (+ PERSETUJUAN PULANG CEPAT & TUKAR JADWAL)
            var alerts = this.getPriorityAlerts();
            var visibleAlerts = isTutor
                ? alerts.filter(function(a) { return a.type === "danger" || a.title.indexOf("Tukar Jadwal") !== -1; })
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

            visibleAlerts.filter(function(a) { return a.title.indexOf("Pulang Cepat") === -1; }).slice(0, 5).forEach(function(a) {
                var bg = a.type === "danger" ? "var(--ts-coral-soft)" : (a.type === "warning" ? "#FFF7EA" : "var(--ts-blue-soft)");
                notifItemsHtml +=
                    '<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; padding:8px 12px; background:' + bg + '; border-radius:10px; font-size:12.5px; flex-wrap:wrap;">' +
                        '<div><b>' + a.icon + ' ' + esc(a.title) + '</b> <span class="ts-text-muted">— ' + esc(a.desc) + '</span></div>' +
                        (a.customBtn ? a.customBtn : (!isTutor ? '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsApp.openPortalTab(\'' + a.actionTab + '\')">Lihat ➔</button>' : '')) +
                    '</div>';
            });

            var notifCardHtml =
                '<div class="ts-card" style="margin-bottom:16px; padding:14px 16px;">' +
                    '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">' +
                        '<strong style="font-size:14.5px; color:var(--ts-brown);">🔔 Info Hari Ini</strong>' +
                        '<span class="ts-badge ' + (visibleAlerts.length > 0 ? "ts-badge-red" : "ts-badge-green") + '">' + (visibleAlerts.length > 0 ? visibleAlerts.length + ' Info' : 'Semua Aman') + '</span>' +
                    '</div>' +
                    '<div style="display:flex; flex-direction:column; gap:7px;">' +
                        (notifItemsHtml || '<div class="ts-text-muted">✅ Tidak ada pemberitahuan mendesak hari ini.</div>') +
                    '</div>' +
                '</div>';

            // 3. KALENDER JADWAL MENGAJAR
            var calHtml = this.buildDashboardScheduleCalendar(user);

            // 4. RINGKASAN KPI KHUSUS MANAGER DI BAGIAN BAWAH BERANDA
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

            container.innerHTML = subTabsHtml + checkinCardHtml + quickActionsHtml + notifCardHtml + calHtml + managerSummaryHtml;
            this.checkAndShowGpsPromptBanner();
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

            // 1. Ekstrak Custom List (Catatan Slot Kosong & Aktivitas Kalender) TERLEBIH DAHULU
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

            // 2. Filter ruangan yang hanya ada jadwal kelas atau aktivitas di hari tersebut
            var activeRooms = [];
            if (!isWeek) {
                rooms.forEach(function(rm) {
                    var hasClass = filtered.some(function(s) { return s.ruangan === rm; });
                    var hasCustom = customList.some(function(ce) { return ce._date === targetDate && ce._room === rm; });
                    if (hasClass || hasCustom) activeRooms.push(rm);
                });
                if (activeRooms.length === 0) activeRooms = [rooms[0]]; // Fallback agar kalender tidak hilang
            }

            var columns = isWeek
                ? window.tsDB.DAYS_ORDER.slice(0, 6).map(function(d) {
                    return { key: d, label: d, type: "day", dateStr: weekDateMap[d] || targetDate, room: rooms[0] };
                })
                : activeRooms.map(function(rm) {
                    return { key: rm, label: "🏠 " + rm, type: "room", dateStr: targetDate, room: rm };
                });

            var ROW_H = 24, startMin = 8 * 60, endMin = 21 * 60;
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
                        var progName = prog ? prog.nama : "Program";
                        var gradeLbl = window.tsDB.getSessionGradeLabel(ev);
                        var shortType = window.tsDB.formatShortClassType(ev.jenisKelas);
                        var q = window.tsDB.getSessionQuota(ev);
                        var ovCls = ev.isOverride ? (ev.isSwapOverride ? " is-swap-session" : " is-override-session") : "";
                        var colorCls = "col-" + (prog && prog.warnaTag ? prog.warnaTag : "orange") + ovCls + (ev.isCancelled ? " is-cancelled-session" : "");
                        var tNames = window.tsDB.getSlotTutors(ev).map(function(u) { return staffMap[u] || u; }).join(", ");
                        var rightTag = ev.isCancelled
                            ? '<span class="cancel-pill-tag">' + (ev.cancelMode === "auto" ? "Auto-Cancel" : "Cancel") + '</span>'
                            : (ev.isOverride
                                ? '<span class="' + (ev.isSwapOverride ? "swap-pill-tag" : "override-pill-tag") + '">' + (ev.isSwapOverride ? "Tukar" : "Ulang") + '</span>'
                                : '<span class="sched-ev-type-pill type-' + shortType.toLowerCase() + '">' + shortType + '</span>');
                        var quotaPill = '<span class="sched-ev-quota' + (q.isFull ? ' is-full' : '') + '">' + (q.isFull ? 'FULL ' : '') + q.filled + '/' + q.max + '</span>';

                        return '<div class="sched-event-block ' + colorCls + '" style="top:' + topPx + 'px; height:' + Math.max(58, heightPx) + 'px; left:calc(' + lPct + '% + 3px); width:calc(' + wPct + '% - 6px);" ' +
                            'onclick="event.stopPropagation(); window.tsApp.openDashboardSessionAction(\'' + esc(ev.baseScheduleId) + '\', \'' + esc(ev.occurrenceDate) + '\', \'' + esc(ev.overrideId || '') + '\')" ' +
                            'title="' + esc(progName + (gradeLbl ? ' • ' + gradeLbl : '') + ' (' + (ev.jenisKelas || 'Reguler') + ') • ' + tNames) + '">' +
                            '<div class="sched-ev-head"><span class="sched-ev-time-txt">' + esc(ev.jamMulai) + '–' + window.tsDB.getSlotEndTime(ev) + '</span>' + rightTag + '</div>' +
                            '<div class="sched-ev-prog">' + esc(progName) + '</div>' +
                            (gradeLbl ? '<div class="sched-ev-grade">' + esc(gradeLbl) + '</div>' : '') +
                            '<div class="sched-ev-foot"><span class="sched-ev-tutor">' + esc(tNames) + '</span>' + quotaPill + '</div>' +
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
                        '<div style="display:flex; gap:6px; flex-wrap:wrap;"><span class="override-pill-tag">🔄 Rencana Ulang</span><span class="swap-pill-tag">🔄 Tukar Jadwal</span>' + (canFillEmptySlot ? '<span class="ts-badge ts-badge-green">✍️ Catatan Slot Kosong</span>' : '') + '</div>' +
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

            var isRuangBelajar = (tabId === "bank-soal");
            document.body.classList.toggle("rb-fullscreen-workspace", isRuangBelajar);
            if (!isRuangBelajar && window.tsRuangBelajar && typeof window.tsRuangBelajar.cleanupWorkspace === "function") {
                window.tsRuangBelajar.cleanupWorkspace();
            }

            if (tabId === "dashboard") {
                this.renderUnifiedDashboard(container);
            } else {
                var dispatchMap = {
                    "siswa-mutasi": window.renderTabSiswaMutasi,
                    "absensi-tutor": window.renderTabAbsensiTutor,
                    "admin-ops": window.renderTabAdminOps,
                    "spp-keuangan": window.renderTabSppKeuangan,
                    "rapor-siswa": window.renderTabRaporPdf,
                    "brosur-sop": window.renderTabBrosurSop,
                    "pengaturan": window.renderTabPengaturanManager,
                    "sesiku": window.renderTabSesiku,
                    "my-files": window.renderTabMyFiles,
                    "trika-stars": window.renderTabTrikaStars,
                    "bank-soal": window.renderTabRuangBelajar || window.renderTabBankSoal,
                    "pre-post-test": window.renderTabBankSoalHub || window.renderTabPrePostTest
                };
                if (tabId === "pengaturan" && typeof window.renderTabPengaturanManager === "function" && !window.renderTabPengaturanManager._gdriveMounted) {
                    var origRenderPengaturan = window.renderTabPengaturanManager;
                    window.renderTabPengaturanManager = function(targetCont) {
                        var out = origRenderPengaturan.apply(this, arguments);
                        window.tsApp.mountGDriveSettingsCard(targetCont);
                        return out;
                    };
                    window.renderTabPengaturanManager._gdriveMounted = true;
                    dispatchMap["pengaturan"] = window.renderTabPengaturanManager;
                }

                var renderFn = dispatchMap[tabId];
                if (typeof renderFn === "function") renderFn(container);

                // Tampilkan bar tombol Room Dokumentasi di bagian atas tab Sesiku
                if (tabId === "sesiku" && !document.getElementById("ts-btn-sesiku-dokumentasi")) {
                    var dokBar = document.createElement("div");
                    dokBar.id = "ts-btn-sesiku-dokumentasi";
                    dokBar.style.cssText = "display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; background:#FFF4E5; border:1.5px solid var(--ts-orange); border-radius:14px; padding:10px 16px; margin-bottom:16px;";
                    dokBar.innerHTML =
                        '<div style="font-size:13px; color:var(--ts-brown);"><strong>📸 Room Dokumentasi Kelas &amp; Kegiatan</strong> — ' +
                            (user.role === "manager" || user.role === "admin"
                                ? "Akses penuh untuk melihat &amp; mengunduh semua file dokumentasi."
                                : "Upload &amp; akses file dokumentasi yang diunggah oleh akun Anda.") +
                        '</div>' +
                        '<button type="button" class="ts-btn ts-btn-primary ts-btn-sm" onclick="window.tsManager && window.tsManager.openRoomDokumentasiFromSesiku()">📸 Buka Room Dokumentasi</button>';
                    container.insertBefore(dokBar, container.firstChild);
                }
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
        
        var isStandalone = window.navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches;
        // Langsung arahkan ke portal tim jika buka dari PWA/Aplikasi dan sudah login sebelumnya
        if (window.tsAuth.isLoggedIn() && (window.location.hash === "#portal" || isStandalone)) {
            window.tsApp.switchView("portal");
        } else {
            window.tsApp.switchView("public");
        }
    });

    window.addEventListener("hashchange", function() {
        window.tsApp.checkResetVerificationHash();
    });

    // =====================================================================
    // PWA & INSTALLATION HANDLER (SERVICE WORKER)
    // =====================================================================
    var deferredPrompt;
    
    // Fungsi baru untuk dipanggil dari tombol Navbar
    window.tsApp.triggerPwaInstall = function() {
        var isIos = /iphone|ipad|ipod/.test(window.navigator.userAgent.toLowerCase());
        if (isIos) {
            window.tsApp.dialog("alert", "📲 Instal Aplikasi di iPhone/iPad", "Untuk menginstal aplikasi Trika Sentia di iOS:\n\n1. Ketuk ikon Share (Bagikan) di menu bawah browser Safari.\n2. Gulir ke bawah dan pilih Add to Home Screen (Tambah ke Layar Utama).\n3. Ketuk Add (Tambah) di sudut kanan atas.", "");
        } else if (deferredPrompt) {
            deferredPrompt.prompt();
            deferredPrompt.userChoice.then(function(choiceResult) {
                if (choiceResult.outcome === 'accepted') {
                    var btn = document.getElementById("btn-install-pwa-nav");
                    if (btn) btn.style.display = 'none';
                }
                deferredPrompt = null;
            });
        } else {
            window.tsApp.dialog("alert", "📲 Instal Aplikasi Android/Chrome", "Untuk menginstal aplikasi ini, silakan ketuk menu titik tiga di pojok kanan atas browser, lalu pilih Tambahkan ke Layar Utama / Install App.", "");
        }
    };

    function checkAndShowNavbarInstallButton() {
        var isStandalone = window.navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches;
        var btn = document.getElementById("btn-install-pwa-nav");
        if (btn) {
            // Jika sudah diinstal/dibuka dari app, sembunyikan. Jika di browser biasa, munculkan.
            btn.style.display = isStandalone ? "none" : "inline-flex";
        }
    }

    window.addEventListener('beforeinstallprompt', function(e) {
        e.preventDefault();
        deferredPrompt = e;
        checkAndShowNavbarInstallButton();
    });

    window.addEventListener('appinstalled', function() {
        var btn = document.getElementById("btn-install-pwa-nav");
        if (btn) btn.style.display = 'none';
        if (window.tsApp && window.tsApp.toast) window.tsApp.toast("Aplikasi berhasil diinstal!", "success");
    });

    // Panggil saat pertama kali load untuk device iOS yang tidak memicu beforeinstallprompt
    setTimeout(checkAndShowNavbarInstallButton, 1500);

    if ('serviceWorker' in navigator) {
        window.addEventListener('load', function() {
            navigator.serviceWorker.register('./sw.js')
            .then(function(registration) {
                initPushNotification(registration);
            })
            .catch(function(err) {
                console.warn('SW registration failed: ', err);
            });
        });
    }

    // =====================================================================
    // INIT FIREBASE PUSH NOTIFICATION (MINTA IZIN KE USER)
    // =====================================================================
    function initPushNotification(swRegistration) {
        try {
            if (typeof window.firebase === "undefined" || typeof firebase.messaging !== "function") return;
            var cfgFb = (window.tsDB.get("config") || {}).firebase || {};
            var fullOpts = {
                apiKey: cfgFb.apiKey || "AIzaSyCQB1IfInDdd82PmcTeirG_uBrcTUSMZYY",
                authDomain: cfgFb.authDomain || ((cfgFb.projectId || "trika-sentia") + ".firebaseapp.com"),
                databaseURL: cfgFb.databaseURL || "https://trika-sentia-default-rtdb.asia-southeast1.firebasedatabase.app",
                projectId: cfgFb.projectId || "trika-sentia",
                messagingSenderId: cfgFb.messagingSenderId || "394389832173",
                appId: cfgFb.appId || "1:394389832173:web:128fed31b943261064e7e4"
            };

            var targetApp = null;
            if (!firebase.apps.length) {
                targetApp = firebase.initializeApp(fullOpts);
            } else if (firebase.app().options && firebase.app().options.appId) {
                targetApp = firebase.app();
            } else {
                targetApp = firebase.apps.find(function(a) { return a.name === "ts_fcm_app"; }) || firebase.initializeApp(fullOpts, "ts_fcm_app");
            }

            var messaging = firebase.messaging(targetApp);
            messaging.onMessage(function(payload) {
                var n = (payload && payload.notification) || (payload && payload.data) || null;
                if (n && n.title && window.tsApp && window.tsApp.toast) {
                    window.tsApp.toast("🔔 " + n.title + ": " + (n.body || ""), "success");
                }
            });
        } catch (e) {
            console.warn("FCM Messaging dilewati:", e);
        }
    }

    // =====================================================================
    // REMOTE FORCE REFRESH (SEMUA PERANGKAT OTOMATIS UPDATE VIA FIREBASE)
    // =====================================================================
    function initRemoteForceRefresh() {
        var checkInterval = setInterval(function() {
            if (typeof window.firebase === "undefined" || typeof firebase.database !== "function" || !firebase.apps.length) return;
            clearInterval(checkInterval);

            firebase.database().ref("system/forceRefreshTs").on("value", async function(snap) {
                var serverTs = Number(snap.val() || 0);
                if (!serverTs) return;

                var localTs = Number(localStorage.getItem("ts_app_refresh_ts") || 0);
                if (!localTs) {
                    localStorage.setItem("ts_app_refresh_ts", String(serverTs));
                    return;
                }

                if (serverTs > localTs) {
                    localStorage.setItem("ts_app_refresh_ts", String(serverTs));
                    try {
                        if ("serviceWorker" in navigator) {
                            var regs = await navigator.serviceWorker.getRegistrations();
                            for (var i = 0; i < regs.length; i++) await regs[i].unregister();
                        }
                        if ("caches" in window) {
                            var keys = await caches.keys();
                            for (var j = 0; j < keys.length; j++) await caches.delete(keys[j]);
                        }
                    } catch (err) {}
                    window.location.replace(window.location.origin + window.location.pathname + "?v=" + serverTs);
                }
            });
        }, 1200);
    }

    window.addEventListener("load", initRemoteForceRefresh);
})();