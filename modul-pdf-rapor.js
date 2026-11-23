/* =========================================================================
   TRIKA SENTIA — PUSAT CETAK PDF & RAPOR PERKEMBANGAN SISWA (V2)
   1. Rapor Perkembangan Siswa (PDF + WA)
   2. Brosur per Program & Brosur Lipat Umum
   3. Paket Awal Bulan: Jadwal Per Hari (Multi-Tutor) + Lampiran Absensi
   4. Cetak PDF SPP Per Anak (Riwayat Lunas & Belum Bayar + Diskon + Penerima)
      dan Rekap SPP Bulanan (Khusus Manager & Admin — Full Timer dikunci)
   ========================================================================= */

(function() {
    var _subTab = "rapor";
    var _pendingPrintHtml = "";
    var _pendingPrintTitle = "Dokumen_Trika_Sentia";
    var _selectedMonthJadwal = "";
    var _selectedMonthSpp = "";

    function getMonthLabel(monthKey) {
        var parts = String(monthKey || "").split("-");
        if (parts.length !== 2) return monthKey || "-";
        var bulan = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
        return (bulan[parseInt(parts[1], 10) - 1] || parts[1]) + " " + parts[0];
    }

    function getPredikat(nilai) {
        var n = Number(nilai) || 0;
        if (n >= 88) return "Sangat Baik";
        if (n >= 75) return "Baik";
        if (n >= 60) return "Cukup";
        return "Perlu Bimbingan";
    }

    function getStudentAttendanceSummary(studentId) {
        var st = (window.tsDB.get("students") || []).find(function(x) { return x.id === studentId; });
        var sum = { H: 0, S: 0, I: 0, A: st ? (Number(st.alphaManualOffset) || 0) : 0 };
        (window.tsDB.get("attendanceSessions") || []).forEach(function(sess) {
            if (sess.records && sess.records[studentId] && sum[sess.records[studentId]] !== undefined) {
                sum[sess.records[studentId]]++;
            }
        });
        return sum;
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
        var cont = document.getElementById("portal-main-content");
        if (!cont) return;
        if (typeof window.renderTabDokumenEval === "function") window.renderTabDokumenEval(cont);
        else if (typeof window.renderTabRaporPdf === "function") window.renderTabRaporPdf(cont);
    }

    window.tsPdf = {
        setSubTab: function(tabName) { _subTab = tabName; rerender(); },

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

        // === 1. RAPOR PERKEMBANGAN SISWA (MULTI-ANAK, PER SESI, & BATCH EDIT PDF) ===
        _batchRaporIds: [],
        _batchActiveIdx: 0,

        buildSingleRaporSheetHtml: function(r, addPageBreak) {
            var esc = window.tsApp.escapeHtml;
            var prog = (window.tsDB.get("programs") || []).find(function(p) { return p.id === r.programId; });
            var sch = r.slotId ? (window.tsDB.get("schedules") || []).find(function(s) { return s.id === r.slotId; }) : null;
            var sesiInfo = r.sesiLabel || (sch ? (sch.hari + " " + sch.jamMulai + " • " + (sch.jenisKelas || "Reguler") + " (" + sch.ruangan + ")") : (r.jenisKelas || "Reguler"));
            var att = getStudentAttendanceSummary(r.studentId);

            return '<div class="pdf-sheet' + (addPageBreak ? ' pdf-page-break' : '') + '">' +
                buildPdfKop("RAPOR PERKEMBANGAN SISWA") +
                '<div style="text-align:center; margin-bottom:14px;"><h2 style="margin:0; font-size:18px; color:#5C371C;">LAPORAN PERKEMBANGAN BELAJAR SISWA</h2><div style="font-size:12.5px; color:#6E5A4B; font-weight:700;">Periode: ' + esc(r.periode) + '</div></div>' +
                '<table class="pdf-table"><tr><th style="width:18%;">Nama Siswa</th><td style="width:32%;"><b>' + esc(r.studentName) + '</b></td><th style="width:18%;">Program</th><td>' + esc(prog ? prog.nama : "-") + '</td></tr><tr><th>Sesi / Kelas</th><td>' + esc(sesiInfo) + '</td><th>Pengajar</th><td>' + esc(r.tutorName) + '</td></tr></table>' +
                '<table class="pdf-table"><thead><tr><th style="width:40px; text-align:center;">No</th><th>Aspek Penilaian</th><th style="width:90px; text-align:center;">Skor</th><th style="width:140px; text-align:center;">Predikat</th></tr></thead><tbody>' +
                    '<tr><td style="text-align:center;">1</td><td>Pemahaman &amp; Penguasaan Materi</td><td style="text-align:center; font-weight:800;">' + r.nilaiMateri + '</td><td style="text-align:center;">' + getPredikat(r.nilaiMateri) + '</td></tr>' +
                    '<tr><td style="text-align:center;">2</td><td>Fokus &amp; Keaktifan di Kelas</td><td style="text-align:center; font-weight:800;">' + r.nilaiAktif + '</td><td style="text-align:center;">' + getPredikat(r.nilaiAktif) + '</td></tr>' +
                    '<tr><td style="text-align:center;">3</td><td>Kemandirian &amp; Ketuntasan Latihan</td><td style="text-align:center; font-weight:800;">' + r.nilaiMandiri + '</td><td style="text-align:center;">' + getPredikat(r.nilaiMandiri) + '</td></tr>' +
                    '<tr style="background:#FFF7EC;"><td colspan="2" style="text-align:right; font-weight:800;">Rata-Rata &amp; Sikap</td><td style="text-align:center; font-weight:900;">' + r.rataNilai + '</td><td style="text-align:center; font-weight:800; color:#1D9A78;">' + esc(r.sikap) + '</td></tr>' +
                '</tbody></table>' +
                '<table class="pdf-table" style="text-align:center;"><thead><tr><th style="text-align:center;">Hadir (H)</th><th style="text-align:center;">Sakit (S)</th><th style="text-align:center;">Izin (I)</th><th style="text-align:center;">Alpha (A)</th></tr></thead><tbody><tr><td style="text-align:center; font-weight:800; color:#1D9A78;">' + att.H + '</td><td style="text-align:center;">' + att.S + '</td><td style="text-align:center;">' + att.I + '</td><td style="text-align:center; font-weight:800; color:#EA5B4F;">' + att.A + '</td></tr></tbody></table>' +
                (r.materiKuasai ? '<div style="margin-top:10px; padding:10px; background:#FFFBF6; border:1px solid #EADBC8; border-radius:8px; font-size:12px;"><b>Materi Dikuasai:</b> ' + esc(r.materiKuasai) + '</div>' : '') +
                '<div style="margin-top:10px; padding:12px; background:#FFF7EC; border-left:4px solid #F58A1F; border-radius:6px; font-size:12.5px;"><b>Catatan Pengajar:</b><div style="white-space:pre-wrap; margin-top:4px;">' + esc(r.catatanTutor) + '</div></div>' +
                '<div style="display:grid; grid-template-columns:1fr 1fr; margin-top:34px; text-align:center; font-size:12px;"><div>Mengetahui,<br><b>Manager Trika Sentia</b><div style="height:52px;"></div><b>Miss Ratna</b></div><div>Batam, ' + window.tsApp.formatTanggalIndo(r.date) + '<br><b>Pengajar Pembimbing</b><div style="height:52px;"></div><b>' + esc(r.tutorName) + '</b></div></div>' +
            '</div>';
        },

        openFormRapor: function(raporId) {
            var user = window.tsAuth.getUser();
            var rapors = window.tsDB.get("raporList") || [];
            var r = raporId ? rapors.find(function(x) { return x.id === raporId; }) : null;
            var programs = window.tsDB.get("programs") || [];
            var esc = window.tsApp.escapeHtml;

            var studentPickerHtml = "";
            if (r) {
                studentPickerHtml =
                    '<div class="ts-form-group"><label class="ts-label">Siswa</label><input type="text" class="ts-input" value="' + esc(r.studentName) + '" readonly style="background:#f5f0ea;"><input type="hidden" id="f-rap-single-student" value="' + esc(r.studentId) + '"></div>';
            } else {
                var progOpts = '<option value="ALL">⭐ Semua Program</option>' + programs.map(function(p) {
                    return '<option value="' + esc(p.id) + '">' + esc(p.nama) + '</option>';
                }).join("");

                studentPickerHtml =
                    '<div class="ts-form-group full-span" style="background:var(--ts-cream); border:1.5px solid var(--ts-border); border-radius:12px; padding:12px;">' +
                        '<div style="font-weight:800; font-size:13px; color:var(--ts-brown); margin-bottom:8px;">👨‍🎓 Pilih Siswa (Bisa Centang > 1 Anak atau Langsung 1 Sesi Penuh)</div>' +
                        '<div class="portal-form-grid" style="margin-bottom:8px;">' +
                            '<div class="ts-form-group" style="margin-bottom:0;"><label class="ts-label">Filter Program</label><select id="f-rap-prog-filter" class="ts-select" onchange="window.tsPdf.refreshRaporSesiAndStudents(true)">' + progOpts + '</select></div>' +
                            '<div class="ts-form-group" style="margin-bottom:0;"><label class="ts-label">Pilih Sesi (Otomatis Munculkan Siswa Sesi Ini)</label><select id="f-rap-sesi-filter" class="ts-select" onchange="window.tsPdf.refreshRaporSesiAndStudents(false)"></select></div>' +
                        '</div>' +
                        '<div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px; margin-bottom:6px;">' +
                            '<span id="f-rap-sel-count" class="ts-badge ts-badge-green">0 siswa dipilih</span>' +
                            '<div style="display:flex; gap:6px;">' +
                                '<button type="button" class="ts-btn ts-btn-success ts-btn-xs" onclick="window.tsPdf.toggleAllRaporStudents(true)">☑️ Pilih Semua</button>' +
                                '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsPdf.toggleAllRaporStudents(false)">⬜ Kosongkan</button>' +
                            '</div>' +
                        '</div>' +
                        '<div id="f-rap-student-checks" class="tutor-checkbox-grid" style="max-height:165px; overflow-y:auto;"></div>' +
                    '</div>';
            }

            var html =
                '<form onsubmit="window.tsPdf.saveRapor(event, \'' + esc(r ? r.id : "") + '\')">' +
                    '<div class="portal-form-grid">' +
                        studentPickerHtml +
                        '<div class="ts-form-group' + (r ? '' : ' full-span') + '"><label class="ts-label">Periode Rapor *</label><input type="text" id="f-rap-periode" class="ts-input" value="' + esc(r ? r.periode : getMonthLabel(window.tsApp.getMonthKey())) + '" required></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Penguasaan Materi (0-100) *</label><input type="number" id="f-rap-materi" class="ts-input" min="0" max="100" value="' + (r ? r.nilaiMateri : 85) + '" required></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Fokus &amp; Keaktifan (0-100) *</label><input type="number" id="f-rap-aktif" class="ts-input" min="0" max="100" value="' + (r ? r.nilaiAktif : 85) + '" required></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Kemandirian Latihan (0-100) *</label><input type="number" id="f-rap-mandiri" class="ts-input" min="0" max="100" value="' + (r ? r.nilaiMandiri : 85) + '" required></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Sikap Belajar *</label><select id="f-rap-sikap" class="ts-select"><option value="Sangat Baik"' + (!r || r.sikap === "Sangat Baik" ? " selected" : "") + '>Sangat Baik</option><option value="Baik"' + (r && r.sikap === "Baik" ? " selected" : "") + '>Baik</option><option value="Cukup"' + (r && r.sikap === "Cukup" ? " selected" : "") + '>Cukup</option><option value="Perlu Pendampingan"' + (r && r.sikap === "Perlu Pendampingan" ? " selected" : "") + '>Perlu Pendampingan</option></select></div>' +
                        '<div class="ts-form-group full-span"><label class="ts-label">Materi yang Dikuasai (Template awal, bisa diedit lagi per anak)</label><input type="text" id="f-rap-kuasai" class="ts-input" value="' + esc(r ? (r.materiKuasai || "") : "") + '"></div>' +
                        '<div class="ts-form-group full-span"><label class="ts-label">Catatan &amp; Saran Pengajar *</label><textarea id="f-rap-catatan" class="ts-textarea" rows="3" required>' + esc(r ? (r.catatanTutor || "") : "") + '</textarea></div>' +
                    '</div>' +
                    '<div style="display:flex; justify-content:flex-end; gap:8px; margin-top:8px;">' +
                        '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsApp.closeModal(\'modal-ts-dynamic\')">Batal</button>' +
                        '<button type="submit" class="ts-btn ts-btn-primary ts-btn-sm">' + (r ? '💾 Simpan Perubahan' : '💾 Buat Rapor &amp; Buka PDF Editor') + '</button>' +
                    '</div>' +
                '</form>';
            window.tsApp.openDynamicModal(r ? "✏️ Edit Rapor Siswa" : "📄 Buat Rapor Siswa (Bisa > 1 Anak / Per Sesi)", html, 700);
            if (!r) this.refreshRaporSesiAndStudents(true);
        },

        refreshRaporSesiAndStudents: function(rebuildSesiDropdown) {
            var user = window.tsAuth.getUser();
            var isTutor = user && user.role === "tutor";
            var progVal = (document.getElementById("f-rap-prog-filter") || {}).value || "ALL";
            var sesiEl = document.getElementById("f-rap-sesi-filter");
            var checksEl = document.getElementById("f-rap-student-checks");
            if (!sesiEl || !checksEl) return;

            var esc = window.tsApp.escapeHtml;
            var allSchedules = window.tsDB.get("schedules") || [];
            var accessibleSchedules = isTutor
                ? allSchedules.filter(function(s) { return window.tsDB.getSlotTutors(s).indexOf(user.username) !== -1; })
                : allSchedules.slice();

            var sesiFiltered = accessibleSchedules.filter(function(s) {
                return progVal === "ALL" || s.programId === progVal;
            }).sort(function(a, b) {
                var d = window.tsDB.DAYS_ORDER.indexOf(a.hari) - window.tsDB.DAYS_ORDER.indexOf(b.hari);
                return d !== 0 ? d : (window.tsDB.timeToMinutes(a.jamMulai) - window.tsDB.timeToMinutes(b.jamMulai));
            });

            if (rebuildSesiDropdown) {
                sesiEl.innerHTML = '<option value="ALL">🎯 Semua Sesi</option>' + sesiFiltered.map(function(s) {
                    var cnt = window.tsDB.getSessionStudents(s).length;
                    return '<option value="' + esc(s.id) + '">' + esc(s.hari.slice(0, 3) + " " + s.jamMulai + " • " + window.tsDB.getScheduleLabel(s) + " (" + s.ruangan + ") [" + cnt + " siswa]") + '</option>';
                }).join("");
            }

            var sesiVal = sesiEl.value || "ALL";
            var students = (window.tsDB.get("students") || []).filter(function(st) { return st.status === "Aktif"; });
            var progsMap = {}; (window.tsDB.get("programs") || []).forEach(function(p) { progsMap[p.id] = p; });

            var shownStudents = [];
            if (sesiVal !== "ALL") {
                shownStudents = window.tsDB.getSessionStudents(sesiVal);
            } else {
                var allowedIds = null;
                if (isTutor) {
                    var idSet = {};
                    accessibleSchedules.forEach(function(s) { (s.studentIds || []).forEach(function(id) { idSet[id] = true; }); });
                    allowedIds = Object.keys(idSet);
                }
                shownStudents = students.filter(function(st) {
                    if (progVal !== "ALL" && st.programId !== progVal) return false;
                    if (allowedIds && allowedIds.length > 0 && allowedIds.indexOf(st.id) === -1) return false;
                    return true;
                });
            }

            if (shownStudents.length === 0) {
                checksEl.innerHTML = '<span class="ts-text-muted" style="font-size:12px;">Belum ada siswa pada filter program/sesi ini.</span>';
                this.updateRaporSelCount();
                return;
            }

            // Jika memilih sesi spesifik, langsung centang semua anak dalam sesi tersebut!
            var autoCheck = (sesiVal !== "ALL");
            checksEl.innerHTML = shownStudents.map(function(st) {
                var pName = progsMap[st.programId] ? progsMap[st.programId].nama : "-";
                return '<label class="tutor-checkbox-pill">' +
                    '<input type="checkbox" class="f-rap-std-chk" value="' + esc(st.id) + '"' + (autoCheck ? " checked" : "") + ' onchange="window.tsPdf.updateRaporSelCount()">' +
                    '<span style="font-size:12px;">' + esc(st.nama) + ' <small style="color:var(--ts-muted);">(' + esc(pName) + ')</small></span>' +
                '</label>';
            }).join("");
            this.updateRaporSelCount();
        },

        toggleAllRaporStudents: function(checkState) {
            document.querySelectorAll(".f-rap-std-chk").forEach(function(el) { el.checked = checkState; });
            this.updateRaporSelCount();
        },

        updateRaporSelCount: function() {
            var cnt = document.querySelectorAll(".f-rap-std-chk:checked").length;
            var el = document.getElementById("f-rap-sel-count");
            if (el) el.textContent = cnt + " siswa dipilih";
        },

        saveRapor: function(e, existingId) {
            e.preventDefault();
            var user = window.tsAuth.getUser();
            var students = window.tsDB.get("students") || [];
            var schedules = window.tsDB.get("schedules") || [];
            var list = window.tsDB.get("raporList") || [];

            var n1 = Math.min(100, Math.max(0, parseInt(document.getElementById("f-rap-materi").value, 10) || 0));
            var n2 = Math.min(100, Math.max(0, parseInt(document.getElementById("f-rap-aktif").value, 10) || 0));
            var n3 = Math.min(100, Math.max(0, parseInt(document.getElementById("f-rap-mandiri").value, 10) || 0));
            var periode = document.getElementById("f-rap-periode").value.trim();
            var sikap = document.getElementById("f-rap-sikap").value;
            var materiKuasai = document.getElementById("f-rap-kuasai").value.trim();
            var catatanTutor = document.getElementById("f-rap-catatan").value.trim();

            // Mode Edit 1 Rapor
            if (existingId) {
                var idx = list.findIndex(function(x) { return x.id === existingId; });
                if (idx !== -1) {
                    list[idx] = Object.assign({}, list[idx], {
                        periode: periode, nilaiMateri: n1, nilaiAktif: n2, nilaiMandiri: n3,
                        rataNilai: Math.round((n1 + n2 + n3) / 3),
                        sikap: sikap, materiKuasai: materiKuasai, catatanTutor: catatanTutor
                    });
                    window.tsDB.set("raporList", list);
                }
                window.tsApp.closeModal("modal-ts-dynamic");
                window.tsApp.toast("Perubahan rapor tersimpan!", "success");
                rerender();
                return;
            }

            // Mode Buat Baru (Bisa > 1 Anak / 1 Sesi Penuh)
            var pickedIds = Array.from(document.querySelectorAll(".f-rap-std-chk:checked")).map(function(el) { return el.value; });
            if (pickedIds.length === 0) {
                window.tsApp.toast("Centang minimal 1 siswa terlebih dahulu.", "error");
                return;
            }

            var pickedSesiId = (document.getElementById("f-rap-sesi-filter") || {}).value || "ALL";
            var pickedSesiObj = pickedSesiId !== "ALL" ? schedules.find(function(s) { return s.id === pickedSesiId; }) : null;
            var createdIds = [];
            var nowTs = Date.now();

            pickedIds.forEach(function(sid, i) {
                var st = students.find(function(x) { return x.id === sid; });
                if (!st) return;
                var slotObj = pickedSesiObj || schedules.find(function(s) { return Array.isArray(s.studentIds) && s.studentIds.indexOf(sid) !== -1; });
                var rapId = "rap_" + nowTs + "_" + i;
                list.unshift({
                    id: rapId,
                    studentId: sid,
                    studentName: st.nama,
                    programId: st.programId,
                    jenisKelas: st.jenisKelas || "Reguler",
                    slotId: slotObj ? slotObj.id : "",
                    sesiLabel: slotObj ? (slotObj.hari + " " + slotObj.jamMulai + " • " + (slotObj.jenisKelas || "Reguler") + " (" + slotObj.ruangan + ")") : (st.jenisKelas || "Reguler"),
                    periode: periode,
                    nilaiMateri: n1, nilaiAktif: n2, nilaiMandiri: n3,
                    rataNilai: Math.round((n1 + n2 + n3) / 3),
                    sikap: sikap,
                    materiKuasai: materiKuasai,
                    catatanTutor: catatanTutor,
                    kehadiran: getStudentAttendanceSummary(sid),
                    tutorUsername: user ? user.username : "tutor",
                    tutorName: user ? user.nama : "Pengajar",
                    date: window.tsApp.getTodayISO()
                });
                createdIds.push(rapId);
            });

            window.tsDB.set("raporList", list);
            rerender();
            window.tsApp.toast("Berhasil membuat " + createdIds.length + " rapor! Anda masih bisa mengedit masing-masing PDF di bawah.", "success");
            this.openBatchRaporPdfModal(createdIds, 0);
        },

        // === MODAL BATCH PDF RAPOR (BISA EDIT DATA PER ANAK & LANGSUNG TERSIMPAN + CETAK 1 / SEMUA) ===
        openBatchRaporPdfModal: function(raporIds, activeIndex) {
            var allRapors = window.tsDB.get("raporList") || [];
            var validIds = (Array.isArray(raporIds) ? raporIds : []).filter(function(id) {
                return allRapors.some(function(r) { return r.id === id; });
            });
            if (validIds.length === 0) { window.tsApp.toast("Tidak ada rapor untuk ditampilkan.", "error"); return; }

            this._batchRaporIds = validIds;
            this._batchActiveIdx = Math.max(0, Math.min(validIds.length - 1, Number(activeIndex) || 0));

            var curId = validIds[this._batchActiveIdx];
            var curRapor = allRapors.find(function(r) { return r.id === curId; });
            var esc = window.tsApp.escapeHtml;

            var studentTabsHtml = validIds.map(function(id, idx) {
                var rObj = allRapors.find(function(x) { return x.id === id; });
                var isAct = (idx === window.tsPdf._batchActiveIdx);
                return '<button type="button" class="ts-btn ' + (isAct ? 'ts-btn-primary' : 'ts-btn-outline') + ' ts-btn-xs" onclick="window.tsPdf.openBatchRaporPdfModal(window.tsPdf._batchRaporIds, ' + idx + ')">' +
                    (idx + 1) + '. ' + esc(rObj ? rObj.studentName : "Siswa") +
                '</button>';
            }).join("");

            var singleSheet = this.buildSingleRaporSheetHtml(curRapor, false);
            _pendingPrintHtml = singleSheet;
            _pendingPrintTitle = "Rapor_" + String(curRapor.studentName).replace(/\s+/g, "_");

            var html =
                '<div style="background:var(--ts-cream); border:1px solid var(--ts-border); border-radius:12px; padding:10px 12px; margin-bottom:12px;">' +
                    '<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:8px;">' +
                        '<strong style="font-size:12.5px; color:var(--ts-brown);">📑 Daftar PDF Rapor (' + validIds.length + ' Siswa) — Pilih anak untuk edit / cetak:</strong>' +
                        '<div style="display:flex; gap:6px; flex-wrap:wrap;">' +
                            '<button type="button" class="ts-btn ts-btn-brown ts-btn-xs" onclick="window.tsPdf.printAllBatchRapors()">🖨️ Cetak Semua (' + validIds.length + ' PDF)</button>' +
                            '<button type="button" class="ts-btn ts-btn-primary ts-btn-xs" onclick="window.tsPdf.executePendingPrint()">🖨️ Cetak PDF Anak Ini</button>' +
                            '<button type="button" class="ts-btn ts-btn-success ts-btn-xs" onclick="window.tsPdf.sendRaporWa(\'' + esc(curRapor.id) + '\')">💬 WA Anak Ini</button>' +
                        '</div>' +
                    '</div>' +
                    '<div style="display:flex; gap:5px; flex-wrap:wrap;">' + studentTabsHtml + '</div>' +
                '</div>' +

                '<form onsubmit="window.tsPdf.saveInlineBatchRapor(event, \'' + esc(curRapor.id) + '\')" style="background:#FFFBF6; border:1.5px dashed var(--ts-orange); border-radius:12px; padding:11px 13px; margin-bottom:12px;">' +
                    '<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:8px;">' +
                        '<strong style="font-size:12.5px; color:var(--ts-brown);">✏️ Edit Khusus Rapor: ' + esc(curRapor.studentName) + ' (Otomatis Tersimpan ke Database)</strong>' +
                        '<button type="submit" class="ts-btn ts-btn-success ts-btn-xs">💾 Simpan Edit &amp; Perbarui PDF</button>' +
                    '</div>' +
                    '<div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(125px, 1fr)); gap:8px; margin-bottom:8px;">' +
                        '<div><label class="ts-label" style="font-size:11px;">Materi (0-100)</label><input type="number" id="br-n1" class="ts-input" style="padding:6px 8px; font-size:12px;" min="0" max="100" value="' + curRapor.nilaiMateri + '"></div>' +
                        '<div><label class="ts-label" style="font-size:11px;">Aktif (0-100)</label><input type="number" id="br-n2" class="ts-input" style="padding:6px 8px; font-size:12px;" min="0" max="100" value="' + curRapor.nilaiAktif + '"></div>' +
                        '<div><label class="ts-label" style="font-size:11px;">Mandiri (0-100)</label><input type="number" id="br-n3" class="ts-input" style="padding:6px 8px; font-size:12px;" min="0" max="100" value="' + curRapor.nilaiMandiri + '"></div>' +
                        '<div><label class="ts-label" style="font-size:11px;">Sikap</label><select id="br-sikap" class="ts-select" style="padding:6px 8px; font-size:12px;"><option value="Sangat Baik"' + (curRapor.sikap === "Sangat Baik" ? " selected" : "") + '>Sangat Baik</option><option value="Baik"' + (curRapor.sikap === "Baik" ? " selected" : "") + '>Baik</option><option value="Cukup"' + (curRapor.sikap === "Cukup" ? " selected" : "") + '>Cukup</option><option value="Perlu Pendampingan"' + (curRapor.sikap === "Perlu Pendampingan" ? " selected" : "") + '>Perlu Pendampingan</option></select></div>' +
                    '</div>' +
                    '<div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">' +
                        '<div><label class="ts-label" style="font-size:11px;">Materi Dikuasai</label><input type="text" id="br-kuasai" class="ts-input" style="padding:6px 8px; font-size:12px;" value="' + esc(curRapor.materiKuasai || "") + '"></div>' +
                        '<div><label class="ts-label" style="font-size:11px;">Catatan Pengajar</label><input type="text" id="br-catatan" class="ts-input" style="padding:6px 8px; font-size:12px;" value="' + esc(curRapor.catatanTutor || "") + '"></div>' +
                    '</div>' +
                '</form>' +

                '<div id="ts-pdf-live-canvas" style="border:1.5px solid #D9C8B6; border-radius:12px; overflow:hidden; background:#fff;">' + singleSheet + '</div>';

            window.tsApp.openDynamicModal("📄 Editor & Preview PDF Rapor (" + (this._batchActiveIdx + 1) + "/" + validIds.length + ")", html, 920);
        },

        saveInlineBatchRapor: function(e, raporId) {
            e.preventDefault();
            var list = window.tsDB.get("raporList") || [];
            var idx = list.findIndex(function(x) { return x.id === raporId; });
            if (idx === -1) return;

            var n1 = Math.min(100, Math.max(0, parseInt(document.getElementById("br-n1").value, 10) || 0));
            var n2 = Math.min(100, Math.max(0, parseInt(document.getElementById("br-n2").value, 10) || 0));
            var n3 = Math.min(100, Math.max(0, parseInt(document.getElementById("br-n3").value, 10) || 0));
            list[idx].nilaiMateri = n1;
            list[idx].nilaiAktif = n2;
            list[idx].nilaiMandiri = n3;
            list[idx].rataNilai = Math.round((n1 + n2 + n3) / 3);
            list[idx].sikap = document.getElementById("br-sikap").value;
            list[idx].materiKuasai = document.getElementById("br-kuasai").value.trim();
            list[idx].catatanTutor = document.getElementById("br-catatan").value.trim();

            window.tsDB.set("raporList", list);
            rerender();
            window.tsApp.toast("Edit rapor " + list[idx].studentName + " tersimpan!", "success");
            this.openBatchRaporPdfModal(this._batchRaporIds, this._batchActiveIdx);
        },

        printAllBatchRapors: function() {
            var allRapors = window.tsDB.get("raporList") || [];
            var self = this;
            var combined = "";
            var count = 0;
            (this._batchRaporIds || []).forEach(function(id) {
                var r = allRapors.find(function(x) { return x.id === id; });
                if (!r) return;
                combined += self.buildSingleRaporSheetHtml(r, count > 0);
                count++;
            });
            if (!combined) return;
            var host = document.getElementById("ts-print-host");
            if (!host) return;
            var oldTitle = document.title;
            host.innerHTML = combined;
            document.title = "Rapor_Batch_TrikaSentia_" + count + "_Siswa";
            setTimeout(function() {
                window.print();
                setTimeout(function() { document.title = oldTitle; }, 400);
            }, 120);
        },

        deleteRapor: function(raporId) {
            window.tsApp.dialog("confirm", "Hapus Rapor", "Hapus data rapor ini?", "", function(ok) {
                if (!ok) return;
                window.tsDB.set("raporList", (window.tsDB.get("raporList") || []).filter(function(x) { return x.id !== raporId; }));
                rerender();
            });
        },

        printRapor: function(raporId) {
            this.openBatchRaporPdfModal([raporId], 0);
        },

        sendRaporWa: function(raporId) {
            var r = (window.tsDB.get("raporList") || []).find(function(x) { return x.id === raporId; });
            if (!r) return;
            var st = (window.tsDB.get("students") || []).find(function(x) { return x.id === r.studentId; });
            var att = getStudentAttendanceSummary(r.studentId);
            var msg = "Halo " + (st ? st.ortuNama : "Bapak/Ibu") + ",\nBerikut ringkasan *Rapor Perkembangan Belajar* ananda *" + r.studentName + "* (" + r.periode + "):\n• Materi: " + r.nilaiMateri + " | Aktif: " + r.nilaiAktif + " | Mandiri: " + r.nilaiMandiri + "\n• Rata-rata: *" + r.rataNilai + "* | Sikap: *" + r.sikap + "*\n• Kehadiran: H=" + att.H + ", S=" + att.S + ", I=" + att.I + ", A=" + att.A + "\n• Catatan Pengajar: " + r.catatanTutor;
            window.tsApp.openWhatsApp(st ? st.ortuWa : "", msg);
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
                        '<div class="ts-form-group"><label class="ts-label">Biaya / Pertemuan (Rp) *</label><input type="number" id="eb-p-bpert" class="ts-input" min="0" value="' + prog.biayaPerPertemuan + '" required></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Biaya Normal / Bln (Rp) *</label><input type="number" id="eb-p-bbulan" class="ts-input" min="0" value="' + prog.biayaPerBulan + '" required></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Biaya Promo / Bln (0 = non-promo)</label><input type="number" id="eb-p-bpromo" class="ts-input" min="0" value="' + (prog.biayaPromo || 0) + '"></div>' +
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
                p.biayaPerPertemuan = parseInt(document.getElementById("eb-p-bpert").value, 10) || 0;
                p.biayaPerBulan = parseInt(document.getElementById("eb-p-bbulan").value, 10) || 0;
                p.biayaPromo = parseInt(document.getElementById("eb-p-bpromo").value, 10) || 0;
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

            var progBlocks = list.map(function(p) {
                var cP = customMap[p.id] || {};
                var hasPromo = p.biayaPromo && Number(p.biayaPromo) < Number(p.biayaPerBulan);
                var badgeStr = cP.badgeText || ("Max " + p.maxSiswaPerKelas + " Siswa");
                var extraPoints = (!isAll && cP.benefitsText)
                    ? '<ul style="margin:8px 0 10px; padding-left:18px; font-size:11.5px; color:#3E2411;">' +
                      cP.benefitsText.split("\n").filter(Boolean).map(function(ln) { return '<li>✅ ' + esc(ln.trim()) + '</li>'; }).join("") +
                      '</ul>'
                    : '';

                return '<div style="border:2px solid #F58A1F; border-radius:14px; overflow:hidden; background:#fff; break-inside:avoid;">' +
                    '<div style="background:linear-gradient(135deg, #5C371C, #8B5A2B); color:#fff; padding:10px 14px; display:flex; justify-content:space-between; align-items:center;"><div><strong style="font-size:15px;">' + esc(p.nama) + '</strong><div style="font-size:10.5px; color:#FCE7CC;">' + esc(p.jenjang) + '</div></div><span style="background:#FBC02D; color:#3E2411; font-size:10px; font-weight:800; padding:3px 9px; border-radius:99px;">' + esc(badgeStr) + '</span></div>' +
                    '<div style="padding:12px 14px; font-size:11.5px;"><p style="margin:0 0 8px; color:#555;">' + esc(p.deskripsi) + '</p>' +
                    '<table class="pdf-table" style="margin:0 0 8px; font-size:11px;"><tr><th>Jenis</th><td>' + esc(p.jenisKelas) + '</td><th>Pertemuan</th><td>' + p.jumlahPertemuan + 'x/bln</td></tr><tr><th>Durasi</th><td>' + p.durasiMenit + ' mnt</td><th>Per Sesi</th><td><b>' + rp(p.biayaPerPertemuan) + '</b></td></tr></table>' +
                    extraPoints +
                    '<div style="background:#FFF4E5; border:1.5px dashed #F58A1F; border-radius:10px; padding:8px 12px; display:flex; justify-content:space-between; align-items:center;"><span style="font-weight:700;">Biaya Bulanan:</span><div>' + (hasPromo ? '<span style="text-decoration:line-through; color:#888; margin-right:6px;">' + rp(p.biayaPerBulan) + '</span><strong style="color:#D6382C; font-size:16px;">' + rp(p.biayaPromo) + '</strong>' : '<strong style="font-size:16px;">' + rp(p.biayaPerBulan) + '</strong>') + ' /bln</div></div></div>' +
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

            // Hanya menampilkan jadwal yang ditugaskan kepada akun yang sedang login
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

            // Lampiran absensi per sesi yang diajar oleh akun login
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

        // === 4B. CETAK PDF REKAP SPP BULANAN (SEMUA SISWA) ===
        printLaporanSpp: function(monthKeyOpt) {
            if (!window.tsAuth.canPrintSppReport()) {
                window.tsApp.toast("Akun Full Timer tidak memiliki izin mencetak laporan SPP.", "error");
                return;
            }
            var monthKey = monthKeyOpt || _selectedMonthSpp || window.tsApp.getMonthKey();
            var esc = window.tsApp.escapeHtml, rp = window.tsApp.formatRupiah;
            var students = (window.tsDB.get("students") || []).filter(function(s) { return s.status === "Aktif"; });
            var progsMap = {}; (window.tsDB.get("programs") || []).forEach(function(p) { progsMap[p.id] = p; });
            var monthData = (window.tsDB.get("sppRecords") || {})[monthKey] || {};

            var totalMasuk = 0, lunasCnt = 0, belumCnt = 0;
            var rowsHtml = students.map(function(s, idx) {
                var rec = monthData[s.id];
                var p = progsMap[s.programId];
                var base = (rec && rec.baseAmount !== undefined) ? Number(rec.baseAmount) : (p ? Number(p.biayaPromo || p.biayaPerBulan) : 0);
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
                    '<td>' + esc(r.className || "-") + (r.isOverride ? ' <small style="color:#7C3AED;">(' + esc(r.overrideBadge || "Pengganti") + ')</small>' : '') + '</td>' +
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
        var isTutor = user && user.role === "tutor";
        var canSppPdf = window.tsAuth.canPrintSppReport();
        var esc = window.tsApp.escapeHtml;

        if (!_selectedMonthJadwal) _selectedMonthJadwal = window.tsApp.getMonthKey();
        if (!_selectedMonthSpp) _selectedMonthSpp = window.tsApp.getMonthKey();
        if (!canSppPdf && _subTab === "spp") _subTab = "rapor";

        var tabsHtml =
            '<div class="portal-subtabs">' +
                '<button type="button" class="portal-subtab-btn' + (_subTab === "rapor" ? " active" : "") + '" onclick="window.tsPdf.setSubTab(\'rapor\')">📄 Rapor Perkembangan Siswa</button>' +
                '<button type="button" class="portal-subtab-btn' + (_subTab === "brosur" ? " active" : "") + '" onclick="window.tsPdf.setSubTab(\'brosur\')">📚 Brosur Program (PDF)</button>' +
                '<button type="button" class="portal-subtab-btn' + (_subTab === "jadwal" ? " active" : "") + '" onclick="window.tsPdf.setSubTab(\'jadwal\')">📅 PDF Jadwal &amp; Absensi Bulanan</button>' +
                (canSppPdf ? '<button type="button" class="portal-subtab-btn' + (_subTab === "spp" ? " active" : "") + '" onclick="window.tsPdf.setSubTab(\'spp\')">💳 PDF Laporan SPP</button>' : '') +
            '</div>';

        var bodyHtml = "";

        if (_subTab === "rapor") {
            var rapors = window.tsDB.get("raporList") || [];
            var visibleRapors = isTutor ? rapors.filter(function(r) { return r.tutorUsername === user.username; }) : rapors;
            var rows = visibleRapors.map(function(r, idx) {
                return '<tr><td>' + (idx + 1) + '</td><td><strong>' + esc(r.studentName) + '</strong><div class="ts-text-muted" style="font-size:11.5px;">' + esc(r.periode) + '</div></td><td>Materi: <b>' + r.nilaiMateri + '</b> • Aktif: <b>' + r.nilaiAktif + '</b> • Mandiri: <b>' + r.nilaiMandiri + '</b></td><td><span class="ts-badge ts-badge-green">Rata: ' + r.rataNilai + '</span> <span class="ts-badge ts-badge-brown">' + esc(r.sikap) + '</span></td><td>' + esc(r.tutorName) + '</td><td><div style="display:flex; gap:5px; flex-wrap:wrap;"><button type="button" class="ts-btn ts-btn-brown ts-btn-xs" onclick="window.tsPdf.printRapor(\'' + esc(r.id) + '\')">🖨️ PDF</button><button type="button" class="ts-btn ts-btn-success ts-btn-xs" onclick="window.tsPdf.sendRaporWa(\'' + esc(r.id) + '\')">💬 WA</button><button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsPdf.openFormRapor(\'' + esc(r.id) + '\')">✏️</button><button type="button" class="ts-btn ts-btn-danger ts-btn-xs" onclick="window.tsPdf.deleteRapor(\'' + esc(r.id) + '\')">🗑️</button></div></td></tr>';
            }).join("");

            bodyHtml =
                '<div class="portal-toolbar"><div><strong>Rapor Perkembangan Siswa</strong></div><button type="button" class="ts-btn ts-btn-primary ts-btn-sm" onclick="window.tsPdf.openFormRapor()">➕ Isi Rapor Baru</button></div>' +
                '<div class="ts-table-wrap"><table class="ts-table"><thead><tr><th>No</th><th>Siswa &amp; Periode</th><th>Rincian</th><th>Capaian</th><th>Tutor</th><th>Aksi</th></tr></thead><tbody>' +
                (rows || '<tr><td colspan="6" class="ts-text-center" style="padding:26px;">Belum ada rapor perkembangan.</td></tr>') + '</tbody></table></div>';
        } else if (_subTab === "brosur") {
            var progs = window.tsDB.get("programs") || [];
            var cards = '<div class="portal-class-card" style="border-color:var(--ts-orange); background:var(--ts-cream);"><span class="ts-badge ts-badge-orange" style="align-self:flex-start;">Pamflet Lengkap</span><h4 style="margin:0;">📚 Brosur Umum Semua Program</h4><button type="button" class="ts-btn ts-btn-primary ts-btn-sm" onclick="window.tsPdf.printBrosur(\'ALL\')">🖨️ Generate PDF Umum</button></div>' +
                progs.map(function(p) {
                    return '<div class="portal-class-card"><span class="ts-badge ts-badge-brown" style="align-self:flex-start;">Brosur Program</span><h4 style="margin:0;">📄 ' + esc(p.nama) + '</h4><div class="ts-text-muted">' + esc(p.jenjang) + ' • ' + p.jumlahPertemuan + 'x/bln • ' + p.durasiMenit + ' mnt</div><button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsPdf.printBrosur(\'' + esc(p.id) + '\')">🖨️ Generate PDF</button></div>';
                }).join("");
            bodyHtml = '<div class="portal-cards-grid">' + cards + '</div>';
        } else if (_subTab === "jadwal") {
            bodyHtml =
                '<div class="ts-card" style="max-width:580px;"><h3 style="margin:0 0 8px;">📅 Paket PDF Awal Bulan (Jadwal Per Hari + Absensi)</h3><div class="ts-form-group"><label class="ts-label">Pilih Bulan</label><input type="month" id="pdf-jadwal-month" class="ts-input" value="' + esc(_selectedMonthJadwal) + '"></div><button type="button" class="ts-btn ts-btn-primary" onclick="window.tsPdf.printJadwalBulanan(document.getElementById(\'pdf-jadwal-month\').value)">🖨️ Generate PDF Jadwal &amp; Absensi</button></div>';
        } else if (_subTab === "spp" && canSppPdf) {
            var students = window.tsDB.get("students") || [];
            var stOpts = students.map(function(s) {
                return '<option value="' + esc(s.id) + '">' + esc(s.nama) + ' (' + esc(s.status) + ')</option>';
            }).join("");

            bodyHtml =
                '<div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(300px, 1fr)); gap:16px;">' +
                    '<div class="ts-card" style="border-color:var(--ts-orange);">' +
                        '<h3 style="margin:0 0 8px;">👤 Cetak PDF Riwayat SPP Per Anak</h3>' +
                        '<p class="ts-text-muted">Mencetak seluruh riwayat SPP anak (lunas maupun belum bayar sejak bulan masuk), lengkap dengan diskon dan penerima.</p>' +
                        '<div class="ts-form-group"><label class="ts-label">Pilih Nama Siswa</label><select id="pdf-spp-student-id" class="ts-select">' + stOpts + '</select></div>' +
                        '<button type="button" class="ts-btn ts-btn-primary" onclick="window.tsPdf.printLaporanSppPerAnak(document.getElementById(\'pdf-spp-student-id\').value)">🖨️ Cetak PDF SPP Anak Ini</button>' +
                    '</div>' +
                    '<div class="ts-card">' +
                        '<h3 style="margin:0 0 8px;">📊 Cetak PDF Rekap SPP Bulanan</h3>' +
                        '<p class="ts-text-muted">Rekapitulasi pembayaran SPP seluruh siswa aktif dalam satu periode bulan.</p>' +
                        '<div class="ts-form-group"><label class="ts-label">Pilih Bulan SPP</label><input type="month" id="pdf-spp-month" class="ts-input" value="' + esc(_selectedMonthSpp) + '"></div>' +
                        '<button type="button" class="ts-btn ts-btn-brown" onclick="window.tsPdf.printLaporanSpp(document.getElementById(\'pdf-spp-month\').value)">🖨️ Generate PDF Rekap Bulanan</button>' +
                    '</div>' +
                '</div>';
        }

        container.innerHTML = tabsHtml + bodyHtml;
    };
})();