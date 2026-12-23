/* =========================================================================
   TRIKA SENTIA — PUSAT CETAK PDF & RAPOR OTOMATIS BERBASIS AGENDA PRESENSI (V3)
   1. Rapor Perkembangan Siswa Otomatis (Tanpa Nilai Angka 0-100):
      Tersinkron langsung dari Presensi Mengajar (H/S/I/A), Catatan Materi &
      Teaching Journal, Catatan Khusus Anak per Sesi, & Catatan Tutor (Sesiku)
   2. Brosur per Program & Brosur Lipat Umum
   3. Paket Awal Bulan: Jadwal Per Hari (Multi-Tutor) + Lampiran Absensi
   4. Cetak PDF SPP Per Anak & Rekap SPP Bulanan (Khusus Manager & Admin)
   5. Slip Honor/Gaji Karyawan, Rekap Honor Bulanan, & Rekap Presensi
   ========================================================================= */

(function() {
    var _subTab = "rapor";
    var _pendingPrintHtml = "";
    var _pendingPrintTitle = "Dokumen_Trika_Sentia";
    var _selectedMonthJadwal = "";
    var _selectedMonthSpp = "";

    // State Filter Rapor Otomatis
    var _raporMonth = "";
    var _raporFilterProg = "ALL";
    var _raporFilterSesi = "ALL";
    var _raporFilterTutor = "ALL";
    var _raporSearch = "";

    var PERKEMBANGAN_OPTIONS = [
        "Sangat Berkembang",
        "Berkembang Baik",
        "Cukup Berkembang",
        "Perlu Pendampingan"
    ];

    function getMonthLabel(monthKey) {
        var parts = String(monthKey || "").split("-");
        if (parts.length !== 2) return monthKey || "-";
        var bulan = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
        return (bulan[parseInt(parts[1], 10) - 1] || parts[1]) + " " + parts[0];
    }

    function ensureRaporMonth() {
        if (!_raporMonth) _raporMonth = window.tsApp.getMonthKey();
        return _raporMonth;
    }

    function getRaporKey(studentId, monthKey) {
        return "rap_" + studentId + "_" + monthKey;
    }

    function getStatusMeta(code) {
        if (code === "H") return { label: "Hadir", color: "#116D54", bg: "#E6F7F1" };
        if (code === "S") return { label: "Sakit", color: "#9A5B00", bg: "#FFF4CC" };
        if (code === "I") return { label: "Izin",  color: "#2747B8", bg: "#EEF2FF" };
        return { label: "Alpha", color: "#B83227", bg: "#FDECEB" };
    }

    function getStaffNameMap() {
        var map = {};
        var users = window.tsDB.get("users") || {};
        Object.keys(users).forEach(function(k) { map[k] = users[k].nama; });
        (window.tsDB.get("tutors") || []).forEach(function(t) { map[t.username] = t.nama; });
        return map;
    }

    function buildPdfKop(docSubTitle) {
        var cfg = window.tsDB.get("config") || {};
        var esc = window.tsApp.escapeHtml;
        return '<div class="pdf-kop">' +
            '<img src="./icon-192.png" alt="Logo" class="pdf-kop-logo" style="border-radius:10px;">' +
            '<div style="flex:1;">' +
                '<div style="font-family:var(--ts-font-display); font-size:20px; font-weight:700; color:#5C371C; line-height:1.15;">' + esc(cfg.brandName || "Trika Sentia Learning Centre") + '</div>' +
                '<div style="font-size:12px; font-weight:700; color:#F58A1F; margin-top:2px;">' + esc(cfg.tagline || "") + '</div>' +
                '<div style="font-size:10.5px; color:#555; margin-top:3px;">📍 ' + esc(cfg.address || "") + ' • 📞 WA: ' + esc(cfg.whatsappDisplay || "") + ' • IG: ' + esc(cfg.instagram || "") + '</div>' +
            '</div>' +
            '<div style="text-align:right;"><div style="background:#5C371C; color:#FBC02D; padding:5px 12px; border-radius:8px; font-size:11px; font-weight:800;">' + esc(docSubTitle) + '</div></div>' +
        '</div>';
    }

    function openPrintPreviewModal(modalTitle, sheetHtml, pdfFileName, editActionBtnHtml) {
        _pendingPrintHtml = sheetHtml;
        _pendingPrintTitle = pdfFileName || "Dokumen_Trika_Sentia";
        var isStaff = window.tsAuth && window.tsAuth.isLoggedIn();

        var wrapper =
            '<div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; background:var(--ts-cream); padding:10px 14px; border-radius:12px; border:1px solid var(--ts-border); margin-bottom:14px;">' +
                '<span id="ts-pdf-edit-hint" style="font-size:12px; color:var(--ts-brown); font-weight:700;">💡 Pilih <b>Save as PDF</b> pada jendela cetak untuk mengunduh PDF.</span>' +
                '<div style="display:flex; gap:6px; flex-wrap:wrap;">' +
                    (isStaff && editActionBtnHtml ? editActionBtnHtml : '') +
                    (isStaff ? '<button type="button" id="ts-btn-inline-edit-pdf" class="ts-btn ts-btn-gold ts-btn-sm" onclick="window.tsPdf.toggleLiveEditPreview()">✏️ Edit Teks Langsung</button>' : '') +
                    '<button type="button" class="ts-btn ts-btn-primary ts-btn-sm" onclick="window.tsPdf.executePendingPrint()">🖨️ Cetak / Simpan PDF</button>' +
                    '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsApp.closeModal(\'modal-ts-dynamic\')">Tutup</button>' +
                '</div>' +
            '</div>' +
            '<div id="ts-pdf-live-canvas" style="border:1.5px solid #D9C8B6; border-radius:12px; overflow:hidden; background:#fff; transition:border-color 0.2s;">' + sheetHtml + '</div>';
        window.tsApp.openDynamicModal(modalTitle, wrapper, 880);
    }

    function rerender() {
        if (window.tsApp && typeof window.tsApp.getActiveTab === "function") {
            var activeTab = window.tsApp.getActiveTab();
            if (activeTab === "brosur-sop" || activeTab === "rapor-siswa") {
                window.tsApp.openPortalTab(activeTab);
                return;
            }
        }
        var cont = document.getElementById("portal-main-content");
        if (cont && typeof window.renderTabRaporPdf === "function") window.renderTabRaporPdf(cont);
    }

    // =====================================================================
    // MESIN SINKRONISASI RAPOR OTOMATIS DARI PRESENSI & TEACHING JOURNAL
    // =====================================================================
    function buildLiveRapor(studentId, monthKeyOpt) {
        var mk = monthKeyOpt || ensureRaporMonth();
        var students = window.tsDB.get("students") || [];
        var st = students.find(function(x) { return x.id === studentId; });
        if (!st) return null;

        var progs = window.tsDB.get("programs") || [];
        var prog = progs.find(function(p) { return p.id === st.programId; });
        var schedules = window.tsDB.get("schedules") || [];
        var staffMap = getStaffNameMap();

        var studentSlots = schedules.filter(function(s) {
            return Array.isArray(s.studentIds) && s.studentIds.indexOf(studentId) !== -1;
        });

        // 1. Tarik seluruh agenda presensi & teaching journal siswa pada bulan terpilih
        var allAtt = window.tsDB.get("attendanceSessions") || [];
        var monthSessions = allAtt.filter(function(sess) {
            return String(sess.date || "").indexOf(mk) === 0 &&
                sess.records &&
                sess.records[studentId] !== undefined;
        }).sort(function(a, b) {
            var cmpDate = String(a.date || "").localeCompare(String(b.date || ""));
            if (cmpDate !== 0) return cmpDate;
            return window.tsDB.timeToMinutes(a.jamMulai) - window.tsDB.timeToMinutes(b.jamMulai);
        });

        var kehadiran = { H: 0, S: 0, I: 0, A: 0, total: 0, persenHadir: 0 };
        var mapelMap = {};
        var tutorSet = {};
        var sessionPhotos = [];
        var presensiNotes = [];

        var agendaLogs = monthSessions.map(function(sess) {
            var code = sess.records[studentId] || "H";
            if (kehadiran[code] !== undefined) kehadiran[code]++;
            kehadiran.total++;

            var tName = staffMap[sess.tutorUsername] || sess.tutorName || sess.tutorUsername || "Pengajar";
            if (sess.tutorUsername) tutorSet[sess.tutorUsername] = tName;

            var mapelKey = String(sess.mapel || "Materi Umum").trim();
            if (!mapelMap[mapelKey]) mapelMap[mapelKey] = [];
            var matTitle = String(sess.judulMateri || "-").trim();
            if (matTitle && mapelMap[mapelKey].indexOf(matTitle) === -1) {
                mapelMap[mapelKey].push(matTitle);
            }

            var sNote = (sess.studentNotes && sess.studentNotes[studentId]) ? String(sess.studentNotes[studentId]).trim() : "";
            if (sNote) {
                presensiNotes.push({
                    date: sess.date,
                    mapel: mapelKey,
                    note: sNote,
                    tutorName: tName
                });
            }

            if (sess.foto && sessionPhotos.length < 4) {
                sessionPhotos.push({
                    date: sess.date,
                    judul: matTitle,
                    foto: sess.foto
                });
            }

            return {
                sessionId: sess.id,
                date: sess.date,
                hari: window.tsApp.getIndonesianDayName(sess.date),
                jamMulai: sess.jamMulai || "",
                ruangan: sess.ruangan || "-",
                className: sess.className || (prog ? prog.nama : "-"),
                tutorUsername: sess.tutorUsername || "",
                tutorName: tName,
                status: code,
                mapel: mapelKey,
                judulMateri: matTitle,
                topik: String(sess.topik || "").trim(),
                keterangan: String(sess.keterangan || "").trim(),
                studentNote: sNote
            };
        });

        kehadiran.persenHadir = kehadiran.total > 0 ? Math.round((kehadiran.H / kehadiran.total) * 100) : 0;

        // Tambahkan pengajar dari jadwal aktif jika belum ada presensi bulan ini
        studentSlots.forEach(function(sl) {
            window.tsDB.getSlotTutors(sl).forEach(function(u) {
                if (!tutorSet[u]) tutorSet[u] = staffMap[u] || u;
            });
        });
        var tutorNamesList = Object.keys(tutorSet).map(function(u) { return tutorSet[u]; });
        var curUser = window.tsAuth.getUser();
        var tutorDisplay = tutorNamesList.length > 0 ? tutorNamesList.join(", ") : (curUser ? curUser.nama : "Pengajar Trika Sentia");

        // 2. Tarik catatan pribadi tutor dari Room Sesiku / Data Siswa (jika ada)
        var allPrivNotes = window.tsDB.get("tutorStudentNotes") || {};
        var sesikuNotes = [];
        Object.keys(allPrivNotes).forEach(function(uKey) {
            var nText = allPrivNotes[uKey] && allPrivNotes[uKey][studentId] ? String(allPrivNotes[uKey][studentId]).trim() : "";
            if (!nText) return;
            if (curUser && curUser.role === "tutor" && uKey !== curUser.username) return;
            sesikuNotes.push({
                username: uKey,
                tutorName: staffMap[uKey] || uKey,
                note: nText
            });
        });

        // 3. Gabungkan dengan catatan/override rapor yang tersimpan di raporList
        var rapId = getRaporKey(studentId, mk);
        var raporList = window.tsDB.get("raporList") || [];
        var saved = raporList.find(function(r) {
            return r.id === rapId || (r.studentId === studentId && r.monthKey === mk);
        }) || null;

        // Susun saran catatan otomatis jika tutor belum mengetik kesimpulan khusus
        var autoSummaryLines = [];
        if (presensiNotes.length > 0) {
            presensiNotes.forEach(function(pn) {
                autoSummaryLines.push("• [" + window.tsApp.formatTanggalIndo(pn.date) + " - " + pn.mapel + "] " + pn.note);
            });
        }
        if (sesikuNotes.length > 0) {
            sesikuNotes.forEach(function(sn) {
                autoSummaryLines.push("• [Catatan " + sn.tutorName + "] " + sn.note);
            });
        }
        var suggestedNote = autoSummaryLines.join("\n");

        var finalTutorNote = "";
        if (saved && typeof saved.catatanKhususTutor === "string" && saved.catatanKhususTutor.trim() !== "") {
            finalTutorNote = saved.catatanKhususTutor.trim();
        } else if (saved && typeof saved.catatanTutor === "string" && saved.catatanTutor.trim() !== "") {
            finalTutorNote = saved.catatanTutor.trim();
        } else {
            finalTutorNote = suggestedNote;
        }

        var defaultPerkembangan = "Berkembang Baik";
        if (saved && saved.perkembangan) {
            defaultPerkembangan = saved.perkembangan;
        } else if (saved && saved.sikap) {
            defaultPerkembangan = saved.sikap === "Sangat Baik" ? "Sangat Berkembang" : (saved.sikap === "Baik" ? "Berkembang Baik" : (saved.sikap === "Cukup" ? "Cukup Berkembang" : "Perlu Pendampingan"));
        } else if (kehadiran.total > 0 && kehadiran.A >= 3) {
            defaultPerkembangan = "Perlu Pendampingan";
        } else if (kehadiran.total > 0 && kehadiran.persenHadir >= 90) {
            defaultPerkembangan = "Sangat Berkembang";
        }

        var sesiLabelStr = studentSlots.length > 0
            ? studentSlots.map(function(sl) { return sl.hari.slice(0, 3) + " " + sl.jamMulai + " (" + sl.ruangan + ")"; }).join(", ")
            : (st.jenisKelas || "Reguler");

        var mapelSummary = Object.keys(mapelMap).map(function(m) {
            return { mapel: m, materiList: mapelMap[m] };
        });

        return {
            id: rapId,
            monthKey: mk,
            periode: (saved && saved.periode) ? saved.periode : getMonthLabel(mk),
            studentId: st.id,
            studentName: st.nama,
            ortuNama: st.ortuNama || "Bapak/Ibu",
            ortuWa: st.ortuWa || "",
            programId: st.programId,
            programName: prog ? prog.nama : "-",
            jenisKelas: st.jenisKelas || "Reguler",
            sesiLabel: sesiLabelStr,
            tutorName: tutorDisplay,
            tutorUsernames: Object.keys(tutorSet),
            kehadiran: kehadiran,
            agendaLogs: agendaLogs,
            mapelSummary: mapelSummary,
            presensiNotes: presensiNotes,
            sesikuNotes: sesikuNotes,
            sessionPhotos: sessionPhotos,
            suggestedNote: suggestedNote,
            perkembangan: defaultPerkembangan,
            catatanKhususTutor: finalTutorNote,
            hasCustomTutorNote: Boolean(saved && saved.catatanKhususTutor && saved.catatanKhususTutor.trim()),
            tampilkanFoto: Boolean(saved && saved.tampilkanFoto),
            updatedAt: (saved && saved.updatedAt) ? saved.updatedAt : (agendaLogs.length > 0 ? agendaLogs[agendaLogs.length - 1].date : window.tsApp.getTodayISO())
        };
    }

    function getTaughtStudentIdSet(username, monthKeyOpt) {
        var set = {};
        if (!username) return set;
        var mk = monthKeyOpt || ensureRaporMonth();

        (window.tsDB.get("schedules") || []).forEach(function(s) {
            if (window.tsDB.getSlotTutors(s).indexOf(username) !== -1) {
                (s.studentIds || []).forEach(function(id) { set[id] = true; });
            }
        });
        // Sertakan siswa yang pernah diajar pengajar ini di presensi bulan berjalan (termasuk kelas pengganti)
        (window.tsDB.get("attendanceSessions") || []).forEach(function(sess) {
            if (String(sess.date || "").indexOf(mk) === 0 && sess.tutorUsername === username && sess.records) {
                Object.keys(sess.records).forEach(function(id) { set[id] = true; });
            }
        });
        return set;
    }

    function canPrintOtherStudentsRapor(user) {
        return Boolean(user && (user.role === "manager" || user.role === "admin"));
    }

    function canAccessStudentRapor(user, studentId, monthKeyOpt) {
        if (!user || !studentId) return false;
        if (canPrintOtherStudentsRapor(user)) return true;
        var mySet = getTaughtStudentIdSet(user.username, monthKeyOpt);
        return Boolean(mySet[studentId]);
    }

    function getAccessibleStudentsForRapor(user, scopeMode) {
        if (!user) return [];
        var activeStudents = (window.tsDB.get("students") || []).filter(function(s) { return s.status === "Aktif"; });
        var mySet = getTaughtStudentIdSet(user.username, ensureRaporMonth());

        // Ruang khusus Admin & Manager: melihat siswa dari pengajar lain
        if (scopeMode === "OTHERS" && canPrintOtherStudentsRapor(user)) {
            return activeStudents.filter(function(s) { return !mySet[s.id]; });
        }

        // Default (semua peran): hanya siswa yang diajar oleh akun login ini
        return activeStudents.filter(function(s) { return Boolean(mySet[s.id]); });
    }

    window.tsPdf = {
            buildPdfKop: buildPdfKop,
            openPrintPreviewModal: openPrintPreviewModal,
            setSubTab: function(tabName) { _subTab = tabName; rerender(); },

        getRaporMonth: function() { return ensureRaporMonth(); },

        openRaporForMonth: function(monthKey) {
            if (monthKey) _raporMonth = monthKey;
            window.tsPdf.setSubTab("cetak");
            window.tsApp.openPortalTab("rapor-siswa");
        },

        setAutoRaporFilter: function(monthVal, progVal, sesiVal, searchVal, tutorVal) {
            if (monthVal !== null && monthVal !== undefined) _raporMonth = monthVal;
            if (progVal !== null && progVal !== undefined) {
                _raporFilterProg = progVal;
                _raporFilterSesi = "ALL";
            }
            if (sesiVal !== null && sesiVal !== undefined) _raporFilterSesi = sesiVal;
            if (searchVal !== null && searchVal !== undefined) _raporSearch = searchVal;
            if (tutorVal !== null && tutorVal !== undefined) {
                _raporFilterTutor = tutorVal;
                _raporFilterSesi = "ALL";
            }
            rerender();
        },

        onAutoRaporSearchLive: function(val) {
            clearTimeout(this._raporSearchTimer);
            this._raporSearchTimer = setTimeout(function() {
                _raporSearch = val || "";
                rerender();
                if (window.tsApp && typeof window.tsApp.restoreFocusById === "function") {
                    window.tsApp.restoreFocusById("ts-rapor-search-inp");
                }
            }, 220);
        },

        buildLiveRapor: buildLiveRapor,

        // Dipanggil otomatis setiap kali Presensi Mengajar disimpan
        syncRaporFromAttendance: function(sessionPayload) {
            if (!sessionPayload || !sessionPayload.date || !sessionPayload.records) return;
            var mk = String(sessionPayload.date).slice(0, 7);
            var raporList = window.tsDB.get("raporList") || [];
            var changed = false;

            Object.keys(sessionPayload.records).forEach(function(studentId) {
                var live = buildLiveRapor(studentId, mk);
                if (!live) return;
                var idx = raporList.findIndex(function(r) {
                    return r.id === live.id || (r.studentId === studentId && r.monthKey === mk);
                });
                var prev = idx !== -1 ? raporList[idx] : null;
                var payload = {
                    id: live.id,
                    monthKey: mk,
                    periode: live.periode,
                    studentId: live.studentId,
                    studentName: live.studentName,
                    programId: live.programId,
                    jenisKelas: live.jenisKelas,
                    sesiLabel: live.sesiLabel,
                    tutorUsername: sessionPayload.tutorUsername || (prev ? prev.tutorUsername : ""),
                    tutorName: live.tutorName,
                    kehadiran: live.kehadiran,
                    perkembangan: prev && prev.perkembangan ? prev.perkembangan : live.perkembangan,
                    catatanKhususTutor: prev && typeof prev.catatanKhususTutor === "string" ? prev.catatanKhususTutor : "",
                    tampilkanFoto: Boolean(prev && prev.tampilkanFoto),
                    totalAgenda: live.agendaLogs.length,
                    updatedAt: window.tsApp.getTodayISO()
                };
                if (idx !== -1) raporList[idx] = payload;
                else raporList.unshift(payload);
                changed = true;
            });

            if (changed) window.tsDB.set("raporList", raporList);
        },

        getSyncedRaporCount: function(user) {
            var mk = ensureRaporMonth();
            var list = getAccessibleStudentsForRapor(user);
            var synced = 0;
            list.forEach(function(st) {
                var live = buildLiveRapor(st.id, mk);
                if (live && live.agendaLogs.length > 0) synced++;
            });
            return synced;
        },

        toggleLiveEditPreview: function() {
            var canvas = document.getElementById("ts-pdf-live-canvas");
            var btn = document.getElementById("ts-btn-inline-edit-pdf");
            var hint = document.getElementById("ts-pdf-edit-hint");
            if (!canvas) return;

            var isEditing = canvas.getAttribute("contenteditable") === "true";
            if (isEditing) {
                canvas.removeAttribute("contenteditable");
                canvas.style.outline = "none";
                canvas.style.borderColor = "#D9C8B6";
                if (btn) btn.innerHTML = "✏️ Edit Teks Langsung";
                if (hint) hint.innerHTML = "💡 Perubahan teks sementara siap dicetak. Klik <b>Cetak / Simpan PDF</b>.";
            } else {
                canvas.setAttribute("contenteditable", "true");
                canvas.style.outline = "2px dashed #F58A1F";
                canvas.style.borderColor = "#F58A1F";
                canvas.focus();
                if (btn) btn.innerHTML = "✅ Selesai Edit Teks";
                if (hint) hint.innerHTML = "✍️ <b>Mode Edit Aktif:</b> Klik teks mana saja pada dokumen di bawah untuk mengubah sebelum dicetak.";
            }
        },

        executePendingPrint: function() {
            var host = document.getElementById("ts-print-host");
            var liveCanvas = document.getElementById("ts-pdf-live-canvas");
            var htmlToPrint = liveCanvas ? liveCanvas.innerHTML : _pendingPrintHtml;
            if (!host || !htmlToPrint) return;

            var oldTitle = document.title;
            host.innerHTML = htmlToPrint;
            document.title = _pendingPrintTitle;
            setTimeout(function() {
                window.print();
                setTimeout(function() { document.title = oldTitle; }, 400);
            }, 120);
        },

        // =================================================================
        // 1. RAPOR OTOMATIS (TANPA ANGKA — AGENDA, MATERI, HADIR-ALPA, & CATATAN)
        // =================================================================
        _batchStudentIds: [],
        _batchActiveIdx: 0,
        _batchMonthKey: "",

        buildSingleRaporSheetHtml: function(r, addPageBreak) {
            var esc = window.tsApp.escapeHtml;
            var kh = r.kehadiran || { H: 0, S: 0, I: 0, A: 0, total: 0, persenHadir: 0 };

            // Ringkasan Materi per Mapel
            var materiSummaryHtml = "";
            if (r.mapelSummary && r.mapelSummary.length > 0) {
                materiSummaryHtml =
                    '<div style="margin:10px 0 12px; padding:10px 13px; background:#FFFBF6; border:1px solid #EADBC8; border-radius:10px; font-size:11.5px;">' +
                        '<div style="font-weight:800; color:#5C371C; margin-bottom:5px;">📚 Ringkasan Materi yang Dipelajari (' + esc(r.periode) + '):</div>' +
                        '<ul style="margin:0; padding-left:18px; display:flex; flex-direction:column; gap:3px;">' +
                            r.mapelSummary.map(function(m) {
                                return '<li><b>' + esc(m.mapel) + ':</b> ' + esc(m.materiList.join(", ")) + '</li>';
                            }).join("") +
                        '</ul>' +
                    '</div>';
            }

            // Tabel Kronologis Agenda Presensi & Teaching Journal
            var agendaRowsHtml = "";
            if (r.agendaLogs && r.agendaLogs.length > 0) {
                agendaRowsHtml = r.agendaLogs.map(function(ag, idx) {
                    var sm = getStatusMeta(ag.status);
                    var rowBg = ag.status === "A" ? "background:#FFF5F4;" : (ag.status === "S" || ag.status === "I" ? "background:#FFFDF4;" : "");
                    var journalParts = [];
                    if (ag.topik) journalParts.push("<b>Topik:</b> " + esc(ag.topik));
                    if (ag.keterangan) journalParts.push(esc(ag.keterangan));
                    var journalTxt = journalParts.length > 0 ? journalParts.join("<br>") : "-";
                    var childNoteTxt = ag.studentNote ? esc(ag.studentNote) : '<span style="color:#8C7A6B;">-</span>';

                    return '<tr style="' + rowBg + '">' +
                        '<td style="text-align:center;">' + (idx + 1) + '</td>' +
                        '<td style="white-space:nowrap;"><b>' + window.tsApp.formatTanggalIndo(ag.date) + '</b><div style="font-size:9.5px; color:#6E5A4B;">' + esc(ag.hari) + (ag.jamMulai ? ' • ' + esc(ag.jamMulai) : '') + '</div></td>' +
                        '<td style="text-align:center;"><span style="display:inline-block; padding:2px 8px; border-radius:99px; font-size:10px; font-weight:800; background:' + sm.bg + '; color:' + sm.color + ';">' + sm.label + '</span></td>' +
                        '<td><b>' + esc(ag.mapel) + '</b><div style="font-size:10.5px; color:#3E2411;">' + esc(ag.judulMateri) + '</div></td>' +
                        '<td style="font-size:10.5px;">' + journalTxt + '</td>' +
                        '<td style="font-size:10.5px;">' + childNoteTxt + '</td>' +
                    '</tr>';
                }).join("");
            } else {
                agendaRowsHtml = '<tr><td colspan="6" style="text-align:center; padding:16px; color:#6E5A4B;">Belum ada agenda presensi &amp; teaching journal tercatat pada periode ' + esc(r.periode) + '.</td></tr>';
            }

            // Foto tidak lagi dilampirkan ke rapor
            var photosHtml = "";

            var tutorNoteContent = r.catatanKhususTutor
                ? esc(r.catatanKhususTutor)
                : "Ananda mengikuti kegiatan belajar dengan baik pada periode ini. Mohon terus dukung kebiasaan belajar rutin di rumah.";

            // Ambil tanda tangan digital Manager & Pengajar (jika sudah diupload)
            var usersAll = window.tsDB.get("users") || {};
            var tutorsAll = window.tsDB.get("tutors") || [];
            var mgrUser = usersAll.ratna || Object.keys(usersAll).map(function(k) { return usersAll[k]; }).find(function(u) { return u && u.role === "manager"; });
            var mgrSigUrl = (mgrUser && mgrUser.signature) ? mgrUser.signature : "";

            var tutSigUrl = "";
            var candUsers = Array.isArray(r.tutorUsernames) ? r.tutorUsernames.slice() : [];
            var curU = (window.tsAuth && typeof window.tsAuth.getUser === "function") ? window.tsAuth.getUser() : null;
            if (candUsers.length === 0 && curU && curU.username) candUsers.push(curU.username);
            for (var ti = 0; ti < candUsers.length; ti++) {
                var uKey = candUsers[ti];
                if (usersAll[uKey] && usersAll[uKey].signature) { tutSigUrl = usersAll[uKey].signature; break; }
                var tMatch = tutorsAll.find(function(t) { return t && t.username === uKey && t.signature; });
                if (tMatch) { tutSigUrl = tMatch.signature; break; }
            }

            var mgrSigBox = mgrSigUrl
                ? '<div style="height:56px; display:flex; align-items:center; justify-content:center; margin:4px 0;"><img src="' + esc(mgrSigUrl) + '" alt="TTD Manager" style="max-height:54px; max-width:160px; object-fit:contain;"></div>'
                : '<div style="height:56px;"></div>';
            var tutSigBox = tutSigUrl
                ? '<div style="height:56px; display:flex; align-items:center; justify-content:center; margin:4px 0;"><img src="' + esc(tutSigUrl) + '" alt="TTD Pengajar" style="max-height:54px; max-width:160px; object-fit:contain;"></div>'
                : '<div style="height:56px;"></div>';

            return '<div class="pdf-sheet' + (addPageBreak ? ' pdf-page-break' : '') + '">' +
                buildPdfKop("RAPOR & AGENDA BELAJAR") +
                '<div style="text-align:center; margin-bottom:12px;">' +
                    '<h2 style="margin:0; font-size:17.5px; color:#5C371C;">LAPORAN PERKEMBANGAN &amp; AGENDA BELAJAR SISWA</h2>' +
                    '<div style="font-size:12px; color:#6E5A4B; font-weight:700;">Periode: ' + esc(r.periode) + '</div>' +
                '</div>' +

                '<table class="pdf-table" style="margin-bottom:10px;">' +
                    '<tr><th style="width:18%;">Nama Siswa</th><td style="width:32%;"><b>' + esc(r.studentName) + '</b></td><th style="width:18%;">Program</th><td><b>' + esc(r.programName) + '</b> (' + esc(r.jenisKelas) + ')</td></tr>' +
                    '<tr><th>Jadwal / Sesi</th><td>' + esc(r.sesiLabel) + '</td><th>Pengajar</th><td>' + esc(r.tutorName) + '</td></tr>' +
                    '<tr><th>Perkembangan</th><td colspan="3"><b style="color:#116D54;">' + esc(r.perkembangan) + '</b> • Kehadiran: <b>' + kh.H + ' dari ' + kh.total + ' pertemuan (' + kh.persenHadir + '%)</b></td></tr>' +
                '</table>' +

                '<table class="pdf-table" style="text-align:center; margin-bottom:10px;">' +
                    '<thead><tr>' +
                        '<th style="text-align:center;">Total Sesi</th>' +
                        '<th style="text-align:center; background:#E6F7F1; color:#116D54;">Hadir (H)</th>' +
                        '<th style="text-align:center; background:#FFF4CC; color:#9A5B00;">Sakit (S)</th>' +
                        '<th style="text-align:center; background:#EEF2FF; color:#2747B8;">Izin (I)</th>' +
                        '<th style="text-align:center; background:#FDECEB; color:#B83227;">Alpha (A)</th>' +
                        '<th style="text-align:center;">Persentase Hadir</th>' +
                    '</tr></thead>' +
                    '<tbody><tr>' +
                        '<td style="text-align:center; font-weight:800;">' + kh.total + '</td>' +
                        '<td style="text-align:center; font-weight:900; color:#116D54;">' + kh.H + '</td>' +
                        '<td style="text-align:center; font-weight:800; color:#9A5B00;">' + kh.S + '</td>' +
                        '<td style="text-align:center; font-weight:800; color:#2747B8;">' + kh.I + '</td>' +
                        '<td style="text-align:center; font-weight:900; color:#B83227;">' + kh.A + '</td>' +
                        '<td style="text-align:center; font-weight:800; color:#5C371C;">' + kh.persenHadir + '%</td>' +
                    '</tr></tbody>' +
                '</table>' +

                materiSummaryHtml +

                '<div style="font-weight:800; font-size:12px; color:#5C371C; margin:10px 0 4px;">🗓️ Agenda Pertemuan, Materi &amp; Teaching Journal:</div>' +
                '<table class="pdf-table" style="font-size:11px;">' +
                    '<thead><tr>' +
                        '<th style="width:26px; text-align:center;">No</th>' +
                        '<th style="width:92px;">Tanggal</th>' +
                        '<th style="width:62px; text-align:center;">Presensi</th>' +
                        '<th style="width:140px;">Mapel &amp; Materi</th>' +
                        '<th>Teaching Journal Kelas</th>' +
                        '<th style="width:155px;">Catatan Khusus Anak</th>' +
                    '</tr></thead>' +
                    '<tbody>' + agendaRowsHtml + '</tbody>' +
                '</table>' +

                '<div style="margin-top:12px; padding:12px 14px; background:#FFF7EC; border-left:4px solid #F58A1F; border-radius:8px; font-size:12px;">' +
                    '<b style="color:#5C371C;">📝 Catatan Khusus Tutor &amp; Rekomendasi Belajar:</b>' +
                    '<div style="white-space:pre-wrap; margin-top:5px; color:#2B1D12; line-height:1.55;">' + tutorNoteContent + '</div>' +
                '</div>' +

                photosHtml +

                '<div style="display:grid; grid-template-columns:1fr 1fr; margin-top:28px; text-align:center; font-size:12px;">' +
                    '<div>Mengetahui,<br><b>Manager Trika Sentia</b>' + mgrSigBox + '<b>Miss Ratna</b></div>' +
                    '<div>Batam, ' + window.tsApp.formatTanggalIndo(window.tsApp.getTodayISO()) + '<br><b>Pengajar Pembimbing</b>' + tutSigBox + '<b>' + esc(r.tutorName) + '</b></div>' +
                '</div>' +
            '</div>';
        },

        // Panel Daftar Rapor Otomatis (scopeMode: "MINE" = siswa yang diajar akun ini, "OTHERS" = ruang khusus Admin & Manager)
        renderAutoRaporPanelHtml: function(user, scopeMode) {
            var esc = window.tsApp.escapeHtml;
            var mk = ensureRaporMonth();
            var isOthersRoom = (scopeMode === "OTHERS" && canPrintOtherStudentsRapor(user));

            var progsAll = window.tsDB.get("programs") || [];
            var allSch = window.tsDB.get("schedules") || [];
            var schCandidates = allSch.filter(function(s) {
                var tuts = window.tsDB.getSlotTutors(s);
                if (!isOthersRoom && tuts.indexOf(user.username) === -1) return false;
                if (isOthersRoom && _raporFilterTutor !== "ALL" && tuts.indexOf(_raporFilterTutor) === -1) return false;
                if (_raporFilterProg !== "ALL" && s.programId !== _raporFilterProg) return false;
                return true;
            }).sort(function(a, b) {
                var d = window.tsDB.DAYS_ORDER.indexOf(a.hari) - window.tsDB.DAYS_ORDER.indexOf(b.hari);
                return d !== 0 ? d : (window.tsDB.timeToMinutes(a.jamMulai) - window.tsDB.timeToMinutes(b.jamMulai));
            });

            if (_raporFilterSesi !== "ALL" && !schCandidates.some(function(s) { return s.id === _raporFilterSesi; })) {
                _raporFilterSesi = "ALL";
            }

            var students = getAccessibleStudentsForRapor(user, isOthersRoom ? "OTHERS" : "MINE");
            var pickedSch = _raporFilterSesi !== "ALL" ? allSch.find(function(s) { return s.id === _raporFilterSesi; }) : null;
            var tutorFilterSet = (isOthersRoom && _raporFilterTutor !== "ALL") ? getTaughtStudentIdSet(_raporFilterTutor, mk) : null;

            var filteredStudents = students.filter(function(st) {
                if (_raporFilterProg !== "ALL" && st.programId !== _raporFilterProg) return false;
                if (tutorFilterSet && !tutorFilterSet[st.id]) return false;
                if (pickedSch) {
                    var ids = Array.isArray(pickedSch.studentIds) ? pickedSch.studentIds : [];
                    if (ids.indexOf(st.id) === -1) return false;
                }
                if (_raporSearch) {
                    var q = _raporSearch.toLowerCase();
                    if (String(st.nama || "").toLowerCase().indexOf(q) === -1 && String(st.ortuNama || "").toLowerCase().indexOf(q) === -1) return false;
                }
                return true;
            });

            var liveRows = filteredStudents.map(function(st) {
                return buildLiveRapor(st.id, mk);
            }).filter(Boolean);

            liveRows.sort(function(a, b) {
                if (b.agendaLogs.length !== a.agendaLogs.length) return b.agendaLogs.length - a.agendaLogs.length;
                return String(a.studentName).localeCompare(String(b.studentName));
            });

            var syncedOnlyIds = liveRows.filter(function(r) { return r.agendaLogs.length > 0; }).map(function(r) { return r.studentId; });
            var allListedIds = liveRows.map(function(r) { return r.studentId; });
            window._lastAutoRaporStudentIds = syncedOnlyIds.length > 0 ? syncedOnlyIds : allListedIds;

            var rapProgOpts = '<option value="ALL"' + (_raporFilterProg === "ALL" ? " selected" : "") + '>⭐ Semua Program</option>' + progsAll.map(function(p) {
                return '<option value="' + esc(p.id) + '"' + (_raporFilterProg === p.id ? " selected" : "") + '>' + esc(p.nama) + '</option>';
            }).join("");

            var rapSesiOpts = '<option value="ALL"' + (_raporFilterSesi === "ALL" ? " selected" : "") + '>🎯 Semua Sesi</option>' + schCandidates.map(function(s) {
                return '<option value="' + esc(s.id) + '"' + (_raporFilterSesi === s.id ? " selected" : "") + '>' + esc(s.hari.slice(0, 3) + " " + s.jamMulai + " • " + window.tsDB.getScheduleLabel(s) + " (" + s.ruangan + ")") + '</option>';
            }).join("");

            var rapTutorFilterHtml = "";
            if (isOthersRoom) {
                var otherStaff = window.tsDB.getAllAssignableStaff().filter(function(stf) { return stf.username !== user.username; });
                rapTutorFilterHtml =
                    '<select class="ts-select" onchange="window.tsPdf.setAutoRaporFilter(null, null, null, null, this.value)">' +
                        '<option value="ALL"' + (_raporFilterTutor === "ALL" ? " selected" : "") + '>👩‍🏫 Semua Pengajar Lain</option>' +
                        otherStaff.map(function(stf) {
                            return '<option value="' + esc(stf.username) + '"' + (_raporFilterTutor === stf.username ? " selected" : "") + '>' + esc(stf.nama) + '</option>';
                        }).join("") +
                    '</select>';
            }

            var rowsHtml = liveRows.map(function(r, idx) {
                var kh = r.kehadiran;
                var hasAgenda = r.agendaLogs.length > 0;
                var materiChips = r.mapelSummary.slice(0, 2).map(function(m) {
                    return '<div><b>' + esc(m.mapel) + ':</b> ' + esc(m.materiList.slice(0, 2).join(", ")) + (m.materiList.length > 2 ? ' (+' + (m.materiList.length - 2) + ')' : '') + '</div>';
                }).join("");
                var notePreview = r.catatanKhususTutor
                    ? esc(r.catatanKhususTutor.slice(0, 80)) + (r.catatanKhususTutor.length > 80 ? "..." : "")
                    : '<span class="ts-text-muted">Belum ada catatan tambahan</span>';

                return '<tr>' +
                    '<td>' + (idx + 1) + '</td>' +
                    '<td>' +
                        '<strong>' + esc(r.studentName) + '</strong>' +
                        '<div class="ts-text-muted" style="font-size:11.5px;">' + esc(r.programName) + ' • ' + esc(r.sesiLabel) + '</div>' +
                    '</td>' +
                    '<td>' +
                        (hasAgenda
                            ? '<div style="display:flex; gap:4px; flex-wrap:wrap; margin-bottom:3px;">' +
                                '<span class="ts-badge ts-badge-green" style="font-size:10.5px;">H: ' + kh.H + '</span>' +
                                (kh.S > 0 ? '<span class="ts-badge ts-badge-orange" style="font-size:10.5px;">S: ' + kh.S + '</span>' : '') +
                                (kh.I > 0 ? '<span class="ts-badge ts-badge-blue" style="font-size:10.5px;">I: ' + kh.I + '</span>' : '') +
                                (kh.A > 0 ? '<span class="ts-badge ts-badge-red" style="font-size:10.5px;">A: ' + kh.A + '</span>' : '') +
                              '</div>' +
                              '<div class="ts-text-muted" style="font-size:11px;">' + kh.total + ' sesi (' + kh.persenHadir + '% hadir)</div>'
                            : '<span class="ts-badge ts-badge-brown" style="font-size:10.5px;">Belum ada presensi</span>') +
                    '</td>' +
                    '<td style="font-size:12px;">' +
                        (hasAgenda
                            ? materiChips + '<div class="ts-text-muted" style="font-size:11px;">' + r.agendaLogs.length + ' agenda &amp; teaching journal</div>'
                            : '<span class="ts-text-muted">Otomatis terisi saat presensi disimpan</span>') +
                    '</td>' +
                    '<td style="font-size:12px;">' +
                        '<div style="margin-bottom:3px;"><span class="ts-badge ts-badge-green" style="font-size:10.5px;">' + esc(r.perkembangan) + '</span>' + (r.presensiNotes.length > 0 ? ' <span class="ts-badge ts-badge-orange" style="font-size:10px;">' + r.presensiNotes.length + ' catatan sesi</span>' : '') + '</div>' +
                        '<div style="font-size:11.5px; color:var(--ts-text);">' + notePreview + '</div>' +
                    '</td>' +
                    '<td><div style="display:flex; gap:5px; flex-wrap:wrap;">' +
                        '<button type="button" class="ts-btn ts-btn-brown ts-btn-xs" onclick="window.tsPdf.printRapor(\'' + esc(r.studentId) + '\', \'' + esc(mk) + '\')">🖨️ Cetak Rapor</button>' +
                        '<button type="button" class="ts-btn ts-btn-success ts-btn-xs" onclick="window.tsPdf.sendRaporWa(\'' + esc(r.studentId) + '\', \'' + esc(mk) + '\')">💬 Kirim ke Orang Tua</button>' +
                    '</div></td>' +
                '</tr>';
            }).join("");

            return '' +
                '<div style="background:var(--ts-teal-soft); border:1px solid #9EE0CB; border-left:4px solid var(--ts-teal); border-radius:12px; padding:10px 14px; margin-bottom:14px; font-size:12.5px; color:#0E5A45; display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap;">' +
                    '<div>✨ <b>Rapor Otomatis Tersinkron:</b> Agenda pertemuan, materi, teaching journal, rekap Hadir–Alpha, dan catatan anak dari <b>Presensi Mengajar</b> &amp; <b>Sesiku</b> langsung tergenerate ke rapor tanpa input nilai angka.</div>' +
                    '<button type="button" class="ts-btn ts-btn-success ts-btn-xs" onclick="window.tsAbsensiJurnal && window.tsAbsensiJurnal.openPresensiHub()">📝 Isi Presensi Mengajar</button>' +
                '</div>' +

                (isOthersRoom
                    ? '<div style="background:#FFF7EA; border:1px solid #F9CEA0; border-left:4px solid var(--ts-orange); border-radius:12px; padding:10px 14px; margin-bottom:12px; font-size:12.5px; color:#8A4300;">🏫 <b>Ruang Khusus Admin &amp; Manager:</b> Menampilkan rapor siswa yang diajar oleh pengajar lain. Gunakan filter pengajar untuk mencetak satuan maupun paket <code>.zip</code>.</div>'
                    : '<div style="background:#EEF2FF; border:1px solid #C7D4FE; border-left:4px solid var(--ts-blue); border-radius:12px; padding:9px 14px; margin-bottom:12px; font-size:12px; color:#1E3A8A;">👤 <b>Rapor Siswa Saya (' + esc(user ? user.nama : "") + '):</b> Hanya menampilkan siswa dari kelas yang Anda ajar (' + liveRows.length + ' siswa).</div>') +

                '<div class="portal-toolbar">' +
                    '<div class="portal-toolbar-filters">' +
                        '<input type="month" class="ts-input" value="' + esc(mk) + '" onchange="window.tsPdf.setAutoRaporFilter(this.value, null, null, null)">' +
                        rapTutorFilterHtml +
                        '<select class="ts-select" onchange="window.tsPdf.setAutoRaporFilter(null, this.value, null, null)">' + rapProgOpts + '</select>' +
                        '<select class="ts-select" onchange="window.tsPdf.setAutoRaporFilter(null, null, this.value, null)">' + rapSesiOpts + '</select>' +
                        '<input type="text" id="ts-rapor-search-inp" class="ts-input" placeholder="🔍 Cari nama siswa..." value="' + esc(_raporSearch) + '" oninput="window.tsPdf.onAutoRaporSearchLive(this.value)">' +
                    '</div>' +
                    '<div class="portal-toolbar-actions">' +
                        (window._lastAutoRaporStudentIds.length > 0
                            ? '<button type="button" class="ts-btn ts-btn-gold ts-btn-sm" onclick="window.tsPdf.downloadBatchRaporZip(window._lastAutoRaporStudentIds, \'' + esc(mk) + '\')">📦 Unduh Semua (.zip)</button>' +
                              '<button type="button" class="ts-btn ts-btn-primary ts-btn-sm" onclick="window.tsPdf.openBatchRaporPdfModal(window._lastAutoRaporStudentIds, 0, \'' + esc(mk) + '\')">📑 Buka Batch PDF (' + window._lastAutoRaporStudentIds.length + ' Siswa)</button>'
                            : '') +
                    '</div>' +
                '</div>' +

                '<div class="ts-table-wrap">' +
                    '<table class="ts-table">' +
                        '<thead><tr><th>No</th><th>Siswa, Program &amp; Sesi</th><th>Presensi (' + esc(getMonthLabel(mk)) + ')</th><th>Materi &amp; Teaching Journal</th><th>Perkembangan &amp; Catatan Tutor</th><th>Aksi</th></tr></thead>' +
                        '<tbody>' + (rowsHtml || '<tr><td colspan="6" class="ts-text-center" style="padding:26px; color:var(--ts-muted);">Belum ada siswa aktif pada filter ini.</td></tr>') + '</tbody>' +
                    '</table>' +
                '</div>';
        },

        // Kompatibilitas bila ada tombol lama memanggil openFormRapor
        openFormRapor: function(studentIdOpt) {
            var mk = ensureRaporMonth();
            if (studentIdOpt) {
                this.openBatchRaporPdfModal([studentIdOpt], 0, mk);
                return;
            }
            var user = window.tsAuth.getUser();
            var list = getAccessibleStudentsForRapor(user).map(function(s) { return s.id; });
            if (list.length === 0) {
                window.tsApp.toast("Belum ada siswa aktif.", "error");
                return;
            }
            this.openBatchRaporPdfModal(list, 0, mk);
        },

        // === MODAL BATCH PDF RAPOR (EDIT CATATAN KHUSUS TUTOR & PERKEMBANGAN + CETAK 1 / SEMUA) ===
        openBatchRaporPdfModal: function(studentIds, activeIndex, monthKeyOpt) {
            var mk = monthKeyOpt || this._batchMonthKey || ensureRaporMonth();
            var curUser = window.tsAuth.getUser();
            var validIds = (Array.isArray(studentIds) ? studentIds : []).filter(function(sid) {
                return canAccessStudentRapor(curUser, sid, mk) && Boolean(buildLiveRapor(sid, mk));
            });
            if (validIds.length === 0) {
                window.tsApp.toast("🔒 Anda hanya dapat mencetak rapor siswa yang Anda ajar.", "error");
                return;
            }

            this._batchStudentIds = validIds;
            this._batchActiveIdx = Math.max(0, Math.min(validIds.length - 1, Number(activeIndex) || 0));
            this._batchMonthKey = mk;

            var curStudentId = validIds[this._batchActiveIdx];
            var curRapor = buildLiveRapor(curStudentId, mk);
            var esc = window.tsApp.escapeHtml;

            var studentTabsHtml = validIds.map(function(sid, idx) {
                var rObj = buildLiveRapor(sid, mk);
                var isAct = (idx === window.tsPdf._batchActiveIdx);
                return '<button type="button" class="ts-btn ' + (isAct ? 'ts-btn-primary' : 'ts-btn-outline') + ' ts-btn-xs" onclick="window.tsPdf.openBatchRaporPdfModal(window.tsPdf._batchStudentIds, ' + idx + ', \'' + esc(mk) + '\')">' +
                    (idx + 1) + '. ' + esc(rObj ? rObj.studentName : "Siswa") + (rObj ? ' (' + rObj.agendaLogs.length + ')' : '') +
                '</button>';
            }).join("");

            var perkOpts = PERKEMBANGAN_OPTIONS.map(function(opt) {
                return '<option value="' + esc(opt) + '"' + (curRapor.perkembangan === opt ? " selected" : "") + '>' + esc(opt) + '</option>';
            }).join("");

            var singleSheet = this.buildSingleRaporSheetHtml(curRapor, false);
            _pendingPrintHtml = singleSheet;
            _pendingPrintTitle = "Rapor_" + String(curRapor.studentName).replace(/\s+/g, "_") + "_" + mk;

            var html =
                '<div style="background:var(--ts-cream); border:1px solid var(--ts-border); border-radius:12px; padding:10px 12px; margin-bottom:12px;">' +
                    '<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:8px;">' +
                        '<strong style="font-size:12.5px; color:var(--ts-brown);">📑 Rapor Otomatis ' + esc(getMonthLabel(mk)) + ' (' + validIds.length + ' Siswa):</strong>' +
                        '<div style="display:flex; gap:6px; flex-wrap:wrap;">' +
                            (validIds.length > 1 ? '<button type="button" class="ts-btn ts-btn-brown ts-btn-xs" onclick="window.tsPdf.printAllBatchRapors()">🖨️ Cetak Semua (' + validIds.length + ' PDF)</button>' : '') +
                            '<button type="button" class="ts-btn ts-btn-gold ts-btn-xs" onclick="window.tsPdf.downloadBatchRaporZip(window.tsPdf._batchStudentIds, \'' + esc(mk) + '\')">📦 Unduh .zip (' + validIds.length + ')</button>' +
                            '<button type="button" class="ts-btn ts-btn-primary ts-btn-xs" onclick="window.tsPdf.executePendingPrint()">🖨️ Cetak PDF Anak Ini</button>' +
                            '<button type="button" class="ts-btn ts-btn-success ts-btn-xs" onclick="window.tsPdf.sendRaporWa(\'' + esc(curRapor.studentId) + '\', \'' + esc(mk) + '\')">💬 WA Anak Ini</button>' +
                        '</div>' +
                    '</div>' +
                    (validIds.length > 1 ? '<div style="display:flex; gap:5px; flex-wrap:wrap;">' + studentTabsHtml + '</div>' : '') +
                '</div>' +

                '<form onsubmit="window.tsPdf.saveInlineBatchRapor(event, \'' + esc(curRapor.studentId) + '\', \'' + esc(mk) + '\')" style="background:#FFFBF6; border:1.5px dashed var(--ts-orange); border-radius:12px; padding:12px 14px; margin-bottom:12px;">' +
                    '<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:8px;">' +
                        '<strong style="font-size:12.5px; color:var(--ts-brown);">✏️ Catatan Khusus Tutor &amp; Profil Perkembangan — ' + esc(curRapor.studentName) + '</strong>' +
                        '<div style="display:flex; gap:6px; flex-wrap:wrap;">' +
                            (curRapor.suggestedNote ? '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsPdf.fillSuggestedTutorNote(\'' + esc(curRapor.studentId) + '\', \'' + esc(mk) + '\')">📥 Susun dari Catatan Sesi &amp; Sesiku</button>' : '') +
                            '<button type="submit" class="ts-btn ts-btn-success ts-btn-xs">💾 Simpan &amp; Perbarui PDF</button>' +
                        '</div>' +
                    '</div>' +
                    '<div class="portal-form-grid" style="margin-bottom:8px;">' +
                        '<div class="ts-form-group" style="margin-bottom:0;"><label class="ts-label" style="font-size:11px;">Perkembangan Belajar (Kualitatif)</label><select id="br-perkembangan" class="ts-select" style="padding:7px 10px; font-size:12px;">' + perkOpts + '</select></div>' +
                        '<div class="ts-form-group" style="margin-bottom:0; display:flex; align-items:flex-end;">' +
                            '<div style="font-size:11.5px; color:var(--ts-muted); padding:7px 10px; background:var(--ts-cream); border:1px solid var(--ts-border); border-radius:10px; width:100%;">' +
                                '📷 <i>Foto laporan absensi sengaja tidak dilampirkan ke dalam Rapor.</i>' +
                            '</div>' +
                        '</div>' +
                    '</div>' +
                    '<div class="ts-form-group" style="margin-bottom:0;">' +
                        '<label class="ts-label" style="font-size:11px;">Catatan Khusus Tutor &amp; Rekomendasi untuk Orang Tua</label>' +
                        '<textarea id="br-catatan" class="ts-textarea" rows="3" style="font-size:12.5px;" placeholder="Tuliskan rangkuman perkembangan anak, kekuatan, hal yang perlu dilatih di rumah...">' + esc(curRapor.catatanKhususTutor || "") + '</textarea>' +
                    '</div>' +
                '</form>' +

                '<div id="ts-pdf-live-canvas" style="border:1.5px solid #D9C8B6; border-radius:12px; overflow:hidden; background:#fff;">' + singleSheet + '</div>';

            window.tsApp.openDynamicModal("📄 Rapor Otomatis & Editor PDF (" + (this._batchActiveIdx + 1) + "/" + validIds.length + ")", html, 940);
        },

        fillSuggestedTutorNote: function(studentId, monthKey) {
            var live = buildLiveRapor(studentId, monthKey);
            var el = document.getElementById("br-catatan");
            if (!live || !el) return;
            if (!live.suggestedNote) {
                window.tsApp.toast("Belum ada catatan khusus anak pada presensi maupun Sesiku untuk periode ini.", "");
                return;
            }
            el.value = live.suggestedNote;
            window.tsApp.toast("Catatan dari agenda presensi & Sesiku dimasukkan. Silakan poles lalu klik Simpan!", "success");
        },

        saveInlineBatchRapor: function(e, studentId, monthKey) {
            e.preventDefault();
            var mk = monthKey || ensureRaporMonth();
            var live = buildLiveRapor(studentId, mk);
            if (!live) return;

            var perkVal = (document.getElementById("br-perkembangan") || {}).value || "Berkembang Baik";
            var catVal = ((document.getElementById("br-catatan") || {}).value || "").trim();
            var showPhoto = Boolean((document.getElementById("br-show-photo") || {}).checked);
            var curUser = window.tsAuth.getUser();

            var list = window.tsDB.get("raporList") || [];
            var idx = list.findIndex(function(x) {
                return x.id === live.id || (x.studentId === studentId && x.monthKey === mk);
            });

            var payload = {
                id: live.id,
                monthKey: mk,
                periode: live.periode,
                studentId: live.studentId,
                studentName: live.studentName,
                programId: live.programId,
                jenisKelas: live.jenisKelas,
                sesiLabel: live.sesiLabel,
                tutorUsername: curUser ? curUser.username : "",
                tutorName: live.tutorName,
                kehadiran: live.kehadiran,
                perkembangan: perkVal,
                catatanKhususTutor: catVal,
                tampilkanFoto: showPhoto,
                totalAgenda: live.agendaLogs.length,
                updatedAt: window.tsApp.getTodayISO()
            };

            if (idx !== -1) list[idx] = payload;
            else list.unshift(payload);

            window.tsDB.set("raporList", list);
            rerender();
            window.tsApp.toast("Catatan & perkembangan rapor " + live.studentName + " tersimpan!", "success");
            this.openBatchRaporPdfModal(this._batchStudentIds, this._batchActiveIdx, mk);
        },

        printAllBatchRapors: function() {
            var mk = this._batchMonthKey || ensureRaporMonth();
            var self = this;
            var combined = "";
            var count = 0;
            (this._batchStudentIds || []).forEach(function(sid) {
                var r = buildLiveRapor(sid, mk);
                if (!r) return;
                combined += self.buildSingleRaporSheetHtml(r, count > 0);
                count++;
            });
            if (!combined) return;
            var host = document.getElementById("ts-print-host");
            if (!host) return;
            var oldTitle = document.title;
            host.innerHTML = combined;
            document.title = "Rapor_Batch_TrikaSentia_" + mk + "_" + count + "_Siswa";
            setTimeout(function() {
                window.print();
                setTimeout(function() { document.title = oldTitle; }, 400);
            }, 120);
        },

        downloadBatchRaporZip: async function(studentIds, monthKeyOpt) {
            var mk = monthKeyOpt || this._batchMonthKey || ensureRaporMonth();
            var curUser = window.tsAuth.getUser();
            var ids = (Array.isArray(studentIds) ? studentIds : []).filter(function(sid) {
                return canAccessStudentRapor(curUser, sid, mk) && Boolean(buildLiveRapor(sid, mk));
            });
            if (ids.length === 0) {
                window.tsApp.toast("Tidak ada data rapor siswa untuk diunduh.", "error");
                return;
            }

            var progressBar = document.createElement("div");
            progressBar.style.cssText = "position:fixed; top:20px; left:50%; transform:translateX(-50%); background:#5C371C; color:#FFF9F2; padding:12px 22px; border-radius:26px; font-size:13px; font-weight:700; box-shadow:0 10px 26px rgba(0,0,0,0.3); z-index:9999999; text-align:center;";
            progressBar.textContent = "⏳ Memuat mesin pembuat PDF & ZIP...";
            document.body.appendChild(progressBar);

            var tempHost = null;
            try {
                if (typeof window.tsLoadExtScript === "function") {
                    if (!window.JSZip) {
                        await window.tsLoadExtScript("https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js");
                    }
                    if (!window.html2pdf) {
                        await window.tsLoadExtScript("https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js");
                    }
                }
                if (!window.JSZip || !window.html2pdf) {
                    throw new Error("Library JSZip / html2pdf gagal dimuat. Periksa koneksi internet.");
                }

                var zip = new window.JSZip();
                tempHost = document.createElement("div");
                tempHost.style.cssText = "position:fixed; left:-10000px; top:0; width:794px; background:#ffffff; z-index:-1;";
                document.body.appendChild(tempHost);

                var usedNames = {};
                for (var i = 0; i < ids.length; i++) {
                    var r = buildLiveRapor(ids[i], mk);
                    if (!r) continue;
                    progressBar.textContent = "📦 Membuat PDF Rapor (" + (i + 1) + "/" + ids.length + "): " + r.studentName + "...";

                    tempHost.innerHTML = this.buildSingleRaporSheetHtml(r, false);
                    var safeName = String(r.studentName || "Siswa").replace(/[^a-zA-Z0-9]+/g, "_").replace(/^_+|_+$/g, "");
                    var fileKey = "Rapor_" + safeName + "_" + mk;
                    if (usedNames[fileKey]) {
                        usedNames[fileKey]++;
                        fileKey += "_" + usedNames[fileKey];
                    } else {
                        usedNames[fileKey] = 1;
                    }

                    var pdfBlob = await window.html2pdf()
                        .set({
                            margin: 8,
                            filename: fileKey + ".pdf",
                            image: { type: "jpeg", quality: 0.92 },
                            html2canvas: { scale: 2, useCORS: true, logging: false },
                            jsPDF: { unit: "mm", format: "a4", orientation: "portrait" }
                        })
                        .from(tempHost)
                        .outputPdf("blob");

                    zip.file(fileKey + ".pdf", pdfBlob);
                }

                progressBar.textContent = "🗜️ Mengemas file .zip...";
                var zipBlob = await zip.generateAsync({ type: "blob" });
                var url = URL.createObjectURL(zipBlob);
                var link = document.createElement("a");
                link.href = url;
                link.download = "Rapor_TrikaSentia_" + mk + "_" + ids.length + "_Siswa.zip";
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
                setTimeout(function() { URL.revokeObjectURL(url); }, 2500);

                window.tsApp.toast("✅ Berhasil mengunduh " + ids.length + " Rapor dalam format .zip!", "success");
            } catch (err) {
                console.error("Download ZIP Rapor error:", err);
                window.tsApp.toast("❌ Gagal membuat file .zip: " + (err ? err.message : "Error"), "error");
            } finally {
                if (tempHost && tempHost.parentNode) tempHost.remove();
                if (progressBar && progressBar.parentNode) progressBar.remove();
            }
        },

        printRapor: function(studentId, monthKeyOpt) {
            var mk = monthKeyOpt || ensureRaporMonth();
            this.openBatchRaporPdfModal([studentId], 0, mk);
        },

        sendRaporWa: function(studentId, monthKeyOpt) {
            var self = this;
            window.tsApp.dialog("confirm", "Kirim Rapor ke WhatsApp", "Sistem akan menampilkan PDF Rapor terlebih dahulu agar Anda bisa menyimpannya.\n\nSetelah WhatsApp terbuka, silakan *Lampirkan (Attach)* file PDF rapor tersebut secara manual ke dalam chat WhatsApp.\n\nLanjutkan?", "", function(ok) {
                if (!ok) return;
                
                var mk = monthKeyOpt || ensureRaporMonth();
                var r = buildLiveRapor(studentId, mk);
                if (!r) return;

                // Catat sebagai terkirim
                var sentStatus = window.tsDB.get("raporSentStatus") || {};
                if (!sentStatus[mk]) sentStatus[mk] = {};
                sentStatus[mk][studentId] = true;
                window.tsDB.set("raporSentStatus", sentStatus);
                rerender();

                var kh = r.kehadiran;
                var kehadiranStr = kh.H + " dari " + kh.total + " pertemuan (" + kh.persenHadir + "%)";
                
                var cfg = window.tsDB.get("config") || {};
                var bimbelName = cfg.brandName || "Trika Sentia Learning Centre";
                var tpls = cfg.waTemplates || {};
                var defaultRaporTpl = "Halo [Ortu],\nBerikut kami lampirkan *PDF Rapor Perkembangan & Agenda Belajar* ananda *[Siswa]* untuk periode *[Periode]*.\n\nKehadiran: [Kehadiran]\nPerkembangan: *[Perkembangan]*\n\nTerima kasih atas kerja sama dan kepercayaan Bapak/Ibu bersama *[Bimbel]*.";
                
                var msg = (tpls.rapor || defaultRaporTpl)
                    .replace(/\[Ortu\]/g, r.ortuNama)
                    .replace(/\[Bimbel\]/g, bimbelName)
                    .replace(/\[Periode\]/g, r.periode)
                    .replace(/\[Siswa\]/g, r.studentName)
                    .replace(/\[Kehadiran\]/g, kehadiranStr)
                    .replace(/\[Perkembangan\]/g, r.perkembangan);

                // Buka preview PDF dulu (biar user bisa download), lalu delay sedikit buka WA-nya
                self.printRapor(studentId, mk);
                setTimeout(function() {
                    window.tsApp.openWhatsApp(r.ortuWa, msg);
                }, 1500);
            });
        },

        // === 2. EDIT & CETAK BROSUR (UMUM & PER PROGRAM) ===
        openEditBrosurModal: function(programId) {
            if (!window.tsAuth.hasRole(["manager", "admin", "fulltimer"])) {
                window.tsApp.toast("Hanya Manager, Admin, atau Full Timer yang dapat mengedit brosur.", "error");
                return;
            }
            var cfg = window.tsDB.get("config") || {};
            var customMap = cfg.brochureCustom || {};
            var esc = window.tsApp.escapeHtml;
            var isAll = !programId || programId === "ALL";

            if (isAll) {
                var cAll = customMap.ALL || {};
                var hlText = (cfg.highlights || []).map(function(h) { return h.title + " — " + h.desc; }).join("\n");
                var htmlAll =
                    '<form onsubmit="window.tsPdf.saveEditBrosur(event, \'ALL\')">' +
                        '<div class="portal-form-grid">' +
                            '<div class="ts-form-group full-span"><label class="ts-label">Judul Header Brosur *</label><input type="text" id="eb-title" class="ts-input" value="' + esc(cAll.customTitle || cfg.brandName || "") + '" required></div>' +
                            '<div class="ts-form-group"><label class="ts-label">Jenjang / Subjudul Atas</label><input type="text" id="eb-levels" class="ts-input" value="' + esc(cfg.levelsText || "") + '"></div>' +
                            '<div class="ts-form-group"><label class="ts-label">Tagline</label><input type="text" id="eb-tagline" class="ts-input" value="' + esc(cfg.tagline || "") + '"></div>' +
                            '<div class="ts-form-group full-span"><label class="ts-label">Teks Banner Promo</label><input type="text" id="eb-promo" class="ts-input" value="' + esc(cfg.promoBanner || "") + '"></div>' +
                            '<div class="ts-form-group full-span"><label class="ts-label">Daftar Keunggulan Brosur (1 baris = 1 poin)</label><textarea id="eb-benefits" class="ts-textarea" rows="3">' + esc(cAll.benefitsText || hlText) + '</textarea></div>' +
                            '<div class="ts-form-group full-span"><label class="ts-label">Catatan Kaki / Info Pendaftaran Brosur</label><input type="text" id="eb-footer" class="ts-input" value="' + esc(cAll.footerNote || "Kuota terbatas per ruangan (Max 10 siswa). Hubungi kami untuk jadwal terbaru!") + '"></div>' +
                        '</div>' +
                        '<div style="display:flex; justify-content:flex-end; gap:8px; margin-top:10px;">' +
                            '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsApp.closeModal(\'modal-ts-dynamic\')">Batal</button>' +
                            '<button type="submit" class="ts-btn ts-btn-primary ts-btn-sm">💾 Simpan &amp; Preview PDF</button>' +
                        '</div>' +
                    '</form>';
                window.tsApp.openDynamicModal("✏️ Edit Brosur Umum Semua Program", htmlAll, 640);
                return;
            }

            var prog = (window.tsDB.get("programs") || []).find(function(p) { return p.id === programId; });
            if (!prog) return;
            var cProg = customMap[programId] || {};

            var htmlProg =
                '<form onsubmit="window.tsPdf.saveEditBrosur(event, \'' + esc(programId) + '\')">' +
                    '<div class="portal-form-grid">' +
                        '<div class="ts-form-group"><label class="ts-label">Nama Program *</label><input type="text" id="eb-p-nama" class="ts-input" value="' + esc(prog.nama) + '" required></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Jenjang *</label><input type="text" id="eb-p-jenjang" class="ts-input" value="' + esc(prog.jenjang) + '" required></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Jenis Kelas *</label><input type="text" id="eb-p-jenis" class="ts-input" value="' + esc(prog.jenisKelas) + '" required></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Label Stiker Brosur</label><input type="text" id="eb-p-badge" class="ts-input" value="' + esc(cProg.badgeText || ("Max " + prog.maxSiswaPerKelas + " Siswa / Kelas")) + '"></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Pertemuan / Bulan *</label><input type="number" id="eb-p-pert" class="ts-input" min="1" value="' + prog.jumlahPertemuan + '" required></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Durasi / Sesi (Menit) *</label><input type="number" id="eb-p-dur" class="ts-input" min="30" value="' + prog.durasiMenit + '" required></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Biaya / Pertemuan (Rp) *</label><input type="text" id="eb-p-bpert" class="ts-input" value="' + esc(prog.biayaPerPertemuan) + '" placeholder="Contoh: 20000 atau 15000-25000" required></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Biaya Normal / Bln (Rp) *</label><input type="text" id="eb-p-bbulan" class="ts-input" value="' + esc(prog.biayaPerBulan) + '" placeholder="Contoh: 200000 atau 190000-230000" required></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Biaya Promo / Bln (0 = non-promo)</label><input type="text" id="eb-p-bpromo" class="ts-input" value="' + esc(prog.biayaPromo || 0) + '" placeholder="0 atau 150000-190000"></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Max Siswa / Kelas *</label><input type="number" id="eb-p-max" class="ts-input" min="1" value="' + prog.maxSiswaPerKelas + '" required></div>' +
                        '<div class="ts-form-group full-span"><label class="ts-label">Deskripsi Program *</label><textarea id="eb-p-desc" class="ts-textarea" rows="2" required>' + esc(prog.deskripsi) + '</textarea></div>' +
                        '<div class="ts-form-group full-span"><label class="ts-label">Poin Keunggulan Khusus Program Ini (1 baris = 1 poin centang)</label><textarea id="eb-p-benefits" class="ts-textarea" rows="3" placeholder="Ruangan nyaman ber-AC&#10;Rapor perkembangan berkala&#10;Modul latihan terstruktur">' + esc(cProg.benefitsText || "Ruangan nyaman ber-AC\nPendampingan intensif tutor berpengalaman\nRapor perkembangan siswa berkala") + '</textarea></div>' +
                        '<div class="ts-form-group full-span"><label class="ts-label">Catatan Khusus di Bawah Brosur</label><input type="text" id="eb-p-footer" class="ts-input" value="' + esc(cProg.footerNote || "Daftar sekarang melalui WhatsApp atau formulir online Trika Sentia!") + '"></div>' +
                    '</div>' +
                    '<div style="display:flex; justify-content:flex-end; gap:8px; margin-top:10px;">' +
                        '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsApp.closeModal(\'modal-ts-dynamic\')">Batal</button>' +
                        '<button type="submit" class="ts-btn ts-btn-primary ts-btn-sm">💾 Simpan &amp; Preview PDF</button>' +
                    '</div>' +
                '</form>';
            window.tsApp.openDynamicModal("✏️ Edit Brosur Program — " + esc(prog.nama), htmlProg, 660);
        },

        saveEditBrosur: function(e, programId) {
            e.preventDefault();
            var cfg = window.tsDB.get("config") || {};
            if (!cfg.brochureCustom) cfg.brochureCustom = {};

            if (programId === "ALL") {
                cfg.levelsText = document.getElementById("eb-levels").value.trim() || cfg.levelsText;
                cfg.tagline = document.getElementById("eb-tagline").value.trim() || cfg.tagline;
                cfg.promoBanner = document.getElementById("eb-promo").value.trim();
                cfg.brochureCustom.ALL = {
                    customTitle: document.getElementById("eb-title").value.trim() || cfg.brandName,
                    benefitsText: document.getElementById("eb-benefits").value.trim(),
                    footerNote: document.getElementById("eb-footer").value.trim()
                };
                window.tsDB.set("config", cfg);
                window.tsApp.toast("Brosur Umum diperbarui!", "success");
                rerender();
                this.printBrosur("ALL");
                return;
            }

            var programs = window.tsDB.get("programs") || [];
            var p = programs.find(function(x) { return x.id === programId; });
            if (p) {
                p.nama = document.getElementById("eb-p-nama").value.trim();
                p.jenjang = document.getElementById("eb-p-jenjang").value.trim();
                p.jenisKelas = document.getElementById("eb-p-jenis").value.trim();
                p.jumlahPertemuan = parseInt(document.getElementById("eb-p-pert").value, 10) || 12;
                p.durasiMenit = parseInt(document.getElementById("eb-p-dur").value, 10) || 60;
                var parseFlexFee = function(raw) {
                    var s = String(raw === undefined || raw === null ? "" : raw).trim();
                    if (!s || s === "0") return 0;
                    if (/^[0-9]+$/.test(s)) return parseInt(s, 10) || 0;
                    return s;
                };
                p.biayaPerPertemuan = parseFlexFee(document.getElementById("eb-p-bpert").value);
                p.biayaPerBulan = parseFlexFee(document.getElementById("eb-p-bbulan").value);
                p.biayaPromo = parseFlexFee(document.getElementById("eb-p-bpromo").value);
                p.maxSiswaPerKelas = parseInt(document.getElementById("eb-p-max").value, 10) || 10;
                p.deskripsi = document.getElementById("eb-p-desc").value.trim();
                window.tsDB.set("programs", programs);
            }
            cfg.brochureCustom[programId] = {
                badgeText: document.getElementById("eb-p-badge").value.trim(),
                benefitsText: document.getElementById("eb-p-benefits").value.trim(),
                footerNote: document.getElementById("eb-p-footer").value.trim()
            };
            window.tsDB.set("config", cfg);
            window.tsApp.toast("Brosur " + (p ? p.nama : "") + " tersimpan & tersinkron ke Web Publik!", "success");
            rerender();
            this.printBrosur(programId);
        },

        printBrosur: function(programId) {
            var cfg = window.tsDB.get("config") || {};
            var customMap = cfg.brochureCustom || {};
            var programs = window.tsDB.get("programs") || [];
            var esc = window.tsApp.escapeHtml, rp = window.tsApp.formatRupiah;
            var isAll = !programId || programId === "ALL";
            var list = isAll ? programs : programs.filter(function(p) { return p.id === programId; });
            var cActive = isAll ? (customMap.ALL || {}) : (customMap[programId] || {});

            var fmtBiaya = function(v) { return window.tsApp.formatBiaya ? window.tsApp.formatBiaya(v) : rp(v); };
            var numBiaya = function(v) { return window.tsApp.parseBiayaNumeric ? window.tsApp.parseBiayaNumeric(v) : (Number(v) || 0); };

            var progBlocks = list.map(function(p) {
                var cP = customMap[p.id] || {};
                var promoNum = numBiaya(p.biayaPromo);
                var normalNum = numBiaya(p.biayaPerBulan);
                var hasPromo = promoNum > 0 && (promoNum < normalNum || String(p.biayaPromo).indexOf("-") !== -1);
                var badgeStr = cP.badgeText || ("Max " + p.maxSiswaPerKelas + " Siswa");
                var extraPoints = (!isAll && cP.benefitsText)
                    ? '<ul style="margin:8px 0 10px; padding-left:18px; font-size:11.5px; color:#3E2411;">' +
                      cP.benefitsText.split("\n").filter(Boolean).map(function(ln) { return '<li>✅ ' + esc(ln.trim()) + '</li>'; }).join("") +
                      '</ul>'
                    : '';

                return '<div style="border:2px solid #F58A1F; border-radius:14px; overflow:hidden; background:#fff; break-inside:avoid;">' +
                    '<div style="background:linear-gradient(135deg, #5C371C, #8B5A2B); color:#fff; padding:10px 14px; display:flex; justify-content:space-between; align-items:center;"><div><strong style="font-size:15px;">' + esc(p.nama) + '</strong><div style="font-size:10.5px; color:#FCE7CC;">' + esc(p.jenjang) + '</div></div><span style="background:#FBC02D; color:#3E2411; font-size:10px; font-weight:800; padding:3px 9px; border-radius:99px;">' + esc(badgeStr) + '</span></div>' +
                    '<div style="padding:12px 14px; font-size:11.5px;"><p style="margin:0 0 8px; color:#555;">' + esc(p.deskripsi) + '</p>' +
                    '<table class="pdf-table" style="margin:0 0 8px; font-size:11px;"><tr><th>Jenis</th><td>' + esc(p.jenisKelas) + '</td><th>Pertemuan</th><td>' + p.jumlahPertemuan + 'x/bln</td></tr><tr><th>Durasi</th><td>' + p.durasiMenit + ' mnt</td><th>Per Sesi</th><td><b>' + fmtBiaya(p.biayaPerPertemuan) + '</b></td></tr></table>' +
                    extraPoints +
                    '<div style="background:#FFF4E5; border:1.5px dashed #F58A1F; border-radius:10px; padding:8px 12px; display:flex; justify-content:space-between; align-items:center;"><span style="font-weight:700;">Biaya Bulanan:</span><div>' + (hasPromo ? '<span style="text-decoration:line-through; color:#888; margin-right:6px;">' + fmtBiaya(p.biayaPerBulan) + '</span><strong style="color:#D6382C; font-size:16px;">' + fmtBiaya(p.biayaPromo) + '</strong>' : '<strong style="font-size:16px;">' + fmtBiaya(p.biayaPerBulan) + '</strong>') + ' /bln</div></div></div>' +
                '</div>';
            }).join("");

            var allBenefitsHtml = "";
            if (isAll && cActive.benefitsText) {
                allBenefitsHtml = '<div style="background:#FFF7EC; border:1px solid #EADBC8; border-radius:12px; padding:10px 14px; margin-bottom:12px; font-size:11.5px;"><strong style="color:#5C371C;">✨ Keunggulan Belajar di Trika Sentia:</strong><div style="display:grid; grid-template-columns:repeat(2, 1fr); gap:6px; margin-top:6px;">' +
                    cActive.benefitsText.split("\n").filter(Boolean).map(function(ln) { return '<div>✅ ' + esc(ln.trim()) + '</div>'; }).join("") +
                '</div></div>';
            }

            var sheetHtml =
                '<div class="pdf-sheet" style="background:#FFFBF6;">' +
                    '<div style="background:linear-gradient(135deg, #F58A1F, #5C371C); color:#fff; border-radius:16px; padding:18px 20px; display:flex; align-items:center; gap:14px; margin-bottom:14px;">' +
                        '<img src="./icon-192.png" alt="Logo" style="width:70px; height:70px; background:#FFFBF6; border-radius:14px; object-fit:cover;">' +
                        '<div><div style="font-size:11px; font-weight:800; color:#FFF4CC;">BIMBINGAN BELAJAR ' + esc(cfg.levelsText) + '</div><div style="font-family:var(--ts-font-display); font-size:25px; font-weight:700;">' + esc((isAll && cActive.customTitle) ? cActive.customTitle : cfg.brandName) + '</div><div style="font-size:12.5px; color:#FBC02D; font-weight:700;">"' + esc(cfg.tagline) + '"</div></div>' +
                    '</div>' +
                    (cfg.promoBanner ? '<div style="background:#FBC02D; color:#3E2411; text-align:center; font-weight:800; font-size:12px; padding:7px 12px; border-radius:10px; margin-bottom:14px;">🎉 ' + esc(cfg.promoBanner) + '</div>' : '') +
                    '<div style="display:grid; grid-template-columns:' + (isAll ? "repeat(2, 1fr)" : "1fr") + '; gap:12px; margin-bottom:12px;">' + progBlocks + '</div>' +
                    allBenefitsHtml +
                    (cActive.footerNote ? '<div style="text-align:center; font-size:11.5px; font-weight:700; color:#5C371C; margin-bottom:10px;">📌 ' + esc(cActive.footerNote) + '</div>' : '') +
                    '<div style="background:#5C371C; color:#FFF9F2; border-radius:12px; padding:11px 15px; display:flex; justify-content:space-between; flex-wrap:wrap; gap:8px; font-size:11.5px;"><div>📍 ' + esc(cfg.address) + '</div><div>📞 WA: ' + esc(cfg.whatsappDisplay) + ' • 📸 ' + esc(cfg.instagram) + '</div></div>' +
                '</div>';

            var canEditB = window.tsAuth && window.tsAuth.hasRole(["manager", "admin", "fulltimer"]);
            var editBtn = canEditB
                ? '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsPdf.openEditBrosurModal(\'' + esc(isAll ? "ALL" : programId) + '\')">⚙️ Edit Data Brosur</button>'
                : '';

            openPrintPreviewModal(isAll ? "📄 Brosur Umum Semua Program" : "📄 Brosur Program", sheetHtml, isAll ? "Brosur_Umum_Trika_Sentia" : "Brosur_Program_Trika_Sentia", editBtn);
        },

        // === 3. EDIT & CETAK PDF JADWAL BULANAN + LAMPIRAN ABSENSI ===
        openEditJadwalPdfModal: function(monthKeyOpt) {
            if (!window.tsAuth.hasRole(["manager", "admin", "fulltimer"])) return;
            var cfg = window.tsDB.get("config") || {};
            var jp = cfg.jadwalPdfCustom || {};
            var esc = window.tsApp.escapeHtml;
            var mk = monthKeyOpt || _selectedMonthJadwal || window.tsApp.getMonthKey();

            var html =
                '<form onsubmit="window.tsPdf.saveEditJadwalPdf(event, \'' + esc(mk) + '\')">' +
                    '<div class="ts-form-group"><label class="ts-label">Judul Halaman Jadwal *</label><input type="text" id="ej-judul" class="ts-input" value="' + esc(jp.judulJadwal || "JADWAL MENGAJAR PER HARI") + '" required></div>' +
                    '<div class="ts-form-group"><label class="ts-label">Catatan / Pengumuman di Halaman Jadwal</label><textarea id="ej-sub" class="ts-textarea" rows="2" placeholder="Contoh: Harap tutor hadir 10 menit sebelum jam kelas dimulai.">' + esc(jp.subJudulJadwal || "Harap hadir tepat waktu sesuai jadwal kelas. Perubahan jadwal harap dikoordinasikan ke Admin/Manager.") + '</textarea></div>' +
                    '<div class="ts-form-group"><label class="ts-label">Catatan Kaki Lembar Absensi Siswa</label><input type="text" id="ej-abs-note" class="ts-input" value="' + esc(jp.catatanAbsensi || "Keterangan: H = Hadir, S = Sakit, I = Izin, A = Alpha (≥ 5x Alpha wajib tindak lanjut).") + '"></div>' +
                    '<div class="portal-form-grid">' +
                        '<div class="ts-form-group"><label class="ts-label">Nama Penanda Tangan Manager</label><input type="text" id="ej-mgr" class="ts-input" value="' + esc(jp.namaManager || "Miss Ratna") + '"></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Tampilkan Blok Tanda Tangan</label><select id="ej-ttd" class="ts-select"><option value="yes"' + (jp.tampilkanTtd !== false ? " selected" : "") + '>Ya, Tampilkan Tanda Tangan</option><option value="no"' + (jp.tampilkanTtd === false ? " selected" : "") + '>Tidak Perlu</option></select></div>' +
                    '</div>' +
                    '<div style="display:flex; justify-content:flex-end; gap:8px; margin-top:10px;">' +
                        '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsApp.closeModal(\'modal-ts-dynamic\')">Batal</button>' +
                        '<button type="submit" class="ts-btn ts-btn-primary ts-btn-sm">💾 Simpan &amp; Preview PDF Jadwal</button>' +
                    '</div>' +
                '</form>';
            window.tsApp.openDynamicModal("✏️ Edit Template PDF Jadwal & Absensi", html, 580);
        },

        saveEditJadwalPdf: function(e, monthKey) {
            e.preventDefault();
            var cfg = window.tsDB.get("config") || {};
            cfg.jadwalPdfCustom = {
                judulJadwal: document.getElementById("ej-judul").value.trim() || "JADWAL MENGAJAR PER HARI",
                subJudulJadwal: document.getElementById("ej-sub").value.trim(),
                catatanAbsensi: document.getElementById("ej-abs-note").value.trim(),
                namaManager: document.getElementById("ej-mgr").value.trim() || "Miss Ratna",
                tampilkanTtd: document.getElementById("ej-ttd").value === "yes"
            };
            window.tsDB.set("config", cfg);
            window.tsApp.toast("Pengaturan PDF Jadwal disimpan!", "success");
            this.printJadwalBulanan(monthKey);
        },

        printJadwalBulanan: function(monthKeyOpt) {
            var monthKey = monthKeyOpt || _selectedMonthJadwal || window.tsApp.getMonthKey();
            _selectedMonthJadwal = monthKey;
            var user = window.tsAuth.getUser();
            var esc = window.tsApp.escapeHtml;
            var staffMap = getStaffNameMap();
            var cfg = window.tsDB.get("config") || {};
            var jp = cfg.jadwalPdfCustom || {};

            var progsMap = {}; (window.tsDB.get("programs") || []).forEach(function(p) { progsMap[p.id] = p; });

            var allSchedules = window.tsDB.get("schedules") || [];
            var schedules = user
                ? allSchedules.filter(function(s) {
                    return window.tsDB.getSlotTutors(s).indexOf(user.username) !== -1;
                })
                : [];

            schedules.sort(function(a, b) {
                var d = window.tsDB.DAYS_ORDER.indexOf(a.hari) - window.tsDB.DAYS_ORDER.indexOf(b.hari);
                return d !== 0 ? d : (window.tsDB.timeToMinutes(a.jamMulai) - window.tsDB.timeToMinutes(b.jamMulai));
            });

            var schedRows = schedules.map(function(s, idx) {
                var p = progsMap[s.programId];
                var tNames = window.tsDB.getSlotTutors(s).map(function(u) { return staffMap[u] || u; }).join(", ");
                var q = window.tsDB.getSessionQuota(s);
                return '<tr>' +
                    '<td style="text-align:center;">' + (idx + 1) + '</td>' +
                    '<td><b>' + esc(s.hari) + '</b></td>' +
                    '<td>' + esc(s.jamMulai) + '–' + window.tsDB.getSlotEndTime(s) + ' (' + window.tsDB.formatDurasiLabel(s.durasiMenit) + ')</td>' +
                    '<td><b>' + esc((p ? p.nama : "Program") + " • " + (s.jenisKelas || "Reguler")) + '</b><div style="font-size:10px; color:#666;">' + q.filled + '/' + q.max + ' siswa</div></td>' +
                    '<td>' + esc(tNames || "-") + '</td>' +
                    '<td>' + esc(s.ruangan || "-") + '</td>' +
                '</tr>';
            }).join("");

            var showTtd = jp.tampilkanTtd !== false;
            var mgrName = jp.namaManager || "Miss Ratna";
            var ownerName = user ? user.nama : "-";

            var page1 =
                '<div class="pdf-sheet">' +
                    buildPdfKop("JADWAL & ABSENSI BULANAN") +
                    '<div style="text-align:center; margin-bottom:12px;">' +
                        '<h2 style="margin:0; font-size:17px; color:#5C371C;">' + esc(jp.judulJadwal || "JADWAL MENGAJAR PER HARI") + ' — ' + esc(getMonthLabel(monthKey).toUpperCase()) + '</h2>' +
                        '<div style="font-size:12px; font-weight:800; color:#F58A1F; margin-top:3px;">Pengajar: ' + esc(ownerName) + ' (' + schedules.length + ' Sesi / Minggu)</div>' +
                        (jp.subJudulJadwal ? '<div style="font-size:11px; color:#6E5A4B; margin-top:3px;">' + esc(jp.subJudulJadwal) + '</div>' : '') +
                    '</div>' +
                    '<table class="pdf-table"><thead><tr><th style="width:32px; text-align:center;">No</th><th>Hari</th><th>Jam &amp; Durasi</th><th>Program &amp; Kelas</th><th>Tim Pengajar</th><th>Ruangan</th></tr></thead><tbody>' +
                    (schedRows || '<tr><td colspan="6" style="text-align:center; padding:18px;">Belum ada jadwal mengajar yang ditugaskan untuk akun <b>' + esc(ownerName) + '</b>.</td></tr>') + '</tbody></table>' +
                    (showTtd ? '<div style="text-align:right; margin-top:24px; font-size:11.5px;">Mengetahui Manager Trika Sentia,<div style="height:44px;"></div><b>' + esc(mgrName) + '</b></div>' : '') +
                '</div>';

            var attPages = schedules.map(function(s) {
                var p = progsMap[s.programId];
                var sesiStudents = window.tsDB.getSessionStudents(s);
                var tNames = window.tsDB.getSlotTutors(s).map(function(u) { return staffMap[u] || u; }).join(", ");
                var jmlPert = Math.min(12, Math.max(8, p ? (Number(p.jumlahPertemuan) || 12) : 12));
                var pHead = "";
                for (var i = 1; i <= jmlPert; i++) pHead += '<th style="width:24px; text-align:center; font-size:10px; padding:3px;">P' + i + '</th>';
                var stRows = sesiStudents.map(function(st, idx) {
                    var blanks = "";
                    for (var k = 1; k <= jmlPert; k++) blanks += '<td></td>';
                    return '<tr><td style="text-align:center;">' + (idx + 1) + '</td><td><b>' + esc(st.nama) + '</b></td>' + blanks + '<td></td><td></td><td></td><td></td></tr>';
                }).join("");

                return '<div class="pdf-sheet pdf-page-break">' +
                    buildPdfKop("LAMPIRAN ABSENSI SISWA") +
                    '<div style="display:flex; justify-content:space-between; flex-wrap:wrap; gap:8px; margin-bottom:10px; font-size:12px;">' +
                        '<div><b>Sesi:</b> ' + esc((p ? p.nama : "Program") + " • " + (s.jenisKelas || "Reguler")) + ' (' + esc(s.hari) + ' ' + esc(s.jamMulai) + ' • ' + esc(s.ruangan) + ')</div>' +
                        '<div><b>Pengajar:</b> ' + esc(tNames) + '</div>' +
                        '<div><b>Bulan:</b> ' + esc(getMonthLabel(monthKey)) + '</div>' +
                    '</div>' +
                    '<table class="pdf-table"><thead><tr><th style="width:28px; text-align:center;">No</th><th>Nama Siswa</th>' + pHead + '<th style="width:22px; text-align:center;">H</th><th style="width:22px; text-align:center;">S</th><th style="width:22px; text-align:center;">I</th><th style="width:22px; text-align:center;">A</th></tr></thead><tbody>' +
                    (stRows || '<tr><td colspan="' + (jmlPert + 6) + '" style="text-align:center;">Belum ada siswa di sesi ini.</td></tr>') + '</tbody></table>' +
                    '<div style="font-size:11px; color:#555; margin-top:8px;">' + esc(jp.catatanAbsensi || "Keterangan: H = Hadir, S = Sakit, I = Izin, A = Alpha (≥ 5x Alpha wajib tindak lanjut).") + '</div>' +
                    (showTtd ? '<div style="display:grid; grid-template-columns:1fr 1fr; margin-top:24px; text-align:center; font-size:11.5px;"><div>Mengetahui Manager,<div style="height:44px;"></div><b>' + esc(mgrName) + '</b></div><div>Pengajar,<div style="height:44px;"></div><b>' + esc(tNames) + '</b></div></div>' : '') +
                '</div>';
            }).join("");

            var canEditJ = window.tsAuth && window.tsAuth.hasRole(["manager", "admin", "fulltimer"]);
            var editJadwalBtn = canEditJ
                ? '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsPdf.openEditJadwalPdfModal(\'' + esc(monthKey) + '\')">⚙️ Edit Header &amp; Catatan</button>'
                : '';

            openPrintPreviewModal("📅 PDF Jadwal & Absensi (" + esc(ownerName) + ") — " + getMonthLabel(monthKey), page1 + attPages, "Jadwal_" + String(ownerName).replace(/\s+/g, "_") + "_" + monthKey, editJadwalBtn);
        },

        // === 4A. CETAK PDF SPP PER ANAK (LENGKAP RIWAYAT LUNAS & BELUM BAYAR) ===
        printLaporanSppPerAnak: function(studentId, upToMonthOpt) {
            if (!window.tsAuth.canPrintSppReport()) {
                window.tsApp.toast("Akun Full Timer tidak memiliki izin mencetak laporan SPP.", "error");
                return;
            }
            if (!window.tsSpp || typeof window.tsSpp.getStudentHistoryData !== "function") return;
            var hist = window.tsSpp.getStudentHistoryData(studentId, upToMonthOpt);
            if (!hist) { window.tsApp.toast("Data siswa tidak ditemukan.", "error"); return; }

            var st = hist.student;
            var esc = window.tsApp.escapeHtml;
            var rp = window.tsApp.formatRupiah;
            var prog = (window.tsDB.get("programs") || []).find(function(p) { return p.id === st.programId; });

            var rowsHtml = hist.items.map(function(it, idx) {
                return '<tr style="' + (!it.isPaid ? "background:#FFF8F7;" : "") + '">' +
                    '<td style="text-align:center;">' + (idx + 1) + '</td>' +
                    '<td><b>' + esc(it.monthLabel) + '</b></td>' +
                    '<td style="text-align:right;">' + rp(it.baseTarif) + '</td>' +
                    '<td style="text-align:right; color:#C25E00;">' + (it.discount > 0 ? "-" + rp(it.discount) : "-") + '</td>' +
                    '<td style="text-align:right; font-weight:800;">' + rp(it.netTotal) + '</td>' +
                    '<td style="text-align:center; font-weight:800; color:' + (it.isPaid ? "#1D9A78" : "#EA5B4F") + ';">' + (it.isPaid ? "LUNAS" : "BELUM BAYAR") + (it.isPaid && it.receiptNo && it.receiptNo !== "-" ? '<div style="font-size:9.5px; color:#6E5A4B; font-weight:600;">' + esc(it.receiptNo) + '</div>' : '') + '</td>' +
                    '<td>' + esc(it.receivedBy) + '</td>' +
                    '<td>' + esc(it.paidAt) + '</td>' +
                '</tr>';
            }).join("");

            var sheetHtml =
                '<div class="pdf-sheet">' +
                    buildPdfKop("KARTU RIWAYAT SPP SISWA") +
                    '<div style="text-align:center; margin-bottom:14px;">' +
                        '<h2 style="margin:0; font-size:17px; color:#5C371C;">LAPORAN &amp; RIWAYAT PEMBAYARAN SPP SISWA</h2>' +
                        '<div style="font-size:12px; color:#6E5A4B; font-weight:700;">Dicetak pada: ' + window.tsApp.formatTanggalIndo(window.tsApp.getTodayISO()) + '</div>' +
                    '</div>' +

                    '<table class="pdf-table" style="margin-bottom:14px;">' +
                        '<tr><th style="width:18%;">Nama Siswa</th><td style="width:32%;"><b>' + esc(st.nama) + '</b></td><th style="width:18%;">Program / Kelas</th><td>' + esc(prog ? prog.nama : "-") + ' (' + esc(st.jenisKelas || "Reguler") + ')</td></tr>' +
                        '<tr><th>Orang Tua / WA</th><td>' + esc(st.ortuNama) + ' (' + esc(st.ortuWa) + ')</td><th>Tanggal Masuk</th><td>' + window.tsApp.formatTanggalIndo(st.tglMasuk) + '</td></tr>' +
                    '</table>' +

                    '<div style="display:grid; grid-template-columns:repeat(3,1fr); gap:10px; margin-bottom:14px; text-align:center; font-size:12px;">' +
                        '<div style="background:#E6F7F1; border:1px solid #A7E3D1; border-radius:10px; padding:10px;"><div>Sudah Dibayar (' + hist.paidMonths + ' bln)</div><strong style="font-size:16px; color:#116D54;">' + rp(hist.totalPaid) + '</strong></div>' +
                        '<div style="background:#FDECEB; border:1px solid #F6BEB9; border-radius:10px; padding:10px;"><div>Belum Dibayar (' + hist.unpaidMonths + ' bln)</div><strong style="font-size:16px; color:#B83227;">' + rp(hist.totalUnpaid) + '</strong></div>' +
                        '<div style="background:#FFF2E0; border:1px solid #F9CEA0; border-radius:10px; padding:10px;"><div>Total Diskon</div><strong style="font-size:16px; color:#C25E00;">' + rp(hist.totalDiscount) + '</strong></div>' +
                    '</div>' +

                    '<table class="pdf-table">' +
                        '<thead><tr><th style="width:30px; text-align:center;">No</th><th>Periode Bulan</th><th style="text-align:right;">Tarif SPP</th><th style="text-align:right;">Diskon</th><th style="text-align:right;">Total Bayar</th><th style="text-align:center;">Status</th><th>Diterima Oleh</th><th>Tgl Bayar</th></tr></thead>' +
                        '<tbody>' + rowsHtml + '</tbody>' +
                    '</table>' +

                    '<div style="margin-top:10px; font-size:11px; color:#555;">*Dokumen ini memuat riwayat keseluruhan pembayaran SPP (baik yang sudah lunas maupun yang belum dibayar) sejak bulan siswa mulai bergabung.</div>' +
                    '<div style="display:grid; grid-template-columns:1fr 1fr; margin-top:30px; text-align:center; font-size:12px;">' +
                        '<div>Mengetahui,<br><b>Manager Trika Sentia</b><div style="height:48px;"></div><b>Miss Ratna</b></div>' +
                        '<div>Batam, ' + window.tsApp.formatTanggalIndo(window.tsApp.getTodayISO()) + '<br><b>Admin Keuangan</b><div style="height:48px;"></div><b>' + esc((window.tsAuth.getUser() || {}).nama || "Miss Alifa") + '</b></div>' +
                    '</div>' +
                '</div>';

            openPrintPreviewModal("💳 PDF Riwayat SPP — " + esc(st.nama), sheetHtml, "SPP_" + String(st.nama).replace(/\s+/g, "_"));
        },

        // === 4B. CETAK PDF REKAP SPP BULANAN (SISWA BIMBEL REGULER) ===
        printLaporanSpp: function(monthKeyOpt) {
            if (!window.tsAuth.canPrintSppReport()) {
                window.tsApp.toast("Akun Full Timer tidak memiliki izin mencetak laporan SPP.", "error");
                return;
            }
            var monthKey = monthKeyOpt || _selectedMonthSpp || window.tsApp.getMonthKey();
            var esc = window.tsApp.escapeHtml, rp = window.tsApp.formatRupiah;
            var students = (window.tsDB.get("students") || []).filter(function(s) { return s.status === "Aktif" && !s.isBimbelKhusus; });
            var progsMap = {}; (window.tsDB.get("programs") || []).forEach(function(p) { progsMap[p.id] = p; });
            var monthData = (window.tsDB.get("sppRecords") || {})[monthKey] || {};

            var totalMasuk = 0, lunasCnt = 0, belumCnt = 0;
            var rowsHtml = students.map(function(s, idx) {
                var rec = monthData[s.id];
                var p = progsMap[s.programId];
                var pPromo = p ? window.tsApp.parseBiayaNumeric(p.biayaPromo) : 0;
                var pNormal = p ? window.tsApp.parseBiayaNumeric(p.biayaPerBulan) : 0;
                var base = (rec && rec.baseAmount !== undefined) ? Number(rec.baseAmount) : (pPromo > 0 ? pPromo : pNormal);
                var disc = (rec && rec.discount !== undefined) ? Number(rec.discount) : 0;
                var net = Math.max(0, base - disc);
                var isPaid = Boolean(rec && rec.paid);
                if (isPaid) { lunasCnt++; totalMasuk += net; } else belumCnt++;

                return '<tr style="' + (!isPaid ? "background:#FFF8F7;" : "") + '">' +
                    '<td style="text-align:center;">' + (idx + 1) + '</td>' +
                    '<td><b>' + esc(s.nama) + '</b></td>' +
                    '<td>' + esc(p ? p.nama : "-") + '</td>' +
                    '<td style="text-align:right;">' + rp(base) + '</td>' +
                    '<td style="text-align:right; color:#C25E00;">' + (disc > 0 ? "-" + rp(disc) : "-") + '</td>' +
                    '<td style="text-align:right; font-weight:800;">' + rp(net) + '</td>' +
                    '<td style="text-align:center; font-weight:800; color:' + (isPaid ? "#1D9A78" : "#EA5B4F") + ';">' + (isPaid ? "LUNAS" : "BELUM") + '</td>' +
                    '<td>' + (isPaid ? esc(rec.receivedBy || rec.by || "-") : "-") + '</td>' +
                    '<td>' + (isPaid ? esc(rec.paidAt || "-") : "-") + '</td>' +
                '</tr>';
            }).join("");

            var sheetHtml =
                '<div class="pdf-sheet">' +
                    buildPdfKop("REKAP SPP BULANAN") +
                    '<div style="text-align:center; margin-bottom:14px;"><h2 style="margin:0; font-size:17px; color:#5C371C;">REKAPITULASI PEMBAYARAN SPP — ' + esc(getMonthLabel(monthKey).toUpperCase()) + '</h2></div>' +
                    '<table class="pdf-table"><thead><tr><th style="width:28px; text-align:center;">No</th><th>Nama Siswa</th><th>Program</th><th style="text-align:right;">Tarif</th><th style="text-align:right;">Diskon</th><th style="text-align:right;">Total</th><th style="text-align:center;">Status</th><th>Diterima Oleh</th><th>Tgl Bayar</th></tr></thead><tbody>' +
                    rowsHtml +
                    '<tr style="background:#FFF2E2; font-weight:800;"><td colspan="5" style="text-align:right;">TOTAL MASUK (' + lunasCnt + ' Lunas / ' + belumCnt + ' Belum)</td><td style="text-align:right;">' + rp(totalMasuk) + '</td><td colspan="3"></td></tr>' +
                    '</tbody></table>' +
                '</div>';
            openPrintPreviewModal("💳 Rekap SPP Bulanan — " + getMonthLabel(monthKey), sheetHtml, "Rekap_SPP_" + monthKey);
        },

        // === 5. CETAK PDF SLIP HONOR / GAJI PER KARYAWAN ===
        printSlipHonor: function(username, monthKeyOpt) {
            if (!window.tsAuth.hasRole("manager")) return;
            if (!window.tsSpp || typeof window.tsSpp.getHonorRecapData !== "function") return;
            var mk = monthKeyOpt || window.tsApp.getMonthKey();
            var recap = window.tsSpp.getHonorRecapData(mk);
            var item = recap.items.find(function(x) { return x.username === username; });
            if (!item) { window.tsApp.toast("Data karyawan tidak ditemukan.", "error"); return; }

            var esc = window.tsApp.escapeHtml;
            var rp = window.tsApp.formatRupiah;
            var isMonthly = item.payType === "monthly";
            var roleLbl = item.role === "admin" ? "Admin" : (item.role === "fulltimer" ? "Full Timer" : "Tutor");
            var hasBonus = Boolean(item.bonus && Number(item.bonus) > 0);

            var mainTableHtml = "";
            var infoRow2Html = "";
            var docBadge = isMonthly ? "SLIP GAJI KARYAWAN" : "SLIP HONOR MENGAJAR";
            var docTitle = isMonthly ? "SLIP GAJI BULANAN KARYAWAN" : "SLIP HONOR MENGAJAR BULANAN";

            if (isMonthly) {
                infoRow2Html = '<tr><th>Skema Pembayaran</th><td><b>Gaji Tetap Bulanan</b> (Check-in: ' + item.checkinDays + ' hari)</td><th>Status Pembukuan</th><td>' + (item.payout ? '<b style="color:#1D9A78;">SUDAH DICATAT (' + esc(item.payout.paidAt) + ')</b>' : '<b style="color:#C25E00;">ESTIMASI / BELUM DICATAT</b>') + '</td></tr>';
                var bonusRowM = hasBonus
                    ? '<tr style="background:#FFFBF0;"><td style="text-align:center; font-weight:800; color:#C25E00;">+</td><td><b>Bonus / Tambahan</b></td><td>Tambahan periode ' + esc(getMonthLabel(mk)) + '</td><td style="text-align:right; font-weight:800; color:#C25E00;">+' + rp(item.bonus) + '</td></tr>'
                    : '';
                var totalLblM = hasBonus ? 'TOTAL GAJI DITERIMA (+ BONUS)' : 'TOTAL GAJI DITERIMA';

                mainTableHtml =
                    '<table class="pdf-table">' +
                        '<thead><tr><th style="width:36px; text-align:center;">No</th><th>Komponen Pembayaran</th><th>Keterangan</th><th style="width:150px; text-align:right;">Nominal</th></tr></thead>' +
                        '<tbody>' +
                            '<tr><td style="text-align:center;">1</td><td><b>Gaji Pokok Bulanan (' + esc(roleLbl) + ')</b></td><td>Periode ' + esc(getMonthLabel(mk)) + '</td><td style="text-align:right; font-weight:800;">' + rp(item.baseAmount) + '</td></tr>' +
                            bonusRowM +
                            '<tr style="background:#FFF2E2; font-weight:900; font-size:13px;"><td colspan="3" style="text-align:right;">' + totalLblM + '</td><td style="text-align:right; color:#116D54;">' + rp(item.totalHonor) + '</td></tr>' +
                        '</tbody>' +
                    '</table>';
            } else {
                infoRow2Html = '<tr><th>Total Sesi Valid</th><td><b>' + item.totalSesi + ' Sesi</b> (' + item.fullCnt + ' Penuh, ' + item.halfCnt + ' Setengah)</td><th>Status Pembukuan</th><td>' + (item.payout ? '<b style="color:#1D9A78;">SUDAH DICATAT (' + esc(item.payout.paidAt) + ')</b>' : '<b style="color:#C25E00;">ESTIMASI / BELUM DICATAT</b>') + '</td></tr>';
                var detailRows = item.details.map(function(d, idx) {
                    return '<tr>' +
                        '<td style="text-align:center;">' + (idx + 1) + '</td>' +
                        '<td>' + window.tsApp.formatTanggalIndo(d.date) + '</td>' +
                        '<td><b>' + esc(d.className) + '</b>' + (d.mapel ? '<div style="font-size:10px; color:#666;">' + esc(d.mapel) + (d.judulMateri ? ' — ' + esc(d.judulMateri) : '') + '</div>' : '') + '</td>' +
                        '<td style="text-align:center;">' + esc(d.jenisKelas) + '</td>' +
                        '<td style="text-align:center; font-weight:700;">' + d.sesiValue + '</td>' +
                        '<td style="text-align:right;">' + rp(d.rate) + '</td>' +
                        '<td style="text-align:right; font-weight:800;">' + rp(d.subtotal) + '</td>' +
                    '</tr>';
                }).join("");
                var bonusRowT = hasBonus
                    ? '<tr style="background:#FFFBF0;"><td style="text-align:center; font-weight:800; color:#C25E00;">+</td><td>' + esc(getMonthLabel(mk)) + '</td><td colspan="4"><b>Bonus / Tambahan</b></td><td style="text-align:right; font-weight:800; color:#C25E00;">+' + rp(item.bonus) + '</td></tr>'
                    : '';
                var emptyRowT = (!detailRows && !hasBonus)
                    ? '<tr><td colspan="7" style="text-align:center; padding:16px;">Belum ada sesi mengajar valid pada periode ini.</td></tr>'
                    : '';
                var totalLblT = hasBonus ? 'TOTAL HONOR DITERIMA (+ BONUS)' : 'TOTAL HONOR MENGAJAR';

                mainTableHtml =
                    '<table class="pdf-table">' +
                        '<thead><tr><th style="width:28px; text-align:center;">No</th><th>Tanggal</th><th>Program, Sesi &amp; Materi</th><th style="text-align:center;">Kelas</th><th style="text-align:center;">Sesi</th><th style="text-align:right;">Tarif/Sesi</th><th style="text-align:right;">Subtotal</th></tr></thead>' +
                        '<tbody>' +
                            detailRows + emptyRowT + bonusRowT +
                            '<tr style="background:#FFF2E2; font-weight:900; font-size:13px;"><td colspan="4" style="text-align:right;">' + totalLblT + '</td><td style="text-align:center;">' + item.totalSesi + '</td><td></td><td style="text-align:right; color:#116D54;">' + rp(item.totalHonor) + '</td></tr>' +
                        '</tbody>' +
                    '</table>' +
                    '<div style="font-size:11px; color:#555; margin-top:8px;">*Sesi yang dibatalkan (Cancel / Auto-Cancel) tidak dihitung dalam rekap honor ini.</div>';
            }

            var sheetHtml =
                '<div class="pdf-sheet">' +
                    buildPdfKop(docBadge) +
                    '<div style="text-align:center; margin-bottom:14px;">' +
                        '<h2 style="margin:0; font-size:18px; color:#5C371C;">' + docTitle + '</h2>' +
                        '<div style="font-size:12.5px; color:#6E5A4B; font-weight:700;">Periode: ' + esc(getMonthLabel(mk)) + '</div>' +
                    '</div>' +
                    '<table class="pdf-table" style="margin-bottom:14px;">' +
                        '<tr><th style="width:20%;">Nama Karyawan</th><td style="width:30%;"><b>' + esc(item.nama) + '</b></td><th style="width:20%;">Jabatan</th><td><b>' + esc(roleLbl) + '</b></td></tr>' +
                        infoRow2Html +
                    '</table>' +
                    mainTableHtml +
                    '<div style="display:grid; grid-template-columns:1fr 1fr; margin-top:32px; text-align:center; font-size:12px;">' +
                        '<div>Diterima Oleh,<br><b>' + esc(roleLbl) + '</b><div style="height:50px;"></div><b>' + esc(item.nama) + '</b></div>' +
                        '<div>Batam, ' + window.tsApp.formatTanggalIndo(window.tsApp.getTodayISO()) + '<br><b>Manager Trika Sentia</b><div style="height:50px;"></div><b>Miss Ratna</b></div>' +
                    '</div>' +
                '</div>';

            openPrintPreviewModal("🧾 Slip " + esc(item.nama) + " (" + getMonthLabel(mk) + ")", sheetHtml, "Slip_Honor_" + String(item.nama).replace(/\s+/g, "_") + "_" + mk);
        },

        // === 6. CETAK PDF REKAP HONOR SELURUH KARYAWAN BULANAN ===
        printRekapHonorBulanan: function(monthKeyOpt) {
            if (!window.tsAuth.hasRole("manager")) return;
            if (!window.tsSpp || typeof window.tsSpp.getHonorRecapData !== "function") return;
            var mk = monthKeyOpt || window.tsApp.getMonthKey();
            var recap = window.tsSpp.getHonorRecapData(mk);
            var esc = window.tsApp.escapeHtml;
            var rp = window.tsApp.formatRupiah;
            var anyBonus = recap.items.some(function(it) { return Number(it.bonus) > 0; });

            var rowsHtml = recap.items.map(function(it, idx) {
                var roleLbl = it.role === "admin" ? "Admin" : (it.role === "fulltimer" ? "Full Timer" : "Tutor");
                var skemaTxt = it.payType === "monthly"
                    ? ("Gaji Bulanan (Hadir " + it.checkinDays + " hari)")
                    : (it.totalSesi + " Sesi (" + it.fullCnt + "x Penuh" + (it.halfCnt > 0 ? ", " + it.halfCnt + "x 0.5" : "") + ")");
                var bonusCell = anyBonus
                    ? '<td style="text-align:right; color:#C25E00; font-weight:700;">' + (it.bonus > 0 ? "+" + rp(it.bonus) : "-") + '</td>'
                    : '';

                return '<tr>' +
                    '<td style="text-align:center;">' + (idx + 1) + '</td>' +
                    '<td><b>' + esc(it.nama) + '</b></td>' +
                    '<td>' + esc(roleLbl) + '</td>' +
                    '<td>' + esc(skemaTxt) + '</td>' +
                    '<td style="text-align:right;">' + rp(it.baseAmount) + '</td>' +
                    bonusCell +
                    '<td style="text-align:right; font-weight:800; color:#116D54;">' + rp(it.totalHonor) + '</td>' +
                    '<td style="text-align:center; font-size:11px; font-weight:700; color:' + (it.payout ? "#1D9A78" : "#C25E00") + ';">' + (it.payout ? "Tercatat" : "Estimasi") + '</td>' +
                '</tr>';
            }).join("");

            var sheetHtml =
                '<div class="pdf-sheet">' +
                    buildPdfKop("REKAP HONOR KARYAWAN") +
                    '<div style="text-align:center; margin-bottom:14px;">' +
                        '<h2 style="margin:0; font-size:17px; color:#5C371C;">REKAPITULASI PEMBAYARAN HONOR &amp; GAJI KARYAWAN</h2>' +
                        '<div style="font-size:12.5px; color:#6E5A4B; font-weight:700;">Periode: ' + esc(getMonthLabel(mk).toUpperCase()) + '</div>' +
                    '</div>' +

                    '<div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:10px; margin-bottom:14px; text-align:center; font-size:12px;">' +
                        '<div style="background:#FFF7EC; border:1px solid #EADBC8; border-radius:10px; padding:10px;"><div>Jumlah Karyawan</div><strong style="font-size:16px; color:#5C371C;">' + recap.items.length + ' Orang</strong></div>' +
                        '<div style="background:#E6F7F1; border:1px solid #A7E3D1; border-radius:10px; padding:10px;"><div>Total Pembayaran Honor</div><strong style="font-size:16px; color:#116D54;">' + rp(recap.grandHonor) + '</strong></div>' +
                        '<div style="background:#EEF2FF; border:1px solid #C7D4FE; border-radius:10px; padding:10px;"><div>Tercatat Buku Besar</div><strong style="font-size:16px; color:#2747B8;">' + recap.paidCount + ' / ' + recap.items.length + '</strong></div>' +
                    '</div>' +

                    '<table class="pdf-table">' +
                        '<thead><tr>' +
                            '<th style="width:28px; text-align:center;">No</th>' +
                            '<th>Nama Karyawan</th>' +
                            '<th>Jabatan</th>' +
                            '<th>Skema / Rincian</th>' +
                            '<th style="text-align:right;">Gaji / Honor Pokok</th>' +
                            (anyBonus ? '<th style="text-align:right;">Bonus</th>' : '') +
                            '<th style="text-align:right;">Total Diterima</th>' +
                            '<th style="text-align:center;">Status</th>' +
                        '</tr></thead>' +
                        '<tbody>' +
                            (rowsHtml || '<tr><td colspan="' + (anyBonus ? 8 : 7) + '" style="text-align:center; padding:16px;">Belum ada data karyawan.</td></tr>') +
                            '<tr style="background:#FFF2E2; font-weight:900; font-size:12.5px;">' +
                                '<td colspan="4" style="text-align:right;">GRAND TOTAL HONOR KARYAWAN</td>' +
                                '<td style="text-align:right;">' + rp(recap.grandBase) + '</td>' +
                                (anyBonus ? '<td style="text-align:right; color:#C25E00;">+' + rp(recap.grandBonus) + '</td>' : '') +
                                '<td style="text-align:right; color:#116D54;">' + rp(recap.grandHonor) + '</td>' +
                                '<td></td>' +
                            '</tr>' +
                        '</tbody>' +
                    '</table>' +

                    '<div style="font-size:11px; color:#555; margin-top:8px;">*Admin &amp; Full Timer menggunakan skema gaji tetap bulanan. Tutor menggunakan skema tarif per sesi mengajar valid.</div>' +
                    '<div style="text-align:right; margin-top:28px; font-size:12px;">Batam, ' + window.tsApp.formatTanggalIndo(window.tsApp.getTodayISO()) + '<br><b>Manager Trika Sentia Learning Centre</b><div style="height:50px;"></div><b>Miss Ratna</b></div>' +
                '</div>';

            openPrintPreviewModal("📄 Rekap Honor Karyawan — " + getMonthLabel(mk), sheetHtml, "Rekap_Honor_Karyawan_TrikaSentia_" + mk);
        },

        // === 7. CETAK PDF REKAP PRESENSI (TERBUKA UNTUK SEMUA PERAN) ===
        printRekapPresensi: function(ds) {
            if (!ds) return;
            var esc = window.tsApp.escapeHtml;

            var summaryBlock = "";
            if (ds.isManager && ds.staffFilter === "ALL") {
                var sumRows = ds.staffSummaries.map(function(st, idx) {
                    return '<tr>' +
                        '<td style="text-align:center;">' + (idx + 1) + '</td>' +
                        '<td><b>' + esc(st.nama) + '</b></td>' +
                        '<td>' + esc(st.role.toUpperCase()) + '</td>' +
                        '<td style="text-align:center;">' + st.checkinDays + ' hari</td>' +
                        '<td style="text-align:center;">' + st.fullSesi + '</td>' +
                        '<td style="text-align:center;">' + st.halfSesi + '</td>' +
                        '<td style="text-align:center; font-weight:800; color:#116D54;">' + st.totalSesi + ' Sesi</td>' +
                    '</tr>';
                }).join("");
                summaryBlock =
                    '<div style="font-weight:800; font-size:12.5px; color:#5C371C; margin:12px 0 6px;">Ringkasan Presensi Semua Karyawan</div>' +
                    '<table class="pdf-table">' +
                        '<thead><tr><th style="width:28px; text-align:center;">No</th><th>Nama Karyawan</th><th>Jabatan</th><th style="text-align:center;">Check-in</th><th style="text-align:center;">Sesi 1.0</th><th style="text-align:center;">Sesi 0.5</th><th style="text-align:center;">Total Sesi</th></tr></thead>' +
                        '<tbody>' + sumRows + '</tbody>' +
                    '</table>';
            }

            var detailRows = ds.filteredTeach.map(function(r, idx) {
                var materiParts = [];
                if (r.mapel) materiParts.push("<b>" + esc(r.mapel) + "</b>" + (r.judulMateri ? " — " + esc(r.judulMateri) : ""));
                if (r.topik) materiParts.push("Topik: " + esc(r.topik));
                if (r.keterangan) materiParts.push("Ket: " + esc(r.keterangan));
                return '<tr>' +
                    '<td style="text-align:center;">' + (idx + 1) + '</td>' +
                    '<td style="white-space:nowrap;">' + window.tsApp.formatTanggalIndo(r.date) + '<div style="font-size:9.5px; color:#666;">' + esc(r.timeIn || "-") + ' WIB</div></td>' +
                    '<td><b>' + esc(ds.staffNameMap[r.tutorUsername] || r.tutorName || r.tutorUsername) + '</b></td>' +
                    '<td>' + esc(r.className || "-") + (r.isOverride ? ' <small style="color:' + (r.isSwapOverride ? '#EA580C' : '#7C3AED') + ';">(' + esc(r.overrideBadge || "Rencana Ulang") + ')</small>' : '') + '</td>' +
                    '<td style="text-align:center; font-weight:800;">' + r.sesiValue + '</td>' +
                    '<td style="font-size:10.5px;">' + (materiParts.join("<br>") || "-") + '</td>' +
                '</tr>';
            }).join("");

            var ownerLabel = ds.staffFilterLabel || (ds.user ? ds.user.nama : "Karyawan");
            var sheetHtml =
                '<div class="pdf-sheet">' +
                    buildPdfKop("REKAP PRESENSI MENGAJAR") +
                    '<div style="text-align:center; margin-bottom:14px;">' +
                        '<h2 style="margin:0; font-size:17px; color:#5C371C;">LAPORAN REKAP PRESENSI MENGAJAR</h2>' +
                        '<div style="font-size:12px; color:#6E5A4B; font-weight:700;">' + esc(ds.periodeTitle) + '</div>' +
                    '</div>' +

                    '<table class="pdf-table" style="margin-bottom:12px;">' +
                        '<tr><th style="width:18%;">Karyawan</th><td style="width:32%;"><b>' + esc(ownerLabel) + '</b></td><th style="width:18%;">Filter Sesi</th><td>' + esc(ds.sesiFilterLabel) + '</td></tr>' +
                        '<tr><th>Total Sesi Valid</th><td><b>' + ds.totalSesi + ' Sesi</b> (' + ds.fullSesi + ' Penuh, ' + ds.halfSesi + ' Setengah)</td><th>Cancel / Check-in</th><td>' + ds.cancelledCount + ' Cancel • ' + ds.filteredCheckin.length + ' Hari Check-in</td></tr>' +
                    '</table>' +

                    summaryBlock +

                    '<div style="font-weight:800; font-size:12.5px; color:#5C371C; margin:12px 0 6px;">Rincian Log Presensi Mengajar &amp; Materi (' + ds.filteredTeach.length + ')</div>' +
                    '<table class="pdf-table">' +
                        '<thead><tr><th style="width:28px; text-align:center;">No</th><th>Tanggal</th><th>Pengajar</th><th>Program &amp; Sesi</th><th style="width:45px; text-align:center;">Sesi</th><th>Mapel, Materi, Topik &amp; Keterangan</th></tr></thead>' +
                        '<tbody>' + (detailRows || '<tr><td colspan="6" style="text-align:center; padding:16px;">Belum ada presensi mengajar pada periode &amp; filter ini.</td></tr>') + '</tbody>' +
                    '</table>' +

                    '<div style="display:grid; grid-template-columns:1fr 1fr; margin-top:28px; text-align:center; font-size:12px;">' +
                        '<div>Mengetahui,<br><b>Manager Trika Sentia</b><div style="height:48px;"></div><b>Miss Ratna</b></div>' +
                        '<div>Batam, ' + window.tsApp.formatTanggalIndo(window.tsApp.getTodayISO()) + '<br><b>Pemilik / Pencetak Laporan</b><div style="height:48px;"></div><b>' + esc(ds.user ? ds.user.nama : "-") + '</b></div>' +
                    '</div>' +
                '</div>';

            var cleanOwner = String(ownerLabel).replace(/[^a-zA-Z0-9]+/g, "_");
            openPrintPreviewModal("📊 PDF Rekap Presensi — " + esc(ownerLabel), sheetHtml, "Rekap_Presensi_" + cleanOwner + "_" + window.tsApp.getTodayISO());
        }
    };

    window.renderTabRaporPdf = function(container) {
        if (!container) return;
        var user = window.tsAuth.getUser();
        var esc = window.tsApp.escapeHtml;
        var allowOtherRoom = canPrintOtherStudentsRapor(user);

        if (_subTab === "other-rapor" && !allowOtherRoom) _subTab = "cetak";
        if (_subTab !== "cetak" && _subTab !== "other-rapor" && _subTab !== "history") _subTab = "cetak";

        var tabsHtml =
            '<div class="portal-subtabs">' +
                '<button type="button" class="portal-subtab-btn' + (_subTab === "cetak" ? " active" : "") + '" onclick="window.tsPdf.setSubTab(\'cetak\')">📄 Rapor Siswa Saya</button>' +
                (allowOtherRoom ? '<button type="button" class="portal-subtab-btn' + (_subTab === "other-rapor" ? " active" : "") + '" onclick="window.tsPdf.setSubTab(\'other-rapor\')">🏫 Rapor Siswa Lain (Admin/Manager)</button>' : '') +
                '<button type="button" class="portal-subtab-btn' + (_subTab === "history" ? " active" : "") + '" onclick="window.tsPdf.setSubTab(\'history\')">🕒 Riwayat Kirim</button>' +
            '</div>';

        var bodyHtml = "";
        var sigBanner = '<div class="ts-card" style="margin-bottom:16px; padding:12px 16px; background:#FFFBF6; border:1.5px dashed var(--ts-orange); display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">' +
            '<div><strong style="color:var(--ts-brown); font-size:14px;">✍️ Tanda Tangan Digital Rapor</strong><div style="font-size:12px; color:var(--ts-muted);">Upload foto tanda tangan Anda agar otomatis tercetak di PDF Rapor siswa.</div></div>' +
            '<button type="button" class="ts-btn ts-btn-primary ts-btn-sm" onclick="window.tsManager && window.tsManager.openUploadSignatureModal()">📤 Upload Tanda Tangan</button>' +
            '</div>';

        if (_subTab === "cetak") {
            bodyHtml = sigBanner + window.tsPdf.renderAutoRaporPanelHtml(user, "MINE");
        } else if (_subTab === "other-rapor" && allowOtherRoom) {
            bodyHtml = window.tsPdf.renderAutoRaporPanelHtml(user, "OTHERS");
        } else if (_subTab === "history") {
            var mk = ensureRaporMonth();
            var allSch = window.tsDB.get("schedules") || [];
            
            // Dapatkan list kelas yang diajar oleh akun (atau semua kelas untuk admin/manager)
            var mySch = allSch.filter(function(s) {
                return user.role === "manager" || user.role === "admin" || window.tsDB.getSlotTutors(s).indexOf(user.username) !== -1;
            }).sort(function(a, b) {
                var d = window.tsDB.DAYS_ORDER.indexOf(a.hari) - window.tsDB.DAYS_ORDER.indexOf(b.hari);
                return d !== 0 ? d : (window.tsDB.timeToMinutes(a.jamMulai) - window.tsDB.timeToMinutes(b.jamMulai));
            });

            // Gabungkan sesi multi-hari yang punya program, jenis kelas, dan daftar siswa yang sama menjadi 1 kartu
            var groupedMap = {};
            var groupedList = [];
            mySch.forEach(function(s) {
                var stds = window.tsDB.getSessionStudents(s);
                var stdIdsSorted = stds.map(function(st) { return st.id; }).sort().join(",");
                var gKey = stdIdsSorted
                    ? (s.programId + "__" + (s.jenisKelas || "Reguler") + "__" + stdIdsSorted)
                    : (s.programId + "__" + (s.jenisKelas || "Reguler") + "__EMPTY__" + (s.ruangan || "-"));

                if (!groupedMap[gKey]) {
                    groupedMap[gKey] = {
                        repSlot: s,
                        label: window.tsDB.getScheduleLabel(s),
                        days: [],
                        rooms: [],
                        students: stds
                    };
                    groupedList.push(groupedMap[gKey]);
                }
                var grp = groupedMap[gKey];
                var dayShort = s.hari ? s.hari.slice(0, 3) : "-";
                if (grp.days.indexOf(dayShort) === -1) grp.days.push(dayShort);
                if (s.ruangan && grp.rooms.indexOf(s.ruangan) === -1) grp.rooms.push(s.ruangan);
            });

            var sentStatus = window.tsDB.get("raporSentStatus") || {};
            var sentThisMonth = sentStatus[mk] || {};
            
            var historyCards = groupedList.map(function(grp) {
                var stds = grp.students || [];
                var total = stds.length;
                var sentCnt = 0;
                stds.forEach(function(st) {
                    if (sentThisMonth[st.id]) sentCnt++;
                });
                
                var isAllSent = (total > 0 && sentCnt === total);
                var bgClass = isAllSent ? "background:var(--ts-teal-soft); border-color:var(--ts-teal);" : "background:var(--ts-coral-soft); border-color:var(--ts-coral);";
                var textClass = isAllSent ? "color:#0E5A45;" : "color:#B83227;";
                
                return '<button type="button" class="portal-class-card" style="text-align:left; ' + bgClass + '" onclick="window.tsPdf.setAutoRaporFilter(null, \'ALL\', \'' + esc(grp.repSlot.id) + '\', null); window.tsPdf.setSubTab(\'cetak\')">' +
                    '<div style="font-size:15px; font-weight:800; ' + textClass + '">' + esc(grp.label) + '</div>' +
                    '<div style="font-size:12px; margin-top:4px; ' + textClass + '">🗓️ ' + esc(grp.days.join(", ")) + ' • 🏠 ' + esc(grp.rooms.join(", ")) + '</div>' +
                    '<div style="margin-top:8px; font-weight:bold; font-size:13px; ' + textClass + '">' +
                        (isAllSent ? '✅ Semua Terkirim (' + sentCnt + '/' + total + ')' : '⚠️ Belum Semua Terkirim (' + sentCnt + '/' + total + ')') +
                    '</div>' +
                '</button>';
            }).join("");

            bodyHtml = 
                '<div class="portal-toolbar">' +
                    '<div class="portal-toolbar-filters">' +
                        '<input type="month" class="ts-input" value="' + esc(mk) + '" onchange="window.tsPdf.setAutoRaporFilter(this.value, null, null, null); window.tsPdf.setSubTab(\'history\')">' +
                    '</div>' +
                    '<div><strong style="color:var(--ts-brown);">Status Pengiriman Rapor per Kelas (' + groupedList.length + ' Kelas)</strong></div>' +
                '</div>' +
                '<div class="portal-cards-grid">' + 
                    (historyCards || '<div class="portal-empty-box">Belum ada kelas yang Anda ajar.</div>') + 
                '</div>';
        }

        container.innerHTML = tabsHtml + bodyHtml;
    };
})();