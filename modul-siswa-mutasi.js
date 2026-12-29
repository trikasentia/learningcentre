/* =========================================================================
   TRIKA SENTIA — MODUL DATA SISWA, TUTOR, JADWAL & KUOTA (PER 15 MENIT),
   WAITING LIST DROPDOWN, & DATA MUTASI
   Komponen Sesi:
   - Ruangan : Vivara, Floria, Semaya, Akara
   - Program : Calistung, English, Bimbel SD, MIPA SMP
   - Kelas   : Reguler, Privat, Intensif
   - Pengajar: Manager, Admin, Full Timer, & Tutor
   ========================================================================= */

(function() {
    var _subTab = "jadwal";
    var _siswaRoomTab = "reguler"; // "reguler" (Bimbel Reguler) atau "khusus" (Bimbel Khusus 12x)
    var _searchSiswa = "";
    var _filterProgram = "ALL";
    var _filterStatusSiswa = "Aktif";
    var _filterWlProgram = "ALL";
    var _progCardFilter = "ALL";
    var _mutasiProgram = "ALL";
    var _mutasiSesi = "ALL";

    var _calDay = "ALL";
    var _calProgramId = "ALL";
    var _calSesiFilter = "ALL";
    var _calTutor = "ALL";
    var _calRefDate = "";
    var ROW_HEIGHT_15M = 24;

    var JENJANG_OPTIONS = [
        "TK A", "TK B",
        "Kelas 1 SD", "Kelas 2 SD", "Kelas 3 SD", "Kelas 4 SD", "Kelas 5 SD", "Kelas 6 SD",
        "Kelas 7 SMP", "Kelas 8 SMP", "Kelas 9 SMP",
        "Kelas 10 SMA", "Kelas 11 SMA", "Kelas 12 SMA",
        "Umum / Dewasa"
    ];
    var PREF_HARI_OPTIONS = [
        "Fleksibel (Ikut Jadwal Tersedia)", "Senin, Rabu, Jumat", "Selasa, Kamis, Sabtu",
        "Senin & Kamis", "Selasa & Jumat", "Khusus Akhir Pekan (Sabtu)"
    ];
    var PREF_JAM_OPTIONS = [
        "Fleksibel", "Pagi (08:00 - 12:00)", "Siang (13:00 - 15:30)",
        "Sore (15:30 - 18:00)", "Malam (18:00 - 20:30)"
    ];

    // Khusus Manager & Admin: Kelola Data Tutor
    function canEditTutor() {
        return window.tsAuth.hasRole(["manager", "admin"]);
    }

    // Manager, Admin, & Full Timer: Tambah Siswa Baru
    function canAddSiswa() {
        return window.tsAuth.hasRole(["manager", "admin", "fulltimer"]);
    }

    // Khusus Manager & Admin: Edit & Hapus Data Siswa Existing
    function canEditSiswa() {
        return window.tsAuth.hasRole(["manager", "admin"]);
    }

    // Manager, Admin, & Full Timer: Kelola Jadwal & Kuota (Sesi) serta Waiting List
    function canManageAcademic() {
        return window.tsAuth.hasRole(["manager", "admin", "fulltimer"]);
    }

    function getProgramsMap() {
        var map = {};
        (window.tsDB.get("programs") || []).forEach(function(p) { map[p.id] = p; });
        return map;
    }

    function formatStaffNames(usernamesArr, staffNameMap) {
        if (!Array.isArray(usernamesArr) || usernamesArr.length === 0) return "-";
        return usernamesArr.map(function(u) { return staffNameMap[u] || u; }).join(", ");
    }

    function build15MinTimeOptions(selectedHHMM) {
        var html = "";
        for (var m = 8 * 60; m <= 20 * 60 + 45; m += 15) {
            var label = window.tsDB.minutesToTime(m);
            html += '<option value="' + label + '"' + (label === selectedHHMM ? " selected" : "") + '>' + label + ' WIB</option>';
        }
        return html;
    }

    function getStudentScheduleSummaries(studentId, schedules, progsMap) {
        return schedules.filter(function(sch) {
            return Array.isArray(sch.studentIds) && sch.studentIds.indexOf(studentId) !== -1;
        }).map(function(sch) {
            return sch.hari.slice(0, 3) + " " + sch.jamMulai + " (" + sch.ruangan + ")";
        });
    }

    function assignOverlapColumns(events) {
        var sorted = events.slice().sort(function(a, b) {
            var sA = window.tsDB.timeToMinutes(a.jamMulai);
            var sB = window.tsDB.timeToMinutes(b.jamMulai);
            return sA !== sB ? (sA - sB) : ((Number(b.durasiMenit) || 60) - (Number(a.durasiMenit) || 60));
        });
        var items = sorted.map(function(ev) {
            var st = window.tsDB.timeToMinutes(ev.jamMulai);
            return { ev: ev, start: st, end: st + (Number(ev.durasiMenit) || 60), col: 0, totalCols: 1 };
        });
        var clusters = [], cur = [], cEnd = -1;
        items.forEach(function(it) {
            if (cur.length === 0) { cur.push(it); cEnd = it.end; }
            else if (it.start < cEnd) { cur.push(it); if (it.end > cEnd) cEnd = it.end; }
            else { clusters.push(cur); cur = [it]; cEnd = it.end; }
        });
        if (cur.length > 0) clusters.push(cur);
        clusters.forEach(function(cl) {
            var ends = [];
            cl.forEach(function(it) {
                var placed = false;
                for (var c = 0; c < ends.length; c++) {
                    if (ends[c] <= it.start) { it.col = c; ends[c] = it.end; placed = true; break; }
                }
                if (!placed) { it.col = ends.length; ends.push(it.end); }
            });
            var tot = Math.max(1, ends.length);
            cl.forEach(function(it) { it.totalCols = tot; });
        });
        return items;
    }

    var _sesiHoverTimer = null;
    var _sesiHideTimer = null;

    function rerender() {
        if (window.tsSiswaMutasi && typeof window.tsSiswaMutasi.hideSesiPopup === "function") {
            window.tsSiswaMutasi.hideSesiPopup();
        }
        var activeTab = (window.tsApp && typeof window.tsApp.getActiveTab === "function") ? window.tsApp.getActiveTab() : "";
        var cont = document.getElementById("portal-main-content");
        if (!cont) return;
        if (activeTab === "pengaturan" && typeof window.renderTabPengaturanManager === "function") {
            window.renderTabPengaturanManager(cont);
            return;
        }
        window.renderTabSiswaMutasi(cont);
    }

    window.tsSiswaMutasi = {
        setSubTab: function(tabName) { _subTab = tabName; rerender(); },
        setSiswaRoomTab: function(roomType) {
            _siswaRoomTab = (roomType === "khusus") ? "khusus" : "reguler";
            rerender();
        },
        openKhususProgressModal: function(studentId) {
            if (typeof window.tsDB.getKhususStudentProgress !== "function") return;
            var prog = window.tsDB.getKhususStudentProgress(studentId);
            if (!prog) return;
            var esc = window.tsApp.escapeHtml;
            var st = prog.student;

            var pkgCards = prog.packages.slice().reverse().map(function(pkg) {
                var meetRows = pkg.meetings.map(function(m, idx) {
                    var badgeCls = m.status === "H" ? "ts-badge-green" : (m.status === "A" ? "ts-badge-red" : "ts-badge-orange");
                    var lbl = m.status === "H" ? "Hadir" : (m.status === "S" ? "Sakit (Dihitung)" : (m.status === "I" ? "Izin (Dihitung)" : "Alpha (Dihitung)"));
                    return '<tr>' +
                        '<td style="text-align:center;">' + (idx + 1) + '</td>' +
                        '<td style="white-space:nowrap;"><b>' + window.tsApp.formatTanggalIndo(m.date) + '</b></td>' +
                        '<td><span class="ts-badge ' + badgeCls + '" style="font-size:10px;">' + lbl + '</span></td>' +
                        '<td>' + esc(m.className) + ' (' + esc(m.ruangan) + ')</td>' +
                        '<td>' + esc(m.tutorName) + '</td>' +
                    '</tr>';
                }).join("");

                return '<div class="ts-card" style="padding:12px 14px; margin-bottom:12px;">' +
                    '<div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px; margin-bottom:8px;">' +
                        '<div><strong style="font-size:14px; color:var(--ts-brown);">📦 Paket ' + pkg.pkgNum + ' — ' + esc(pkg.periodLabel) + '</strong></div>' +
                        '<div style="display:flex; gap:5px; flex-wrap:wrap;">' +
                            '<span class="ts-badge ' + (pkg.count >= 11 ? "ts-badge-orange" : "ts-badge-blue") + '">' + pkg.count + ' / 12 Pertemuan</span>' +
                            '<span class="ts-badge ' + (pkg.isPaid ? "ts-badge-green" : "ts-badge-red") + '">' + (pkg.isPaid ? "✅ SPP Lunas" : "⏳ Belum Lunas") + '</span>' +
                        '</div>' +
                    '</div>' +
                    '<div class="ts-table-wrap"><table class="ts-table" style="font-size:12px;"><thead><tr><th style="width:42px; text-align:center;">Ke-</th><th>Tanggal</th><th>Status</th><th>Kelas</th><th>Tutor (Check-in)</th></tr></thead><tbody>' +
                    (meetRows || '<tr><td colspan="5" class="ts-text-center ts-text-muted" style="padding:14px;">Belum ada pertemuan terhitung (kelas dihitung jika tutor Check-in &amp; isi Presensi).</td></tr>') +
                    '</tbody></table></div>' +
                '</div>';
            }).join("");

            var html =
                '<div style="background:var(--ts-cream); border:1px solid var(--ts-border); border-radius:12px; padding:10px 13px; margin-bottom:12px; font-size:12.5px;">' +
                    '<div><strong>⭐ ' + esc(st.nama) + '</strong> • Total Terhitung: <b>' + prog.totalMeetings + ' Pertemuan</b></div>' +
                    '<div class="ts-text-muted" style="font-size:11.5px; margin-top:2px;">ℹ️ Pertemuan dihitung jika tutor sudah <b>Check-in</b> dan <b>mengisi Presensi</b> pada tanggal kelas. Status Hadir, Sakit, Izin, maupun Alpha tetap terhitung.</div>' +
                '</div>' +
                '<div style="max-height:58vh; overflow-y:auto;">' + pkgCards + '</div>';

            window.tsApp.openDynamicModal("⭐ Rincian 12x Pertemuan — " + esc(st.nama), html, 700);
        },
        setFilterSiswa: function(search, progId, statusVal) {
            if (search !== null && search !== undefined) _searchSiswa = search;
            if (progId !== null && progId !== undefined) _filterProgram = progId;
            if (statusVal !== null && statusVal !== undefined) _filterStatusSiswa = statusVal;
            rerender();
        },
        onSearchSiswaLive: function(val) {
            clearTimeout(this._searchSiswaTimer);
            this._searchSiswaTimer = setTimeout(function() {
                _searchSiswa = val || "";
                rerender();
                if (window.tsApp && typeof window.tsApp.restoreFocusById === "function") {
                    window.tsApp.restoreFocusById("ts-siswa-search-inp");
                }
            }, 220);
        },
        setFilterWlProgram: function(progId) { _filterWlProgram = progId || "ALL"; rerender(); },
        setProgCardFilter: function(progId) { _progCardFilter = progId || "ALL"; rerender(); },
        setMutasiFilter: function(progId, sesiId) {
            if (progId !== null && progId !== undefined) {
                _mutasiProgram = progId;
                _mutasiSesi = "ALL";
            }
            if (sesiId !== null && sesiId !== undefined) _mutasiSesi = sesiId;
            rerender();
        },
        setCalendarFilter: function(dayVal, progVal, sesiVal, tutVal, refDateVal) {
            if (dayVal !== null && dayVal !== undefined) _calDay = dayVal;
            if (progVal !== null && progVal !== undefined) {
                _calProgramId = progVal;
                _calSesiFilter = "ALL";
            }
            if (sesiVal !== null && sesiVal !== undefined) _calSesiFilter = sesiVal;
            if (tutVal !== null && tutVal !== undefined) _calTutor = tutVal;
            if (refDateVal !== null && refDateVal !== undefined) _calRefDate = refDateVal;
            rerender();
        },

        shiftCalendarWeek: function(deltaDays) {
            var base = _calRefDate || window.tsApp.getTodayISO();
            _calRefDate = window.tsDB.addDaysISO(base, deltaDays);
            rerender();
        },

        toggleOriginalPlanBox: function() {
            var box = document.getElementById("ts-orig-plan-box");
            var btn = document.getElementById("ts-btn-toggle-orig");
            if (!box) return;
            var isHidden = box.style.display === "none";
            box.style.display = isHidden ? "block" : "none";
            if (btn) btn.textContent = isHidden ? "🙈 Sembunyikan Rencana Asli" : "👁️ Lihat Rencana Asli";
        },

        // === SALIN TEKS JADWAL SESI KE CLIPBOARD (SIAP PASTE KE WA) ===
        copySessionSchedule: function(slotId, occurrenceDate, overrideId) {
            var dateISO = occurrenceDate || "";
            var item = null;
            if (dateISO) {
                var effList = window.tsDB.getEffectiveSessionsForDate(dateISO);
                item = effList.find(function(x) {
                    return overrideId ? (x.overrideId === overrideId) : (x.baseScheduleId === slotId && !x.isOverride);
                });
            }
            if (!item) {
                item = (window.tsDB.get("schedules") || []).find(function(s) { return s.id === slotId; });
            }
            if (!item) {
                window.tsApp.toast("Data sesi tidak ditemukan.", "error");
                return;
            }

            var progsMap = getProgramsMap();
            var staffNameMap = window.tsDB.getStaffNameMap();
            var prog = progsMap[item.programId];
            var sesiStudents = window.tsDB.getSessionStudents(item);
            var tutorNames = formatStaffNames(window.tsDB.getSlotTutors(item), staffNameMap);
            var hariTgl = dateISO
                ? (item.hari + ", " + window.tsApp.formatTanggalIndo(dateISO))
                : item.hari;

            var lines = [
                "📅 *Jadwal Sesi — Trika Sentia*",
                "• Program & Kelas: " + (prog ? prog.nama : "Program") + " (" + (item.jenisKelas || "Reguler") + ")",
                "• Hari: " + hariTgl,
                "• Waktu: " + item.jamMulai + "–" + window.tsDB.getSlotEndTime(item) + " WIB (" + window.tsDB.formatDurasiLabel(item.durasiMenit) + ")",
                "• Ruangan: " + (item.ruangan || "-"),
                "• Pengajar: " + tutorNames
            ];

            if (sesiStudents.length > 0) {
                lines.push("• Siswa (" + sesiStudents.length + " orang): " + sesiStudents.map(function(st) { return st.nama; }).join(", "));
            }
            var textToCopy = lines.join("\n");

            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(textToCopy).then(function() {
                    window.tsApp.toast("📋 Jadwal sesi berhasil disalin!", "success");
                }).catch(function() {
                    window.tsApp.dialog("prompt", "📋 Salin Jadwal Sesi", "Salin teks jadwal berikut:", textToCopy, function() {});
                });
            } else {
                window.tsApp.dialog("prompt", "📋 Salin Jadwal Sesi", "Salin teks jadwal berikut:", textToCopy, function() {});
            }
        },

        // === KLIK SESI DI KALENDER -> MODAL INFO (TERBARU TAMPIL, ASLI LEWAT TOMBOL) ===
        openSessionInfoModal: function(slotId, occurrenceDate, overrideId) {
            this.hideSesiPopup();
            var dateISO = occurrenceDate || _calRefDate || window.tsApp.getTodayISO();
            var effList = window.tsDB.getEffectiveSessionsForDate(dateISO);
            var item = effList.find(function(x) {
                return overrideId ? (x.overrideId === overrideId) : (x.baseScheduleId === slotId && !x.isOverride);
            });
            if (!item) {
                var rawSlot = (window.tsDB.get("schedules") || []).find(function(s) { return s.id === slotId; });
                if (!rawSlot) return;
                item = Object.assign({}, rawSlot, { baseScheduleId: rawSlot.id, occurrenceDate: dateISO, isOverride: false, overrideId: "" });
            }

            var esc = window.tsApp.escapeHtml;
            var progsMap = getProgramsMap();
            var staffNameMap = window.tsDB.getStaffNameMap();
            var prog = progsMap[item.programId];
            var q = window.tsDB.getSessionQuota(item);
            var sesiStudents = window.tsDB.getSessionStudents(item);
            var tutorNames = formatStaffNames(window.tsDB.getSlotTutors(item), staffNameMap);
            var canManage = canManageAcademic();

            var origToggleSection = "";
            if (item.isOverride) {
                var baseRaw = (window.tsDB.get("schedules") || []).find(function(s) { return s.id === item.baseScheduleId; });
                var origTutorStr = formatStaffNames(item.overrideOrigTutors || (baseRaw ? baseRaw.tutorUsernames : []), staffNameMap);
                var origTimeStr = baseRaw ? (baseRaw.jamMulai + "–" + window.tsDB.getSlotEndTime(baseRaw) + " (" + window.tsDB.formatDurasiLabel(baseRaw.durasiMenit) + ")") : "-";
                var origRoomStr = baseRaw ? (baseRaw.ruangan || "-") : "-";

                var isSwpOv = Boolean(item.isSwapOverride);
                var ovPillCls = isSwpOv ? "swap-pill-tag" : "override-pill-tag";
                var ovBoxStyle = isSwpOv
                    ? "display:none; background:#FFF7ED; border:1.5px dashed #EA580C; border-radius:12px; padding:11px 13px; margin-bottom:12px; font-size:12px; color:#9A3412;"
                    : "display:none; background:#F5F3FF; border:1.5px dashed #7C3AED; border-radius:12px; padding:11px 13px; margin-bottom:12px; font-size:12px; color:#4C1D95;";
                origToggleSection =
                    '<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:10px;">' +
                        '<span class="' + ovPillCls + '">' + esc(item.overrideBadge || (isSwpOv ? "🔄 Tukar Jadwal" : "🔄 Rencana Ulang")) + '</span>' +
                        '<button type="button" id="ts-btn-toggle-orig" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsSiswaMutasi.toggleOriginalPlanBox()">👁️ Lihat Rencana Asli</button>' +
                    '</div>' +
                    '<div id="ts-orig-plan-box" style="' + ovBoxStyle + '">' +
                        '<div style="font-weight:800; margin-bottom:5px;">📌 Rencana Jadwal Asli (Sebelum Diubah 1x):</div>' +
                        '<div>🗓️ Hari &amp; Tanggal Asli: <b>' + esc(item.overrideOrigDay || "-") + ', ' + window.tsApp.formatTanggalIndo(item.overrideOrigDate) + '</b></div>' +
                        '<div>⏰ Waktu &amp; Ruangan Asli: <b>' + esc(origTimeStr) + ' • ' + esc(origRoomStr) + '</b></div>' +
                        '<div>👩‍🏫 Pengajar Awal: <b>' + esc(origTutorStr) + '</b></div>' +
                        (item.overrideReason ? '<div style="margin-top:3px;">💬 Alasan Perubahan: <i>"' + esc(item.overrideReason) + '"</i></div>' : '') +
                        (canManage ? '<div style="margin-top:8px;"><button type="button" class="ts-btn ts-btn-danger ts-btn-xs" onclick="window.tsSiswaMutasi.deleteRescheduleOverride(\'' + esc(item.overrideId) + '\')">↩️ Batalkan Rencana Ulang (Kembali ke Asal)</button></div>' : '') +
                    '</div>';
            }

            var studentListHtml = sesiStudents.length > 0
                ? '<div style="display:flex; flex-wrap:wrap; gap:6px; margin-top:6px;">' +
                    sesiStudents.map(function(st, i) {
                        return '<span class="ts-badge ts-badge-brown">' + (i + 1) + '. ' + esc(st.nama) + '</span>';
                    }).join("") +
                  '</div>'
                : '<div class="ts-text-muted" style="font-size:12px; margin-top:4px;">Belum ada siswa terdaftar di sesi ini.</div>';

            var cancelBannerHtml = "";
            if (item.isCancelled) {
                cancelBannerHtml =
                    '<div style="background:#FEF2F2; border:1.5px solid #DC2626; border-radius:12px; padding:10px 13px; margin-bottom:12px; font-size:12.5px; color:#991B1B;">' +
                        '<div style="font-weight:800; margin-bottom:3px;">' + esc(item.cancelBadge) + ' — Sesi Ini Tidak Terhitung</div>' +
                        '<div>Keterangan: <b>' + esc(item.cancelReason || "-") + '</b> (' + esc(item.cancelBy || "-") + ')</div>' +
                    '</div>';
            }

            var cancelActionBtn = (item.cancelMode === "manual")
                ? '<button type="button" class="ts-btn ts-btn-success" onclick="window.tsSiswaMutasi.uncancelSession(\'' + esc(item.cancelId) + '\')">↩️ Aktifkan Lagi</button>'
                : '<button type="button" class="ts-btn ts-btn-danger" onclick="window.tsSiswaMutasi.cancelSessionForDate(\'' + esc(item.baseScheduleId) + '\', \'' + esc(item.occurrenceDate) + '\', \'' + esc(item.overrideId || '') + '\')">🚫 Cancel Kelas</button>';

            var copyScheduleBtn = '<button type="button" class="ts-btn ts-btn-gold" onclick="window.tsSiswaMutasi.copySessionSchedule(\'' + esc(item.baseScheduleId) + '\', \'' + esc(item.occurrenceDate) + '\', \'' + esc(item.overrideId || '') + '\')">📋 Salin</button>';
            var swapScheduleBtn = '<button type="button" class="ts-btn ts-btn-outline" onclick="window.tsSiswaMutasi.openSwapScheduleModal(\'' + esc(item.baseScheduleId) + '\', \'' + esc(item.occurrenceDate) + '\')">🔄 Tukar Jadwal</button>';

            var bottomButtonsHtml = canManage
                ? '<div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(125px, 1fr)); gap:8px; margin-top:16px; padding-top:14px; border-top:1px dashed var(--ts-border);">' +
                    copyScheduleBtn +
                    swapScheduleBtn +
                    '<button type="button" class="ts-btn ts-btn-outline" onclick="window.tsSiswaMutasi.openFormSlotJadwal(\'' + esc(item.baseScheduleId) + '\')">✏️ Edit / Hapus</button>' +
                    '<button type="button" class="ts-btn ts-btn-primary" onclick="window.tsSiswaMutasi.openRescheduleModal(\'' + esc(item.baseScheduleId) + '\', \'' + esc(item.isOverride ? item.overrideOrigDate : item.occurrenceDate) + '\', \'' + esc(item.overrideId || '') + '\')">📅 Rencanakan Ulang</button>' +
                    cancelActionBtn +
                  '</div>'
                : '<div style="display:flex; justify-content:flex-end; gap:8px; flex-wrap:wrap; margin-top:14px;">' + swapScheduleBtn + copyScheduleBtn + '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsApp.closeModal(\'modal-ts-dynamic\')">Tutup</button></div>';

            var gradeInfoLbl = window.tsDB.getSessionGradeLabel(item);
            var html =
                cancelBannerHtml +
                origToggleSection +
                '<div style="display:flex; gap:6px; flex-wrap:wrap; margin-bottom:12px;">' +
                    '<span class="ts-badge ts-badge-orange">⭐ ' + esc(prog ? prog.nama : "Program") + ' • ' + esc(item.jenisKelas || "Reguler") + '</span>' +
                    (gradeInfoLbl ? '<span class="ts-badge ts-badge-blue">🎓 ' + esc(gradeInfoLbl) + '</span>' : '') +
                    '<span class="ts-badge ts-badge-brown">🏠 Ruangan ' + esc(item.ruangan || "-") + '</span>' +
                    '<span class="ts-badge ' + (q.isFull ? "ts-badge-red" : "ts-badge-green") + '">👥 ' + q.filled + '/' + q.max + ' Siswa</span>' +
                '</div>' +
                '<div class="ts-card" style="padding:12px 14px; background:var(--ts-bg); margin-bottom:12px; font-size:13px; display:flex; flex-direction:column; gap:6px;">' +
                    '<div>🗓️ <b>Hari &amp; Tanggal:</b> ' + esc(item.hari) + ', ' + window.tsApp.formatTanggalIndo(item.occurrenceDate) + '</div>' +
                    '<div>⏰ <b>Waktu Sesi:</b> ' + esc(item.jamMulai) + '–' + window.tsDB.getSlotEndTime(item) + ' (' + window.tsDB.formatDurasiLabel(item.durasiMenit) + ')</div>' +
                    '<div>👩‍🏫 <b>Pengajar Bertugas:</b> ' + esc(tutorNames) + '</div>' +
                '</div>' +
                '<div>' +
                    '<strong style="font-size:13px; color:var(--ts-brown);">👨‍🎓 Daftar Siswa di Sesi Ini (' + sesiStudents.length + ' Orang):</strong>' +
                    studentListHtml +
                '</div>' +
                bottomButtonsHtml;

            window.tsApp.openDynamicModal("📌 Informasi Sesi Jadwal", html, 600);
        },

        cancelSessionForDate: function(baseScheduleId, dateISO, overrideId) {
            if (!canManageAcademic()) return;
            window.tsApp.dialog(
                "prompt",
                "🚫 Cancel Kelas (Tidak Terhitung)",
                "Batalkan sesi pada tanggal " + window.tsApp.formatTanggalIndo(dateISO) + "? Sesi ini tidak akan dihitung ke rekap mengajar.\n\nTuliskan alasan pembatalan (opsional):",
                "Libur / Kelas Dibatalkan",
                function(reasonVal) {
                    if (reasonVal === null) return;
                    var me = window.tsAuth.getUser();
                    var cancels = window.tsDB.get("cancelledSessions") || [];
                    cancels = cancels.filter(function(c) {
                        return !(c.scheduleId === baseScheduleId && c.date === dateISO && String(c.overrideId || "") === String(overrideId || ""));
                    });
                    cancels.unshift({
                        id: "cnl_" + Date.now(),
                        scheduleId: baseScheduleId,
                        overrideId: overrideId || "",
                        date: dateISO,
                        reason: String(reasonVal || "").trim() || "Dibatalkan oleh staf",
                        by: me ? me.nama : "Staf",
                        createdAt: new Date().toISOString()
                    });
                    window.tsDB.set("cancelledSessions", cancels);

                    // Pastikan jika ada rekap presensi sesi ini pada tanggal tsb, ikut dibersihkan agar tidak terhitung
                    var recId = "att_" + baseScheduleId + "_" + dateISO + (overrideId ? "_" + overrideId : "");
                    window.tsDB.set("attendanceSessions", (window.tsDB.get("attendanceSessions") || []).filter(function(a) { return a.id !== recId; }));
                    window.tsDB.set("tutorAttendance", (window.tsDB.get("tutorAttendance") || []).filter(function(t) { return t.sessionId !== recId; }));

                    window.tsDB.logAudit("Cancel Kelas", "Sesi " + baseScheduleId + " tgl " + dateISO + " dibatalkan (" + (String(reasonVal || "").trim() || "Dibatalkan staf") + ").");
                    window.tsApp.closeModal("modal-ts-dynamic");
                    window.tsApp.toast("Sesi berhasil di-Cancel dan tidak dihitung ke rekap.", "success");
                    rerender();
                }
            );
        },

        uncancelSession: function(cancelId) {
            if (!canManageAcademic()) return;
            var cancels = (window.tsDB.get("cancelledSessions") || []).filter(function(c) { return c.id !== cancelId; });
            window.tsDB.set("cancelledSessions", cancels);
            window.tsApp.closeModal("modal-ts-dynamic");
            window.tsApp.toast("Pembatalan dicabut — sesi aktif kembali.", "success");
            rerender();
        },

        // Helper Deteksi Tabrakan Jadwal (Ruangan, Pengajar, & Siswa) secara Real-time
        findRescheduleConflicts: function(baseSlot, origDateISO, existingOverrideId, newDay, newRoom, newStartStr, newDur, newTutors) {
            var calc = window.tsDB.computeRescheduleDate(origDateISO, newDay);
            var newDateISO = calc.newDate;
            var newStartMin = window.tsDB.timeToMinutes(newStartStr);
            var newEndMin = newStartMin + (Number(newDur) || 60);
            var effOnTarget = window.tsDB.getEffectiveSessionsForDate(newDateISO);
            var staffNameMap = window.tsDB.getStaffNameMap();
            var studentsMap = {};
            (window.tsDB.get("students") || []).forEach(function(st) { studentsMap[st.id] = st.nama; });
            var baseStudentIds = Array.isArray(baseSlot.studentIds) ? baseSlot.studentIds : [];

            var conflicts = [];
            effOnTarget.forEach(function(s) {
                if (s.isCancelled) return;
                if (existingOverrideId && s.overrideId === existingOverrideId) return;
                if (s.baseScheduleId === baseSlot.id && origDateISO === newDateISO) return;
                var sSt = window.tsDB.timeToMinutes(s.jamMulai);
                var sEn = sSt + (Number(s.durasiMenit) || 60);
                if (!(newStartMin < sEn && newEndMin > sSt)) return;

                var otherName = window.tsDB.getScheduleLabel(s) + " (" + s.jamMulai + "–" + window.tsDB.getSlotEndTime(s) + ")";
                if (s.ruangan === newRoom) {
                    conflicts.push("🏠 Tabrakan Ruangan: Ruangan " + newRoom + " sudah dipakai oleh " + otherName + ".");
                }
                var sTuts = window.tsDB.getSlotTutors(s);
                newTutors.forEach(function(u) {
                    if (sTuts.indexOf(u) !== -1) {
                        conflicts.push("👩‍🏫 Tabrakan Pengajar: " + (staffNameMap[u] || u) + " sudah mengajar " + otherName + ".");
                    }
                });
                var sStds = Array.isArray(s.studentIds) ? s.studentIds : [];
                baseStudentIds.forEach(function(sid) {
                    if (sStds.indexOf(sid) !== -1) {
                        conflicts.push("👨‍🎓 Tabrakan Siswa: " + (studentsMap[sid] || sid) + " sudah punya jadwal " + otherName + ".");
                    }
                });
            });

            return { calc: calc, newDateISO: newDateISO, conflicts: conflicts };
        },

        checkRescheduleConflictLive: function(baseScheduleId, origDateISO, existingOverrideId) {
            var baseSlot = (window.tsDB.get("schedules") || []).find(function(s) { return s.id === baseScheduleId; });
            if (!baseSlot) return;

            var newDay = (document.getElementById("f-ovr-day") || {}).value || baseSlot.hari;
            var newRoom = (document.getElementById("f-ovr-room") || {}).value || baseSlot.ruangan;
            var newStartStr = (document.getElementById("f-ovr-start") || {}).value || baseSlot.jamMulai;
            var newDur = parseInt((document.getElementById("f-ovr-dur") || {}).value, 10) || 60;
            var newTutors = Array.from(document.querySelectorAll(".f-ovr-tutor-chk:checked")).map(function(el) { return el.value; });

            var res = this.findRescheduleConflicts(baseSlot, origDateISO, existingOverrideId, newDay, newRoom, newStartStr, newDur, newTutors);
            var dateEl = document.getElementById("f-ovr-date-preview");
            if (dateEl) {
                dateEl.textContent = "📅 Tanggal Tujuan: " + newDay + ", " + window.tsApp.formatTanggalIndo(res.newDateISO) + " (" + res.calc.note + ")";
            }

            var box = document.getElementById("f-ovr-conflict-box");
            if (!box) return;
            var esc = window.tsApp.escapeHtml;
            if (res.conflicts.length > 0) {
                box.style.background = "var(--ts-coral-soft)";
                box.style.borderColor = "var(--ts-coral)";
                box.style.color = "#962319";
                box.innerHTML = '<strong>⚠️ Peringatan Tabrakan Jadwal Terdeteksi:</strong><ul style="margin:5px 0 0; padding-left:18px;">' +
                    res.conflicts.map(function(c) { return '<li>' + esc(c) + '</li>'; }).join("") + '</ul>';
            } else {
                box.style.background = "var(--ts-teal-soft)";
                box.style.borderColor = "var(--ts-teal)";
                box.style.color = "#0E5A45";
                box.innerHTML = "✅ <b>Jadwal Aman:</b> Ruangan, pengajar, dan siswa tidak bertabrakan pada " + esc(newDay) + ", " + window.tsApp.formatTanggalIndo(res.newDateISO) + " pukul " + esc(newStartStr) + ".";
            }
        },

        // === MODAL "RENCANAKAN ULANG" (KHUSUS MANAGER, ADMIN, & FULL TIMER) ===
        openRescheduleModal: function(baseScheduleId, origDateISO, existingOverrideId) {
            if (!canManageAcademic()) {
                window.tsApp.toast("Hanya Manager, Admin, & Full Timer yang dapat merencanakan ulang kelas.", "error");
                return;
            }
            var baseSlot = (window.tsDB.get("schedules") || []).find(function(s) { return s.id === baseScheduleId; });
            if (!baseSlot) return;

            var overrides = window.tsDB.get("scheduleOverrides") || [];
            var existingOv = existingOverrideId ? overrides.find(function(o) { return o.id === existingOverrideId; }) : null;
            var esc = window.tsApp.escapeHtml;
            var staffList = window.tsDB.getAllAssignableStaff();
            var cfg = window.tsDB.get("config") || {};
            var rooms = (Array.isArray(cfg.rooms) && cfg.rooms.length > 0) ? cfg.rooms : window.tsDB.DEFAULT_ROOMS;

            var useOrigDate = existingOv ? existingOv.origDate : (origDateISO || window.tsApp.getTodayISO());
            var selNewDay = existingOv ? existingOv.newDay : baseSlot.hari;
            var selNewTime = existingOv ? existingOv.newJamMulai : baseSlot.jamMulai;
            var selNewDur = existingOv ? (Number(existingOv.newDurasiMenit) || 60) : (Number(baseSlot.durasiMenit) || 60);
            var selNewRoom = existingOv ? existingOv.newRuangan : baseSlot.ruangan;
            var selNewTutors = existingOv ? (existingOv.newTutorUsernames || []) : (baseSlot.tutorUsernames || []);

            var liveCheckCall = "window.tsSiswaMutasi.checkRescheduleConflictLive('" + esc(baseSlot.id) + "', '" + esc(useOrigDate) + "', '" + esc(existingOverrideId || '') + "')";

            var dayOpts = window.tsDB.DAYS_ORDER.map(function(d) {
                return '<option value="' + d + '"' + (d === selNewDay ? " selected" : "") + '>' + d + '</option>';
            }).join("");
            var roomOpts = rooms.map(function(rm) {
                return '<option value="' + esc(rm) + '"' + (rm === selNewRoom ? " selected" : "") + '>' + esc(rm) + '</option>';
            }).join("");
            var staffChecks = staffList.map(function(s) {
                var chk = selNewTutors.indexOf(s.username) !== -1 ? " checked" : "";
                var rTag = s.role === "manager" ? "Manager" : (s.role === "fulltimer" ? "Full Timer" : (s.role === "admin" ? "Admin" : "Tutor"));
                return '<label class="tutor-checkbox-pill"><input type="checkbox" class="f-ovr-tutor-chk" value="' + esc(s.username) + '"' + chk + ' onchange="' + liveCheckCall + '"><span>' + esc(s.nama) + ' <small style="color:var(--ts-muted);">(' + rTag + ')</small></span></label>';
            }).join("");

            var html =
                '<form onsubmit="window.tsSiswaMutasi.saveRescheduleOverride(event, \'' + esc(baseSlot.id) + '\', \'' + esc(useOrigDate) + '\', \'' + esc(existingOverrideId || '') + '\')">' +
                    '<div style="background:#F5F3FF; border:1px solid #C4B5FD; border-radius:12px; padding:11px 13px; margin-bottom:12px; font-size:12.5px; color:#4C1D95;">' +
                        '<div><strong>🔄 Berlaku 1 Kali (Tidak Mengubah Jadwal Mingguan Permanen)</strong></div>' +
                        '<div style="margin-top:2px;">Sesi Asli: <b>' + esc(window.tsDB.getScheduleLabel(baseSlot)) + '</b> • ' + esc(baseSlot.hari) + ', ' + window.tsApp.formatTanggalIndo(useOrigDate) + ' (' + esc(baseSlot.jamMulai) + ')</div>' +
                    '</div>' +

                    '<div class="portal-form-grid">' +
                        '<div class="ts-form-group"><label class="ts-label">Pindah ke Hari *</label><select id="f-ovr-day" class="ts-select" required onchange="' + liveCheckCall + '">' + dayOpts + '</select></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Ruangan *</label><select id="f-ovr-room" class="ts-select" required onchange="' + liveCheckCall + '">' + roomOpts + '</select></div>' +
                        '<div class="ts-form-group full-span" style="margin-top:-6px;"><div id="f-ovr-date-preview" class="ts-badge ts-badge-blue">📅 Mengecek tanggal...</div></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Jam Mulai *</label><select id="f-ovr-start" class="ts-select" required onchange="' + liveCheckCall + '">' + build15MinTimeOptions(selNewTime) + '</select></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Durasi *</label>' +
                            '<select id="f-ovr-dur" class="ts-select" onchange="' + liveCheckCall + '">' +
                                '<option value="45"' + (selNewDur === 45 ? " selected" : "") + '>45 Menit</option>' +
                                '<option value="60"' + (selNewDur === 60 ? " selected" : "") + '>1 Jam (60 Menit)</option>' +
                                '<option value="75"' + (selNewDur === 75 ? " selected" : "") + '>1 Jam 15 Menit</option>' +
                                '<option value="90"' + (selNewDur === 90 ? " selected" : "") + '>1,5 Jam (90 Menit)</option>' +
                                '<option value="120"' + (selNewDur === 120 ? " selected" : "") + '>2 Jam (120 Menit)</option>' +
                            '</select>' +
                        '</div>' +
                        '<div class="ts-form-group full-span"><label class="ts-label">Pengajar Pengganti / Bertugas *</label><div class="tutor-checkbox-grid">' + staffChecks + '</div></div>' +
                        '<div class="ts-form-group full-span"><div id="f-ovr-conflict-box" style="padding:10px 12px; border-radius:10px; border:1.5px solid var(--ts-border); font-size:12px;"></div></div>' +
                        '<div class="ts-form-group full-span"><label class="ts-label">Alasan / Catatan (Opsional)</label><input type="text" id="f-ovr-reason" class="ts-input" value="' + esc(existingOv ? (existingOv.reason || '') : '') + '" placeholder="Misal: Tutor berhalangan / penyesuaian ujian siswa"></div>' +
                    '</div>' +
                    '<div style="display:flex; justify-content:flex-end; gap:8px; margin-top:10px;">' +
                        '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsApp.closeModal(\'modal-ts-dynamic\')">Batal</button>' +
                        '<button type="submit" class="ts-btn ts-btn-primary ts-btn-sm">💾 Simpan Rencana Ulang (1x)</button>' +
                    '</div>' +
                '</form>';

            window.tsApp.openDynamicModal("🔄 Rencanakan Ulang Sesi (Berlaku 1x)", html, 630);
            this.checkRescheduleConflictLive(baseSlot.id, useOrigDate, existingOverrideId || "");
        },

        saveRescheduleOverride: function(e, baseScheduleId, origDateISO, existingOverrideId) {
            e.preventDefault();
            if (!canManageAcademic()) return;
            var baseSlot = (window.tsDB.get("schedules") || []).find(function(s) { return s.id === baseScheduleId; });
            if (!baseSlot) return;

            var newTutors = Array.from(document.querySelectorAll(".f-ovr-tutor-chk:checked")).map(function(el) { return el.value; });
            if (newTutors.length === 0) { window.tsApp.toast("Pilih minimal 1 pengajar.", "error"); return; }

            var newDay = document.getElementById("f-ovr-day").value;
            var newRoom = document.getElementById("f-ovr-room").value;
            var newStartStr = document.getElementById("f-ovr-start").value;
            var newDur = parseInt(document.getElementById("f-ovr-dur").value, 10) || 60;
            var reason = document.getElementById("f-ovr-reason").value.trim();

            var res = this.findRescheduleConflicts(baseSlot, origDateISO, existingOverrideId, newDay, newRoom, newStartStr, newDur, newTutors);
            if (res.conflicts.length > 0) {
                window.tsApp.dialog("alert", "⚠️ Tidak Dapat Menyimpan — Ada Tabrakan Jadwal", res.conflicts.join("\n\n") + "\n\nSilakan pilih hari, jam, ruangan, atau pengajar lain yang kosong.", "");
                return;
            }

            var overrides = window.tsDB.get("scheduleOverrides") || [];
            var me = window.tsAuth.getUser();
            var payload = {
                id: existingOverrideId || ("ovr_" + Date.now()),
                overrideType: "reschedule",
                scheduleId: baseScheduleId,
                origDate: origDateISO,
                origDay: window.tsDB.getDayNameFromISO(origDateISO),
                origTutorUsernames: (baseSlot.tutorUsernames || []).slice(),
                newDate: res.newDateISO,
                newDay: newDay,
                newJamMulai: newStartStr,
                newDurasiMenit: newDur,
                newRuangan: newRoom,
                newTutorUsernames: newTutors,
                reason: reason,
                createdBy: me ? me.nama : "Admin",
                createdAt: new Date().toISOString()
            };

            if (existingOverrideId) {
                var idx = overrides.findIndex(function(o) { return o.id === existingOverrideId; });
                if (idx !== -1) overrides[idx] = payload;
            } else {
                overrides = overrides.filter(function(o) { return !(o.scheduleId === baseScheduleId && o.origDate === origDateISO); });
                overrides.push(payload);
            }

            window.tsDB.set("scheduleOverrides", overrides);
            window.tsApp.closeModal("modal-ts-dynamic");
            window.tsApp.toast("Rencana ulang tersimpan untuk " + newDay + ", " + window.tsApp.formatTanggalIndo(res.newDateISO) + "!", "success");
            rerender();
        },

        deleteRescheduleOverride: function(overrideId) {
            if (!canManageAcademic()) return;
            window.tsApp.dialog("confirm", "Batalkan Rencana Ulang", "Kembalikan sesi ini ke jadwal & pengajar asalnya?", "", function(ok) {
                if (!ok) return;
                window.tsDB.set("scheduleOverrides", (window.tsDB.get("scheduleOverrides") || []).filter(function(o) { return o.id !== overrideId; }));
                window.tsApp.closeModal("modal-ts-dynamic");
                window.tsApp.toast("Sesi dikembalikan ke jadwal asal.", "");
                rerender();
            });
        },

        // Fokus ke program terpilih sekaligus menggulir layar naik ke kalender
        focusProgramOnCalendar: function(programId) {
            this.hideSesiPopup();
            this.setCalendarFilter("ALL", programId, "ALL", "ALL");
            setTimeout(function() {
                var target = document.getElementById("ts-jadwal-calendar-top");
                if (target) {
                    target.scrollIntoView({ behavior: "smooth", block: "start" });
                } else {
                    window.scrollTo({ top: 0, behavior: "smooth" });
                }
            }, 40);
        },

        // === POP-UP HOVER 1 DETIK DETAIL SISWA PADA BADGE SESI ===
        startSesiHover: function(slotId, anchorEl) {
            clearTimeout(_sesiHoverTimer);
            clearTimeout(_sesiHideTimer);
            var self = this;
            _sesiHoverTimer = setTimeout(function() {
                self.showSesiPopup(slotId, anchorEl);
            }, 1000);
        },

        cancelSesiHover: function() {
            clearTimeout(_sesiHoverTimer);
            var self = this;
            _sesiHideTimer = setTimeout(function() {
                self.hideSesiPopup();
            }, 220);
        },

        keepSesiPopupOpen: function() {
            clearTimeout(_sesiHideTimer);
        },

        hideSesiPopup: function() {
            clearTimeout(_sesiHoverTimer);
            clearTimeout(_sesiHideTimer);
            var pop = document.getElementById("ts-sesi-hover-popup");
            if (pop) pop.style.display = "none";
        },

        showSesiPopup: function(slotId, anchorEl) {
            if (!anchorEl || !document.body.contains(anchorEl)) return;
            var slot = (window.tsDB.get("schedules") || []).find(function(s) { return s.id === slotId; });
            if (!slot) return;

            var pop = document.getElementById("ts-sesi-hover-popup");
            if (!pop) {
                pop = document.createElement("div");
                pop.id = "ts-sesi-hover-popup";
                pop.className = "sesi-hover-popup";
                pop.onmouseenter = function() { window.tsSiswaMutasi.keepSesiPopupOpen(); };
                pop.onmouseleave = function() { window.tsSiswaMutasi.cancelSesiHover(); };
                document.body.appendChild(pop);
            }

            var esc = window.tsApp.escapeHtml;
            var progsMap = getProgramsMap();
            var staffNameMap = window.tsDB.getStaffNameMap();
            var prog = progsMap[slot.programId];
            var q = window.tsDB.getSessionQuota(slot);
            var sesiStudents = window.tsDB.getSessionStudents(slot);
            var pengajarNames = formatStaffNames(window.tsDB.getSlotTutors(slot), staffNameMap);

            var studentListHtml = sesiStudents.length > 0
                ? '<ul class="sesi-hover-student-list">' +
                    sesiStudents.map(function(st, i) {
                        return '<li><span>' + (i + 1) + '. ' + esc(st.nama) + '</span><small style="color:var(--ts-muted); font-weight:600;">' + esc(st.ortuNama || "-") + '</small></li>';
                    }).join("") +
                  '</ul>'
                : '<div style="margin-top:8px; padding:10px; border-radius:8px; background:var(--ts-bg); color:var(--ts-muted); text-align:center;">Belum ada siswa terdaftar di sesi ini.</div>';

            pop.innerHTML =
                '<div class="sesi-hover-head">' +
                    '<div style="font-weight:800; font-size:13px;">' + esc((prog ? prog.nama : "Program") + " • " + (slot.jenisKelas || "Reguler")) + '</div>' +
                    '<span class="ts-badge ' + (q.isFull ? "ts-badge-red" : "ts-badge-green") + '" style="font-size:10.5px;">' + q.filled + '/' + q.max + (q.isFull ? ' FULL' : '') + '</span>' +
                '</div>' +
                '<div class="sesi-hover-body">' +
                    '<div style="display:flex; flex-direction:column; gap:3px; padding-bottom:8px; border-bottom:1px dashed var(--ts-border);">' +
                        '<div>🗓️ <b>' + esc(slot.hari) + '</b>, ' + esc(slot.jamMulai) + '–' + window.tsDB.getSlotEndTime(slot) + ' (' + window.tsDB.formatDurasiLabel(slot.durasiMenit) + ')</div>' +
                        '<div>🏠 Ruangan: <b>' + esc(slot.ruangan || "-") + '</b></div>' +
                        '<div>👩‍🏫 Pengajar: <b>' + esc(pengajarNames) + '</b></div>' +
                    '</div>' +
                    '<div style="font-weight:800; color:var(--ts-brown); margin-top:8px;">👨‍🎓 Daftar Siswa (' + sesiStudents.length + ' Orang):</div>' +
                    studentListHtml +
                    '<div style="display:flex; justify-content:space-between; align-items:center; gap:6px; margin-top:9px; padding-top:8px; border-top:1px dashed var(--ts-border);">' +
                        '<button type="button" class="ts-btn ts-btn-gold ts-btn-xs" onclick="event.stopPropagation(); window.tsSiswaMutasi.copySessionSchedule(\'' + esc(slot.id) + '\', \'\', \'\')">📋 Salin Jadwal</button>' +
                        '<span style="font-size:10px; color:var(--ts-muted);">Klik label sesi untuk edit</span>' +
                    '</div>' +
                '</div>';

            pop.style.display = "block";
            var rect = anchorEl.getBoundingClientRect();
            var popW = pop.offsetWidth || 310;
            var popH = pop.offsetHeight || 220;

            var left = rect.left;
            if (left + popW > window.innerWidth - 12) left = window.innerWidth - popW - 12;
            if (left < 12) left = 12;

            var top = rect.bottom + 8;
            if (top + popH > window.innerHeight - 12) {
                top = Math.max(12, rect.top - popH - 8);
            }

            pop.style.left = Math.round(left) + "px";
            pop.style.top = Math.round(top) + "px";
        },

        // =================================================================
        // A. DATA SISWA (SINKRON PROGRAM, JENIS KELAS, & SESI JADWAL)
        // =================================================================
        syncKhususBoxVisual: function() {
            var chk = document.getElementById("f-std-khusus");
            var box = document.getElementById("f-std-khusus-box");
            if (!chk || !box) return;
            box.style.background = chk.checked ? "#F5F3FF" : "var(--ts-cream)";
            box.style.borderColor = chk.checked ? "#7C3AED" : "var(--ts-border)";
        },

        updateSiswaTarifPreview: function() {
            var box = document.getElementById("f-std-tarif-preview");
            if (!box || !window.tsDB || typeof window.tsDB.getTarifInfoFromBrosur !== "function") return;
            var progId = (document.getElementById("f-std-program") || {}).value || "";
            var jenjang = (document.getElementById("f-std-jenjang") || {}).value || "";
            var jenis = (document.getElementById("f-std-jenis") || {}).value || "Reguler";
            var info = window.tsDB.getTarifInfoFromBrosur(progId, jenjang, jenis);
            var esc = window.tsApp.escapeHtml;
            var rp = window.tsApp.formatRupiah;
            box.innerHTML =
                '<span class="ts-badge ' + (info.isMatrixMatch ? "ts-badge-green" : "ts-badge-blue") + '" style="font-size:12px;">' +
                    '💰 Tarif SPP Otomatis: <b>' + rp(info.amount) + '</b>' +
                '</span>' +
                '<span class="ts-text-muted" style="font-size:11px;"> (' + esc(info.sourceLabel) + ' • otomatis sinkron ke Keuangan &amp; SPP)</span>';
        },

        onSiswaJenisChange: function(studentId) {
            var jenisEl = document.getElementById("f-std-jenis");
            var chk = document.getElementById("f-std-khusus");
            if (jenisEl && chk && jenisEl.value === "Intensif" && !chk.checked) {
                chk.checked = true;
                this.syncKhususBoxVisual();
                window.tsApp.toast("⭐ Kelas Intensif otomatis diarahkan ke Bimbel Khusus (12x Pertemuan).", "");
            }
            this.refreshSiswaSesiChecklist(studentId);
            this.updateSiswaTarifPreview();
        },

        toggleStudentKhususRoom: function(studentId) {
            if (!canEditSiswa()) {
                window.tsApp.toast("🔒 Pindah kategori siswa khusus Manager & Admin.", "error");
                return;
            }
            var students = window.tsDB.get("students") || [];
            var st = students.find(function(x) { return x.id === studentId; });
            if (!st) return;
            var nextKhusus = !Boolean(st.isBimbelKhusus);
            st.isBimbelKhusus = nextKhusus;
            window.tsDB.set("students", students);
            window.tsDB.logAudit("Pindah Kategori Siswa", st.nama + " dipindahkan ke " + (nextKhusus ? "Bimbel Khusus (12x)" : "Bimbel Reguler"));
            window.tsApp.toast(st.nama + " dipindahkan ke " + (nextKhusus ? "⭐ Bimbel Khusus!" : "🏫 Bimbel Reguler!"), "success");
            window.tsApp.updateAlertBadge();
            rerender();
        },

        openFormSiswa: function(studentId, forceKhusus) {
            if (studentId && !canEditSiswa()) {
                window.tsApp.toast("🔒 Mengedit data siswa yang sudah ada khusus Manager & Admin.", "error");
                return;
            }
            if (!studentId && !canAddSiswa()) {
                window.tsApp.toast("🔒 Penambahan siswa khusus Manager, Admin, & Full Timer.", "error");
                return;
            }
            var students = window.tsDB.get("students") || [];
            var s = studentId ? students.find(function(x) { return x.id === studentId; }) : null;
            var programs = window.tsDB.get("programs") || [];
            var schedules = window.tsDB.get("schedules") || [];
            var esc = window.tsApp.escapeHtml;

            var isKhususDefault = s
                ? Boolean(s.isBimbelKhusus)
                : (typeof forceKhusus === "boolean" ? forceKhusus : (_siswaRoomTab === "khusus"));

            var selProg = s ? s.programId : (programs[0] ? programs[0].id : "");
            var selJenis = s ? (s.jenisKelas || "Reguler") : (isKhususDefault ? "Intensif" : "Reguler");

            var progOpts = programs.map(function(p) {
                return '<option value="' + esc(p.id) + '"' + (p.id === selProg ? " selected" : "") + '>' + esc(p.nama) + ' (' + esc(p.jenjang) + ')</option>';
            }).join("");

            var jenisOpts = window.tsDB.CLASS_TYPES.map(function(jt) {
                return '<option value="' + jt + '"' + (jt === selJenis ? " selected" : "") + '>' + jt + '</option>';
            }).join("");

            var selJenjang = s ? (s.jenjang || "") : "";
            var jenjangSiswaList = [
                { val: "Kelas 1 SD",  lbl: "Kelas 1 SD" },
                { val: "Kelas 2 SD",  lbl: "Kelas 2 SD" },
                { val: "Kelas 3 SD",  lbl: "Kelas 3 SD" },
                { val: "Kelas 4 SD",  lbl: "Kelas 4 SD" },
                { val: "Kelas 5 SD",  lbl: "Kelas 5 SD" },
                { val: "Kelas 6 SD",  lbl: "Kelas 6 SD" },
                { val: "Kelas 7 SMP", lbl: "Kelas 7 SMP (1 SMP)" },
                { val: "Kelas 8 SMP", lbl: "Kelas 8 SMP (2 SMP)" },
                { val: "Kelas 9 SMP", lbl: "Kelas 9 SMP (3 SMP)" },
                { val: "Kelas 10 SMA", lbl: "Kelas 10 SMA" },
                { val: "Kelas 11 SMA", lbl: "Kelas 11 SMA" },
                { val: "Kelas 12 SMA", lbl: "Kelas 12 SMA" },
                { val: "TK A", lbl: "TK A" },
                { val: "TK B", lbl: "TK B" },
                { val: "Umum", lbl: "Umum / Dewasa" }
            ];
            var jenjangOpts = '<option value="">-- Pilih Jenjang Kelas (Opsional) --</option>' + jenjangSiswaList.map(function(j) {
                return '<option value="' + esc(j.val) + '"' + (j.val === selJenjang ? " selected" : "") + '>' + esc(j.lbl) + '</option>';
            }).join("");

            var canEditSpecialNote = window.tsAuth.hasRole(["manager", "admin"]);
            var html =
                '<form onsubmit="window.tsSiswaMutasi.saveSiswa(event, \'' + esc(s ? s.id : '') + '\')">' +
                    '<div id="f-std-khusus-box" style="background:' + (isKhususDefault ? '#F5F3FF' : 'var(--ts-cream)') + '; border:1.5px solid ' + (isKhususDefault ? '#7C3AED' : 'var(--ts-border)') + '; border-radius:12px; padding:10px 13px; margin-bottom:12px;">' +
                        '<label style="display:flex; align-items:flex-start; gap:10px; cursor:pointer;">' +
                            '<input type="checkbox" id="f-std-khusus" ' + (isKhususDefault ? 'checked' : '') + ' onchange="window.tsSiswaMutasi.syncKhususBoxVisual()" style="width:19px; height:19px; margin-top:2px; accent-color:#7C3AED; cursor:pointer;">' +
                            '<div>' +
                                '<div style="font-size:13.5px; font-weight:800; color:var(--ts-brown-dark);">⭐ Bimbel Khusus (Sistem 12x Pertemuan)</div>' +
                                '<div class="ts-text-muted" style="font-size:11.5px;">Biarkan tidak tercentang untuk <b>Bimbel Reguler</b>. Siswa kelas <b>Intensif</b> otomatis tercentang masuk ruang Bimbel Khusus (12x pertemuan &amp; pengingat SPP di ke-11).</div>' +
                            '</div>' +
                        '</label>' +
                    '</div>' +
                    '<div class="portal-form-grid">' +
                        '<div class="ts-form-group"><label class="ts-label">Nama Lengkap Siswa *</label><input type="text" id="f-std-nama" class="ts-input" value="' + esc(s ? s.nama : '') + '" required></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Sekolah Siswa</label><input type="text" id="f-std-sekolah" class="ts-input" value="' + esc(s ? (s.sekolah || '') : '') + '" placeholder="Contoh: SDN 004 Batu Aji / SMPN 11"></div>' +
                        '<div class="ts-form-group full-span"><label class="ts-label">Alamat Rumah</label><input type="text" id="f-std-alamat" class="ts-input" value="' + esc(s ? (s.alamat || '') : '') + '" placeholder="Contoh: Perum Pemda II Blok B No. 12, Batu Aji"></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Nama Orang Tua / Wali *</label><input type="text" id="f-std-ortu" class="ts-input" value="' + esc(s ? s.ortuNama : '') + '" required></div>' +
                        '<div class="ts-form-group"><label class="ts-label">No. WhatsApp Orang Tua *</label><input type="tel" id="f-std-wa" class="ts-input" value="' + esc(s ? s.ortuWa : '') + '" required></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Program Belajar *</label><select id="f-std-program" class="ts-select" required onchange="window.tsSiswaMutasi.refreshSiswaSesiChecklist(\'' + esc(s ? s.id : '') + '\'); window.tsSiswaMutasi.updateSiswaTarifPreview();">' + progOpts + '</select></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Jenjang / Kelas Siswa (1 SD – 3 SMP)</label><select id="f-std-jenjang" class="ts-select" onchange="window.tsSiswaMutasi.updateSiswaTarifPreview()">' + jenjangOpts + '</select><div class="ts-text-muted" style="font-size:10.5px; margin-top:2px;">Memengaruhi tarif SPP otomatis sesuai daftar harga di Brosur.</div></div>' +
                        '<div class="ts-form-group full-span"><label class="ts-label">Jenis Kelas (Reguler / Privat / Intensif) *</label><select id="f-std-jenis" class="ts-select" required onchange="window.tsSiswaMutasi.onSiswaJenisChange(\'' + esc(s ? s.id : '') + '\')">' + jenisOpts + '</select></div>' +
                        '<div id="f-std-tarif-preview" class="ts-form-group full-span" style="margin-top:-6px; display:flex; align-items:center; gap:6px; flex-wrap:wrap;"></div>' +
                        '<div class="ts-form-group full-span">' +
                            '<label class="ts-label">Pilih Sesi Jadwal yang Diikuti (Sinkron ke Kalender)</label>' +
                            '<div id="f-std-sesi-box" class="tutor-checkbox-grid" style="max-height:150px; overflow-y:auto;"></div>' +
                        '</div>' +
                        '<div class="ts-form-group full-span">' +
                            '<label class="ts-label">📌 Catatan Khusus Siswa (Tampil di Data Siswa Akun Tutor)</label>' +
                            '<textarea id="f-std-catatan-khusus" class="ts-textarea" rows="2" placeholder="Contoh: Alergi, gaya belajar khusus, atau pesan dari orang tua untuk tutor..." ' + (canEditSpecialNote ? '' : 'readonly style="background:#f5f0ea;"') + '>' + esc(s ? (s.catatanKhusus || '') : '') + '</textarea>' +
                            (!canEditSpecialNote ? '<div class="ts-text-muted" style="font-size:11px; margin-top:2px;">🔒 Catatan Khusus hanya dapat diisi/diubah oleh Manager atau Admin.</div>' : '') +
                        '</div>' +
                        '<div class="ts-form-group"><label class="ts-label">Tanggal Masuk *</label><input type="date" id="f-std-masuk" class="ts-input" value="' + esc(s ? s.tglMasuk : window.tsApp.getTodayISO()) + '" required></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Tanggal Keluar</label><input type="date" id="f-std-keluar" class="ts-input" value="' + esc(s ? (s.tglKeluar || '') : '') + '"></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Status</label><select id="f-std-status" class="ts-select" onchange="document.getElementById(\'f-std-cuti-box\').style.display = this.value === \'Cuti\' ? \'grid\' : \'none\';"><option value="Aktif"' + (!s || s.status === "Aktif" ? " selected" : "") + '>Aktif</option><option value="Cuti"' + (s && s.status === "Cuti" ? " selected" : "") + '>Cuti (Libur Sementara)</option><option value="Keluar"' + (s && s.status === "Keluar" ? " selected" : "") + '>Keluar / Mutasi</option></select></div>' +
                        '<div id="f-std-cuti-box" class="full-span" style="display:' + (s && s.status === "Cuti" ? "grid" : "none") + '; grid-template-columns:1fr 1fr; gap:12px; background:#FFF7EA; padding:12px 14px; border-radius:10px; border:1px dashed #F9CEA0; margin-bottom:6px;">' +
                            '<div class="ts-form-group" style="margin:0;"><label class="ts-label">Mulai Cuti (Bulan)</label><input type="month" id="f-std-cuti-start" class="ts-input" value="' + esc(s ? (s.cutiStart || '') : '') + '"></div>' +
                            '<div class="ts-form-group" style="margin:0;"><label class="ts-label">Selesai Cuti (Bulan)</label><input type="month" id="f-std-cuti-end" class="ts-input" value="' + esc(s ? (s.cutiEnd || '') : '') + '"></div>' +
                        '</div>' +
                        '<div class="ts-form-group"><label class="ts-label">Catatan Mutasi / Cuti</label><input type="text" id="f-std-catatan" class="ts-input" value="' + esc(s ? (s.catatanMutasi || '') : '') + '"></div>' +
                        '</div>' +
                    '<div style="display:flex; justify-content:flex-end; gap:8px; margin-top:10px;">' +
                        '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsApp.closeModal(\'modal-ts-dynamic\')">Batal</button>' +
                        '<button type="submit" class="ts-btn ts-btn-primary ts-btn-sm">💾 Simpan Data Siswa</button>' +
                    '</div>' +
                '</form>';
            window.tsApp.openDynamicModal(s ? "✏️ Edit Data Siswa" : "➕ Tambah Siswa Baru", html, 640);
            this.refreshSiswaSesiChecklist(s ? s.id : "");
            this.updateSiswaTarifPreview();
        },

        refreshSiswaSesiChecklist: function(studentId) {
            var box = document.getElementById("f-std-sesi-box");
            if (!box) return;
            var progId = document.getElementById("f-std-program") ? document.getElementById("f-std-program").value : "";
            var jenis = document.getElementById("f-std-jenis") ? document.getElementById("f-std-jenis").value : "";
            var esc = window.tsApp.escapeHtml;

            var schedules = (window.tsDB.get("schedules") || []).filter(function(sch) {
                return (!progId || sch.programId === progId);
            });
            schedules.sort(function(a, b) {
                var mA = (a.jenisKelas === jenis ? 0 : 1), mB = (b.jenisKelas === jenis ? 0 : 1);
                if (mA !== mB) return mA - mB;
                var dDiff = window.tsDB.DAYS_ORDER.indexOf(a.hari) - window.tsDB.DAYS_ORDER.indexOf(b.hari);
                return dDiff !== 0 ? dDiff : (window.tsDB.timeToMinutes(a.jamMulai) - window.tsDB.timeToMinutes(b.jamMulai));
            });

            if (schedules.length === 0) {
                box.innerHTML = '<span class="ts-text-muted" style="font-size:12px;">Belum ada sesi untuk program ini. Bisa ditambahkan nanti di tab Jadwal &amp; Kuota.</span>';
                return;
            }

            box.innerHTML = schedules.map(function(sch) {
                var ids = Array.isArray(sch.studentIds) ? sch.studentIds : [];
                var isChecked = studentId && ids.indexOf(studentId) !== -1;
                var q = window.tsDB.getSessionQuota(sch);
                var isDisabled = (!isChecked && q.isFull);
                return '<label class="tutor-checkbox-pill" style="' + (isDisabled ? "opacity:0.55;" : "") + '">' +
                    '<input type="checkbox" class="f-std-sesi-chk" value="' + esc(sch.id) + '"' + (isChecked ? " checked" : "") + (isDisabled ? " disabled" : "") + '>' +
                    '<span style="font-size:11.5px;"><b>' + esc(sch.hari.slice(0, 3)) + ' ' + esc(sch.jamMulai) + '</b> • ' + esc(sch.jenisKelas) + ' (' + esc(sch.ruangan) + ') [' + q.filled + '/' + q.max + ']</span>' +
                '</label>';
            }).join("");
        },

        saveSiswa: function(e, existingId) {
            e.preventDefault();
            if (existingId && !canEditSiswa()) return;
            if (!existingId && !canAddSiswa()) return;
            var students = window.tsDB.get("students") || [];
            var statusVal = document.getElementById("f-std-status").value;
            var tglKeluar = document.getElementById("f-std-keluar").value;
            if (tglKeluar && statusVal === "Aktif") statusVal = "Keluar";

            var oldStudent = existingId ? students.find(function(x) { return x.id === existingId; }) : null;
            var newId = existingId || ("std_" + Date.now());
            var canEditSpecialNote = window.tsAuth.hasRole(["manager", "admin"]);
            var specialNoteVal = canEditSpecialNote
                ? ((document.getElementById("f-std-catatan-khusus") || {}).value || "").trim()
                : (oldStudent ? (oldStudent.catatanKhusus || "") : "");

            var payload = {
                id: newId,
                nama: document.getElementById("f-std-nama").value.trim(),
                isBimbelKhusus: Boolean((document.getElementById("f-std-khusus") || {}).checked),
                sekolah: ((document.getElementById("f-std-sekolah") || {}).value || "").trim(),
                alamat: ((document.getElementById("f-std-alamat") || {}).value || "").trim(),
                catatanKhusus: specialNoteVal,
                ortuNama: document.getElementById("f-std-ortu").value.trim(),
                ortuWa: document.getElementById("f-std-wa").value.trim(),
                programId: document.getElementById("f-std-program").value,
                jenjang: ((document.getElementById("f-std-jenjang") || {}).value || "").trim(),
                jenisKelas: document.getElementById("f-std-jenis").value,
                tglMasuk: document.getElementById("f-std-masuk").value,
                tglKeluar: tglKeluar,
                status: statusVal,
                alphaManualOffset: oldStudent ? (Number(oldStudent.alphaManualOffset) || 0) : 0,
                catatanMutasi: document.getElementById("f-std-catatan").value.trim(),
                cutiStart: document.getElementById("f-std-cuti-start") ? document.getElementById("f-std-cuti-start").value : "",
                cutiEnd: document.getElementById("f-std-cuti-end") ? document.getElementById("f-std-cuti-end").value : ""
            };

            if (existingId) {
                var idx = students.findIndex(function(x) { return x.id === existingId; });
                if (idx !== -1) students[idx] = payload;
            } else students.push(payload);
            window.tsDB.set("students", students);

            // Sinkronkan penempatan siswa ke jadwal sesi yang dicentang
            var checkedSesiIds = Array.from(document.querySelectorAll(".f-std-sesi-chk:checked")).map(function(el) { return el.value; });
            var schedules = window.tsDB.get("schedules") || [];
            schedules.forEach(function(sch) {
                if (!Array.isArray(sch.studentIds)) sch.studentIds = [];
                var pos = sch.studentIds.indexOf(newId);
                if (statusVal === "Aktif" && checkedSesiIds.indexOf(sch.id) !== -1) {
                    if (pos === -1) sch.studentIds.push(newId);
                } else {
                    if (pos !== -1) sch.studentIds.splice(pos, 1);
                }
            });
            window.tsDB.set("schedules", schedules);
            if (typeof window.tsDB.syncUnpaidSppWithBrosur === "function") {
                window.tsDB.syncUnpaidSppWithBrosur();
            }

            _siswaRoomTab = payload.isBimbelKhusus ? "khusus" : "reguler";
            window.tsApp.closeModal("modal-ts-dynamic");
            window.tsApp.toast("Data siswa tersimpan ke " + (payload.isBimbelKhusus ? "⭐ Bimbel Khusus!" : "🏫 Bimbel Reguler!"), "success");
            window.tsApp.updateAlertBadge();
            rerender();
        },

        deleteSiswa: function(studentId) {
            if (!canEditSiswa()) return;
            var students = window.tsDB.get("students") || [];
            var s = students.find(function(x) { return x.id === studentId; });
            if (!s) return;
            window.tsApp.dialog("confirm", "Hapus Data Siswa", "Yakin ingin menghapus permanen \"" + s.nama + "\"?", "", function(ok) {
                if (!ok) return;
                window.tsDB.set("students", students.filter(function(x) { return x.id !== studentId; }));
                var schedules = window.tsDB.get("schedules") || [];
                schedules.forEach(function(sch) {
                    if (Array.isArray(sch.studentIds)) sch.studentIds = sch.studentIds.filter(function(id) { return id !== studentId; });
                });
                window.tsDB.set("schedules", schedules);
                window.tsDB.logAudit("Hapus Siswa", "Data siswa \"" + s.nama + "\" dihapus permanen.");
                window.tsApp.updateAlertBadge();
                rerender();
            });
        },

        // === B. DATA TUTOR & STAF (MANAGER BISA ATUR PERAN & JAM KERJA PER HARI) ===
        toggleTutorWorkHoursBox: function(roleVal) {
            var isMonthly = (roleVal === "admin" || roleVal === "fulltimer");
            var whBox = document.getElementById("f-tut-workhours-box");
            var salBox = document.getElementById("f-tut-salary-box");
            var rateBox = document.getElementById("f-tut-honor-rates-box");
            if (whBox) whBox.style.display = isMonthly ? "block" : "none";
            if (salBox) salBox.style.display = isMonthly ? "block" : "none";
            if (rateBox) rateBox.style.display = isMonthly ? "none" : "block";
        },

        toggleWorkDayRow: function(dayName, isChecked) {
            var row = document.getElementById("f-tut-wd-row-" + dayName);
            var inpStart = document.getElementById("f-tut-wd-start-" + dayName);
            var inpEnd = document.getElementById("f-tut-wd-end-" + dayName);
            var liburTag = document.getElementById("f-tut-wd-off-" + dayName);
            if (inpStart) inpStart.disabled = !isChecked;
            if (inpEnd) inpEnd.disabled = !isChecked;
            if (row) row.style.opacity = isChecked ? "1" : "0.55";
            if (liburTag) liburTag.style.display = isChecked ? "none" : "inline-block";
        },

        copyMondayHoursToWeekdays: function() {
            var monStart = (document.getElementById("f-tut-wd-start-Senin") || {}).value || "09:00";
            var monEnd = (document.getElementById("f-tut-wd-end-Senin") || {}).value || "18:00";
            ["Senin", "Selasa", "Rabu", "Kamis", "Jumat"].forEach(function(d) {
                var chk = document.getElementById("f-tut-wd-chk-" + d);
                var st = document.getElementById("f-tut-wd-start-" + d);
                var en = document.getElementById("f-tut-wd-end-" + d);
                if (chk) chk.checked = true;
                if (st) st.value = monStart;
                if (en) en.value = monEnd;
                window.tsSiswaMutasi.toggleWorkDayRow(d, true);
            });
            window.tsApp.toast("Jam Senin (" + monStart + "–" + monEnd + ") diterapkan ke Senin–Jumat! Atur Sabtu terpisah jika berbeda.", "success");
        },

        openFormTutor: function(tutorOrUsername) {
            if (!canEditTutor()) { window.tsApp.toast("Hanya Manager & Admin yang dapat mengelola data tutor.", "error"); return; }
            var isMgr = window.tsAuth.hasRole("manager");
            var tutors = window.tsDB.get("tutors") || [];
            var users = window.tsDB.get("users") || {};
            var esc = window.tsApp.escapeHtml;

            var t = null;
            var uObj = null;
            if (tutorOrUsername) {
                t = tutors.find(function(x) { return x.id === tutorOrUsername || x.username === tutorOrUsername; }) || null;
                var uKey = t ? t.username : tutorOrUsername;
                uObj = users[uKey] || null;
            }
            var isEdit = Boolean(t || uObj);
            var curUserKey = (t && t.username) || (uObj && uObj.username) || "";
            var curRole = (uObj && uObj.role) ? uObj.role : "tutor";
            var curNama = (t && t.nama) || (uObj && uObj.nama) || "";
            var curNick = (uObj && uObj.nickname) || (t && t.nickname) || "";
            var curGender = (uObj && uObj.gender) || (t && t.gender) || (/^(?:mr\.?|tc\.?|pak|bapak)\s+/i.test(curNama) ? "L" : "P");
            var curSpes = (t && t.spesialisasi) || (curRole === "admin" ? "Administrasi & Pengajar" : (curRole === "fulltimer" ? "Full Timer & Pengajar" : ""));
            var curWa = (t && t.phone) || (uObj && uObj.phone) || "";
            var curMulai = (t && t.tglMulai) || window.tsApp.getTodayISO();
            var curOff = (t && t.tglOff) || "";
            var curStatus = t ? t.status : ((uObj && uObj.active === false) ? "Off" : "Aktif");

            var curSched = window.tsDB.getUserWorkSchedule(uObj || { role: curRole });
            var rateReg = window.tsDB.getStaffHonorRate(curUserKey, "Reguler");
            var ratePriv = window.tsDB.getStaffHonorRate(curUserKey, "Privat");
            var rateInt = window.tsDB.getStaffHonorRate(curUserKey, "Intensif");

            var curMonthlySalary = (uObj && uObj.monthlySalary !== undefined)
                ? (Number(uObj.monthlySalary) || 0)
                : (curRole === "fulltimer" ? 2500000 : 2000000);
            var isCurMonthly = (curRole === "admin" || curRole === "fulltimer");

            var honorRatesHtml = isMgr
                ? '<div id="f-tut-salary-box" class="ts-form-group full-span" style="display:' + (isCurMonthly ? "block" : "none") + '; background:#FFFBF6; border:1.5px solid var(--ts-border); border-radius:12px; padding:11px 12px;">' +
                    '<div style="font-weight:800; font-size:12.5px; color:var(--ts-brown); margin-bottom:6px;">💼 Gaji Pokok per Bulan (Khusus Admin &amp; Full Timer — Tidak Dihitung per Sesi)</div>' +
                    '<input type="number" id="f-tut-monthly-salary" class="ts-input" min="0" step="50000" value="' + curMonthlySalary + '" placeholder="Contoh: 2500000">' +
                  '</div>' +
                  '<div id="f-tut-honor-rates-box" class="ts-form-group full-span" style="display:' + (isCurMonthly ? "none" : "block") + '; background:#FFFBF6; border:1.5px solid var(--ts-border); border-radius:12px; padding:11px 12px;">' +
                    '<div style="font-weight:800; font-size:12.5px; color:var(--ts-brown); margin-bottom:7px;">💸 Tarif Honor Mengajar per Sesi (Khusus Tutor)</div>' +
                    '<div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:8px;">' +
                        '<div><label class="ts-label" style="font-size:11px;">Reguler (Rp)</label><input type="number" id="f-tut-rate-reg" class="ts-input" min="0" step="5000" value="' + rateReg + '"></div>' +
                        '<div><label class="ts-label" style="font-size:11px;">Privat (Rp)</label><input type="number" id="f-tut-rate-priv" class="ts-input" min="0" step="5000" value="' + ratePriv + '"></div>' +
                        '<div><label class="ts-label" style="font-size:11px;">Intensif (Rp)</label><input type="number" id="f-tut-rate-int" class="ts-input" min="0" step="5000" value="' + rateInt + '"></div>' +
                    '</div>' +
                  '</div>'
                : '';

            var dayRowsHtml = window.tsDB.DAYS_ORDER.map(function(d) {
                var item = curSched[d] || { active: false, start: "09:00", end: "18:00" };
                var isSat = (d === "Sabtu");
                return '<div id="f-tut-wd-row-' + d + '" style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap; background:' + (isSat ? "#FFF7EA" : "#ffffff") + '; border:1px solid ' + (isSat ? "#F5B971" : "var(--ts-border)") + '; border-radius:10px; padding:7px 10px; opacity:' + (item.active ? "1" : "0.55") + ';">' +
                    '<label style="display:inline-flex; align-items:center; gap:7px; min-width:96px; font-weight:700; font-size:12.5px; color:var(--ts-brown); cursor:pointer;">' +
                        '<input type="checkbox" id="f-tut-wd-chk-' + d + '" value="' + d + '"' + (item.active ? " checked" : "") + ' style="width:16px; height:16px; accent-color:var(--ts-orange); cursor:pointer;" onchange="window.tsSiswaMutasi.toggleWorkDayRow(\'' + d + '\', this.checked)">' +
                        '<span>' + d + '</span>' +
                    '</label>' +
                    '<div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">' +
                        '<span style="font-size:11px; color:var(--ts-muted); font-weight:700;">Masuk</span>' +
                        '<input type="time" id="f-tut-wd-start-' + d + '" class="ts-input" style="width:108px; padding:4px 7px; font-size:12px;" value="' + esc(item.start) + '"' + (item.active ? '' : ' disabled') + '>' +
                        '<span style="font-size:11px; color:var(--ts-muted); font-weight:700;">Pulang</span>' +
                        '<input type="time" id="f-tut-wd-end-' + d + '" class="ts-input" style="width:108px; padding:4px 7px; font-size:12px;" value="' + esc(item.end) + '"' + (item.active ? '' : ' disabled') + '>' +
                        '<span id="f-tut-wd-off-' + d + '" class="ts-badge ts-badge-brown" style="font-size:10px; display:' + (item.active ? "none" : "inline-block") + ';">Libur</span>' +
                    '</div>' +
                '</div>';
            }).join("");

            var roleFieldHtml = isMgr
                ? '<div class="ts-form-group"><label class="ts-label">Peran (Role) *</label>' +
                    '<select id="f-tut-role" class="ts-select" onchange="window.tsSiswaMutasi.toggleTutorWorkHoursBox(this.value)">' +
                        '<option value="tutor"' + (curRole === "tutor" ? " selected" : "") + '>👩‍🏫 Tutor (Part-Time)</option>' +
                        '<option value="fulltimer"' + (curRole === "fulltimer" ? " selected" : "") + '>💼 Full Timer</option>' +
                        '<option value="admin"' + (curRole === "admin" ? " selected" : "") + '>📋 Admin</option>' +
                    '</select>' +
                  '</div>'
                : '<input type="hidden" id="f-tut-role" value="tutor">';

            var workHoursHtml = isMgr
                ? '<div id="f-tut-workhours-box" class="ts-form-group full-span" style="display:' + ((curRole === "admin" || curRole === "fulltimer") ? "block" : "none") + '; background:var(--ts-cream); border:1.5px solid var(--ts-border); border-radius:12px; padding:12px;">' +
                    '<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:8px;">' +
                        '<div>' +
                            '<div style="font-weight:800; font-size:13px; color:var(--ts-brown);">⏰ Jam Kerja Per Hari (Admin / Full Timer)</div>' +
                            '<div class="ts-text-muted" style="font-size:11px;">Centang hari masuk &amp; atur jam berbeda per hari (misal Sabtu beda jam). Otomatis sinkron ke batas Check-out.</div>' +
                        '</div>' +
                        '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsSiswaMutasi.copyMondayHoursToWeekdays()">📋 Samakan Jam Senin ➔ Sen–Jum</button>' +
                    '</div>' +
                    '<div style="display:flex; flex-direction:column; gap:6px;">' + dayRowsHtml + '</div>' +
                  '</div>'
                : '';

            var html =
                '<form onsubmit="window.tsSiswaMutasi.saveTutor(event, \'' + esc(curUserKey) + '\')">' +
                    '<div class="portal-form-grid">' +
                        '<div class="ts-form-group"><label class="ts-label">Nama Lengkap *</label><input type="text" id="f-tut-nama" class="ts-input" value="' + esc(curNama) + '" required></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Username Login *</label><input type="text" id="f-tut-user" class="ts-input" value="' + esc(curUserKey) + '" required placeholder="huruf kecil tanpa spasi">' + (isEdit ? '<div class="ts-text-muted" style="font-size:10.5px; margin-top:2px;">💡 Bisa diubah; jadwal &amp; riwayat otomatis ikut pindah.</div>' : '') + '</div>' +
                        '<div class="ts-form-group"><label class="ts-label">Nama Panggilan (Nickname) *</label><input type="text" id="f-tut-nick" class="ts-input" value="' + esc(curNick) + '" required placeholder="Misal: Alifa (tanpa Miss/Tc.)"></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Jenis Kelamin (Sapaan) *</label>' +
                            '<select id="f-tut-gender" class="ts-select" required>' +
                                '<option value="P"' + (curGender === "P" ? " selected" : "") + '>👩 Perempuan (Dipanggil: Miss)</option>' +
                                '<option value="L"' + (curGender === "L" ? " selected" : "") + '>👨 Laki-laki (Dipanggil: Tc.)</option>' +
                            '</select>' +
                        '</div>' +
                        roleFieldHtml +
                        '<div class="ts-form-group"><label class="ts-label">Spesialisasi *</label><input type="text" id="f-tut-spes" class="ts-input" value="' + esc(curSpes) + '" required></div>' +
                        '<div class="ts-form-group"><label class="ts-label">WhatsApp</label><input type="tel" id="f-tut-wa" class="ts-input" value="' + esc(curWa) + '"></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Status</label><select id="f-tut-status" class="ts-select"><option value="Aktif"' + (curStatus === "Aktif" ? " selected" : "") + '>Aktif</option><option value="Off"' + (curStatus === "Off" ? " selected" : "") + '>Off</option></select></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Tgl Mulai Mengajar *</label><input type="date" id="f-tut-mulai" class="ts-input" value="' + esc(curMulai) + '" required></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Tgl Off</label><input type="date" id="f-tut-off" class="ts-input" value="' + esc(curOff) + '"></div>' +
                        (!isEdit ? '<div class="ts-form-group full-span"><label class="ts-label">Password Awal Portal *</label><input type="text" id="f-tut-pass" class="ts-input" value="trika123" required></div>' : '') +
                        honorRatesHtml +
                        workHoursHtml +
                    '</div>' +
                    '<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-top:10px; flex-wrap:wrap;">' +
                        (isEdit ? '<button type="button" class="ts-btn ts-btn-danger ts-btn-sm" onclick="window.tsSiswaMutasi.deleteTutor(\'' + esc(curUserKey) + '\')">🗑️ Hapus Data</button>' : '<span></span>') +
                        '<div style="display:flex; gap:8px;">' +
                            '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsApp.closeModal(\'modal-ts-dynamic\')">Batal</button>' +
                            '<button type="submit" class="ts-btn ts-btn-primary ts-btn-sm">💾 Simpan &amp; Sinkronkan</button>' +
                        '</div>' +
                    '</div>' +
                '</form>';
            window.tsApp.openDynamicModal(isEdit ? "✏️ Edit Data Tutor / Staf" : "➕ Tambah Tutor / Staf Baru", html, 680);
        },

        saveTutor: function(e, existingUsername) {
            e.preventDefault();
            if (!canEditTutor()) return;
            var isMgr = window.tsAuth.hasRole("manager");
            var inputUser = document.getElementById("f-tut-user").value.trim().toLowerCase().replace(/[^a-z0-9_]/g, "");
            if (!inputUser) {
                window.tsApp.toast("Username wajib diisi (gunakan huruf kecil, angka, atau garis bawah).", "error");
                return;
            }

            // Jika sedang edit dan username diubah, pindahkan dulu semua relasi datanya
            var rawUser = inputUser;
            if (existingUsername && inputUser !== existingUsername) {
                var ren = window.tsDB.renameUsername(existingUsername, inputUser);
                if (!ren.ok) {
                    window.tsApp.toast(ren.message, "error");
                    return;
                }
                rawUser = ren.username;
            }

            var tutors = window.tsDB.get("tutors") || [];
            var users = window.tsDB.get("users") || {};
            var nama = document.getElementById("f-tut-nama").value.trim();
            var existingRole = (users[rawUser] && users[rawUser].role) ? users[rawUser].role : "tutor";
            var roleVal = isMgr && document.getElementById("f-tut-role") ? document.getElementById("f-tut-role").value : existingRole;
            var tglOff = document.getElementById("f-tut-off").value;
            var statusVal = document.getElementById("f-tut-status").value;
            if (tglOff && statusVal === "Aktif") statusVal = "Off";
            if (!existingUsername && users[rawUser]) {
                window.tsApp.toast("Username '" + rawUser + "' sudah dipakai akun lain. Edit langsung akun tersebut di daftar.", "error");
                return;
            }

            var isFullOrAdmin = (roleVal === "admin" || roleVal === "fulltimer");
            var oldU = users[rawUser] || {};
            var oldT = tutors.find(function(x) { return x.username === rawUser; }) || {};

            var workDays = Array.isArray(oldU.workDays) ? oldU.workDays : [];
            var workSchedule = oldU.workSchedule || null;
            var fallbackStart = oldU.workStart || "09:00";
            var fallbackEnd = oldU.checkoutTime || (roleVal === "fulltimer" ? "20:00" : "18:00");

            if (isMgr && isFullOrAdmin) {
                workDays = [];
                workSchedule = {};
                window.tsDB.DAYS_ORDER.forEach(function(d) {
                    var isChk = Boolean((document.getElementById("f-tut-wd-chk-" + d) || {}).checked);
                    var stVal = (document.getElementById("f-tut-wd-start-" + d) || {}).value || "09:00";
                    var enVal = (document.getElementById("f-tut-wd-end-" + d) || {}).value || fallbackEnd;
                    workSchedule[d] = { active: isChk, start: stVal, end: enVal };
                    if (isChk) {
                        workDays.push(d);
                        if (workDays.length === 1) {
                            fallbackStart = stVal;
                            fallbackEnd = enVal;
                        }
                    }
                });
                if (workDays.length === 0) {
                    window.tsApp.toast("Pilih minimal 1 hari kerja untuk Admin / Full Timer.", "error");
                    return;
                }
            }

            var honorRatesPayload = isMgr
                ? {
                    Reguler: Math.max(0, parseInt((document.getElementById("f-tut-rate-reg") || {}).value, 10) || 0),
                    Privat: Math.max(0, parseInt((document.getElementById("f-tut-rate-priv") || {}).value, 10) || 0),
                    Intensif: Math.max(0, parseInt((document.getElementById("f-tut-rate-int") || {}).value, 10) || 0)
                }
                : (oldU.honorRates || oldT.honorRates || { Reguler: 35000, Privat: 50000, Intensif: 45000 });

            var nickVal = ((document.getElementById("f-tut-nick") || {}).value || "").trim().replace(/^(?:miss|ms\.?|mr\.?|tc\.?)\s+/i, "") || nama.split(/\s+/)[0];
            var genderVal = ((document.getElementById("f-tut-gender") || {}).value || "P") === "L" ? "L" : "P";

            // 1. Sinkron ke tabel tutors
            var tIdx = tutors.findIndex(function(x) { return x.username === rawUser; });
            var tutPayload = {
                id: tIdx !== -1 ? tutors[tIdx].id : ("tut_" + Date.now()),
                username: rawUser,
                nama: nama,
                nickname: nickVal,
                gender: genderVal,
                role: roleVal,
                spesialisasi: document.getElementById("f-tut-spes").value.trim(),
                phone: document.getElementById("f-tut-wa").value.trim(),
                tglMulai: document.getElementById("f-tut-mulai").value,
                tglOff: tglOff,
                status: statusVal,
                honorRates: honorRatesPayload
            };
            if (tIdx !== -1) tutors[tIdx] = tutPayload;
            else tutors.push(tutPayload);

            // 2. Sinkron penuh ke users (Akun Tim Manager)
            var passVal = existingUsername ? (oldU.password || "trika123") : ((document.getElementById("f-tut-pass") || {}).value || "trika123");
            users[rawUser] = Object.assign({}, oldU, {
                username: rawUser,
                password: passVal,
                nama: nama,
                nickname: nickVal,
                gender: genderVal,
                role: roleVal,
                canEmergency: roleVal === "admin" ? Boolean(oldU.canEmergency) : false,
                workSchedule: isFullOrAdmin ? workSchedule : null,
                workDays: isFullOrAdmin ? workDays : [],
                workStart: isFullOrAdmin ? fallbackStart : "",
                checkoutTime: isFullOrAdmin ? fallbackEnd : "",
                monthlySalary: isFullOrAdmin ? (isMgr ? Math.max(0, parseInt((document.getElementById("f-tut-monthly-salary") || {}).value, 10) || 0) : (oldU.monthlySalary || 2000000)) : 0,
                honorRates: honorRatesPayload,
                phone: tutPayload.phone,
                active: (statusVal === "Aktif")
            });

            window.tsDB.set("tutors", tutors);
            window.tsDB.set("users", users);

            // 3. Perbarui sesi login jika yang diubah adalah akun yang sedang dipakai
            var curSession = window.tsAuth.getUser();
            var isSelfEdit = Boolean(curSession && (curSession.username === existingUsername || curSession.username === rawUser));
            if (isSelfEdit) {
                try {
                    ["sessionStorage", "localStorage"].forEach(function(stName) {
                        var raw = window[stName].getItem("trika_sentia_session_user");
                        if (!raw) return;
                        var parsed = JSON.parse(raw);
                        if (parsed && (parsed.username === existingUsername || parsed.username === rawUser)) {
                            parsed.nama = nama;
                            parsed.nickname = nickVal;
                            parsed.gender = genderVal;
                            window[stName].setItem("trika_sentia_session_user", JSON.stringify(parsed));
                        }
                    });
                } catch (errSess) {}
            }

            window.tsApp.closeModal("modal-ts-dynamic");
            var greetLabel = typeof window.tsDB.getStaffGreetingName === "function" ? window.tsDB.getStaffGreetingName(users[rawUser]) : nama;
            window.tsApp.toast("Data " + greetLabel + " (" + rawUser + ") tersimpan & tersinkron!", "success");
            if (isSelfEdit) window.tsApp.renderPortalShell();
            else rerender();
        },

        deleteTutor: function(username) {
            if (!canEditTutor()) { window.tsApp.toast("Hanya Manager & Admin yang dapat menghapus data tutor.", "error"); return; }
            var me = window.tsAuth.getUser();
            if (me && me.username === username) {
                window.tsApp.toast("Tidak bisa menghapus akun Anda sendiri.", "error");
                return;
            }
            var users = window.tsDB.get("users") || {};
            var uTarget = users[username];
            if (uTarget && uTarget.role === "manager") {
                window.tsApp.toast("Akun Manager tidak dapat dihapus dari Data Tutor.", "error");
                return;
            }

            var tutors = window.tsDB.get("tutors") || [];
            var tTarget = tutors.find(function(x) { return x.username === username; });
            var dispName = (uTarget && uTarget.nama) || (tTarget && tTarget.nama) || username;

            var schedules = window.tsDB.get("schedules") || [];
            var assigned = schedules.filter(function(s) {
                return window.tsDB.getSlotTutors(s).indexOf(username) !== -1;
            });

            var warnMsg = "Yakin ingin menghapus permanen \"" + dispName + "\" (" + username + ") dari daftar Tutor & Akun Portal?";
            if (assigned.length > 0) {
                warnMsg += "\n\n⚠️ Perhatian: " + dispName + " masih tercatat pada " + assigned.length + " sesi jadwal. Nama pengajar tersebut akan otomatis dilepas dari sesi terkait.";
            }

            window.tsApp.dialog("confirm", "🗑️ Hapus Data Tutor / Staf", warnMsg, "", function(ok) {
                if (!ok) return;
                window.tsDB.set("tutors", tutors.filter(function(x) { return x.username !== username; }));
                if (users[username]) {
                    delete users[username];
                    window.tsDB.set("users", users);
                }
                if (assigned.length > 0) {
                    schedules.forEach(function(sch) {
                        if (Array.isArray(sch.tutorUsernames)) {
                            sch.tutorUsernames = sch.tutorUsernames.filter(function(u) { return u !== username; });
                        }
                    });
                    window.tsDB.set("schedules", schedules);
                }
                window.tsDB.logAudit("Hapus Data Tutor", "Menghapus data & akun " + dispName + " (" + username + ").");
                window.tsApp.closeModal("modal-ts-dynamic");
                window.tsApp.toast("Data " + dispName + " berhasil dihapus.", "success");
                rerender();
            });
        },

        // =================================================================
        // B2. FITUR TUKAR JADWAL (PERSETUJUAN MANAGER + PENGINGAT KE TUTOR)
        // =================================================================
        openSwapScheduleModal: function(presetSlotId, presetDate) {
            var me = window.tsAuth.getUser();
            if (!me) return;
            var esc = window.tsApp.escapeHtml;
            var schedules = window.tsDB.get("schedules") || [];
            var staffList = window.tsDB.getAllAssignableStaff();
            var staffMap = window.tsDB.getStaffNameMap();
            var isMgrOrAdm = (me.role === "manager" || me.role === "admin" || me.role === "fulltimer");

            var fromSlots = isMgrOrAdm
                ? schedules.slice()
                : schedules.filter(function(s) { return window.tsDB.getSlotTutors(s).indexOf(me.username) !== -1; });

            fromSlots.sort(function(a, b) {
                var aMine = window.tsDB.getSlotTutors(a).indexOf(me.username) !== -1 ? 0 : 1;
                var bMine = window.tsDB.getSlotTutors(b).indexOf(me.username) !== -1 ? 0 : 1;
                if (aMine !== bMine) return aMine - bMine;
                var d = window.tsDB.DAYS_ORDER.indexOf(a.hari) - window.tsDB.DAYS_ORDER.indexOf(b.hari);
                return d !== 0 ? d : (window.tsDB.timeToMinutes(a.jamMulai) - window.tsDB.timeToMinutes(b.jamMulai));
            });

            if (fromSlots.length === 0) {
                window.tsApp.toast("Anda belum memiliki sesi jadwal aktif untuk ditukar.", "error");
                return;
            }

            var selFromSlot = fromSlots.find(function(s) { return s.id === presetSlotId; }) || fromSlots[0];
            var fromSlotOpts = fromSlots.map(function(s) {
                var tNames = formatStaffNames(window.tsDB.getSlotTutors(s), staffMap);
                return '<option value="' + esc(s.id) + '"' + (s.id === selFromSlot.id ? " selected" : "") + '>' +
                    esc(s.hari + " " + s.jamMulai + " • " + window.tsDB.getScheduleLabel(s) + " (" + s.ruangan + ") — " + tNames) +
                '</option>';
            }).join("");

            var partnerOpts = staffList.filter(function(st) { return st.username !== me.username; }).map(function(st) {
                var rTag = st.role === "manager" ? "Manager" : (st.role === "fulltimer" ? "Full Timer" : (st.role === "admin" ? "Admin" : "Tutor"));
                return '<option value="' + esc(st.username) + '">' + esc(st.nama) + ' (' + rTag + ')</option>';
            }).join("");

            var defDate = presetDate || window.tsDB.getWeekDateMap(window.tsApp.getTodayISO())[selFromSlot.hari] || window.tsApp.getTodayISO();
            var pendingSwaps = (window.tsDB.get("scheduleSwaps") || []).filter(function(x) { return x.status === "pending"; }).length;

            var html =
                '<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; background:#FFF7EA; border:1px solid #F9CEA0; border-radius:12px; padding:10px 12px; margin-bottom:12px; font-size:12px; color:#8A4300;">' +
                    '<div>ℹ️ Pengajuan butuh <b>persetujuan Manager</b>. Rekan pengajar tujuan otomatis mendapat <b>pengingat info</b>.</div>' +
                    '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsSiswaMutasi.openSwapHistoryModal()">📋 Riwayat' + (pendingSwaps > 0 ? ' (' + pendingSwaps + ')' : '') + '</button>' +
                '</div>' +
                '<form onsubmit="window.tsSiswaMutasi.submitSwapRequest(event)">' +
                    '<div class="portal-form-grid">' +
                        '<div class="ts-form-group"><label class="ts-label">Jenis Penukaran *</label>' +
                            '<select id="f-swp-type" class="ts-select" onchange="window.tsSiswaMutasi.refreshSwapFormUI()">' +
                                '<option value="swap">🔄 Saling Tukar Jadwal (2 Sesi)</option>' +
                                '<option value="handover">🤝 Minta Gantikan Mengajar (1 Sesi)</option>' +
                            '</select>' +
                        '</div>' +
                        '<div class="ts-form-group"><label class="ts-label">Masa Berlaku *</label>' +
                            '<select id="f-swp-mode" class="ts-select" onchange="window.tsSiswaMutasi.refreshSwapFormUI()">' +
                                '<option value="one_time">📅 Sekali Saja (1x Pertemuan)</option>' +
                                '<option value="permanent">♾️ Permanen (Jadwal Mingguan)</option>' +
                            '</select>' +
                        '</div>' +
                        '<div class="ts-form-group full-span"><label class="ts-label">1. Pilih Sesi yang Ingin Ditukar *</label><select id="f-swp-from-slot" class="ts-select" required onchange="window.tsSiswaMutasi.syncSwapDefaultDate()">' + fromSlotOpts + '</select></div>' +
                        '<div id="f-swp-date-wrap" class="ts-form-group full-span"><label class="ts-label">Tanggal Pertemuan (Untuk Tukar 1x) *</label><input type="date" id="f-swp-date" class="ts-input" value="' + esc(defDate) + '"></div>' +
                        '<div class="ts-form-group full-span"><label class="ts-label">2. Pilih Rekan Pengajar Tujuan *</label><select id="f-swp-to-user" class="ts-select" required onchange="window.tsSiswaMutasi.refreshSwapFormUI()">' + partnerOpts + '</select></div>' +
                        '<div id="f-swp-to-slot-wrap" class="ts-form-group full-span"><label class="ts-label">3. Pilih Sesi Milik Rekan yang Ditukar *</label><select id="f-swp-to-slot" class="ts-select"></select></div>' +
                        '<div class="ts-form-group full-span"><label class="ts-label">Alasan / Catatan</label><input type="text" id="f-swp-reason" class="ts-input" placeholder="Misal: Ada keperluan keluarga / bentrok kuliah"></div>' +
                    '</div>' +
                    '<div style="display:flex; justify-content:flex-end; gap:8px; margin-top:10px;">' +
                        '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsApp.closeModal(\'modal-ts-dynamic\')">Batal</button>' +
                        '<button type="submit" class="ts-btn ts-btn-primary ts-btn-sm">' + (me.role === "manager" ? "✅ Langsung Tukar Jadwal" : "📤 Ajukan ke Manager") + '</button>' +
                    '</div>' +
                '</form>';

            window.tsApp.openDynamicModal("🔄 Tukar Jadwal Mengajar", html, 580);
            this.refreshSwapFormUI();
        },

        syncSwapDefaultDate: function() {
            var slotId = (document.getElementById("f-swp-from-slot") || {}).value;
            var slot = (window.tsDB.get("schedules") || []).find(function(s) { return s.id === slotId; });
            var dateInp = document.getElementById("f-swp-date");
            if (slot && dateInp) {
                var wm = window.tsDB.getWeekDateMap(window.tsApp.getTodayISO());
                if (wm[slot.hari]) dateInp.value = wm[slot.hari];
            }
        },

        refreshSwapFormUI: function() {
            var typeVal = (document.getElementById("f-swp-type") || {}).value || "swap";
            var modeVal = (document.getElementById("f-swp-mode") || {}).value || "one_time";
            var toUser = (document.getElementById("f-swp-to-user") || {}).value || "";
            var dateWrap = document.getElementById("f-swp-date-wrap");
            var toSlotWrap = document.getElementById("f-swp-to-slot-wrap");
            var toSlotSel = document.getElementById("f-swp-to-slot");

            if (dateWrap) dateWrap.style.display = (modeVal === "one_time") ? "block" : "none";
            if (toSlotWrap) toSlotWrap.style.display = (typeVal === "swap") ? "block" : "none";

            if (toSlotSel && typeVal === "swap") {
                var esc = window.tsApp.escapeHtml;
                var fromSlotId = (document.getElementById("f-swp-from-slot") || {}).value || "";
                var partnerSlots = (window.tsDB.get("schedules") || []).filter(function(s) {
                    return s.id !== fromSlotId && window.tsDB.getSlotTutors(s).indexOf(toUser) !== -1;
                }).sort(function(a, b) {
                    var d = window.tsDB.DAYS_ORDER.indexOf(a.hari) - window.tsDB.DAYS_ORDER.indexOf(b.hari);
                    return d !== 0 ? d : (window.tsDB.timeToMinutes(a.jamMulai) - window.tsDB.timeToMinutes(b.jamMulai));
                });

                if (partnerSlots.length === 0) {
                    toSlotSel.innerHTML = '<option value="">-- Rekan ini belum punya jadwal (gunakan mode Minta Gantikan) --</option>';
                } else {
                    toSlotSel.innerHTML = partnerSlots.map(function(s) {
                        return '<option value="' + esc(s.id) + '">' + esc(s.hari + " " + s.jamMulai + " • " + window.tsDB.getScheduleLabel(s) + " (" + s.ruangan + ")") + '</option>';
                    }).join("");
                }
            }
        },

        applyApprovedSwap: function(sw) {
            var schedules = window.tsDB.get("schedules") || [];
            var fromSlot = schedules.find(function(s) { return s.id === sw.fromSlotId; });
            var toSlot = sw.toSlotId ? schedules.find(function(s) { return s.id === sw.toSlotId; }) : null;
            if (!fromSlot) return;

            var swapTutorInArr = function(arr, oldU, newU) {
                var list = Array.isArray(arr) ? arr.slice() : [];
                var replaced = list.map(function(u) { return u === oldU ? newU : u; });
                if (replaced.indexOf(newU) === -1) replaced.push(newU);
                return replaced.filter(function(v, i, a) { return a.indexOf(v) === i; });
            };

            if (sw.mode === "permanent") {
                fromSlot.tutorUsernames = swapTutorInArr(fromSlot.tutorUsernames, sw.fromUsername, sw.toUsername);
                if (sw.swapType === "swap" && toSlot) {
                    toSlot.tutorUsernames = swapTutorInArr(toSlot.tutorUsernames, sw.toUsername, sw.fromUsername);
                }
                window.tsDB.set("schedules", schedules);
                return;
            }

            // Mode 1x Pertemuan -> buat override sesi pengganti di scheduleOverrides
            var overrides = window.tsDB.get("scheduleOverrides") || [];
            var upsertOverride = function(slotObj, dateISO, oldU, newU, noteTxt) {
                overrides = overrides.filter(function(o) { return !(o.scheduleId === slotObj.id && o.origDate === dateISO); });
                overrides.push({
                    id: "ovr_swp_" + Date.now() + "_" + Math.floor(Math.random() * 1000),
                    overrideType: "swap",
                    scheduleId: slotObj.id,
                    origDate: dateISO,
                    origDay: window.tsDB.getDayNameFromISO(dateISO),
                    origTutorUsernames: (slotObj.tutorUsernames || []).slice(),
                    newDate: dateISO,
                    newDay: window.tsDB.getDayNameFromISO(dateISO),
                    newJamMulai: slotObj.jamMulai,
                    newDurasiMenit: Number(slotObj.durasiMenit) || 60,
                    newRuangan: slotObj.ruangan,
                    newTutorUsernames: swapTutorInArr(slotObj.tutorUsernames, oldU, newU),
                    reason: noteTxt,
                    createdBy: sw.reviewedBy || sw.createdBy || "Manager",
                    createdAt: new Date().toISOString()
                });
            };

            var dateFrom = sw.date || window.tsApp.getTodayISO();
            upsertOverride(fromSlot, dateFrom, sw.fromUsername, sw.toUsername, "Tukar jadwal dengan " + sw.toNama + (sw.reason ? " (" + sw.reason + ")" : ""));

            if (sw.swapType === "swap" && toSlot) {
                var weekMap = window.tsDB.getWeekDateMap(dateFrom);
                var dateTo = weekMap[toSlot.hari] || dateFrom;
                upsertOverride(toSlot, dateTo, sw.toUsername, sw.fromUsername, "Tukar jadwal dengan " + sw.fromNama + (sw.reason ? " (" + sw.reason + ")" : ""));
            }
            window.tsDB.set("scheduleOverrides", overrides);
        },

        submitSwapRequest: function(e) {
            e.preventDefault();
            var me = window.tsAuth.getUser();
            if (!me) return;

            var swapType = (document.getElementById("f-swp-type") || {}).value || "swap";
            var modeVal = (document.getElementById("f-swp-mode") || {}).value || "one_time";
            var fromSlotId = (document.getElementById("f-swp-from-slot") || {}).value || "";
            var dateVal = (document.getElementById("f-swp-date") || {}).value || window.tsApp.getTodayISO();
            var toUser = (document.getElementById("f-swp-to-user") || {}).value || "";
            var toSlotId = (swapType === "swap") ? ((document.getElementById("f-swp-to-slot") || {}).value || "") : "";
            var reasonVal = ((document.getElementById("f-swp-reason") || {}).value || "").trim();

            var schedules = window.tsDB.get("schedules") || [];
            var fromSlot = schedules.find(function(s) { return s.id === fromSlotId; });
            var toSlot = toSlotId ? schedules.find(function(s) { return s.id === toSlotId; }) : null;

            if (!fromSlot || !toUser) {
                window.tsApp.toast("Pilih sesi asal dan rekan pengajar tujuan.", "error");
                return;
            }
            if (swapType === "swap" && !toSlot) {
                window.tsApp.toast("Pilih sesi milik rekan, atau ubah ke mode Minta Gantikan Mengajar.", "error");
                return;
            }

            var fromTuts = window.tsDB.getSlotTutors(fromSlot);
            var fromUser = (fromTuts.indexOf(me.username) !== -1) ? me.username : (fromTuts[0] || me.username);
            if (fromUser === toUser) {
                window.tsApp.toast("Pengajar asal dan tujuan tidak boleh orang yang sama.", "error");
                return;
            }

            var staffMap = window.tsDB.getStaffNameMap();
            var fromLabel = fromSlot.hari.slice(0, 3) + " " + fromSlot.jamMulai + " " + window.tsDB.getScheduleLabel(fromSlot);
            var summaryStr = (swapType === "swap" && toSlot)
                ? (fromLabel + " ⇄ " + toSlot.hari.slice(0, 3) + " " + toSlot.jamMulai + " " + window.tsDB.getScheduleLabel(toSlot))
                : (fromLabel + " ➔ digantikan " + (staffMap[toUser] || toUser));

            var isMgr = (me.role === "manager");
            var swObj = {
                id: "swp_" + Date.now(),
                mode: modeVal,
                swapType: swapType,
                date: dateVal,
                fromUsername: fromUser,
                fromNama: staffMap[fromUser] || fromUser,
                fromSlotId: fromSlot.id,
                toUsername: toUser,
                toNama: staffMap[toUser] || toUser,
                toSlotId: toSlot ? toSlot.id : "",
                summary: summaryStr,
                reason: reasonVal,
                status: isMgr ? "approved" : "pending",
                reviewedBy: isMgr ? me.nama : "",
                reviewedAt: isMgr ? window.tsApp.getTodayISO() : "",
                targetDismissed: false,
                createdBy: me.nama,
                createdAt: new Date().toISOString()
            };

            var swaps = window.tsDB.get("scheduleSwaps") || [];
            swaps.unshift(swObj);
            window.tsDB.set("scheduleSwaps", swaps);

            if (isMgr) {
                this.applyApprovedSwap(swObj);
                window.tsDB.logAudit("Tukar Jadwal Langsung", swObj.fromNama + " ⇄ " + swObj.toNama + ": " + summaryStr);
                window.tsApp.toast("✅ Jadwal berhasil ditukar & pengingat dikirim ke " + swObj.toNama + "!", "success");
            } else {
                window.tsDB.logAudit("Ajukan Tukar Jadwal", swObj.fromNama + " mengajukan tukar jadwal dengan " + swObj.toNama + ": " + summaryStr);
                window.tsApp.toast("📤 Pengajuan dikirim ke Manager! Pengingat info tampil di akun " + swObj.toNama + ".", "success");
            }

            window.tsApp.closeModal("modal-ts-dynamic");
            window.tsApp.updateAlertBadge();
            window.tsApp.openPortalTab(window.tsApp.getActiveTab());
        },

        reviewSwapRequest: function(swapId, decision) {
            if (!window.tsAuth.hasRole("manager")) {
                window.tsApp.toast("Persetujuan tukar jadwal khusus Manager.", "error");
                return;
            }
            var swaps = window.tsDB.get("scheduleSwaps") || [];
            var sw = swaps.find(function(x) { return x.id === swapId; });
            if (!sw) return;

            var mgr = window.tsAuth.getUser();
            sw.status = decision;
            sw.reviewedBy = mgr ? mgr.nama : "Manager";
            sw.reviewedAt = window.tsApp.getTodayISO();
            sw.targetDismissed = false;

            if (decision === "approved") {
                this.applyApprovedSwap(sw);
            }
            window.tsDB.set("scheduleSwaps", swaps);
            window.tsDB.logAudit(decision === "approved" ? "ACC Tukar Jadwal" : "Tolak Tukar Jadwal", sw.fromNama + " ⇄ " + sw.toNama + ": " + sw.summary);
            window.tsApp.updateAlertBadge();
            window.tsApp.toast(decision === "approved" ? "✅ Tukar jadwal disetujui & kalender otomatis diperbarui!" : "❌ Pengajuan tukar jadwal ditolak.", decision === "approved" ? "success" : "error");
            window.tsApp.openPortalTab(window.tsApp.getActiveTab());
        },

        openSwapHistoryModal: function() {
            var me = window.tsAuth.getUser();
            if (!me) return;
            var esc = window.tsApp.escapeHtml;
            var isMgr = me.role === "manager";
            var swaps = (window.tsDB.get("scheduleSwaps") || []).filter(function(sw) {
                return isMgr || sw.fromUsername === me.username || sw.toUsername === me.username;
            });

            var rows = swaps.map(function(sw) {
                var stBadge = sw.status === "approved"
                    ? '<span class="ts-badge ts-badge-green">✅ Disetujui</span>'
                    : (sw.status === "rejected" ? '<span class="ts-badge ts-badge-red">❌ Ditolak</span>' : '<span class="ts-badge ts-badge-orange">⏳ Menunggu Manager</span>');
                return '<div class="ts-card" style="padding:11px 13px; margin-bottom:8px;">' +
                    '<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:4px;">' +
                        '<strong>' + esc(sw.fromNama) + ' ⇄ ' + esc(sw.toNama) + '</strong>' +
                        stBadge +
                    '</div>' +
                    '<div style="font-size:12px; color:var(--ts-brown);">' + (sw.mode === "permanent" ? "♾️ Permanen" : "📅 1x Tgl " + window.tsApp.formatTanggalIndo(sw.date)) + ' • ' + esc(sw.summary) + '</div>' +
                    (sw.reason ? '<div class="ts-text-muted" style="font-size:11.5px; margin-top:2px;">Alasan: ' + esc(sw.reason) + '</div>' : '') +
                    (isMgr && sw.status === "pending"
                        ? '<div style="display:flex; gap:6px; margin-top:8px;">' +
                            '<button type="button" class="ts-btn ts-btn-success ts-btn-xs" onclick="window.tsApp.closeModal(\'modal-ts-dynamic\'); window.tsSiswaMutasi.reviewSwapRequest(\'' + esc(sw.id) + '\', \'approved\')">✅ Setujui</button>' +
                            '<button type="button" class="ts-btn ts-btn-danger ts-btn-xs" onclick="window.tsApp.closeModal(\'modal-ts-dynamic\'); window.tsSiswaMutasi.reviewSwapRequest(\'' + esc(sw.id) + '\', \'rejected\')">❌ Tolak</button>' +
                          '</div>'
                        : '') +
                '</div>';
            }).join("");

            var html =
                '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">' +
                    '<span class="ts-text-muted" style="font-size:12px;">Total ' + swaps.length + ' riwayat penukaran jadwal</span>' +
                    '<button type="button" class="ts-btn ts-btn-primary ts-btn-xs" onclick="window.tsSiswaMutasi.openSwapScheduleModal()">➕ Ajukan Baru</button>' +
                '</div>' +
                '<div style="max-height:58vh; overflow-y:auto;">' + (rows || '<div class="ts-text-center ts-text-muted" style="padding:24px;">Belum ada riwayat tukar jadwal.</div>') + '</div>';
            window.tsApp.openDynamicModal("📋 Riwayat Tukar Jadwal", html, 620);
        },

        // =================================================================
        // C. TAMBAH / EDIT SESI JADWAL (3 KOMPONEN + MANAGER + DATA SISWA)
        // =================================================================
        openFormSlotJadwal: function(slotId, presetDay, presetTime, presetRoom) {
            if (!canManageAcademic()) return;
            this.hideSesiPopup();
            var schedules = window.tsDB.get("schedules") || [];
            var slot = slotId ? schedules.find(function(s) { return s.id === slotId; }) : null;
            var programs = window.tsDB.get("programs") || [];
            var staffList = window.tsDB.getAllAssignableStaff();
            var cfg = window.tsDB.get("config") || {};
            var rooms = (Array.isArray(cfg.rooms) && cfg.rooms.length > 0) ? cfg.rooms : window.tsDB.DEFAULT_ROOMS;
            var esc = window.tsApp.escapeHtml;

            var selProg = slot ? slot.programId : (_calProgramId !== "ALL" ? _calProgramId : (programs[0] ? programs[0].id : "prog_calistung"));
            var selJenis = slot ? (slot.jenisKelas || "Reguler") : "Reguler";
            var selRoom = slot ? slot.ruangan : (presetRoom || rooms[0]);
            var selDay = slot ? slot.hari : (presetDay || (_calDay !== "ALL" ? _calDay : "Senin"));
            var selTime = slot ? slot.jamMulai : (presetTime || "15:00");
            var selDur = slot ? (Number(slot.durasiMenit) || 60) : 90;
            var selMax = slot ? (Number(slot.maxSiswa) || 10) : 10;
            var selTutors = slot ? (slot.tutorUsernames || []) : [];
            var selStudentIds = slot ? (slot.studentIds || []) : [];

            var progOpts = programs.map(function(p) {
                return '<option value="' + esc(p.id) + '"' + (p.id === selProg ? " selected" : "") + '>' + esc(p.nama) + '</option>';
            }).join("");

            var jenisOpts = window.tsDB.CLASS_TYPES.map(function(jt) {
                return '<option value="' + jt + '"' + (jt === selJenis ? " selected" : "") + '>' + jt + '</option>';
            }).join("");

            var roomOpts = rooms.map(function(rm) {
                return '<option value="' + esc(rm) + '"' + (rm === selRoom ? " selected" : "") + '>' + esc(rm) + '</option>';
            }).join("");

            var dayChecks = window.tsDB.DAYS_ORDER.map(function(d) {
                var chk = (d === selDay) ? " checked" : "";
                return '<label class="day-checkbox-pill"><input type="checkbox" class="f-sch-day-chk" value="' + d + '"' + chk + '><span>' + d + '</span></label>';
            }).join("");

            var staffChecks = staffList.map(function(s) {
                var chk = selTutors.indexOf(s.username) !== -1 ? " checked" : "";
                var roleTag = s.role === "manager" ? "Manager" : (s.role === "fulltimer" ? "Full Timer" : (s.role === "admin" ? "Admin" : "Tutor"));
                return '<label class="tutor-checkbox-pill"><input type="checkbox" class="f-sch-tutor-chk" value="' + esc(s.username) + '"' + chk + '><span>' + esc(s.nama) + ' <small style="color:var(--ts-muted);">(' + roleTag + ')</small></span></label>';
            }).join("");

            var endTimePreview = window.tsDB.minutesToTime(window.tsDB.timeToMinutes(selTime) + selDur);
            var dayOpts = window.tsDB.DAYS_ORDER.map(function(d) { return '<option value="' + d + '">' + d + '</option>'; }).join("");

            window._tsDynamicRowTemplate = 
                '<div class="dynamic-sesi-row" style="background:#FFFBF6; border:1px solid var(--ts-border); border-radius:10px; padding:12px; margin-bottom:12px; position:relative;">' +
                    '<button type="button" class="ts-btn ts-btn-danger ts-btn-xs" style="position:absolute; top:12px; right:12px; padding:4px 8px; z-index:10;" onclick="this.parentElement.remove()">✕ Hapus</button>' +
                    '<div class="portal-form-grid" style="gap:10px;">' +
                        '<div class="ts-form-group" style="margin:0;"><label class="ts-label" style="font-size:11px;">Hari *</label><select class="ts-select dyn-day" required>' + dayOpts + '</select></div>' +
                        '<div class="ts-form-group" style="margin:0;"><label class="ts-label" style="font-size:11px;">Ruangan *</label><select class="ts-select dyn-room" required>' + roomOpts + '</select></div>' +
                        '<div class="ts-form-group" style="margin:0;"><label class="ts-label" style="font-size:11px;">Jam Mulai *</label><select class="ts-select dyn-start" required>' + build15MinTimeOptions(selTime) + '</select></div>' +
                        '<div class="ts-form-group" style="margin:0;"><label class="ts-label" style="font-size:11px;">Durasi *</label><select class="ts-select dyn-dur" required><option value="45"' + (selDur === 45 ? " selected" : "") + '>45 Menit</option><option value="60"' + (selDur === 60 ? " selected" : "") + '>1 Jam (60 Menit)</option><option value="75"' + (selDur === 75 ? " selected" : "") + '>1 Jam 15 Menit</option><option value="90"' + (selDur === 90 ? " selected" : "") + '>1,5 Jam (90 Menit)</option><option value="105"' + (selDur === 105 ? " selected" : "") + '>1 Jam 45 Menit</option><option value="120"' + (selDur === 120 ? " selected" : "") + '>2 Jam (120 Menit)</option></select></div>' +
                        '<div class="ts-form-group full-span" style="margin:0;"><label class="ts-label" style="font-size:11px;">Pengajar / Staf *</label><div class="tutor-checkbox-grid" style="grid-template-columns:repeat(auto-fill, minmax(130px, 1fr)); gap:6px;">' + staffChecks.replace(/f-sch-tutor-chk/g, 'dyn-tutor-chk').replace(/name="f-sch-tutor-radio"/g, 'name="dyn-tutor-radio-__ROWID__"') + '</div></div>' +
                    '</div>' +
                '</div>';

            window.tsSiswaMutasi.addDynamicRow = function() {
                var cont = document.getElementById("f-sch-dynamic-container");
                if (cont) {
                    var rowId = Date.now() + "_" + Math.random().toString(36).substr(2, 5);
                    var div = document.createElement("div");
                    div.innerHTML = window._tsDynamicRowTemplate.replace(/__ROWID__/g, rowId);
                    cont.appendChild(div.firstElementChild);
                }
            };
            
            window.tsSiswaMutasi.toggleAdvancedMode = function(isChecked) {
                var stdBlock = document.getElementById("f-sch-standard-block");
                var advBlock = document.getElementById("f-sch-advanced-block");
                if (stdBlock) stdBlock.style.display = isChecked ? "none" : "block";
                if (advBlock) advBlock.style.display = isChecked ? "block" : "none";
                
                if (stdBlock) {
                    var stdReqs = stdBlock.querySelectorAll("select, input");
                    stdReqs.forEach(function(el) { el.disabled = isChecked; });
                }
            };

            var html =
                '<form onsubmit="window.tsSiswaMutasi.saveSlotJadwal(event, \'' + esc(slot ? slot.id : '') + '\')">' +
                    '<div class="portal-form-grid">' +
                        '<div class="ts-form-group"><label class="ts-label">1. Program *</label><select id="f-sch-prog" class="ts-select" required onchange="window.tsSiswaMutasi.refreshSesiStudentPicker()">' + progOpts + '</select></div>' +
                        '<div class="ts-form-group"><label class="ts-label">2. Kelas *</label><select id="f-sch-jenis" class="ts-select" required onchange="window.tsSiswaMutasi.onJenisKelasChange(this.value)">' + jenisOpts + '</select></div>' +
                        '<div class="ts-form-group full-span" style="margin-bottom:0;"><label class="ts-label">3. Kuota Max Siswa *</label><input type="number" id="f-sch-max" class="ts-input" min="1" max="30" value="' + selMax + '" required oninput="window.tsSiswaMutasi.updateSesiStudentCounter()"></div>' +

                        (!slot ? 
                        '<div class="ts-form-group full-span" style="background:#FFF4E5; border:1px solid #F58A1F; padding:10px 12px; border-radius:10px; margin-bottom:4px; margin-top:8px;">' +
                            '<label style="display:flex; align-items:center; gap:8px; font-size:13px; font-weight:700; color:var(--ts-brown); cursor:pointer;">' +
                                '<input type="checkbox" id="f-sch-is-advanced" style="width:18px; height:18px; accent-color:var(--ts-orange); cursor:pointer;" onchange="window.tsSiswaMutasi.toggleAdvancedMode(this.checked)">' +
                                '⚙️ Beda Hari, Beda Tutor / Jam / Ruangan (Advanced Mode)' +
                            '</label>' +
                        '</div>' : '<input type="hidden" id="f-sch-is-advanced" value="false">') +

                        '<div id="f-sch-standard-block" class="full-span" style="display:block;">' +
                            '<div class="portal-form-grid" style="padding-top:4px;">' +
                                '<div class="ts-form-group"><label class="ts-label">Ruangan *</label><select id="f-sch-room" class="ts-select" required>' + roomOpts + '</select></div>' +
                                '<div class="ts-form-group full-span">' +
                                    '<label class="ts-label">4. Hari (Bisa Pilih > 1 Hari jika jam/tutor sama) *</label>' +
                                    '<div class="day-checkbox-grid">' + dayChecks + '</div>' +
                                    (slot ? '<div class="ts-text-muted" style="font-size:11px; margin-top:4px;">💡 Centang hari tambahan saat edit untuk menyalin sesi ini ke hari tersebut.</div>' : '') +
                                '</div>' +
                                '<div class="ts-form-group"><label class="ts-label">Jam Mulai *</label><select id="f-sch-start" class="ts-select" required onchange="window.tsSiswaMutasi.updateSlotEndPreview()">' + build15MinTimeOptions(selTime) + '</select></div>' +
                                '<div class="ts-form-group"><label class="ts-label">Lama Sesi *</label>' +
                                    '<select id="f-sch-dur" class="ts-select" onchange="window.tsSiswaMutasi.updateSlotEndPreview()">' +
                                        '<option value="45"' + (selDur === 45 ? " selected" : "") + '>45 Menit</option>' +
                                        '<option value="60"' + (selDur === 60 ? " selected" : "") + '>1 Jam (60 Menit)</option>' +
                                        '<option value="75"' + (selDur === 75 ? " selected" : "") + '>1 Jam 15 Menit</option>' +
                                        '<option value="90"' + (selDur === 90 ? " selected" : "") + '>1,5 Jam (90 Menit)</option>' +
                                        '<option value="105"' + (selDur === 105 ? " selected" : "") + '>1 Jam 45 Menit</option>' +
                                        '<option value="120"' + (selDur === 120 ? " selected" : "") + '>2 Jam (120 Menit)</option>' +
                                    '</select>' +
                                '</div>' +
                                '<div class="ts-form-group full-span" style="margin-top:-6px;"><div id="f-sch-end-preview" class="ts-badge ts-badge-brown">⏰ ' + esc(selTime) + '–' + esc(endTimePreview) + ' (' + window.tsDB.formatDurasiLabel(selDur) + ')</div></div>' +
                                '<div class="ts-form-group full-span">' +
                                    '<label class="ts-label">Pengajar / Staf *</label>' +
                                    '<div class="tutor-checkbox-grid">' + staffChecks + '</div>' +
                                '</div>' +
                            '</div>' +
                        '</div>' +

                        (!slot ? 
                        '<div id="f-sch-advanced-block" class="full-span" style="display:none; padding-top:10px;">' +
                            '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">' +
                                '<label class="ts-label" style="margin:0;">Atur Kombinasi Sesi Harian</label>' +
                                '<button type="button" class="ts-btn ts-btn-success ts-btn-xs" onclick="window.tsSiswaMutasi.addDynamicRow()">➕ Tambah Sesi</button>' +
                            '</div>' +
                            '<div id="f-sch-dynamic-container" style="max-height:280px; overflow-y:auto; padding-right:5px;"></div>' +
                        '</div>' : '') +

                        '<div class="ts-form-group full-span" style="margin-top:8px; border-top:1px dashed var(--ts-border); padding-top:12px;">' +
                            '<div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px; margin-bottom:6px;">' +
                                '<label class="ts-label" style="margin:0;">Pilih Data Siswa di Sesi Ini <span id="f-sch-std-counter" class="ts-badge ts-badge-green">0 / ' + selMax + '</span></label>' +
                                '<label style="font-size:11.5px; font-weight:700; color:var(--ts-muted); cursor:pointer;"><input type="checkbox" id="f-sch-show-all-std" onchange="window.tsSiswaMutasi.refreshSesiStudentPicker()"> Tampilkan semua program</label>' +
                            '</div>' +
                            '<div id="f-sch-student-list" class="tutor-checkbox-grid" style="max-height:175px; overflow-y:auto;"></div>' +
                        '</div>' +
                    '</div>' +
                    '<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-top:12px; flex-wrap:wrap;">' +
                        (slot ? '<button type="button" class="ts-btn ts-btn-danger ts-btn-sm" onclick="window.tsSiswaMutasi.deleteSlotJadwal(\'' + esc(slot.id) + '\')">🗑️ Hapus Sesi</button>' : '<span></span>') +
                        '<div style="display:flex; gap:8px;">' +
                            '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsApp.closeModal(\'modal-ts-dynamic\')">Batal</button>' +
                            '<button type="submit" class="ts-btn ts-btn-primary ts-btn-sm">💾 Simpan Jadwal</button>' +
                        '</div>' +
                    '</div>' +
                '</form>';

            this._tempSelectedStudentIds = selStudentIds.slice();
            window.tsApp.openDynamicModal(slot ? "✏️ Edit Sesi Jadwal" : "➕ Tambah Sesi Jadwal", html, 660);
            this.refreshSesiStudentPicker();
            if (!slot) setTimeout(function(){ window.tsSiswaMutasi.addDynamicRow(); }, 50);
        },

        onJenisKelasChange: function(jenisVal) {
            var maxEl = document.getElementById("f-sch-max");
            if (maxEl) {
                if (jenisVal === "Privat") maxEl.value = "2";
                else if (jenisVal === "Intensif") maxEl.value = "5";
                else maxEl.value = "10";
            }
            this.updateSesiStudentCounter();
        },

        refreshSesiStudentPicker: function() {
            var box = document.getElementById("f-sch-student-list");
            if (!box) return;
            var progId = document.getElementById("f-sch-prog") ? document.getElementById("f-sch-prog").value : "";
            var showAll = document.getElementById("f-sch-show-all-std") ? document.getElementById("f-sch-show-all-std").checked : false;
            var esc = window.tsApp.escapeHtml;
            var progsMap = getProgramsMap();

            // Simpan centangan terakhir sebelum render ulang daftar
            var currentChks = document.querySelectorAll(".f-sch-std-chk");
            if (currentChks.length > 0) {
                var selectedSet = {};
                (this._tempSelectedStudentIds || []).forEach(function(id) { selectedSet[id] = true; });
                currentChks.forEach(function(el) {
                    if (el.checked) selectedSet[el.value] = true;
                    else delete selectedSet[el.value];
                });
                this._tempSelectedStudentIds = Object.keys(selectedSet);
            }

            var selectedArr = this._tempSelectedStudentIds || [];
            var activeStudents = (window.tsDB.get("students") || []).filter(function(s) { return s.status === "Aktif"; });
            var list = activeStudents.filter(function(s) {
                if (showAll || selectedArr.indexOf(s.id) !== -1) return true;
                return s.programId === progId;
            });

            if (list.length === 0) {
                box.innerHTML = '<span class="ts-text-muted" style="font-size:12px;">Belum ada siswa aktif pada program ini. Centang "Tampilkan siswa dari program lain" atau tambah siswa dulu di tab Data Siswa.</span>';
                this.updateSesiStudentCounter();
                return;
            }

            box.innerHTML = list.map(function(s) {
                var isChk = selectedArr.indexOf(s.id) !== -1;
                var pName = progsMap[s.programId] ? progsMap[s.programId].nama : "-";
                return '<label class="tutor-checkbox-pill">' +
                    '<input type="checkbox" class="f-sch-std-chk" value="' + esc(s.id) + '"' + (isChk ? " checked" : "") + ' onchange="window.tsSiswaMutasi.updateSesiStudentCounter()">' +
                    '<span style="font-size:12px;">' + esc(s.nama) + ' <small style="color:var(--ts-muted);">(' + esc(pName) + ' • ' + esc(s.jenisKelas || "Reguler") + ')</small></span>' +
                '</label>';
            }).join("");
            this.updateSesiStudentCounter();
        },

        updateSesiStudentCounter: function() {
            var cnt = document.querySelectorAll(".f-sch-std-chk:checked").length;
            var max = parseInt((document.getElementById("f-sch-max") || {}).value, 10) || 10;
            var badge = document.getElementById("f-sch-std-counter");
            if (badge) {
                badge.textContent = cnt + " / " + max + (cnt >= max ? " FULL" : "");
                badge.className = "ts-badge " + (cnt > max ? "ts-badge-red" : (cnt === max ? "ts-badge-orange" : "ts-badge-green"));
            }
        },

        updateSlotEndPreview: function() {
            var st = document.getElementById("f-sch-start") ? document.getElementById("f-sch-start").value : "15:00";
            var dur = document.getElementById("f-sch-dur") ? (parseInt(document.getElementById("f-sch-dur").value, 10) || 60) : 60;
            var el = document.getElementById("f-sch-end-preview");
            if (el) el.textContent = "⏰ " + st + "–" + window.tsDB.minutesToTime(window.tsDB.timeToMinutes(st) + dur) + " (" + window.tsDB.formatDurasiLabel(dur) + ")";
        },

        saveSlotJadwal: function(e, existingSlotId) {
            e.preventDefault();
            if (!canManageAcademic()) return;

            var programId = document.getElementById("f-sch-prog").value;
            var jenisKelas = document.getElementById("f-sch-jenis").value;
            var maxSiswa = Math.max(1, parseInt(document.getElementById("f-sch-max").value, 10) || 10);
            var checkedStudents = Array.from(document.querySelectorAll(".f-sch-std-chk:checked")).map(function(el) { return el.value; });
            
            if (checkedStudents.length > maxSiswa) {
                window.tsApp.toast("Jumlah siswa terpilih (" + checkedStudents.length + ") melebihi kuota sesi (" + maxSiswa + "). Tambah kuota atau kurangi siswa.", "error");
                return;
            }

            var isAdvanced = document.getElementById("f-sch-is-advanced") && document.getElementById("f-sch-is-advanced").checked;
            var schedulePayloads = [];
            
            if (!isAdvanced) {
                var checkedDays = Array.from(document.querySelectorAll(".f-sch-day-chk:checked")).map(function(el) { return el.value; });
                if (checkedDays.length === 0) { window.tsApp.toast("Pilih minimal 1 hari untuk sesi ini.", "error"); return; }
                
                var checkedTutors = Array.from(document.querySelectorAll(".f-sch-tutor-chk:checked")).map(function(el) { return el.value; });
                if (checkedTutors.length === 0) { window.tsApp.toast("Pilih minimal 1 pengajar/staf untuk sesi ini.", "error"); return; }

                var ruangan = document.getElementById("f-sch-room").value;
                var jamMulai = document.getElementById("f-sch-start").value;
                var durasiMenit = parseInt(document.getElementById("f-sch-dur").value, 10) || 60;

                checkedDays.forEach(function(d) {
                    schedulePayloads.push({
                        hari: d, ruangan: ruangan, jamMulai: jamMulai, durasiMenit: durasiMenit, tutorUsernames: checkedTutors
                    });
                });
            } else {
                var dynamicRows = document.querySelectorAll(".dynamic-sesi-row");
                if (dynamicRows.length === 0) { window.tsApp.toast("Tambahkan minimal 1 sesi harian.", "error"); return; }
                
                for (var i = 0; i < dynamicRows.length; i++) {
                    var row = dynamicRows[i];
                    var dHari = row.querySelector(".dyn-day").value;
                    var dRoom = row.querySelector(".dyn-room").value;
                    var dStart = row.querySelector(".dyn-start").value;
                    var dDur = parseInt(row.querySelector(".dyn-dur").value, 10) || 60;
                    var dTutors = Array.from(row.querySelectorAll(".dyn-tutor-chk:checked")).map(function(el) { return el.value; });
                    
                    if (dTutors.length === 0) {
                        window.tsApp.toast("Gagal! Setiap kombinasi sesi harian wajib memilih minimal 1 pengajar.", "error");
                        return;
                    }
                    schedulePayloads.push({
                        hari: dHari, ruangan: dRoom, jamMulai: dStart, durasiMenit: dDur, tutorUsernames: dTutors
                    });
                }
            }

            var staffNameMap = window.tsDB.getStaffNameMap();
            var schedules = window.tsDB.get("schedules") || [];
            var conflictMsg = "";

            // Validasi bentrok untuk semua baris payload yang dibuat
            for (var pIdx = 0; pIdx < schedulePayloads.length; pIdx++) {
                var payload = schedulePayloads[pIdx];
                var newStart = window.tsDB.timeToMinutes(payload.jamMulai);
                var newEnd = newStart + payload.durasiMenit;
                
                for (var j = 0; j < schedules.length; j++) {
                    var s = schedules[j];
                    if (existingSlotId && s.id === existingSlotId) continue;
                    if (s.hari !== payload.hari) continue;
                    
                    var sStart = window.tsDB.timeToMinutes(s.jamMulai);
                    var sEnd = sStart + (Number(s.durasiMenit) || 60);
                    if (!(newStart < sEnd && newEnd > sStart)) continue;

                    var otherLbl = window.tsDB.getScheduleLabel(s);
                    if (s.ruangan === payload.ruangan) {
                        conflictMsg = "Bentrok Ruangan pada hari " + payload.hari + "! Ruangan " + payload.ruangan + " sedang dipakai sesi \"" + otherLbl + "\" (" + s.jamMulai + "–" + window.tsDB.getSlotEndTime(s) + ").";
                        break;
                    }
                    var sTuts = s.tutorUsernames || [];
                    var clash = payload.tutorUsernames.find(function(u) { return sTuts.indexOf(u) !== -1; });
                    if (clash) {
                        conflictMsg = "Bentrok Jadwal Pengajar pada hari " + payload.hari + "! " + (staffNameMap[clash] || clash) + " sudah mengajar sesi \"" + otherLbl + "\" (" + s.jamMulai + "–" + window.tsDB.getSlotEndTime(s) + ").";
                        break;
                    }
                }
                if (conflictMsg) break;
            }
            if (conflictMsg) { window.tsApp.dialog("alert", "⚠️ Sesi Bentrok Terdeteksi", conflictMsg, ""); return; }

            var nowTs = Date.now();
            if (existingSlotId && !isAdvanced) {
                var idx = schedules.findIndex(function(x) { return x.id === existingSlotId; });
                var oldDay = idx !== -1 ? schedules[idx].hari : schedulePayloads[0].hari;
                var primaryPayloadObj = schedulePayloads.find(function(p) { return p.hari === oldDay; }) || schedulePayloads[0];
                
                var primaryFullPayload = {
                    id: existingSlotId,
                    programId: programId, jenisKelas: jenisKelas, ruangan: primaryPayloadObj.ruangan,
                    hari: primaryPayloadObj.hari, jamMulai: primaryPayloadObj.jamMulai, durasiMenit: primaryPayloadObj.durasiMenit,
                    maxSiswa: maxSiswa, tutorUsernames: primaryPayloadObj.tutorUsernames, studentIds: checkedStudents
                };
                
                if (idx !== -1) schedules[idx] = primaryFullPayload;
                else schedules.push(primaryFullPayload);

                schedulePayloads.forEach(function(p, k) {
                    if (p.hari === primaryFullPayload.hari) return; 
                    schedules.push({
                        id: "sch_" + nowTs + "_" + k,
                        programId: programId, jenisKelas: jenisKelas, ruangan: p.ruangan,
                        hari: p.hari, jamMulai: p.jamMulai, durasiMenit: p.durasiMenit,
                        maxSiswa: maxSiswa, tutorUsernames: p.tutorUsernames.slice(), studentIds: checkedStudents.slice()
                    });
                });
            } else {
                schedulePayloads.forEach(function(p, k) {
                    schedules.push({
                        id: "sch_" + nowTs + "_" + k,
                        programId: programId, jenisKelas: jenisKelas, ruangan: p.ruangan,
                        hari: p.hari, jamMulai: p.jamMulai, durasiMenit: p.durasiMenit,
                        maxSiswa: maxSiswa, tutorUsernames: p.tutorUsernames.slice(), studentIds: checkedStudents.slice()
                    });
                });
            }

            window.tsDB.set("schedules", schedules);
            window.tsApp.closeModal("modal-ts-dynamic");
            window.tsApp.toast("Berhasil menyimpan " + schedulePayloads.length + " sesi jadwal baru!", "success");
            window.tsApp.updateAlertBadge();
            rerender();
        },

        deleteSlotJadwal: function(slotId) {
            if (!canManageAcademic()) return;
            var schedulesNow = window.tsDB.get("schedules") || [];
            var target = schedulesNow.find(function(x) { return x.id === slotId; });
            if (!target) return;
            window.tsApp.dialog("confirm", "Hapus Sesi", "Hapus permanen sesi " + window.tsDB.getScheduleLabel(target) + " (" + target.hari + " " + target.jamMulai + " • " + target.ruangan + ")?", "", function(ok) {
                if (!ok) return;
                var freshSchedules = (window.tsDB.get("schedules") || []).filter(function(x) { return x.id !== slotId; });
                window.tsDB.set("schedules", freshSchedules);

                // Bersihkan juga override 1x & cancel yang terkait dengan sesi yang dihapus
                var overrides = window.tsDB.get("scheduleOverrides") || [];
                var cleanOverrides = overrides.filter(function(o) { return o.scheduleId !== slotId; });
                if (cleanOverrides.length !== overrides.length) window.tsDB.set("scheduleOverrides", cleanOverrides);

                var cancels = window.tsDB.get("cancelledSessions") || [];
                var cleanCancels = cancels.filter(function(c) { return c.scheduleId !== slotId; });
                if (cleanCancels.length !== cancels.length) window.tsDB.set("cancelledSessions", cleanCancels);

                if (_calSesiFilter === slotId) _calSesiFilter = "ALL";
                window.tsDB.logAudit("Hapus Sesi Jadwal", window.tsDB.getScheduleLabel(target) + " (" + target.hari + " " + target.jamMulai + " • " + target.ruangan + ") dihapus permanen.");
                window.tsApp.closeModal("modal-ts-dynamic");
                window.tsApp.toast("Sesi berhasil dihapus permanen.", "success");
                window.tsApp.updateAlertBadge();
                rerender();
            });
        },

        // Atur Kuota Default Per Program
        openProgramQuotaModal: function(programId) {
            if (!canManageAcademic()) return;
            var p = (window.tsDB.get("programs") || []).find(function(x) { return x.id === programId; });
            if (!p) return;
            var esc = window.tsApp.escapeHtml;
            var html =
                '<form onsubmit="window.tsSiswaMutasi.saveProgramQuota(event, \'' + esc(p.id) + '\')">' +
                    '<div class="ts-form-group"><label class="ts-label">Program</label><input type="text" class="ts-input" value="' + esc(p.nama) + '" readonly style="background:#f5f0ea;"></div>' +
                    '<div class="ts-form-group"><label class="ts-label">Kuota Default Siswa per Sesi *</label><input type="number" id="f-pq-max" class="ts-input" min="1" max="30" value="' + (p.maxSiswaPerKelas || 10) + '" required></div>' +
                    '<div style="display:flex; justify-content:flex-end; gap:8px;">' +
                        '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsApp.closeModal(\'modal-ts-dynamic\')">Batal</button>' +
                        '<button type="submit" class="ts-btn ts-btn-primary ts-btn-sm">💾 Simpan Kuota</button>' +
                    '</div>' +
                '</form>';
            window.tsApp.openDynamicModal("🔢 Atur Kuota Program — " + esc(p.nama), html, 420);
        },

        saveProgramQuota: function(e, programId) {
            e.preventDefault();
            var programs = window.tsDB.get("programs") || [];
            var p = programs.find(function(x) { return x.id === programId; });
            if (!p) return;
            p.maxSiswaPerKelas = Math.max(1, parseInt(document.getElementById("f-pq-max").value, 10) || 10);
            window.tsDB.set("programs", programs);
            window.tsApp.closeModal("modal-ts-dynamic");
            window.tsApp.toast("Kuota default program " + p.nama + " diperbarui.", "success");
            window.tsApp.updateAlertBadge();
            rerender();
        },

        // =================================================================
        // D. WAITING LIST (DROPDOWN CEPAT & TERIMA LANGSUNG KE SESI)
        // =================================================================
        openFormWaitingList: function(wlId) {
            var list = window.tsDB.get("waitingList") || [];
            var item = wlId ? list.find(function(x) { return x.id === wlId; }) : null;
            var programs = window.tsDB.get("programs") || [];
            var esc = window.tsApp.escapeHtml;

            var selProg = item ? item.programId : (_filterWlProgram !== "ALL" ? _filterWlProgram : (programs[0] ? programs[0].id : ""));
            var selJenis = item ? (item.jenisKelas || "Reguler") : "Reguler";
            var progOpts = programs.map(function(p) {
                var q = window.tsDB.getProgramQuota(p.id);
                return '<option value="' + esc(p.id) + '"' + (p.id === selProg ? " selected" : "") + '>' + esc(p.nama) + (q.isFull ? " [FULL " : " [Tersedia ") + q.filled + "/" + q.max + "]</option>";
            }).join("");
            var jenisOpts = window.tsDB.CLASS_TYPES.map(function(jt) { return '<option value="' + jt + '"' + (jt === selJenis ? " selected" : "") + '>' + jt + '</option>'; }).join("");
            var jenjangOpts = JENJANG_OPTIONS.map(function(j) { return '<option value="' + esc(j) + '"' + (j === (item ? item.jenjang : "TK B") ? " selected" : "") + '>' + esc(j) + '</option>'; }).join("");
            var hariOpts = PREF_HARI_OPTIONS.map(function(h) { return '<option value="' + esc(h) + '"' + (h === (item ? item.prefHari : PREF_HARI_OPTIONS[0]) ? " selected" : "") + '>' + esc(h) + '</option>'; }).join("");
            var jamOpts = PREF_JAM_OPTIONS.map(function(jm) { return '<option value="' + esc(jm) + '"' + (jm === (item ? item.prefJam : PREF_JAM_OPTIONS[0]) ? " selected" : "") + '>' + esc(jm) + '</option>'; }).join("");
            var selStatus = item ? (item.status || "Menunggu") : "Menunggu";

            var html =
                '<form onsubmit="window.tsSiswaMutasi.saveWaitingList(event, \'' + esc(item ? item.id : '') + '\')">' +
                    '<div class="portal-form-grid">' +
                        '<div class="ts-form-group"><label class="ts-label">1. Program *</label><select id="f-wl-program" class="ts-select" required>' + progOpts + '</select></div>' +
                        '<div class="ts-form-group"><label class="ts-label">2. Kelas *</label><select id="f-wl-jenis" class="ts-select" required>' + jenisOpts + '</select></div>' +
                        '<div class="ts-form-group"><label class="ts-label">3. Jenjang Sekolah *</label><select id="f-wl-jenjang" class="ts-select" required>' + jenjangOpts + '</select></div>' +
                        '<div class="ts-form-group"><label class="ts-label">4. Status Antrean *</label><select id="f-wl-status" class="ts-select"><option value="Menunggu"' + (selStatus === "Menunggu" ? " selected" : "") + '>⏳ Menunggu</option><option value="Prioritas"' + (selStatus === "Prioritas" ? " selected" : "") + '>⭐ Prioritas</option><option value="Sudah Dihubungi"' + (selStatus === "Sudah Dihubungi" ? " selected" : "") + '>📞 Sudah Dihubungi</option><option value="Sudah Diterima"' + (selStatus === "Sudah Diterima" ? " selected" : "") + '>✅ Sudah Diterima</option></select></div>' +
                        '<div class="ts-form-group"><label class="ts-label">5. Preferensi Hari</label><select id="f-wl-hari" class="ts-select">' + hariOpts + '</select></div>' +
                        '<div class="ts-form-group"><label class="ts-label">6. Preferensi Jam</label><select id="f-wl-jam" class="ts-select">' + jamOpts + '</select></div>' +
                        '<div class="ts-form-group full-span"><label class="ts-label">Nama Calon Siswa *</label><input type="text" id="f-wl-nama" class="ts-input" value="' + esc(item ? item.namaCalon : '') + '" required></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Nama Orang Tua *</label><input type="text" id="f-wl-ortu" class="ts-input" value="' + esc(item ? item.ortuNama : '') + '" required></div>' +
                        '<div class="ts-form-group"><label class="ts-label">No. WA Orang Tua *</label><input type="tel" id="f-wl-wa" class="ts-input" value="' + esc(item ? item.ortuWa : '') + '" required></div>' +
                        '<div class="ts-form-group full-span"><label class="ts-label">Catatan (Opsional)</label><input type="text" id="f-wl-catatan" class="ts-input" value="' + esc(item ? (item.catatan || '') : '') + '"></div>' +
                    '</div>' +
                    '<div style="display:flex; justify-content:flex-end; gap:8px; margin-top:10px;">' +
                        '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsApp.closeModal(\'modal-ts-dynamic\')">Batal</button>' +
                        '<button type="submit" class="ts-btn ts-btn-primary ts-btn-sm">💾 Simpan Waiting List</button>' +
                    '</div>' +
                '</form>';
            window.tsApp.openDynamicModal(item ? "✏️ Edit Waiting List" : "➕ Input Waiting List Baru", html, 620);
        },

        saveWaitingList: function(e, existingId) {
            e.preventDefault();
            var list = window.tsDB.get("waitingList") || [];
            var oldItem = existingId ? list.find(function(x) { return x.id === existingId; }) : null;
            var payload = {
                id: existingId || ("wl_" + Date.now()),
                programId: document.getElementById("f-wl-program").value,
                jenisKelas: document.getElementById("f-wl-jenis").value,
                jenjang: document.getElementById("f-wl-jenjang").value,
                status: document.getElementById("f-wl-status").value,
                prefHari: document.getElementById("f-wl-hari").value,
                prefJam: document.getElementById("f-wl-jam").value,
                namaCalon: document.getElementById("f-wl-nama").value.trim(),
                ortuNama: document.getElementById("f-wl-ortu").value.trim(),
                ortuWa: document.getElementById("f-wl-wa").value.trim(),
                catatan: document.getElementById("f-wl-catatan").value.trim(),
                createdAt: oldItem ? oldItem.createdAt : new Date().toISOString()
            };
            if (existingId) {
                var idx = list.findIndex(function(x) { return x.id === existingId; });
                if (idx !== -1) list[idx] = payload;
            } else list.unshift(payload);
            window.tsDB.set("waitingList", list);
            window.tsApp.closeModal("modal-ts-dynamic");
            window.tsApp.toast("Waiting List tersimpan!", "success");
            window.tsApp.updateAlertBadge();
            rerender();
        },

        notifyWaitingListWa: function(wlId, targetType) {
            var item = (window.tsDB.get("waitingList") || []).find(function(x) { return x.id === wlId; });
            if (!item) return;
            var progs = getProgramsMap();
            var progName = progs[item.programId] ? progs[item.programId].nama : "-";
            var cfg = window.tsDB.get("config");
            var q = window.tsDB.getProgramQuota(item.programId);
            if (targetType === "manager") {
                window.tsApp.openWhatsApp(cfg.whatsappNumber, "Halo Miss Ratna,\nInfo Waiting List *" + progName + "* (" + (item.jenisKelas || "Reguler") + "):\n• Calon: " + item.namaCalon + " (" + (item.jenjang || "-") + ")\n• Ortu: " + item.ortuNama + " (" + item.ortuWa + ")\n• Kuota: " + q.filled + "/" + q.max);
            } else {
                window.tsApp.openWhatsApp(item.ortuWa, "Halo " + item.ortuNama + ",\nKami dari *Trika Sentia Learning Centre* mengabarkan pendaftaran ananda *" + item.namaCalon + "* untuk *" + progName + "*. " + (q.isFull ? "Saat ini ananda tercatat di Waiting List prioritas kami." : "Kabar baik, kursi sudah tersedia!"));
            }
        },

        openPromoteWaitingList: function(wlId) {
            if (!canManageAcademic()) return;
            var item = (window.tsDB.get("waitingList") || []).find(function(x) { return x.id === wlId; });
            if (!item) return;
            var schedules = (window.tsDB.get("schedules") || []).filter(function(s) { return s.programId === item.programId; });
            var esc = window.tsApp.escapeHtml;

            var jenisOpts = window.tsDB.CLASS_TYPES.map(function(jt) {
                return '<option value="' + jt + '"' + (jt === (item.jenisKelas || "Reguler") ? " selected" : "") + '>' + jt + '</option>';
            }).join("");

            var sesiChecks = schedules.map(function(s) {
                var q = window.tsDB.getSessionQuota(s);
                return '<label class="tutor-checkbox-pill" style="' + (q.isFull ? "opacity:0.55;" : "") + '"><input type="checkbox" class="f-promo-sesi-chk" value="' + esc(s.id) + '"' + (q.isFull ? " disabled" : "") + '><span style="font-size:11.5px;"><b>' + esc(s.hari) + ' ' + esc(s.jamMulai) + '</b> • ' + esc(s.jenisKelas) + ' (' + esc(s.ruangan) + ') [' + q.filled + '/' + q.max + (q.isFull ? ' FULL' : '') + ']</span></label>';
            }).join("");

            var isPromoKhusus = (item.jenisKelas === "Intensif");
            var html =
                '<form onsubmit="window.tsSiswaMutasi.confirmPromoteWaitingList(event, \'' + esc(wlId) + '\')">' +
                    '<div class="ts-form-group"><label class="ts-label">Jenis Kelas *</label><select id="f-promo-jenis" class="ts-select" required onchange="if(this.value===\'Intensif\'){ var c=document.getElementById(\'f-promo-khusus\'); if(c) c.checked=true; }">' + jenisOpts + '</select></div>' +
                    '<label style="display:flex; align-items:center; gap:8px; background:#F5F3FF; border:1px solid #C4B5FD; border-radius:10px; padding:9px 11px; margin-bottom:12px; font-size:12.5px; font-weight:700; color:#4C1D95; cursor:pointer;">' +
                        '<input type="checkbox" id="f-promo-khusus" ' + (isPromoKhusus ? 'checked' : '') + ' style="width:17px; height:17px; accent-color:#7C3AED;">' +
                        '<span>⭐ Masukkan ke ruang Bimbel Khusus (Sistem 12x Pertemuan)</span>' +
                    '</label>' +
                    '<div class="ts-form-group"><label class="ts-label">Pilih Sesi yang Diikuti (Opsional / Bisa Diatur Nanti)</label><div class="tutor-checkbox-grid" style="max-height:160px; overflow-y:auto;">' + (sesiChecks || '<span class="ts-text-muted">Belum ada sesi untuk program ini.</span>') + '</div></div>' +
                    '<div class="ts-form-group"><label class="ts-label">Tanggal Masuk *</label><input type="date" id="f-promo-tgl" class="ts-input" value="' + window.tsApp.getTodayISO() + '" required></div>' +
                    '<div style="display:flex; justify-content:flex-end; gap:8px;"><button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsApp.closeModal(\'modal-ts-dynamic\')">Batal</button><button type="submit" class="ts-btn ts-btn-success ts-btn-sm">✅ Aktifkan Siswa</button></div>' +
                '</form>';
            window.tsApp.openDynamicModal("🎓 Terima " + esc(item.namaCalon), html, 520);
        },

        confirmPromoteWaitingList: function(e, wlId) {
            e.preventDefault();
            if (!canManageAcademic()) return;
            var list = window.tsDB.get("waitingList") || [];
            var item = list.find(function(x) { return x.id === wlId; });
            if (!item) return;

            var newStdId = "std_" + Date.now();
            var students = window.tsDB.get("students") || [];
            students.push({
                id: newStdId,
                nama: item.namaCalon,
                isBimbelKhusus: Boolean((document.getElementById("f-promo-khusus") || {}).checked),
                sekolah: item.sekolah || "",
                alamat: item.alamat || "",
                catatanKhusus: item.catatan || "",
                ortuNama: item.ortuNama,
                ortuWa: item.ortuWa,
                programId: item.programId,
                jenjang: item.jenjang || "",
                jenisKelas: document.getElementById("f-promo-jenis").value,
                tglMasuk: document.getElementById("f-promo-tgl").value,
                tglKeluar: "",
                status: "Aktif",
                alphaManualOffset: 0,
                catatanMutasi: "Masuk dari Waiting List"
            });

            var pickedSesi = Array.from(document.querySelectorAll(".f-promo-sesi-chk:checked")).map(function(el) { return el.value; });
            if (pickedSesi.length > 0) {
                var schedules = window.tsDB.get("schedules") || [];
                schedules.forEach(function(sch) {
                    if (pickedSesi.indexOf(sch.id) !== -1) {
                        if (!Array.isArray(sch.studentIds)) sch.studentIds = [];
                        if (sch.studentIds.indexOf(newStdId) === -1) sch.studentIds.push(newStdId);
                    }
                });
                window.tsDB.set("schedules", schedules);
            }

            item.status = "Sudah Diterima";
            window.tsDB.set("students", students);
            window.tsDB.set("waitingList", list);
            window.tsApp.closeModal("modal-ts-dynamic");
            window.tsApp.toast(item.namaCalon + " resmi aktif!", "success");
            window.tsApp.updateAlertBadge();
            rerender();
        },

        deleteWaitingList: function(wlId) {
            var list = window.tsDB.get("waitingList") || [];
            window.tsApp.dialog("confirm", "Hapus Antrean", "Hapus dari Waiting List?", "", function(ok) {
                if (!ok) return;
                window.tsDB.set("waitingList", list.filter(function(x) { return x.id !== wlId; }));
                window.tsApp.updateAlertBadge();
                rerender();
            });
        },

        contactAlphaOrtuWa: function(studentId) {
            var s = (window.tsDB.get("students") || []).find(function(x) { return x.id === studentId; });
            if (!s) return;
            var alpha = window.tsDB.getStudentAlphaCount(s.id);
            window.tsApp.openWhatsApp(s.ortuWa, "Halo " + s.ortuNama + ",\nKami dari *Trika Sentia Learning Centre* mengonfirmasi ananda *" + s.nama + "* sudah tercatat Alpha *" + alpha + " kali*. Mohon informasinya apakah ada kendala jadwal yang bisa kami bantu.");
        },

        triggerPdfJadwalBulanan: function() {
            if (window.tsPdf && typeof window.tsPdf.printJadwalBulanan === "function") window.tsPdf.printJadwalBulanan();
        },

        toggleJadwalMoreMenu: function(e) {
            if (e) e.stopPropagation();
            var wrap = document.getElementById("ts-jadwal-more-wrap");
            if (!wrap) return;
            wrap.classList.toggle("open");
        },

        closeJadwalMoreMenu: function() {
            var wrap = document.getElementById("ts-jadwal-more-wrap");
            if (wrap) wrap.classList.remove("open");
        }
    };

    if (!window._tsJadwalMoreOutsideBound) {
        window._tsJadwalMoreOutsideBound = true;
        document.addEventListener("click", function(ev) {
            var wrap = document.getElementById("ts-jadwal-more-wrap");
            if (wrap && wrap.classList.contains("open") && !wrap.contains(ev.target)) {
                wrap.classList.remove("open");
            }
        });
    }

    // =====================================================================
    // BUILDER KALENDER JADWAL PER 15 MENIT (4 RUANGAN: VIVARA, FLORIA, SEMAYA, AKARA)
    // =====================================================================
    function buildScheduleCalendarHtml(schedules, progsMap, staffNameMap) {
        var esc = window.tsApp.escapeHtml;
        var canEdit = canManageAcademic();
        var cfg = window.tsDB.get("config") || {};
        var rooms = (Array.isArray(cfg.rooms) && cfg.rooms.length > 0) ? cfg.rooms.slice() : window.tsDB.DEFAULT_ROOMS.slice();
        var refDate = _calRefDate || window.tsApp.getTodayISO();
        var weekMap = window.tsDB.getWeekDateMap(refDate);

        // Gunakan sesi efektif minggu ini (sudah termasuk sesi pengganti / pindahan 1x)
        var effectiveWeek = window.tsDB.getEffectiveSessionsForWeek(refDate);
        effectiveWeek.forEach(function(s) { if (s.ruangan && rooms.indexOf(s.ruangan) === -1) rooms.push(s.ruangan); });

        var filtered = effectiveWeek.filter(function(s) {
            if (_calDay !== "ALL" && s.hari !== _calDay) return false;
            if (_calProgramId !== "ALL" && s.programId !== _calProgramId) return false;
            if (_calSesiFilter !== "ALL") {
                if (_calSesiFilter.indexOf("TYPE:") === 0) {
                    if ((s.jenisKelas || "Reguler") !== _calSesiFilter.slice(5)) return false;
                } else if (s.baseScheduleId !== _calSesiFilter) {
                    return false;
                }
            }
            if (_calTutor !== "ALL" && window.tsDB.getSlotTutors(s).indexOf(_calTutor) === -1) return false;
            return true;
        });

        var totalStartMin = 8 * 60, totalEndMin = 21 * 60;
        var slotCount = (totalEndMin - totalStartMin) / 15;
        var isSingleDay = _calDay !== "ALL";
        var ROOM_COL_W = 158;

        var columns = [];
        var headerBlockHtml = "";
        var boardStyle = "";

        if (isSingleDay) {
            columns = rooms.map(function(rm, rIdx) {
                return {
                    key: _calDay + "__" + rm,
                    day: _calDay,
                    dateStr: weekMap[_calDay] || refDate,
                    room: rm,
                    isDayEnd: (rIdx === rooms.length - 1),
                    dayIdx: 0
                };
            });
            var singleHeads = columns.map(function(col) {
                var cnt = filtered.filter(function(s) { return s.hari === col.day && s.ruangan === col.room; }).length;
                return '<div class="sched-cal-col-head">🏠 ' + esc(col.room) + ' <span style="font-size:10px; opacity:0.85;">(' + cnt + ')</span></div>';
            }).join("");
            headerBlockHtml = '<div class="sched-cal-header-row"><div class="sched-cal-time-head">Jam</div>' + singleHeads + '</div>';
        } else {
            // Mode SEMUA HARI: tampilkan setiap hari lengkap dengan sub-kolom semua ruangan (Vivara, Floria, Semaya, Akara)
            var daysList = filtered.some(function(s) { return s.hari === "Minggu"; })
                ? window.tsDB.DAYS_ORDER
                : window.tsDB.DAYS_ORDER.slice(0, 6);

            var dayGroupW = rooms.length * ROOM_COL_W;
            var dayGroupHeads = "";
            var roomSubHeads = "";

            daysList.forEach(function(d, dIdx) {
                var dDate = weekMap[d] || refDate;
                var dShort = window.tsApp.formatTanggalIndo(dDate).slice(0, 6);
                var dayCnt = filtered.filter(function(s) { return s.hari === d; }).length;
                var isLastDay = (dIdx === daysList.length - 1);

                dayGroupHeads +=
                    '<div class="sched-cal-day-group-head' + (dIdx % 2 === 1 ? ' is-alt' : '') + (!isLastDay ? ' has-day-sep' : '') + '" style="flex:0 0 ' + dayGroupW + 'px; width:' + dayGroupW + 'px;">' +
                        '<span>📅 ' + esc(d) + '</span> ' +
                        '<span style="font-size:10.5px; font-weight:600; opacity:0.88;">' + esc(dShort) + ' (' + dayCnt + ' sesi)</span>' +
                    '</div>';

                rooms.forEach(function(rm, rIdx) {
                    var isDayEnd = (rIdx === rooms.length - 1) && !isLastDay;
                    var rmCnt = filtered.filter(function(s) { return s.hari === d && s.ruangan === rm; }).length;
                    columns.push({
                        key: d + "__" + rm,
                        day: d,
                        dateStr: dDate,
                        room: rm,
                        isDayEnd: isDayEnd,
                        dayIdx: dIdx
                    });
                    roomSubHeads +=
                        '<div class="sched-cal-room-subhead' + (isDayEnd ? ' has-day-sep' : '') + '" style="flex:0 0 ' + ROOM_COL_W + 'px; width:' + ROOM_COL_W + 'px;">' +
                            '🏠 ' + esc(rm) + ' <span style="opacity:0.8;">(' + rmCnt + ')</span>' +
                        '</div>';
                });
            });

            boardStyle = ' style="width:max-content; min-width:100%;"';
            headerBlockHtml =
                '<div class="sched-cal-header-row"><div class="sched-cal-time-head">Hari</div>' + dayGroupHeads + '</div>' +
                '<div class="sched-cal-subhead-row"><div class="sched-cal-time-head sub">Jam</div>' + roomSubHeads + '</div>';
        }

        var axisHtml = "";
        for (var i = 0; i < slotCount; i++) {
            var curMin = totalStartMin + (i * 15), mod60 = curMin % 60;
            var tickCls = "sched-time-tick" + (mod60 === 0 ? " is-hour-start" : "") + (mod60 === 15 ? " half-line" : "") + (mod60 === 45 ? " hour-line" : "");
            axisHtml += '<div class="' + tickCls + '">' + window.tsDB.minutesToTime(curMin) + '</div>';
        }

        var colsHtml = columns.map(function(col) {
            var emptyCells = "";
            for (var r = 0; r < slotCount; r++) {
                var cMin = totalStartMin + (r * 15), cTime = window.tsDB.minutesToTime(cMin), modC = cMin % 60;
                var cCls = "sched-empty-cell" + (modC === 15 ? " half-line" : "") + (modC === 45 ? " hour-line" : "");
                var clickAttr = canEdit ? ' onclick="window.tsSiswaMutasi.openFormSlotJadwal(\'\', \'' + esc(col.day) + '\', \'' + cTime + '\', \'' + esc(col.room) + '\')"' : ' style="cursor:default;"';
                emptyCells += '<div class="' + cCls + '" data-hover-time="' + (canEdit ? '+ ' + cTime : '') + '"' + clickAttr + '></div>';
            }

            var colEvs = filtered.filter(function(s) { return s.hari === col.day && s.ruangan === col.room; });
            var blocks = assignOverlapColumns(colEvs).map(function(it) {
                var ev = it.ev;
                if (it.end <= totalStartMin || it.start >= totalEndMin) return "";
                var cSt = Math.max(it.start, totalStartMin), cEn = Math.min(it.end, totalEndMin);
                var topPx = ((cSt - totalStartMin) / 15) * ROW_HEIGHT_15M + 2;
                var heightPx = Math.max(58, ((cEn - cSt) / 15) * ROW_HEIGHT_15M - 4);
                var wPct = 100 / it.totalCols, lPct = it.col * wPct;
                var prog = progsMap[ev.programId];
                var progName = prog ? prog.nama : "Program";
                var gradeLbl = window.tsDB.getSessionGradeLabel(ev);
                var shortType = window.tsDB.formatShortClassType(ev.jenisKelas);
                var ovCls = ev.isOverride ? (ev.isSwapOverride ? " is-swap-session" : " is-override-session") : "";
                var colorCls = "col-" + (prog && prog.warnaTag ? prog.warnaTag : "orange") + ovCls + (ev.isCancelled ? " is-cancelled-session" : "");
                var q = window.tsDB.getSessionQuota(ev);
                var names = formatStaffNames(window.tsDB.getSlotTutors(ev), staffNameMap);

                var topRightPill = ev.isCancelled
                    ? '<span class="cancel-pill-tag">' + (ev.cancelMode === "auto" ? "Auto-Cancel" : "Cancel") + '</span>'
                    : (ev.isOverride
                        ? '<span class="' + (ev.isSwapOverride ? "swap-pill-tag" : "override-pill-tag") + '">' + (ev.isSwapOverride ? "Tukar" : "Ulang") + '</span>'
                        : '<span class="sched-ev-type-pill type-' + shortType.toLowerCase() + '">' + shortType + '</span>');

                var quotaPill = '<span class="sched-ev-quota' + (q.isFull ? ' is-full' : '') + '">' + (q.isFull ? 'FULL ' : '') + q.filled + '/' + q.max + '</span>';

                return '<div class="sched-event-block ' + colorCls + '" style="top:' + topPx + 'px; height:' + heightPx + 'px; left:calc(' + lPct + '% + 3px); width:calc(' + wPct + '% - 6px);" ' +
                    'onclick="event.stopPropagation(); window.tsSiswaMutasi.openSessionInfoModal(\'' + esc(ev.baseScheduleId) + '\', \'' + esc(ev.occurrenceDate) + '\', \'' + esc(ev.overrideId || '') + '\')" ' +
                    'title="' + esc(progName + (gradeLbl ? ' • ' + gradeLbl : '') + ' (' + (ev.jenisKelas || 'Reguler') + ') • ' + names + ' • ' + q.filled + '/' + q.max + ' siswa') + '">' +
                    '<div class="sched-ev-head">' +
                        '<span class="sched-ev-time-txt">' + esc(ev.jamMulai) + '–' + window.tsDB.getSlotEndTime(ev) + '</span>' +
                        topRightPill +
                    '</div>' +
                    '<div class="sched-ev-prog">' + esc(progName) + '</div>' +
                    (gradeLbl ? '<div class="sched-ev-grade">' + esc(gradeLbl) + '</div>' : '') +
                    '<div class="sched-ev-foot">' +
                        '<span class="sched-ev-tutor">' + esc(names) + '</span>' +
                        quotaPill +
                    '</div>' +
                '</div>';
            }).join("");

            var colCls = "sched-cal-col" + (!isSingleDay && col.dayIdx % 2 === 1 ? " is-day-alt" : "") + (!isSingleDay && col.isDayEnd ? " has-day-sep" : "");
            var colStyle = !isSingleDay ? (' style="flex:0 0 ' + ROOM_COL_W + 'px; width:' + ROOM_COL_W + 'px; min-width:' + ROOM_COL_W + 'px;"') : '';
            return '<div class="' + colCls + '"' + colStyle + '>' + emptyCells + blocks + '</div>';
        }).join("");

        return '' +
            '<div class="sched-cal-shell">' +
                '<div class="sched-cal-legend">' +
                    '<div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">' +
                        '<b>' + (isSingleDay ? '📅 ' + esc(_calDay) + ', ' + window.tsApp.formatTanggalIndo(weekMap[_calDay] || refDate) : '📅 Minggu: ' + window.tsApp.formatTanggalIndo(weekMap["Senin"]) + ' – ' + window.tsApp.formatTanggalIndo(weekMap["Sabtu"]) + ' (Geser kanan ➔ lihat hari &amp; ruang lain)') + '</b>' +
                        '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsSiswaMutasi.shiftCalendarWeek(-7)">◀ Minggu Lalu</button>' +
                        '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsSiswaMutasi.setCalendarFilter(null,null,null,null, window.tsApp.getTodayISO())">Minggu Ini</button>' +
                        '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsSiswaMutasi.shiftCalendarWeek(7)">Minggu Depan ▶</button>' +
                    '</div>' +
                    '<div style="display:flex; gap:5px; flex-wrap:wrap;"><span class="override-pill-tag">🔄 Rencana Ulang</span><span class="swap-pill-tag">🔄 Tukar Jadwal</span><span class="ts-badge ts-badge-red">Calistung</span><span class="ts-badge ts-badge-brown">English</span><span class="ts-badge ts-badge-orange">SD</span><span class="ts-badge ts-badge-green">SMP</span><span class="ts-badge ts-badge-blue">SMA</span><span class="ts-badge" style="background:#F3E8FF; color:#6B21A8; border:1px solid #D8B4FE;">TKA SD/SMP</span></div>' +
                '</div>' +
                '<div class="sched-cal-scroll"><div class="sched-cal-board"' + boardStyle + '>' +
                    headerBlockHtml +
                    '<div class="sched-cal-body-row"><div class="sched-cal-time-axis">' + axisHtml + '</div>' + colsHtml + '</div>' +
                '</div></div>' +
            '</div>';
    }

    // =====================================================================
    // RENDERER UTAMA TAB AKADEMIK & JADWAL
    // =====================================================================
    window.renderTabSiswaMutasi = function(container) {
        if (!container) return;
        var esc = window.tsApp.escapeHtml;
        var canEdit = canManageAcademic();
        var canTutor = canEditTutor();
        var cfg = window.tsDB.get("config") || {};
        var threshold = Number(cfg.alphaThreshold) || 5;

        if (!canTutor && _subTab === "tutor") _subTab = "siswa";

        var students = window.tsDB.get("students") || [];
        var tutors = window.tsDB.get("tutors") || [];
        var schedules = window.tsDB.get("schedules") || [];
        var programs = window.tsDB.get("programs") || [];
        var waitingList = window.tsDB.get("waitingList") || [];
        var tutorAtt = window.tsDB.get("tutorAttendance") || [];

        var progsMap = getProgramsMap();
        var staffNameMap = window.tsDB.getStaffNameMap();
        var assignableStaff = window.tsDB.getAllAssignableStaff();

        var activeStudentsCount = students.filter(function(s) { return s.status === "Aktif"; }).length;
        var waitingPendingCount = waitingList.filter(function(w) { return w.status !== "Sudah Diterima"; }).length;
        var redAlertStudents = students.filter(function(s) { return s.status === "Aktif" && window.tsDB.getStudentAlphaCount(s.id) >= threshold; });

        var isMgr = window.tsAuth.hasRole("manager");
        var usersAll = window.tsDB.get("users") || {};
        var staffCountBadge = isMgr
            ? Object.keys(usersAll).filter(function(k) { return usersAll[k].role !== "manager"; }).length
            : tutors.length;

        var cutiStudentsCount = students.filter(function(s) { return s.status === "Cuti"; }).length;
        var allStaffCount = Object.keys(usersAll).filter(function(k) { return usersAll[k] && usersAll[k].role !== "manager"; }).length;
        var subTabsHtml =
            '<div class="portal-subtabs">' +
                '<button type="button" class="portal-subtab-btn' + (_subTab === "jadwal" ? " active" : "") + '" onclick="window.tsSiswaMutasi.setSubTab(\'jadwal\')">📅 Jadwal <span class="portal-subtab-count">' + schedules.length + '</span></button>' +
                '<button type="button" class="portal-subtab-btn' + (_subTab === "siswa" ? " active" : "") + '" onclick="window.tsSiswaMutasi.setSubTab(\'siswa\')">👨‍🎓 Siswa <span class="portal-subtab-count">' + activeStudentsCount + '</span></button>' +
                (canTutor ? '<button type="button" class="portal-subtab-btn' + (_subTab === "tutor" ? " active" : "") + '" onclick="window.tsSiswaMutasi.setSubTab(\'tutor\')">👩‍🏫 Tutor &amp; Staf <span class="portal-subtab-count">' + allStaffCount + '</span></button>' : '') +
                '<button type="button" class="portal-subtab-btn' + (_subTab === "waiting" ? " active" : "") + '" onclick="window.tsSiswaMutasi.setSubTab(\'waiting\')">⏳ Antrean' + (waitingPendingCount > 0 ? ' <span class="portal-subtab-count">' + waitingPendingCount + '</span>' : '') + '</button>' +
                '<button type="button" class="portal-subtab-btn' + (_subTab === "cuti" ? " active" : "") + '" onclick="window.tsSiswaMutasi.setSubTab(\'cuti\')">🏖️ Cuti' + (cutiStudentsCount > 0 ? ' <span class="portal-subtab-count">' + cutiStudentsCount + '</span>' : '') + '</button>' +
                '<button type="button" class="portal-subtab-btn' + (_subTab === "mutasi" ? " active" : "") + '" onclick="window.tsSiswaMutasi.setSubTab(\'mutasi\')">🔄 Mutasi' + (redAlertStudents.length > 0 ? ' <span class="portal-subtab-count danger">!' + redAlertStudents.length + '</span>' : '') + '</button>' +
            '</div>';

        var bodyHtml = "";

        // --- SUB-TAB 1: DATA SISWA (2 RUANG: BIMBEL REGULER & BIMBEL KHUSUS 12x PERTEMUAN) ---
        if (_subTab === "siswa") {
            var allowAddSiswa = canAddSiswa();
            var allowEditSiswa = canEditSiswa();
            var isKhususRoom = (_siswaRoomTab === "khusus");

            var regActiveCnt = students.filter(function(s) { return s.status === "Aktif" && !s.isBimbelKhusus; }).length;
            var khususActiveCnt = students.filter(function(s) { return s.status === "Aktif" && Boolean(s.isBimbelKhusus); }).length;

            var roomSwitcherHtml =
                '<div style="display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:10px; margin-bottom:14px;">' +
                    '<button type="button" onclick="window.tsSiswaMutasi.setSiswaRoomTab(\'reguler\')" style="text-align:left; padding:12px 15px; border-radius:14px; cursor:pointer; display:flex; justify-content:space-between; align-items:center; gap:8px; transition:0.15s; border:2px solid ' + (!isKhususRoom ? 'var(--ts-orange); background:#FFF4E5;' : 'var(--ts-border); background:#fff;') + '">' +
                        '<div>' +
                            '<div style="font-size:14.5px; font-weight:800; color:var(--ts-brown);">🏫 Bimbel Reguler</div>' +
                            '<div class="ts-text-muted" style="font-size:11.5px;">Sistem pembayaran SPP bulanan standar</div>' +
                        '</div>' +
                        '<span class="ts-badge ' + (!isKhususRoom ? 'ts-badge-orange' : 'ts-badge-brown') + '">' + regActiveCnt + ' Aktif</span>' +
                    '</button>' +
                    '<button type="button" onclick="window.tsSiswaMutasi.setSiswaRoomTab(\'khusus\')" style="text-align:left; padding:12px 15px; border-radius:14px; cursor:pointer; display:flex; justify-content:space-between; align-items:center; gap:8px; transition:0.15s; border:2px solid ' + (isKhususRoom ? '#7C3AED; background:#F5F3FF;' : 'var(--ts-border); background:#fff;') + '">' +
                        '<div>' +
                            '<div style="font-size:14.5px; font-weight:800; color:' + (isKhususRoom ? '#5B21B6' : 'var(--ts-brown)') + ';">⭐ Bimbel Khusus (12x Pertemuan)</div>' +
                            '<div class="ts-text-muted" style="font-size:11.5px;">Hitung per 12x sesi berjalan • Pengingat SPP di ke-11</div>' +
                        '</div>' +
                        '<span class="ts-badge" style="background:' + (isKhususRoom ? '#7C3AED; color:#fff;' : '#F3E8FF; color:#6B21A8;') + '">' + khususActiveCnt + ' Aktif</span>' +
                    '</button>' +
                '</div>';

            var progFilterOpts = '<option value="ALL">Semua Program</option>' + programs.map(function(p) {
                return '<option value="' + esc(p.id) + '"' + (_filterProgram === p.id ? " selected" : "") + '>' + esc(p.nama) + '</option>';
            }).join("");

            var filteredSiswa = students.filter(function(s) {
                if (isKhususRoom && !s.isBimbelKhusus) return false;
                if (!isKhususRoom && s.isBimbelKhusus) return false;
                if (_filterStatusSiswa !== "ALL" && s.status !== _filterStatusSiswa) return false;
                if (_filterProgram !== "ALL" && s.programId !== _filterProgram) return false;
                if (_searchSiswa && s.nama.toLowerCase().indexOf(_searchSiswa.toLowerCase()) === -1) return false;
                return true;
            });

            var alphaRes = window.tsDB.get("alphaResolutions") || {};
            var rowsHtml = filteredSiswa.map(function(s, idx) {
                var p = progsMap[s.programId];
                var alpha = window.tsDB.getStudentAlphaCount(s.id);
                var isResolved = (alphaRes[s.id] && alphaRes[s.id].alphaCount === alpha);
                var isRed = s.status === "Aktif" && alpha >= threshold && !isResolved;
                var sesiList = getStudentScheduleSummaries(s.id, schedules, progsMap);

                var progressColHtml = "";
                if (isKhususRoom) {
                    var progK = (typeof window.tsDB.getKhususStudentProgress === "function") ? window.tsDB.getKhususStudentProgress(s.id) : null;
                    var actPkg = progK ? progK.activePkg : { pkgNum: 1, count: 0, periodLabel: "-", isPaid: false };
                    var pctK = Math.min(100, Math.round((actPkg.count / 12) * 100));
                    var needRem = Boolean(progK && progK.needReminder);

                    progressColHtml =
                        '<td>' +
                            '<div style="display:flex; align-items:center; gap:5px; flex-wrap:wrap; margin-bottom:3px;">' +
                                '<button type="button" class="ts-btn ' + (needRem ? 'ts-btn-danger' : 'ts-btn-outline') + ' ts-btn-xs" onclick="window.tsSiswaMutasi.openKhususProgressModal(\'' + esc(s.id) + '\')" title="Klik untuk rincian tanggal pertemuan">' +
                                    '📊 ' + actPkg.count + ' / 12' + (needRem ? ' 🔔' : '') +
                                '</button>' +
                                '<span class="ts-badge ' + (actPkg.isPaid ? 'ts-badge-green' : 'ts-badge-orange') + '" style="font-size:10px;">Paket ' + actPkg.pkgNum + (actPkg.isPaid ? ' ✓' : '') + '</span>' +
                            '</div>' +
                            '<div class="portal-quota-bar" style="width:120px; height:6px;"><div class="portal-quota-fill ' + (actPkg.count >= 11 ? 'warn' : '') + '" style="width:' + pctK + '%;"></div></div>' +
                            '<div class="ts-text-muted" style="font-size:10.5px; margin-top:2px;">' + esc(actPkg.periodLabel) + '</div>' +
                        '</td>';
                }

                return '<tr class="' + (isRed ? "row-alert-red" : "") + '">' +
                    '<td>' + (idx + 1) + '</td>' +
                    '<td>' +
                        '<strong>' + esc(s.nama) + '</strong> ' +
                        (isKhususRoom ? '<span class="ts-badge" style="background:#F3E8FF; color:#6B21A8; font-size:10px;">⭐ Khusus</span>' : '') +
                        (isRed ? ' <span class="ts-badge ts-badge-red">🚨 Alpha ' + alpha + 'x</span>' : '') +
                        '<div class="ts-text-muted" style="font-size:11.5px;">Ortu: ' + esc(s.ortuNama) + ' (' + esc(s.ortuWa) + ')</div>' +
                        (s.catatanKhusus ? '<div style="margin-top:4px; font-size:11px; background:#FFF4E5; color:#8A4300; border:1px solid #F9CEA0; padding:3px 7px; border-radius:7px;">📌 ' + esc(s.catatanKhusus) + '</div>' : '') +
                    '</td>' +
                    '<td style="font-size:12px;">' +
                        '<div>🏫 <b>' + esc(s.sekolah || "-") + '</b></div>' +
                        '<div class="ts-text-muted" style="font-size:11px;">📍 ' + esc(s.alamat || "-") + '</div>' +
                    '</td>' +
                    '<td><strong>' + esc(p ? p.nama : "-") + '</strong>' + (s.jenjang ? ' <span class="ts-badge ts-badge-blue" style="font-size:10px;">🎓 ' + esc(s.jenjang) + '</span>' : '') + ' <span class="ts-badge ts-badge-brown" style="font-size:10px;">' + esc(s.jenisKelas || "Reguler") + '</span>' + (typeof window.tsDB.getStudentTarifFromBrosur === "function" ? ' <span class="ts-badge ts-badge-green" style="font-size:10px;">💰 ' + window.tsApp.formatRupiah(window.tsDB.getStudentTarifFromBrosur(s)) + '</span>' : '') + '<div class="ts-text-muted" style="font-size:11px; margin-top:2px;">' + (sesiList.length > 0 ? esc(sesiList.join(", ")) : "Belum masuk sesi") + '</div></td>' +
                    progressColHtml +
                    '<td>' + window.tsApp.formatTanggalIndo(s.tglMasuk) + '</td>' +
                    '<td>' + (s.tglKeluar ? window.tsApp.formatTanggalIndo(s.tglKeluar) : "-") + '</td>' +
                    '<td><span class="ts-badge ' + (s.status === "Aktif" ? "ts-badge-green" : "ts-badge-brown") + '">' + esc(s.status) + '</span></td>' +
                    '<td>' +
                        (allowEditSiswa
                            ? '<div style="display:flex; gap:5px; flex-wrap:wrap;">' +
                                '<button type="button" class="ts-btn ts-btn-gold ts-btn-xs" onclick="window.tsSiswaMutasi.toggleStudentKhususRoom(\'' + esc(s.id) + '\')" title="Pindah antara Bimbel Reguler &amp; Bimbel Khusus">' + (isKhususRoom ? '🏫 Reguler' : '⭐ Khusus') + '</button>' +
                                '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsSiswaMutasi.openFormSiswa(\'' + esc(s.id) + '\')">✏️ Edit</button>' +
                                '<button type="button" class="ts-btn ts-btn-danger ts-btn-xs" onclick="window.tsSiswaMutasi.deleteSiswa(\'' + esc(s.id) + '\')">🗑️</button>' +
                              '</div>'
                            : '<span class="ts-text-muted" style="font-size:11px;">🔒 Lihat Saja</span>') +
                    '</td>' +
                '</tr>';
            }).join("");

            var infoKhususBar = isKhususRoom
                ? '<div style="background:#F5F3FF; border:1px solid #C4B5FD; border-left:4px solid #7C3AED; border-radius:12px; padding:10px 14px; margin-bottom:12px; font-size:12px; color:#4C1D95;">' +
                    '⭐ <b>Aturan Bimbel Khusus (12x Pertemuan):</b> Pertemuan dihitung otomatis jika tutor <b>Check-in &amp; mengisi Presensi</b> pada tanggal kelas. Siswa yang Hadir, Sakit, Izin, maupun Alpha saat kelas berjalan tetap dihitung 1 pertemuan. Pengingat SPP otomatis muncul ke Admin &amp; Manager pada pertemuan ke-11.' +
                  '</div>'
                : '';

            bodyHtml =
                roomSwitcherHtml +
                infoKhususBar +
                '<div class="portal-toolbar">' +
                    '<div class="portal-toolbar-filters">' +
                        '<input type="text" id="ts-siswa-search-inp" class="ts-input" placeholder="🔍 Cari nama siswa..." value="' + esc(_searchSiswa) + '" oninput="window.tsSiswaMutasi.onSearchSiswaLive(this.value)">' +
                        '<select class="ts-select" onchange="window.tsSiswaMutasi.setFilterSiswa(null, this.value, null)">' + progFilterOpts + '</select>' +
                        '<select class="ts-select" onchange="window.tsSiswaMutasi.setFilterSiswa(null, null, this.value)"><option value="Aktif"' + (_filterStatusSiswa === "Aktif" ? " selected" : "") + '>Siswa Aktif</option><option value="Cuti"' + (_filterStatusSiswa === "Cuti" ? " selected" : "") + '>Sedang Cuti</option><option value="Keluar"' + (_filterStatusSiswa === "Keluar" ? " selected" : "") + '>Keluar</option><option value="ALL"' + (_filterStatusSiswa === "ALL" ? " selected" : "") + '>Semua</option></select>' +
                    '</div>' +
                    '<div class="portal-toolbar-actions">' +
                        (allowEditSiswa ? '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsImport && window.tsImport.openModal(\'siswa\')">📥 Import</button>' : '') +
                        (allowAddSiswa ? '<button type="button" class="ts-btn ts-btn-primary ts-btn-sm" onclick="window.tsSiswaMutasi.openFormSiswa(\'\', ' + (isKhususRoom ? 'true' : 'false') + ')">➕ Tambah Siswa' + (isKhususRoom ? ' Khusus' : '') + '</button>' : '') +
                    '</div>' +
                '</div>' +
                '<div class="ts-table-wrap"><table class="ts-table"><thead><tr><th>No</th><th>Nama Siswa, Wali &amp; Catatan</th><th>Sekolah &amp; Alamat</th><th>Program, Kelas &amp; Sesi</th>' + (isKhususRoom ? '<th>Progres (12x)</th>' : '') + '<th>Tgl Masuk</th><th>Tgl Keluar</th><th>Status</th><th>Aksi</th></tr></thead><tbody>' +
                (rowsHtml || '<tr><td colspan="' + (isKhususRoom ? 9 : 8) + '" class="ts-text-center" style="padding:24px;">Belum ada data siswa di ruang ' + (isKhususRoom ? 'Bimbel Khusus' : 'Bimbel Reguler') + '.</td></tr>') + '</tbody></table></div>';
        }

        // --- SUB-TAB 2: DATA TUTOR & STAF (TERMASUK MS ALIFA & MS NADIA + TOMBOL HAPUS) ---
        else if (_subTab === "tutor" && canTutor) {
            var tutMapByUser = {};
            tutors.forEach(function(t) { tutMapByUser[t.username] = t; });

            var displayStaff = [];
            var seenUsers = {};
            Object.keys(usersAll).forEach(function(k) {
                var u = usersAll[k];
                if (!u || u.role === "manager") return;
                seenUsers[k] = true;
                var tRec = tutMapByUser[k] || {};
                displayStaff.push({
                    username: k,
                    nama: u.nama || tRec.nama || k,
                    nickname: u.nickname || tRec.nickname || "",
                    gender: u.gender || tRec.gender || "P",
                    role: u.role || "tutor",
                    spesialisasi: tRec.spesialisasi || (u.role === "admin" ? "Administrasi & Pengajar" : (u.role === "fulltimer" ? "Full Timer & Pengajar" : "-")),
                    phone: tRec.phone || u.phone || "-",
                    tglMulai: tRec.tglMulai || "-",
                    tglOff: tRec.tglOff || "",
                    status: u.active === false ? "Off" : (tRec.status || "Aktif"),
                    workSchedule: u.workSchedule || null,
                    workDays: Array.isArray(u.workDays) ? u.workDays : [],
                    workStart: u.workStart || "",
                    checkoutTime: u.checkoutTime || ""
                });
            });
            tutors.forEach(function(t) {
                if (t && t.username && !seenUsers[t.username]) {
                    displayStaff.push(Object.assign({ role: "tutor", workSchedule: null, workDays: [], workStart: "", checkoutTime: "" }, t));
                }
            });

            var meNow = window.tsAuth.getUser();
            var tutRows = displayStaff.map(function(t, idx) {
                var totalSesi = 0;
                tutorAtt.forEach(function(rec) { if (rec.tutorUsername === t.username) totalSesi += (Number(rec.sesiValue) || 0); });
                var jmlSlot = schedules.filter(function(sch) { return window.tsDB.getSlotTutors(sch).indexOf(t.username) !== -1; }).length;
                var roleLabel = t.role === "admin" ? "Admin" : (t.role === "fulltimer" ? "Full Timer" : "Tutor");
                var summaryLines = (t.role === "admin" || t.role === "fulltimer") ? window.tsDB.formatUserWorkSummary(t) : [];
                var jamKerjaHtml = (t.role === "admin" || t.role === "fulltimer")
                    ? summaryLines.map(function(ln) { return '<div style="font-size:11.5px; font-weight:700; color:var(--ts-brown);">' + esc(ln) + '</div>'; }).join("")
                    : '<span class="ts-text-muted" style="font-size:11.5px;">Part-Time (' + jmlSlot + ' sesi/mgg)</span>';
                var canDelThis = !(meNow && meNow.username === t.username);

                var greetBadge = typeof window.tsDB.getStaffGreetingName === "function" ? window.tsDB.getStaffGreetingName(t) : t.nama;
                return '<tr>' +
                    '<td>' + (idx + 1) + '</td>' +
                    '<td><strong>' + esc(t.nama) + '</strong> <span class="ts-badge ts-badge-orange" style="font-size:10px;">' + esc(greetBadge) + '</span> <span class="ts-badge ts-badge-brown" style="font-size:10px;">' + roleLabel + '</span><div class="ts-text-muted" style="font-size:11.5px;">User: <code>' + esc(t.username) + '</code> • ' + (t.gender === "L" ? "Laki-laki" : "Perempuan") + ' • WA: ' + esc(t.phone) + '</div></td>' +
                    '<td>' + esc(t.spesialisasi) + '</td>' +
                    '<td>' + jamKerjaHtml + '</td>' +
                    '<td>' + (t.tglMulai !== "-" ? window.tsApp.formatTanggalIndo(t.tglMulai) : "-") + (t.tglOff ? '<div class="ts-text-muted" style="font-size:10.5px;">Off: ' + window.tsApp.formatTanggalIndo(t.tglOff) + '</div>' : '') + '</td>' +
                    '<td><span class="ts-badge ts-badge-blue">' + totalSesi + ' Sesi</span></td>' +
                    '<td><span class="ts-badge ' + (t.status === "Aktif" ? "ts-badge-green" : "ts-badge-brown") + '">' + esc(t.status) + '</span></td>' +
                    '<td><div style="display:flex; gap:5px;">' +
                        '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsSiswaMutasi.openFormTutor(\'' + esc(t.username) + '\')">✏️ Edit</button>' +
                        (canDelThis ? '<button type="button" class="ts-btn ts-btn-danger ts-btn-xs" onclick="window.tsSiswaMutasi.deleteTutor(\'' + esc(t.username) + '\')" title="Hapus Data Tutor/Staf">🗑️</button>' : '') +
                    '</div></td>' +
                '</tr>';
            }).join("");

            bodyHtml =
                '<div class="portal-toolbar"><div><strong>Daftar Tutor, Full Timer, &amp; Admin</strong><div class="ts-text-muted" style="font-size:12px;">Seluruh pengajar &amp; staf aktif otomatis tampil di sini. Username dapat diubah langsung melalui tombol Edit.</div></div><div class="portal-toolbar-actions"><button type="button" class="ts-btn ts-btn-brown ts-btn-sm" onclick="window.tsAbsensiJurnal && window.tsAbsensiJurnal.openRekapPresensiHub()">📊 Rekap Presensi Mengajar</button><button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsImport && window.tsImport.openModal(\'tutor\')">📥 Import</button><button type="button" class="ts-btn ts-btn-primary ts-btn-sm" onclick="window.tsSiswaMutasi.openFormTutor()">➕ Tambah Tutor / Staf</button></div></div>' +
                '<div class="ts-table-wrap"><table class="ts-table"><thead><tr><th>No</th><th>Nama &amp; Peran</th><th>Spesialisasi</th><th>Jam Kerja / Sesi</th><th>Mulai / Off</th><th>Rekap</th><th>Status</th><th>Aksi</th></tr></thead><tbody>' +
                (tutRows || '<tr><td colspan="8" class="ts-text-center" style="padding:24px;">Belum ada data.</td></tr>') + '</tbody></table></div>';
        }

        // --- SUB-TAB 3: JADWAL & KUOTA (4 DROPDOWN + TAMBAH SESI + PER PROGRAM) ---
        else if (_subTab === "jadwal") {
            var dayOpts = '<option value="ALL"' + (_calDay === "ALL" ? " selected" : "") + '>📅 Hari</option>' + window.tsDB.DAYS_ORDER.map(function(d) {
                return '<option value="' + d + '"' + (_calDay === d ? " selected" : "") + '>🗓️ ' + d + ' (Per Ruang)</option>';
            }).join("");

            var progOpts = '<option value="ALL"' + (_calProgramId === "ALL" ? " selected" : "") + '>⭐ Program</option>' + programs.map(function(p) {
                return '<option value="' + esc(p.id) + '"' + (_calProgramId === p.id ? " selected" : "") + '>' + esc(p.nama) + '</option>';
            }).join("");

            // Dropdown Sesi: Jenis Kelas (Reguler/Privat/Intensif) + Sesi Spesifik
            var sesiForProg = schedules.filter(function(s) { return _calProgramId === "ALL" || s.programId === _calProgramId; }).sort(function(a, b) {
                var d = window.tsDB.DAYS_ORDER.indexOf(a.hari) - window.tsDB.DAYS_ORDER.indexOf(b.hari);
                return d !== 0 ? d : (window.tsDB.timeToMinutes(a.jamMulai) - window.tsDB.timeToMinutes(b.jamMulai));
            });

            var sesiOpts = '<option value="ALL"' + (_calSesiFilter === "ALL" ? " selected" : "") + '>🎯 Sesi</option>' +
                '<optgroup label="Filter Jenis Kelas">' +
                    window.tsDB.CLASS_TYPES.map(function(jt) {
                        var v = "TYPE:" + jt;
                        return '<option value="' + v + '"' + (_calSesiFilter === v ? " selected" : "") + '>🏷️ Kelas ' + jt + '</option>';
                    }).join("") +
                '</optgroup>' +
                '<optgroup label="Pilih Sesi Spesifik">' +
                    sesiForProg.map(function(s) {
                        return '<option value="' + esc(s.id) + '"' + (_calSesiFilter === s.id ? " selected" : "") + '>' + esc(s.hari.slice(0, 3) + " " + s.jamMulai + " • " + window.tsDB.getScheduleLabel(s) + " (" + s.ruangan + ")") + '</option>';
                    }).join("") +
                '</optgroup>';

            var staffOpts = '<option value="ALL"' + (_calTutor === "ALL" ? " selected" : "") + '>👩‍🏫 Pengajar</option>' + assignableStaff.map(function(s) {
                var rLbl = s.role === "manager" ? "Manager" : (s.role === "fulltimer" ? "Full Timer" : (s.role === "admin" ? "Admin" : "Tutor"));
                return '<option value="' + esc(s.username) + '"' + (_calTutor === s.username ? " selected" : "") + '>' + esc(s.nama) + ' (' + rLbl + ')</option>';
            }).join("");

            // Daftar Kuota Per Program di bagian bawah (bisa difilter per program)
            var visibleProgCards = programs.filter(function(p) {
                return _progCardFilter === "ALL" || p.id === _progCardFilter;
            });
            var progCardFilterOpts = '<option value="ALL"' + (_progCardFilter === "ALL" ? " selected" : "") + '>⭐ Semua Program</option>' + programs.map(function(p) {
                return '<option value="' + esc(p.id) + '"' + (_progCardFilter === p.id ? " selected" : "") + '>' + esc(p.nama) + '</option>';
            }).join("");

            var progCards = visibleProgCards.map(function(p) {
                var q = window.tsDB.getProgramQuota(p.id);
                var pct = Math.min(100, Math.round((q.filled / Math.max(1, q.max)) * 100));
                var pSlots = schedules.filter(function(s) { return s.programId === p.id; }).sort(function(a, b) {
                    var d = window.tsDB.DAYS_ORDER.indexOf(a.hari) - window.tsDB.DAYS_ORDER.indexOf(b.hari);
                    return d !== 0 ? d : (window.tsDB.timeToMinutes(a.jamMulai) - window.tsDB.timeToMinutes(b.jamMulai));
                });

                var activeInP = students.filter(function(st) { return st.status === "Aktif" && st.programId === p.id; });
                var cntReg = activeInP.filter(function(st) { return (st.jenisKelas || "Reguler") === "Reguler"; }).length;
                var cntPriv = activeInP.filter(function(st) { return st.jenisKelas === "Privat"; }).length;
                var cntInt = activeInP.filter(function(st) { return st.jenisKelas === "Intensif"; }).length;

                var slotBadges = pSlots.map(function(s) {
                    var sq = window.tsDB.getSessionQuota(s);
                    return '<span class="ts-badge ' + (sq.isFull ? "ts-badge-red" : "ts-badge-brown") + '" style="font-size:10.5px; cursor:pointer;" ' +
                        'onmouseenter="window.tsSiswaMutasi.startSesiHover(\'' + esc(s.id) + '\', this)" ' +
                        'onmouseleave="window.tsSiswaMutasi.cancelSesiHover()" ' +
                        'onclick="window.tsSiswaMutasi.openFormSlotJadwal(\'' + esc(s.id) + '\')">' +
                        esc(s.hari.slice(0, 3) + " " + s.jamMulai + " • " + s.jenisKelas + " (" + s.ruangan + ") " + sq.filled + "/" + sq.max) +
                    '</span>';
                }).join(" ");

                var statusLabel = q.isFull
                    ? "🔴 Semua Sesi FULL"
                    : ("🟢 " + (q.sessionsCount > 0 ? (q.openSessions + "/" + q.sessionsCount + " Sesi Tersedia") : "Available"));
                return '<div class="portal-class-card' + (q.isFull ? " is-full" : "") + '">' +
                    '<div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">' +
                        '<div><span class="ts-badge ts-badge-orange" style="margin-bottom:4px;">' + esc(p.jenjang) + '</span><h4 style="margin:0; font-size:17px;">⭐ ' + esc(p.nama) + '</h4></div>' +
                        '<span class="ts-badge ' + (q.isFull ? "ts-badge-red" : "ts-badge-green") + '">' + statusLabel + '</span>' +
                    '</div>' +
                    '<div style="font-size:12px; color:var(--ts-muted);">Reguler: <b>' + cntReg + '</b> • Privat: <b>' + cntPriv + '</b> • Intensif: <b>' + cntInt + '</b> • ' + (q.fullSessions > 0 ? '<b style="color:#B83227;">' + q.fullSessions + ' sesi penuh</b>' : pSlots.length + ' sesi/minggu') + '</div>' +
                    '<div style="display:flex; flex-wrap:wrap; gap:5px;">' + (slotBadges || '<span class="ts-text-muted" style="font-size:11.5px;">Belum ada sesi terjadwal.</span>') + '</div>' +
                    '<div><div style="display:flex; justify-content:space-between; font-size:12px; font-weight:700;"><span>Total Kursi Sesi Terisi (Sisa ' + (q.openSeats || 0) + ' kursi)</span><span>' + q.filled + ' / ' + q.max + '</span></div><div class="portal-quota-bar"><div class="portal-quota-fill ' + (q.isFull ? "full" : "") + '" style="width:' + pct + '%;"></div></div></div>' +
                    '<div style="display:flex; gap:6px; flex-wrap:wrap;">' +
                        '<button type="button" class="ts-btn ts-btn-primary ts-btn-xs" style="flex:1;" onclick="window.tsSiswaMutasi.focusProgramOnCalendar(\'' + esc(p.id) + '\')">🔍 Fokus di Kalender</button>' +
                        '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsSiswaMutasi.openProgramQuotaModal(\'' + esc(p.id) + '\')">🔢 Kuota</button>' +
                    '</div>' +
                '</div>';
            }).join("");

            bodyHtml =
                '<div id="ts-jadwal-calendar-top" class="portal-toolbar jadwal-toolbar-1row">' +
                    '<div class="portal-toolbar-filters">' +
                        '<select class="ts-select" onchange="window.tsSiswaMutasi.setCalendarFilter(this.value, null, null, null)">' + dayOpts + '</select>' +
                        '<select class="ts-select" onchange="window.tsSiswaMutasi.setCalendarFilter(null, this.value, null, null)">' + progOpts + '</select>' +
                        '<select class="ts-select" onchange="window.tsSiswaMutasi.setCalendarFilter(null, null, this.value, null)">' + sesiOpts + '</select>' +
                        '<select class="ts-select" onchange="window.tsSiswaMutasi.setCalendarFilter(null, null, null, this.value)">' + staffOpts + '</select>' +
                    '</div>' +
                    '<div class="portal-toolbar-actions">' +
                        '<button type="button" class="ts-btn ts-btn-success ts-btn-xs" onclick="window.tsAbsensiJurnal && window.tsAbsensiJurnal.openPresensiHub()" title="Presensi Mengajar">📝 Presensi</button>' +
                        (canEdit ? '<button type="button" class="ts-btn ts-btn-primary ts-btn-xs" onclick="window.tsSiswaMutasi.openFormSlotJadwal()" title="Tambah Sesi Baru">➕ Sesi</button>' : '') +
                        '<button type="button" class="ts-btn ts-btn-gold ts-btn-xs" onclick="window.tsSiswaMutasi.openSwapScheduleModal()" title="Ajukan Tukar Jadwal">🔄 Tukar</button>' +
                        '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsSiswaMutasi.openSwapHistoryModal()" title="Riwayat Tukar Jadwal">📋 Riwayat</button>' +
                        (canEdit ? '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsImport && window.tsImport.openModal(\'jadwal\')" title="Import Jadwal Excel/PDF">📥 Import</button>' : '') +
                        '<button type="button" class="ts-btn ts-btn-brown ts-btn-xs" onclick="window.tsSiswaMutasi.triggerPdfJadwalBulanan()" title="Cetak PDF Jadwal">🖨️ PDF</button>' +
                    '</div>' +
                '</div>' +
                buildScheduleCalendarHtml(schedules, progsMap, staffNameMap) +
                '<div style="display:flex; justify-content:space-between; align-items:center; margin:6px 0 12px; flex-wrap:wrap; gap:8px;">' +
                    '<h3 style="margin:0; font-size:16.5px;">⭐ Daftar Program &amp; Kuota <small class="ts-text-muted" style="font-weight:600; font-size:11.5px;">(Hover 1 detik pada label sesi untuk detail siswa)</small></h3>' +
                    '<div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">' +
                        '<select class="ts-select" style="width:auto; min-width:165px; padding:6px 10px; font-size:12px;" onchange="window.tsSiswaMutasi.setProgCardFilter(this.value)">' + progCardFilterOpts + '</select>' +
                        (_calProgramId !== "ALL" || _calDay !== "ALL" || _calSesiFilter !== "ALL" || _calTutor !== "ALL"
                            ? '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsSiswaMutasi.setCalendarFilter(\'ALL\',\'ALL\',\'ALL\',\'ALL\')">🔄 Reset Kalender</button>'
                            : '') +
                    '</div>' +
                '</div>' +
                '<div class="portal-cards-grid">' + progCards + '</div>';
        }

        // --- SUB-TAB 4: WAITING LIST ---
        else if (_subTab === "waiting") {
            var wlProgOpts = '<option value="ALL">Semua Program</option>' + programs.map(function(p) {
                return '<option value="' + esc(p.id) + '"' + (_filterWlProgram === p.id ? " selected" : "") + '>' + esc(p.nama) + '</option>';
            }).join("");
            var filteredWl = waitingList.filter(function(w) { return _filterWlProgram === "ALL" || w.programId === _filterWlProgram; });

            var wlRows = filteredWl.map(function(w, idx) {
                var p = progsMap[w.programId], q = window.tsDB.getProgramQuota(w.programId), isDone = w.status === "Sudah Diterima";
                var prefInfo = [w.prefHari, w.prefJam].filter(Boolean).join(" • ");
                return '<tr>' +
                    '<td>' + (idx + 1) + '</td>' +
                    '<td><strong>' + esc(w.namaCalon) + '</strong><div class="ts-text-muted" style="font-size:11.5px;">' + esc(w.jenjang || "-") + ' • ' + window.tsApp.formatTanggalIndo(w.createdAt) + '</div></td>' +
                    '<td>' + esc(w.ortuNama) + '<div class="ts-text-muted" style="font-size:11.5px;">WA: ' + esc(w.ortuWa) + '</div></td>' +
                    '<td><strong>' + esc(p ? p.nama : "-") + '</strong> <span class="ts-badge ts-badge-brown" style="font-size:10px;">' + esc(w.jenisKelas || "Reguler") + '</span><div><span class="ts-badge ' + (q.isFull ? "ts-badge-red" : "ts-badge-green") + '" style="margin-top:3px;">' + (q.isFull ? "Full " : "Tersedia ") + q.filled + "/" + q.max + '</span></div></td>' +
                    '<td style="font-size:12px;">' + (prefInfo ? '<div><b>' + esc(prefInfo) + '</b></div>' : '') + '<div class="ts-text-muted">' + esc(w.catatan || "-") + '</div></td>' +
                    '<td><span class="ts-badge ' + (isDone ? "ts-badge-green" : "ts-badge-orange") + '">' + esc(w.status) + '</span></td>' +
                    '<td><div style="display:flex; gap:5px; flex-wrap:wrap;">' +
                        (!isDone && canEdit ? '<button type="button" class="ts-btn ts-btn-success ts-btn-xs" onclick="window.tsSiswaMutasi.openPromoteWaitingList(\'' + esc(w.id) + '\')">🎓 Terima</button>' : '') +
                        '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsSiswaMutasi.openFormWaitingList(\'' + esc(w.id) + '\')">✏️ Edit</button>' +
                        '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsSiswaMutasi.notifyWaitingListWa(\'' + esc(w.id) + '\', \'calon\')">💬 WA</button>' +
                        '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsSiswaMutasi.notifyWaitingListWa(\'' + esc(w.id) + '\', \'manager\')">📩 Miss Ratna</button>' +
                        '<button type="button" class="ts-btn ts-btn-danger ts-btn-xs" onclick="window.tsSiswaMutasi.deleteWaitingList(\'' + esc(w.id) + '\')">🗑️</button>' +
                    '</div></td>' +
                '</tr>';
            }).join("");

            bodyHtml =
                '<div class="portal-toolbar"><div class="portal-toolbar-filters"><select class="ts-select" onchange="window.tsSiswaMutasi.setFilterWlProgram(this.value)">' + wlProgOpts + '</select></div><button type="button" class="ts-btn ts-btn-primary ts-btn-sm" onclick="window.tsSiswaMutasi.openFormWaitingList()">➕ Input Waiting List</button></div>' +
                '<div class="ts-table-wrap"><table class="ts-table"><thead><tr><th>No</th><th>Calon Siswa</th><th>Orang Tua</th><th>Program &amp; Kuota</th><th>Preferensi</th><th>Status</th><th>Aksi</th></tr></thead><tbody>' +
                (wlRows || '<tr><td colspan="7" class="ts-text-center" style="padding:24px;">Belum ada Waiting List.</td></tr>') + '</tbody></table></div>';
        }

        

        // --- SUB-TAB 4.5: INFORMASI CUTI SISWA ---
        else if (_subTab === "cuti") {
            var cutiStudents = students.filter(function(s) { return s.status === "Cuti"; });
            var cutiRows = cutiStudents.map(function(s, idx) {
                var p = progsMap[s.programId];
                var durasiTxt = (s.cutiStart && s.cutiEnd) ? (window.tsApp.formatTanggalIndo(s.cutiStart+"-01").split(" ")[1] + " " + s.cutiStart.split("-")[0] + "  s/d  " + window.tsApp.formatTanggalIndo(s.cutiEnd+"-01").split(" ")[1] + " " + s.cutiEnd.split("-")[0]) : "Belum diatur";
                return '<tr>' +
                    '<td>' + (idx + 1) + '</td>' +
                    '<td><strong>' + esc(s.nama) + '</strong><div class="ts-text-muted" style="font-size:11.5px;">Wali: ' + esc(s.ortuNama) + ' (' + esc(s.ortuWa) + ')</div></td>' +
                    '<td>' + esc(p ? p.nama : "-") + ' • ' + esc(s.jenisKelas || "Reguler") + '</td>' +
                    '<td><span class="ts-badge ts-badge-orange">🏖️ Sedang Cuti</span><div style="font-size:11.5px; margin-top:4px; font-weight:700; color:#8A4300;">' + durasiTxt + '</div></td>' +
                    '<td style="font-size:12px;">' + esc(s.catatanMutasi || "Tidak ada keterangan cuti") + '</td>' +
                    '<td><div style="display:flex; gap:5px;">' +
                        (canEditSiswa() ? '<button type="button" class="ts-btn ts-btn-success ts-btn-xs" onclick="window.tsSiswaMutasi.openFormSiswa(\'' + esc(s.id) + '\')">Aktifkan / Edit</button>' : '') +
                    '</div></td>' +
                '</tr>';
            }).join("");

            bodyHtml =
                '<div style="background:#FFF7EA; border:1px solid #F9CEA0; border-radius:12px; padding:12px 16px; margin-bottom:14px; font-size:12.5px; color:#8A4300;">' +
                    '💡 <b>Sistem Cuti (Libur Sementara):</b> Siswa di tab ini disembunyikan dari daftar Absensi Harian (sehingga tidak dihitung Alpha) dan tidak diterbitkan tagihan SPP otomatisnya.' +
                '</div>' +
                '<div class="ts-table-wrap"><table class="ts-table"><thead><tr><th>No</th><th>Nama Siswa</th><th>Program &amp; Kelas</th><th>Status &amp; Durasi Cuti</th><th>Keterangan / Alasan</th><th>Aksi</th></tr></thead><tbody>' +
                (cutiRows || '<tr><td colspan="6" class="ts-text-center" style="padding:24px;">Tidak ada siswa yang sedang cuti.</td></tr>') + '</tbody></table></div>';
        }

        // --- SUB-TAB 5: DATA MUTASI (FILTER PROGRAM & SESI) ---
        else if (_subTab === "mutasi") {
            var mutProgOpts = '<option value="ALL"' + (_mutasiProgram === "ALL" ? " selected" : "") + '>⭐ Semua Program</option>' + programs.map(function(p) {
                return '<option value="' + esc(p.id) + '"' + (_mutasiProgram === p.id ? " selected" : "") + '>' + esc(p.nama) + '</option>';
            }).join("");

            var mutSesiCandidates = schedules.filter(function(sch) {
                return _mutasiProgram === "ALL" || sch.programId === _mutasiProgram;
            }).sort(function(a, b) {
                var d = window.tsDB.DAYS_ORDER.indexOf(a.hari) - window.tsDB.DAYS_ORDER.indexOf(b.hari);
                return d !== 0 ? d : (window.tsDB.timeToMinutes(a.jamMulai) - window.tsDB.timeToMinutes(b.jamMulai));
            });

            var mutSesiOpts = '<option value="ALL"' + (_mutasiSesi === "ALL" ? " selected" : "") + '>🎯 Semua Sesi</option>' + mutSesiCandidates.map(function(sch) {
                return '<option value="' + esc(sch.id) + '"' + (_mutasiSesi === sch.id ? " selected" : "") + '>' + esc(sch.hari.slice(0, 3) + " " + sch.jamMulai + " • " + window.tsDB.getScheduleLabel(sch) + " (" + sch.ruangan + ")") + '</option>';
            }).join("");

            var selectedSesiObj = _mutasiSesi !== "ALL" ? schedules.find(function(sch) { return sch.id === _mutasiSesi; }) : null;

            var mutasiFiltered = students.filter(function(s) {
                if (_mutasiProgram !== "ALL" && s.programId !== _mutasiProgram) return false;
                if (selectedSesiObj) {
                    var ids = Array.isArray(selectedSesiObj.studentIds) ? selectedSesiObj.studentIds : [];
                    if (ids.indexOf(s.id) === -1) return false;
                }
                return true;
            });

            var mutasiSorted = mutasiFiltered.slice().sort(function(a, b) {
                var aR = (a.status === "Aktif" && window.tsDB.getStudentAlphaCount(a.id) >= threshold) ? 1 : 0;
                var bR = (b.status === "Aktif" && window.tsDB.getStudentAlphaCount(b.id) >= threshold) ? 1 : 0;
                return bR - aR;
            });

            var mutasiRows = mutasiSorted.map(function(s, idx) {
                var p = progsMap[s.programId];
                var alpha = window.tsDB.getStudentAlphaCount(s.id);
                var isRed = s.status === "Aktif" && alpha >= threshold;
                var sesiList = getStudentScheduleSummaries(s.id, schedules, progsMap);
                return '<tr class="' + (isRed ? "row-alert-red" : "") + '">' +
                    '<td>' + (idx + 1) + '</td>' +
                    '<td><strong style="' + (isRed ? "color:#B83227;" : "") + '">' + esc(s.nama) + '</strong>' + (isRed ? '<div><span class="ts-badge ts-badge-red">⚠️ WAJIB TINDAK LANJUT</span></div>' : '') + '</td>' +
                    '<td>' + esc(p ? p.nama : "-") + ' • ' + esc(s.jenisKelas || "Reguler") + '<div class="ts-text-muted" style="font-size:11px;">' + (sesiList.length > 0 ? esc(sesiList.join(", ")) : "-") + '</div></td>' +
                    '<td>' + window.tsApp.formatTanggalIndo(s.tglMasuk) + '</td>' +
                    '<td>' + (s.tglKeluar ? window.tsApp.formatTanggalIndo(s.tglKeluar) : "-") + '</td>' +
                    '<td><strong style="font-size:15px; color:' + (alpha >= threshold ? "#B83227" : "var(--ts-brown)") + ';">' + alpha + 'x</strong></td>' +
                    '<td><span class="ts-badge ' + (s.status === "Aktif" ? (isRed ? "ts-badge-red" : "ts-badge-green") : "ts-badge-brown") + '">' + esc(s.status) + '</span></td>' +
                    '<td style="font-size:12px;">' + esc(s.catatanMutasi || (isRed ? "Alpha mencapai " + threshold + "x" : "-")) + '</td>' +
                    '<td><div style="display:flex; gap:5px;">' +
                        (isRed ? '<button type="button" class="ts-btn ts-btn-danger ts-btn-xs" onclick="window.tsSiswaMutasi.contactAlphaOrtuWa(\'' + esc(s.id) + '\')">💬 WA Ortu</button>' : '') +
                        (canEditSiswa() ? '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsSiswaMutasi.openFormSiswa(\'' + esc(s.id) + '\')">✏️ Update</button>' : '') +
                    '</div></td>' +
                '</tr>';
            }).join("");

            bodyHtml =
                (redAlertStudents.length > 0 ? '<div class="portal-alert-strip"><span>🚨 <b>' + redAlertStudents.length + ' siswa</b> mencapai Alpha ≥ ' + threshold + 'x dan disorot <b>MERAH</b>.</span></div>' : '') +
                '<div class="portal-toolbar">' +
                    '<div class="portal-toolbar-filters">' +
                        '<select class="ts-select" onchange="window.tsSiswaMutasi.setMutasiFilter(this.value, null)">' + mutProgOpts + '</select>' +
                        '<select class="ts-select" onchange="window.tsSiswaMutasi.setMutasiFilter(null, this.value)">' + mutSesiOpts + '</select>' +
                    '</div>' +
                    '<span class="ts-badge ts-badge-brown">' + mutasiSorted.length + ' Siswa Ditampilkan</span>' +
                '</div>' +
                '<div class="ts-table-wrap"><table class="ts-table"><thead><tr><th>No</th><th>Nama Siswa</th><th>Program, Kelas &amp; Sesi</th><th>Tgl Masuk</th><th>Tgl Keluar</th><th>Alpha</th><th>Status</th><th>Keterangan</th><th>Aksi</th></tr></thead><tbody>' +
                (mutasiRows || '<tr><td colspan="9" class="ts-text-center" style="padding:24px;">Tidak ada data mutasi yang cocok dengan filter.</td></tr>') + '</tbody></table></div>';
        }

        container.innerHTML = subTabsHtml + bodyHtml;
    };
})();