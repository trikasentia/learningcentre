/* =========================================================================
   TRIKA SENTIA — PANEL MANAGER (DASHBOARD, DOCUMENT CENTER, EVALUASI,
   MASTER PROGRAM, WI-FI + GPS RADIUS 100M, JAM PULANG STAF, & BACKUP JSON)
   ========================================================================= */

(function() {
    var _docSubTab = "modul";
    var _setSubTab = "program";
    var RESET_TOKEN_KEY = "trika_sentia_pending_reset_v1";
    var RESET_TARGET_EMAIL = "trikasentiaeducation@gmail.com";

    function getAllowedSettingsTabs(user) {
        if (!user) return [];
        if (user.role === "manager") return ["program", "konten", "profil", "wa-template", "wifi", "akun", "simulasi", "audit", "backup"];
        if (user.role === "admin") return ["program", "konten", "profil", "wa-template", "wifi", "audit", "backup"];
        if (user.role === "fulltimer") return ["konten", "profil"];
        return [];
    }

    function getPendingResetRecord() {
        try {
            var raw = localStorage.getItem(RESET_TOKEN_KEY);
            if (!raw) return null;
            var obj = JSON.parse(raw);
            if (!obj || !obj.token) return null;
            if (obj.expiresAt && Date.now() > Number(obj.expiresAt)) {
                localStorage.removeItem(RESET_TOKEN_KEY);
                return null;
            }
            return obj;
        } catch (e) {
            return null;
        }
    }
    var _modulFilterProg = "ALL";
    var _modulSearch = "";
    var _raporFilterProg = "ALL";
    var _raporFilterSesi = "ALL";
    var _tutorSiswaSearch = "";
    var _tutorSiswaProg = "ALL";
    var _tutorSiswaSesi = "ALL";
    var _lastDocRole = "";

    // IndexedDB sementara untuk menyimpan file PDF Modul Pembelajaran berukuran besar di lokal
    // (Saat integrasi Cloudinary diaktifkan nanti, cukup arahkan upload ke Cloudinary URL)
    function openModulIdb() {
        return new Promise(function(resolve, reject) {
            var req = indexedDB.open("TrikaSentiaModulDB", 1);
            req.onupgradeneeded = function(e) {
                var db = e.target.result;
                if (!db.objectStoreNames.contains("pdfFiles")) {
                    db.createObjectStore("pdfFiles", { keyPath: "id" });
                }
            };
            req.onsuccess = function(e) { resolve(e.target.result); };
            req.onerror = function(e) { reject(e); };
        });
    }

    async function saveModulPdfLocal(id, blobFile) {
        var db = await openModulIdb();
        return new Promise(function(resolve, reject) {
            var tx = db.transaction("pdfFiles", "readwrite");
            tx.objectStore("pdfFiles").put({ id: id, blob: blobFile });
            tx.oncomplete = function() { resolve(true); };
            tx.onerror = function(e) { reject(e); };
        });
    }

    async function loadModulPdfLocal(id) {
        var db = await openModulIdb();
        return new Promise(function(resolve) {
            var tx = db.transaction("pdfFiles", "readonly");
            var req = tx.objectStore("pdfFiles").get(id);
            req.onsuccess = function(e) { resolve(e.target.result ? e.target.result.blob : null); };
            req.onerror = function() { resolve(null); };
        });
    }

    async function deleteModulPdfLocal(id) {
        try {
            var db = await openModulIdb();
            var tx = db.transaction("pdfFiles", "readwrite");
            tx.objectStore("pdfFiles").delete(id);
        } catch (e) {}
    }

    function rerenderDoc() {
        var cont = document.getElementById("portal-main-content");
        if (cont) window.renderTabDokumenEval(cont);
    }

    function rerenderTimEval() {
        var cont = document.getElementById("portal-main-content");
        if (cont && typeof window.renderTabAdminOps === "function") {
            window.renderTabAdminOps(cont);
        }
    }

    function rerenderSet() {
        var cont = document.getElementById("portal-main-content");
        if (cont) window.renderTabPengaturanManager(cont);
    }

    window.tsManager = {
        setDocSubTab: function(t) { _docSubTab = t; rerenderDoc(); },
        setSettingsSubTab: function(t) {
            var allowed = getAllowedSettingsTabs(window.tsAuth.getUser());
            if (allowed.indexOf(t) === -1) {
                _setSubTab = allowed[0] || "konten";
                rerenderSet();
                return;
            }
            _setSubTab = t;
            rerenderSet();
        },

        // === 1. DOCUMENT CENTER ===
        openFormDokumen: function() {
            var html =
                '<form onsubmit="window.tsManager.saveDokumen(event)">' +
                    '<div class="ts-form-group"><label class="ts-label">Kategori *</label><select id="f-doc-kat" class="ts-select"><option value="SOP">📋 SOP Internal</option><option value="Surat Resmi">📄 Surat Resmi</option><option value="Dokumen Internal">📁 Dokumen Lainnya</option></select></div>' +
                    '<div class="ts-form-group"><label class="ts-label">Judul Dokumen *</label><input type="text" id="f-doc-judul" class="ts-input" required></div>' +
                    '<div class="ts-form-group"><label class="ts-label">Upload File (Otomatis ke GDrive) *</label><input type="file" id="f-doc-file" class="ts-input" accept=".pdf,.doc,.docx,.xls,.xlsx,image/*" required></div>' +
                    '<div class="ts-form-group"><label class="ts-label">Keterangan</label><textarea id="f-doc-cat" class="ts-textarea" rows="2"></textarea></div>' +
                    '<div id="f-doc-status" class="ts-text-muted" style="font-size:12px; margin-bottom:12px;"></div>' +
                    '<div style="display:flex; justify-content:flex-end; gap:8px;"><button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsApp.closeModal(\'modal-ts-dynamic\')">Batal</button><button type="submit" id="f-doc-btn" class="ts-btn ts-btn-primary ts-btn-sm">📤 Upload &amp; Simpan</button></div>' +
                '</form>';
            window.tsApp.openDynamicModal("📂 Tambah Dokumen Resmi Bimbel", html, 520);
        },

        saveDokumen: function(e) {
            e.preventDefault();
            var file = document.getElementById("f-doc-file").files[0];
            if (!file) return;

            var btn = document.getElementById("f-doc-btn");
            var stat = document.getElementById("f-doc-status");
            btn.disabled = true;
            stat.innerHTML = "⏳ Mengunggah dokumen ke Google Drive...";

            var reader = new FileReader();
            reader.onload = async function(ev) {
                try {
                    var driveUrl = await window.tsApp.uploadToGDrive(ev.target.result, file.type, file.name, "DOKUMEN");
                    var docs = window.tsDB.get("documents") || [];
                    docs.unshift({ 
                        id: "doc_" + Date.now(), 
                        kategori: document.getElementById("f-doc-kat").value, 
                        judul: document.getElementById("f-doc-judul").value.trim(), 
                        link: driveUrl, 
                        catatan: document.getElementById("f-doc-cat").value.trim(), 
                        updatedAt: window.tsApp.getTodayISO() 
                    });
                    window.tsDB.set("documents", docs);
                    window.tsApp.closeModal("modal-ts-dynamic");
                    window.tsApp.toast("Dokumen resmi tersimpan ke Google Drive!", "success");
                    rerenderDoc();
                } catch(err) {
                    stat.innerHTML = "❌ " + err.message;
                    btn.disabled = false;
                }
            };
            reader.readAsDataURL(file);
        },

        deleteDokumen: function(docId) {
            window.tsApp.dialog("confirm", "Hapus Dokumen", "Hapus dokumen ini?", "", function(ok) {
                if (!ok) return;
                window.tsDB.set("documents", (window.tsDB.get("documents") || []).filter(function(d) { return d.id !== docId; }));
                rerenderDoc();
            });
        },

        // === 2. EVALUASI KINERJA ===
        openFormEvaluasi: function() {
            var users = window.tsDB.get("users") || {};
            var esc = window.tsApp.escapeHtml;
            var staffOpts = Object.keys(users).filter(function(k) { return users[k].role !== "manager"; }).map(function(k) {
                return '<option value="' + esc(k) + '">' + esc(users[k].nama) + ' (' + esc(users[k].role.toUpperCase()) + ')</option>';
            }).join("");

            var html =
                '<form onsubmit="window.tsManager.saveEvaluasi(event)">' +
                    '<div class="portal-form-grid">' +
                        '<div class="ts-form-group"><label class="ts-label">Pilih Staf / Tutor *</label><select id="f-ev-target" class="ts-select" required>' + staffOpts + '</select></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Periode *</label><input type="month" id="f-ev-periode" class="ts-input" value="' + window.tsApp.getMonthKey() + '" required></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Kedisiplinan (1-5)</label><input type="number" id="f-ev-dis" class="ts-input" min="1" max="5" value="5" required></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Kualitas Kerja (1-5)</label><input type="number" id="f-ev-kin" class="ts-input" min="1" max="5" value="5" required></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Komunikasi (1-5)</label><input type="number" id="f-ev-kom" class="ts-input" min="1" max="5" value="5" required></div>' +
                        '<div class="ts-form-group full-span"><label class="ts-label">Catatan Manager *</label><textarea id="f-ev-cat" class="ts-textarea" rows="3" required></textarea></div>' +
                    '</div>' +
                    '<div style="display:flex; justify-content:flex-end; gap:8px;"><button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsApp.closeModal(\'modal-ts-dynamic\')">Batal</button><button type="submit" class="ts-btn ts-btn-primary ts-btn-sm">💾 Simpan</button></div>' +
                '</form>';
            window.tsApp.openDynamicModal("⭐ Buat Evaluasi Kinerja", html, 580);
        },

        saveEvaluasi: function(e) {
            e.preventDefault();
            var users = window.tsDB.get("users") || {};
            var tKey = document.getElementById("f-ev-target").value;
            var tObj = users[tKey] || { nama: tKey, role: "staff" };
            var s1 = Math.min(5, Math.max(1, parseInt(document.getElementById("f-ev-dis").value, 10) || 5));
            var s2 = Math.min(5, Math.max(1, parseInt(document.getElementById("f-ev-kin").value, 10) || 5));
            var s3 = Math.min(5, Math.max(1, parseInt(document.getElementById("f-ev-kom").value, 10) || 5));
            var list = window.tsDB.get("evaluations") || [];
            list.unshift({
                id: "ev_" + Date.now(), date: window.tsApp.getTodayISO(), periode: document.getElementById("f-ev-periode").value,
                targetUsername: tKey, targetNama: tObj.nama, targetRole: tObj.role,
                skorDisiplin: s1, skorKinerja: s2, skorKomunikasi: s3, rataSkor: ((s1 + s2 + s3) / 3).toFixed(1),
                catatan: document.getElementById("f-ev-cat").value.trim(), evaluator: (window.tsAuth.getUser() || {}).nama || "Manager"
            });
            window.tsDB.set("evaluations", list);
            window.tsApp.closeModal("modal-ts-dynamic");
            window.tsApp.toast("Evaluasi tersimpan.", "success");
            rerenderTimEval();
        },

        deleteEvaluasi: function(evId) {
            window.tsApp.dialog("confirm", "Hapus Evaluasi", "Hapus evaluasi ini?", "", function(ok) {
                if (!ok) return;
                window.tsDB.set("evaluations", (window.tsDB.get("evaluations") || []).filter(function(x) { return x.id !== evId; }));
                rerenderTimEval();
            });
        },

        // === 3. KURASI GALERI ===
        toggleGalleryApprove: function(galId) {
            var gal = window.tsDB.get("gallery") || [];
            var item = gal.find(function(g) { return g.id === galId; });
            if (!item) return;
            item.approved = !item.approved;
            window.tsDB.set("gallery", gal);
            rerenderTimEval();
        },

        deleteGalleryItem: function(galId) {
            window.tsApp.dialog("confirm", "Hapus Dokumentasi", "Hapus file dokumentasi ini?", "", function(ok) {
                if (!ok) return;
                var user = window.tsAuth.getUser();
                var canSeeAll = user && (user.role === "manager" || user.role === "admin");
                window.tsDB.set("gallery", (window.tsDB.get("gallery") || []).filter(function(g) {
                    if (g.id !== galId) return true;
                    if (canSeeAll || (user && g.uploadedByUsername === user.username)) return false;
                    return true;
                }));
                var host = document.getElementById("ts-room-dok-modal-host");
                if (host) host.innerHTML = window.tsManager.buildGaleriPanelHtml();
                else rerenderTimEval();
            });
        },

        // === 4. MASTER PROGRAM ===
        openFormProgram: function(progId) {
            var progs = window.tsDB.get("programs") || [];
            var p = progId ? progs.find(function(x) { return x.id === progId; }) : null;
            var esc = window.tsApp.escapeHtml;
            var html =
                '<form onsubmit="window.tsManager.saveProgram(event, \'' + esc(p ? p.id : "") + '\')">' +
                    '<div class="portal-form-grid">' +
                        '<div class="ts-form-group"><label class="ts-label">Nama Program *</label><input type="text" id="f-pr-nama" class="ts-input" value="' + esc(p ? p.nama : "") + '" required></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Jenjang *</label><input type="text" id="f-pr-jenjang" class="ts-input" value="' + esc(p ? p.jenjang : "") + '" required></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Jenis Kelas *</label><input type="text" id="f-pr-jenis" class="ts-input" value="' + esc(p ? p.jenisKelas : "Reguler") + '" required></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Warna</label><select id="f-pr-warna" class="ts-select"><option value="coral"' + (p && p.warnaTag === "coral" ? " selected" : "") + '>Coral</option><option value="orange"' + (!p || p.warnaTag === "orange" ? " selected" : "") + '>Oranye</option><option value="teal"' + (p && p.warnaTag === "teal" ? " selected" : "") + '>Hijau Sage</option><option value="brown"' + (p && p.warnaTag === "brown" ? " selected" : "") + '>Cokelat</option></select></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Pertemuan / Bln *</label><input type="number" id="f-pr-pert" class="ts-input" min="1" value="' + (p ? p.jumlahPertemuan : 12) + '" required></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Durasi (Menit) *</label><input type="number" id="f-pr-dur" class="ts-input" min="30" value="' + (p ? p.durasiMenit : 90) + '" required></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Biaya / Sesi (Rp) *</label><input type="number" id="f-pr-bpert" class="ts-input" min="0" value="' + (p ? p.biayaPerPertemuan : 20000) + '" required></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Biaya Normal / Bln (Rp) *</label><input type="number" id="f-pr-bbulan" class="ts-input" min="0" value="' + (p ? p.biayaPerBulan : 200000) + '" required></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Biaya Promo (0 = non-promo)</label><input type="number" id="f-pr-bpromo" class="ts-input" min="0" value="' + (p ? (p.biayaPromo || 0) : 0) + '"></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Max Siswa / Kelas *</label><input type="number" id="f-pr-max" class="ts-input" min="1" value="' + (p ? p.maxSiswaPerKelas : 10) + '" required></div>' +
                        '<div class="ts-form-group full-span"><label class="ts-label">Deskripsi *</label><textarea id="f-pr-desc" class="ts-textarea" rows="2" required>' + esc(p ? p.deskripsi : "") + '</textarea></div>' +
                    '</div>' +
                    '<div style="display:flex; justify-content:flex-end; gap:8px;"><button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsApp.closeModal(\'modal-ts-dynamic\')">Batal</button><button type="submit" class="ts-btn ts-btn-primary ts-btn-sm">💾 Simpan</button></div>' +
                '</form>';
            window.tsApp.openDynamicModal(p ? "✏️ Edit Program" : "➕ Tambah Program", html, 640);
        },

        saveProgram: function(e, existingId) {
            e.preventDefault();
            var progs = window.tsDB.get("programs") || [];
            var payload = {
                id: existingId || ("prog_" + Date.now()),
                nama: document.getElementById("f-pr-nama").value.trim(),
                jenjang: document.getElementById("f-pr-jenjang").value.trim(),
                jenisKelas: document.getElementById("f-pr-jenis").value.trim(),
                warnaTag: document.getElementById("f-pr-warna").value,
                jumlahPertemuan: parseInt(document.getElementById("f-pr-pert").value, 10) || 12,
                durasiMenit: parseInt(document.getElementById("f-pr-dur").value, 10) || 60,
                biayaPerPertemuan: parseInt(document.getElementById("f-pr-bpert").value, 10) || 0,
                biayaPerBulan: parseInt(document.getElementById("f-pr-bbulan").value, 10) || 0,
                biayaPromo: parseInt(document.getElementById("f-pr-bpromo").value, 10) || 0,
                maxSiswaPerKelas: parseInt(document.getElementById("f-pr-max").value, 10) || 10,
                deskripsi: document.getElementById("f-pr-desc").value.trim(), foto: ""
            };
            if (existingId) {
                var idx = progs.findIndex(function(x) { return x.id === existingId; });
                if (idx !== -1) progs[idx] = payload;
            } else progs.push(payload);
            window.tsDB.set("programs", progs);
            window.tsApp.closeModal("modal-ts-dynamic");
            window.tsApp.toast("Program diperbarui!", "success");
            rerenderSet();
        },

        // === 5. PENGATURAN WI-FI, GPS RADIUS 100M, & PROFIL ===
        saveGpsConfig: function(e) {
            e.preventDefault();
            var cfg = window.tsDB.get("config");
            cfg.gps = {
                enabled: document.getElementById("cfg-gps-enabled").checked,
                lat: parseFloat(document.getElementById("cfg-gps-lat").value) || 0,
                lng: parseFloat(document.getElementById("cfg-gps-lng").value) || 0,
                radiusMeters: Math.max(20, parseInt(document.getElementById("cfg-gps-radius").value, 10) || 100)
            };
            window.tsDB.set("config", cfg);
            window.tsApp.toast("Koordinat GPS & radius " + cfg.gps.radiusMeters + "m disimpan!", "success");
            window.tsApp.refreshNetworkStatusUI();
            rerenderSet();
        },

        captureCurrentGpsLocation: async function() {
            window.tsApp.toast("Mengambil titik koordinat GPS lokasi saat ini...", "");
            try {
                var pos = await window.tsNetwork.getCurrentPositionPromise();
                document.getElementById("cfg-gps-lat").value = pos.lat.toFixed(6);
                document.getElementById("cfg-gps-lng").value = pos.lng.toFixed(6);
                window.tsApp.toast("Koordinat terisi (" + pos.lat.toFixed(5) + ", " + pos.lng.toFixed(5) + "). Klik Simpan GPS!", "success");
            } catch (err) {
                window.tsApp.dialog("alert", "📍 Gagal Mengambil Lokasi", err.message, "");
            }
        },

        saveWifiConfig: function(e) {
            e.preventDefault();
            if (!window.tsAuth.hasRole(["manager", "admin"])) return;
            var cfg = window.tsDB.get("config");
            cfg.network = cfg.network || { strictWifiForAttendance: false, wifiWhitelistIps: [], emergencyMode: {} };
            cfg.network.strictWifiForAttendance = document.getElementById("cfg-strict-wifi").checked;
            window.tsDB.set("config", cfg);
            window.tsApp.toast("Pengaturan kunci Wi-Fi Trika disimpan.", "success");
            window.tsApp.refreshNetworkStatusUI();
            rerenderSet();
        },

        saveProfileConfig: function(e) {
            e.preventDefault();
            if (!window.tsAuth.hasRole(["manager", "admin", "fulltimer"])) return;
            var cfg = window.tsDB.get("config");
            cfg.tagline = document.getElementById("cfg-tagline").value.trim() || cfg.tagline;
            cfg.promoBanner = document.getElementById("cfg-promo").value.trim();
            cfg.address = document.getElementById("cfg-address").value.trim();
            cfg.whatsappDisplay = document.getElementById("cfg-wa-disp").value.trim();
            cfg.whatsappNumber = document.getElementById("cfg-wa-num").value.replace(/[^0-9]/g, "");
            var igEl = document.getElementById("cfg-ig");
            var emEl = document.getElementById("cfg-email");
            var alphaEl = document.getElementById("cfg-alpha");
            if (igEl) cfg.instagram = igEl.value.trim();
            if (emEl) cfg.email = emEl.value.trim();
            if (alphaEl) cfg.alphaThreshold = Math.max(1, parseInt(alphaEl.value, 10) || 5);
            window.tsDB.set("config", cfg);
            window.tsDB.logAudit("Ubah Profil Bimbel", "Profil & kontak Trika Sentia diperbarui.");
            window.tsApp.toast("Profil bimbel berhasil disimpan & tersinkron ke Web Publik!", "success");
            window.tsApp.updateAlertBadge();
            rerenderSet();
        },

        saveWaTemplates: function(e) {
            e.preventDefault();
            var cfg = window.tsDB.get("config");
            cfg.waTemplates = {
                late: document.getElementById("cfg-wa-late").value.trim(),
                alpha: document.getElementById("cfg-wa-alpha").value.trim(),
                sppReminder: document.getElementById("cfg-wa-spp").value.trim()
            };
            window.tsDB.set("config", cfg);
            window.tsApp.toast("Template pesan WA berhasil disimpan.", "success");
            rerenderSet();
        },

        registerWifiIpNow: async function() {
            var res = await window.tsNetwork.registerCurrentIpAsTrikaWifi();
            if (!res.ok) { window.tsApp.toast(res.message, "error"); return; }
            window.tsApp.toast("IP " + res.ip + " terdaftar sebagai Wi-Fi Trika!", "success");
            window.tsApp.refreshNetworkStatusUI();
            rerenderSet();
        },

        removeWifiIp: function(ipStr) {
            var cfg = window.tsDB.get("config");
            if (cfg.network && Array.isArray(cfg.network.wifiWhitelistIps)) {
                cfg.network.wifiWhitelistIps = cfg.network.wifiWhitelistIps.filter(function(x) { return x !== ipStr; });
                window.tsDB.set("config", cfg);
                window.tsApp.refreshNetworkStatusUI();
                rerenderSet();
            }
        },

        // === 6. AKUN TIM & JAM PULANG SPESIFIK (ADMIN / FULL TIMER) ===
        updateCheckoutTime: function(uKey, newTime) {
            var users = window.tsDB.get("users") || {};
            if (!users[uKey] || !newTime) return;
            users[uKey].checkoutTime = newTime;
            window.tsDB.set("users", users);
            window.tsApp.toast("Jam pulang " + users[uKey].nama + " diatur ke " + newTime + " WIB.", "success");
        },

        openFormAkunStaf: function(existingUserKey) {
            var users = window.tsDB.get("users") || {};
            var u = existingUserKey ? users[existingUserKey] : null;
            var esc = window.tsApp.escapeHtml;

            var html =
                '<form onsubmit="window.tsManager.saveAkunStaf(event, \'' + esc(existingUserKey || '') + '\')">' +
                    '<div class="portal-form-grid">' +
                        '<div class="ts-form-group"><label class="ts-label">Nama Lengkap *</label><input type="text" id="f-usr-nama" class="ts-input" value="' + esc(u ? u.nama : '') + '" required></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Peran (Role) *</label><select id="f-usr-role" class="ts-select"><option value="fulltimer"' + (u && u.role === "fulltimer" ? " selected" : "") + '>Full Timer (Tanpa Cetak SPP)</option><option value="admin"' + (u && u.role === "admin" ? " selected" : "") + '>Admin</option><option value="tutor"' + (u && u.role === "tutor" ? " selected" : "") + '>Tutor</option><option value="manager"' + (u && u.role === "manager" ? " selected" : "") + '>Manager</option></select></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Username *</label><input type="text" id="f-usr-user" class="ts-input" value="' + esc(u ? u.username : '') + '" required ' + (u ? 'readonly style="background:#f5f0ea;"' : '') + '></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Password Login *</label><input type="text" id="f-usr-pass" class="ts-input" value="' + esc(u ? u.password : 'trika123') + '" required></div>' +
                    '</div>' +
                    '<div style="display:flex; justify-content:flex-end; gap:8px; margin-top:14px;"><button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsApp.closeModal(\'modal-ts-dynamic\')">Batal</button><button type="submit" class="ts-btn ts-btn-primary ts-btn-sm">💾 ' + (u ? 'Simpan Perubahan' : 'Buat Akun') + '</button></div>' +
                '</form>';
            window.tsApp.openDynamicModal(u ? "✏️ Edit Akun Tim & Sandi" : "🔑 Tambah Akun Tim Trika", html, 560);
        },

        saveAkunStaf: function(e, existingUserKey) {
            e.preventDefault();
            var users = window.tsDB.get("users") || {};
            var uKey = document.getElementById("f-usr-user").value.trim().toLowerCase().replace(/[^a-z0-9_]/g, "");
            
            if (!uKey || (!existingUserKey && users[uKey])) { 
                window.tsApp.toast("Username kosong atau sudah dipakai akun lain.", "error"); return; 
            }
            if (existingUserKey && existingUserKey !== uKey && users[uKey]) {
                window.tsApp.toast("Username baru sudah dipakai akun lain.", "error"); return;
            }

            var roleVal = document.getElementById("f-usr-role").value;
            var fullNama = document.getElementById("f-usr-nama").value.trim();
            var isFixedShift = (roleVal === "admin" || roleVal === "fulltimer");
            
            // Tangkap data lama pakai kunci yang LAMA (sebelum diganti)
            var oldData = existingUserKey ? (users[existingUserKey] || {}) : {};

            // Jika ganti username, hapus object database dengan kunci lama
            if (existingUserKey && existingUserKey !== uKey) {
                delete users[existingUserKey];
            }

            users[uKey] = Object.assign({}, oldData, {
                username: uKey,
                password: document.getElementById("f-usr-pass").value.trim(),
                nama: fullNama,
                role: roleVal,
                canEmergency: false,
                workDays: oldData.workDays && oldData.workDays.length > 0 ? oldData.workDays : (isFixedShift ? ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"] : []),
                workStart: oldData.workStart || (isFixedShift ? "09:00" : ""),
                checkoutTime: oldData.checkoutTime || (isFixedShift || roleVal === "manager" ? "18:00" : ""),
                active: oldData.active !== undefined ? oldData.active : true
            });
            window.tsDB.set("users", users);

            if (roleVal !== "manager") {
                var tutors = window.tsDB.get("tutors") || [];
                var targetKey = existingUserKey || uKey;
                var tIdx = tutors.findIndex(function(t) { return t.username === targetKey; });
                
                if (tIdx === -1) {
                    tutors.push({
                        id: "tut_" + Date.now(),
                        username: uKey,
                        nama: fullNama,
                        role: roleVal,
                        spesialisasi: roleVal === "admin" ? "Administrasi & Pengajar" : (roleVal === "fulltimer" ? "Full Timer & Pengajar" : "Pengajar"),
                        phone: oldData.phone || "",
                        tglMulai: window.tsApp.getTodayISO(),
                        tglOff: "",
                        status: "Aktif"
                    });
                } else {
                    tutors[tIdx].username = uKey;
                    tutors[tIdx].nama = fullNama;
                    tutors[tIdx].role = roleVal;
                }
                window.tsDB.set("tutors", tutors);
            }

            window.tsApp.closeModal("modal-ts-dynamic");
            
            // Jika yang diubah adalah akun yang sedang login, paksa logout agar sesi update
            var currentUser = window.tsAuth.getUser();
            if (currentUser && existingUserKey === currentUser.username && existingUserKey !== uKey) {
                window.tsApp.toast("Username Anda berhasil diubah! Silakan login ulang.", "success");
                setTimeout(function(){ window.tsApp.handleLogout(); }, 1500);
            } else {
                window.tsApp.toast("Data akun tim dan kata sandi berhasil disimpan!", "success");
                rerenderSet();
            }
        },

        toggleUserActive: function(uKey) {
            var me = window.tsAuth.getUser();
            if (me && me.username === uKey) { window.tsApp.toast("Tidak bisa menonaktifkan akun sendiri.", "error"); return; }
            var users = window.tsDB.get("users") || {};
            if (!users[uKey]) return;

            var wasActive = users[uKey].active !== false;
            var commitToggle = function() {
                users[uKey].active = !wasActive;
                window.tsDB.set("users", users);
                var tutors = window.tsDB.get("tutors") || [];
                tutors.forEach(function(t) {
                    if (t.username === uKey) t.status = users[uKey].active ? "Aktif" : "Off";
                });
                window.tsDB.set("tutors", tutors);
                window.tsDB.logAudit(users[uKey].active ? "Aktifkan Akun" : "Nonaktifkan Akun", users[uKey].nama + " (" + uKey + ")");
                window.tsApp.toast("Akun " + users[uKey].nama + (users[uKey].active ? " diaktifkan." : " dinonaktifkan."), "");
                rerenderSet();
            };

            if (wasActive) {
                var assigned = (window.tsDB.get("schedules") || []).filter(function(s) {
                    return window.tsDB.getSlotTutors(s).indexOf(uKey) !== -1;
                });
                if (assigned.length > 0) {
                    var listTxt = assigned.slice(0, 6).map(function(s) {
                        return "• " + s.hari + " " + s.jamMulai + " — " + window.tsDB.getScheduleLabel(s) + " (" + s.ruangan + ")";
                    }).join("\n");
                    window.tsApp.dialog(
                        "confirm",
                        "⚠️ Staf Masih Memiliki Jadwal Aktif!",
                        users[uKey].nama + " masih terdaftar mengajar di " + assigned.length + " sesi jadwal:\n\n" + listTxt + (assigned.length > 6 ? "\n• ..." : "") + "\n\nDisarankan pindahkan jadwal ke tutor lain dulu. Tetap nonaktifkan akun ini?",
                        "",
                        function(ok) { if (ok) commitToggle(); }
                    );
                    return;
                }
            }
            commitToggle();
        },

        // === CMS KONTEN WEB PUBLIK: TESTIMONI & FAQ ===
        openFormTestimoni: function(testiId) {
            var list = window.tsDB.get("testimonials") || [];
            var item = testiId ? list.find(function(x) { return x.id === testiId; }) : null;
            var esc = window.tsApp.escapeHtml;
            var html =
                '<form onsubmit="window.tsManager.saveTestimoni(event, \'' + esc(item ? item.id : "") + '\')">' +
                    '<div class="portal-form-grid">' +
                        '<div class="ts-form-group"><label class="ts-label">Nama Orang Tua / Siswa *</label><input type="text" id="f-tst-nama" class="ts-input" value="' + esc(item ? item.nama : "") + '" required placeholder="Contoh: Ibu Rina"></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Peran / Keterangan *</label><input type="text" id="f-tst-peran" class="ts-input" value="' + esc(item ? item.peran : "") + '" required placeholder="Contoh: Orang Tua Siswa Bimbel SD"></div>' +
                        '<div class="ts-form-group full-span"><label class="ts-label">Rating Bintang (1–5) *</label><select id="f-tst-rating" class="ts-select"><option value="5"' + (!item || Number(item.rating) === 5 ? " selected" : "") + '>★★★★★ (5 Bintang)</option><option value="4"' + (item && Number(item.rating) === 4 ? " selected" : "") + '>★★★★☆ (4 Bintang)</option><option value="3"' + (item && Number(item.rating) === 3 ? " selected" : "") + '>★★★☆☆ (3 Bintang)</option></select></div>' +
                        '<div class="ts-form-group full-span"><label class="ts-label">Isi Testimoni *</label><textarea id="f-tst-isi" class="ts-textarea" rows="3" required placeholder="Tuliskan ulasan orang tua...">' + esc(item ? item.isi : "") + '</textarea></div>' +
                    '</div>' +
                    '<div style="display:flex; justify-content:flex-end; gap:8px;"><button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsApp.closeModal(\'modal-ts-dynamic\')">Batal</button><button type="submit" class="ts-btn ts-btn-primary ts-btn-sm">💾 Simpan Testimoni</button></div>' +
                '</form>';
            window.tsApp.openDynamicModal(item ? "✏️ Edit Testimoni Publik" : "➕ Tambah Testimoni Publik", html, 560);
        },

        saveTestimoni: function(e, existingId) {
            e.preventDefault();
            var list = window.tsDB.get("testimonials") || [];
            var payload = {
                id: existingId || ("testi_" + Date.now()),
                nama: document.getElementById("f-tst-nama").value.trim(),
                peran: document.getElementById("f-tst-peran").value.trim(),
                rating: parseInt(document.getElementById("f-tst-rating").value, 10) || 5,
                isi: document.getElementById("f-tst-isi").value.trim()
            };
            if (existingId) {
                var idx = list.findIndex(function(x) { return x.id === existingId; });
                if (idx !== -1) list[idx] = payload;
            } else list.unshift(payload);
            window.tsDB.set("testimonials", list);
            window.tsApp.closeModal("modal-ts-dynamic");
            window.tsApp.toast("Testimoni tersimpan & tampil di Web Publik!", "success");
            rerenderSet();
        },

        deleteTestimoni: function(testiId) {
            window.tsApp.dialog("confirm", "Hapus Testimoni", "Hapus testimoni ini dari Web Publik?", "", function(ok) {
                if (!ok) return;
                window.tsDB.set("testimonials", (window.tsDB.get("testimonials") || []).filter(function(x) { return x.id !== testiId; }));
                rerenderSet();
            });
        },

        openFormFaq: function(faqIdx) {
            var list = window.tsDB.get("faqs") || [];
            var hasIdx = (faqIdx !== undefined && faqIdx !== null && faqIdx !== "" && list[Number(faqIdx)]);
            var item = hasIdx ? list[Number(faqIdx)] : null;
            var esc = window.tsApp.escapeHtml;
            var html =
                '<form onsubmit="window.tsManager.saveFaq(event, \'' + (hasIdx ? String(faqIdx) : "") + '\')">' +
                    '<div class="ts-form-group"><label class="ts-label">Pertanyaan (FAQ) *</label><input type="text" id="f-faq-q" class="ts-input" value="' + esc(item ? item.q : "") + '" required placeholder="Contoh: Apakah tersedia kelas percobaan (trial)?"></div>' +
                    '<div class="ts-form-group"><label class="ts-label">Jawaban *</label><textarea id="f-faq-a" class="ts-textarea" rows="4" required placeholder="Tuliskan jawaban jelas untuk orang tua...">' + esc(item ? item.a : "") + '</textarea></div>' +
                    '<div style="display:flex; justify-content:flex-end; gap:8px;"><button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsApp.closeModal(\'modal-ts-dynamic\')">Batal</button><button type="submit" class="ts-btn ts-btn-primary ts-btn-sm">💾 Simpan FAQ</button></div>' +
                '</form>';
            window.tsApp.openDynamicModal(item ? "✏️ Edit FAQ Web Publik" : "➕ Tambah FAQ Baru", html, 560);
        },

        saveFaq: function(e, existingIdx) {
            e.preventDefault();
            var list = window.tsDB.get("faqs") || [];
            var payload = {
                q: document.getElementById("f-faq-q").value.trim(),
                a: document.getElementById("f-faq-a").value.trim()
            };
            if (existingIdx !== "" && list[Number(existingIdx)]) list[Number(existingIdx)] = payload;
            else list.push(payload);
            window.tsDB.set("faqs", list);
            window.tsApp.closeModal("modal-ts-dynamic");
            window.tsApp.toast("FAQ tersimpan & tampil di Web Publik!", "success");
            rerenderSet();
        },

        deleteFaq: function(faqIdx) {
            window.tsApp.dialog("confirm", "Hapus FAQ", "Hapus pertanyaan FAQ ini dari Web Publik?", "", function(ok) {
                if (!ok) return;
                var list = window.tsDB.get("faqs") || [];
                list.splice(Number(faqIdx), 1);
                window.tsDB.set("faqs", list);
                rerenderSet();
            });
        },

        clearAuditLogs: function() {
            window.tsApp.dialog("confirm", "Bersihkan Audit Log?", "Hapus seluruh riwayat Audit Log aktivitas sistem?", "", function(ok) {
                if (!ok) return;
                window.tsDB.set("auditLogs", []);
                window.tsApp.toast("Audit Log dibersihkan.", "");
                rerenderSet();
            });
        },

        // === 7. BACKUP & RESTORE JSON ===
        downloadBackupJson: function() {
            var blob = new Blob([JSON.stringify(window.tsDB.getAll(), null, 2)], { type: "application/json;charset=utf-8;" });
            var url = URL.createObjectURL(blob);
            var a = document.createElement("a");
            a.href = url; a.download = "Backup_TrikaSentia_" + window.tsApp.getTodayISO() + ".json";
            document.body.appendChild(a); a.click(); document.body.removeChild(a);
            setTimeout(function() { URL.revokeObjectURL(url); }, 1500);
            window.tsApp.toast("Backup JSON berhasil diunduh!", "success");
        },

        restoreBackupJson: function(inputEl) {
            var file = inputEl.files && inputEl.files[0]; inputEl.value = "";
            if (!file) return;
            var reader = new FileReader();
            reader.onload = function(e) {
                try {
                    var parsed = JSON.parse(e.target.result);
                    window.tsApp.dialog("confirm", "Pulihkan Backup?", "Ganti seluruh data saat ini dengan file \"" + file.name + "\"?", "", function(ok) {
                        if (!ok) return;
                        window.tsDB.importAll(parsed);
                        window.tsApp.toast("Data berhasil dipulihkan!", "success");
                        window.tsApp.renderPortalShell();
                    });
                } catch (err) { window.tsApp.toast("File backup tidak valid.", "error"); }
            };
            reader.readAsText(file);
        },

        saveResetWebhookConfig: function(e) {
            e.preventDefault();
            if (!window.tsAuth.hasRole(["manager", "admin"])) return;
            var cfg = window.tsDB.get("config") || {};
            cfg.resetEmailWebhookUrl = ((document.getElementById("cfg-reset-webhook") || {}).value || "").trim();
            cfg.resetVerifyEmail = RESET_TARGET_EMAIL;
            window.tsDB.set("config", cfg);
            window.tsApp.toast("URL pengiriman email otomatis diperbarui.", "success");
            rerenderSet();
        },

        resetSeedData: function() {
            if (!window.tsAuth.hasRole(["manager", "admin"])) {
                window.tsApp.toast("Hanya Manager atau Admin yang dapat meminta reset data.", "error");
                return;
            }
            var self = this;
            window.tsApp.dialog(
                "prompt",
                "🔐 Minta Link Verifikasi Reset",
                "Sebelum reset dapat dilakukan, sistem akan membuat link verifikasi khusus untuk dikirim ke:\n" + RESET_TARGET_EMAIL + "\n\nKetik RESET untuk membuat & mengirim link verifikasi:",
                "",
                function(ans) {
                    if (String(ans || "").trim().toUpperCase() !== "RESET") return;
                    self.issueResetVerificationLink();
                }
            );
        },

        issueResetVerificationLink: async function() {
            var user = window.tsAuth.getUser();
            var cfg = window.tsDB.get("config") || {};
            var targetEmail = cfg.resetVerifyEmail || RESET_TARGET_EMAIL;
            var token = "rst_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 10);
            var expiresAt = Date.now() + (15 * 60 * 1000);
            var verifyUrl = window.location.origin + window.location.pathname + "#confirm-reset=" + encodeURIComponent(token);

            var payload = {
                token: token,
                email: targetEmail,
                verifyUrl: verifyUrl,
                requestedBy: user ? user.nama : "Staf",
                createdAt: Date.now(),
                expiresAt: expiresAt
            };
            localStorage.setItem(RESET_TOKEN_KEY, JSON.stringify(payload));
            window.tsDB.logAudit("Minta Verifikasi Reset", "Link verifikasi reset dibuat untuk " + targetEmail + " oleh " + payload.requestedBy);

            var emailSubject = "[Trika Sentia] Link Verifikasi Reset Data Sistem";
            var emailBody =
                "Halo Trika Sentia Education,\n\n" +
                "Ada permintaan RESET DATA sistem Trika Sentia oleh: " + payload.requestedBy + ".\n" +
                "Klik link verifikasi berikut (berlaku 15 menit) untuk membuka kunci dan mengonfirmasi reset data:\n\n" +
                verifyUrl + "\n\n" +
                "Jika Anda tidak meminta reset ini, abaikan email ini dan data akan tetap aman.";

            var autoSent = false;
            var webhookUrl = String(cfg.resetEmailWebhookUrl || "").trim();
            if (webhookUrl) {
                try {
                    await fetch(webhookUrl, {
                        method: "POST",
                        mode: "no-cors",
                        headers: { "Content-Type": "text/plain" },
                        body: JSON.stringify({
                            to: targetEmail,
                            subject: emailSubject,
                            body: emailBody,
                            verifyUrl: verifyUrl,
                            requestedBy: payload.requestedBy
                        })
                    });
                    autoSent = true;
                } catch (err) {
                    console.warn("Webhook email gagal, fallback ke Gmail Compose:", err);
                }
            }

            var gmailComposeUrl = "https://mail.google.com/mail/?view=cm&fs=1&to=" + encodeURIComponent(targetEmail) +
                "&su=" + encodeURIComponent(emailSubject) +
                "&body=" + encodeURIComponent(emailBody);

            var esc = window.tsApp.escapeHtml;
            var statusBanner = autoSent
                ? '<div style="background:var(--ts-teal-soft); border:1px solid #9EE0CB; color:#0E5A45; border-radius:12px; padding:12px; font-size:12.5px; margin-bottom:12px;">✅ <b>Link verifikasi otomatis dikirim ke ' + esc(targetEmail) + '!</b><br>Buka kotak masuk Gmail tersebut lalu klik link verifikasi di dalamnya untuk melanjutkan reset.</div>'
                : '<div style="background:#FFF7EA; border:1px solid #F9CEA0; color:#8A4300; border-radius:12px; padding:12px; font-size:12.5px; margin-bottom:12px;">🔒 <b>Reset Terkunci Hingga Link Diklik!</b><br>Webhook email otomatis belum dipasang di mode lokal. Klik tombol <b>Buka Gmail</b> di bawah untuk mengirim link verifikasi ke <b>' + esc(targetEmail) + '</b>, lalu klik link dari email tersebut.</div>';

            var modalHtml =
                statusBanner +
                '<div style="background:var(--ts-cream); border:1px solid var(--ts-border); border-radius:12px; padding:11px 13px; margin-bottom:12px; font-size:12px;">' +
                    '<div><b>Email Tujuan:</b> ' + esc(targetEmail) + '</div>' +
                    '<div><b>Berlaku Selama:</b> 15 menit sejak dibuat</div>' +
                    '<div style="margin-top:6px;"><b>Link Verifikasi:</b></div>' +
                    '<input type="text" id="ts-reset-link-copy" class="ts-input" style="font-size:11.5px; margin-top:4px; background:#fff;" value="' + esc(verifyUrl) + '" readonly>' +
                '</div>' +
                '<div style="display:flex; flex-direction:column; gap:8px;">' +
                    '<a href="' + esc(gmailComposeUrl) + '" target="_blank" rel="noopener" class="ts-btn ts-btn-primary ts-w-full">📧 Kirim Link Verifikasi ke ' + esc(targetEmail) + ' (Gmail)</a>' +
                    '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm ts-w-full" onclick="window.tsManager.copyResetVerifyLink()">📋 Salin Link Verifikasi</button>' +
                    '<button type="button" class="ts-btn ts-btn-danger ts-btn-sm ts-w-full" onclick="window.tsManager.cancelPendingReset()">✕ Batalkan Permintaan Reset</button>' +
                '</div>';

            window.tsApp.openDynamicModal("📧 Verifikasi Reset via Gmail", modalHtml, 540);
            rerenderSet();
        },

        copyResetVerifyLink: function() {
            var inp = document.getElementById("ts-reset-link-copy");
            if (!inp) return;
            inp.select();
            try {
                navigator.clipboard.writeText(inp.value);
            } catch (e) {
                document.execCommand("copy");
            }
            window.tsApp.toast("Link verifikasi disalin ke clipboard.", "success");
        },

        cancelPendingReset: function() {
            localStorage.removeItem(RESET_TOKEN_KEY);
            if (String(window.location.hash || "").indexOf("#confirm-reset=") === 0) {
                history.replaceState(null, "", window.location.pathname + window.location.search);
            }
            window.tsApp.closeModal("modal-ts-dynamic");
            window.tsApp.toast("Permintaan reset dibatalkan. Data tetap aman.", "");
            rerenderSet();
        },

        handleResetVerificationHash: function(token) {
            var pending = getPendingResetRecord();
            var clearHash = function() {
                history.replaceState(null, "", window.location.pathname + window.location.search);
            };

            if (!pending || pending.token !== token) {
                clearHash();
                window.tsApp.dialog("alert", "⛔ Link Verifikasi Tidak Valid / Kedaluwarsa", "Link verifikasi reset tidak cocok atau sudah melewati batas 15 menit. Silakan minta link baru dari menu Pengaturan ➔ Backup & Restore.", "");
                return;
            }

            if (!window.tsAuth.isLoggedIn()) {
                window.tsApp.toast("Silakan login sebagai Manager/Admin terlebih dahulu untuk menyelesaikan verifikasi reset.", "");
                window.tsApp.openModal("modal-login-staf");
                return;
            }

            if (!window.tsAuth.hasRole(["manager", "admin"])) {
                clearHash();
                window.tsApp.dialog("alert", "⛔ Akses Ditolak", "Hanya akun Manager atau Admin yang dapat mengeksekusi reset data.", "");
                return;
            }

            var esc = window.tsApp.escapeHtml;
            var sisaMnt = Math.max(1, Math.round((pending.expiresAt - Date.now()) / 60000));
            var bodyHtml =
                '<div class="ts-text-center" style="padding:6px 4px;">' +
                    '<div style="font-size:44px; margin-bottom:6px;">✅🔓</div>' +
                    '<h3 style="margin:0 0 6px; color:#B83227;">Link Verifikasi Reset Terkonfirmasi!</h3>' +
                    '<p class="ts-text-muted" style="margin:0 0 12px;">Verifikasi dari email <b>' + esc(pending.email) + '</b> valid (sisa waktu ' + sisaMnt + ' menit). Tekan tombol merah di bawah jika Anda benar-benar ingin mereset seluruh data lokal ke awal.</p>' +
                    '<div style="display:flex; flex-direction:column; gap:8px;">' +
                        '<button type="button" class="ts-btn ts-btn-danger ts-w-full" onclick="window.tsManager.executeVerifiedReset(\'' + esc(token) + '\')">⚠️ Eksekusi Reset Data Sekarang</button>' +
                        '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm ts-w-full" onclick="window.tsManager.cancelPendingReset()">Batal &amp; Pertahankan Data</button>' +
                    '</div>' +
                '</div>';

            window.tsApp.openDynamicModal("🔓 Konfirmasi Akhir Reset Data", bodyHtml, 480);
        },

        executeVerifiedReset: function(token) {
            var pending = getPendingResetRecord();
            if (!pending || pending.token !== token) {
                window.tsApp.toast("Token verifikasi sudah kedaluwarsa.", "error");
                return;
            }
            localStorage.removeItem(RESET_TOKEN_KEY);
            history.replaceState(null, "", window.location.pathname + window.location.search);
            window.tsDB.resetDefault();
            window.tsApp.closeModal("modal-ts-dynamic");
            window.tsApp.toast("Verifikasi berhasil — seluruh data lokal telah direset ke awal.", "success");
            window.tsApp.renderPortalShell();
        }
    };

    // (Dashboard terpadu dikelola oleh app-core.js)

    // === HELPER KHUSUS ROOM "TIM & EVALUASI" MANAGER ===
    window.tsManager.buildEvaluasiPanelHtml = function() {
        var esc = window.tsApp.escapeHtml;
        var evals = window.tsDB.get("evaluations") || [];
        var evCards = evals.map(function(ev) {
            return '<div class="ts-card" style="margin-bottom:12px;">' +
                '<div style="display:flex; justify-content:space-between; gap:8px; flex-wrap:wrap; margin-bottom:8px;">' +
                    '<div><span class="ts-badge ts-badge-brown">' + esc(ev.periode) + '</span> <span class="ts-badge ts-badge-orange">' + esc(ev.targetNama) + ' (' + esc(ev.targetRole) + ')</span></div>' +
                    '<div><span class="ts-badge ts-badge-green">⭐ ' + esc(ev.rataSkor) + '/5</span> <button type="button" class="ts-btn ts-btn-danger ts-btn-xs" onclick="window.tsManager.deleteEvaluasi(\'' + esc(ev.id) + '\')">🗑️</button></div>' +
                '</div>' +
                '<div style="font-size:12px; color:var(--ts-muted); margin-bottom:6px;">Disiplin: <b>' + ev.skorDisiplin + '/5</b> • Kinerja: <b>' + ev.skorKinerja + '/5</b> • Komunikasi: <b>' + ev.skorKomunikasi + '/5</b></div>' +
                '<div style="background:var(--ts-cream); padding:10px 12px; border-radius:10px; font-size:13px;">' + esc(ev.catatan) + '</div>' +
            '</div>';
        }).join("");

        return '<div class="portal-toolbar"><div><strong>⭐ Evaluasi Kinerja Tim (Khusus Manager)</strong><div class="ts-text-muted" style="font-size:12px;">Catatan penilaian berkala untuk Admin, Full Timer, dan Tutor.</div></div><button type="button" class="ts-btn ts-btn-primary ts-btn-sm" onclick="window.tsManager.openFormEvaluasi()">➕ Buat Evaluasi Baru</button></div>' +
            (evCards || '<div class="portal-empty-box">Belum ada data evaluasi kinerja.</div>');
    };

    var _dokumentasiFilter = "ALL";
    window.tsManager.setDokumentasiFilter = function(val) {
        _dokumentasiFilter = val;
        var host = document.getElementById("ts-room-dok-modal-host");
        if (host) host.innerHTML = window.tsManager.buildGaleriPanelHtml();
        else rerenderTimEval();
    };

    // Buka Room Dokumentasi langsung dari tombol di halaman Sesiku
    window.tsManager.openRoomDokumentasiFromSesiku = function() {
        var html = '<div id="ts-room-dok-modal-host">' + window.tsManager.buildGaleriPanelHtml() + '</div>';
        window.tsApp.openDynamicModal("📸 Room Dokumentasi Kegiatan", html, 920);
    };

    window.tsManager.openUploadDokumentasiModal = function() {
        var html =
            '<form onsubmit="window.tsManager.processUploadDokumentasi(event)">' +
                '<div class="ts-form-group"><label class="ts-label">Kategori Kegiatan *</label><select id="f-dok-kat" class="ts-select"><option value="Kegiatan Belajar">📚 Kegiatan Belajar</option><option value="Acara Bimbel">🎉 Acara Bimbel</option><option value="Lainnya">📌 Lainnya</option></select></div>' +
                '<div class="ts-form-group"><label class="ts-label">Judul / Keterangan *</label><input type="text" id="f-dok-judul" class="ts-input" required placeholder="Contoh: Belajar kelompok mapel IPA"></div>' +
                '<div class="ts-form-group"><label class="ts-label">File Foto / Video (Bisa pilih lebih dari 1 file) *</label><input type="file" id="f-dok-file" accept="image/*,video/*" class="ts-input" required multiple></div>' +
                '<div id="f-dok-status" class="ts-text-muted" style="font-size:12px; margin-bottom:12px;"></div>' +
                '<div style="display:flex; justify-content:flex-end; gap:8px;"><button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsManager.openRoomDokumentasiFromSesiku()">← Kembali</button><button type="submit" id="f-dok-btn" class="ts-btn ts-btn-primary ts-btn-sm">☁️ Upload ke Google Drive</button></div>' +
            '</form>';
        window.tsApp.openDynamicModal("📤 Upload Media ke Room Dokumentasi", html, 520);
    };

    window.tsManager.processUploadDokumentasi = async function(e) {
        e.preventDefault();
        var fileInp = document.getElementById("f-dok-file");
        if (!fileInp.files || fileInp.files.length === 0) return;

        var user = window.tsAuth.getUser();
        var btn = document.getElementById("f-dok-btn");
        var stat = document.getElementById("f-dok-status");
        btn.disabled = true;
        stat.innerHTML = "⏳ Mengunggah " + fileInp.files.length + " file ke Google Drive...";

        try {
            var list = window.tsDB.get("gallery") || [];
            var baseJudul = document.getElementById("f-dok-judul").value.trim();
            var kategori = document.getElementById("f-dok-kat").value;
            var today = window.tsApp.getTodayISO();
            
            var uploadPromises = Array.from(fileInp.files).map(function(file, index) {
                return new Promise(function(resolve, reject) {
                    var reader = new FileReader();
                    reader.onload = async function(ev) {
                        try {
                            var driveUrl = await window.tsApp.uploadToGDrive(ev.target.result, file.type, file.name, "GALERI");
                            var isVideo = file.type.indexOf("video/") === 0;
                            var judulSuffix = fileInp.files.length > 1 ? (" (" + (index + 1) + ")") : "";
                            list.unshift({
                                id: "dok_" + Date.now() + "_" + index,
                                judul: baseJudul + judulSuffix,
                                kategori: kategori,
                                tanggal: today,
                                foto: driveUrl,
                                isVideo: isVideo,
                                uploadedByUsername: user ? user.username : "staff",
                                uploadedByName: user ? user.nama : "Staf",
                                approved: true
                            });
                            resolve();
                        } catch(err) { reject(err); }
                    };
                    reader.onerror = function() { reject(new Error("Gagal membaca file")); };
                    reader.readAsDataURL(file);
                });
            });

            await Promise.all(uploadPromises);
            window.tsDB.set("gallery", list);
            window.tsApp.toast(fileInp.files.length + " media berhasil diunggah ke Google Drive!", "success");
            window.tsManager.openRoomDokumentasiFromSesiku();
        } catch (err) {
            stat.innerHTML = "❌ " + err.message;
            btn.disabled = false;
        }
    };

    window.tsManager.buildGaleriPanelHtml = function() {
        var esc = window.tsApp.escapeHtml;
        var user = window.tsAuth.getUser();
        var canSeeAllFiles = user && (user.role === "manager" || user.role === "admin");
        var gallery = window.tsDB.get("gallery") || [];

        // Filter Hak Akses: Manager & Admin lihat semua file; Akun lain hanya lihat file yang diupload sendiri
        var accessibleList = gallery.filter(function(g) {
            if (canSeeAllFiles) return true;
            return user && g.uploadedByUsername === user.username;
        });

        var filtered = accessibleList.filter(function(g) {
            return _dokumentasiFilter === "ALL" || g.kategori === _dokumentasiFilter;
        });

        var galCards = filtered.map(function(g) {
            var media = g.isVideo
                ? '<video src="' + esc(g.foto) + '" controls style="width:100%; height:100%; object-fit:cover; background:#000;"></video>'
                : (g.foto ? '<img src="' + esc(g.foto) + '" style="width:100%; height:100%; object-fit:cover;">' : '<div style="font-size:32px;">🖼️</div>');

            var uploaderInfo = g.uploadedByName ? (' • 👤 ' + esc(g.uploadedByName)) : '';

            return '<div class="portal-class-card">' +
                '<div style="width:100%; aspect-ratio:16/10; border-radius:12px; overflow:hidden; background:var(--ts-peach); display:flex; align-items:center; justify-content:center; position:relative;">' + media + '</div>' +
                '<div>' +
                    '<span class="ts-badge ts-badge-orange" style="font-size:10px;">' + esc(g.kategori) + '</span>' +
                    '<strong style="display:block; margin-top:4px; font-size:13.5px;">' + esc(g.judul) + '</strong>' +
                    '<div class="ts-text-muted" style="font-size:11px;">📅 ' + window.tsApp.formatTanggalIndo(g.tanggal) + uploaderInfo + '</div>' +
                '</div>' +
                '<div style="display:flex; gap:6px; margin-top:auto;">' +
                    (g.foto ? '<a href="' + esc(g.foto) + '" target="_blank" download class="ts-btn ts-btn-outline ts-btn-xs" style="flex:1;">📥 Download</a>' : '') +
                    '<button type="button" class="ts-btn ts-btn-danger ts-btn-xs" onclick="window.tsManager.deleteGalleryItem(\'' + esc(g.id) + '\')">🗑️</button>' +
                '</div>' +
            '</div>';
        }).join("");

        var accessBadge = canSeeAllFiles
            ? '<span class="ts-badge ts-badge-green">🔓 Akses Penuh: Menampilkan Semua File (' + filtered.length + ')</span>'
            : '<span class="ts-badge ts-badge-brown">🔒 Menampilkan File Upload Saya (' + filtered.length + ')</span>';

        return '' +
            '<div class="portal-toolbar">' +
                '<div class="portal-toolbar-filters">' +
                    accessBadge +
                    '<select class="ts-select" style="min-width:180px;" onchange="window.tsManager.setDokumentasiFilter(this.value)">' +
                        '<option value="ALL"' + (_dokumentasiFilter === "ALL" ? " selected" : "") + '>Semua Kategori</option>' +
                        '<option value="Kegiatan Belajar"' + (_dokumentasiFilter === "Kegiatan Belajar" ? " selected" : "") + '>📚 Kegiatan Belajar</option>' +
                        '<option value="Acara Bimbel"' + (_dokumentasiFilter === "Acara Bimbel" ? " selected" : "") + '>🎉 Acara Bimbel</option>' +
                        '<option value="Lainnya"' + (_dokumentasiFilter === "Lainnya" ? " selected" : "") + '>📌 Lainnya</option>' +
                    '</select>' +
                '</div>' +
                '<button type="button" class="ts-btn ts-btn-primary ts-btn-sm" onclick="window.tsManager.openUploadDokumentasiModal()">☁️ Upload Media (Foto/Video)</button>' +
            '</div>' +
            '<div class="portal-cards-grid">' + (galCards || '<div class="portal-empty-box">Belum ada foto/video dokumentasi yang diunggah.</div>') + '</div>';
    };

    // === FUNGSI KHUSUS MODUL PEMBELAJARAN (PDF SIAP CLOUDINARY) ===
    window.tsManager.setModulFilter = function(progVal, searchVal) {
        if (progVal !== null && progVal !== undefined) _modulFilterProg = progVal;
        if (searchVal !== null && searchVal !== undefined) _modulSearch = searchVal;
        rerenderDoc();
    };
    window.tsManager.onModulSearchLive = function(val) {
        clearTimeout(this._modSearchTimer);
        this._modSearchTimer = setTimeout(function() {
            _modulSearch = val || "";
            rerenderDoc();
            if (window.tsApp && typeof window.tsApp.restoreFocusById === "function") window.tsApp.restoreFocusById("ts-modul-search-inp");
        }, 220);
    };

    window.tsManager.setRaporFilter = function(progVal, sesiVal) {
        if (progVal !== null && progVal !== undefined) {
            _raporFilterProg = progVal;
            _raporFilterSesi = "ALL";
        }
        if (sesiVal !== null && sesiVal !== undefined) _raporFilterSesi = sesiVal;
        rerenderDoc();
    };

    // === FUNGSI DATA SISWA & CATATAN PRIBADI KHUSUS TUTOR ===
    window.tsManager.setTutorSiswaFilter = function(progVal, sesiVal, searchVal) {
        if (progVal !== null && progVal !== undefined) {
            _tutorSiswaProg = progVal;
            _tutorSiswaSesi = "ALL";
        }
        if (sesiVal !== null && sesiVal !== undefined) _tutorSiswaSesi = sesiVal;
        if (searchVal !== null && searchVal !== undefined) _tutorSiswaSearch = searchVal;
        rerenderDoc();
    };
    window.tsManager.onTutorSiswaSearchLive = function(val) {
        clearTimeout(this._tutSiswaSearchTimer);
        this._tutSiswaSearchTimer = setTimeout(function() {
            _tutorSiswaSearch = val || "";
            rerenderDoc();
            if (window.tsApp && typeof window.tsApp.restoreFocusById === "function") window.tsApp.restoreFocusById("ts-tutsiswa-search-inp");
        }, 220);
    };

    window.tsManager.openTutorPrivateNoteModal = function(studentId) {
        var user = window.tsAuth.getUser();
        if (!user) return;
        var st = (window.tsDB.get("students") || []).find(function(s) { return s.id === studentId; });
        if (!st) return;

        var allNotes = window.tsDB.get("tutorStudentNotes") || {};
        var myNotes = allNotes[user.username] || {};
        var curNote = myNotes[studentId] || "";
        var esc = window.tsApp.escapeHtml;

        var html =
            '<form onsubmit="window.tsManager.saveTutorPrivateNote(event, \'' + esc(studentId) + '\')">' +
                '<div style="background:var(--ts-cream); border:1px solid var(--ts-border); border-radius:12px; padding:10px 13px; margin-bottom:12px; font-size:12.5px;">' +
                    '<div><strong>👨‍🎓 ' + esc(st.nama) + '</strong></div>' +
                    '<div class="ts-text-muted" style="font-size:11.5px; margin-top:2px;">🔒 Catatan ini bersifat <b>pribadi</b> — hanya tampil di akun <b>' + esc(user.nama) + '</b> sendiri.</div>' +
                '</div>' +
                '<div class="ts-form-group">' +
                    '<label class="ts-label">Catatan Pribadi Saya untuk Siswa Ini</label>' +
                    '<textarea id="f-tut-priv-note" class="ts-textarea" rows="5" placeholder="Contoh: Perlu latihan perkalian 6-9, lebih cepat paham pakai contoh gambar...">' + esc(curNote) + '</textarea>' +
                '</div>' +
                '<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">' +
                    (curNote ? '<button type="button" class="ts-btn ts-btn-danger ts-btn-sm" onclick="window.tsManager.clearTutorPrivateNote(\'' + esc(studentId) + '\')">🗑️ Hapus Catatan</button>' : '<span></span>') +
                    '<div style="display:flex; gap:8px;">' +
                        '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsApp.closeModal(\'modal-ts-dynamic\')">Batal</button>' +
                        '<button type="submit" class="ts-btn ts-btn-primary ts-btn-sm">💾 Simpan Catatan</button>' +
                    '</div>' +
                '</div>' +
            '</form>';

        window.tsApp.openDynamicModal("📝 Catatan Pribadi — " + esc(st.nama), html, 540);
    };

    window.tsManager.saveTutorPrivateNote = function(e, studentId) {
        e.preventDefault();
        var user = window.tsAuth.getUser();
        if (!user) return;
        var val = ((document.getElementById("f-tut-priv-note") || {}).value || "").trim();

        var allNotes = window.tsDB.get("tutorStudentNotes") || {};
        if (!allNotes[user.username]) allNotes[user.username] = {};
        if (val) allNotes[user.username][studentId] = val;
        else delete allNotes[user.username][studentId];

        window.tsDB.set("tutorStudentNotes", allNotes);
        window.tsApp.closeModal("modal-ts-dynamic");
        window.tsApp.toast("Catatan pribadi siswa tersimpan!", "success");
        rerenderDoc();
    };

    window.tsManager.clearTutorPrivateNote = function(studentId) {
        var user = window.tsAuth.getUser();
        if (!user) return;
        var allNotes = window.tsDB.get("tutorStudentNotes") || {};
        if (allNotes[user.username]) {
            delete allNotes[user.username][studentId];
            window.tsDB.set("tutorStudentNotes", allNotes);
        }
        window.tsApp.closeModal("modal-ts-dynamic");
        window.tsApp.toast("Catatan pribadi dihapus.", "");
        rerenderDoc();
    };

    window.tsManager.openFormModulPdf = function() {
        var progs = window.tsDB.get("programs") || [];
        var esc = window.tsApp.escapeHtml;
        var progOpts = progs.map(function(p) { return '<option value="' + esc(p.id) + '">' + esc(p.nama) + '</option>'; }).join("");

        var html =
            '<form onsubmit="window.tsManager.saveModulPdf(event)">' +
                '<div class="portal-form-grid">' +
                    '<div class="ts-form-group full-span"><label class="ts-label">Nama Modul Pembelajaran *</label><input type="text" id="f-mod-nama" class="ts-input" required placeholder="Contoh: Modul Latihan Pecahan Kelas 4 SD"></div>' +
                    '<div class="ts-form-group"><label class="ts-label">Program *</label><select id="f-mod-prog" class="ts-select" required>' + progOpts + '</select></div>' +
                    '<div class="ts-form-group"><label class="ts-label">Mata Pelajaran *</label><input type="text" id="f-mod-mapel" class="ts-input" required placeholder="Contoh: Matematika / IPA / English / Calistung"></div>' +
                    '<div class="ts-form-group full-span">' +
                        '<label class="ts-label">Upload File PDF Modul *</label>' +
                        '<input type="file" id="f-mod-file" accept="application/pdf,.pdf" class="ts-input" required>' +
                        '<div class="ts-text-muted" style="font-size:11px; margin-top:4px;">☁️ Mode Lokal aktif (tersimpan di IndexedDB perangkat). Nanti saat Cloudinary dipasang, file otomatis terkirim ke Cloudinary.</div>' +
                    '</div>' +
                '</div>' +
                '<div style="display:flex; justify-content:flex-end; gap:8px; margin-top:10px;">' +
                    '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsApp.closeModal(\'modal-ts-dynamic\')">Batal</button>' +
                    '<button type="submit" id="btn-save-mod-pdf" class="ts-btn ts-btn-primary ts-btn-sm">📤 Upload &amp; Simpan Modul</button>' +
                '</div>' +
            '</form>';
        window.tsApp.openDynamicModal("📘 Upload Modul Pembelajaran (PDF)", html, 580);
    };

    window.tsManager.saveModulPdf = async function(e) {
        e.preventDefault();
        var fileInp = document.getElementById("f-mod-file");
        var file = fileInp && fileInp.files ? fileInp.files[0] : null;
        if (!file) { window.tsApp.toast("Pilih file PDF terlebih dahulu.", "error"); return; }

        var btn = document.getElementById("btn-save-mod-pdf");
        if (btn) { btn.disabled = true; btn.textContent = "⏳ Menyimpan PDF..."; }

        try {
            var modId = "mod_" + Date.now();
            var cloudUrl = "";
            var storageMode = "local_idb";

            // Hook Siap Cloudinary (otomatis terpakai begitu preset Cloudinary diaktifkan di Tahap 7)
            var cfg = window.tsDB.get("config") || {};
            if (cfg.cloudinary && cfg.cloudinary.enabled && cfg.cloudinary.cloudName && cfg.cloudinary.uploadPreset) {
                var fd = new FormData();
                fd.append("file", file);
                fd.append("upload_preset", cfg.cloudinary.uploadPreset);
                var res = await fetch("https://api.cloudinary.com/v1_1/" + cfg.cloudinary.cloudName + "/raw/upload", { method: "POST", body: fd });
                var data = await res.json();
                if (res.ok && data && data.secure_url) {
                    cloudUrl = data.secure_url;
                    storageMode = "cloudinary";
                }
            }

            if (storageMode === "local_idb") {
                await saveModulPdfLocal(modId, file);
            }

            var me = window.tsAuth.getUser();
            var list = window.tsDB.get("learningModules") || [];
            list.unshift({
                id: modId,
                namaModul: document.getElementById("f-mod-nama").value.trim(),
                programId: document.getElementById("f-mod-prog").value,
                mapel: document.getElementById("f-mod-mapel").value.trim(),
                fileName: file.name,
                fileSizeKB: Math.max(1, Math.round(file.size / 1024)),
                storageMode: storageMode,
                cloudUrl: cloudUrl,
                uploadedBy: me ? me.nama : "Staff",
                uploadedAt: window.tsApp.getTodayISO()
            });
            window.tsDB.set("learningModules", list);
            window.tsApp.closeModal("modal-ts-dynamic");
            window.tsApp.toast("Modul PDF berhasil diunggah!", "success");
            rerenderDoc();
        } catch (err) {
            console.error(err);
            window.tsApp.toast("Gagal menyimpan file PDF: " + (err ? err.message : "Error"), "error");
            if (btn) { btn.disabled = false; btn.textContent = "📤 Upload & Simpan Modul"; }
        }
    };

    window.tsManager.openModulPdfViewer = async function(modId, downloadOnly) {
        var mod = (window.tsDB.get("learningModules") || []).find(function(m) { return m.id === modId; });
        if (!mod) return;

        var pdfUrl = mod.cloudUrl || "";
        if (!pdfUrl) {
            var blob = await loadModulPdfLocal(mod.id);
            if (!blob) {
                window.tsApp.toast("File PDF lokal tidak ditemukan di browser ini (akan tersedia lintas perangkat setelah Cloudinary aktif).", "error");
                return;
            }
            pdfUrl = URL.createObjectURL(blob);
        }

        if (downloadOnly) {
            var a = document.createElement("a");
            a.href = pdfUrl;
            a.download = mod.fileName || (mod.namaModul + ".pdf");
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            return;
        }

        var esc = window.tsApp.escapeHtml;
        var html =
            '<div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:10px; font-size:12.5px;">' +
                '<div><strong>' + esc(mod.namaModul) + '</strong> • Mapel: <b>' + esc(mod.mapel) + '</b></div>' +
                '<a href="' + esc(pdfUrl) + '" download="' + esc(mod.fileName || "modul.pdf") + '" class="ts-btn ts-btn-primary ts-btn-xs">📥 Unduh PDF</a>' +
            '</div>' +
            '<iframe src="' + esc(pdfUrl) + '" style="width:100%; height:68vh; border:1px solid var(--ts-border); border-radius:10px;"></iframe>';
        window.tsApp.openDynamicModal("📘 " + esc(mod.namaModul), html, 860);
    };

    window.tsManager.deleteModulPdf = function(modId) {
        window.tsApp.dialog("confirm", "Hapus Modul", "Hapus modul pembelajaran PDF ini?", "", function(ok) {
            if (!ok) return;
            window.tsDB.set("learningModules", (window.tsDB.get("learningModules") || []).filter(function(m) { return m.id !== modId; }));
            deleteModulPdfLocal(modId);
            window.tsApp.toast("Modul dihapus.", "");
            rerenderDoc();
        });
    };

    window.tsManager.openUploadSignatureModal = function() {
        var user = window.tsAuth.getUser();
        if (!user) return;
        var curSig = user.signature || "";
        var esc = window.tsApp.escapeHtml;
        var html = '<form onsubmit="window.tsManager.processUploadSignature(event)">' +
            '<div class="ts-form-group"><label class="ts-label">File Tanda Tangan (Sebaiknya PNG dengan background transparan/putih) *</label>' +
            '<input type="file" id="f-sig-file" accept="image/png,image/jpeg" class="ts-input" required></div>' +
            '<div id="f-sig-status" class="ts-text-muted" style="font-size:12px; margin-bottom:12px;">Peringatan: Tanda tangan ini akan dicetak otomatis di bagian bawah Rapor siswa Anda.</div>' +
            (curSig ? '<div style="margin-bottom:12px; text-align:center;"><label class="ts-label">Tanda Tangan Anda Saat Ini:</label><img src="' + esc(curSig) + '" style="max-height:80px; border:1px solid var(--ts-border); padding:4px; background:#fff; border-radius:8px; display:inline-block;"></div>' : '') +
            '<div style="display:flex; justify-content:flex-end; gap:8px;"><button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsApp.closeModal(\'modal-ts-dynamic\')">Batal</button><button type="submit" id="f-sig-btn" class="ts-btn ts-btn-primary ts-btn-sm">☁️ Upload ke Google Drive</button></div>' +
            '</form>';
        window.tsApp.openDynamicModal("✍️ Upload Tanda Tangan Rapor", html, 460);
    };

    window.tsManager.processUploadSignature = async function(e) {
        e.preventDefault();
        var fileInp = document.getElementById("f-sig-file");
        if (!fileInp.files || fileInp.files.length === 0) return;
        var file = fileInp.files[0];

        var user = window.tsAuth.getUser();
        var btn = document.getElementById("f-sig-btn");
        var stat = document.getElementById("f-sig-status");
        btn.disabled = true;
        stat.innerHTML = "⏳ Mengunggah foto tanda tangan ke Google Drive...";

        var reader = new FileReader();
        reader.onload = async function(ev) {
            try {
                var driveUrl = await window.tsApp.uploadToGDrive(ev.target.result, file.type, file.name, "SIGNATURE");
                
                var users = window.tsDB.get("users") || {};
                if (users[user.username]) {
                    users[user.username].signature = driveUrl;
                    window.tsDB.set("users", users);
                }
                
                var tutors = window.tsDB.get("tutors") || [];
                var tIdx = tutors.findIndex(function(t) { return t.username === user.username; });
                if (tIdx !== -1) {
                    tutors[tIdx].signature = driveUrl;
                    window.tsDB.set("tutors", tutors);
                }

                window.tsApp.toast("Tanda tangan berhasil disimpan ke Google Drive!", "success");
                window.tsApp.closeModal("modal-ts-dynamic");
                var cont = document.getElementById("portal-main-content");
                if (cont) window.renderTabDokumenEval(cont);
            } catch (err) {
                stat.innerHTML = "❌ " + err.message;
                btn.disabled = false;
            }
        };
        reader.onerror = function() {
            stat.innerHTML = "❌ Gagal membaca file";
            btn.disabled = false;
        };
        reader.readAsDataURL(file);
    };

    // === RENDERER 2: ROOM GABUNGAN "DOKUMEN & RAPOR" (SEMUA 4 PERAN) ===
    window.renderTabDokumenEval = function(container) {
        if (!container) return;
        var user = window.tsAuth.getUser();
        var isTutor = user && user.role === "tutor";
        var canEditDoc = user && (user.role === "manager" || user.role === "admin");
        var canUploadModul = Boolean(user);
        var canSppPdf = window.tsAuth.canPrintSppReport();
        var esc = window.tsApp.escapeHtml;

        if (_lastDocRole !== (user ? user.role : "")) {
            _lastDocRole = user ? user.role : "";
            _docSubTab = isTutor ? "siswa-tutor" : "dokumen";
        }
        if (!isTutor && _docSubTab === "siswa-tutor") _docSubTab = "dokumen";
        if (_docSubTab === "evaluasi" || _docSubTab === "galeri" || _docSubTab === "modul") _docSubTab = isTutor ? "siswa-tutor" : "dokumen";
        if (!canSppPdf && _docSubTab === "spp-pdf") _docSubTab = isTutor ? "siswa-tutor" : "dokumen";

        // Hitung daftar siswa yang diajar tutor (khusus akun Tutor)
        var tutorStudents = [];
        var tutorStudentSessionsMap = {};
        if (isTutor) {
            var mySchedules = (window.tsDB.get("schedules") || []).filter(function(sch) {
                return window.tsDB.getSlotTutors(sch).indexOf(user.username) !== -1;
            });
            mySchedules.sort(function(a, b) {
                var d = window.tsDB.DAYS_ORDER.indexOf(a.hari) - window.tsDB.DAYS_ORDER.indexOf(b.hari);
                return d !== 0 ? d : (window.tsDB.timeToMinutes(a.jamMulai) - window.tsDB.timeToMinutes(b.jamMulai));
            });
            mySchedules.forEach(function(sch) {
                var sLabel = sch.hari + " " + sch.jamMulai + "–" + window.tsDB.getSlotEndTime(sch) + " (" + sch.ruangan + ")";
                (sch.studentIds || []).forEach(function(sid) {
                    if (!tutorStudentSessionsMap[sid]) tutorStudentSessionsMap[sid] = [];
                    if (tutorStudentSessionsMap[sid].indexOf(sLabel) === -1) tutorStudentSessionsMap[sid].push(sLabel);
                });
            });
            tutorStudents = (window.tsDB.get("students") || []).filter(function(st) {
                return st.status === "Aktif" && Boolean(tutorStudentSessionsMap[st.id]);
            });
        }

        var mods = window.tsDB.get("learningModules") || [];
        var docs = window.tsDB.get("documents") || [];
        var syncedRaporCnt = (window.tsPdf && typeof window.tsPdf.getSyncedRaporCount === "function")
            ? window.tsPdf.getSyncedRaporCount(user)
            : 0;

        var tabsHtml =
            '<div class="portal-subtabs">' +
                (isTutor ? '<button type="button" class="portal-subtab-btn' + (_docSubTab === "siswa-tutor" ? " active" : "") + '" onclick="window.tsManager.setDocSubTab(\'siswa-tutor\')">👨‍🎓 Data Siswa <span class="portal-subtab-count">' + tutorStudents.length + '</span></button>' : '') +
                '<button type="button" class="portal-subtab-btn' + (_docSubTab === "dokumen" ? " active" : "") + '" onclick="window.tsManager.setDocSubTab(\'dokumen\')">📂 SOP &amp; Dokumen (' + docs.length + ')</button>' +
                '<button type="button" class="portal-subtab-btn' + (_docSubTab === "rapor" ? " active" : "") + '" onclick="window.tsManager.setDocSubTab(\'rapor\')">📄 Rapor Siswa (' + syncedRaporCnt + ')</button>' +
                '<button type="button" class="portal-subtab-btn' + (_docSubTab === "pdf-lain" ? " active" : "") + '" onclick="window.tsManager.setDocSubTab(\'pdf-lain\')">📚 Brosur &amp; PDF Jadwal</button>' +
                (canSppPdf ? '<button type="button" class="portal-subtab-btn' + (_docSubTab === "spp-pdf" ? " active" : "") + '" onclick="window.tsManager.setDocSubTab(\'spp-pdf\')">💳 PDF Laporan SPP</button>' : '') +
            '</div>';

        var bodyHtml = "";

        if (_docSubTab === "siswa-tutor" && isTutor) {
            var allProgsTut = window.tsDB.get("programs") || [];
            var progsMapTut = {};
            allProgsTut.forEach(function(p) { progsMapTut[p.id] = p; });
            var myPrivNotes = ((window.tsDB.get("tutorStudentNotes") || {})[user.username]) || {};

            var tutSchedules = (window.tsDB.get("schedules") || []).filter(function(sch) {
                return window.tsDB.getSlotTutors(sch).indexOf(user.username) !== -1;
            }).sort(function(a, b) {
                var d = window.tsDB.DAYS_ORDER.indexOf(a.hari) - window.tsDB.DAYS_ORDER.indexOf(b.hari);
                return d !== 0 ? d : (window.tsDB.timeToMinutes(a.jamMulai) - window.tsDB.timeToMinutes(b.jamMulai));
            });

            var taughtProgIds = {};
            tutSchedules.forEach(function(s) { taughtProgIds[s.programId] = true; });
            tutorStudents.forEach(function(st) { taughtProgIds[st.programId] = true; });
            var tutProgsList = allProgsTut.filter(function(p) { return Boolean(taughtProgIds[p.id]); });

            var tutProgOpts = '<option value="ALL"' + (_tutorSiswaProg === "ALL" ? " selected" : "") + '>⭐ Semua Program</option>' + tutProgsList.map(function(p) {
                return '<option value="' + esc(p.id) + '"' + (_tutorSiswaProg === p.id ? " selected" : "") + '>' + esc(p.nama) + '</option>';
            }).join("");

            var tutSesiCandidates = tutSchedules.filter(function(s) {
                return _tutorSiswaProg === "ALL" || s.programId === _tutorSiswaProg;
            });
            var tutSesiOpts = '<option value="ALL"' + (_tutorSiswaSesi === "ALL" ? " selected" : "") + '>🎯 Semua Sesi</option>' + tutSesiCandidates.map(function(s) {
                return '<option value="' + esc(s.id) + '"' + (_tutorSiswaSesi === s.id ? " selected" : "") + '>' + esc(s.hari.slice(0, 3) + " " + s.jamMulai + " • " + window.tsDB.getScheduleLabel(s) + " (" + s.ruangan + ")") + '</option>';
            }).join("");

            var pickedTutSesi = _tutorSiswaSesi !== "ALL" ? tutSchedules.find(function(s) { return s.id === _tutorSiswaSesi; }) : null;

            var filteredTutStudents = tutorStudents.filter(function(st) {
                if (_tutorSiswaProg !== "ALL" && st.programId !== _tutorSiswaProg) return false;
                if (pickedTutSesi) {
                    var ids = Array.isArray(pickedTutSesi.studentIds) ? pickedTutSesi.studentIds : [];
                    if (ids.indexOf(st.id) === -1) return false;
                }
                if (_tutorSiswaSearch) {
                    var q = _tutorSiswaSearch.toLowerCase();
                    if (String(st.nama || "").toLowerCase().indexOf(q) === -1 && String(st.ortuNama || "").toLowerCase().indexOf(q) === -1) return false;
                }
                return true;
            });

            var cardsHtml = filteredTutStudents.map(function(st) {
                var pObj = progsMapTut[st.programId];
                var sesiBadges = (tutorStudentSessionsMap[st.id] || []).map(function(lbl) {
                    return '<span class="ts-badge ts-badge-brown" style="font-size:10.5px;">🗓️ ' + esc(lbl) + '</span>';
                }).join(" ");
                var hasMyNote = Boolean(myPrivNotes[st.id] && myPrivNotes[st.id].trim());

                return '<div class="portal-class-card" style="gap:10px;">' +
                    '<div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">' +
                        '<div style="min-width:0;">' +
                            '<h4 style="margin:0 0 3px; font-size:16px; color:var(--ts-brown-dark);">👨‍🎓 ' + esc(st.nama) + '</h4>' +
                            '<div class="ts-text-muted" style="font-size:12px;">Orang Tua: <b style="color:var(--ts-brown);">' + esc(st.ortuNama || "-") + '</b></div>' +
                        '</div>' +
                        '<button type="button" class="ts-btn ' + (hasMyNote ? "ts-btn-gold" : "ts-btn-outline") + ' ts-btn-xs" style="flex-shrink:0;" onclick="window.tsManager.openTutorPrivateNoteModal(\'' + esc(st.id) + '\')" title="Catatan pribadi saya (hanya terlihat oleh saya)">' +
                            (hasMyNote ? '📝 Catatan ✓' : '📝 Catatan') +
                        '</button>' +
                    '</div>' +
                    '<div style="display:flex; gap:6px; flex-wrap:wrap;">' +
                        '<span class="ts-badge ts-badge-orange">⭐ ' + esc(pObj ? pObj.nama : "-") + '</span>' +
                        '<span class="ts-badge ts-badge-blue">🏷️ ' + esc(st.jenisKelas || "Reguler") + '</span>' +
                    '</div>' +
                    '<div>' +
                        '<div style="font-size:11px; font-weight:800; color:var(--ts-muted); margin-bottom:4px;">Sesi Belajar:</div>' +
                        '<div style="display:flex; flex-wrap:wrap; gap:5px;">' + (sesiBadges || '<span class="ts-text-muted">-</span>') + '</div>' +
                    '</div>' +
                    '<div style="background:#FFF7EA; border:1px solid #F9CEA0; border-radius:10px; padding:8px 10px; font-size:12px;">' +
                        '<div style="font-weight:800; color:#9A4B00; font-size:11px; margin-bottom:2px;">📌 Catatan Khusus (Manager / Admin):</div>' +
                        '<div style="color:var(--ts-text);">' + esc(st.catatanKhusus ? st.catatanKhusus : "Tidak ada catatan khusus.") + '</div>' +
                    '</div>' +
                '</div>';
            }).join("");

            bodyHtml =
                '<div class="portal-toolbar">' +
                    '<div class="portal-toolbar-filters">' +
                        '<select class="ts-select" onchange="window.tsManager.setTutorSiswaFilter(this.value, null, null)">' + tutProgOpts + '</select>' +
                        '<select class="ts-select" onchange="window.tsManager.setTutorSiswaFilter(null, this.value, null)">' + tutSesiOpts + '</select>' +
                        '<input type="text" id="ts-tutsiswa-search-inp" class="ts-input" placeholder="🔍 Cari nama siswa / orang tua..." value="' + esc(_tutorSiswaSearch) + '" oninput="window.tsManager.onTutorSiswaSearchLive(this.value)">' +
                    '</div>' +
                    '<span class="ts-badge ts-badge-brown">👨‍🎓 Siswa yang Anda Ajar: ' + filteredTutStudents.length + '</span>' +
                '</div>' +
                (cardsHtml
                    ? '<div class="portal-cards-grid">' + cardsHtml + '</div>'
                    : '<div class="portal-empty-box">Tidak ada siswa pada filter program/sesi ini.</div>');
        } else if (_docSubTab === "dokumen") {
            var docRows = docs.map(function(d, idx) {
                return '<tr><td>' + (idx + 1) + '</td><td><span class="ts-badge ts-badge-orange">' + esc(d.kategori) + '</span></td><td><strong>' + esc(d.judul) + '</strong><div class="ts-text-muted" style="font-size:11.5px;">' + esc(d.catatan || "-") + '</div></td><td>' + window.tsApp.formatTanggalIndo(d.updatedAt) + '</td><td><div style="display:flex; gap:6px;"><a href="' + esc(d.link) + '" target="_blank" rel="noopener" class="ts-btn ts-btn-primary ts-btn-xs">🔗 Buka</a>' + (canEditDoc ? '<button type="button" class="ts-btn ts-btn-danger ts-btn-xs" onclick="window.tsManager.deleteDokumen(\'' + esc(d.id) + '\')">🗑️</button>' : '') + '</div></td></tr>';
            }).join("");
            bodyHtml = '<div class="portal-toolbar"><div><strong>📂 Document Center (Modul, Worksheet, SOP)</strong><div class="ts-text-muted" style="font-size:12px;">Dapat diakses oleh Manager, Admin, Full Timer, dan Tutor.</div></div>' + (canEditDoc ? '<button type="button" class="ts-btn ts-btn-primary ts-btn-sm" onclick="window.tsManager.openFormDokumen()">➕ Tambah Dokumen</button>' : '') + '</div><div class="ts-table-wrap"><table class="ts-table"><thead><tr><th>No</th><th>Kategori</th><th>Judul</th><th>Update</th><th>Aksi</th></tr></thead><tbody>' + (docRows || '<tr><td colspan="5" class="ts-text-center" style="padding:24px;">Belum ada dokumen.</td></tr>') + '</tbody></table></div>';
        } else if (_docSubTab === "rapor") {
            var curSig = user && user.signature ? '<span class="ts-badge ts-badge-green">✅ Tanda tangan tersimpan</span>' : '<span class="ts-badge ts-badge-orange">Belum ada tanda tangan</span>';
            var sigBanner = '<div class="ts-card" style="margin-bottom:16px; padding:12px 16px; background:#FFFBF6; border:1.5px dashed var(--ts-orange); display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">' +
                '<div><strong style="color:var(--ts-brown); font-size:14px;">✍️ Tanda Tangan Digital Rapor</strong><div style="font-size:12px; color:var(--ts-muted);">Upload foto tanda tangan Anda (PNG transparan disarankan) agar otomatis tercetak di PDF Rapor siswa. ' + curSig + '</div></div>' +
                '<button type="button" class="ts-btn ts-btn-primary ts-btn-sm" onclick="window.tsManager.openUploadSignatureModal()">📤 Upload Tanda Tangan</button>' +
                '</div>';
                
            var raporContent = (window.tsPdf && typeof window.tsPdf.renderAutoRaporPanelHtml === "function")
                ? window.tsPdf.renderAutoRaporPanelHtml(user)
                : '<div class="portal-empty-box">Modul Rapor Otomatis belum termuat.</div>';
                
            bodyHtml = sigBanner + raporContent;
        } else if (_docSubTab === "pdf-lain") {
            var progs = window.tsDB.get("programs") || [];
            var mkNow = window.tsApp.getMonthKey();
            var canEditBrosur = user && (user.role === "manager" || user.role === "admin" || user.role === "fulltimer");

            var brosurCards =
                '<div class="portal-class-card" style="border-color:var(--ts-orange); background:var(--ts-cream);">' +
                    '<span class="ts-badge ts-badge-orange" style="align-self:flex-start;">Pamflet</span>' +
                    '<h4 style="margin:0;">📚 Brosur Umum Semua Program</h4>' +
                    '<div style="display:flex; gap:6px; flex-wrap:wrap; margin-top:auto;">' +
                        '<button type="button" class="ts-btn ts-btn-primary ts-btn-sm" style="flex:1;" onclick="window.tsPdf.printBrosur(\'ALL\')">🖨️ Preview PDF</button>' +
                        (canEditBrosur ? '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsPdf.openEditBrosurModal(\'ALL\')">✏️ Edit</button>' : '') +
                    '</div>' +
                '</div>' +
                '<div class="portal-class-card" style="border-color:var(--ts-brown);">' +
                    '<span class="ts-badge ts-badge-brown" style="align-self:flex-start;">Jadwal Saya</span>' +
                    '<h4 style="margin:0;">📅 PDF Jadwal &amp; Absensi</h4>' +
                    '<input type="month" id="doc-pdf-jad-m" class="ts-input" style="padding:6px 10px; font-size:12px;" value="' + mkNow + '">' +
                    '<div style="display:flex; gap:6px; flex-wrap:wrap;">' +
                        '<button type="button" class="ts-btn ts-btn-brown ts-btn-sm" style="flex:1;" onclick="window.tsPdf.printJadwalBulanan(document.getElementById(\'doc-pdf-jad-m\').value)">🖨️ Preview PDF</button>' +
                        (canEditBrosur ? '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsPdf.openEditJadwalPdfModal(document.getElementById(\'doc-pdf-jad-m\').value)">✏️ Edit</button>' : '') +
                    '</div>' +
                '</div>' +
                (!isTutor
                    ? progs.map(function(p) {
                        return '<div class="portal-class-card">' +
                            '<span class="ts-badge ts-badge-brown" style="align-self:flex-start;">Program</span>' +
                            '<h4 style="margin:0;">📄 ' + esc(p.nama) + '</h4>' +
                            '<div class="ts-text-muted">' + esc(p.jenjang) + ' • ' + p.jumlahPertemuan + 'x/bln • Max ' + p.maxSiswaPerKelas + ' siswa</div>' +
                            '<div style="display:flex; gap:6px; flex-wrap:wrap; margin-top:auto;">' +
                                '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" style="flex:1;" onclick="window.tsPdf.printBrosur(\'' + esc(p.id) + '\')">🖨️ Preview PDF</button>' +
                                (canEditBrosur ? '<button type="button" class="ts-btn ts-btn-gold ts-btn-sm" onclick="window.tsPdf.openEditBrosurModal(\'' + esc(p.id) + '\')">✏️ Edit</button>' : '') +
                            '</div>' +
                        '</div>';
                    }).join("")
                    : '');
            bodyHtml = '<div class="portal-cards-grid">' + brosurCards + '</div>';
        } else if (_docSubTab === "spp-pdf" && canSppPdf) {
            var students = window.tsDB.get("students") || [];
            var stOpts = students.map(function(s) { return '<option value="' + esc(s.id) + '">' + esc(s.nama) + ' (' + esc(s.status) + ')</option>'; }).join("");
            var mkSpp = window.tsApp.getMonthKey();
            var isMgrDoc = user && user.role === "manager";
            bodyHtml =
                '<div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(300px, 1fr)); gap:16px;">' +
                    '<div class="ts-card" style="border-color:var(--ts-orange);"><h3 style="margin:0 0 8px;">👤 Cetak PDF Riwayat SPP Per Anak</h3><p class="ts-text-muted">Memuat semua bulan lunas maupun belum bayar sejak siswa masuk.</p><div class="ts-form-group"><label class="ts-label">Pilih Siswa</label><select id="doc-pdf-spp-st" class="ts-select">' + stOpts + '</select></div><button type="button" class="ts-btn ts-btn-primary" onclick="window.tsPdf.printLaporanSppPerAnak(document.getElementById(\'doc-pdf-spp-st\').value)">🖨️ Cetak PDF Anak Ini</button></div>' +
                    (isMgrDoc
                        ? '<div class="ts-card"><h3 style="margin:0 0 8px;">📊 Cetak PDF Rekap SPP Bulanan</h3><p class="ts-text-muted">Rekap keseluruhan siswa aktif &amp; total pemasukan SPP pada bulan terpilih (Khusus Manager).</p><div class="ts-form-group"><label class="ts-label">Pilih Bulan</label><input type="month" id="doc-pdf-spp-m" class="ts-input" value="' + mkSpp + '"></div><button type="button" class="ts-btn ts-btn-brown" onclick="window.tsPdf.printLaporanSpp(document.getElementById(\'doc-pdf-spp-m\').value)">🖨️ Cetak Rekap Bulanan</button></div>'
                        : '') +
                '</div>';
        }

        container.innerHTML = tabsHtml + bodyHtml;
    };

    // === RENDERER 3: PENGATURAN (MANAGER PENUH; ADMIN TANPA AKUN TIM; FULL TIMER HANYA KONTEN WEB & PROFIL) ===
    window.renderTabPengaturanManager = function(container) {
        if (!container) return;
        var user = window.tsAuth.getUser();
        var allowedTabs = getAllowedSettingsTabs(user);
        if (allowedTabs.length === 0) {
            container.innerHTML = '<div class="portal-empty-box">🔒 Anda tidak memiliki akses ke menu Pengaturan.</div>';
            return;
        }
        var isManager = user && user.role === "manager";
        var canTab = function(t) { return allowedTabs.indexOf(t) !== -1; };
        if (!canTab(_setSubTab)) _setSubTab = allowedTabs[0];

        var esc = window.tsApp.escapeHtml, rp = window.tsApp.formatRupiah;
        var cfg = window.tsDB.get("config");
        var progs = window.tsDB.get("programs") || [];
        var users = window.tsDB.get("users") || {};

        var auditCount = (window.tsDB.get("auditLogs") || []).length;
        var tabsHtml =
            '<div class="portal-subtabs">' +
                (canTab("program") ? '<button type="button" class="portal-subtab-btn' + (_setSubTab === "program" ? " active" : "") + '" onclick="window.tsManager.setSettingsSubTab(\'program\')">⭐ Master Program</button>' : '') +
                (canTab("konten") ? '<button type="button" class="portal-subtab-btn' + (_setSubTab === "konten" ? " active" : "") + '" onclick="window.tsManager.setSettingsSubTab(\'konten\')">🌐 Konten Web (Testimoni &amp; FAQ)</button>' : '') +
                (canTab("profil") ? '<button type="button" class="portal-subtab-btn' + (_setSubTab === "profil" ? " active" : "") + '" onclick="window.tsManager.setSettingsSubTab(\'profil\')">🏫 Profil Bimbel</button>' : '') +
                (canTab("wa-template") ? '<button type="button" class="portal-subtab-btn' + (_setSubTab === "wa-template" ? " active" : "") + '" onclick="window.tsManager.setSettingsSubTab(\'wa-template\')">💬 Template WA</button>' : '') +
                (canTab("wifi") ? '<button type="button" class="portal-subtab-btn' + (_setSubTab === "wifi" ? " active" : "") + '" onclick="window.tsManager.setSettingsSubTab(\'wifi\')">📡 Keamanan GPS</button>' : '') +
                (canTab("akun") ? '<button type="button" class="portal-subtab-btn' + (_setSubTab === "akun" ? " active" : "") + '" onclick="window.tsManager.setSettingsSubTab(\'akun\')">🔑 Akun Tim &amp; Jam Pulang</button>' : '') +
                (canTab("cloud") ? '<button type="button" class="portal-subtab-btn' + (_setSubTab === "cloud" ? " active" : "") + '" onclick="window.tsManager.setSettingsSubTab(\'cloud\')">☁️ Integrasi Cloud</button>' : '') +
                (canTab("simulasi") ? '<button type="button" class="portal-subtab-btn' + (_setSubTab === "simulasi" ? " active" : "") + '" onclick="window.tsManager.setSettingsSubTab(\'simulasi\')">📊 Simulasi Bisnis</button>' : '') +
                (canTab("audit") ? '<button type="button" class="portal-subtab-btn' + (_setSubTab === "audit" ? " active" : "") + '" onclick="window.tsManager.setSettingsSubTab(\'audit\')">🕵️ Audit Log (' + auditCount + ')</button>' : '') +
                (canTab("backup") ? '<button type="button" class="portal-subtab-btn' + (_setSubTab === "backup" ? " active" : "") + '" onclick="window.tsManager.setSettingsSubTab(\'backup\')">💾 Backup &amp; Restore</button>' : '') +
            '</div>';

        var bodyHtml = "";

        if (_setSubTab === "program" && canTab("program")) {
            var pRows = progs.map(function(p, idx) {
                return '<tr><td>' + (idx + 1) + '</td><td><strong>' + esc(p.nama) + '</strong><div class="ts-text-muted" style="font-size:11.5px;">' + esc(p.jenjang) + '</div></td><td>' + p.jumlahPertemuan + 'x/bln • ' + p.durasiMenit + ' mnt</td><td>Sesi: <b>' + rp(p.biayaPerPertemuan) + '</b><br>Bln: <b>' + rp(p.biayaPerBulan) + '</b>' + (p.biayaPromo ? ' <span class="ts-badge ts-badge-orange">Promo ' + rp(p.biayaPromo) + '</span>' : '') + '</td><td>Max ' + p.maxSiswaPerKelas + '</td><td><button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsManager.openFormProgram(\'' + esc(p.id) + '\')">✏️ Edit</button></td></tr>';
            }).join("");
            bodyHtml = '<div class="portal-toolbar"><strong>Master Program &amp; Biaya</strong><button type="button" class="ts-btn ts-btn-primary ts-btn-sm" onclick="window.tsManager.openFormProgram()">➕ Tambah Program</button></div><div class="ts-table-wrap"><table class="ts-table"><thead><tr><th>No</th><th>Program</th><th>Durasi</th><th>Biaya</th><th>Kuota</th><th>Aksi</th></tr></thead><tbody>' + pRows + '</tbody></table></div>';
        } else if (_setSubTab === "profil" && canTab("profil")) {
            bodyHtml =
                '<div class="ts-card" style="max-width:740px;">' +
                    '<h3 style="margin:0 0 6px; font-size:17.5px;">🏫 Profil &amp; Identitas Trika Sentia</h3>' +
                    '<p class="ts-text-muted" style="margin-top:0;">Perubahan profil otomatis tersinkron ke halaman depan Web Publik, Kop PDF, dan Brosur.</p>' +
                    '<form onsubmit="window.tsManager.saveProfileConfig(event)">' +
                        '<div class="portal-form-grid">' +
                            '<div class="ts-form-group full-span"><label class="ts-label">Tagline Bimbel *</label><input type="text" id="cfg-tagline" class="ts-input" value="' + esc(cfg.tagline) + '" required></div>' +
                            '<div class="ts-form-group full-span"><label class="ts-label">Banner Promo Web Publik</label><input type="text" id="cfg-promo" class="ts-input" value="' + esc(cfg.promoBanner) + '"></div>' +
                            '<div class="ts-form-group full-span"><label class="ts-label">Alamat Lengkap</label><input type="text" id="cfg-address" class="ts-input" value="' + esc(cfg.address) + '"></div>' +
                            '<div class="ts-form-group"><label class="ts-label">Nomor WA Tampilan</label><input type="text" id="cfg-wa-disp" class="ts-input" value="' + esc(cfg.whatsappDisplay) + '"></div>' +
                            '<div class="ts-form-group"><label class="ts-label">Nomor WA Sistem (628xxx)</label><input type="text" id="cfg-wa-num" class="ts-input" value="' + esc(cfg.whatsappNumber) + '"></div>' +
                            '<div class="ts-form-group"><label class="ts-label">Instagram</label><input type="text" id="cfg-ig" class="ts-input" value="' + esc(cfg.instagram || "") + '"></div>' +
                            '<div class="ts-form-group"><label class="ts-label">Email Publik</label><input type="email" id="cfg-email" class="ts-input" value="' + esc(cfg.email || "") + '"></div>' +
                            (window.tsAuth.hasRole(["manager", "admin"])
                                ? '<div class="ts-form-group full-span"><label class="ts-label">Batas Alpha Tindak Lanjut (Default: 5x)</label><input type="number" id="cfg-alpha" class="ts-input" min="1" value="' + (cfg.alphaThreshold || 5) + '"></div>'
                                : '') +
                        '</div>' +
                        '<div style="display:flex; justify-content:flex-end; margin-top:8px;">' +
                            '<button type="submit" class="ts-btn ts-btn-primary ts-btn-sm">💾 Simpan Profil Bimbel</button>' +
                        '</div>' +
                    '</form>' +
                '</div>';
        } else if (_setSubTab === "wa-template" && canTab("wa-template")) {
            var tpls = cfg.waTemplates || { late: "", alpha: "", sppReminder: "" };
            bodyHtml =
                '<div class="ts-card" style="max-width:760px;">' +
                    '<h3 style="margin:0 0 6px; font-size:17.5px;">💬 Template Pesan WhatsApp</h3>' +
                    '<p class="ts-text-muted" style="margin-top:0;">Gunakan placeholder seperti [Ortu], [Siswa], [Bimbel], [Total], [Periode], dll yang akan diubah otomatis oleh sistem.</p>' +
                    '<div style="background:#FFFBF6; border:1px dashed var(--ts-border); padding:10px 14px; border-radius:10px; font-size:11.5px; margin-bottom:16px; color:var(--ts-brown);">' +
                        '<b>💡 Contoh Penulisan:</b><br>' +
                        'Halo <b>[Ortu]</b>, kami dari <b>[Bimbel]</b> menginformasikan bahwa ananda <b>[Siswa]</b> terlambat hari ini.' +
                    '</div>' +
                    '<form onsubmit="window.tsManager.saveWaTemplates(event)">' +
                        '<div class="ts-form-group">' +
                            '<label class="ts-label">Siswa Terlambat (Gunakan: [Ortu], [Siswa], [Bimbel])</label>' +
                            '<textarea id="cfg-wa-late" class="ts-textarea" rows="4" required>' + esc(tpls.late) + '</textarea>' +
                        '</div>' +
                        '<div class="ts-form-group">' +
                            '<label class="ts-label">Peringatan Alpha (Gunakan: [Ortu], [Siswa], [Bimbel], [Total])</label>' +
                            '<textarea id="cfg-wa-alpha" class="ts-textarea" rows="4" required>' + esc(tpls.alpha) + '</textarea>' +
                        '</div>' +
                        '<div class="ts-form-group">' +
                            '<label class="ts-label">Tagihan SPP Belum Lunas (Gunakan: [Ortu], [Siswa], [Bimbel], [Program], [Periode], [TotalTagihan])</label>' +
                            '<textarea id="cfg-wa-spp" class="ts-textarea" rows="5" required>' + esc(tpls.sppReminder) + '</textarea>' +
                        '</div>' +
                        '<div style="display:flex; justify-content:flex-end; margin-top:12px;">' +
                            '<button type="submit" class="ts-btn ts-btn-primary ts-btn-sm">💾 Simpan Template WA</button>' +
                        '</div>' +
                    '</form>' +
                '</div>';
        } else if (_setSubTab === "wifi" && canTab("wifi")) {
            var gps = cfg.gps || { enabled: false, lat: 1.0456, lng: 103.9721, radiusMeters: 100 };
            
            bodyHtml =
                '<div class="ts-card" style="max-width:600px; border-color:var(--ts-teal);">' +
                    '<h3 style="margin:0 0 8px; font-size:17px;">📍 Pelacak GPS Radius 100 Meter Bimbel</h3>' +
                    '<p class="ts-text-muted" style="margin-top:0;">Wajibkan Admin, Full Timer, &amp; Tutor berada dalam radius bimbel saat menekan tombol Check-in / Check-out / Absensi.</p>' +
                    '<form onsubmit="window.tsManager.saveGpsConfig(event)">' +
                        '<div class="portal-form-grid">' +
                            '<div class="ts-form-group"><label class="ts-label">Latitude Bimbel *</label><input type="number" step="any" id="cfg-gps-lat" class="ts-input" value="' + esc(gps.lat) + '" required></div>' +
                            '<div class="ts-form-group"><label class="ts-label">Longitude Bimbel *</label><input type="number" step="any" id="cfg-gps-lng" class="ts-input" value="' + esc(gps.lng) + '" required></div>' +
                        '</div>' +
                        '<div class="ts-form-group"><label class="ts-label">Radius Maksimal (Meter)</label><input type="number" id="cfg-gps-radius" class="ts-input" min="20" max="1000" value="' + (gps.radiusMeters || 100) + '" required></div>' +
                        '<label style="display:flex; align-items:center; gap:8px; font-size:12.5px; font-weight:700; margin-bottom:14px; cursor:pointer;"><input type="checkbox" id="cfg-gps-enabled" ' + (gps.enabled ? "checked" : "") + '> Aktifkan Kunci Lokasi GPS (Radius ' + (gps.radiusMeters || 100) + 'm)</label>' +
                        '<div style="display:flex; gap:8px; flex-wrap:wrap;">' +
                            '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsManager.captureCurrentGpsLocation()">🎯 Ambil Koordinat Lokasi Saat Ini</button>' +
                            '<button type="submit" class="ts-btn ts-btn-success ts-btn-sm">💾 Simpan GPS</button>' +
                        '</div>' +
                    '</form>' +
                '</div>';
        } else if (_setSubTab === "akun" && isManager) {
            var uRows = Object.keys(users).map(function(k, idx) {
                var u = users[k], isAct = u.active !== false;
                return '<tr>' +
                    '<td>' + (idx + 1) + '</td>' +
                    '<td><strong>' + esc(u.nama) + '</strong><div class="ts-text-muted" style="font-size:11px;"><code>' + esc(u.username) + '</code></div></td>' +
                    '<td><span class="ts-badge ts-badge-brown">' + esc(u.role.toUpperCase()) + '</span></td>' +
                    '<td><span class="ts-badge ' + (isAct ? "ts-badge-green" : "ts-badge-red") + '">' + (isAct ? "Aktif" : "Nonaktif") + '</span></td>' +
                    '<td><div style="display:flex; gap:5px; flex-wrap:wrap;">' +
                        '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsManager.openFormAkunStaf(\'' + esc(u.username) + '\')">✏️ Edit Akun &amp; Sandi</button>' +
                        (u.role !== "manager" ? '<button type="button" class="ts-btn ts-btn-gold ts-btn-xs" onclick="window.tsSiswaMutasi && window.tsSiswaMutasi.openFormTutor(\'' + esc(u.username) + '\')" title="Atur tarif honor dan jam kerja khusus">⏰ Shift / Tarif</button>' : '') +
                        '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsManager.toggleUserActive(\'' + esc(u.username) + '\')">' + (isAct ? "Nonaktifkan" : "Aktifkan") + '</button>' +
                    '</div></td>' +
                '</tr>';
            }).join("");

            bodyHtml =
                '<div class="portal-toolbar"><div><strong>Manajemen Akun Tim &amp; Kata Sandi</strong><div class="ts-text-muted" style="font-size:12px;">Tersinkron 2 arah dengan Data Tutor &amp; Staf. Klik "⏰ Shift / Tarif" untuk mengatur jadwal kerja dan honor.</div></div><button type="button" class="ts-btn ts-btn-primary ts-btn-sm" onclick="window.tsManager.openFormAkunStaf()">➕ Tambah Akun Tim</button></div>' +
                '<div class="ts-table-wrap"><table class="ts-table"><thead><tr><th style="width:40px;">No</th><th>Nama &amp; User</th><th>Peran</th><th>Status</th><th>Aksi</th></tr></thead><tbody>' + uRows + '</tbody></table></div>';
        }
         else if (_setSubTab === "backup" && canTab("backup")) {
            var pendingRst = getPendingResetRecord();
            var pendingBox = pendingRst
                ? '<div style="margin-top:10px; padding:9px 11px; background:#FFF7EA; border:1px dashed #F58A1F; border-radius:10px; font-size:11.5px; color:#8A4300;">' +
                    '⏳ <b>Menunggu Klik Link Verifikasi</b> dari <b>' + esc(pendingRst.email) + '</b>.<br>' +
                    '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" style="margin-top:6px;" onclick="window.tsManager.cancelPendingReset()">✕ Batalkan Permintaan</button>' +
                  '</div>'
                : '';

            bodyHtml =
                '<div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(300px, 1fr)); gap:16px;">' +
                    '<div class="ts-card"><h3 style="margin:0 0 8px;">📥 Unduh Backup (.JSON)</h3><p class="ts-text-muted">Simpan seluruh data Trika Sentia ke komputer.</p><button type="button" class="ts-btn ts-btn-success" onclick="window.tsManager.downloadBackupJson()">💾 Download Backup</button></div>' +
                    '<div class="ts-card"><h3 style="margin:0 0 8px;">♻️ Restore Backup</h3><p class="ts-text-muted">Pulihkan data dari file cadangan JSON.</p><input type="file" id="ts-restore-file" accept=".json" style="display:none;" onchange="window.tsManager.restoreBackupJson(this)"><button type="button" class="ts-btn ts-btn-brown" onclick="document.getElementById(\'ts-restore-file\').click()">📤 Pilih File (.JSON)</button></div>' +
                    '<div class="ts-card" style="border-color:#F5B8B2; background:#FFF8F7;">' +
                        '<h3 style="margin:0 0 8px; color:#B83227;">🔄 Reset Data Sistem (Wajib Verifikasi Gmail)</h3>' +
                        '<p class="ts-text-muted" style="margin-bottom:10px;">Reset terkunci sampai link verifikasi yang dikirim ke <b>' + esc(cfg.resetVerifyEmail || RESET_TARGET_EMAIL) + '</b> diklik.</p>' +
                        '<button type="button" class="ts-btn ts-btn-danger ts-btn-sm" onclick="window.tsManager.resetSeedData()">📧 Kirim Link Verifikasi Reset</button>' +
                        pendingBox +
                        '<form onsubmit="window.tsManager.saveResetWebhookConfig(event)" style="margin-top:12px; padding-top:10px; border-top:1px dashed #F5B8B2;">' +
                            '<label class="ts-label" style="font-size:11px; color:#8A4300;">URL Pengirim Email Otomatis (Google Apps Script — Opsional)</label>' +
                            '<div style="display:flex; gap:6px;">' +
                                '<input type="url" id="cfg-reset-webhook" class="ts-input" style="padding:6px 9px; font-size:11.5px;" value="' + esc(cfg.resetEmailWebhookUrl || "") + '" placeholder="https://script.google.com/macros/s/.../exec">' +
                                '<button type="submit" class="ts-btn ts-btn-outline ts-btn-xs">💾</button>' +
                            '</div>' +
                        '</form>' +
                    '</div>' +
                '</div>';
        } else if (_setSubTab === "konten") {
            window.tsManager.saveWebContent = function(e) {
                e.preventDefault();
                var dbCfg = window.tsDB.get("config");
                dbCfg.aboutTitle = document.getElementById("cfg-about-title").value.trim();
                dbCfg.aboutText = document.getElementById("cfg-about-text").value.trim();
                dbCfg.visiText = document.getElementById("cfg-visi").value.trim();
                dbCfg.misiText = document.getElementById("cfg-misi").value.trim();
                window.tsDB.set("config", dbCfg);
                window.tsApp.toast("Teks Tentang Kami & Visi Misi berhasil disimpan!", "success");
                rerenderSet();
            };

            var formWebContentHtml = 
                '<div class="ts-card" style="margin-bottom:22px;">' +
                    '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">' +
                        '<h3 style="margin:0; font-size:16.5px;">📝 Teks "Tentang Kami" &amp; "Visi Misi"</h3>' +
                        '<span class="ts-badge ts-badge-green">Otomatis Update ke Web</span>' +
                    '</div>' +
                    '<form onsubmit="window.tsManager.saveWebContent(event)">' +
                        '<div class="ts-form-group"><label class="ts-label">Judul Tentang Kami *</label><input type="text" id="cfg-about-title" class="ts-input" value="' + esc(cfg.aboutTitle || "") + '" required></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Deskripsi Tentang Kami *</label><textarea id="cfg-about-text" class="ts-textarea" rows="3" required>' + esc(cfg.aboutText || "") + '</textarea></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Teks Visi Kami *</label><textarea id="cfg-visi" class="ts-textarea" rows="2" required>' + esc(cfg.visiText || "") + '</textarea></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Teks Misi (Pisahkan setiap poin misi dengan baris baru / Enter) *</label><textarea id="cfg-misi" class="ts-textarea" rows="4" required>' + esc(cfg.misiText || "") + '</textarea></div>' +
                        '<div style="display:flex; justify-content:flex-end;"><button type="submit" class="ts-btn ts-btn-primary ts-btn-sm">💾 Simpan Teks Profil</button></div>' +
                    '</form>' +
                '</div>';

            var testiList = window.tsDB.get("testimonials") || [];
            var faqList = window.tsDB.get("faqs") || [];

            var testiRows = testiList.map(function(t, idx) {
                return '<tr>' +
                    '<td>' + (idx + 1) + '</td>' +
                    '<td><strong>' + esc(t.nama) + '</strong><div class="ts-text-muted" style="font-size:11px;">' + esc(t.peran) + '</div></td>' +
                    '<td style="color:#F59E0B; white-space:nowrap;">' + "★".repeat(Math.min(5, Math.max(1, Number(t.rating) || 5))) + '</td>' +
                    '<td style="font-size:12px;">' + esc(t.isi) + '</td>' +
                    '<td><div style="display:flex; gap:5px;"><button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsManager.openFormTestimoni(\'' + esc(t.id) + '\')">✏️</button><button type="button" class="ts-btn ts-btn-danger ts-btn-xs" onclick="window.tsManager.deleteTestimoni(\'' + esc(t.id) + '\')">🗑️</button></div></td>' +
                '</tr>';
            }).join("");

            var faqRows = faqList.map(function(f, idx) {
                return '<tr>' +
                    '<td>' + (idx + 1) + '</td>' +
                    '<td><strong>' + esc(f.q) + '</strong><div class="ts-text-muted" style="font-size:12px; margin-top:2px;">' + esc(f.a) + '</div></td>' +
                    '<td><div style="display:flex; gap:5px;"><button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsManager.openFormFaq(' + idx + ')">✏️</button><button type="button" class="ts-btn ts-btn-danger ts-btn-xs" onclick="window.tsManager.deleteFaq(' + idx + ')">🗑️</button></div></td>' +
                '</tr>';
            }).join("");

            bodyHtml =
                formWebContentHtml +
                '<div class="portal-toolbar"><div><strong>💬 Testimoni Orang Tua (Tampil di Web Publik)</strong></div><button type="button" class="ts-btn ts-btn-primary ts-btn-sm" onclick="window.tsManager.openFormTestimoni()">➕ Tambah Testimoni</button></div>' +
                '<div class="ts-table-wrap" style="margin-bottom:22px;"><table class="ts-table"><thead><tr><th>No</th><th>Orang Tua</th><th>Rating</th><th>Isi Testimoni</th><th>Aksi</th></tr></thead><tbody>' +
                (testiRows || '<tr><td colspan="5" class="ts-text-center" style="padding:20px;">Belum ada testimoni.</td></tr>') + '</tbody></table></div>' +

                '<div class="portal-toolbar"><div><strong>❓ Daftar FAQ (Pertanyaan Umum di Web Publik)</strong></div><button type="button" class="ts-btn ts-btn-brown ts-btn-sm" onclick="window.tsManager.openFormFaq()">➕ Tambah FAQ</button></div>' +
                '<div class="ts-table-wrap"><table class="ts-table"><thead><tr><th style="width:45px;">No</th><th>Pertanyaan &amp; Jawaban</th><th style="width:100px;">Aksi</th></tr></thead><tbody>' +
                (faqRows || '<tr><td colspan="3" class="ts-text-center" style="padding:20px;">Belum ada FAQ.</td></tr>') + '</tbody></table></div>';
        } else if (_setSubTab === "simulasi" && canTab("simulasi")) {
            container.innerHTML = tabsHtml + '<div id="ts-simulasi-host"></div>';
            var simHost = document.getElementById("ts-simulasi-host");
            if (simHost && window.tsSimulasi && typeof window.tsSimulasi.render === "function") {
                window.tsSimulasi.render(simHost);
            }
            return;
        } else if (_setSubTab === "audit") {
            var logsArr = window.tsDB.get("auditLogs") || [];
            var auditRows = logsArr.map(function(lg, idx) {
                return '<tr>' +
                    '<td>' + (idx + 1) + '</td>' +
                    '<td style="white-space:nowrap; font-size:12px;"><b>' + esc(lg.timestamp) + '</b></td>' +
                    '<td><strong>' + esc(lg.actor) + '</strong> <span class="ts-badge ts-badge-brown" style="font-size:10px;">' + esc(lg.role) + '</span></td>' +
                    '<td><span class="ts-badge ts-badge-orange">' + esc(lg.action) + '</span></td>' +
                    '<td style="font-size:12px;">' + esc(lg.detail) + '</td>' +
                '</tr>';
            }).join("");

            bodyHtml =
                '<div class="portal-toolbar"><div><strong>🕵️ Audit Log Aktivitas Penting (Khusus Manager)</strong><div class="ts-text-muted" style="font-size:12px;">Merekam otomatis perubahan diskon SPP, pembatalan lunas, bayar multi-bulan, cancel kelas, honor, dan perubahan akun.</div></div>' +
                (logsArr.length > 0 ? '<button type="button" class="ts-btn ts-btn-danger ts-btn-sm" onclick="window.tsManager.clearAuditLogs()">🗑️ Bersihkan Log</button>' : '') + '</div>' +
                '<div class="ts-table-wrap"><table class="ts-table"><thead><tr><th>No</th><th>Waktu</th><th>Pelaku</th><th>Aksi</th><th>Detail</th></tr></thead><tbody>' +
                (auditRows || '<tr><td colspan="5" class="ts-text-center" style="padding:24px; color:var(--ts-muted);">Belum ada catatan aktivitas penting.</td></tr>') + '</tbody></table></div>';
        }

        container.innerHTML = tabsHtml + bodyHtml;
    };

    // =====================================================================
    // AUTO-HOOK: TOMBOL ROOM DOKUMENTASI DI "SESIKU" & KUNCI EDIT SISWA FULL TIMER
    // =====================================================================
    function applySesikuAndFullTimerGuards() {
        var user = (window.tsAuth && typeof window.tsAuth.getUser === "function") ? window.tsAuth.getUser() : null;
        if (!user) return;

        // 1. Suntikkan tombol "📸 Room Dokumentasi" saat berada di tab Sesiku
        var activeTab = (window.tsApp && typeof window.tsApp.getActiveTab === "function") ? window.tsApp.getActiveTab() : "";
        var mainCont = document.getElementById("portal-main-content");
        if (mainCont && (activeTab === "sesiku" || mainCont.innerHTML.indexOf("Rencana Pembelajaran") !== -1 || mainCont.innerHTML.indexOf("Mood Tracker") !== -1)) {
            if (!document.getElementById("ts-btn-sesiku-dokumentasi")) {
                var bar = document.createElement("div");
                bar.id = "ts-btn-sesiku-dokumentasi";
                bar.style.cssText = "display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; background:#FFF4E5; border:1.5px solid var(--ts-orange); border-radius:14px; padding:10px 16px; margin-bottom:16px;";
                bar.innerHTML =
                    '<div style="font-size:13px; color:var(--ts-brown);"><strong>📸 Room Dokumentasi Kelas &amp; Kegiatan</strong> — ' +
                        (user.role === "manager" || user.role === "admin" ? "Akses semua file dokumentasi tim." : "Upload &amp; lihat file dokumentasi yang Anda unggah.") +
                    '</div>' +
                    '<button type="button" class="ts-btn ts-btn-primary ts-btn-sm" onclick="window.tsManager.openRoomDokumentasiFromSesiku()">📸 Buka Room Dokumentasi</button>';
                mainCont.insertBefore(bar, mainCont.firstChild);
            }
        }

        // 2. Kunci & sembunyikan fitur Edit/Tambah/Hapus/Mutasi Data Siswa jika login sebagai Full Timer
        if (user.role === "fulltimer") {
            if (window.tsSiswaMutasi && !window.tsSiswaMutasi.__ftLocked) {
                window.tsSiswaMutasi.__ftLocked = true;
                ["openFormSiswa", "saveSiswa", "deleteSiswa", "openMutasiModal", "saveMutasi", "promoteWaitingList"].forEach(function(fnName) {
                    if (typeof window.tsSiswaMutasi[fnName] === "function") {
                        var origFn = window.tsSiswaMutasi[fnName];
                        window.tsSiswaMutasi[fnName] = function() {
                            var curUser = window.tsAuth.getUser();
                            if (curUser && curUser.role === "fulltimer") {
                                window.tsApp.toast("🔒 Akun Full Timer hanya dapat melihat data siswa (tidak dapat mengedit).", "error");
                                return;
                            }
                            return origFn.apply(this, arguments);
                        };
                    }
                });
            }
            if (mainCont) {
                mainCont.querySelectorAll('button[onclick*="tsSiswaMutasi.openFormSiswa"], button[onclick*="tsSiswaMutasi.deleteSiswa"], button[onclick*="tsSiswaMutasi.openMutasiModal"]').forEach(function(btn) {
                    btn.style.display = "none";
                });
            }
        }
    }

    setInterval(applySesikuAndFullTimerGuards, 350);
})();