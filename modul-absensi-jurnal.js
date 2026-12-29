/* =========================================================================
   TRIKA SENTIA — MODUL PRESENSI MENGAJAR, TEACHING JOURNAL, & REKAP PRESENSI
   Fitur:
   1. Check-in & Check-out Part-Time Tutor (GPS 100m + Wi-Fi + Izin Pulang Cepat)
   2. Presensi Mengajar: daftar slot hari ini (termasuk sesi pengganti 1x) ->
      spreadsheet centang siswa + Catatan Khusus per Anak + Mata Pelajaran,
      Judul Materi, Topik, Keterangan (otomatis tersinkron ke Rapor Siswa)
   3. Rekap Presensi: Per Hari, Per Minggu, & Per Bulan
      (Karyawan melihat rekap sendiri, Manager melihat semua karyawan)
   ========================================================================= */

(function() {
    var _subTab = "presensi"; // "presensi" atau "rekap"
    var _selectedDate = "";
    var _selectedSlotId = "";
    var _selectedOverrideId = "";
    var _loadedDraftKey = "";

    var _draftRecords = {};
    var _draftStudentNotes = {};
    var _draftAllAbsent = false;
    var _draftMapel = "";
    var _draftJudulMateri = "";
    var _draftTopik = "";
    var _draftKeterangan = "";
    var _draftPhoto = "";

    // State Rekap Presensi
    var _rekapMode = "month";   // "day", "week", "month"
    var _rekapDate = "";
    var _rekapMonth = "";
    var _rekapStaffFilter = "ALL";
    var _rekapSesiFilter = "ALL";
    var _rekapStatusFilter = "ALL";

    function getNowTimeHHMM() {
        var d = new Date();
        return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
    }

    function compressImageToDataUrl(file, maxWidth, quality, cb) {
        if (!file) return cb("");
        var reader = new FileReader();
        reader.onload = function(e) {
            var img = new Image();
            img.onload = function() {
                var w = img.width, h = img.height, limit = maxWidth || 640;
                if (w > limit) { h = Math.round(h * (limit / w)); w = limit; }
                var canvas = document.createElement("canvas");
                canvas.width = Math.max(1, w);
                canvas.height = Math.max(1, h);
                var ctx = canvas.getContext("2d");
                ctx.fillStyle = "#ffffff";
                ctx.fillRect(0, 0, canvas.width, canvas.height);
                ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                cb(canvas.toDataURL("image/jpeg", quality || 0.65));
            };
            img.onerror = function() { cb(""); };
            img.src = e.target.result;
        };
        reader.onerror = function() { cb(""); };
        reader.readAsDataURL(file);
    }

    function getAccessibleEffectiveSlots(dateISO) {
        var user = window.tsAuth.getUser();
        if (!user) return [];
        var isManagerOrAdmin = (user.role === "manager" || user.role === "admin");
        return window.tsDB.getEffectiveSessionsForDate(dateISO, isManagerOrAdmin ? null : user.username);
    }

    function findActiveSlot(dateISO) {
        var list = getAccessibleEffectiveSlots(dateISO);
        if (list.length === 0) return null;
        var found = null;
        if (_selectedOverrideId) {
            found = list.find(function(x) { return x.overrideId === _selectedOverrideId; });
        }
        if (!found && _selectedSlotId) {
            found = list.find(function(x) { return x.baseScheduleId === _selectedSlotId; });
        }
        if (!found) {
            found = list[0];
            _selectedSlotId = found.baseScheduleId;
            _selectedOverrideId = found.overrideId || "";
        }
        return found;
    }

    function getSessionRecordId(slot, dateISO) {
        if (!slot) return "";
        return "att_" + slot.baseScheduleId + "_" + dateISO + (slot.overrideId ? "_" + slot.overrideId : "");
    }

    var LOCAL_DRAFT_STORAGE_KEY = "ts_presensi_temp_drafts_v1";

    function readAllLocalDrafts() {
        try {
            var raw = localStorage.getItem(LOCAL_DRAFT_STORAGE_KEY);
            var parsed = raw ? JSON.parse(raw) : {};
            return (parsed && typeof parsed === "object") ? parsed : {};
        } catch (e) {
            return {};
        }
    }

    function writeLocalDraft(draftKey, payloadObj) {
        if (!draftKey) return;
        try {
            var all = readAllLocalDrafts();
            all[draftKey] = payloadObj;
            localStorage.setItem(LOCAL_DRAFT_STORAGE_KEY, JSON.stringify(all));
        } catch (e) {}
    }

    function removeLocalDraft(draftKey) {
        if (!draftKey) return;
        try {
            var all = readAllLocalDrafts();
            if (all[draftKey]) {
                delete all[draftKey];
                localStorage.setItem(LOCAL_DRAFT_STORAGE_KEY, JSON.stringify(all));
            }
        } catch (e) {}
    }

    function persistCurrentDraftLocally() {
        if (!_loadedDraftKey) return;
        writeLocalDraft(_loadedDraftKey, {
            records: Object.assign({}, _draftRecords),
            studentNotes: Object.assign({}, _draftStudentNotes),
            allAbsent: Boolean(_draftAllAbsent),
            mapel: _draftMapel || "",
            judulMateri: _draftJudulMateri || "",
            topik: _draftTopik || "",
            keterangan: _draftKeterangan || "",
            foto: _draftPhoto || "",
            updatedAt: Date.now()
        });
    }

    function toPreviewableImgUrl(url) {
        var s = String(url || "").trim();
        if (!s) return "";
        var m = s.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/) ||
                s.match(/drive\.google\.com\/open\?id=([a-zA-Z0-9_-]+)/) ||
                s.match(/drive\.google\.com\/uc\?.*id=([a-zA-Z0-9_-]+)/);
        if (m && m[1]) return "https://drive.google.com/thumbnail?id=" + m[1] + "&sz=w1000";
        return s;
    }

    function buildDriveMonthFolderName(isoDate) {
        var bulan = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
        var p = String(isoDate || window.tsApp.getTodayISO()).split("-");
        if (p.length >= 2) {
            var y = p[0];
            var mNum = parseInt(p[1], 10) || 1;
            return y + "-" + String(mNum).padStart(2, "0") + " (" + (bulan[mNum - 1] || p[1]) + " " + y + ")";
        }
        return "Lainnya";
    }

    function ensureDraftLoaded(forceReload) {
        if (!_selectedDate) _selectedDate = window.tsApp.getTodayISO();
        var activeSlot = findActiveSlot(_selectedDate);
        if (!activeSlot) {
            _loadedDraftKey = "";
            _draftRecords = {};
            _draftStudentNotes = {};
            return null;
        }

        var draftKey = getSessionRecordId(activeSlot, _selectedDate);
        var sesiStudents = window.tsDB.getSessionStudents(activeSlot);

        if (!forceReload && _loadedDraftKey === draftKey) {
            sesiStudents.forEach(function(st) {
                if (_draftRecords[st.id] === undefined) _draftRecords[st.id] = "";
                if (_draftStudentNotes[st.id] === undefined) _draftStudentNotes[st.id] = "";
            });
            return activeSlot;
        }

        _loadedDraftKey = draftKey;
        _draftRecords = {};
        _draftStudentNotes = {};
        _draftAllAbsent = false;
        _draftMapel = "";
        _draftJudulMateri = "";
        _draftTopik = "";
        _draftKeterangan = "";
        _draftPhoto = "";

        var existing = (window.tsDB.get("attendanceSessions") || []).find(function(s) {
            return s.id === draftKey || (s.slotId === activeSlot.baseScheduleId && s.date === _selectedDate && String(s.overrideId || "") === String(activeSlot.overrideId || ""));
        });
        var localDraft = readAllLocalDrafts()[draftKey] || null;

        // Jika sesi sudah final (isComplete) & lebih baru dari draf lokal, gunakan data final.
        // Jika belum final atau draf lokal lebih baru, muat draf sementara agar tidak pernah hilang.
        var existingTs = (existing && existing.savedAt) ? new Date(existing.savedAt).getTime() : 0;
        var useLocalDraft = Boolean(localDraft && (!existing || !existing.isComplete || (Number(localDraft.updatedAt) || 0) > existingTs));
        var src = useLocalDraft ? localDraft : existing;

        if (src) {
            _draftAllAbsent = Boolean(src.allAbsent);
            _draftMapel = src.mapel || (existing && existing.mapel) || "";
            _draftJudulMateri = src.judulMateri || (existing && existing.judulMateri) || "";
            _draftTopik = src.topik || (existing && existing.topik) || "";
            _draftKeterangan = src.keterangan || (existing && existing.keterangan) || "";
            _draftPhoto = src.foto || (existing && existing.foto) || "";
            sesiStudents.forEach(function(st) {
                var rVal = (src.records && src.records[st.id] !== undefined) ? src.records[st.id] : ((existing && existing.records && existing.records[st.id]) || "");
                var nVal = (src.studentNotes && src.studentNotes[st.id] !== undefined) ? src.studentNotes[st.id] : ((existing && existing.studentNotes && existing.studentNotes[st.id]) || "");
                _draftRecords[st.id] = rVal;
                _draftStudentNotes[st.id] = nVal;
            });
        } else {
            sesiStudents.forEach(function(st) {
                _draftRecords[st.id] = "";
                _draftStudentNotes[st.id] = "";
            });
        }
        return activeSlot;
    }

    function syncDraftInputsFromDom() {
        var elMapel = document.getElementById("pres-mapel");
        var elJudul = document.getElementById("pres-judul");
        var elTopik = document.getElementById("pres-topik");
        var elKet = document.getElementById("pres-ket");
        if (elMapel) _draftMapel = elMapel.value;
        if (elJudul) _draftJudulMateri = elJudul.value;
        if (elTopik) _draftTopik = elTopik.value;
        if (elKet) _draftKeterangan = elKet.value;

        document.querySelectorAll(".pres-std-note-inp").forEach(function(el) {
            var sid = el.getAttribute("data-sid");
            if (sid) _draftStudentNotes[sid] = el.value;
        });
    }

    function rerender() {
        var activeTab = (window.tsApp && typeof window.tsApp.getActiveTab === "function") ? window.tsApp.getActiveTab() : "";
        if (activeTab === "dashboard") {
            window.tsApp.openPortalTab("dashboard");
            return;
        }
        var cont = document.getElementById("portal-main-content");
        if (cont) window.renderTabAbsensiTutor(cont);
    }

    window.tsAbsensiJurnal = {
        setSubTab: function(tabName) {
            syncDraftInputsFromDom();
            _subTab = tabName;
            rerender();
        },

        // Dibuka dari tombol "Presensi Mengajar" (Dashboard maupun Jadwal & Kuota)
        openPresensiHub: function(dateStrOpt) {
            _subTab = "presensi";
            _selectedDate = dateStrOpt || window.tsApp.getTodayISO();
            _selectedSlotId = "";
            _selectedOverrideId = "";
            _loadedDraftKey = "";
            window.tsApp.openPortalTab("absensi-tutor");
        },

        // Dibuka dari tombol "Rekap Presensi Mengajar" di halaman Tutor & Staf
        openRekapPresensiHub: function() {
            _subTab = "rekap";
            window.tsApp.openPortalTab("absensi-tutor");
        },

        openDirectSession: function(slotId, dateStr, overrideId) {
            _subTab = "presensi";
            _selectedDate = dateStr || window.tsApp.getTodayISO();
            _selectedSlotId = slotId || "";
            _selectedOverrideId = overrideId || "";
            _loadedDraftKey = "";
            ensureDraftLoaded(true);
        },

        selectPresensiDate: function(dateISO) {
            _selectedDate = dateISO || window.tsApp.getTodayISO();
            _selectedSlotId = "";
            _selectedOverrideId = "";
            _loadedDraftKey = "";
            rerender();
        },

        selectSlotCard: function(baseSlotId, overrideId) {
            syncDraftInputsFromDom();
            _selectedSlotId = baseSlotId;
            _selectedOverrideId = overrideId || "";
            _loadedDraftKey = "";
            ensureDraftLoaded(true);
            rerender();
            setTimeout(function() {
                var target = document.getElementById("presensi-form-section");
                if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
            }, 60);
        },

        updateStudentNoteDraft: function(studentId, val) {
            _draftStudentNotes[studentId] = val;
            persistCurrentDraftLocally();
        },

        onDraftFieldInput: function() {
            syncDraftInputsFromDom();
            persistCurrentDraftLocally();
        },

        // === CHECK-IN & CHECK-OUT PART-TIME TUTOR (DIPANGGIL DARI DASHBOARD) ===
        handleTutorCheckInOut: async function(actionType) {
            var self = this;
            var user = window.tsAuth.getUser();
            if (!user) return;

            window.tsApp.toast("Memeriksa GPS 100m & jaringan Wi-Fi...", "");
            var gpsCheck = await window.tsNetwork.verifyGpsRadius();
            if (!gpsCheck.allowed) {
                window.tsApp.dialog("alert", "📍 Di Luar Radius GPS Bimbel", gpsCheck.message, "");
                return;
            }

            var netCheck = await window.tsNetwork.verifyAttendanceAccess();
            if (!netCheck.allowed && netCheck.needPin) {
                window.tsApp.dialog("prompt", "⚡ Verifikasi Mode Darurat", netCheck.message + "\n\nMasukkan 4 digit PIN Darurat:", "", async function(pinVal) {
                    if (pinVal === null) return;
                    var recheck = await window.tsNetwork.verifyAttendanceAccess(pinVal);
                    if (!recheck.allowed) { window.tsApp.toast("PIN Darurat salah.", "error"); return; }
                    self.proceedTutorCheckInOut(actionType, recheck, gpsCheck);
                });
                return;
            }
            if (!netCheck.allowed) {
                window.tsApp.dialog("alert", "⛔ Check-in/Check-out Dibatasi", netCheck.message, "");
                return;
            }
            this.proceedTutorCheckInOut(actionType, netCheck, gpsCheck);
        },

        proceedTutorCheckInOut: function(actionType, netInfo, gpsInfo, skipMoodPrompt) {
            var self = this;
            var user = window.tsAuth.getUser();
            var today = window.tsApp.getTodayISO();
            var dayName = window.tsApp.getIndonesianDayName(today);
            var win = window.tsDB.getTutorDayWindow(user.username, today);
            var nowHHMM = getNowTimeHHMM();
            var nowMin = window.tsDB.timeToMinutes(nowHHMM);

            if (actionType === "in") {
                var lateMinutes = 0;
                if (win.hasSchedule && win.firstStart) {
                    var startMin = window.tsDB.timeToMinutes(win.firstStart);
                    if (nowMin > startMin) lateMinutes = nowMin - startMin;
                }
                this.commitTutorCheckInOut("in", netInfo, gpsInfo, win, lateMinutes, false, "");
                return;
            }

            if (!skipMoodPrompt && window.tsApp && typeof window.tsApp.openCheckoutMoodPrompt === "function") {
                window.tsApp.openCheckoutMoodPrompt(function() {
                    self.proceedTutorCheckInOut("out", netInfo, gpsInfo, true);
                });
                return;
            }

            var isEarly = false;
            if (win.hasSchedule && win.lastEnd) {
                var endMin = window.tsDB.timeToMinutes(win.lastEnd);
                if (nowMin < endMin) isEarly = true;
            }

            if (isEarly) {
                window.tsApp.dialog(
                    "prompt",
                    "⏳ Pulang Sebelum Jam Mengajar Terakhir",
                    "Jadwal mengajar terakhir Anda hari " + dayName + " selesai pukul " + win.lastEnd + " WIB (sekarang pukul " + nowHHMM + " WIB).\n\nTuliskan alasan pulang lebih cepat untuk konfirmasi Manager:",
                    "",
                    function(reason) {
                        if (reason === null) return;
                        self.commitTutorCheckInOut("out", netInfo, gpsInfo, win, 0, true, String(reason || "").trim() || "Pulang lebih awal");
                    }
                );
                return;
            }
            this.commitTutorCheckInOut("out", netInfo, gpsInfo, win, 0, false, "");
        },

        commitTutorCheckInOut: function(actionType, netInfo, gpsInfo, dayWin, lateMinutes, isEarly, earlyReason) {
            var user = window.tsAuth.getUser();
            var today = window.tsApp.getTodayISO();
            var nowTime = getNowTimeHHMM();
            var list = window.tsDB.get("adminCheckins") || [];
            var recId = "tutchk_" + today + "_" + user.username;
            var idx = list.findIndex(function(x) { return x.id === recId; });

            var lateNote = lateMinutes > 0 ? ("⚠️ Terlambat " + lateMinutes + " mnt") : "✅ Tepat Waktu";
            var locNote = (gpsInfo && gpsInfo.distance !== null ? "📍 GPS " + gpsInfo.distance + "m" : (gpsInfo.label || "📍 Lolos GPS"));

            if (actionType === "in") {
                var newRec = {
                    id: recId, date: today, username: user.username, nama: user.nama, role: "tutor",
                    scheduledCheckIn: dayWin.hasSchedule ? dayWin.firstStart : "Fleksibel",
                    scheduledCheckout: dayWin.hasSchedule ? dayWin.lastEnd : "Fleksibel",
                    checkIn: nowTime, checkOut: "", lateMinutes: lateMinutes,
                    networkIn: locNote + " • " + (dayWin.hasSchedule ? lateNote : "Kelas Tambahan"),
                    networkOut: "", earlyCheckoutStatus: "", earlyCheckoutReason: "", earlyReviewedBy: ""
                };
                if (idx !== -1) list[idx].checkIn = list[idx].checkIn || nowTime;
                else list.unshift(newRec);
                window.tsDB.set("adminCheckins", list);
                window.tsApp.toast("Check-in Tutor berhasil (" + nowTime + " WIB)!", "success");
            } else {
                if (idx === -1) { window.tsApp.toast("Check-in dulu sebelum Check-out.", "error"); return; }
                list[idx].checkOut = nowTime;
                list[idx].networkOut = locNote;
                if (isEarly) {
                    list[idx].earlyCheckoutStatus = "pending";
                    list[idx].earlyCheckoutReason = earlyReason;
                    list[idx].earlyReviewedBy = "";
                    window.tsApp.toast("Check-out tercatat (" + nowTime + " WIB) — Menunggu Konfirmasi Manager.", "");
                } else {
                    list[idx].earlyCheckoutStatus = "";
                    window.tsApp.toast("Check-out Tutor berhasil (" + nowTime + " WIB)!", "success");
                }
                window.tsDB.set("adminCheckins", list);
                window.tsApp.updateAlertBadge();
            }
            rerender();
        },

        // === INTERAKSI SPREADSHEET PRESENSI SISWA ===
        toggleStudentCheckbox: function(studentId, isChecked) {
            syncDraftInputsFromDom();
            _draftRecords[studentId] = isChecked ? "H" : "A";
            var hasH = Object.keys(_draftRecords).some(function(id) { return _draftRecords[id] === "H"; });
            _draftAllAbsent = !hasH;
            rerender();
        },

        setStudentStatus: function(studentId, statusCode) {
            syncDraftInputsFromDom();
            _draftRecords[studentId] = statusCode;
            var hasH = Object.keys(_draftRecords).some(function(id) { return _draftRecords[id] === "H"; });
            _draftAllAbsent = !hasH;
            rerender();
        },

        markAllPresent: function() {
            syncDraftInputsFromDom();
            Object.keys(_draftRecords).forEach(function(id) { _draftRecords[id] = "H"; });
            _draftAllAbsent = false;
            rerender();
            window.tsApp.toast("Semua siswa dicentang Hadir (1 Sesi Penuh).", "");
        },

        markAllAbsent: function() {
            syncDraftInputsFromDom();
            Object.keys(_draftRecords).forEach(function(id) { _draftRecords[id] = "I"; });
            _draftAllAbsent = true;
            rerender();
            window.tsApp.toast("Semua siswa tidak hadir — otomatis terhitung 0.5 Sesi.", "");
        },

        handlePresensiPhoto: function(inputEl) {
            var file = inputEl && inputEl.files ? inputEl.files[0] : null;
            if (!file) return;
            syncDraftInputsFromDom();
            compressImageToDataUrl(file, 640, 0.65, function(dataUrl) {
                _draftPhoto = dataUrl;
                persistCurrentDraftLocally();
                var prev = document.getElementById("pres-photo-preview");
                if (prev && dataUrl) { prev.src = toPreviewableImgUrl(dataUrl); prev.style.display = "block"; }
                window.tsApp.toast("Foto dokumentasi siap disimpan.", "success");
            });
        },

        savePresensiMengajar: async function(e, isComplete) {
            if (e) e.preventDefault();
            syncDraftInputsFromDom();
            var activeSlot = ensureDraftLoaded(false);
            if (!activeSlot) { window.tsApp.toast("Pilih sesi mengajar terlebih dahulu.", "error"); return; }
            if (activeSlot.cancelMode === "manual") {
                window.tsApp.toast("Sesi ini sedang berstatus Cancel. Aktifkan lagi di Jadwal & Kuota jika kelas tetap berlangsung.", "error");
                return;
            }

            // === MODE SIMPAN SEMENTARA (BEBAS BLOKIR, LANGSUNG TERSIMPAN PERMANEN SEBAGAI DRAF) ===
            if (!isComplete) {
                persistCurrentDraftLocally();
                this.commitSavePresensi(activeSlot, { label: "Draf Sementara" }, { distance: null, label: "⏳ Absensi Sementara" }, false);
                return;
            }

            // === MODE SELESAIKAN SESI & SIMPAN AGENDA (VALIDASI PENUH + UPLOAD GDRIVE BERFOLDER) ===
            var unselectedIds = Object.keys(_draftRecords).filter(function(id) { return !_draftRecords[id]; });
            if (unselectedIds.length > 0) {
                window.tsApp.toast("Mohon lengkapi absensi (pilih H/S/I/A) untuk semua siswa di kelas ini.", "error");
                return;
            }
            if (!_draftMapel.trim() || !_draftJudulMateri.trim()) {
                window.tsApp.toast("Mata Pelajaran dan Judul Materi wajib diisi untuk menyelesaikan sesi.", "error");
                return;
            }
            if (!_draftPhoto) {
                window.tsApp.toast("📷 Foto laporan kelas wajib dilampirkan sebelum menyelesaikan sesi.", "error");
                return;
            }

            var btnSubmit = (e && e.currentTarget) ? e.currentTarget : ((e && e.target) ? e.target : null);
            var originalBtnText = btnSubmit ? btnSubmit.textContent : "✅ Selesaikan Sesi & Simpan Agenda";
            if (btnSubmit) {
                btnSubmit.disabled = true;
                btnSubmit.textContent = "⏳ Verifikasi GPS & Upload Foto...";
            }

            try {
                var gpsCheck = await window.tsNetwork.verifyGpsRadius();
                if (!gpsCheck.allowed) {
                    window.tsApp.dialog("alert", "📍 Verifikasi GPS Gagal", gpsCheck.message, "");
                    return;
                }

                var netCheck = await window.tsNetwork.verifyAttendanceAccess();

                // Tentukan pengajar & program untuk struktur folder otomatis Google Drive:
                // [Folder Utama] / Presensi Mengajar / [Bulan] / [Nama Tutor] / [Nama Program]
                var user = window.tsAuth.getUser();
                var staffNameMap = window.tsDB.getStaffNameMap();
                var pengajarSelect = document.getElementById("pres-pengajar-select");
                var pengajarUser = (pengajarSelect && pengajarSelect.value)
                    ? pengajarSelect.value
                    : (user.role === "tutor" || user.role === "fulltimer" ? user.username : ((activeSlot.tutorUsernames && activeSlot.tutorUsernames[0]) || user.username));
                var pengajarName = staffNameMap[pengajarUser] || pengajarUser;
                var programName = window.tsDB.getProgramNameOnly(activeSlot) || "Program";
                var monthFolder = buildDriveMonthFolderName(_selectedDate);
                var folderPath = ["Presensi Mengajar", monthFolder, pengajarName, programName];

                if (_draftPhoto && _draftPhoto.indexOf("data:") === 0) {
                    var mime = _draftPhoto.split(";")[0].split(":")[1] || "image/jpeg";
                    var safeProg = String(programName).replace(/[^a-zA-Z0-9]+/g, "_");
                    var fName = "Presensi_" + _selectedDate + "_" + safeProg + "_" + activeSlot.jamMulai.replace(":", "") + ".jpg";
                    var driveUrl = await window.tsApp.uploadToGDrive(_draftPhoto, mime, fName, "PRESENSI", folderPath);
                    _draftPhoto = driveUrl;
                }

                this.commitSavePresensi(activeSlot, netCheck, gpsCheck, true);
            } catch (err) {
                window.tsApp.toast("Gagal upload foto laporan ke GDrive: " + (err ? err.message : "Cek koneksi"), "error");
            } finally {
                if (btnSubmit) { btnSubmit.disabled = false; btnSubmit.textContent = originalBtnText; }
            }
        },

        commitSavePresensi: function(activeSlot, netInfo, gpsInfo, isCompleteFlag) {
            var user = window.tsAuth.getUser();
            var staffNameMap = window.tsDB.getStaffNameMap();
            var pengajarSelect = document.getElementById("pres-pengajar-select");
            var pengajarUser = (pengajarSelect && pengajarSelect.value)
                ? pengajarSelect.value
                : (user.role === "tutor" || user.role === "fulltimer" ? user.username : ((activeSlot.tutorUsernames && activeSlot.tutorUsernames[0]) || user.username));

            var pengajarName = staffNameMap[pengajarUser] || pengajarUser;
            var sesiLabel = window.tsDB.getScheduleLabel(activeSlot);
            var recId = getSessionRecordId(activeSlot, _selectedDate);
            var recordsCopy = Object.assign({}, _draftRecords);

            var studentNotesClean = {};
            Object.keys(recordsCopy).forEach(function(sid) {
                var txt = String(_draftStudentNotes[sid] || "").trim();
                if (txt) studentNotesClean[sid] = txt;
            });

            var presentCount = 0;
            var selectedCount = 0;
            Object.keys(recordsCopy).forEach(function(sid) {
                if (recordsCopy[sid]) selectedCount++;
                if (recordsCopy[sid] === "H") presentCount++;
            });

            var isFinalComplete = Boolean(isCompleteFlag && _draftMapel.trim() !== "" && _draftPhoto !== "");
            var isHalfSession = isFinalComplete ? (_draftAllAbsent || presentCount === 0) : (_draftAllAbsent || (selectedCount > 0 && presentCount === 0));
            var sesiValue = isHalfSession ? 0.5 : 1;
            var nowTime = getNowTimeHHMM();
            var netStr = (gpsInfo && gpsInfo.distance !== null ? "📍 GPS " + gpsInfo.distance + "m" : ((gpsInfo && gpsInfo.label) || "📍 Tersimpan"));
            var fotoForDb = (_draftPhoto && _draftPhoto.indexOf("data:") !== 0) ? _draftPhoto : "";

            // 1. Simpan ke attendanceSessions
            var sessions = window.tsDB.get("attendanceSessions") || [];
            var sIdx = sessions.findIndex(function(x) { return x.id === recId; });
            var sessionPayload = {
                id: recId,
                date: _selectedDate,
                slotId: activeSlot.baseScheduleId,
                overrideId: activeSlot.overrideId || "",
                isOverride: Boolean(activeSlot.isOverride),
                isSwapOverride: Boolean(activeSlot.isSwapOverride),
                overrideBadge: activeSlot.overrideBadge || "",
                programId: activeSlot.programId,
                jenisKelas: activeSlot.jenisKelas || "Reguler",
                ruangan: activeSlot.ruangan || "-",
                jamMulai: activeSlot.jamMulai,
                durasiMenit: activeSlot.durasiMenit,
                className: sesiLabel,
                tutorUsername: pengajarUser,
                tutorName: pengajarName,
                records: recordsCopy,
                studentNotes: studentNotesClean,
                allAbsent: isHalfSession,
                presentCount: presentCount,
                totalStudents: Object.keys(recordsCopy).length,
                mapel: _draftMapel.trim(),
                judulMateri: _draftJudulMateri.trim(),
                topik: _draftTopik.trim(),
                keterangan: _draftKeterangan.trim(),
                foto: fotoForDb,
                isDraft: !isFinalComplete,
                isComplete: isFinalComplete,
                savedAt: new Date().toISOString(),
                savedBy: user.nama,
                networkMode: netStr
            };
            if (sIdx !== -1) sessions[sIdx] = sessionPayload;
            else sessions.unshift(sessionPayload);
            window.tsDB.set("attendanceSessions", sessions);

            // 2. Sinkronkan ke tutorAttendance (lengkap dengan foto untuk Rekap Presensi & Sesiku)
            var tutorAtt = window.tsDB.get("tutorAttendance") || [];
            var tIdx = tutorAtt.findIndex(function(x) { return x.sessionId === recId && x.tutorUsername === pengajarUser; });
            var tRec = {
                id: "tatt_" + recId + "_" + pengajarUser,
                sessionId: recId,
                date: _selectedDate,
                timeIn: (tIdx !== -1 && tutorAtt[tIdx].timeIn) ? tutorAtt[tIdx].timeIn : nowTime,
                slotId: activeSlot.baseScheduleId,
                className: sesiLabel + " (" + activeSlot.ruangan + ")",
                isOverride: Boolean(activeSlot.isOverride),
                isSwapOverride: Boolean(activeSlot.isSwapOverride),
                overrideBadge: activeSlot.overrideBadge || "",
                tutorUsername: pengajarUser,
                tutorName: pengajarName,
                sesiValue: sesiValue,
                mapel: sessionPayload.mapel,
                judulMateri: sessionPayload.judulMateri,
                topik: sessionPayload.topik,
                keterangan: sessionPayload.keterangan,
                foto: fotoForDb,
                isComplete: isFinalComplete,
                note: !isFinalComplete
                    ? ("⏳ Sementara (Hadir " + presentCount + "/" + sessionPayload.totalStudents + " siswa)")
                    : (isHalfSession ? "Semua siswa tidak hadir (0.5 Sesi)" : ("Hadir " + presentCount + "/" + sessionPayload.totalStudents + " siswa")),
                networkMode: netStr
            };
            if (tIdx !== -1) tutorAtt[tIdx] = tRec;
            else tutorAtt.unshift(tRec);
            window.tsDB.set("tutorAttendance", tutorAtt);

            // Jika hanya Simpan Sementara: pertahankan draf lokal & jangan kirim notifikasi Alpha/Rapor dulu
            if (!isFinalComplete) {
                persistCurrentDraftLocally();
                window.tsApp.updateAlertBadge();
                rerender();
                window.tsApp.toast("💾 Absensi sementara tersimpan! Anda bisa melanjutkan & melengkapi nanti.", "success");
                return;
            }

            // Sesi Selesai Final -> hapus draf sementara lokal & sinkronkan ke Journal + Rapor
            removeLocalDraft(recId);

            // 3. Sinkronkan ke Teaching Journal
            var journals = window.tsDB.get("journals") || [];
            var jId = "jrn_" + recId;
            var jIdx = journals.findIndex(function(j) { return j.id === jId; });
            var jPayload = {
                id: jId, date: _selectedDate, slotId: activeSlot.baseScheduleId, className: sesiLabel,
                tutorUsername: pengajarUser, tutorName: pengajarName,
                mapel: sessionPayload.mapel, materi: sessionPayload.judulMateri,
                topik: sessionPayload.topik, catatan: sessionPayload.keterangan,
                foto: sessionPayload.foto, createdAt: new Date().toISOString()
            };
            if (jIdx !== -1) journals[jIdx] = jPayload;
            else journals.unshift(jPayload);
            window.tsDB.set("journals", journals);

            // 4. SINKRON OTOMATIS KE RAPOR BULANAN SETIAP SISWA DI SESI INI
            if (window.tsPdf && typeof window.tsPdf.syncRaporFromAttendance === "function") {
                window.tsPdf.syncRaporFromAttendance(sessionPayload);
            }

            // 5. Cek siswa yang mencapai batas Alpha >= 5
            var threshold = Number((window.tsDB.get("config") || {}).alphaThreshold) || 5;
            var students = window.tsDB.get("students") || [];
            var flaggedNames = [];
            Object.keys(recordsCopy).forEach(function(sid) {
                if (recordsCopy[sid] === "A") {
                    var totalAlpha = window.tsDB.getStudentAlphaCount(sid);
                    if (totalAlpha >= threshold) {
                        var stObj = students.find(function(x) { return x.id === sid; });
                        if (stObj) flaggedNames.push(stObj.nama + " (" + totalAlpha + "x Alpha)");
                    }
                }
            });

            _loadedDraftKey = "";
            window.tsApp.updateAlertBadge();
            rerender();

            if (flaggedNames.length > 0) {
                window.tsApp.dialog("alert", "🚨 Peringatan Tindak Lanjut Alpha", "Presensi, materi & Rapor bulanan otomatis tersinkron (" + sesiValue + " Sesi).\n\nSiswa mencapai batas " + threshold + "x Alpha & ditandai MERAH di Data Mutasi:\n• " + flaggedNames.join("\n• "), "");
            } else {
                window.tsApp.toast("✅ Presensi, Foto Google Drive, Materi & Rapor Siswa tersimpan!", "success");
            }
        },

        // === FILTER REKAP PRESENSI (PER HARI, PER MINGGU, PER BULAN, KARYAWAN, & SESI) ===
        setRekapFilter: function(modeVal, dateVal, monthVal, staffVal, sesiVal, statusVal) {
            if (modeVal !== null && modeVal !== undefined) _rekapMode = modeVal;
            if (dateVal !== null && dateVal !== undefined) _rekapDate = dateVal;
            if (monthVal !== null && monthVal !== undefined) _rekapMonth = monthVal;
            if (staffVal !== null && staffVal !== undefined) {
                _rekapStaffFilter = staffVal;
                _rekapSesiFilter = "ALL";
            }
            if (sesiVal !== null && sesiVal !== undefined) _rekapSesiFilter = sesiVal;
            if (statusVal !== null && statusVal !== undefined) _rekapStatusFilter = statusVal;
            rerender();
        },

        exportRekapPdf: function() {
            var user = window.tsAuth.getUser();
            if (!user) return;
            var data = computeRekapDataset(user);
            if (window.tsPdf && typeof window.tsPdf.printRekapPresensi === "function") {
                window.tsPdf.printRekapPresensi(data);
            } else {
                window.tsApp.toast("Modul PDF belum siap.", "error");
            }
        },

        flagStudentLate: function(studentId, slotId) {
            var lates = window.tsDB.get("lateNotifications") || [];
            var targetDate = _selectedDate || window.tsApp.getTodayISO();
            if (!lates.some(function(l) { return l.studentId === studentId && l.date === targetDate && l.status === "pending"; })) {
                lates.push({
                    id: "late_" + Date.now(),
                    studentId: studentId,
                    slotId: slotId || _selectedSlotId || "",
                    date: targetDate,
                    status: "pending",
                    notifiedBy: (window.tsAuth.getUser() || {}).nama || "Tutor"
                });
                window.tsDB.set("lateNotifications", lates);
                window.tsApp.updateAlertBadge();
                window.tsApp.toast("Notifikasi siswa terlambat dikirim ke Manager/Admin!", "success");
                rerender();
            }
        },

        toPreviewableImgUrl: toPreviewableImgUrl,

        viewPhoto: function(src, title) {
            var rawUrl = String(src || "").trim();
            if (!rawUrl) return;
            var imgUrl = toPreviewableImgUrl(rawUrl);
            var isExtUrl = /^https?:\/\//i.test(rawUrl);
            var esc = window.tsApp.escapeHtml;
            var html =
                '<div class="ts-text-center">' +
                    '<img src="' + esc(imgUrl) + '" alt="Foto Presensi" style="max-width:100%; max-height:66vh; margin:0 auto; border-radius:12px; border:1px solid var(--ts-border); object-fit:contain;" onerror="this.style.display=\'none\'; document.getElementById(\'ts-photo-fb-note\').style.display=\'block\';">' +
                    '<div id="ts-photo-fb-note" style="display:none; padding:18px; color:var(--ts-muted); font-size:13px;">Pratinjau tidak dapat dimuat langsung. Klik tombol di bawah untuk membuka foto asli di Google Drive.</div>' +
                    (isExtUrl ? '<div style="margin-top:12px;"><a href="' + esc(rawUrl) + '" target="_blank" rel="noopener" class="ts-btn ts-btn-primary ts-btn-sm">📂 Buka Foto Asli di Google Drive ↗</a></div>' : '') +
                '</div>';
            window.tsApp.openDynamicModal("📷 " + esc(title || "Foto Bukti Mengajar"), html, 660);
        }
    };

    // =====================================================================
    // HELPER & BUILDER REKAP PRESENSI (PERIODE, KARYAWAN, SESI, & EXPORT PDF)
    // =====================================================================
    function computeRekapDataset(user) {
        var isManager = user && user.role === "manager";
        var today = window.tsApp.getTodayISO();
        if (!_rekapDate) _rekapDate = today;
        if (!_rekapMonth) _rekapMonth = window.tsApp.getMonthKey();
        if (!isManager) _rekapStaffFilter = user.username;

        var allStaff = window.tsDB.getAllAssignableStaff();
        var staffNameMap = window.tsDB.getStaffNameMap();
        var allSchedules = window.tsDB.get("schedules") || [];
        var allTutorAtt = window.tsDB.get("tutorAttendance") || [];
        var allCheckins = window.tsDB.get("adminCheckins") || [];

        var sesiOptionsList = allSchedules.filter(function(sch) {
            if (!isManager) return window.tsDB.getSlotTutors(sch).indexOf(user.username) !== -1;
            if (_rekapStaffFilter !== "ALL") return window.tsDB.getSlotTutors(sch).indexOf(_rekapStaffFilter) !== -1;
            return true;
        }).sort(function(a, b) {
            var d = window.tsDB.DAYS_ORDER.indexOf(a.hari) - window.tsDB.DAYS_ORDER.indexOf(b.hari);
            return d !== 0 ? d : (window.tsDB.timeToMinutes(a.jamMulai) - window.tsDB.timeToMinutes(b.jamMulai));
        });

        if (_rekapSesiFilter !== "ALL" && !sesiOptionsList.some(function(s) { return s.id === _rekapSesiFilter; })) {
            _rekapSesiFilter = "ALL";
        }

        var weekMap = window.tsDB.getWeekDateMap(_rekapDate);
        var weekStart = weekMap["Senin"];
        var weekEnd = weekMap["Minggu"];
        var periodeTitle = _rekapMode === "day"
            ? (window.tsApp.getIndonesianDayName(_rekapDate) + ", " + window.tsApp.formatTanggalIndo(_rekapDate))
            : (_rekapMode === "week"
                ? ("Minggu: " + window.tsApp.formatTanggalIndo(weekStart) + " – " + window.tsApp.formatTanggalIndo(weekEnd))
                : ("Bulan: " + _rekapMonth));

        function matchPeriod(isoDate) {
            if (!isoDate) return false;
            if (_rekapMode === "day") return isoDate === _rekapDate;
            if (_rekapMode === "week") return isoDate >= weekStart && isoDate <= weekEnd;
            return String(isoDate).indexOf(_rekapMonth) === 0;
        }

        function matchStaff(username) {
            if (!isManager) return username === user.username;
            return _rekapStaffFilter === "ALL" || username === _rekapStaffFilter;
        }

        function matchSesi(slotId) {
            return _rekapSesiFilter === "ALL" || slotId === _rekapSesiFilter;
        }

        var filteredTeach = allTutorAtt.filter(function(r) {
            if (!matchPeriod(r.date) || !matchStaff(r.tutorUsername) || !matchSesi(r.slotId)) return false;
            if (_rekapStatusFilter === "COMPLETE" && !r.isComplete) return false;
            if (_rekapStatusFilter === "PARTIAL" && r.isComplete) return false;
            return true;
        });
        var filteredCheckin = allCheckins.filter(function(c) {
            return matchPeriod(c.date) && matchStaff(c.username);
        });

        var totalSesi = 0, fullSesi = 0, halfSesi = 0;
        filteredTeach.forEach(function(r) {
            var v = Number(r.sesiValue) || 0;
            totalSesi += v;
            if (v >= 1) fullSesi++; else halfSesi++;
        });

        var cancelledCount = 0;
        var scanDates = [];
        if (_rekapMode === "day") {
            scanDates.push(_rekapDate);
        } else if (_rekapMode === "week") {
            window.tsDB.DAYS_ORDER.forEach(function(dn) { scanDates.push(weekMap[dn]); });
        } else {
            var ymParts = String(_rekapMonth).split("-");
            if (ymParts.length === 2) {
                var yN = parseInt(ymParts[0], 10), mN = parseInt(ymParts[1], 10);
                var daysInM = new Date(yN, mN, 0).getDate();
                for (var dd = 1; dd <= daysInM; dd++) {
                    scanDates.push(yN + "-" + String(mN).padStart(2, "0") + "-" + String(dd).padStart(2, "0"));
                }
            }
        }
        var staffTargetForCancel = isManager ? (_rekapStaffFilter === "ALL" ? null : _rekapStaffFilter) : user.username;
        scanDates.forEach(function(dIso) {
            window.tsDB.getEffectiveSessionsForDate(dIso, staffTargetForCancel).forEach(function(sl) {
                if (!matchSesi(sl.baseScheduleId || sl.id)) return;
                if (sl.isCancelled) cancelledCount++;
            });
        });

        var pickedSesiObj = _rekapSesiFilter !== "ALL" ? allSchedules.find(function(s) { return s.id === _rekapSesiFilter; }) : null;
        var sesiFilterLabel = pickedSesiObj
            ? (pickedSesiObj.hari + " " + pickedSesiObj.jamMulai + " • " + window.tsDB.getScheduleLabel(pickedSesiObj) + " (" + pickedSesiObj.ruangan + ")")
            : "Semua Sesi";
        var staffFilterLabel = (!isManager)
            ? user.nama
            : (_rekapStaffFilter === "ALL" ? "Semua Karyawan" : (staffNameMap[_rekapStaffFilter] || _rekapStaffFilter));

        var staffSummaries = allStaff.map(function(st) {
            var myTeach = filteredTeach.filter(function(r) { return r.tutorUsername === st.username; });
            var myChk = filteredCheckin.filter(function(c) { return c.username === st.username; });
            var totS = 0, fS = 0, hS = 0;
            myTeach.forEach(function(r) { var v = Number(r.sesiValue) || 0; totS += v; if (v >= 1) fS++; else hS++; });
            return {
                username: st.username,
                nama: st.nama,
                role: st.role,
                checkinDays: myChk.length,
                fullSesi: fS,
                halfSesi: hS,
                totalSesi: totS
            };
        });

        return {
            isManager: isManager,
            user: user,
            mode: _rekapMode,
            periodeTitle: periodeTitle,
            staffFilter: _rekapStaffFilter,
            staffFilterLabel: staffFilterLabel,
            sesiFilter: _rekapSesiFilter,
            sesiFilterLabel: sesiFilterLabel,
            allStaff: allStaff,
            staffNameMap: staffNameMap,
            sesiOptionsList: sesiOptionsList,
            filteredTeach: filteredTeach,
            filteredCheckin: filteredCheckin,
            staffSummaries: staffSummaries,
            totalSesi: totalSesi,
            fullSesi: fullSesi,
            halfSesi: halfSesi,
            cancelledCount: cancelledCount
        };
    }

    function buildRekapPresensiView(user) {
        var esc = window.tsApp.escapeHtml;
        var ds = computeRekapDataset(user);

        var managerSummaryTable = "";
        if (ds.isManager && ds.staffFilter === "ALL") {
            var sumRows = ds.staffSummaries.map(function(st, idx) {
                return '<tr>' +
                    '<td>' + (idx + 1) + '</td>' +
                    '<td><strong>' + esc(st.nama) + '</strong> <span class="ts-badge ts-badge-brown" style="font-size:10px;">' + esc(st.role) + '</span></td>' +
                    '<td><b>' + st.checkinDays + '</b> hari hadir</td>' +
                    '<td><span class="ts-badge ts-badge-green">' + st.fullSesi + 'x Penuh</span></td>' +
                    '<td><span class="ts-badge ts-badge-orange">' + st.halfSesi + 'x Setengah</span></td>' +
                    '<td><strong style="color:var(--ts-brown); font-size:14px;">' + st.totalSesi + ' Sesi</strong></td>' +
                    '<td><button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsAbsensiJurnal.setRekapFilter(null, null, null, \'' + esc(st.username) + '\', null)">👁️ Detail</button></td>' +
                '</tr>';
            }).join("");

            managerSummaryTable =
                '<h3 style="margin:0 0 10px; font-size:16px;">👥 Ringkasan Presensi Semua Karyawan (' + esc(ds.periodeTitle) + ')</h3>' +
                '<div class="ts-table-wrap" style="margin-bottom:18px;"><table class="ts-table"><thead><tr><th>No</th><th>Nama Karyawan</th><th>Check-in</th><th>Sesi 1.0</th><th>Sesi 0.5</th><th>Total Sesi</th><th>Aksi</th></tr></thead><tbody>' + sumRows + '</tbody></table></div>';
        }

        var attSessionsAll = window.tsDB.get("attendanceSessions") || [];
        var attById = {};
        attSessionsAll.forEach(function(s) { if (s && s.id) attById[s.id] = s; });

        var teachRows = ds.filteredTeach.map(function(r, idx) {
            var sessObj = attById[r.sessionId] || attSessionsAll.find(function(s) {
                return s && s.slotId === r.slotId && s.date === r.date;
            });
            var fotoUrl = r.foto || (sessObj && sessObj.foto) || "";
            var fotoThumb = fotoUrl ? toPreviewableImgUrl(fotoUrl) : "";
            var safeTitle = window.tsApp.escapeJsStr((ds.staffNameMap[r.tutorUsername] || r.tutorName || r.tutorUsername) + " — " + (r.className || "") + " (" + window.tsApp.formatTanggalIndo(r.date) + ")");
            var fotoCellHtml = fotoUrl
                ? '<div style="display:flex; align-items:center; gap:6px;">' +
                    '<img src="' + esc(fotoThumb) + '" alt="Bukti" style="width:46px; height:46px; object-fit:cover; border-radius:8px; border:1px solid var(--ts-border); cursor:pointer;" onclick="window.tsAbsensiJurnal.viewPhoto(\'' + window.tsApp.escapeJsStr(fotoUrl) + '\', \'' + safeTitle + '\')" onerror="this.style.display=\'none\'">' +
                    '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsAbsensiJurnal.viewPhoto(\'' + window.tsApp.escapeJsStr(fotoUrl) + '\', \'' + safeTitle + '\')">📷 Lihat</button>' +
                  '</div>'
                : '<span class="ts-text-muted" style="font-size:11px;">Belum ada</span>';

            return '<tr>' +
                '<td>' + (idx + 1) + '</td>' +
                '<td style="white-space:nowrap;"><b>' + window.tsApp.formatTanggalIndo(r.date) + '</b><div class="ts-text-muted" style="font-size:11px;">' + esc(r.timeIn || "-") + ' WIB</div></td>' +
                '<td><strong>' + esc(ds.staffNameMap[r.tutorUsername] || r.tutorName || r.tutorUsername) + '</strong></td>' +
                '<td><b>' + esc(r.className || "-") + '</b>' + (r.isOverride ? ' <div><span class="' + (r.isSwapOverride ? "swap-pill-tag" : "override-pill-tag") + '">' + esc(r.overrideBadge || "🔄 Rencana Ulang") + '</span></div>' : '') + '</td>' +
                '<td><span class="ts-badge ' + (!r.isComplete ? "ts-badge-blue" : (Number(r.sesiValue) < 1 ? "ts-badge-orange" : "ts-badge-green")) + '">' + (!r.isComplete ? "⏳ Sementara" : (r.sesiValue + " Sesi")) + '</span><div class="ts-text-muted" style="font-size:11px;">' + esc(r.note || "-") + '</div></td>' +
                '<td style="font-size:12px;">' +
                    (r.mapel ? '<div><b>' + esc(r.mapel) + '</b> — ' + esc(r.judulMateri || "-") + '</div>' : '') +
                    (r.topik ? '<div class="ts-text-muted">Topik: ' + esc(r.topik) + '</div>' : '') +
                    (r.keterangan ? '<div class="ts-text-muted">Ket: ' + esc(r.keterangan) + '</div>' : '') +
                '</td>' +
                '<td>' + fotoCellHtml + '</td>' +
            '</tr>';
        }).join("");

        var periodPickerHtml = _rekapMode === "month"
            ? '<input type="month" class="ts-input" value="' + esc(_rekapMonth) + '" onchange="window.tsAbsensiJurnal.setRekapFilter(null, null, this.value, null, null)">'
            : '<input type="date" class="ts-input" value="' + esc(_rekapDate) + '" onchange="window.tsAbsensiJurnal.setRekapFilter(null, this.value, null, null, null)">';

        var staffFilterHtml = ds.isManager
            ? '<select class="ts-select" onchange="window.tsAbsensiJurnal.setRekapFilter(null, null, null, this.value, null)">' +
                '<option value="ALL"' + (_rekapStaffFilter === "ALL" ? " selected" : "") + '>👥 Semua Karyawan</option>' +
                ds.allStaff.map(function(s) { return '<option value="' + esc(s.username) + '"' + (_rekapStaffFilter === s.username ? " selected" : "") + '>👤 ' + esc(s.nama) + ' (' + esc(s.role) + ')</option>'; }).join("") +
              '</select>'
            : '<span class="ts-badge ts-badge-brown">👤 Rekap Pribadi: ' + esc(user.nama) + '</span>';

        var sesiFilterHtml =
            '<select class="ts-select" onchange="window.tsAbsensiJurnal.setRekapFilter(null, null, null, null, this.value, null)">' +
                '<option value="ALL"' + (_rekapSesiFilter === "ALL" ? " selected" : "") + '>🎯 Semua Sesi</option>' +
                ds.sesiOptionsList.map(function(s) {
                    return '<option value="' + esc(s.id) + '"' + (_rekapSesiFilter === s.id ? " selected" : "") + '>' + esc(s.hari.slice(0, 3) + " " + s.jamMulai + " • " + window.tsDB.getScheduleLabel(s) + " (" + s.ruangan + ")") + '</option>';
                }).join("") +
            '</select>';
            
        var statusFilterHtml =
            '<select class="ts-select" onchange="window.tsAbsensiJurnal.setRekapFilter(null, null, null, null, null, this.value)">' +
                '<option value="ALL"' + (_rekapStatusFilter === "ALL" ? " selected" : "") + '>Semua Status (Lengkap / Belum)</option>' +
                '<option value="PARTIAL"' + (_rekapStatusFilter === "PARTIAL" ? " selected" : "") + '>⏳ Absen Saja (Agenda Belum Selesai)</option>' +
                '<option value="COMPLETE"' + (_rekapStatusFilter === "COMPLETE" ? " selected" : "") + '>✅ Selesai (Absensi + Agenda)</option>' +
            '</select>';

        return '' +
            '<div class="portal-toolbar">' +
                '<div class="portal-toolbar-filters">' +
                    '<select class="ts-select" onchange="window.tsAbsensiJurnal.setRekapFilter(this.value, null, null, null, null, null)">' +
                        '<option value="day"' + (_rekapMode === "day" ? " selected" : "") + '>🗓️ Rekap Per Hari</option>' +
                        '<option value="week"' + (_rekapMode === "week" ? " selected" : "") + '>📆 Rekap Per Minggu</option>' +
                        '<option value="month"' + (_rekapMode === "month" ? " selected" : "") + '>📅 Rekap Per Bulan</option>' +
                    '</select>' +
                    periodPickerHtml +
                    staffFilterHtml +
                    sesiFilterHtml +
                    statusFilterHtml +
                '</div>' +
                '<div class="portal-toolbar-actions">' +
                    '<button type="button" class="ts-btn ts-btn-brown ts-btn-sm" onclick="window.tsAbsensiJurnal.exportRekapPdf()">🖨️ Export PDF</button>' +
                '</div>' +
            '</div>' +

            '<div class="portal-kpi-grid">' +
                '<div class="portal-kpi-card teal"><div class="portal-kpi-label">Total Sesi Mengajar</div><div class="portal-kpi-value">' + ds.totalSesi + ' Sesi</div><div class="portal-kpi-sub">' + esc(ds.periodeTitle) + '</div></div>' +
                '<div class="portal-kpi-card brown"><div class="portal-kpi-label">Sesi Penuh (1.0)</div><div class="portal-kpi-value">' + ds.fullSesi + ' Sesi</div><div class="portal-kpi-sub">Kelas berjalan normal</div></div>' +
                '<div class="portal-kpi-card"><div class="portal-kpi-label">Setengah Sesi (0.5)</div><div class="portal-kpi-value">' + ds.halfSesi + ' Sesi</div><div class="portal-kpi-sub">Semua siswa tidak hadir</div></div>' +
                '<div class="portal-kpi-card coral"><div class="portal-kpi-label">Sesi Cancel / Auto-Cancel</div><div class="portal-kpi-value">' + ds.cancelledCount + ' Sesi</div><div class="portal-kpi-sub">Tidak terhitung • Check-in: ' + ds.filteredCheckin.length + ' hari</div></div>' +
            '</div>' +

            managerSummaryTable +

            '<h3 style="margin:0 0 10px; font-size:16px;">📝 Rincian Log Presensi Mengajar &amp; Materi (' + ds.filteredTeach.length + ')</h3>' +
            '<div class="ts-table-wrap"><table class="ts-table"><thead><tr><th>No</th><th>Tanggal</th><th>Pengajar</th><th>Program &amp; Sesi</th><th>Sesi</th><th>Mapel, Materi, Topik &amp; Ket</th><th>Foto Bukti</th></tr></thead><tbody>' +
            (teachRows || '<tr><td colspan="7" class="ts-text-center" style="padding:24px; color:var(--ts-muted);">Belum ada presensi mengajar pada filter ini.</td></tr>') +
            '</tbody></table></div>';
    }

    // =====================================================================
    // RENDERER UTAMA HALAMAN PRESENSI MENGAJAR & REKAP PRESENSI
    // =====================================================================
    window.renderTabAbsensiTutor = function(container) {
        if (!container) return;
        var user = window.tsAuth.getUser();
        var esc = window.tsApp.escapeHtml;
        if (!_selectedDate) _selectedDate = window.tsApp.getTodayISO();
        var activeMonthKey = String(_selectedDate).slice(0, 7);

        var backBar =
            '<div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; margin-bottom:14px;">' +
                '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsApp.openPortalTab(\'dashboard\')">← Kembali ke Dashboard</button>' +
                '<div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">' +
                    '<button type="button" class="ts-btn ts-btn-gold ts-btn-xs" onclick="window.tsPdf && window.tsPdf.openRaporForMonth(\'' + esc(activeMonthKey) + '\')">📄 Lihat Rapor Bulan Ini ➔</button>' +
                    '<span class="ts-badge ts-badge-brown">📝 Presensi Mengajar &amp; Rekap Presensi</span>' +
                '</div>' +
            '</div>';

        var subTabsHtml =
            '<div class="portal-subtabs">' +
                '<button type="button" class="portal-subtab-btn' + (_subTab === "presensi" ? " active" : "") + '" onclick="window.tsAbsensiJurnal.setSubTab(\'presensi\')">✅ Presensi Hari Ini</button>' +
                '<button type="button" class="portal-subtab-btn' + (_subTab === "rekap" ? " active" : "") + '" onclick="window.tsAbsensiJurnal.setSubTab(\'rekap\')">📊 Rekap Presensi</button>' +
            '</div>';

        if (_subTab === "rekap") {
            container.innerHTML = backBar + subTabsHtml + buildRekapPresensiView(user);
            return;
        }

        // === SUB-TAB 1: PRESENSI MENGAJAR (SLOT HARI INI + SPREADSHEET SISWA + CATATAN ANAK + MATERI) ===
        var dayName = window.tsApp.getIndonesianDayName(_selectedDate);
        var slotsToday = getAccessibleEffectiveSlots(_selectedDate);
        var activeSlot = ensureDraftLoaded(false);
        var staffNameMap = window.tsDB.getStaffNameMap();
        var allSessions = window.tsDB.get("attendanceSessions") || [];
        var threshold = Number((window.tsDB.get("config") || {}).alphaThreshold) || 5;

        // 1. Daftar Slot Mengajar Hari Ini (Kartu yang bisa diklik)
        var localDraftsMap = readAllLocalDrafts();
        var slotsGridHtml = slotsToday.map(function(sl) {
            var rId = getSessionRecordId(sl, _selectedDate);
            var savedRec = allSessions.find(function(x) { return x.id === rId; });
            var isCompleteSaved = Boolean(savedRec && savedRec.isComplete);
            var isTempSaved = Boolean(!isCompleteSaved && (savedRec || localDraftsMap[rId]));
            var isSelected = activeSlot && activeSlot.baseScheduleId === sl.baseScheduleId && (activeSlot.overrideId || "") === (sl.overrideId || "");
            var tNames = window.tsDB.getSlotTutors(sl).map(function(u) { return staffNameMap[u] || u; }).join(", ");
            var q = window.tsDB.getSessionQuota(sl);

            var cardCls = "presensi-slot-card" + (isCompleteSaved ? " is-saved" : "") + (sl.isOverride ? (sl.isSwapOverride ? " is-swap" : " is-override") : "") + (sl.isCancelled ? " is-cancelled" : "");
            var activeStyle = isSelected ? "box-shadow:0 0 0 2.5px var(--ts-orange); border-color:var(--ts-orange);" : "";
            var slotStateTag = sl.isCancelled
                ? '<span class="cancel-pill-tag">' + esc(sl.cancelBadge) + '</span>'
                : (isCompleteSaved
                    ? '<span class="ts-badge ts-badge-green" style="font-size:10px;">✓ Selesai</span>'
                    : (isTempSaved ? '<span class="ts-badge ts-badge-blue" style="font-size:10px;">⏳ Sementara</span>' : '<span class="ts-badge ts-badge-orange" style="font-size:10px;">Belum</span>'));

            return '<button type="button" class="' + cardCls + '" style="' + activeStyle + '" onclick="window.tsAbsensiJurnal.selectSlotCard(\'' + esc(sl.baseScheduleId) + '\', \'' + esc(sl.overrideId || '') + '\')">' +
                '<div style="display:flex; justify-content:space-between; align-items:center; gap:6px; width:100%;">' +
                    '<strong style="font-size:12.5px; color:var(--ts-brown);">⏰ ' + esc(sl.jamMulai) + '–' + window.tsDB.getSlotEndTime(sl) + '</strong>' +
                    slotStateTag +
                '</div>' +
                '<div style="font-size:14px; font-weight:800; color:var(--ts-brown-dark);">' + esc(window.tsDB.getScheduleLabel(sl)) + '</div>' +
                '<div style="font-size:11.5px; color:var(--ts-muted);">🏠 ' + esc(sl.ruangan) + ' • 👩‍🏫 ' + esc(tNames) + ' • 👥 ' + q.filled + ' siswa</div>' +
                (sl.isOverride ? '<div><span class="' + (sl.isSwapOverride ? "swap-pill-tag" : "override-pill-tag") + '">' + esc(sl.overrideBadge) + '</span></div>' : '') +
            '</button>';
        }).join("");

        var formHtml = "";
        if (!activeSlot) {
            formHtml = '<div class="portal-empty-box">Tidak ada slot jadwal mengajar pada hari <b>' + esc(dayName) + ', ' + window.tsApp.formatTanggalIndo(_selectedDate) + '</b>. Pilih tanggal lain di atas untuk melihat jadwal hari tersebut.</div>';
        } else {
            var sesiStudents = window.tsDB.getSessionStudents(activeSlot);
            var recId = getSessionRecordId(activeSlot, _selectedDate);
            var savedObj = allSessions.find(function(x) { return x.id === recId; });
            var presentCount = 0;
            var unselectedCount = 0;
            sesiStudents.forEach(function(st) {
                var stCode = _draftRecords[st.id] || "";
                if (stCode === "H") presentCount++;
                else if (!stCode) unselectedCount++;
            });
            var previewSesi = unselectedCount > 0
                ? ("Belum lengkap (" + unselectedCount + " siswa belum dipilih)")
                : ((_draftAllAbsent || presentCount === 0) ? "0.5 Sesi (Setengah Sesi)" : "1 Sesi Penuh");

            var slotTutors = window.tsDB.getSlotTutors(activeSlot);
            var pengajarPickerHtml = "";
            if (user.role === "manager" || user.role === "admin") {
                var allStaff = window.tsDB.getAllAssignableStaff();
                var defPeng = savedObj ? savedObj.tutorUsername : (slotTutors[0] || user.username);
                pengajarPickerHtml =
                    '<div class="ts-form-group" style="margin-bottom:0; min-width:210px;">' +
                        '<label class="ts-label">Pengajar Bertugas</label>' +
                        '<select id="pres-pengajar-select" class="ts-select" style="padding:7px 10px; font-size:12.5px;">' +
                            allStaff.map(function(s) { return '<option value="' + esc(s.username) + '"' + (s.username === defPeng ? " selected" : "") + '>' + esc(s.nama) + ' (' + esc(s.role) + ')</option>'; }).join("") +
                        '</select>' +
                    '</div>';
            }

            var checkins = window.tsDB.get("adminCheckins") || [];
            var todayIsoChk = window.tsApp.getTodayISO();
            var targetPengajarChk = (user.role === "tutor" || user.role === "fulltimer") ? user.username : ((slotTutors && slotTutors[0]) || user.username);
            var hasCheckedInDate = checkins.some(function(c) {
                return c.date === _selectedDate && c.username === targetPengajarChk && Boolean(c.checkIn);
            });
            var checkinWarnHtml = (!hasCheckedInDate && _selectedDate === todayIsoChk)
                ? '<div style="background:#FFFBEB; border:1.5px solid #F59E0B; border-radius:10px; padding:9px 12px; margin-bottom:12px; font-size:12px; color:#92400E; display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">' +
                    '<span>⚠️ <b>Pengajar belum Check-in hari ini.</b> Lakukan Check-in di Beranda dulu agar kehadiran &amp; hitungan 12x pertemuan <b>Bimbel Khusus</b> tercatat sah.</span>' +
                    '<button type="button" class="ts-btn ts-btn-gold ts-btn-xs" onclick="window.tsApp.openPortalTab(\'dashboard\')">🟢 Check-in di Beranda</button>' +
                  '</div>'
                : '';

            // Spreadsheet Nama Siswa + Centang Hadir + Detail Status (H/S/I/A) + Catatan Khusus Anak (Masuk Rapor)
            var studentRowsHtml = sesiStudents.map(function(st, idx) {
                var cur = _draftRecords[st.id] || "";
                var isHadir = (cur === "H");
                var totalAlpha = window.tsDB.getStudentAlphaCount(st.id);
                var isRed = totalAlpha >= threshold;
                var curNote = _draftStudentNotes[st.id] || "";
                
                var lates = window.tsDB.get("lateNotifications") || [];
                var today = window.tsApp.getTodayISO();
                var isFlaggedLate = lates.some(function(l) { return l.studentId === st.id && l.date === today && l.status === "pending"; });

                return '<tr class="' + (isRed ? "row-alert-red" : "") + '">' +
                    '<td style="text-align:center;">' + (idx + 1) + '</td>' +
                    '<td><strong>' + esc(st.nama) + '</strong>' + (isRed ? ' <span class="ts-badge ts-badge-red">🚨 Alpha ' + totalAlpha + 'x</span>' : '') + '<div class="ts-text-muted" style="font-size:11px;">Wali: ' + esc(st.ortuNama || "-") + '</div></td>' +
                    '<td style="text-align:center;">' +
                        '<label style="display:inline-flex; align-items:center; gap:6px; cursor:pointer; font-weight:800; color:' + (isHadir ? "var(--ts-teal)" : "var(--ts-muted)") + ';">' +
                            '<input type="checkbox" ' + (isHadir ? "checked" : "") + ' style="width:20px; height:20px; accent-color:var(--ts-teal); cursor:pointer;" onchange="window.tsAbsensiJurnal.toggleStudentCheckbox(\'' + esc(st.id) + '\', this.checked)">' +
                            '<span>' + (isHadir ? "Hadir" : "Tidak") + '</span>' +
                        '</label>' +
                    '</td>' +
                    '<td>' +
                        '<div class="att-status-group">' +
                            '<button type="button" class="att-pill-btn' + (cur === "H" ? " active-H" : "") + '" onclick="window.tsAbsensiJurnal.setStudentStatus(\'' + esc(st.id) + '\', \'H\')">H</button>' +
                            '<button type="button" class="att-pill-btn' + (cur === "S" ? " active-S" : "") + '" onclick="window.tsAbsensiJurnal.setStudentStatus(\'' + esc(st.id) + '\', \'S\')">S</button>' +
                            '<button type="button" class="att-pill-btn' + (cur === "I" ? " active-I" : "") + '" onclick="window.tsAbsensiJurnal.setStudentStatus(\'' + esc(st.id) + '\', \'I\')">I</button>' +
                            '<button type="button" class="att-pill-btn' + (cur === "A" ? " active-A" : "") + '" onclick="window.tsAbsensiJurnal.setStudentStatus(\'' + esc(st.id) + '\', \'A\')">A</button>' +
                        '</div>' +
                    '</td>' +
                    '<td>' +
                        '<input type="text" class="ts-input pres-std-note-inp" data-sid="' + esc(st.id) + '" style="min-width:210px; padding:6px 10px; font-size:12px;" value="' + esc(curNote) + '" placeholder="Catatan khusus anak sesi ini (otomatis masuk rapor)..." oninput="window.tsAbsensiJurnal.updateStudentNoteDraft(\'' + esc(st.id) + '\', this.value)">' +
                    '</td>' +
                    '<td>' +
                        '<button type="button" class="ts-btn ts-btn-xs ' + (isFlaggedLate ? 'ts-btn-orange' : 'ts-btn-outline') + '" ' + (isFlaggedLate ? 'disabled' : '') + ' onclick="window.tsAbsensiJurnal.flagStudentLate(\'' + esc(st.id) + '\', \'' + esc(activeSlot.baseScheduleId) + '\')">' + (isFlaggedLate ? 'Terkirim Notif' : '⏰ Terlambat') + '</button>' +
                    '</td>' +
                '</tr>';
            }).join("");

            formHtml =
                '<div id="presensi-form-section" style="scroll-margin-top:76px;">' +
                checkinWarnHtml +
                '<div class="ts-card">' +
                    '<div style="display:flex; justify-content:space-between; align-items:flex-start; gap:12px; flex-wrap:wrap; padding-bottom:12px; margin-bottom:14px; border-bottom:1.5px solid var(--ts-border);">' +
                        '<div>' +
                            '<div style="display:flex; gap:6px; flex-wrap:wrap; margin-bottom:6px;">' +
                                '<span class="ts-badge ts-badge-orange">⭐ ' + esc(window.tsDB.getScheduleLabel(activeSlot)) + '</span>' +
                                '<span class="ts-badge ts-badge-brown">🏠 ' + esc(activeSlot.ruangan) + '</span>' +
                                '<span class="ts-badge ts-badge-blue">⏰ ' + esc(activeSlot.jamMulai) + '–' + window.tsDB.getSlotEndTime(activeSlot) + '</span>' +
                                (activeSlot.isOverride ? '<span class="' + (activeSlot.isSwapOverride ? "swap-pill-tag" : "override-pill-tag") + '">' + esc(activeSlot.overrideBadge) + '</span>' : '') +
                            '</div>' +
                            '<div style="font-size:12.5px; color:var(--ts-muted);">Kalkulasi Sesi: <b style="color:var(--ts-brown);">' + previewSesi + '</b> • Hadir: <b>' + presentCount + '/' + sesiStudents.length + ' siswa</b> • <span style="color:var(--ts-teal); font-weight:700;">✨ Otomatis tergenerate ke Rapor Siswa</span></div>' +
                        '</div>' +
                        pengajarPickerHtml +
                    '</div>' +

                    '<div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:10px;">' +
                        '<strong style="font-size:14px; color:var(--ts-brown);">📋 Spreadsheet Presensi &amp; Catatan Perkembangan Siswa</strong>' +
                        '<div style="display:flex; gap:6px; flex-wrap:wrap;">' +
                            '<button type="button" class="ts-btn ts-btn-success ts-btn-xs" onclick="window.tsAbsensiJurnal.markAllPresent()">☑️ Centang Hadir Semua</button>' +
                            '<button type="button" class="ts-btn ts-btn-danger ts-btn-xs" onclick="window.tsAbsensiJurnal.markAllAbsent()">⚠️ Semua Tak Hadir (0.5 Sesi)</button>' +
                        '</div>' +
                    '</div>' +

                    '<div class="ts-table-wrap" style="margin-bottom:18px;">' +
                        '<table class="ts-table">' +
                            '<thead><tr><th style="width:45px; text-align:center;">No</th><th>Nama Siswa</th><th style="width:110px; text-align:center;">Centang</th><th style="width:178px;">Status (H/S/I/A)</th><th>Catatan Khusus Anak (Masuk Rapor)</th><th>Aksi</th></tr></thead>' +
                            '<tbody>' + (studentRowsHtml || '<tr><td colspan="6" class="ts-text-center" style="padding:20px; color:var(--ts-muted);">Belum ada siswa yang dimasukkan ke sesi ini. Tambahkan siswa di menu Jadwal &amp; Kuota.</td></tr>') + '</tbody>' +
                        '</table>' +
                    '</div>' +

                    '<h4 style="margin:0 0 10px; font-size:15px;">📖 Catatan Materi &amp; Teaching Journal (Tersinkron ke Rapor)</h4>' +
                    '<div class="portal-form-grid">' +
                        '<div class="ts-form-group"><label class="ts-label">Mata Pelajaran *</label><input type="text" id="pres-mapel" class="ts-input" value="' + esc(_draftMapel) + '" oninput="window.tsAbsensiJurnal.onDraftFieldInput()" required placeholder="Contoh: Matematika / Bahasa Inggris / Calistung"></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Judul Materi *</label><input type="text" id="pres-judul" class="ts-input" value="' + esc(_draftJudulMateri) + '" oninput="window.tsAbsensiJurnal.onDraftFieldInput()" required placeholder="Contoh: Operasi Hitung Pecahan"></div>' +
                        '<div class="ts-form-group full-span"><label class="ts-label">Topik Pembelajaran</label><input type="text" id="pres-topik" class="ts-input" value="' + esc(_draftTopik) + '" oninput="window.tsAbsensiJurnal.onDraftFieldInput()" placeholder="Contoh: Penjumlahan & pengurangan pecahan berpenyebut beda"></div>' +
                        '<div class="ts-form-group full-span"><label class="ts-label">Keterangan / Teaching Journal Kelas</label><textarea id="pres-ket" class="ts-textarea" rows="3" oninput="window.tsAbsensiJurnal.onDraftFieldInput()" placeholder="Tuliskan catatan jalannya kelas, latihan yang dikerjakan, kendala, atau PR pertemuan berikutnya...">' + esc(_draftKeterangan) + '</textarea></div>' +
                        '<div class="ts-form-group full-span">' +
                            '<label class="ts-label">📷 Foto Laporan Kelas (Wajib saat Selesaikan Sesi) *</label>' +
                            '<div style="display:flex; gap:8px; margin-bottom:8px; flex-wrap:wrap;">' +
                                '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="document.getElementById(\'pres-photo-cam\').click()">📸 Buka Kamera</button>' +
                                '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="document.getElementById(\'pres-photo-up\').click()">📤 Upload File</button>' +
                                (_draftPhoto ? '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsAbsensiJurnal.viewPhoto(\'' + window.tsApp.escapeJsStr(_draftPhoto) + '\', \'Foto Laporan Kelas\')">🔍 Perbesar Foto</button>' : '') +
                            '</div>' +
                            '<input type="file" id="pres-photo-cam" accept="image/*" capture="environment" style="display:none;" onchange="window.tsAbsensiJurnal.handlePresensiPhoto(this)">' +
                            '<input type="file" id="pres-photo-up" accept="image/*" style="display:none;" onchange="window.tsAbsensiJurnal.handlePresensiPhoto(this)">' +
                            '<img id="pres-photo-preview" src="' + esc(toPreviewableImgUrl(_draftPhoto)) + '" style="' + (_draftPhoto ? "display:block;" : "display:none;") + ' max-height:140px; border-radius:10px; border:1px solid var(--ts-border); cursor:pointer;" onclick="window.tsAbsensiJurnal.viewPhoto(\'' + window.tsApp.escapeJsStr(_draftPhoto) + '\', \'Foto Laporan Kelas\')">' +
                            '<div class="ts-text-muted" style="font-size:11.5px; margin-top:4px;">Foto otomatis tersimpan rapi di Google Drive (Presensi Mengajar ➔ Bulan ➔ Nama Tutor ➔ Program) dan tidak masuk ke PDF Rapor anak.</div>' +
                        '</div>' +
                    '</div>' +

                    '<div style="display:flex; justify-content:flex-end; gap:8px; margin-top:14px; padding-top:14px; border-top:1px dashed var(--ts-border); flex-wrap:wrap;">' +
                        '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsAbsensiJurnal.savePresensiMengajar(event, false)">💾 Simpan Absensi Sementara</button>' +
                        '<button type="button" class="ts-btn ts-btn-primary ts-btn-sm" onclick="window.tsAbsensiJurnal.savePresensiMengajar(event, true)">✅ Selesaikan Sesi &amp; Simpan Agenda</button>' +
                    '</div>' +
                '</div></div>';
        }

        container.innerHTML =
            backBar +
            subTabsHtml +
            '<div class="portal-toolbar">' +
                '<div class="portal-toolbar-filters">' +
                    '<strong style="color:var(--ts-brown);">📅 Daftar Slot Mengajar (' + esc(dayName) + ', ' + window.tsApp.formatTanggalIndo(_selectedDate) + ')</strong>' +
                    '<input type="date" class="ts-input" value="' + esc(_selectedDate) + '" onchange="window.tsAbsensiJurnal.selectPresensiDate(this.value)">' +
                '</div>' +
                '<span class="ts-badge ts-badge-brown">' + slotsToday.length + ' Sesi Tersedia</span>' +
            '</div>' +
            (slotsToday.length > 0 ? '<div class="portal-cards-grid" style="margin-bottom:16px;">' + slotsGridHtml + '</div>' : '') +
            formHtml;
    };
})();