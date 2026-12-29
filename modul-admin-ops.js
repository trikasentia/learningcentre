/* =========================================================================
   TRIKA SENTIA — MODUL OPERASIONAL ADMIN, FULL TIMER, & PANTAUAN MANAGER
   1. Check-in & Check-out dengan Pelacak GPS Radius 100m + Wi-Fi Trika
   2. Pulang sebelum jam yang ditetapkan Manager -> status abu-abu
      "Menunggu Konfirmasi Manager" -> Persetujuan di akun Manager
   3. Kalender Harian Pribadi (15 Menit): sinkron jadwal dari Manager/Admin
      + slot kosong dapat diisi ketikan & foto kegiatan
   4. Daily Task Checklist (+ Foto Bukti) & Daily Report
   ========================================================================= */

(function() {
    var _subTab = "harian";
    var _calDate = "";
    var _calViewUser = "";
    var _pantauMode = "TODAY"; // "TODAY" atau "WEEK"
    var _draftCalPhoto = "";
    var _draftCalTodos = [];

    var ROW_HEIGHT_15M = 22;

    function getNowHHMM() {
        var d = new Date();
        return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
    }

    function getLogKey(dateStr, username) {
        return dateStr + "__" + username;
    }

    function ensureTodayLog(user) {
        var today = window.tsApp.getTodayISO();
        var logs = window.tsDB.get("adminDailyLogs") || {};
        var key = getLogKey(today, user.username);
        var changed = false;
        if (!logs[key]) {
            logs[key] = {
                date: today,
                username: user.username,
                nama: user.nama,
                tasks: {},
                customTasks: [],
                routineHydrated: false,
                dailyReport: "",
                reportSavedAt: ""
            };
            changed = true;
        }
        if (!Array.isArray(logs[key].customTasks)) {
            logs[key].customTasks = [];
            changed = true;
        }
        if (!logs[key].routineHydrated) {
            var users = window.tsDB.get("users") || {};
            var myTemplates = (users[user.username] && Array.isArray(users[user.username].customTaskTemplates))
                ? users[user.username].customTaskTemplates
                : [];
            myTemplates.forEach(function(txt, i) {
                var exists = logs[key].customTasks.some(function(ct) { return ct && ct.text === txt; });
                if (!exists) {
                    logs[key].customTasks.push({
                        id: "ct_" + Date.now() + "_" + i,
                        text: txt,
                        done: false,
                        photo: "",
                        doneAt: "",
                        isRoutine: true
                    });
                }
            });
            logs[key].routineHydrated = true;
            changed = true;
        }
        if (changed) window.tsDB.set("adminDailyLogs", logs);
        return { key: key, logs: logs, current: logs[key] };
    }

    function compressProofImage(file, cb) {
        if (!file) return cb("");
        var reader = new FileReader();
        reader.onload = function(e) {
            var img = new Image();
            img.onload = function() {
                var w = img.width;
                var h = img.height;
                var maxW = 560;
                if (w > maxW) {
                    h = Math.round(h * (maxW / w));
                    w = maxW;
                }
                var canvas = document.createElement("canvas");
                canvas.width = Math.max(1, w);
                canvas.height = Math.max(1, h);
                var ctx = canvas.getContext("2d");
                ctx.fillStyle = "#ffffff";
                ctx.fillRect(0, 0, canvas.width, canvas.height);
                ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                cb(canvas.toDataURL("image/jpeg", 0.65));
            };
            img.onerror = function() { cb(""); };
            img.src = e.target.result;
        };
        reader.onerror = function() { cb(""); };
        reader.readAsDataURL(file);
    }

    function compressTaskProofMax(file) {
        return new Promise(function(resolve, reject) {
            if (!file) return reject(new Error("File foto tidak ditemukan."));
            var reader = new FileReader();
            reader.onload = function(e) {
                var img = new Image();
                img.onload = function() {
                    var w = img.width || 1;
                    var h = img.height || 1;
                    var maxDim = 380;
                    if (w > maxDim || h > maxDim) {
                        var ratio = Math.min(maxDim / w, maxDim / h);
                        w = Math.max(1, Math.round(w * ratio));
                        h = Math.max(1, Math.round(h * ratio));
                    }
                    var canvas = document.createElement("canvas");
                    canvas.width = w;
                    canvas.height = h;
                    var ctx = canvas.getContext("2d");
                    ctx.fillStyle = "#ffffff";
                    ctx.fillRect(0, 0, w, h);
                    ctx.drawImage(img, 0, 0, w, h);

                    if (canvas.toBlob) {
                        canvas.toBlob(function(blob) {
                            if (blob) resolve(blob);
                            else resolve(canvas.toDataURL("image/jpeg", 0.30));
                        }, "image/jpeg", 0.30);
                    } else {
                        resolve(canvas.toDataURL("image/jpeg", 0.30));
                    }
                };
                img.onerror = function() { reject(new Error("File gambar tidak valid.")); };
                img.src = e.target.result;
            };
            reader.onerror = function() { reject(new Error("Gagal membaca file foto.")); };
            reader.readAsDataURL(file);
        });
    }

    async function uploadTaskProofToCloudinary(file) {
        var compressed = await compressTaskProofMax(file);
        var cfg = (window.tsDB && window.tsDB.get("config")) || {};
        var cl = cfg.cloudinary || {};
        var cloudName = cl.cloudName || "gftacjon";
        var uploadPreset = cl.uploadPreset || "trika_preset";

        var fd = new FormData();
        if (typeof compressed === "string") {
            fd.append("file", compressed);
        } else {
            fd.append("file", compressed, "bukti_task_" + Date.now() + ".jpg");
        }
        fd.append("upload_preset", uploadPreset);

        var res = await fetch("https://api.cloudinary.com/v1_1/" + cloudName + "/image/upload", {
            method: "POST",
            body: fd
        });
        var data = await res.json().catch(function() { return {}; });
        if (!res.ok || !data || !data.secure_url) {
            throw new Error((data && data.error && data.error.message) ? data.error.message : ("HTTP " + res.status));
        }
        return data.secure_url;
    }

    function build15MinOptions(selectedVal) {
        var html = "";
        for (var m = 8 * 60; m <= 20 * 60 + 45; m += 15) {
            var lbl = window.tsDB.minutesToTime(m);
            html += '<option value="' + lbl + '"' + (lbl === selectedVal ? " selected" : "") + '>' + lbl + ' WIB</option>';
        }
        return html;
    }

    function renderEarlyBadge(rec) {
        if (!rec || !rec.earlyCheckoutStatus) return "";
        if (rec.earlyCheckoutStatus === "pending") {
            return '<span style="display:inline-flex; align-items:center; gap:5px; padding:4px 10px; border-radius:999px; font-size:11px; font-weight:700; background:#E5E7EB; color:#4B5563; border:1px solid #9CA3AF;">⏳ Menunggu Konfirmasi Manager</span>';
        }
        if (rec.earlyCheckoutStatus === "approved") {
            return '<span class="ts-badge ts-badge-green">✅ Pulang Cepat Disetujui</span>';
        }
        if (rec.earlyCheckoutStatus === "rejected") {
            return '<span class="ts-badge ts-badge-red">❌ Pulang Cepat Ditolak</span>';
        }
        return "";
    }

    function rerender() {
        var activeTab = (window.tsApp && typeof window.tsApp.getActiveTab === "function") ? window.tsApp.getActiveTab() : "";
        if (activeTab === "dashboard") {
            window.tsApp.openPortalTab("dashboard");
            return;
        }
        var cont = document.getElementById("portal-main-content");
        if (cont) window.renderTabAdminOps(cont);
    }

    window.tsAdminOps = {
        setSubTab: function(tab) {
            _subTab = tab;
            rerender();
        },

        setCalFilter: function(dateVal, userVal, modeVal) {
            if (dateVal !== null && dateVal !== undefined) _calDate = dateVal;
            if (userVal !== null && userVal !== undefined) _calViewUser = userVal;
            if (modeVal !== null && modeVal !== undefined) _pantauMode = modeVal;
            rerender();
        },

        // Modal Detail Blok Jadwal Mengajar saat Manager mengklik blok pada kalender Pantau Karyawan (Sinkron V5)
        openScheduleDetailForManager: function(slotId, dateStr, employeeUsername, overrideId) {
            var effList = window.tsDB.getEffectiveSessionsForDate(dateStr);
            var slot = effList.find(function(s) {
                return overrideId ? (s.overrideId === overrideId) : (s.baseScheduleId === slotId && !s.isOverride);
            });
            if (!slot) {
                var raw = (window.tsDB.get("schedules") || []).find(function(s) { return s.id === slotId; });
                if (!raw) return;
                slot = Object.assign({}, raw, { baseScheduleId: raw.id, occurrenceDate: dateStr, overrideId: "" });
            }

            var esc = window.tsApp.escapeHtml;
            var staffMap = window.tsDB.getStaffNameMap();
            var q = window.tsDB.getSessionQuota(slot);
            var teamNames = window.tsDB.getSlotTutors(slot).map(function(u) { return staffMap[u] || u; }).join(", ");
            var sesiLabel = window.tsDB.getScheduleLabel(slot);

            var recId = "att_" + slot.baseScheduleId + "_" + dateStr + (slot.overrideId ? "_" + slot.overrideId : "");
            var attSess = (window.tsDB.get("attendanceSessions") || []).find(function(a) {
                return a.id === recId || (a.slotId === slot.baseScheduleId && a.date === dateStr);
            });

            var attInfoHtml = slot.isCancelled
                ? '<span class="cancel-pill-tag">' + esc(slot.cancelBadge) + '</span> <span class="ts-text-muted" style="font-size:12px;">' + esc(slot.cancelReason || "-") + '</span>'
                : '<span class="ts-badge ts-badge-orange">⏳ Presensi mengajar tanggal ini belum diisi</span>';

            if (!slot.isCancelled && attSess && attSess.records) {
                var cH = 0, cS = 0, cI = 0, cA = 0;
                Object.keys(attSess.records).forEach(function(sid) {
                    var v = attSess.records[sid];
                    if (v === "H") cH++; else if (v === "S") cS++; else if (v === "I") cI++; else if (v === "A") cA++;
                });
                attInfoHtml = '<span class="ts-badge ts-badge-green">✅ Presensi Tersimpan (' + esc(attSess.savedBy) + ')</span>' +
                    '<div style="font-size:12.5px; margin-top:6px;">Hadir: <b>' + cH + '</b> • Sakit: <b>' + cS + '</b> • Izin: <b>' + cI + '</b> • Alpha: <b style="color:var(--ts-coral);">' + cA + '</b>' + (attSess.allAbsent ? ' (0.5 Sesi)' : ' (1 Sesi Penuh)') + '</div>';
            }

            var jrnHtml = (attSess && (attSess.mapel || attSess.judulMateri))
                ? '<div style="background:var(--ts-cream); border:1px solid var(--ts-border); border-radius:10px; padding:10px 12px; font-size:12.5px;">' +
                    '<div><b>Mata Pelajaran:</b> ' + esc(attSess.mapel || "-") + '</div>' +
                    '<div><b>Judul Materi:</b> ' + esc(attSess.judulMateri || "-") + '</div>' +
                    (attSess.topik ? '<div><b>Topik:</b> ' + esc(attSess.topik) + '</div>' : '') +
                    '<div class="ts-text-muted" style="margin-top:3px;">' + esc(attSess.keterangan || "-") + '</div>' +
                    (attSess.foto ? '<img src="' + esc(attSess.foto) + '" style="max-height:150px; border-radius:8px; margin-top:8px;">' : '') +
                  '</div>'
                : '<div class="ts-text-muted" style="font-size:12.5px;">Belum ada catatan materi untuk tanggal ini.</div>';

            var bodyHtml =
                '<div style="display:flex; gap:6px; flex-wrap:wrap; margin-bottom:12px;">' +
                    '<span class="ts-badge ts-badge-brown">📅 ' + esc(slot.hari) + ', ' + window.tsApp.formatTanggalIndo(dateStr) + '</span>' +
                    '<span class="ts-badge ts-badge-orange">⏰ ' + esc(slot.jamMulai) + '–' + window.tsDB.getSlotEndTime(slot) + ' (' + window.tsDB.formatDurasiLabel(slot.durasiMenit) + ')</span>' +
                    '<span class="ts-badge ts-badge-blue">🏠 ' + esc(slot.ruangan || "-") + '</span>' +
                    (slot.isOverride ? '<span class="' + (slot.isSwapOverride ? "swap-pill-tag" : "override-pill-tag") + '">' + esc(slot.overrideBadge) + '</span>' : '') +
                '</div>' +
                '<div class="ts-card" style="padding:12px 14px; margin-bottom:12px; font-size:13px;">' +
                    '<div><b>Program &amp; Kelas:</b> ' + esc(sesiLabel) + '</div>' +
                    '<div><b>Tim Pengajar:</b> ' + esc(teamNames) + '</div>' +
                    '<div><b>Jumlah Siswa Aktif:</b> ' + q.filled + ' / ' + q.max + ' siswa</div>' +
                '</div>' +
                '<div style="margin-bottom:12px;"><strong style="font-size:13px; display:block; margin-bottom:6px;">📋 Status Presensi Siswa</strong>' + attInfoHtml + '</div>' +
                '<div style="margin-bottom:14px;"><strong style="font-size:13px; display:block; margin-bottom:6px;">📖 Catatan Materi &amp; Jurnal</strong>' + jrnHtml + '</div>' +
                '<div style="display:flex; justify-content:flex-end; gap:8px;">' +
                    '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsApp.closeModal(\'modal-ts-dynamic\')">Tutup</button>' +
                    '<button type="button" class="ts-btn ts-btn-primary ts-btn-sm" onclick="window.tsApp.closeModal(\'modal-ts-dynamic\'); window.tsApp.openAbsensiFromSchedule(\'' + esc(slot.baseScheduleId) + '\', \'' + esc(dateStr) + '\', \'' + esc(slot.overrideId || '') + '\')">📝 Buka Presensi Mengajar</button>' +
                '</div>';

            window.tsApp.openDynamicModal("📌 Detail Jadwal — " + esc(staffMap[employeeUsername] || employeeUsername), bodyHtml, 600);
        },

        // === CHECK-IN / CHECK-OUT (GPS RADIUS 100m + WI-FI + IZIN PULANG CEPAT) ===
        handleCheckInOut: async function(actionType) {
            var self = this;
            var user = window.tsAuth.getUser();
            if (!user) return;

            // 1. Validasi GPS Radius 100 meter dari bimbel
            window.tsApp.toast("Memeriksa lokasi GPS & jaringan...", "");
            var gpsCheck = await window.tsNetwork.verifyGpsRadius();
            if (!gpsCheck.allowed) {
                window.tsApp.dialog("alert", "📍 Di Luar Radius GPS Bimbel", gpsCheck.message, "");
                return;
            }

            // 2. Validasi Wi-Fi Trika / Mode Darurat
            var netCheck = await window.tsNetwork.verifyAttendanceAccess();
            if (!netCheck.allowed && netCheck.needPin) {
                window.tsApp.dialog("prompt", "⚡ Verifikasi Mode Darurat", netCheck.message + "\n\nMasukkan 4 digit PIN Darurat:", "", async function(pinVal) {
                    if (pinVal === null) return;
                    var recheck = await window.tsNetwork.verifyAttendanceAccess(pinVal);
                    if (!recheck.allowed) {
                        window.tsApp.toast("PIN Darurat salah.", "error");
                        return;
                    }
                    self.proceedCheckInOut(actionType, recheck, gpsCheck);
                });
                return;
            }

            if (!netCheck.allowed) {
                window.tsApp.dialog("alert", "⛔ Check-in/Check-out Dibatasi", netCheck.message, "");
                return;
            }

            this.proceedCheckInOut(actionType, netCheck, gpsCheck);
        },

        proceedCheckInOut: function(actionType, netInfo, gpsInfo, skipMoodPrompt) {
            var self = this;
            var user = window.tsAuth.getUser();

            if (actionType === "in") {
                this.commitCheckInOut("in", netInfo, gpsInfo, false, "");
                return;
            }

            if (!skipMoodPrompt && window.tsApp && typeof window.tsApp.openCheckoutMoodPrompt === "function") {
                window.tsApp.openCheckoutMoodPrompt(function() {
                    self.proceedCheckInOut("out", netInfo, gpsInfo, true);
                });
                return;
            }

            // Cek apakah pulang lebih cepat dari jadwal HARI INI (misal Senin-Jumat vs Sabtu berbeda)
            var todayISO = window.tsApp.getTodayISO();
            var todayShift = window.tsDB.getUserWorkShiftForDay(user, todayISO);
            var nowHHMM = getNowHHMM();
            var schedOut = todayShift.end || user.checkoutTime || (user.role === "fulltimer" ? "20:00" : "18:00");
            var isEarly = (user.role === "admin" || user.role === "fulltimer") &&
                todayShift.active &&
                (window.tsDB.timeToMinutes(nowHHMM) < window.tsDB.timeToMinutes(schedOut));

            if (isEarly) {
                window.tsApp.dialog(
                    "prompt",
                    "⏳ Check-out Lebih Awal dari Jadwal (" + todayShift.dayName + ")",
                    "Jam pulang Anda pada hari " + todayShift.dayName + " adalah " + schedOut + " WIB (sekarang pukul " + nowHHMM + " WIB).\n\nTuliskan alasan pulang lebih cepat agar dikirim ke Manager untuk konfirmasi:",
                    "",
                    function(reason) {
                        if (reason === null) return;
                        var cleanReason = String(reason || "").trim() || "Pulang lebih awal";
                        self.commitCheckInOut("out", netInfo, gpsInfo, true, cleanReason);
                    }
                );
                return;
            }

            // Ingatkan jika Daily Report belum diisi
            var logPack = ensureTodayLog(user);
            if (!logPack.current.dailyReport || !logPack.current.dailyReport.trim()) {
                window.tsApp.dialog("confirm", "Daily Report Belum Diisi", "Anda belum menyimpan Daily Report hari ini. Tetap lakukan Check-out sekarang?", "", function(ok) {
                    if (ok) self.commitCheckInOut("out", netInfo, gpsInfo, false, "");
                });
                return;
            }

            this.commitCheckInOut("out", netInfo, gpsInfo, false, "");
        },

        commitCheckInOut: function(actionType, netInfo, gpsInfo, isEarly, earlyReason) {
            var user = window.tsAuth.getUser();
            var today = window.tsApp.getTodayISO();
            var nowTime = getNowHHMM();
            var list = window.tsDB.get("adminCheckins") || [];
            var recId = "admchk_" + today + "_" + user.username;
            var idx = list.findIndex(function(x) { return x.id === recId; });
            var locNote = (gpsInfo && gpsInfo.distance !== null ? "📍 GPS " + gpsInfo.distance + "m" : (gpsInfo.label || "📍 Lolos GPS"));

            var shiftToday = window.tsDB.getUserWorkShiftForDay(user, today);
            var todayOutStr = shiftToday.active ? shiftToday.end : "Lembur/Libur";

            if (actionType === "in") {
                var lateMinutes = 0;
                if (shiftToday.active && shiftToday.start) {
                    var diffMin = window.tsDB.timeToMinutes(nowTime) - window.tsDB.timeToMinutes(shiftToday.start);
                    if (diffMin > 0) lateMinutes = diffMin;
                }
                var newRec = {
                    id: recId,
                    date: today,
                    username: user.username,
                    nama: user.nama,
                    role: user.role,
                    scheduledCheckIn: shiftToday.active ? shiftToday.start : "Libur/Lembur",
                    scheduledCheckout: todayOutStr,
                    checkIn: nowTime,
                    checkOut: "",
                    lateMinutes: lateMinutes,
                    networkIn: locNote + (lateMinutes > 0 ? " • ⚠️ Terlambat " + lateMinutes + " mnt" : " • ✅ Tepat Waktu"),
                    networkOut: "",
                    earlyCheckoutStatus: "",
                    earlyCheckoutReason: "",
                    earlyReviewedBy: ""
                };
                if (idx !== -1) list[idx].checkIn = list[idx].checkIn || nowTime;
                else list.unshift(newRec);
                window.tsDB.set("adminCheckins", list);
                window.tsApp.toast(
                    lateMinutes > 0
                        ? "Check-in berhasil pukul " + nowTime + " WIB (tercatat terlambat " + lateMinutes + " mnt)."
                        : "Check-in berhasil pada pukul " + nowTime + " WIB!",
                    lateMinutes > 0 ? "" : "success"
                );
            } else {
                if (idx === -1) {
                    window.tsApp.toast("Silakan Check-in terlebih dahulu sebelum Check-out.", "error");
                    return;
                }
                list[idx].checkOut = nowTime;
                list[idx].networkOut = locNote;
                list[idx].scheduledCheckout = todayOutStr || list[idx].scheduledCheckout || "18:00";
                if (isEarly) {
                    list[idx].earlyCheckoutStatus = "pending";
                    list[idx].earlyCheckoutReason = earlyReason || "Pulang lebih awal";
                    list[idx].earlyReviewedBy = "";
                    window.tsApp.toast("Check-out tercatat (" + nowTime + " WIB) — Menunggu Konfirmasi Manager.", "");
                } else {
                    list[idx].earlyCheckoutStatus = "";
                    window.tsApp.toast("Check-out berhasil pada pukul " + nowTime + " WIB!", "success");
                }
                window.tsDB.set("adminCheckins", list);
                window.tsApp.updateAlertBadge();
            }
            rerender();
        },

        // === PERSETUJUAN PULANG CEPAT (KHUSUS MANAGER) ===
        reviewEarlyCheckout: function(recId, decision) {
            if (!window.tsAuth.hasRole("manager")) return;
            var list = window.tsDB.get("adminCheckins") || [];
            var rec = list.find(function(x) { return x.id === recId; });
            if (!rec) return;
            var mgr = window.tsAuth.getUser();

            rec.earlyCheckoutStatus = decision; // "approved" atau "rejected"
            rec.earlyReviewedBy = mgr ? mgr.nama : "Manager";
            rec.earlyReviewedAt = getNowHHMM();

            // Jika ditolak, kosongkan checkOut agar staf bisa check-out lagi pada waktunya (atau tetap tercatat ditolak)
            window.tsDB.set("adminCheckins", list);
            window.tsApp.updateAlertBadge();
            window.tsApp.toast(
                decision === "approved"
                    ? "Izin pulang lebih cepat untuk " + rec.nama + " disetujui!"
                    : "Izin pulang lebih cepat untuk " + rec.nama + " ditolak.",
                decision === "approved" ? "success" : "error"
            );
            rerender();
        },

        // === POP-UP PANDUAN KHUSUS RUANG TUGAS HARIAN ===
        maybeShowDailyTaskGuide: function() {
            var user = window.tsAuth.getUser();
            if (!user) return;
            var storageKey = "trika_daily_task_guide_v1_" + user.username;
            if (localStorage.getItem(storageKey) === "1") return;
            if (window._tsDailyTaskGuideShownSession) return;
            var dynModal = document.getElementById("modal-ts-dynamic");
            if (dynModal && dynModal.style.display === "flex") return;

            window._tsDailyTaskGuideShownSession = true;
            var self = this;
            setTimeout(function() { self.openDailyTaskGuideModal(true); }, 180);
        },

        finishDailyTaskGuide: function(dontShowAgain) {
            var user = window.tsAuth.getUser();
            if (user && dontShowAgain) {
                localStorage.setItem("trika_daily_task_guide_v1_" + user.username, "1");
            }
            window.tsApp.closeModal("modal-ts-dynamic");
        },

        openDailyTaskGuideModal: function(isAuto) {
            var esc = window.tsApp.escapeHtml;
            var user = window.tsAuth.getUser();
            var greet = (window.tsDB && typeof window.tsDB.getStaffGreetingName === "function")
                ? window.tsDB.getStaffGreetingName(user)
                : (user ? user.nama : "Tim Trika");

            var html =
                '<div style="background:linear-gradient(135deg, #FFF9F2, #FCE7CC); border:1.5px solid var(--ts-orange); border-radius:14px; padding:12px 14px; margin-bottom:14px;">' +
                    '<div style="font-size:15px; font-weight:800; color:var(--ts-brown);">☑️ Panduan Ruang Tugas Harian — ' + esc(greet) + '</div>' +
                    '<div style="font-size:12px; color:var(--ts-brown); margin-top:3px;">Baca aturan singkat berikut sebelum mencentang tugas harian Anda.</div>' +
                '</div>' +
                '<div style="display:flex; flex-direction:column; gap:8px; font-size:12.5px;">' +
                    '<div class="ts-card" style="padding:10px 13px; border-left:4px solid var(--ts-orange);">' +
                        '<b>1. Wajib Foto Bukti Sebelum Centang:</b><br>' +
                        'Setiap tugas <b>hanya bisa dicentang</b> setelah menyertakan foto bukti. Jika Anda mengklik kotak centang saat belum ada foto, kamera/galeri akan otomatis terbuka.' +
                    '</div>' +
                    '<div class="ts-card" style="padding:10px 13px; border-left:4px solid var(--ts-teal);">' +
                        '<b>2. Kompresi Maksimal ke Cloud (Hemat &amp; Cepat):</b><br>' +
                        'Foto bukti otomatis dikompresi maksimal sebelum dikirim ke Cloudinary—cukup pastikan objek bukti terlihat (tidak perlu resolusi tinggi).' +
                    '</div>' +
                    '<div class="ts-card" style="padding:10px 13px; border-left:4px solid var(--ts-blue);">' +
                        '<b>3. Tugas Tambahan Pribadi (➕ Tugas Tambahan):</b><br>' +
                        'Anda dapat menambahkan pekerjaan khusus milik Anda sendiri (sekali jalan atau rutin tiap hari) di luar daftar wajib dari Manager.' +
                    '</div>' +
                    '<div class="ts-card" style="padding:10px 13px; border-left:4px solid var(--ts-brown);">' +
                        '<b>4. Daily Report &amp; Sinkron Riwayat Kerja:</b><br>' +
                        'Jangan lupa isi &amp; simpan <b>Daily Report</b> sebelum pulang. Seluruh checklist, foto bukti, dan laporan langsung tersinkron ke <b>Riwayat Kerja</b> &amp; pantauan Manager.' +
                    '</div>' +
                '</div>' +
                '<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-top:14px; flex-wrap:wrap;">' +
                    (isAuto
                        ? '<label style="display:inline-flex; align-items:center; gap:6px; font-size:12px; font-weight:700; color:var(--ts-muted); cursor:pointer;"><input type="checkbox" id="ts-dtask-guide-noshow" checked style="accent-color:var(--ts-orange);"> Jangan tampilkan otomatis lagi</label>'
                        : '<span class="ts-text-muted" style="font-size:11.5px;">💡 Dapat dibuka ulang kapan saja lewat tombol ℹ️ Panduan</span>') +
                    '<button type="button" class="ts-btn ts-btn-primary ts-btn-sm" onclick="window.tsAdminOps.finishDailyTaskGuide(' + (isAuto ? 'document.getElementById(\'ts-dtask-guide-noshow\').checked' : 'false') + ')">✅ Mengerti</button>' +
                '</div>';

            window.tsApp.openDynamicModal("📘 Penjelasan Ruang Tugas Harian", html, 580);
        },

        // === DAILY TASK CHECKLIST + WAJIB FOTO BUKTI KE CLOUDINARY ===
        toggleTaskDone: function(taskIdx, chkEl) {
            var user = window.tsAuth.getUser();
            var pack = ensureTodayLog(user);
            var existing = pack.current.tasks[taskIdx] || { done: false, photo: "", doneAt: "" };

            if (!existing.done && !existing.photo) {
                if (chkEl) chkEl.checked = false;
                window.tsApp.toast("📷 Wajib sertakan foto bukti terlebih dahulu untuk mencentang tugas ini!", "error");
                var fileInp = document.getElementById("adm-proof-" + taskIdx);
                if (fileInp) fileInp.click();
                return;
            }

            existing.done = !existing.done;
            existing.doneAt = existing.done ? getNowHHMM() : "";
            pack.current.tasks[taskIdx] = existing;
            window.tsDB.set("adminDailyLogs", pack.logs);
            rerender();
        },

        uploadTaskProof: async function(taskIdx, inputEl) {
            var file = inputEl && inputEl.files && inputEl.files[0];
            if (!file) return;
            var user = window.tsAuth.getUser();
            window.tsApp.toast("⏳ Mengompres & mengunggah foto bukti ke Cloudinary...", "");
            try {
                var cloudUrl = await uploadTaskProofToCloudinary(file);
                var pack = ensureTodayLog(user);
                var existing = pack.current.tasks[taskIdx] || { done: false, photo: "", doneAt: "" };
                existing.photo = cloudUrl;
                existing.done = true;
                existing.doneAt = getNowHHMM();
                pack.current.tasks[taskIdx] = existing;
                window.tsDB.set("adminDailyLogs", pack.logs);
                window.tsApp.toast("✅ Foto bukti tersimpan di Cloudinary & tugas selesai!", "success");
                rerender();
            } catch (err) {
                window.tsApp.toast("❌ Gagal unggah foto bukti ke Cloudinary: " + (err ? err.message : "Cek koneksi internet."), "error");
            } finally {
                if (inputEl) inputEl.value = "";
            }
        },

        saveDailyReport: function() {
            var user = window.tsAuth.getUser();
            var val = document.getElementById("admin-daily-report-text").value.trim();
            if (!val) {
                window.tsApp.toast("Tuliskan ringkasan Daily Report terlebih dahulu.", "error");
                return;
            }
            var pack = ensureTodayLog(user);
            pack.current.dailyReport = val;
            pack.current.reportSavedAt = getNowHHMM();
            window.tsDB.set("adminDailyLogs", pack.logs);
            window.tsApp.toast("Daily Report berhasil disimpan (" + pack.current.reportSavedAt + " WIB).", "success");
            rerender();
        },

        addTaskTemplate: function() {
            window.tsApp.dialog("prompt", "➕ Tambah Item Daily Task", "Masukkan nama tugas harian baru:", "", function(val) {
                if (!val || !val.trim()) return;
                var templates = window.tsDB.get("adminTaskTemplates") || [];
                templates.push(val.trim());
                window.tsDB.set("adminTaskTemplates", templates);
                rerender();
            });
        },

        removeTaskTemplate: function(idx) {
            var templates = window.tsDB.get("adminTaskTemplates") || [];
            if (!templates[idx]) return;
            window.tsApp.dialog("confirm", "Hapus Tugas", "Hapus tugas \"" + templates[idx] + "\"?", "", function(ok) {
                if (!ok) return;
                templates.splice(idx, 1);
                window.tsDB.set("adminTaskTemplates", templates);
                rerender();
            });
        },

        // === TUGAS HARIAN TAMBAHAN PRIBADI PER TUTOR/STAF (TERSINKRON) ===
        openAddPersonalTaskModal: function() {
            var html =
                '<form onsubmit="window.tsAdminOps.savePersonalTask(event)">' +
                    '<div class="ts-form-group">' +
                        '<label class="ts-label">Nama Tugas Tambahan Saya *</label>' +
                        '<input type="text" id="f-ptask-text" class="ts-input" required placeholder="Misal: Siapkan soal kuis pecahan / koreksi PR kelas 5">' +
                    '</div>' +
                    '<label style="display:flex; align-items:center; gap:8px; font-size:12.5px; font-weight:700; color:var(--ts-brown); margin-bottom:14px; cursor:pointer;">' +
                        '<input type="checkbox" id="f-ptask-routine" style="width:16px; height:16px; accent-color:var(--ts-orange);">' +
                        '<span>🔁 Jadikan tugas rutin harian saya (otomatis muncul setiap hari)</span>' +
                    '</label>' +
                    '<div style="display:flex; justify-content:flex-end; gap:8px;">' +
                        '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsApp.closeModal(\'modal-ts-dynamic\')">Batal</button>' +
                        '<button type="submit" class="ts-btn ts-btn-primary ts-btn-sm">➕ Tambahkan ke Checklist</button>' +
                    '</div>' +
                '</form>';
            window.tsApp.openDynamicModal("➕ Tambah Tugas Harian Saya", html, 480);
            setTimeout(function() {
                var inp = document.getElementById("f-ptask-text");
                if (inp) inp.focus();
            }, 60);
        },

        savePersonalTask: function(e) {
            e.preventDefault();
            var user = window.tsAuth.getUser();
            if (!user) return;
            var txt = ((document.getElementById("f-ptask-text") || {}).value || "").trim();
            var isRoutine = Boolean((document.getElementById("f-ptask-routine") || {}).checked);
            if (!txt) return;

            var pack = ensureTodayLog(user);
            pack.current.customTasks.push({
                id: "ct_" + Date.now() + "_" + Math.floor(Math.random() * 999),
                text: txt,
                done: false,
                photo: "",
                doneAt: "",
                isRoutine: isRoutine
            });
            window.tsDB.set("adminDailyLogs", pack.logs);

            if (isRoutine) {
                var users = window.tsDB.get("users") || {};
                if (users[user.username]) {
                    if (!Array.isArray(users[user.username].customTaskTemplates)) users[user.username].customTaskTemplates = [];
                    if (users[user.username].customTaskTemplates.indexOf(txt) === -1) {
                        users[user.username].customTaskTemplates.push(txt);
                        window.tsDB.set("users", users);
                    }
                }
            }

            window.tsApp.closeModal("modal-ts-dynamic");
            window.tsApp.toast("Tugas tambahan berhasil ditambahkan & tersinkron!", "success");
            rerender();
        },

        toggleCustomTaskDone: function(taskId, chkEl) {
            var user = window.tsAuth.getUser();
            if (!user) return;
            var pack = ensureTodayLog(user);
            var item = pack.current.customTasks.find(function(x) { return x && x.id === taskId; });
            if (!item) return;

            if (!item.done && !item.photo) {
                if (chkEl) chkEl.checked = false;
                window.tsApp.toast("📷 Wajib sertakan foto bukti terlebih dahulu untuk mencentang tugas ini!", "error");
                var fileInp = document.getElementById("adm-cproof-" + taskId);
                if (fileInp) fileInp.click();
                return;
            }

            item.done = !item.done;
            item.doneAt = item.done ? getNowHHMM() : "";
            window.tsDB.set("adminDailyLogs", pack.logs);
            rerender();
        },

        uploadCustomTaskProof: async function(taskId, inputEl) {
            var file = inputEl && inputEl.files && inputEl.files[0];
            if (!file) return;
            var user = window.tsAuth.getUser();
            window.tsApp.toast("⏳ Mengompres & mengunggah foto bukti ke Cloudinary...", "");
            try {
                var cloudUrl = await uploadTaskProofToCloudinary(file);
                var pack = ensureTodayLog(user);
                var item = pack.current.customTasks.find(function(x) { return x && x.id === taskId; });
                if (!item) return;
                item.photo = cloudUrl;
                item.done = true;
                item.doneAt = getNowHHMM();
                window.tsDB.set("adminDailyLogs", pack.logs);
                window.tsApp.toast("✅ Foto bukti tugas tambahan tersimpan di Cloudinary!", "success");
                rerender();
            } catch (err) {
                window.tsApp.toast("❌ Gagal unggah foto bukti ke Cloudinary: " + (err ? err.message : "Cek koneksi internet."), "error");
            } finally {
                if (inputEl) inputEl.value = "";
            }
        },

        removeCustomTask: function(taskId) {
            var user = window.tsAuth.getUser();
            if (!user) return;
            var pack = ensureTodayLog(user);
            var target = pack.current.customTasks.find(function(x) { return x && x.id === taskId; });
            if (!target) return;
            window.tsApp.dialog("confirm", "Hapus Tugas Tambahan?", "Hapus tugas \"" + target.text + "\" dari daftar Anda?", "", function(ok) {
                if (!ok) return;
                pack.current.customTasks = pack.current.customTasks.filter(function(x) { return x && x.id !== taskId; });
                window.tsDB.set("adminDailyLogs", pack.logs);
                if (target.isRoutine) {
                    var users = window.tsDB.get("users") || {};
                    if (users[user.username] && Array.isArray(users[user.username].customTaskTemplates)) {
                        users[user.username].customTaskTemplates = users[user.username].customTaskTemplates.filter(function(t) { return t !== target.text; });
                        window.tsDB.set("users", users);
                    }
                }
                rerender();
            });
        },

        // === KALENDER HARIAN PRIBADI (ISI SLOT KOSONG: KETIK & TAMBAH FOTO) ===
        handleCalPhotoUpload: async function(inputEl) {
            var file = inputEl.files && inputEl.files[0];
            if (!file) return;
            window.tsApp.toast("⏳ Mengunggah foto aktivitas ke Cloudinary...", "");
            try {
                var cloudUrl = await uploadTaskProofToCloudinary(file);
                _draftCalPhoto = cloudUrl;
                var prev = document.getElementById("f-scal-photo-preview");
                if (prev && cloudUrl) {
                    prev.src = cloudUrl;
                    prev.style.display = "block";
                }
                window.tsApp.toast("✅ Foto aktivitas siap disimpan!", "success");
            } catch (err) {
                window.tsApp.toast("❌ Gagal unggah foto ke Cloud: " + (err ? err.message : "Cek koneksi internet."), "error");
            }
        },

        renderCalDraftTodos: function() {
            var box = document.getElementById("f-scal-todo-list");
            if (!box) return;
            var esc = window.tsApp.escapeHtml;
            if (_draftCalTodos.length === 0) {
                box.innerHTML = '<div class="ts-text-muted" style="font-size:12px; padding:8px; background:var(--ts-bg); border-radius:8px;">Belum ada item to-do list. Ketik pekerjaan di atas lalu klik <b>➕ Tambah</b>.</div>';
                return;
            }
            box.innerHTML = _draftCalTodos.map(function(td, idx) {
                return '<div style="display:flex; align-items:center; justify-content:space-between; gap:8px; background:' + (td.done ? "var(--ts-teal-soft)" : "#ffffff") + '; border:1px solid ' + (td.done ? "#9EE0CB" : "var(--ts-border)") + '; border-radius:10px; padding:7px 10px;">' +
                    '<label style="display:flex; align-items:center; gap:8px; flex:1; cursor:pointer; font-size:12.5px; font-weight:700; color:var(--ts-brown-dark);' + (td.done ? " text-decoration:line-through; opacity:0.75;" : "") + '">' +
                        '<input type="checkbox" ' + (td.done ? "checked" : "") + ' style="width:17px; height:17px; accent-color:var(--ts-teal); cursor:pointer;" onchange="window.tsAdminOps.toggleCalDraftTodo(' + idx + ')">' +
                        '<span>' + esc(td.text) + '</span>' +
                    '</label>' +
                    '<button type="button" class="ts-btn ts-btn-danger ts-btn-xs" onclick="window.tsAdminOps.removeCalDraftTodo(' + idx + ')">✕</button>' +
                '</div>';
            }).join("");
        },

        addCalDraftTodo: function() {
            var inp = document.getElementById("f-scal-todo-input");
            var val = inp ? inp.value.trim() : "";
            if (!val) return;
            _draftCalTodos.push({ id: "ct_" + Date.now() + "_" + _draftCalTodos.length, text: val, done: false });
            inp.value = "";
            this.renderCalDraftTodos();
            inp.focus();
        },

        toggleCalDraftTodo: function(idx) {
            if (!_draftCalTodos[idx]) return;
            _draftCalTodos[idx].done = !_draftCalTodos[idx].done;
            this.renderCalDraftTodos();
        },

        removeCalDraftTodo: function(idx) {
            _draftCalTodos.splice(idx, 1);
            this.renderCalDraftTodos();
        },

        openFormStaffCalendarEntry: function(dateStr, targetUsername, presetTime, entryId, presetRoom) {
            var me = window.tsAuth.getUser();
            var isOwner = me && me.username === targetUsername;
            var logs = window.tsDB.get("staffCalendarLogs") || {};
            var key = getLogKey(dateStr, targetUsername);
            var arr = Array.isArray(logs[key]) ? logs[key] : [];
            var entry = entryId ? arr.find(function(x) { return x.id === entryId; }) : null;
            var esc = window.tsApp.escapeHtml;

            _draftCalPhoto = entry ? (entry.foto || "") : "";

            // Mode Lihat Manager (Read-Only) -> tampilkan To-Do List tercentang + foto
            if (!isOwner && entry) {
                var users = window.tsDB.get("users") || {};
                var ownerName = users[targetUsername] ? users[targetUsername].nama : targetUsername;
                var todoViewHtml = "";
                if (Array.isArray(entry.todos) && entry.todos.length > 0) {
                    var doneCnt = entry.todos.filter(function(t) { return t.done; }).length;
                    todoViewHtml =
                        '<div style="font-size:12px; font-weight:800; color:var(--ts-brown); margin-bottom:6px;">☑️ To-Do List (' + doneCnt + '/' + entry.todos.length + ' selesai):</div>' +
                        '<div style="display:flex; flex-direction:column; gap:6px; margin-bottom:12px;">' +
                            entry.todos.map(function(t) {
                                return '<div style="padding:8px 10px; border-radius:9px; font-size:12.5px; font-weight:700; background:' + (t.done ? "var(--ts-teal-soft)" : "var(--ts-cream)") + '; border:1px solid ' + (t.done ? "#9EE0CB" : "var(--ts-border)") + ';' + (t.done ? " text-decoration:line-through; opacity:0.8;" : "") + '">' + (t.done ? "✅ " : "⬜ ") + esc(t.text) + '</div>';
                            }).join("") +
                        '</div>';
                } else {
                    todoViewHtml = '<div style="background:var(--ts-cream); padding:12px; border-radius:10px; font-size:13px; white-space:pre-wrap; margin-bottom:12px;">' + esc(entry.catatan || "-") + '</div>';
                }

                var viewHtml =
                    '<div style="display:flex; gap:6px; flex-wrap:wrap; margin-bottom:10px;">' +
                        '<span class="ts-badge ts-badge-brown">👤 ' + esc(ownerName) + '</span>' +
                        '<span class="ts-badge ts-badge-brown">📅 ' + window.tsApp.formatTanggalIndo(dateStr) + '</span>' +
                        '<span class="ts-badge ts-badge-orange">⏰ ' + esc(entry.jamMulai) + '–' + window.tsDB.getSlotEndTime(entry) + '</span>' +
                    '</div>' +
                    '<h3 style="margin:0 0 8px;">' + esc(entry.judul) + '</h3>' +
                    todoViewHtml +
                    (entry.foto ? '<img src="' + esc(entry.foto) + '" alt="Foto Kegiatan" style="max-height:55vh; border-radius:12px; margin:0 auto;">' : '<div class="ts-text-muted">Tidak ada lampiran foto.</div>');
                window.tsApp.openDynamicModal("📝 Detail Aktivitas Karyawan", viewHtml, 560);
                return;
            }

            if (!isOwner && !entry) {
                window.tsApp.toast("Hanya pemilik akun yang dapat mengisi slot kosong kalendernya.", "");
                return;
            }

            // Siapkan draf To-Do List (konversi otomatis jika entri lama masih berupa teks catatan)
            if (entry && Array.isArray(entry.todos)) {
                _draftCalTodos = entry.todos.map(function(t) { return { id: t.id || ("ct_" + Math.random()), text: t.text, done: Boolean(t.done) }; });
            } else if (entry && entry.catatan) {
                _draftCalTodos = String(entry.catatan).split("\n").map(function(x) { return x.trim(); }).filter(Boolean).map(function(line, i) {
                    return { id: "ct_old_" + i, text: line, done: false };
                });
            } else {
                _draftCalTodos = [];
            }

            var selRoom = (entry && entry.ruangan) ? entry.ruangan : (presetRoom || "Vivara");
            var selTime = entry ? entry.jamMulai : (presetTime || "09:00");
            var selDur = entry ? (Number(entry.durasiMenit) || 30) : 30;

            var html =
                '<form onsubmit="window.tsAdminOps.saveStaffCalendarEntry(event, \'' + esc(dateStr) + '\', \'' + esc(targetUsername) + '\', \'' + esc(entry ? entry.id : '') + '\')">' +
                    '<input type="hidden" id="f-scal-room" value="' + esc(selRoom) + '">' +
                    '<div class="portal-form-grid">' +
                        '<div class="ts-form-group"><label class="ts-label">Jam Mulai *</label><select id="f-scal-start" class="ts-select" required>' + build15MinOptions(selTime) + '</select></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Durasi (Menit) *</label>' +
                            '<input type="number" id="f-scal-dur" class="ts-input" min="5" value="' + selDur + '" required placeholder="Ketik durasi (contoh: 45, 60, 90)...">' +
                        '</div>' +
                        '<div class="ts-form-group full-span"><label class="ts-label">Judul Kegiatan / Pekerjaan *</label><input type="text" id="f-scal-judul" class="ts-input" value="' + esc(entry ? entry.judul : "") + '" required placeholder="Contoh: Merapikan modul Calistung & rekap WA"></div>' +
                        '<div class="ts-form-group full-span">' +
                            '<label class="ts-label">☑️ To-Do List Pekerjaan (Bisa Dicentang)</label>' +
                            '<div style="display:flex; gap:6px;">' +
                                '<input type="text" id="f-scal-todo-input" class="ts-input" placeholder="Ketik item to-do lalu tekan Enter atau Tambah..." onkeydown="if(event.key===\'Enter\'){event.preventDefault(); window.tsAdminOps.addCalDraftTodo();}">' +
                                '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsAdminOps.addCalDraftTodo()">➕ Tambah</button>' +
                            '</div>' +
                            '<div id="f-scal-todo-list" style="display:flex; flex-direction:column; gap:6px; margin-top:8px; max-height:170px; overflow-y:auto;"></div>' +
                        '</div>' +
                        '<div class="ts-form-group full-span">' +
                            '<label class="ts-label">📷 Tambah Foto Bukti / Dokumentasi (Opsional)</label>' +
                            '<input type="file" accept="image/*" class="ts-input" onchange="window.tsAdminOps.handleCalPhotoUpload(this)">' +
                            '<img id="f-scal-photo-preview" src="' + esc(_draftCalPhoto) + '" alt="Preview" style="' + (_draftCalPhoto ? "display:block;" : "display:none;") + ' max-height:150px; border-radius:10px; margin-top:8px; border:1px solid var(--ts-border);">' +
                        '</div>' +
                    '</div>' +
                    '<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-top:10px; flex-wrap:wrap;">' +
                        (entry ? '<button type="button" class="ts-btn ts-btn-danger ts-btn-sm" onclick="window.tsAdminOps.deleteStaffCalendarEntry(\'' + esc(dateStr) + '\', \'' + esc(targetUsername) + '\', \'' + esc(entry.id) + '\')">🗑️ Hapus</button>' : '<span></span>') +
                        '<div style="display:flex; gap:8px;">' +
                            '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsApp.closeModal(\'modal-ts-dynamic\')">Batal</button>' +
                            '<button type="submit" class="ts-btn ts-btn-primary ts-btn-sm">💾 Simpan ke Kalender</button>' +
                        '</div>' +
                    '</div>' +
                '</form>';

            window.tsApp.openDynamicModal(entry ? "✏️ Edit Aktivitas Kalender" : "➕ Isi Slot Kosong Kalender (" + selTime + ")", html, 580);
            this.renderCalDraftTodos();
        },

        saveStaffCalendarEntry: function(e, dateStr, targetUsername, existingId) {
            e.preventDefault();
            // Jika masih ada ketikan di input to-do yang belum diklik Tambah, otomatis masukkan
            var pendingInp = document.getElementById("f-scal-todo-input");
            if (pendingInp && pendingInp.value.trim()) {
                _draftCalTodos.push({ id: "ct_" + Date.now(), text: pendingInp.value.trim(), done: false });
            }

            var logs = window.tsDB.get("staffCalendarLogs") || {};
            var key = getLogKey(dateStr, targetUsername);
            if (!Array.isArray(logs[key])) logs[key] = [];

            var doneCnt = _draftCalTodos.filter(function(t) { return t.done; }).length;
            var summaryStr = _draftCalTodos.length > 0
                ? ("☑️ " + doneCnt + "/" + _draftCalTodos.length + " selesai: " + _draftCalTodos.map(function(t) { return (t.done ? "✓ " : "• ") + t.text; }).join(", "))
                : "";

            var payload = {
                id: existingId || ("scal_" + Date.now()),
                jamMulai: document.getElementById("f-scal-start").value,
                durasiMenit: parseInt(document.getElementById("f-scal-dur").value, 10) || 30,
                ruangan: document.getElementById("f-scal-room") ? document.getElementById("f-scal-room").value : "Vivara",
                judul: document.getElementById("f-scal-judul").value.trim(),
                todos: _draftCalTodos.slice(),
                catatan: summaryStr,
                foto: _draftCalPhoto || "",
                createdAt: new Date().toISOString()
            };

            if (existingId) {
                var idx = logs[key].findIndex(function(x) { return x.id === existingId; });
                if (idx !== -1) logs[key][idx] = payload;
            } else {
                logs[key].push(payload);
            }

            window.tsDB.set("staffCalendarLogs", logs);
            _draftCalPhoto = "";
            _draftCalTodos = [];
            window.tsApp.closeModal("modal-ts-dynamic");
            window.tsApp.toast("Aktivitas & To-Do List tersimpan dan tersinkron ke Pantau Karyawan!", "success");
            rerender();
        },

        deleteStaffCalendarEntry: function(dateStr, targetUsername, entryId) {
            var logs = window.tsDB.get("staffCalendarLogs") || {};
            var key = getLogKey(dateStr, targetUsername);
            if (!Array.isArray(logs[key])) return;
            logs[key] = logs[key].filter(function(x) { return x.id !== entryId; });
            window.tsDB.set("staffCalendarLogs", logs);
            window.tsApp.closeModal("modal-ts-dynamic");
            window.tsApp.toast("Aktivitas kalender dihapus.", "");
            rerender();
        },

        // === DETAIL BUKTI, DAILY REPORT & AKTIVITAS KALENDER (PANTAUAN MANAGER) ===
        openDetailLogModal: function(dateStr, username) {
            var logs = window.tsDB.get("adminDailyLogs") || {};
            var calLogs = window.tsDB.get("staffCalendarLogs") || {};
            var templates = window.tsDB.get("adminTaskTemplates") || [];
            var key = getLogKey(dateStr, username);
            var log = logs[key];
            var calEntries = Array.isArray(calLogs[key]) ? calLogs[key] : [];
            var esc = window.tsApp.escapeHtml;

            var tasksHtml = '<div style="display:flex; flex-direction:column; gap:8px; margin-bottom:14px;">';
            templates.forEach(function(tpl, idx) {
                var st = (log && log.tasks && log.tasks[idx]) ? log.tasks[idx] : { done: false, photo: "", doneAt: "" };
                tasksHtml +=
                    '<div class="task-check-card' + (st.done ? " done" : "") + '">' +
                        '<div style="flex:1; min-width:0;">' +
                            '<div style="font-weight:700; font-size:13px;">' + (st.done ? "✅" : "⬜") + ' ' + esc(tpl) + '</div>' +
                            '<div class="ts-text-muted" style="font-size:11px;">' + (st.done ? "Selesai jam " + esc(st.doneAt || "-") + " WIB" : "Belum dikerjakan") + '</div>' +
                        '</div>' +
                        (st.photo ? '<img src="' + esc(st.photo) + '" class="task-thumb-img" alt="Bukti" onclick="window.tsAdminOps.viewProofPhoto(\'' + esc(st.photo) + '\')">' : '<span class="ts-badge ts-badge-brown">Tanpa Foto</span>') +
                    '</div>';
            });
            var customListModal = (log && Array.isArray(log.customTasks)) ? log.customTasks : [];
            customListModal.forEach(function(ct) {
                tasksHtml +=
                    '<div class="task-check-card' + (ct.done ? " done" : "") + '" style="border-style:dashed;">' +
                        '<div style="flex:1; min-width:0;">' +
                            '<div style="font-weight:700; font-size:13px;">' + (ct.done ? "✅" : "⬜") + ' ' + esc(ct.text) + ' <span class="ts-badge ts-badge-blue" style="font-size:9.5px;">' + (ct.isRoutine ? "🔁 Rutin Staf" : "➕ Tambahan") + '</span></div>' +
                            '<div class="ts-text-muted" style="font-size:11px;">' + (ct.done ? "Selesai jam " + esc(ct.doneAt || "-") + " WIB" : "Belum dikerjakan") + '</div>' +
                        '</div>' +
                        (ct.photo ? '<img src="' + esc(ct.photo) + '" class="task-thumb-img" alt="Bukti" onclick="window.tsAdminOps.viewProofPhoto(\'' + esc(ct.photo) + '\')">' : '<span class="ts-badge ts-badge-brown">Tanpa Foto</span>') +
                    '</div>';
            });
            tasksHtml += '</div>';

            var calHtml = "";
            if (calEntries.length > 0) {
                calHtml = '<h4 style="margin:12px 0 8px;">📅 Aktivitas di Slot Kosong Kalender (' + calEntries.length + ')</h4><div style="display:flex; flex-direction:column; gap:8px; margin-bottom:14px;">';
                calEntries.forEach(function(ce) {
                    var todoLines = (Array.isArray(ce.todos) && ce.todos.length > 0)
                        ? '<div style="margin-top:4px; display:flex; flex-direction:column; gap:2px; font-size:12px;">' +
                            ce.todos.map(function(t) { return '<div style="' + (t.done ? "color:#116D54; text-decoration:line-through;" : "color:var(--ts-muted);") + '">' + (t.done ? "✅ " : "⬜ ") + esc(t.text) + '</div>'; }).join("") +
                          '</div>'
                        : '<div class="ts-text-muted" style="font-size:12px;">' + esc(ce.catatan || "-") + '</div>';

                    calHtml +=
                        '<div class="task-check-card">' +
                            '<div style="flex:1;">' +
                                '<div style="font-weight:800; font-size:12.5px; color:var(--ts-brown);">⏰ ' + esc(ce.jamMulai) + '–' + window.tsDB.getSlotEndTime(ce) + ' • ' + esc(ce.judul) + '</div>' +
                                todoLines +
                            '</div>' +
                            (ce.foto ? '<img src="' + esc(ce.foto) + '" class="task-thumb-img" alt="Foto" onclick="window.tsAdminOps.viewProofPhoto(\'' + esc(ce.foto) + '\')">' : '') +
                        '</div>';
                });
                calHtml += '</div>';
            }

            var body =
                '<div style="margin-bottom:12px;">' +
                    '<span class="ts-badge ts-badge-brown">📅 ' + window.tsApp.formatTanggalIndo(dateStr) + '</span> ' +
                    '<span class="ts-badge ts-badge-orange">👤 ' + esc((log && log.nama) || username) + '</span>' +
                '</div>' +
                '<h4 style="margin:0 0 8px;">Daftar Checklist &amp; Foto Bukti</h4>' +
                tasksHtml +
                calHtml +
                '<h4 style="margin:0 0 6px;">📝 Daily Report (Disimpan: ' + esc(log && log.reportSavedAt ? log.reportSavedAt : "-") + ')</h4>' +
                '<div style="background:var(--ts-cream); border:1px solid var(--ts-border); border-radius:12px; padding:14px; font-size:13px; white-space:pre-wrap;">' +
                    esc(log && log.dailyReport ? log.dailyReport : "Belum mengisi Daily Report.") +
                '</div>';

            window.tsApp.openDynamicModal("📋 Detail Pekerjaan, Bukti & Kalender Staf", body, 660);
        },

        viewProofPhoto: function(src) {
            var html = '<div class="ts-text-center"><img src="' + window.tsApp.escapeHtml(src) + '" alt="Bukti Foto" style="max-height:72vh; margin:0 auto; border-radius:12px;"></div>';
            window.tsApp.openDynamicModal("📷 Foto Bukti", html, 620);
        }
    };

    // =====================================================================
    // BUILDER "PANTAU KARYAWAN" (SINKRON V5: SESI EFEKTIF, PENGGANTI, CANCEL)
    // =====================================================================
    function buildPantauKaryawanHtml(dateStr) {
        var esc = window.tsApp.escapeHtml;
        var users = window.tsDB.get("users") || {};
        var checkins = window.tsDB.get("adminCheckins") || [];
        var calLogs = window.tsDB.get("staffCalendarLogs") || {};
        var progsMap = {}; (window.tsDB.get("programs") || []).forEach(function(p) { progsMap[p.id] = p; });
        var dayName = window.tsApp.getIndonesianDayName(dateStr);
        var weekDateMap = window.tsDB.getWeekDateMap(dateStr);

        var employees = [];
        Object.keys(users).forEach(function(k) {
            var u = users[k];
            if (u.active !== false && u.role !== "manager") employees.push(u);
        });
        var roleOrder = { admin: 1, fulltimer: 2, tutor: 3 };
        employees.sort(function(a, b) { return (roleOrder[a.role] || 9) - (roleOrder[b.role] || 9); });

        if (employees.length === 0) {
            return '<div class="portal-empty-box">Belum ada data karyawan (Admin, Full Timer, atau Tutor).</div>';
        }

        if (!_calViewUser || !employees.some(function(e) { return e.username === _calViewUser; })) {
            _calViewUser = employees[0].username;
        }

        var empCardsHtml = employees.map(function(emp) {
            var isSelected = (emp.username === _calViewUser);
            var chk = checkins.find(function(c) { return c.date === dateStr && c.username === emp.username; });
            var effToday = window.tsDB.getEffectiveSessionsForDate(dateStr, emp.username);
            var actArr = Array.isArray(calLogs[getLogKey(dateStr, emp.username)]) ? calLogs[getLogKey(dateStr, emp.username)] : [];

            var roleLabel = emp.role === "fulltimer" ? "Full Timer" : (emp.role === "admin" ? "Admin" : "Tutor");
            var empShift = (emp.role === "admin" || emp.role === "fulltimer")
                ? window.tsDB.getUserWorkShiftForDay(emp, dateStr)
                : null;
            var workInfo = empShift
                ? (empShift.active ? (' • Kerja ' + esc(empShift.start) + '–' + esc(empShift.end)) : ' • Hari Libur')
                : '';
            var cardStyle = isSelected
                ? 'border:2px solid var(--ts-orange); background:#FFF4E5; box-shadow:0 6px 16px rgba(245,138,31,0.2);'
                : 'border:1.5px solid var(--ts-border); background:#ffffff;';

            return '<button type="button" onclick="window.tsAdminOps.setCalFilter(null, \'' + esc(emp.username) + '\', null)" style="text-align:left; padding:12px 14px; border-radius:14px; cursor:pointer; display:flex; flex-direction:column; gap:5px; transition:0.15s; ' + cardStyle + '">' +
                '<div style="display:flex; justify-content:space-between; align-items:center; gap:6px; width:100%;">' +
                    '<strong style="font-size:14px; color:var(--ts-brown);">👤 ' + esc(emp.nama) + '</strong>' +
                    '<span class="ts-badge ' + (isSelected ? "ts-badge-orange" : "ts-badge-brown") + '" style="font-size:10px;">' + roleLabel + '</span>' +
                '</div>' +
                '<div style="font-size:11.5px; color:var(--ts-muted);">' +
                    (chk && chk.checkIn ? '🟢 Masuk ' + esc(chk.checkIn) + (chk.checkOut ? ' • Pulang ' + esc(chk.checkOut) : '') : '⚪ Belum Check-in') + workInfo +
                '</div>' +
                '<div style="font-size:11px; font-weight:700; color:var(--ts-brown);">📅 ' + effToday.length + ' sesi • ✍️ ' + actArr.length + ' aktivitas (' + esc(dayName) + ')</div>' +
            '</button>';
        }).join("");

        var selectedEmp = employees.find(function(e) { return e.username === _calViewUser; }) || employees[0];
        var isWeek = (_pantauMode === "WEEK");

        var columns = isWeek
            ? window.tsDB.DAYS_ORDER.slice(0, 6).map(function(d) { return { key: d, label: d, dateStr: weekDateMap[d] || dateStr }; })
            : [{ key: dayName, label: dayName + ", " + window.tsApp.formatTanggalIndo(dateStr), dateStr: dateStr }];

        var startMin = 8 * 60, endMin = 21 * 60, totalSlots = (endMin - startMin) / 15;
        var axisHtml = "";
        for (var i = 0; i < totalSlots; i++) {
            var cm = startMin + (i * 15), m60 = cm % 60;
            var tCls = "sched-time-tick" + (m60 === 0 ? " is-hour-start" : "") + (m60 === 15 ? " half-line" : "") + (m60 === 45 ? " hour-line" : "");
            axisHtml += '<div class="' + tCls + '">' + window.tsDB.minutesToTime(cm) + '</div>';
        }

        var headerHtml = '<div class="sched-cal-time-head">Jam</div>' + columns.map(function(col) {
            return '<div class="sched-cal-col-head">' + esc(col.label) + '</div>';
        }).join("");

        var colsHtml = columns.map(function(col) {
            var empties = "";
            for (var r = 0; r < totalSlots; r++) {
                var cMin = startMin + (r * 15), modC = cMin % 60;
                empties += '<div class="sched-empty-cell' + (modC === 15 ? " half-line" : "") + (modC === 45 ? " hour-line" : "") + '" style="cursor:default;"></div>';
            }

            var colItems = [];
            var effOnCol = window.tsDB.getEffectiveSessionsForDate(col.dateStr, selectedEmp.username);
            effOnCol.forEach(function(sl) {
                var st = window.tsDB.timeToMinutes(sl.jamMulai);
                colItems.push({ kind: "class", data: sl, start: st, end: st + (Number(sl.durasiMenit) || 60) });
            });

            var dayActArr = Array.isArray(calLogs[getLogKey(col.dateStr, selectedEmp.username)]) ? calLogs[getLogKey(col.dateStr, selectedEmp.username)] : [];
            dayActArr.forEach(function(ce) {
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
                var topPx = ((cSt - startMin) / 15) * ROW_HEIGHT_15M + 2;
                var heightPx = Math.max(38, ((cEn - cSt) / 15) * ROW_HEIGHT_15M - 4);
                var wPct = 100 / maxCol, lPct = it.col * wPct;

                if (it.kind === "class") {
                    var sl = it.data, prog = progsMap[sl.programId];
                    var progName = prog ? prog.nama : "Program";
                    var gradeLbl = window.tsDB.getSessionGradeLabel(sl);
                    var shortType = window.tsDB.formatShortClassType(sl.jenisKelas);
                    var ovCls = sl.isOverride ? (sl.isSwapOverride ? " is-swap-session" : " is-override-session") : "";
                    var colorCls = "col-" + (prog && prog.warnaTag ? prog.warnaTag : "orange") + ovCls + (sl.isCancelled ? " is-cancelled-session" : "");
                    var rightTag = sl.isCancelled
                        ? '<span class="cancel-pill-tag">' + (sl.cancelMode === "auto" ? "Auto-Cancel" : "Cancel") + '</span>'
                        : (sl.isOverride
                            ? '<span class="' + (sl.isSwapOverride ? "swap-pill-tag" : "override-pill-tag") + '">' + (sl.isSwapOverride ? "Tukar" : "Ulang") + '</span>'
                            : '<span class="sched-ev-type-pill type-' + shortType.toLowerCase() + '">' + shortType + '</span>');
                    return '<div class="sched-event-block ' + colorCls + '" style="top:' + topPx + 'px; height:' + Math.max(58, heightPx) + 'px; left:calc(' + lPct + '% + 4px); width:calc(' + wPct + '% - 8px);" onclick="window.tsAdminOps.openScheduleDetailForManager(\'' + esc(sl.baseScheduleId) + '\', \'' + esc(col.dateStr) + '\', \'' + esc(selectedEmp.username) + '\', \'' + esc(sl.overrideId || '') + '\')" title="Klik untuk detail sesi, presensi, &amp; materi">' +
                        '<div class="sched-ev-head"><span class="sched-ev-time-txt">' + esc(sl.jamMulai) + '–' + window.tsDB.getSlotEndTime(sl) + '</span>' + rightTag + '</div>' +
                        '<div class="sched-ev-prog">' + esc(progName) + '</div>' +
                        (gradeLbl ? '<div class="sched-ev-grade">' + esc(gradeLbl) + '</div>' : '') +
                        '<div class="sched-ev-foot"><span class="sched-ev-tutor">🏠 ' + esc(sl.ruangan || "-") + '</span><span class="sched-ev-quota">' + window.tsDB.formatDurasiLabel(sl.durasiMenit) + '</span></div>' +
                    '</div>';
                }

                var ce = it.data;
                return '<div class="sched-event-block col-teal" style="top:' + topPx + 'px; height:' + heightPx + 'px; left:calc(' + lPct + '% + 4px); width:calc(' + wPct + '% - 8px); border-left-style:dashed;" onclick="window.tsAdminOps.openFormStaffCalendarEntry(\'' + esc(col.dateStr) + '\', \'' + esc(selectedEmp.username) + '\', \'\', \'' + esc(ce.id) + '\')" title="Klik untuk detail catatan &amp; foto">' +
                    '<div class="sched-ev-time"><span>✍️ ' + esc(ce.jamMulai) + '–' + window.tsDB.getSlotEndTime(ce) + '</span><span>' + (ce.foto ? "📷 Foto" : "Detail") + '</span></div>' +
                    '<div class="sched-ev-title">' + esc(ce.judul) + '</div>' +
                    (heightPx >= 54 ? '<div class="sched-ev-meta">' + esc(ce.catatan || "Klik untuk info detail") + '</div>' : '') +
                '</div>';
            }).join("");

            return '<div class="sched-cal-col">' + empties + blocks + '</div>';
        }).join("");

        return '' +
            '<div style="margin-bottom:14px;">' +
                '<div style="font-size:12.5px; font-weight:800; color:var(--ts-brown); margin-bottom:8px;">👥 Pilih Karyawan untuk Memantau Jadwal &amp; Aktivitasnya:</div>' +
                '<div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(220px, 1fr)); gap:10px;">' + empCardsHtml + '</div>' +
            '</div>' +

            '<div class="portal-toolbar" style="margin-bottom:12px;">' +
                '<div class="portal-toolbar-filters">' +
                    '<strong style="color:var(--ts-brown);">📅 Kalender: ' + esc(selectedEmp.nama) + '</strong>' +
                    '<select class="ts-select" onchange="window.tsAdminOps.setCalFilter(null, null, this.value)">' +
                        '<option value="TODAY"' + (!isWeek ? " selected" : "") + '>🗓️ Tampilan Harian (' + esc(dayName) + ')</option>' +
                        '<option value="WEEK"' + (isWeek ? " selected" : "") + '>📆 Tampilan Mingguan (Senin–Sabtu)</option>' +
                    '</select>' +
                    '<input type="date" class="ts-input" value="' + esc(dateStr) + '" onchange="window.tsAdminOps.setCalFilter(this.value, null, null)">' +
                '</div>' +
                '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsAdminOps.openDetailLogModal(\'' + esc(dateStr) + '\', \'' + esc(selectedEmp.username) + '\')">📋 Cek Daily Task &amp; Report ' + esc(selectedEmp.nama) + '</button>' +
            '</div>' +

            '<div class="sched-cal-shell">' +
                '<div class="sched-cal-legend">' +
                    '<div><b>Pantauan Tersinkron: ' + esc(selectedEmp.nama) + '</b> • Klik kotak jadwal atau aktivitas untuk melihat info detail, presensi, &amp; bukti.</div>' +
                    '<div style="display:flex; gap:6px; flex-wrap:wrap;"><span class="ts-badge ts-badge-orange">📌 Jadwal</span><span class="override-pill-tag">🔄 Rencana Ulang</span><span class="swap-pill-tag">🔄 Tukar Jadwal</span><span class="cancel-pill-tag">🚫 Cancel</span><span class="ts-badge ts-badge-green">✍️ Slot Kosong</span></div>' +
                '</div>' +
                '<div class="sched-cal-scroll"><div class="sched-cal-board" style="' + (!isWeek ? "min-width:460px;" : "") + '">' +
                    '<div class="sched-cal-header-row">' + headerHtml + '</div>' +
                    '<div class="sched-cal-body-row"><div class="sched-cal-time-axis">' + axisHtml + '</div>' + colsHtml + '</div>' +
                '</div></div>' +
            '</div>';
    }

    // =====================================================================
    // RENDERER UTAMA: "TIM & EVALUASI" (MANAGER) & "DAILY TASK" (ADMIN/FT)
    // =====================================================================
    var _lastOpsRole = "";

    var _riwayatOpsMode = "week"; // "day", "week", "month"
    var _riwayatOpsDate = "";
    var _riwayatOpsMonth = "";

    window.tsAdminOps.setRiwayatFilter = function(modeVal, dateVal, monthVal) {
        if (modeVal !== null && modeVal !== undefined) _riwayatOpsMode = modeVal;
        if (dateVal !== null && dateVal !== undefined) _riwayatOpsDate = dateVal;
        if (monthVal !== null && monthVal !== undefined) _riwayatOpsMonth = monthVal;
        rerender();
    };

    window.renderTabAdminOps = function(container) {
        if (!container) return;
        var user = window.tsAuth.getUser();
        var isManager = user && user.role === "manager";
        var esc = window.tsApp.escapeHtml;
        var today = window.tsApp.getTodayISO();
        
        if (!_riwayatOpsDate) _riwayatOpsDate = today;
        if (!_riwayatOpsMonth) _riwayatOpsMonth = window.tsApp.getMonthKey();

        if (_lastOpsRole !== user.role) {
            _lastOpsRole = user.role;
            _subTab = isManager ? "pantau" : "harian";
        }
        if (!isManager && (_subTab === "pantau" || _subTab === "evaluasi" || _subTab === "galeri" || _subTab === "kalender")) {
            _subTab = "harian";
        }

        if (!_calDate) _calDate = today;

        var checkins = window.tsDB.get("adminCheckins") || [];
        var templates = window.tsDB.get("adminTaskTemplates") || [];
        var logs = window.tsDB.get("adminDailyLogs") || {};
        var pendingEarlyList = checkins.filter(function(c) { return c.earlyCheckoutStatus === "pending"; });

        var subTabsHtml = isManager
            ? '<div class="portal-subtabs">' +
                '<button type="button" class="portal-subtab-btn' + (_subTab === "pantau" ? " active" : "") + '" onclick="window.tsAdminOps.setSubTab(\'pantau\')">👥 Pantau Tim</button>' +
                '<button type="button" class="portal-subtab-btn' + (_subTab === "riwayat" ? " active" : "") + '" onclick="window.tsAdminOps.setSubTab(\'riwayat\')">📋 Kehadiran' + (pendingEarlyList.length > 0 ? ' <span class="portal-subtab-count danger">' + pendingEarlyList.length + '</span>' : '') + '</button>' +
                '<button type="button" class="portal-subtab-btn' + (_subTab === "evaluasi" ? " active" : "") + '" onclick="window.tsAdminOps.setSubTab(\'evaluasi\')">⭐ Evaluasi</button>' +
                '<button type="button" class="portal-subtab-btn' + (_subTab === "harian" ? " active" : "") + '" onclick="window.tsAdminOps.setSubTab(\'harian\')">☑️ Daily Task</button>' +
              '</div>'
            : '<div class="portal-subtabs">' +
                '<button type="button" class="portal-subtab-btn' + (_subTab === "harian" ? " active" : "") + '" onclick="window.tsAdminOps.setSubTab(\'harian\')">☑️ Tugas &amp; Report</button>' +
                '<button type="button" class="portal-subtab-btn' + (_subTab === "riwayat" ? " active" : "") + '" onclick="window.tsAdminOps.setSubTab(\'riwayat\')">🕒 Riwayat Kerja</button>' +
              '</div>';

        var bodyHtml = "";

        var managerApprovalStrip = "";
        if (isManager && pendingEarlyList.length > 0) {
            var reqCards = pendingEarlyList.map(function(req) {
                return '<div style="background:#fff; border:1px solid #F59E0B; border-radius:12px; padding:10px 14px; display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap;">' +
                    '<div style="font-size:12.5px;"><strong>⏳ ' + esc(req.nama) + ' (' + esc(req.role) + ')</strong> • ' + window.tsApp.formatTanggalIndo(req.date) +
                    '<div class="ts-text-muted">Check-out <b>' + esc(req.checkOut) + ' WIB</b> (Jadwal: ' + esc(req.scheduledCheckout || "-") + ' WIB) • <i>"' + esc(req.earlyCheckoutReason || "-") + '"</i></div></div>' +
                    '<div style="display:flex; gap:6px;"><button type="button" class="ts-btn ts-btn-success ts-btn-xs" onclick="window.tsAdminOps.reviewEarlyCheckout(\'' + esc(req.id) + '\', \'approved\')">✅ Setujui</button><button type="button" class="ts-btn ts-btn-danger ts-btn-xs" onclick="window.tsAdminOps.reviewEarlyCheckout(\'' + esc(req.id) + '\', \'rejected\')">❌ Tolak</button></div>' +
                '</div>';
            }).join("");
            managerApprovalStrip = '<div class="ts-card" style="margin-bottom:16px; background:#FFFBEB; border:1.5px solid #F59E0B;"><h4 style="margin:0 0 10px; color:#92400E;">🔔 Permintaan Konfirmasi Pulang Cepat (' + pendingEarlyList.length + ')</h4><div style="display:flex; flex-direction:column; gap:8px;">' + reqCards + '</div></div>';
        }

        if (_subTab === "pantau" && isManager) {
            bodyHtml = managerApprovalStrip + buildPantauKaryawanHtml(_calDate);
        } else if (_subTab === "evaluasi" && isManager) {
            bodyHtml = (window.tsManager && typeof window.tsManager.buildEvaluasiPanelHtml === "function") ? window.tsManager.buildEvaluasiPanelHtml() : "";
        } else if (_subTab === "galeri" && isManager) {
            bodyHtml = (window.tsManager && typeof window.tsManager.buildGaleriPanelHtml === "function") ? window.tsManager.buildGaleriPanelHtml() : "";
        } else if (_subTab === "harian") {
            var pack = ensureTodayLog(user);
            var myLog = pack.current;
            var myCustomTasks = Array.isArray(myLog.customTasks) ? myLog.customTasks : [];
            var doneCount = 0;
            var totalTasks = templates.length + myCustomTasks.length;

            var stdTasksHtml = templates.map(function(tpl, idx) {
                var st = (myLog.tasks && myLog.tasks[idx]) ? myLog.tasks[idx] : { done: false, photo: "", doneAt: "" };
                if (st.done) doneCount++;
                return '<div class="task-check-card' + (st.done ? " done" : "") + '">' +
                    '<label style="display:flex; align-items:flex-start; gap:10px; flex:1; cursor:pointer; min-width:0;">' +
                        '<input type="checkbox" ' + (st.done ? "checked" : "") + ' style="width:20px; height:20px; accent-color:var(--ts-teal); margin-top:2px; cursor:pointer; flex-shrink:0;" onchange="window.tsAdminOps.toggleTaskDone(' + idx + ', this)">' +
                        '<div style="min-width:0;"><div style="font-weight:700; font-size:13.5px;' + (st.done ? " text-decoration:line-through; opacity:0.8;" : "") + '">' + esc(tpl) + '</div><div class="ts-text-muted" style="font-size:11.5px;">' + (st.done ? "✅ Selesai pukul " + esc(st.doneAt || "-") + " WIB" : (st.photo ? "📷 Foto siap — klik untuk centang" : "📷 Wajib unggah foto bukti untuk mencentang")) + '</div></div>' +
                    '</label>' +
                    '<div class="task-card-actions" style="display:flex; align-items:center; gap:6px; flex-shrink:0;">' +
                        (st.photo ? '<img src="' + esc(st.photo) + '" class="task-thumb-img" alt="Bukti" onclick="window.tsAdminOps.viewProofPhoto(\'' + esc(st.photo) + '\')">' : '') +
                        '<input type="file" id="adm-proof-' + idx + '" accept="image/*" style="display:none;" onchange="window.tsAdminOps.uploadTaskProof(' + idx + ', this)">' +
                        '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="document.getElementById(\'adm-proof-' + idx + '\').click()">📷 ' + (st.photo ? "Ganti" : "Bukti") + '</button>' +
                        (isManager ? '<button type="button" class="ts-btn ts-btn-danger ts-btn-xs" onclick="window.tsAdminOps.removeTaskTemplate(' + idx + ')">✕</button>' : '') +
                    '</div>' +
                '</div>';
            }).join("");

            var customTasksHtml = myCustomTasks.map(function(ct) {
                if (ct.done) doneCount++;
                var cid = esc(ct.id);
                return '<div class="task-check-card' + (ct.done ? " done" : "") + '" style="border-style:dashed; border-color:' + (ct.done ? "#1D9A78" : "#F58A1F") + ';">' +
                    '<label style="display:flex; align-items:flex-start; gap:10px; flex:1; cursor:pointer; min-width:0;">' +
                        '<input type="checkbox" ' + (ct.done ? "checked" : "") + ' style="width:20px; height:20px; accent-color:var(--ts-teal); margin-top:2px; cursor:pointer; flex-shrink:0;" onchange="window.tsAdminOps.toggleCustomTaskDone(\'' + cid + '\', this)">' +
                        '<div style="min-width:0;">' +
                            '<div style="font-weight:700; font-size:13.5px;' + (ct.done ? " text-decoration:line-through; opacity:0.8;" : "") + '">' + esc(ct.text) + ' <span class="ts-badge ts-badge-blue" style="font-size:10px; margin-left:4px;">' + (ct.isRoutine ? "🔁 Rutin Saya" : "➕ Tambahan") + '</span></div>' +
                            '<div class="ts-text-muted" style="font-size:11.5px;">' + (ct.done ? "✅ Selesai pukul " + esc(ct.doneAt || "-") + " WIB" : (ct.photo ? "📷 Foto siap — klik untuk centang" : "📷 Wajib unggah foto bukti untuk mencentang")) + '</div>' +
                        '</div>' +
                    '</label>' +
                    '<div class="task-card-actions" style="display:flex; align-items:center; gap:6px; flex-shrink:0;">' +
                        (ct.photo ? '<img src="' + esc(ct.photo) + '" class="task-thumb-img" alt="Bukti" onclick="window.tsAdminOps.viewProofPhoto(\'' + esc(ct.photo) + '\')">' : '') +
                        '<input type="file" id="adm-cproof-' + cid + '" accept="image/*" style="display:none;" onchange="window.tsAdminOps.uploadCustomTaskProof(\'' + cid + '\', this)">' +
                        '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="document.getElementById(\'adm-cproof-' + cid + '\').click()">📷 ' + (ct.photo ? "Ganti" : "Bukti") + '</button>' +
                        '<button type="button" class="ts-btn ts-btn-danger ts-btn-xs" onclick="window.tsAdminOps.removeCustomTask(\'' + cid + '\')" title="Hapus tugas tambahan">✕</button>' +
                    '</div>' +
                '</div>';
            }).join("");

            var tasksHtml = '<div style="display:flex; flex-direction:column; gap:10px;">' + stdTasksHtml + customTasksHtml + '</div>';

            bodyHtml =
                '<div class="portal-toolbar">' +
                    '<div><strong>☑️ Daily Task Checklist (Wajib Foto Bukti)</strong><div class="ts-text-muted" style="font-size:12px;">Progres hari ini: <b>' + doneCount + ' / ' + totalTasks + ' tugas selesai</b></div></div>' +
                    '<div class="portal-toolbar-actions">' +
                        '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsAdminOps.openDailyTaskGuideModal(false)" title="Buka panduan ruang Tugas Harian">ℹ️ Panduan</button>' +
                        '<button type="button" class="ts-btn ts-btn-primary ts-btn-sm" onclick="window.tsAdminOps.openAddPersonalTaskModal()" title="Tambah tugas tambahan khusus untuk akun saya">➕ Tugas Tambahan</button>' +
                        (isManager ? '<button type="button" class="ts-btn ts-btn-brown ts-btn-sm" onclick="window.tsAdminOps.addTaskTemplate()">➕ Tugas Wajib Tim</button>' : '') +
                    '</div>' +
                '</div>' +
                tasksHtml +
                '<div class="ts-card" style="margin-top:16px;">' +
                    '<div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:10px;"><h3 style="margin:0; font-size:16.5px;">📝 Daily Report (Sebelum Pulang)</h3>' + (myLog.reportSavedAt ? '<span class="ts-badge ts-badge-green">✓ Tersimpan ' + esc(myLog.reportSavedAt) + ' WIB</span>' : '<span class="ts-badge ts-badge-orange">Belum diisi</span>') + '</div>' +
                    '<textarea id="admin-daily-report-text" class="ts-textarea" rows="4" placeholder="Ringkasan pekerjaan hari ini...">' + esc(myLog.dailyReport || "") + '</textarea>' +
                    '<div style="display:flex; justify-content:flex-end; margin-top:10px;"><button type="button" class="ts-btn ts-btn-primary ts-btn-sm" onclick="window.tsAdminOps.saveDailyReport()">💾 Simpan Daily Report</button></div>' +
                '</div>';
        } else if (_subTab === "riwayat") {
            var weekMap = window.tsDB.getWeekDateMap(_riwayatOpsDate);
            var weekStart = weekMap["Senin"];
            var weekEnd = weekMap["Minggu"];
            var usersMap = window.tsDB.get("users") || {};
            var calLogsAll = window.tsDB.get("staffCalendarLogs") || {};

            // Gabungkan seluruh sumber: Check-in, Daily Task/Report, dan Aktivitas Kalender
            var mergedMap = {};
            function inPeriod(dStr) {
                if (!dStr) return false;
                if (_riwayatOpsMode === "day") return dStr === _riwayatOpsDate;
                if (_riwayatOpsMode === "week") return dStr >= weekStart && dStr <= weekEnd;
                return String(dStr).indexOf(_riwayatOpsMonth) === 0;
            }
            function ensureEntry(dateStr, uname, fallbackNama, fallbackRole) {
                if (!isManager && uname !== user.username) return null;
                if (!inPeriod(dateStr)) return null;
                var k = getLogKey(dateStr, uname);
                if (!mergedMap[k]) {
                    var uObj = usersMap[uname] || {};
                    mergedMap[k] = {
                        id: "admchk_" + dateStr + "_" + uname,
                        date: dateStr,
                        username: uname,
                        nama: fallbackNama || uObj.nama || uname,
                        role: fallbackRole || uObj.role || "staff",
                        checkIn: "",
                        checkOut: "",
                        lateMinutes: 0,
                        earlyCheckoutStatus: "",
                        earlyCheckoutReason: "",
                        calCount: 0
                    };
                }
                return mergedMap[k];
            }

            checkins.forEach(function(c) {
                if (!c || !c.date || !c.username) return;
                var row = ensureEntry(c.date, c.username, c.nama, c.role);
                if (!row) return;
                row.id = c.id || row.id;
                row.checkIn = c.checkIn || "";
                row.checkOut = c.checkOut || "";
                row.lateMinutes = Number(c.lateMinutes) || 0;
                row.earlyCheckoutStatus = c.earlyCheckoutStatus || "";
                row.earlyCheckoutReason = c.earlyCheckoutReason || "";
            });

            Object.keys(logs).forEach(function(lk) {
                var lg = logs[lk];
                if (!lg) return;
                var parts = lk.split("__");
                var dStr = lg.date || parts[0];
                var uStr = lg.username || parts[1];
                if (!dStr || !uStr) return;

                var hasAnyDone = false;
                if (lg.tasks) Object.keys(lg.tasks).forEach(function(tk) { if (lg.tasks[tk] && (lg.tasks[tk].done || lg.tasks[tk].photo)) hasAnyDone = true; });
                if (Array.isArray(lg.customTasks) && lg.customTasks.length > 0) hasAnyDone = true;
                var hasRep = Boolean(lg.dailyReport && lg.dailyReport.trim());
                if (!hasAnyDone && !hasRep) return;

                ensureEntry(dStr, uStr, lg.nama, "");
            });

            Object.keys(calLogsAll).forEach(function(ck) {
                var arr = Array.isArray(calLogsAll[ck]) ? calLogsAll[ck] : [];
                if (arr.length === 0) return;
                var parts = ck.split("__");
                if (parts.length !== 2) return;
                var row = ensureEntry(parts[0], parts[1], "", "");
                if (row) row.calCount = arr.length;
            });

            var mergedRows = Object.keys(mergedMap).map(function(k) { return mergedMap[k]; }).sort(function(a, b) {
                var cmp = String(b.date).localeCompare(String(a.date));
                return cmp !== 0 ? cmp : String(a.nama).localeCompare(String(b.nama));
            });

            var rowsHtml = mergedRows.map(function(c, idx) {
                var log = logs[getLogKey(c.date, c.username)];
                var customArr = (log && Array.isArray(log.customTasks)) ? log.customTasks : [];
                var taskDone = 0, photoCount = 0;
                if (log && log.tasks) {
                    Object.keys(log.tasks).forEach(function(k) {
                        if (log.tasks[k] && log.tasks[k].done) taskDone++;
                        if (log.tasks[k] && log.tasks[k].photo) photoCount++;
                    });
                }
                customArr.forEach(function(ct) {
                    if (ct && ct.done) taskDone++;
                    if (ct && ct.photo) photoCount++;
                });
                var totalTaskItem = templates.length + customArr.length;
                var hasReport = Boolean(log && log.dailyReport && log.dailyReport.trim());

                var checkInHtml = c.checkIn
                    ? '<span class="ts-badge ts-badge-green">' + esc(c.checkIn) + '</span>' +
                      (Number(c.lateMinutes) > 0
                          ? '<div style="margin-top:4px;"><span class="ts-badge ts-badge-red" style="font-size:10px;">⚠️ Telat ' + c.lateMinutes + ' mnt</span></div>'
                          : '<div style="margin-top:4px;"><span class="ts-badge ts-badge-green" style="font-size:10px;">✅ Tepat Waktu</span></div>')
                    : '<span class="ts-badge ts-badge-brown" style="font-size:10.5px;">Belum Check-in</span>';

                var checkOutHtml = c.checkIn
                    ? '<span class="ts-badge ' + (c.checkOut ? "ts-badge-brown" : "ts-badge-orange") + '">' + esc(c.checkOut || "Aktif") + '</span><div style="margin-top:4px;">' + renderEarlyBadge(c) + '</div>' + (c.earlyCheckoutReason ? '<div class="ts-text-muted" style="font-size:11px;">Alasan: ' + esc(c.earlyCheckoutReason) + '</div>' : '')
                    : '<span class="ts-text-muted">-</span>';

                return '<tr>' +
                    '<td>' + (idx + 1) + '</td>' +
                    '<td><strong>' + window.tsApp.formatTanggalIndo(c.date) + '</strong></td>' +
                    '<td><strong>' + esc(c.nama) + '</strong> <span class="ts-badge ts-badge-brown" style="font-size:10px;">' + esc(c.role || "staff") + '</span></td>' +
                    '<td>' + checkInHtml + '</td>' +
                    '<td>' + checkOutHtml + '</td>' +
                    '<td><b>' + taskDone + '/' + totalTaskItem + '</b> tugas • 📷 ' + photoCount + ' foto' + (c.calCount > 0 ? ' • 📅 ' + c.calCount : '') + '</td>' +
                    '<td><span class="ts-badge ' + (hasReport ? "ts-badge-green" : "ts-badge-red") + '">' + (hasReport ? "✓ Sudah" : "Belum") + '</span></td>' +
                    '<td><div style="display:flex; gap:5px; flex-wrap:wrap;"><button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsAdminOps.openDetailLogModal(\'' + esc(c.date) + '\', \'' + esc(c.username) + '\')">🔍 Bukti</button>' + (isManager && c.earlyCheckoutStatus === "pending" ? '<button type="button" class="ts-btn ts-btn-success ts-btn-xs" onclick="window.tsAdminOps.reviewEarlyCheckout(\'' + esc(c.id) + '\', \'approved\')">✅ ACC</button><button type="button" class="ts-btn ts-btn-danger ts-btn-xs" onclick="window.tsAdminOps.reviewEarlyCheckout(\'' + esc(c.id) + '\', \'rejected\')">❌</button>' : '') + '</div></td>' +
                '</tr>';
            }).join("");

            var periodPickerHtml = _riwayatOpsMode === "month"
                ? '<input type="month" class="ts-input" value="' + esc(_riwayatOpsMonth) + '" onchange="window.tsAdminOps.setRiwayatFilter(null, null, this.value)">'
                : '<input type="date" class="ts-input" value="' + esc(_riwayatOpsDate) + '" onchange="window.tsAdminOps.setRiwayatFilter(null, this.value, null)">';

            bodyHtml =
                managerApprovalStrip +
                '<div class="portal-toolbar">' +
                    '<div class="portal-toolbar-filters">' +
                        '<select class="ts-select" onchange="window.tsAdminOps.setRiwayatFilter(this.value, null, null)">' +
                            '<option value="day"' + (_riwayatOpsMode === "day" ? " selected" : "") + '>🗓️ Filter Per Hari</option>' +
                            '<option value="week"' + (_riwayatOpsMode === "week" ? " selected" : "") + '>📆 Filter Per Minggu</option>' +
                            '<option value="month"' + (_riwayatOpsMode === "month" ? " selected" : "") + '>📅 Filter Per Bulan</option>' +
                        '</select>' +
                        periodPickerHtml +
                    '</div>' +
                '</div>' +
                '<div class="ts-table-wrap"><table class="ts-table"><thead><tr><th>No</th><th>Tanggal</th><th>Nama Staf</th><th>Check-in</th><th>Check-out &amp; Status</th><th>Checklist</th><th>Report</th><th>Aksi</th></tr></thead><tbody>' +
                (rowsHtml || '<tr><td colspan="8" class="ts-text-center" style="padding:24px;">Belum ada riwayat kerja pada periode ini.</td></tr>') + '</tbody></table></div>';
        }

        container.innerHTML = subTabsHtml + bodyHtml;
        if (_subTab === "harian") {
            window.tsAdminOps.maybeShowDailyTaskGuide();
        }
    };
})();