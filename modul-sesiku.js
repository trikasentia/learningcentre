/* =========================================================================
   TRIKA SENTIA — MODUL ROOM "SESIKU" (UNTUK SEMUA PERAN & AKUN)
   1. Sesi & Siswa: dropdown sesi, Catatan Sesi, tombol Presensi, & kartu siswa
   2. Rencana Belajar: rencana pembelajaran & persiapan per kartu sesi
   3. Rekap Sesi: rekap presensi mengajar yang telah diisi oleh akun aktif
      (Per Hari / Per Minggu / Per Bulan, lihat foto bukti, & lanjutkan draf)
   ========================================================================= */

(function() {
    var _subTab = "sesi"; // "sesi" | "rencana" | "rekap"
    var _selectedSlotId = "";
    var _searchStudent = "";
    var _lastUserKey = "";

    var _rekapMode = "month"; // "day" | "week" | "month"
    var _rekapDate = "";
    var _rekapMonth = "";
    var _rekapSlotFilter = "ALL";

    function getMySchedules(user) {
        if (!user) return [];
        var all = window.tsDB.get("schedules") || [];
        return all.filter(function(sch) {
            return window.tsDB.getSlotTutors(sch).indexOf(user.username) !== -1;
        }).sort(function(a, b) {
            var d = window.tsDB.DAYS_ORDER.indexOf(a.hari) - window.tsDB.DAYS_ORDER.indexOf(b.hari);
            return d !== 0 ? d : (window.tsDB.timeToMinutes(a.jamMulai) - window.tsDB.timeToMinutes(b.jamMulai));
        });
    }

    function toPreviewImgUrl(url) {
        if (window.tsAbsensiJurnal && typeof window.tsAbsensiJurnal.toPreviewableImgUrl === "function") {
            return window.tsAbsensiJurnal.toPreviewableImgUrl(url);
        }
        var s = String(url || "").trim();
        var m = s.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
        return (m && m[1]) ? ("https://drive.google.com/thumbnail?id=" + m[1] + "&sz=w1000") : s;
    }

    function rerender() {
        var cont = document.getElementById("portal-main-content");
        if (cont) window.renderTabSesiku(cont);
    }

    window.tsSesiku = {
        setSubTab: function(tabName) {
            _subTab = tabName;
            rerender();
        },

        selectSlot: function(slotId) {
            _selectedSlotId = slotId || "";
            rerender();
        },

        setRekapFilter: function(modeVal, dateVal, monthVal, slotVal) {
            if (modeVal !== null && modeVal !== undefined) _rekapMode = modeVal;
            if (dateVal !== null && dateVal !== undefined) _rekapDate = dateVal;
            if (monthVal !== null && monthVal !== undefined) _rekapMonth = monthVal;
            if (slotVal !== null && slotVal !== undefined) _rekapSlotFilter = slotVal;
            rerender();
        },

        onSearchLive: function(val) {
            clearTimeout(this._searchTimer);
            this._searchTimer = setTimeout(function() {
                _searchStudent = val || "";
                rerender();
                if (window.tsApp && typeof window.tsApp.restoreFocusById === "function") {
                    window.tsApp.restoreFocusById("ts-sesiku-search-inp");
                }
            }, 220);
        },

        openPresensiForSelected: function() {
            var today = window.tsApp.getTodayISO();
            var user = window.tsAuth.getUser();
            if (!user) return;
            var mySlots = getMySchedules(user);
            var active = mySlots.find(function(s) { return s.id === _selectedSlotId; });

            if (active) {
                var weekMap = window.tsDB.getWeekDateMap(today);
                var targetDate = weekMap[active.hari] || today;
                window.tsApp.openAbsensiFromSchedule(active.id, targetDate, "");
                return;
            }
            if (window.tsAbsensiJurnal && typeof window.tsAbsensiJurnal.openPresensiHub === "function") {
                window.tsAbsensiJurnal.openPresensiHub(today);
            }
        },

        saveSessionNote: function(slotId) {
            var user = window.tsAuth.getUser();
            var el = document.getElementById("ts-sesiku-note-text");
            if (!user || !slotId || !el) return;
            var val = el.value.trim();
            var notes = window.tsDB.get("sessionNotes") || {};
            var now = new Date();
            var ts = window.tsApp.getTodayISO() + " " + String(now.getHours()).padStart(2, "0") + ":" + String(now.getMinutes()).padStart(2, "0");

            notes[slotId] = { text: val, updatedBy: user.nama, updatedAt: ts };
            window.tsDB.set("sessionNotes", notes);
            window.tsApp.toast("Catatan sesi berhasil disimpan!", "success");
            rerender();
        },

        openStudentNoteModal: function(studentId) {
            var user = window.tsAuth.getUser();
            if (!user) return;
            var st = (window.tsDB.get("students") || []).find(function(s) { return s.id === studentId; });
            if (!st) return;

            var allNotes = window.tsDB.get("tutorStudentNotes") || {};
            var myNotes = allNotes[user.username] || {};
            var curNote = myNotes[studentId] || "";
            var esc = window.tsApp.escapeHtml;

            var html =
                '<form onsubmit="window.tsSesiku.saveStudentNote(event, \'' + esc(studentId) + '\')">' +
                    '<div style="background:var(--ts-cream); border:1px solid var(--ts-border); border-radius:12px; padding:10px 13px; margin-bottom:12px; font-size:12.5px;">' +
                        '<div><strong>👨‍🎓 ' + esc(st.nama) + '</strong></div>' +
                        '<div class="ts-text-muted" style="font-size:11.5px; margin-top:2px;">🔒 Catatan ini tersimpan khusus untuk akun <b>' + esc(user.nama) + '</b>.</div>' +
                    '</div>' +
                    '<div class="ts-form-group">' +
                        '<label class="ts-label">Catatan Perkembangan / Pengingat Siswa</label>' +
                        '<textarea id="f-sesiku-std-note" class="ts-textarea" rows="5" placeholder="Tulis catatan pribadi untuk siswa ini...">' + esc(curNote) + '</textarea>' +
                    '</div>' +
                    '<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">' +
                        (curNote ? '<button type="button" class="ts-btn ts-btn-danger ts-btn-sm" onclick="window.tsSesiku.clearStudentNote(\'' + esc(studentId) + '\')">🗑️ Hapus</button>' : '<span></span>') +
                        '<div style="display:flex; gap:8px;">' +
                            '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsApp.closeModal(\'modal-ts-dynamic\')">Batal</button>' +
                            '<button type="submit" class="ts-btn ts-btn-primary ts-btn-sm">💾 Simpan Catatan</button>' +
                        '</div>' +
                    '</div>' +
                '</form>';
            window.tsApp.openDynamicModal("📝 Catatan Siswa — " + esc(st.nama), html, 520);
        },

        saveStudentNote: function(e, studentId) {
            e.preventDefault();
            var user = window.tsAuth.getUser();
            if (!user) return;
            var val = ((document.getElementById("f-sesiku-std-note") || {}).value || "").trim();
            var allNotes = window.tsDB.get("tutorStudentNotes") || {};
            if (!allNotes[user.username]) allNotes[user.username] = {};
            if (val) allNotes[user.username][studentId] = val;
            else delete allNotes[user.username][studentId];

            window.tsDB.set("tutorStudentNotes", allNotes);
            window.tsApp.closeModal("modal-ts-dynamic");
            window.tsApp.toast("Catatan siswa tersimpan!", "success");
            rerender();
        },

        clearStudentNote: function(studentId) {
            var user = window.tsAuth.getUser();
            if (!user) return;
            var allNotes = window.tsDB.get("tutorStudentNotes") || {};
            if (allNotes[user.username]) {
                delete allNotes[user.username][studentId];
                window.tsDB.set("tutorStudentNotes", allNotes);
            }
            window.tsApp.closeModal("modal-ts-dynamic");
            window.tsApp.toast("Catatan siswa dihapus.", "");
            rerender();
        },

        openLessonPlanModal: function(slotId, editPlanId) {
            var slot = (window.tsDB.get("schedules") || []).find(function(s) { return s.id === slotId; });
            if (!slot) return;
            var esc = window.tsApp.escapeHtml;
            var allPlans = window.tsDB.get("lessonPlans") || {};
            var slotPlans = Array.isArray(allPlans[slotId]) ? allPlans[slotId].slice() : [];
            slotPlans.sort(function(a, b) { return String(b.date || "").localeCompare(String(a.date || "")); });

            var editing = editPlanId ? slotPlans.find(function(p) { return p.id === editPlanId; }) : null;
            var weekMap = window.tsDB.getWeekDateMap(window.tsApp.getTodayISO());
            var defaultDate = editing ? editing.date : (weekMap[slot.hari] || window.tsApp.getTodayISO());

            var listHtml = slotPlans.map(function(p) {
                return '<div class="ts-card" style="padding:11px 13px; background:var(--ts-bg); margin-bottom:8px;">' +
                    '<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:6px;">' +
                        '<span class="ts-badge ts-badge-orange">📅 ' + window.tsApp.formatTanggalIndo(p.date) + '</span>' +
                        '<div style="display:flex; gap:5px;">' +
                            '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsSesiku.openLessonPlanModal(\'' + esc(slotId) + '\', \'' + esc(p.id) + '\')">✏️ Edit</button>' +
                            '<button type="button" class="ts-btn ts-btn-danger ts-btn-xs" onclick="window.tsSesiku.deleteLessonPlan(\'' + esc(slotId) + '\', \'' + esc(p.id) + '\')">🗑️</button>' +
                        '</div>' +
                    '</div>' +
                    '<div style="font-size:12.5px; margin-bottom:4px;"><b>📖 Rencana Pembelajaran:</b><div style="white-space:pre-wrap; margin-top:2px;">' + esc(p.rencana) + '</div></div>' +
                    '<div style="font-size:12.5px; color:var(--ts-brown);"><b>🎒 Hal yang Perlu Dipersiapkan:</b><div style="white-space:pre-wrap; margin-top:2px;">' + esc(p.persiapan || "-") + '</div></div>' +
                '</div>';
            }).join("");

            var html =
                '<div style="display:flex; gap:6px; flex-wrap:wrap; margin-bottom:12px;">' +
                    '<span class="ts-badge ts-badge-orange">⭐ ' + esc(window.tsDB.getScheduleLabel(slot)) + '</span>' +
                    '<span class="ts-badge ts-badge-brown">🗓️ ' + esc(slot.hari) + ' ' + esc(slot.jamMulai) + '–' + window.tsDB.getSlotEndTime(slot) + '</span>' +
                    '<span class="ts-badge ts-badge-blue">🏠 ' + esc(slot.ruangan || "-") + '</span>' +
                '</div>' +
                '<form onsubmit="window.tsSesiku.saveLessonPlan(event, \'' + esc(slotId) + '\', \'' + esc(editing ? editing.id : '') + '\')" style="background:var(--ts-cream); border:1.5px solid var(--ts-border); border-radius:14px; padding:13px; margin-bottom:14px;">' +
                    '<div style="font-weight:800; font-size:13px; color:var(--ts-brown); margin-bottom:8px;">' + (editing ? '✏️ Edit Rencana Pembelajaran' : '➕ Tambah Rencana Pembelajaran') + '</div>' +
                    '<div class="ts-form-group"><label class="ts-label">Tanggal Pertemuan *</label><input type="date" id="f-lp-date" class="ts-input" value="' + esc(defaultDate) + '" required></div>' +
                    '<div class="ts-form-group"><label class="ts-label">Rencana Pembelajaran *</label><textarea id="f-lp-rencana" class="ts-textarea" rows="3" required placeholder="Contoh: Latihan soal cerita pecahan, kuis singkat 15 menit, bahas PR...">' + esc(editing ? editing.rencana : '') + '</textarea></div>' +
                    '<div class="ts-form-group"><label class="ts-label">Hal yang Perlu Dipersiapkan *</label><textarea id="f-lp-persiapan" class="ts-textarea" rows="2" required placeholder="Contoh: Print lembar kerja 6 rangkap, kartu angka, spidol warna...">' + esc(editing ? (editing.persiapan || '') : '') + '</textarea></div>' +
                    '<div style="display:flex; justify-content:flex-end; gap:8px;">' +
                        (editing ? '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsSesiku.openLessonPlanModal(\'' + esc(slotId) + '\')">Batal Edit</button>' : '') +
                        '<button type="submit" class="ts-btn ts-btn-primary ts-btn-sm">💾 Simpan Rencana</button>' +
                    '</div>' +
                '</form>' +
                '<div style="font-weight:800; font-size:13px; color:var(--ts-brown); margin-bottom:8px;">📋 Daftar Rencana Tersimpan (' + slotPlans.length + ')</div>' +
                '<div style="max-height:36vh; overflow-y:auto;">' +
                    (listHtml || '<div class="ts-text-muted ts-text-center" style="padding:16px;">Belum ada rencana pembelajaran untuk sesi ini.</div>') +
                '</div>';

            window.tsApp.openDynamicModal("🗓️ Rencana Pembelajaran — " + esc(window.tsDB.getScheduleLabel(slot)), html, 640);
        },

        saveLessonPlan: function(e, slotId, existingPlanId) {
            e.preventDefault();
            var user = window.tsAuth.getUser();
            var dateVal = (document.getElementById("f-lp-date") || {}).value || window.tsApp.getTodayISO();
            var rencanaVal = ((document.getElementById("f-lp-rencana") || {}).value || "").trim();
            var persiapanVal = ((document.getElementById("f-lp-persiapan") || {}).value || "").trim();
            if (!rencanaVal) return;

            var allPlans = window.tsDB.get("lessonPlans") || {};
            if (!Array.isArray(allPlans[slotId])) allPlans[slotId] = [];

            var payload = {
                id: existingPlanId || ("lp_" + Date.now()),
                date: dateVal,
                rencana: rencanaVal,
                persiapan: persiapanVal,
                createdBy: user ? user.nama : "Pengajar",
                updatedAt: new Date().toISOString()
            };

            if (existingPlanId) {
                var idx = allPlans[slotId].findIndex(function(p) { return p.id === existingPlanId; });
                if (idx !== -1) allPlans[slotId][idx] = payload;
                else allPlans[slotId].unshift(payload);
            } else {
                allPlans[slotId].unshift(payload);
            }

            window.tsDB.set("lessonPlans", allPlans);
            window.tsApp.toast("Rencana pembelajaran tersimpan!", "success");
            rerender();
            this.openLessonPlanModal(slotId);
        },

        deleteLessonPlan: function(slotId, planId) {
            var self = this;
            window.tsApp.dialog("confirm", "Hapus Rencana", "Hapus rencana pembelajaran ini?", "", function(ok) {
                if (!ok) return;
                var allPlans = window.tsDB.get("lessonPlans") || {};
                if (Array.isArray(allPlans[slotId])) {
                    allPlans[slotId] = allPlans[slotId].filter(function(p) { return p.id !== planId; });
                    window.tsDB.set("lessonPlans", allPlans);
                }
                window.tsApp.toast("Rencana dihapus.", "");
                rerender();
                self.openLessonPlanModal(slotId);
            });
        }
    };

    // =====================================================================
    // BUILDER SUB-TAB 3: REKAP SESI (PRESENSI MENGAJAR AKUN AKTIF)
    // =====================================================================
    function buildRekapSesiAkunHtml(user, mySlots) {
        var esc = window.tsApp.escapeHtml;
        var today = window.tsApp.getTodayISO();
        if (!_rekapDate) _rekapDate = today;
        if (!_rekapMonth) _rekapMonth = window.tsApp.getMonthKey();

        var weekMap = window.tsDB.getWeekDateMap(_rekapDate);
        var weekStart = weekMap["Senin"];
        var weekEnd = weekMap["Minggu"];

        function matchPeriod(isoDate) {
            if (!isoDate) return false;
            if (_rekapMode === "day") return isoDate === _rekapDate;
            if (_rekapMode === "week") return isoDate >= weekStart && isoDate <= weekEnd;
            return String(isoDate).indexOf(_rekapMonth) === 0;
        }

        var allTutorAtt = window.tsDB.get("tutorAttendance") || [];
        var allSessions = window.tsDB.get("attendanceSessions") || [];
        var sessById = {};
        allSessions.forEach(function(s) { if (s && s.id) sessById[s.id] = s; });

        var myRecs = allTutorAtt.filter(function(r) {
            if (!r || r.tutorUsername !== user.username) return false;
            if (!matchPeriod(r.date)) return false;
            if (_rekapSlotFilter !== "ALL" && r.slotId !== _rekapSlotFilter) return false;
            return true;
        }).sort(function(a, b) {
            var cmp = String(b.date || "").localeCompare(String(a.date || ""));
            return cmp !== 0 ? cmp : String(b.timeIn || "").localeCompare(String(a.timeIn || ""));
        });

        var totalSesi = 0, fullSesi = 0, halfSesi = 0, tempCount = 0;
        myRecs.forEach(function(r) {
            if (!r.isComplete) {
                tempCount++;
            } else {
                var v = Number(r.sesiValue) || 0;
                totalSesi += v;
                if (v >= 1) fullSesi++; else halfSesi++;
            }
        });

        var periodPicker = _rekapMode === "month"
            ? '<input type="month" class="ts-input" value="' + esc(_rekapMonth) + '" onchange="window.tsSesiku.setRekapFilter(null, null, this.value, null)">'
            : '<input type="date" class="ts-input" value="' + esc(_rekapDate) + '" onchange="window.tsSesiku.setRekapFilter(null, this.value, null, null)">';

        var slotFilterHtml =
            '<select class="ts-select" onchange="window.tsSesiku.setRekapFilter(null, null, null, this.value)">' +
                '<option value="ALL"' + (_rekapSlotFilter === "ALL" ? " selected" : "") + '>🎯 Semua Sesi Saya</option>' +
                mySlots.map(function(s) {
                    return '<option value="' + esc(s.id) + '"' + (_rekapSlotFilter === s.id ? " selected" : "") + '>' + esc(s.hari.slice(0, 3) + " " + s.jamMulai + " • " + window.tsDB.getScheduleLabel(s)) + '</option>';
                }).join("") +
            '</select>';

        var rowsHtml = myRecs.map(function(r, idx) {
            var sObj = sessById[r.sessionId] || allSessions.find(function(x) { return x && x.slotId === r.slotId && x.date === r.date; });
            var fotoUrl = r.foto || (sObj && sObj.foto) || "";
            var fotoThumb = fotoUrl ? toPreviewImgUrl(fotoUrl) : "";
            var titleJs = window.tsApp.escapeJsStr((r.className || "Presensi") + " (" + window.tsApp.formatTanggalIndo(r.date) + ")");

            var fotoHtml = fotoUrl
                ? '<div style="display:flex; align-items:center; gap:6px;">' +
                    '<img src="' + esc(fotoThumb) + '" alt="Bukti" style="width:42px; height:42px; object-fit:cover; border-radius:8px; border:1px solid var(--ts-border); cursor:pointer;" onclick="window.tsAbsensiJurnal.viewPhoto(\'' + window.tsApp.escapeJsStr(fotoUrl) + '\', \'' + titleJs + '\')" onerror="this.style.display=\'none\'">' +
                    '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsAbsensiJurnal.viewPhoto(\'' + window.tsApp.escapeJsStr(fotoUrl) + '\', \'' + titleJs + '\')">📷 Lihat</button>' +
                  '</div>'
                : '<span class="ts-text-muted" style="font-size:11px;">-</span>';

            var statusPill = !r.isComplete
                ? '<span class="ts-badge ts-badge-blue">⏳ Sementara</span>'
                : '<span class="ts-badge ' + (Number(r.sesiValue) < 1 ? "ts-badge-orange" : "ts-badge-green") + '">✓ ' + r.sesiValue + ' Sesi</span>';

            var resumeBtn = '<button type="button" class="ts-btn ' + (!r.isComplete ? "ts-btn-primary" : "ts-btn-outline") + ' ts-btn-xs" onclick="window.tsApp.openAbsensiFromSchedule(\'' + esc(r.slotId) + '\', \'' + esc(r.date) + '\', \'' + esc((sObj && sObj.overrideId) || '') + '\')">' + (!r.isComplete ? '✏️ Lanjutkan' : '👁️ Buka') + '</button>';

            return '<tr>' +
                '<td>' + (idx + 1) + '</td>' +
                '<td style="white-space:nowrap;"><b>' + window.tsApp.formatTanggalIndo(r.date) + '</b><div class="ts-text-muted" style="font-size:11px;">' + esc(r.timeIn || "-") + ' WIB</div></td>' +
                '<td><b>' + esc(r.className || "-") + '</b></td>' +
                '<td>' + statusPill + '<div class="ts-text-muted" style="font-size:11px;">' + esc(r.note || "-") + '</div></td>' +
                '<td style="font-size:12px;">' +
                    (r.mapel ? '<div><b>' + esc(r.mapel) + '</b> — ' + esc(r.judulMateri || "-") + '</div>' : '<span class="ts-text-muted">Belum diisi</span>') +
                    (r.topik ? '<div class="ts-text-muted">Topik: ' + esc(r.topik) + '</div>' : '') +
                    (r.keterangan ? '<div class="ts-text-muted">Ket: ' + esc(r.keterangan) + '</div>' : '') +
                '</td>' +
                '<td>' + fotoHtml + '</td>' +
                '<td>' + resumeBtn + '</td>' +
            '</tr>';
        }).join("");

        return '' +
            '<div class="portal-toolbar">' +
                '<div class="portal-toolbar-filters">' +
                    '<select class="ts-select" onchange="window.tsSesiku.setRekapFilter(this.value, null, null, null)">' +
                        '<option value="day"' + (_rekapMode === "day" ? " selected" : "") + '>🗓️ Per Hari</option>' +
                        '<option value="week"' + (_rekapMode === "week" ? " selected" : "") + '>📆 Per Minggu</option>' +
                        '<option value="month"' + (_rekapMode === "month" ? " selected" : "") + '>📅 Per Bulan</option>' +
                    '</select>' +
                    periodPicker +
                    slotFilterHtml +
                '</div>' +
                '<div class="portal-toolbar-actions">' +
                    '<span class="ts-badge ts-badge-brown">👤 Rekap Akun: ' + esc(user.nama) + '</span>' +
                    '<button type="button" class="ts-btn ts-btn-success ts-btn-sm" onclick="window.tsSesiku.openPresensiForSelected()">📝 Presensi Mengajar</button>' +
                '</div>' +
            '</div>' +

            '<div class="portal-kpi-grid">' +
                '<div class="portal-kpi-card teal"><div class="portal-kpi-label">Total Sesi Selesai</div><div class="portal-kpi-value">' + totalSesi + ' Sesi</div><div class="portal-kpi-sub">' + esc(_rekapMode === "month" ? "Bulan " + _rekapMonth : window.tsApp.formatTanggalIndo(_rekapDate)) + '</div></div>' +
                '<div class="portal-kpi-card brown"><div class="portal-kpi-label">Sesi Penuh (1.0)</div><div class="portal-kpi-value">' + fullSesi + ' Sesi</div><div class="portal-kpi-sub">Kelas berjalan normal</div></div>' +
                '<div class="portal-kpi-card"><div class="portal-kpi-label">Setengah Sesi (0.5)</div><div class="portal-kpi-value">' + halfSesi + ' Sesi</div><div class="portal-kpi-sub">Semua siswa tidak hadir</div></div>' +
                '<div class="portal-kpi-card blue"><div class="portal-kpi-label">Disimpan Sementara</div><div class="portal-kpi-value">' + tempCount + ' Sesi</div><div class="portal-kpi-sub">Belum diselesaikan</div></div>' +
            '</div>' +

            '<div class="ts-table-wrap"><table class="ts-table">' +
                '<thead><tr><th>No</th><th>Tanggal</th><th>Program &amp; Sesi</th><th>Status / Sesi</th><th>Mapel, Materi, Topik &amp; Ket</th><th>Foto Bukti</th><th>Aksi</th></tr></thead>' +
                '<tbody>' + (rowsHtml || '<tr><td colspan="7" class="ts-text-center" style="padding:24px; color:var(--ts-muted);">Belum ada riwayat presensi mengajar untuk akun Anda pada periode ini.</td></tr>') + '</tbody>' +
            '</table></div>';
    }

    // =====================================================================
    // RENDERER UTAMA ROOM "SESIKU"
    // =====================================================================
    window.renderTabSesiku = function(container) {
        if (!container) return;
        var user = window.tsAuth.getUser();
        if (!user) return;
        var esc = window.tsApp.escapeHtml;

        if (_lastUserKey !== user.username) {
            _lastUserKey = user.username;
            _selectedSlotId = "";
            _searchStudent = "";
            _subTab = "sesi";
            _rekapSlotFilter = "ALL";
        }

        var mySlots = getMySchedules(user);
        if (mySlots.length > 0 && !_selectedSlotId) _selectedSlotId = mySlots[0].id;
        if (_selectedSlotId && !mySlots.some(function(s) { return s.id === _selectedSlotId; })) {
            _selectedSlotId = mySlots.length > 0 ? mySlots[0].id : "";
        }

        var myRecCount = (window.tsDB.get("tutorAttendance") || []).filter(function(r) { return r && r.tutorUsername === user.username; }).length;

        var subTabsHtml =
            '<div class="portal-subtabs">' +
                '<button type="button" class="portal-subtab-btn' + (_subTab === "sesi" ? " active" : "") + '" onclick="window.tsSesiku.setSubTab(\'sesi\')">👨‍🎓 Sesi &amp; Siswa <span class="portal-subtab-count">' + mySlots.length + '</span></button>' +
                '<button type="button" class="portal-subtab-btn' + (_subTab === "rencana" ? " active" : "") + '" onclick="window.tsSesiku.setSubTab(\'rencana\')">🗓️ Rencana Belajar</button>' +
                '<button type="button" class="portal-subtab-btn' + (_subTab === "rekap" ? " active" : "") + '" onclick="window.tsSesiku.setSubTab(\'rekap\')">📊 Rekap Sesi <span class="portal-subtab-count">' + myRecCount + '</span></button>' +
            '</div>';

        // === SUB-TAB 3: REKAP SESI (TETAP BISA DIBUKA WALAU BELUM PUNYA JADWAL RUTIN) ===
        if (_subTab === "rekap") {
            container.innerHTML = subTabsHtml + buildRekapSesiAkunHtml(user, mySlots);
            return;
        }

        if (mySlots.length === 0) {
            container.innerHTML =
                subTabsHtml +
                '<div class="portal-empty-box">' +
                    '<div style="font-size:36px; margin-bottom:8px;">📚</div>' +
                    '<strong style="color:var(--ts-brown);">Belum Ada Sesi Mengajar untuk Akun ' + esc(user.nama) + '</strong>' +
                    '<div class="ts-text-muted" style="margin-top:4px;">Jika Anda ditugaskan mengajar di menu Jadwal &amp; Kuota, daftar sesi, siswa, catatan, dan rencana pembelajaran Anda akan otomatis tampil di sini.</div>' +
                '</div>';
            return;
        }

        var progsMap = {};
        (window.tsDB.get("programs") || []).forEach(function(p) { progsMap[p.id] = p; });

        // === SUB-TAB 2: RENCANA PEMBELAJARAN ===
        if (_subTab === "rencana") {
            var allPlans = window.tsDB.get("lessonPlans") || {};
            var planCardsHtml = mySlots.map(function(sl) {
                var q = window.tsDB.getSessionQuota(sl);
                var plans = Array.isArray(allPlans[sl.id]) ? allPlans[sl.id].slice() : [];
                plans.sort(function(a, b) { return String(b.date || "").localeCompare(String(a.date || "")); });
                var latest = plans[0] || null;

                return '<button type="button" class="sesiku-plan-card" onclick="window.tsSesiku.openLessonPlanModal(\'' + esc(sl.id) + '\')">' +
                    '<div style="display:flex; justify-content:space-between; align-items:center; gap:6px; width:100%; flex-wrap:wrap;">' +
                        '<span class="ts-badge ts-badge-orange">🗓️ ' + esc(sl.hari) + ' • ' + esc(sl.jamMulai) + '–' + window.tsDB.getSlotEndTime(sl) + '</span>' +
                        '<span class="ts-badge ' + (plans.length > 0 ? "ts-badge-green" : "ts-badge-brown") + '">' + plans.length + ' Rencana</span>' +
                    '</div>' +
                    '<div style="font-size:16px; font-weight:800; color:var(--ts-brown-dark);">⭐ ' + esc(window.tsDB.getScheduleLabel(sl)) + '</div>' +
                    '<div class="ts-text-muted" style="font-size:12px;">🏠 Ruangan <b>' + esc(sl.ruangan || "-") + '</b> • 👥 ' + q.filled + '/' + q.max + ' siswa</div>' +
                    (latest
                        ? '<div style="width:100%; background:var(--ts-cream); border:1px solid var(--ts-border); border-radius:10px; padding:8px 10px; font-size:12px; margin-top:2px;">' +
                            '<div style="font-weight:800; color:var(--ts-brown); font-size:11px;">📌 Terakhir (' + window.tsApp.formatTanggalIndo(latest.date) + '):</div>' +
                            '<div style="color:var(--ts-text); margin-top:2px;">' + esc(latest.rencana.slice(0, 95)) + (latest.rencana.length > 95 ? '...' : '') + '</div>' +
                            (latest.persiapan ? '<div class="ts-text-muted" style="font-size:11px; margin-top:3px;">🎒 Siapkan: ' + esc(latest.persiapan.slice(0, 80)) + (latest.persiapan.length > 80 ? '...' : '') + '</div>' : '') +
                          '</div>'
                        : '<div style="width:100%; background:var(--ts-bg); border:1px dashed var(--ts-border); border-radius:10px; padding:9px; font-size:11.5px; color:var(--ts-muted); text-align:center;">Klik kartu untuk mengisi Rencana Pembelajaran &amp; Persiapan</div>') +
                '</button>';
            }).join("");

            container.innerHTML =
                subTabsHtml +
                '<div class="portal-toolbar">' +
                    '<div><strong>🗓️ Rencana Pembelajaran Per Sesi (' + mySlots.length + ' Sesi)</strong><div class="ts-text-muted" style="font-size:12px;">Klik salah satu kartu sesi di bawah untuk mengisi Tanggal, Rencana Pembelajaran, dan Hal yang Perlu Dipersiapkan.</div></div>' +
                    '<button type="button" class="ts-btn ts-btn-success ts-btn-sm" onclick="window.tsSesiku.openPresensiForSelected()">📝 Presensi Mengajar</button>' +
                '</div>' +
                '<div class="portal-cards-grid">' + planCardsHtml + '</div>';
            return;
        }

        // === SUB-TAB 1: SESI & SISWA ===
        var activeSlot = mySlots.find(function(s) { return s.id === _selectedSlotId; }) || mySlots[0];
        var slotOpts = mySlots.map(function(s) {
            var q = window.tsDB.getSessionQuota(s);
            return '<option value="' + esc(s.id) + '"' + (s.id === activeSlot.id ? " selected" : "") + '>' +
                esc(s.hari + " " + s.jamMulai + "–" + window.tsDB.getSlotEndTime(s) + " • " + window.tsDB.getScheduleLabel(s) + " (" + s.ruangan + ") [" + q.filled + "/" + q.max + "]") +
            '</option>';
        }).join("");

        var sesiNoteObj = ((window.tsDB.get("sessionNotes") || {})[activeSlot.id]) || null;
        var sesiStudents = window.tsDB.getSessionStudents(activeSlot);
        var myPrivNotes = ((window.tsDB.get("tutorStudentNotes") || {})[user.username]) || {};

        var filteredStudents = sesiStudents.filter(function(st) {
            if (!_searchStudent) return true;
            var q = _searchStudent.toLowerCase();
            return String(st.nama || "").toLowerCase().indexOf(q) !== -1 ||
                String(st.ortuNama || "").toLowerCase().indexOf(q) !== -1 ||
                String(st.sekolah || "").toLowerCase().indexOf(q) !== -1;
        });

        var studentCardsHtml = filteredStudents.map(function(st) {
            var pObj = progsMap[st.programId];
            var hasMyNote = Boolean(myPrivNotes[st.id] && myPrivNotes[st.id].trim());
            return '<div class="portal-class-card" style="gap:10px;">' +
                '<div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">' +
                    '<div style="min-width:0;">' +
                        '<h4 style="margin:0 0 3px; font-size:16px; color:var(--ts-brown-dark);">👨‍🎓 ' + esc(st.nama) + '</h4>' +
                        '<div class="ts-text-muted" style="font-size:12px;">Orang Tua: <b style="color:var(--ts-brown);">' + esc(st.ortuNama || "-") + '</b></div>' +
                        (st.sekolah ? '<div class="ts-text-muted" style="font-size:11.5px;">🏫 ' + esc(st.sekolah) + '</div>' : '') +
                    '</div>' +
                    '<button type="button" class="ts-btn ' + (hasMyNote ? "ts-btn-gold" : "ts-btn-outline") + ' ts-btn-xs" style="flex-shrink:0;" onclick="window.tsSesiku.openStudentNoteModal(\'' + esc(st.id) + '\')" title="Isi catatan untuk siswa ini">' +
                        (hasMyNote ? '📝 Catatan ✓' : '📝 Catatan') +
                    '</button>' +
                '</div>' +
                '<div style="display:flex; gap:6px; flex-wrap:wrap;">' +
                    '<span class="ts-badge ts-badge-orange">⭐ ' + esc(pObj ? pObj.nama : "-") + '</span>' +
                    '<span class="ts-badge ts-badge-blue">🏷️ ' + esc(st.jenisKelas || "Reguler") + '</span>' +
                    '<span class="ts-badge ts-badge-brown">🏠 ' + esc(activeSlot.ruangan || "-") + '</span>' +
                '</div>' +
                '<div style="background:#FFF7EA; border:1px solid #F9CEA0; border-radius:10px; padding:8px 10px; font-size:12px;">' +
                    '<div style="font-weight:800; color:#9A4B00; font-size:11px; margin-bottom:2px;">📌 Catatan Khusus Siswa:</div>' +
                    '<div style="color:var(--ts-text);">' + esc(st.catatanKhusus ? st.catatanKhusus : "Tidak ada catatan khusus.") + '</div>' +
                '</div>' +
            '</div>';
        }).join("");

        container.innerHTML =
            subTabsHtml +
            '<div class="portal-toolbar">' +
                '<div class="portal-toolbar-filters">' +
                    '<select class="ts-select" style="min-width:260px;" onchange="window.tsSesiku.selectSlot(this.value)">' + slotOpts + '</select>' +
                    '<input type="text" id="ts-sesiku-search-inp" class="ts-input" placeholder="🔍 Cari nama siswa / sekolah..." value="' + esc(_searchStudent) + '" oninput="window.tsSesiku.onSearchLive(this.value)">' +
                '</div>' +
                '<div class="portal-toolbar-actions">' +
                    '<button type="button" class="ts-btn ts-btn-gold ts-btn-sm" onclick="window.tsSiswaMutasi && window.tsSiswaMutasi.openSwapScheduleModal(\'' + esc(activeSlot.id) + '\')">🔄 Tukar Jadwal</button>' +
                    '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsSesiku.openLessonPlanModal(\'' + esc(activeSlot.id) + '\')">🗓️ Rencana</button>' +
                    '<button type="button" class="ts-btn ts-btn-success ts-btn-sm" onclick="window.tsSesiku.openPresensiForSelected()">📝 Presensi</button>' +
                '</div>' +
            '</div>' +
            '<div class="ts-card" style="margin-bottom:16px; background:var(--ts-cream); border:1.5px solid var(--ts-border); padding:14px 16px;">' +
                '<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:8px;">' +
                    '<div>' +
                        '<strong style="font-size:14px; color:var(--ts-brown);">📌 Catatan Sesi — ' + esc(activeSlot.hari + " " + activeSlot.jamMulai + " • " + window.tsDB.getScheduleLabel(activeSlot) + " (" + activeSlot.ruangan + ")") + '</strong>' +
                        (sesiNoteObj && sesiNoteObj.updatedAt ? '<div class="ts-text-muted" style="font-size:11px;">Terakhir diperbarui: ' + esc(sesiNoteObj.updatedAt) + ' oleh ' + esc(sesiNoteObj.updatedBy || "-") + '</div>' : '') +
                    '</div>' +
                    '<button type="button" class="ts-btn ts-btn-primary ts-btn-xs" onclick="window.tsSesiku.saveSessionNote(\'' + esc(activeSlot.id) + '\')">💾 Simpan Catatan Sesi</button>' +
                '</div>' +
                '<textarea id="ts-sesiku-note-text" class="ts-textarea" rows="2" placeholder="Tulis catatan spesifik untuk sesi ini (misal: materi terakhir sampai bab 3, dinamika kelas, jadwal ujian minggu depan)...">' + esc(sesiNoteObj ? (sesiNoteObj.text || "") : "") + '</textarea>' +
            '</div>' +
            '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; flex-wrap:wrap; gap:8px;">' +
                '<h3 style="margin:0; font-size:16px;">👨‍🎓 Informasi Umum Siswa di Sesi Ini (' + filteredStudents.length + ' Orang)</h3>' +
                '<span class="ts-badge ts-badge-brown">💡 Klik "📝 Catatan" di ujung kartu untuk catatan per siswa</span>' +
            '</div>' +
            (studentCardsHtml
                ? '<div class="portal-cards-grid">' + studentCardsHtml + '</div>'
                : '<div class="portal-empty-box">Belum ada siswa pada sesi ini (atau tidak cocok dengan pencarian).</div>');
    };
})();