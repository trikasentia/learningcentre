/* =========================================================================
   TRIKA SENTIA — MESIN UNIVERSAL IMPORT EXCEL (.xlsx/.xls/.csv) & PDF
   Mendukung 5 Modul: siswa, tutor, jadwal, spp, bukubesar
   Dilengkapi Download Template, Parser Tabel PDF, & Pratinjau Sebelum Simpan.
   ========================================================================= */

(function() {
    var _currentTarget = "";
    var _parsedRows = [];

    var TARGET_SPEC = {
        siswa: {
            title: "Import Data Siswa",
            cols: ["Nama Siswa", "Nama Orang Tua", "No WA", "Program", "Kelas", "Tgl Masuk", "Sekolah", "Alamat", "Catatan Khusus", "Jenjang (1 SD - 9 SMP)"],
            sample: [
                ["Nadia Kusuma", "Ibu Ratih", "081234567890", "Calistung", "Reguler", "2026-11-01", "TK Pembina", "Perum Pemda II Blok A", "", "TK B"],
                ["Raka Pratama", "Bapak Budi", "081398765432", "Bimbel SD", "Intensif", "2026-11-05", "SDN 004 Batu Aji", "Perum Griya Prima", "Perlu latihan berhitung", "Kelas 5 SD"]
            ]
        },
        tutor: {
            title: "Import Data Tutor",
            cols: ["Nama Tutor", "Username", "Spesialisasi", "No WA", "Tgl Mulai"],
            sample: [
                ["Miss Laila", "laila", "Calistung & Bimbel SD", "081277778888", "2026-11-01"],
                ["Mr. Reza", "reza", "MIPA SMP & English", "081366665555", "2026-11-01"]
            ]
        },
        jadwal: {
            title: "Import Jadwal & Kuota Sesi",
            cols: ["Program", "Kelas", "Ruangan", "Hari", "Jam Mulai", "Durasi Menit", "Kuota Max", "Pengajar"],
            sample: [
                ["Calistung", "Reguler", "Vivara", "Senin", "14:00", "60", "10", "sari"],
                ["English", "Privat", "Akara", "Sabtu", "10:00", "90", "3", "dika, ratna"]
            ]
        },
        spp: {
            title: "Import Pembayaran SPP",
            cols: ["Nama Siswa", "Periode (YYYY-MM)", "Diskon", "Metode (Cash/Transfer)", "Status (Lunas/Belum)", "Tgl Bayar"],
            sample: [
                ["Alya Putri Ramadhani", "2026-11", "0", "Cash", "Lunas", "2026-11-10"],
                ["Dimas Anggara", "2026-11", "25000", "Cash", "Lunas", "2026-11-12"]
            ]
        },
        bukubesar: {
            title: "Import Transaksi Buku Besar",
            cols: ["Tanggal (YYYY-MM-DD)", "Jenis (Pemasukan/Pengeluaran)", "Kategori", "Keterangan", "Nominal"],
            sample: [
                ["2026-11-10", "Pengeluaran", "ATK & Modul", "Beli spidol & kertas A4", "120000"],
                ["2026-11-12", "Pemasukan", "Modul & Buku", "Penjualan buku paket SD", "180000"]
            ]
        }
    };

    function cleanStr(v) {
        return String(v === undefined || v === null ? "" : v).trim();
    }

    function parseNum(v) {
        var cleaned = cleanStr(v).replace(/[^0-9-]/g, "");
        return parseInt(cleaned, 10) || 0;
    }

    function matchProgramId(rawName) {
        var progs = window.tsDB.get("programs") || [];
        var q = cleanStr(rawName).toLowerCase();
        if (!q) return progs[0] ? progs[0].id : "prog_calistung";
        var found = progs.find(function(p) {
            return p.id.toLowerCase() === q || p.nama.toLowerCase() === q || p.nama.toLowerCase().indexOf(q) !== -1 || q.indexOf(p.nama.toLowerCase()) !== -1;
        });
        return found ? found.id : (progs[0] ? progs[0].id : "prog_calistung");
    }

    function matchRoomName(rawRoom) {
        var rooms = (window.tsDB.get("config") || {}).rooms || window.tsDB.DEFAULT_ROOMS;
        var q = cleanStr(rawRoom).toLowerCase();
        var found = rooms.find(function(r) { return r.toLowerCase() === q || r.toLowerCase().indexOf(q) !== -1; });
        return found || rooms[0];
    }

    function matchClassType(rawType) {
        var q = cleanStr(rawType).toLowerCase();
        if (q.indexOf("priv") !== -1) return "Privat";
        if (q.indexOf("int") !== -1) return "Intensif";
        return "Reguler";
    }

    function matchDayName(rawDay) {
        var q = cleanStr(rawDay).toLowerCase();
        var found = window.tsDB.DAYS_ORDER.find(function(d) {
            return d.toLowerCase() === q || d.toLowerCase().indexOf(q.slice(0, 3)) === 0;
        });
        return found || "Senin";
    }

    function normalizeTimeHHMM(rawTime) {
        var s = cleanStr(rawTime).replace(".", ":");
        var m = s.match(/(\d{1,2}):(\d{2})/);
        if (!m) return "15:00";
        var hh = String(Math.min(20, Math.max(8, parseInt(m[1], 10)))).padStart(2, "0");
        var mmNum = Math.round((parseInt(m[2], 10) || 0) / 15) * 15;
        if (mmNum >= 60) mmNum = 45;
        return hh + ":" + String(mmNum).padStart(2, "0");
    }

    function matchStaffUsernames(rawStaffStr) {
        var allStaff = window.tsDB.getAllAssignableStaff();
        var tokens = cleanStr(rawStaffStr).split(/[,;/&]+/).map(function(x) { return x.trim().toLowerCase(); }).filter(Boolean);
        var matched = [];
        tokens.forEach(function(tk) {
            var f = allStaff.find(function(st) {
                return st.username.toLowerCase() === tk || st.nama.toLowerCase().indexOf(tk) !== -1;
            });
            if (f && matched.indexOf(f.username) === -1) matched.push(f.username);
        });
        if (matched.length === 0 && allStaff[0]) matched.push(allStaff[0].username);
        return matched;
    }

    async function ensureXlsxReady() {
        if (window.XLSX) return true;
        await window.tsLoadExtScript("https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js");
        return Boolean(window.XLSX);
    }

    async function ensurePdfJsReady() {
        if (window.pdfjsLib) return true;
        await window.tsLoadExtScript("https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js");
        if (window.pdfjsLib) {
            window.pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
            return true;
        }
        return false;
    }

    function isLikelyHeaderRow(row, specCols) {
        if (!Array.isArray(row) || row.length === 0) return false;
        var first = cleanStr(row[0]).toLowerCase();
        var second = cleanStr(row[1]).toLowerCase();
        var joined = row.map(function(c) { return cleanStr(c).toLowerCase(); }).join(" ");
        if (first === "no" || first === "no." || first === "nama siswa" || first === "nama tutor" || first === "program" || first === "tanggal" || first.indexOf("tanggal (") === 0) return true;
        if (second === "nama siswa" || second === "nama tutor" || second === "periode") return true;
        var hit = 0;
        specCols.forEach(function(sc) {
            var keyWord = sc.toLowerCase().split(" ")[0];
            if (keyWord.length >= 3 && joined.indexOf(keyWord) !== -1) hit++;
        });
        return hit >= 2;
    }

    function stripLeadingNoColumn(rows, expectedColCount) {
        if (rows.length === 0) return rows;
        var firstLooksNumericIndex = rows.every(function(r) {
            var c0 = cleanStr(r[0]);
            return c0 !== "" && !isNaN(Number(c0)) && Number(c0) <= 500;
        });
        if (firstLooksNumericIndex && rows[0].length >= expectedColCount + 1) {
            return rows.map(function(r) { return r.slice(1); });
        }
        return rows;
    }

    async function parseExcelOrCsvFile(file) {
        await ensureXlsxReady();
        var buf = await file.arrayBuffer();
        var wb = window.XLSX.read(buf, { type: "array" });
        var firstSheet = wb.SheetNames[0];
        var ws = wb.Sheets[firstSheet];
        var rawMatrix = window.XLSX.utils.sheet_to_json(ws, { header: 1, raw: false, defval: "" });
        return rawMatrix
            .map(function(r) { return Array.isArray(r) ? r.map(cleanStr) : []; })
            .filter(function(r) { return r.some(function(c) { return c !== ""; }); });
    }

    async function parsePdfTableFile(file) {
        await ensurePdfJsReady();
        var buf = await file.arrayBuffer();
        var pdf = await window.pdfjsLib.getDocument({ data: buf }).promise;
        var extractedRows = [];

        for (var p = 1; p <= pdf.numPages; p++) {
            var page = await pdf.getPage(p);
            var content = await page.getTextContent();
            var items = (content.items || []).filter(function(it) { return cleanStr(it.str) !== ""; });

            // Kelompokkan potongan teks ke dalam baris berdasarkan koordinat Y
            var lines = [];
            items.forEach(function(it) {
                var x = it.transform ? it.transform[4] : 0;
                var y = it.transform ? it.transform[5] : 0;
                var w = it.width || (it.str.length * 5);
                var foundLine = lines.find(function(ln) { return Math.abs(ln.y - y) <= 4.5; });
                if (!foundLine) {
                    foundLine = { y: y, parts: [] };
                    lines.push(foundLine);
                }
                foundLine.parts.push({ x: x, w: w, str: cleanStr(it.str) });
            });

            lines.sort(function(a, b) { return b.y - a.y; });

            lines.forEach(function(ln) {
                ln.parts.sort(function(a, b) { return a.x - b.x; });
                var cells = [];
                var curText = "";
                var prevRight = null;

                ln.parts.forEach(function(pt) {
                    if (prevRight !== null && (pt.x - prevRight) > 11) {
                        cells.push(curText.trim());
                        curText = pt.str;
                    } else {
                        curText = curText ? (curText + " " + pt.str) : pt.str;
                    }
                    prevRight = pt.x + pt.w;
                });
                if (curText.trim()) cells.push(curText.trim());

                // Jika satu baris memakai pemisah koma/titik koma/pipa
                if (cells.length === 1 && (cells[0].indexOf(";") !== -1 || cells[0].indexOf("|") !== -1 || cells[0].indexOf(",") !== -1)) {
                    var sep = cells[0].indexOf("|") !== -1 ? "|" : (cells[0].indexOf(";") !== -1 ? ";" : ",");
                    cells = cells[0].split(sep).map(cleanStr);
                }

                if (cells.length >= 2) extractedRows.push(cells);
            });
        }
        return extractedRows;
    }

    function renderImportPreview() {
        var box = document.getElementById("ts-import-preview-area");
        var btnSave = document.getElementById("ts-import-commit-btn");
        if (!box) return;

        var spec = TARGET_SPEC[_currentTarget];
        var esc = window.tsApp.escapeHtml;

        if (_parsedRows.length === 0) {
            box.innerHTML = '<div class="ts-text-muted ts-text-center" style="padding:18px;">Belum ada baris data yang terbaca. Pilih file Excel (.xlsx/.xls/.csv) atau PDF di atas.</div>';
            if (btnSave) btnSave.disabled = true;
            return;
        }

        var headHtml = '<tr><th style="width:36px;">No</th>' + spec.cols.map(function(c) { return '<th>' + esc(c) + '</th>'; }).join("") + '<th style="width:44px;">Hapus</th></tr>';
        var bodyHtml = _parsedRows.map(function(r, idx) {
            var tds = spec.cols.map(function(_, ci) {
                return '<td>' + esc(r[ci] || "-") + '</td>';
            }).join("");
            return '<tr><td>' + (idx + 1) + '</td>' + tds + '<td><button type="button" class="ts-btn ts-btn-danger ts-btn-xs" onclick="window.tsImport.removePreviewRow(' + idx + ')">✕</button></td></tr>';
        }).join("");

        box.innerHTML =
            '<div style="font-size:12px; font-weight:700; color:var(--ts-teal); margin-bottom:8px;">✅ Terbaca ' + _parsedRows.length + ' baris data siap diimpor. Periksa dulu sebelum menekan Simpan:</div>' +
            '<div class="ts-table-wrap" style="max-height:290px; overflow:auto;"><table class="ts-table"><thead>' + headHtml + '</thead><tbody>' + bodyHtml + '</tbody></table></div>';

        if (btnSave) {
            btnSave.disabled = false;
            btnSave.textContent = "✅ Simpan " + _parsedRows.length + " Data ke Sistem";
        }
    }

    window.tsImport = {
        openModal: function(targetKey) {
            var spec = TARGET_SPEC[targetKey];
            if (!spec) return;
            _currentTarget = targetKey;
            _parsedRows = [];
            var esc = window.tsApp.escapeHtml;

            var colChips = spec.cols.map(function(c, i) {
                return '<span class="ts-badge ts-badge-brown" style="font-size:10.5px;">' + (i + 1) + '. ' + esc(c) + '</span>';
            }).join(" ");

            var bodyHtml =
                '<div style="background:var(--ts-cream); border:1px solid var(--ts-border); border-radius:12px; padding:12px 14px; margin-bottom:14px;">' +
                    '<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:8px;">' +
                        '<strong style="font-size:13px; color:var(--ts-brown);">Urutan Kolom File Excel / CSV / PDF:</strong>' +
                        '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsImport.downloadTemplate(\'' + esc(targetKey) + '\')">📥 Download Template (.csv)</button>' +
                    '</div>' +
                    '<div style="display:flex; flex-wrap:wrap; gap:5px;">' + colChips + '</div>' +
                    '<div class="ts-text-muted" style="font-size:11px; margin-top:8px;">💡 Mendukung <b>Excel (.xlsx / .xls)</b>, <b>CSV</b>, dan <b>PDF digital</b> (hasil ekspor tabel dari Excel/Word/Sheets).</div>' +
                '</div>' +

                '<div class="ts-form-group">' +
                    '<label class="ts-label">Pilih File Excel (.xlsx, .xls, .csv) atau PDF (.pdf)</label>' +
                    '<input type="file" id="ts-import-file-input" class="ts-input" accept=".xlsx,.xls,.csv,.pdf,application/pdf" onchange="window.tsImport.handleFileSelect(this)">' +
                '</div>' +

                '<div id="ts-import-status" style="font-size:12px; font-weight:700; color:var(--ts-orange); margin-bottom:8px; display:none;"></div>' +
                '<div id="ts-import-preview-area" style="margin-bottom:14px;"></div>' +

                '<div style="display:flex; justify-content:flex-end; gap:8px;">' +
                    '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsApp.closeModal(\'modal-ts-dynamic\')">Batal</button>' +
                    '<button type="button" id="ts-import-commit-btn" class="ts-btn ts-btn-primary ts-btn-sm" disabled onclick="window.tsImport.commitImport()">✅ Simpan ke Sistem</button>' +
                '</div>';

            window.tsApp.openDynamicModal("📥 " + spec.title + " (Excel / PDF)", bodyHtml, 820);
            renderImportPreview();
        },

        downloadTemplate: function(targetKey) {
            var spec = TARGET_SPEC[targetKey];
            if (!spec) return;
            var lines = [spec.cols.join(",")];
            spec.sample.forEach(function(r) {
                lines.push(r.map(function(c) { return '"' + String(c).replace(/"/g, '""') + '"'; }).join(","));
            });
            var blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
            var url = URL.createObjectURL(blob);
            var a = document.createElement("a");
            a.href = url;
            a.download = "Template_Import_" + targetKey + "_TrikaSentia.csv";
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            setTimeout(function() { URL.revokeObjectURL(url); }, 1500);
            window.tsApp.toast("Template berhasil diunduh! Bisa langsung dibuka di Excel.", "success");
        },

        handleFileSelect: async function(inputEl) {
            var file = inputEl && inputEl.files ? inputEl.files[0] : null;
            if (!file) return;
            var statusEl = document.getElementById("ts-import-status");
            var spec = TARGET_SPEC[_currentTarget];

            if (statusEl) {
                statusEl.style.display = "block";
                statusEl.textContent = "⏳ Membaca & mengekstrak data dari \"" + file.name + "\"...";
            }

            try {
                var ext = file.name.split(".").pop().toLowerCase();
                var rawRows = [];
                if (ext === "pdf") {
                    rawRows = await parsePdfTableFile(file);
                } else if (ext === "xlsx" || ext === "xls" || ext === "csv") {
                    rawRows = await parseExcelOrCsvFile(file);
                } else {
                    throw new Error("Format tidak didukung. Gunakan .xlsx, .xls, .csv, atau .pdf.");
                }

                // Hapus baris judul/header bila terdeteksi
                while (rawRows.length > 0 && isLikelyHeaderRow(rawRows[0], spec.cols)) {
                    rawRows.shift();
                }
                rawRows = stripLeadingNoColumn(rawRows, spec.cols.length);

                _parsedRows = rawRows.filter(function(r) { return cleanStr(r[0]) !== ""; });

                if (statusEl) {
                    statusEl.textContent = _parsedRows.length > 0
                        ? "✅ Berhasil membaca " + _parsedRows.length + " baris dari " + file.name + "."
                        : "⚠️ Tidak ditemukan baris tabel yang valid di file ini.";
                }
                renderImportPreview();
            } catch (err) {
                console.error("Import error:", err);
                if (statusEl) statusEl.textContent = "❌ Gagal membaca file: " + (err ? err.message : "Error");
                _parsedRows = [];
                renderImportPreview();
            }
        },

        removePreviewRow: function(idx) {
            _parsedRows.splice(idx, 1);
            renderImportPreview();
        },

        commitImport: function() {
            if (_parsedRows.length === 0) return;
            var today = window.tsApp.getTodayISO();
            var user = window.tsAuth.getUser();
            var countAdded = 0;

            if (_currentTarget === "siswa") {
                var students = window.tsDB.get("students") || [];
                _parsedRows.forEach(function(r, i) {
                    var nama = cleanStr(r[0]);
                    if (!nama) return;
                    var jenisKelasVal = matchClassType(r[4]);
                    var rawKelas = cleanStr(r[4]).toLowerCase();
                    var isKhususVal = (jenisKelasVal === "Intensif" || rawKelas.indexOf("khusus") !== -1 || cleanStr(r[9]).toLowerCase().indexOf("khusus") !== -1);
                    students.push({
                        id: "std_" + Date.now() + "_" + i,
                        nama: nama,
                        isBimbelKhusus: isKhususVal,
                        sekolah: cleanStr(r[6]) || "",
                        alamat: cleanStr(r[7]) || "",
                        catatanKhusus: cleanStr(r[8]) || "",
                        ortuNama: cleanStr(r[1]) || "Orang Tua",
                        ortuWa: cleanStr(r[2]) || "",
                        programId: matchProgramId(r[3]),
                        jenjang: cleanStr(r[9]) || "",
                        jenisKelas: jenisKelasVal,
                        tglMasuk: cleanStr(r[5]) || today,
                        tglKeluar: "",
                        status: "Aktif",
                        alphaManualOffset: 0,
                        catatanMutasi: "Hasil Import"
                    });
                    countAdded++;
                });
                window.tsDB.set("students", students);
            } else if (_currentTarget === "tutor") {
                var tutors = window.tsDB.get("tutors") || [];
                var users = window.tsDB.get("users") || {};
                _parsedRows.forEach(function(r, i) {
                    var nama = cleanStr(r[0]);
                    if (!nama) return;
                    var rawU = cleanStr(r[1]).toLowerCase().replace(/[^a-z0-9_]/g, "") || nama.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 12);
                    if (!rawU || users[rawU]) return;
                    tutors.push({
                        id: "tut_" + Date.now() + "_" + i,
                        username: rawU,
                        nama: nama,
                        spesialisasi: cleanStr(r[2]) || "Umum",
                        phone: cleanStr(r[3]) || "",
                        tglMulai: cleanStr(r[4]) || today,
                        tglOff: "",
                        status: "Aktif"
                    });
                    users[rawU] = {
                        username: rawU, password: "trika123", nama: nama,
                        role: "tutor", canEmergency: false, checkoutTime: "",
                        phone: cleanStr(r[3]) || "", active: true
                    };
                    countAdded++;
                });
                window.tsDB.set("tutors", tutors);
                window.tsDB.set("users", users);
            } else if (_currentTarget === "jadwal") {
                var schedules = window.tsDB.get("schedules") || [];
                _parsedRows.forEach(function(r, i) {
                    schedules.push({
                        id: "sch_" + Date.now() + "_" + i,
                        programId: matchProgramId(r[0]),
                        jenisKelas: matchClassType(r[1]),
                        ruangan: matchRoomName(r[2]),
                        hari: matchDayName(r[3]),
                        jamMulai: normalizeTimeHHMM(r[4]),
                        durasiMenit: Math.max(45, parseNum(r[5]) || 90),
                        maxSiswa: Math.max(1, parseNum(r[6]) || 10),
                        tutorUsernames: matchStaffUsernames(r[7]),
                        studentIds: []
                    });
                    countAdded++;
                });
                window.tsDB.set("schedules", schedules);
            } else if (_currentTarget === "spp") {
                var studentsList = window.tsDB.get("students") || [];
                var progsMap = {}; (window.tsDB.get("programs") || []).forEach(function(p) { progsMap[p.id] = p; });
                var spp = window.tsDB.get("sppRecords") || {};
                var defaultMk = window.tsApp.getMonthKey();

                _parsedRows.forEach(function(r) {
                    var targetName = cleanStr(r[0]).toLowerCase();
                    var st = studentsList.find(function(s) { return s.nama.toLowerCase() === targetName || s.nama.toLowerCase().indexOf(targetName) !== -1; });
                    if (!st) return;
                    var mk = cleanStr(r[1]).length >= 7 ? cleanStr(r[1]).slice(0, 7) : defaultMk;
                    if (!spp[mk]) spp[mk] = {};

                    var prog = progsMap[st.programId];
                    var promoN = prog ? window.tsApp.parseBiayaNumeric(prog.biayaPromo) : 0;
                    var normalN = prog ? window.tsApp.parseBiayaNumeric(prog.biayaPerBulan) : 0;
                    var baseTarif = promoN > 0 ? promoN : normalN;
                    var disc = Math.max(0, Math.min(baseTarif, parseNum(r[2])));
                    var rawM = cleanStr(r[3]).toLowerCase();
                    var method = rawM.indexOf("trans") !== -1 ? "Transfer" : (rawM.indexOf("qris") !== -1 ? "QRIS" : "Cash");
                    var wantPaid = cleanStr(r[4]).toLowerCase().indexOf("lunas") !== -1;
                    // Jika Transfer tanpa bukti saat import, simpan dulu metode & diskonnya (belum lunas sampai bukti diupload)
                    var isPaidFinal = wantPaid && (method === "Cash" || method === "QRIS");

                    spp[mk][st.id] = {
                        paid: isPaidFinal,
                        paidAt: isPaidFinal ? ((cleanStr(r[5]) || today) + " 09:00") : "",
                        baseAmount: baseTarif,
                        discount: disc,
                        amount: Math.max(0, baseTarif - disc),
                        method: method,
                        proofFile: "",
                        proofName: "",
                        proofType: "",
                        receivedBy: isPaidFinal ? (user ? user.nama : "Import") : "",
                        by: isPaidFinal ? (user ? user.nama : "Import") : "",
                        note: "Import" + (wantPaid && method === "Transfer" ? " (Upload bukti untuk verifikasi lunas)" : "")
                    };
                    countAdded++;
                });
                window.tsDB.set("sppRecords", spp);
            } else if (_currentTarget === "bukubesar") {
                var exps = window.tsDB.get("expenses") || [];
                var incs = window.tsDB.get("otherIncomes") || [];
                _parsedRows.forEach(function(r, i) {
                    var tgl = cleanStr(r[0]) || today;
                    var jenis = cleanStr(r[1]).toLowerCase();
                    var kat = cleanStr(r[2]) || "Operasional";
                    var ket = cleanStr(r[3]) || "-";
                    var amt = Math.abs(parseNum(r[4]));
                    if (amt <= 0) return;

                    var rec = {
                        id: (jenis.indexOf("masuk") !== -1 ? "inc_" : "exp_") + Date.now() + "_" + i,
                        date: tgl,
                        monthKey: tgl.slice(0, 7),
                        kategori: kat,
                        keterangan: ket,
                        amount: amt,
                        by: user ? user.nama : "Manager"
                    };
                    if (jenis.indexOf("masuk") !== -1) incs.unshift(rec);
                    else exps.unshift(rec);
                    countAdded++;
                });
                window.tsDB.set("expenses", exps);
                window.tsDB.set("otherIncomes", incs);
            }

            window.tsApp.closeModal("modal-ts-dynamic");
            window.tsApp.updateAlertBadge();
            window.tsApp.toast("Berhasil mengimpor " + countAdded + " data ke sistem!", "success");

            // Segarkan tab yang sedang dibuka
            var curTab = window.tsApp.getActiveTab();
            window.tsApp.openPortalTab(curTab);
        }
    };
})();