/* =========================================================================
   TRIKA SENTIA — MODUL PEMBAYARAN SPP (DISKON, DITERIMA OLEH, RIWAYAT PER ANAK)
   1. Kolom Diskon di samping Tarif SPP -> otomatis mengurangi Total Bayar
   2. Kolom Diterima Oleh di samping Centang Bayar -> otomatis terisi akun penerima
   3. Klik Nama Siswa -> tampil riwayat lengkap SPP (lunas & belum bayar) + PDF Per Anak
   4. Full Timer tidak bisa mencetak laporan SPP (hanya Manager & Admin)
   ========================================================================= */

(function() {
    var _subTab = "spp"; // "spp", "spp-khusus", "nota", "honor", atau "bukubesar"
    var _selectedMonth = "";
    var _filterProgram = "ALL";
    var _filterPayStatus = "ALL";
    var _filterArrearsOnly = false;
    var _searchQuery = "";
    var _khususFilterProgram = "ALL";
    var _khususFilterStatus = "ALL";
    var _khususSearch = "";
    var _khususDraftProof = { dataUrl: "", name: "", type: "" };
    var _ledgerFilterType = "ALL"; // "ALL", "IN", atau "OUT"
    var _savingsLocationFilter = "ALL";
    var _pendingExcelExport = null;
    var _lastAutoReceiptPdf = null;
    var _multiPayDraftProof = { dataUrl: "", name: "", type: "" };

    function formatMonthRangeIndo(startYm, endYm) {
        var namaBulan = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
        if (!startYm && !endYm) return "Belum ditentukan";
        var s = String(startYm || endYm).slice(0, 7);
        var e = String(endYm || startYm).slice(0, 7);
        var p1 = s.split("-"), p2 = e.split("-");
        if (p1.length !== 2 || p2.length !== 2) return s + (e && e !== s ? " – " + e : "");
        var y1 = p1[0], m1 = namaBulan[parseInt(p1[1], 10) - 1] || p1[1];
        var y2 = p2[0], m2 = namaBulan[parseInt(p2[1], 10) - 1] || p2[1];
        if (y1 === y2 && m1 === m2) return m1 + " " + y1;
        if (y1 === y2) return m1 + " – " + m2 + " " + y1;
        return m1 + " " + y1 + " – " + m2 + " " + y2;
    }

    function ensureMonth() {
        if (!_selectedMonth) _selectedMonth = window.tsApp.getMonthKey();
        return _selectedMonth;
    }

    function getNowTimestamp() {
        var d = new Date();
        return d.getFullYear() + "-" +
            String(d.getMonth() + 1).padStart(2, "0") + "-" +
            String(d.getDate()).padStart(2, "0") + " " +
            String(d.getHours()).padStart(2, "0") + ":" +
            String(d.getMinutes()).padStart(2, "0");
    }

    function getStudentTarif(studentObj) {
        if (!studentObj) return 0;
        if (window.tsDB && typeof window.tsDB.getStudentTarifFromBrosur === "function") {
            return window.tsDB.getStudentTarifFromBrosur(studentObj);
        }
        var progs = window.tsDB.get("programs") || [];
        var p = progs.find(function(x) { return x.id === studentObj.programId; });
        if (!p) return 0;
        var promoNum = window.tsApp.parseBiayaNumeric ? window.tsApp.parseBiayaNumeric(p.biayaPromo) : (Number(p.biayaPromo) || 0);
        if (promoNum > 0) return promoNum;
        return window.tsApp.parseBiayaNumeric ? window.tsApp.parseBiayaNumeric(p.biayaPerBulan) : (Number(p.biayaPerBulan) || 0);
    }

    function formatMonthLabel(monthKey) {
        var parts = String(monthKey || "").split("-");
        if (parts.length !== 2) return monthKey;
        var namaBulan = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
        var idx = parseInt(parts[1], 10) - 1;
        return (namaBulan[idx] || parts[1]) + " " + parts[0];
    }

    function generateMonthRange(startMonthKey, endMonthKey) {
        var sp = String(startMonthKey || "").split("-");
        var ep = String(endMonthKey || "").split("-");
        if (sp.length !== 2 || ep.length !== 2) return [ensureMonth()];

        var sy = parseInt(sp[0], 10), sm = parseInt(sp[1], 10);
        var ey = parseInt(ep[0], 10), em = parseInt(ep[1], 10);
        if (sy > ey || (sy === ey && sm > em)) return [endMonthKey];

        var list = [];
        var y = sy, m = sm, guard = 0;
        while ((y < ey || (y === ey && m <= em)) && guard < 48) {
            list.push(y + "-" + String(m).padStart(2, "0"));
            m++;
            if (m > 12) { m = 1; y++; }
            guard++;
        }
        return list;
    }

    var _modalDraftProof = { dataUrl: "", name: "", type: "" };

    function normalizePayMethod(rawMethod) {
        var m = String(rawMethod || "").trim().toLowerCase();
        if (m === "transfer") return "Transfer";
        if (m === "qris") return "QRIS";
        return "Cash";
    }

    async function uploadProofImageToCloudinary(dataUrl) {
        var cfg = (window.tsDB && window.tsDB.get("config")) || {};
        var cl = cfg.cloudinary || {};
        var cloudName = cl.cloudName || "gftacjon";
        var uploadPreset = cl.uploadPreset || "trika_preset";

        var fd = new FormData();
        fd.append("file", dataUrl);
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

    function readAndCompressProofFile(file, callback) {
        if (!file) return callback(null, "File tidak ditemukan.");

        if (file.type && file.type.indexOf("image/") === 0) {
            if (window.tsApp && window.tsApp.toast) window.tsApp.toast("⏳ Mengunggah foto bukti transfer ke Cloud...", "");
            var readerImg = new FileReader();
            readerImg.onload = function(e) {
                var img = new Image();
                img.onload = async function() {
                    var w = img.width, h = img.height, maxW = 900;
                    if (w > maxW) { h = Math.round(h * (maxW / w)); w = maxW; }
                    var canvas = document.createElement("canvas");
                    canvas.width = Math.max(1, w);
                    canvas.height = Math.max(1, h);
                    var ctx = canvas.getContext("2d");
                    ctx.fillStyle = "#ffffff";
                    ctx.fillRect(0, 0, canvas.width, canvas.height);
                    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                    var compressedDataUrl = canvas.toDataURL("image/jpeg", 0.72);
                    try {
                        var cloudUrl = await uploadProofImageToCloudinary(compressedDataUrl);
                        callback({
                            dataUrl: cloudUrl,
                            name: file.name || "bukti_transfer.jpg",
                            type: "image/jpeg"
                        }, null);
                    } catch (err) {
                        callback(null, "Gagal unggah bukti ke Cloud: " + (err ? err.message : "Cek koneksi internet."));
                    }
                };
                img.onerror = function() { callback(null, "Gagal memproses gambar bukti transfer."); };
                img.src = e.target.result;
            };
            readerImg.onerror = function() { callback(null, "Gagal membaca file gambar."); };
            readerImg.readAsDataURL(file);
            return;
        }

        if (file.size > 4 * 1024 * 1024) {
            return callback(null, "Ukuran file PDF maksimal 4 MB.");
        }
        if (window.tsApp && window.tsApp.toast) window.tsApp.toast("⏳ Mengunggah PDF bukti transfer ke Google Drive...", "");
        var readerPdf = new FileReader();
        readerPdf.onload = async function(e) {
            try {
                var driveUrl = await window.tsApp.uploadToGDrive(
                    e.target.result,
                    file.type || "application/pdf",
                    file.name || ("bukti_transfer_" + Date.now() + ".pdf"),
                    "BUKTI_SPP"
                );
                callback({
                    dataUrl: driveUrl,
                    name: file.name || "bukti_transfer.pdf",
                    type: file.type || "application/pdf"
                }, null);
            } catch (err) {
                callback(null, "Gagal unggah PDF bukti ke Google Drive: " + (err ? err.message : "Cek koneksi internet."));
            }
        };
        readerPdf.onerror = function() { callback(null, "Gagal membaca file bukti transfer."); };
        readerPdf.readAsDataURL(file);
    }

    function computeRowFinancial(studentObj, rec) {
        var isPaid = Boolean(rec && rec.paid);
        // Lunas = kunci nominal historis; Belum Lunas = selalu ikuti harga kombinasi terbaru dari Brosur
        var baseTarif = (isPaid && rec.baseAmount !== undefined)
            ? Number(rec.baseAmount)
            : getStudentTarif(studentObj);
        var discount = (rec && rec.discount !== undefined)
            ? Math.max(0, Math.min(baseTarif, Number(rec.discount) || 0))
            : 0;
        var netTotal = Math.max(0, baseTarif - discount);
        return {
            baseTarif: baseTarif,
            discount: discount,
            netTotal: netTotal,
            isPaid: Boolean(rec && rec.paid),
            receiptNo: (rec && rec.paid) ? (rec.receiptNo || "-") : "-",
            paidAt: (rec && rec.paid) ? (rec.paidAt || "-") : "-",
            receivedBy: (rec && rec.paid) ? (rec.receivedBy || rec.by || "-") : "-",
            method: normalizePayMethod(rec && rec.method),
            proofFile: (rec && rec.proofFile) ? rec.proofFile : "",
            proofName: (rec && rec.proofName) ? rec.proofName : "",
            proofType: (rec && rec.proofType) ? rec.proofType : "",
            cashReceived: (rec && rec.cashReceived !== undefined) ? (Number(rec.cashReceived) || 0) : 0,
            changeAmount: (rec && rec.changeAmount !== undefined) ? (Number(rec.changeAmount) || 0) : 0,
            note: (rec && rec.note) ? rec.note : ""
        };
    }

    function rerender() {
        var cont = document.getElementById("portal-main-content");
        if (cont) window.renderTabSppKeuangan(cont);
    }

    window.tsSpp = {
        recalcNotaChange: function() {
            var total = parseInt((document.getElementById("f-nota-total") || {}).value, 10) || 0;
            var paid = parseInt((document.getElementById("f-nota-paid") || {}).value, 10) || 0;
            var el = document.getElementById("f-nota-change-preview");
            if (!el) return;
            if (paid <= 0) {
                el.textContent = "Kembalian: Rp0 (Uang Pas)";
                return;
            }
            var chg = Math.max(0, paid - total);
            el.textContent = "Kembalian: " + window.tsApp.formatRupiah(chg) + (paid < total ? " (Kurang " + window.tsApp.formatRupiah(total - paid) + ")" : "");
        },
        renderNotaGeneratorView: function() {
            var esc = window.tsApp.escapeHtml;
            var today = window.tsApp.getTodayISO();
            return '' +
            '<div class="ts-card" style="max-width:640px; margin:0 auto;">' +
                '<h3 style="margin:0 0 12px; font-size:18px;">🧾 Nota Generator (Barang &amp; Jasa)</h3>' +
                '<p class="ts-text-muted" style="margin-top:0; margin-bottom:16px;">Buat nota pembayaran berformat rapi siap cetak PDF lengkap dengan keterangan kembalian.</p>' +
                '<form onsubmit="window.tsSpp.generateNotaPreview(event)">' +
                    '<div class="portal-form-grid">' +
                        '<div class="ts-form-group"><label class="ts-label">Tanggal Nota *</label><input type="date" id="f-nota-date" class="ts-input" value="' + today + '" required></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Diterima Dari / Kepada *</label><input type="text" id="f-nota-to" class="ts-input" placeholder="Nama siswa / pembeli" required></div>' +
                        '<div class="ts-form-group full-span"><label class="ts-label">Keterangan Pembayaran *</label><textarea id="f-nota-desc" class="ts-textarea" rows="3" placeholder="Contoh: Pembelian 1 set seragam bimbel anak" required></textarea></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Total Nominal (Rp) *</label><input type="number" id="f-nota-total" class="ts-input" min="0" required oninput="window.tsSpp.recalcNotaChange()"></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Uang Diterima (Rp — Opsional)</label><input type="number" id="f-nota-paid" class="ts-input" min="0" placeholder="Kosongkan jika uang pas" oninput="window.tsSpp.recalcNotaChange()"></div>' +
                        '<div class="ts-form-group full-span" style="margin-top:-6px;"><span id="f-nota-change-preview" class="ts-badge ts-badge-orange">Kembalian: Rp0 (Uang Pas)</span></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Metode Pembayaran *</label><select id="f-nota-method" class="ts-select"><option value="Cash">💵 Cash (Tunai)</option><option value="QRIS">📱 QRIS</option><option value="Transfer">🏦 Transfer</option></select></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Diterima Oleh *</label><input type="text" id="f-nota-by" class="ts-input" value="' + esc((window.tsAuth.getUser() || {}).nama || "Admin") + '" required></div>' +
                    '</div>' +
                    '<div style="display:flex; justify-content:flex-end; gap:8px; margin-top:10px;">' +
                        '<button type="submit" class="ts-btn ts-btn-primary ts-btn-sm">🖨️ Preview &amp; Cetak PDF</button>' +
                    '</div>' +
                '</form>' +
            '</div>';
        },
        generateNotaPreview: function(e) {
            e.preventDefault();
            var date = document.getElementById('f-nota-date').value;
            var to = document.getElementById('f-nota-to').value.trim();
            var desc = document.getElementById('f-nota-desc').value.trim();
            var total = parseInt(document.getElementById('f-nota-total').value, 10) || 0;
            var paidRaw = parseInt((document.getElementById('f-nota-paid') || {}).value, 10) || 0;
            var paid = paidRaw > 0 ? paidRaw : total;
            var kembalian = Math.max(0, paid - total);
            var method = (document.getElementById('f-nota-method') || {}).value || "Cash";
            var by = document.getElementById('f-nota-by').value.trim();
            var esc = window.tsApp.escapeHtml;
            var rp = window.tsApp.formatRupiah;

            var kopHtml = (window.tsPdf && typeof window.tsPdf.buildPdfKop === "function")
                ? window.tsPdf.buildPdfKop("NOTA PEMBAYARAN")
                : '<h2 style="color:var(--ts-brown);">TRIKA SENTIA</h2>';

            var sheetHtml =
                '<div class="pdf-sheet">' +
                    kopHtml +
                    '<div style="text-align:center; margin-bottom:20px;">' +
                        '<h2 style="margin:0; font-size:18px; color:#5C371C;">BUKTI PEMBAYARAN</h2>' +
                    '</div>' +
                    '<table class="pdf-table" style="margin-bottom:14px; font-size:14px;">' +
                        '<tr><th style="width:28%; padding:11px;">Tanggal</th><td style="width:72%; padding:11px;">' + window.tsApp.formatTanggalIndo(date) + '</td></tr>' +
                        '<tr><th style="padding:11px;">Telah Diterima Dari</th><td style="padding:11px;"><b>' + esc(to) + '</b></td></tr>' +
                        '<tr><th style="padding:11px;">Keterangan</th><td style="padding:11px; white-space:pre-wrap;">' + esc(desc) + '</td></tr>' +
                        '<tr><th style="padding:11px;">Metode Pembayaran</th><td style="padding:11px;"><b>' + esc(method) + '</b></td></tr>' +
                        '<tr><th style="padding:11px;">Total Nominal</th><td style="padding:11px;"><strong style="font-size:17px; color:#116D54;">' + rp(total) + '</strong></td></tr>' +
                        '<tr><th style="padding:11px;">Uang Diterima</th><td style="padding:11px;"><b>' + rp(paid) + '</b></td></tr>' +
                        '<tr><th style="padding:11px;">Kembalian</th><td style="padding:11px;"><strong style="color:#C25E00;">' + rp(kembalian) + '</strong></td></tr>' +
                    '</table>' +
                    '<div style="display:grid; grid-template-columns:1fr 1fr; margin-top:40px; text-align:center; font-size:13px;">' +
                        '<div>Penyetor / Pembeli,<div style="height:70px;"></div><b>' + esc(to) + '</b></div>' +
                        '<div>Penerima,<div style="height:70px;"></div><b>' + esc(by) + '</b></div>' +
                    '</div>' +
                '</div>';

            if (window.tsPdf && typeof window.tsPdf.openPrintPreviewModal === "function") {
                window.tsPdf.openPrintPreviewModal("🧾 Nota Pembayaran", sheetHtml, "Nota_" + to.replace(/[^a-zA-Z0-9]+/g, "_"));
            } else {
                window.tsApp.toast("Modul PDF belum dimuat.", "error");
            }
        },

        formatMonthLabel: formatMonthLabel,

        // Sumber data tunggal untuk Modal Riwayat & Cetak PDF SPP Per Anak
        getStudentHistoryData: function(studentId, upToMonthOpt) {
            var students = window.tsDB.get("students") || [];
            var st = students.find(function(x) { return x.id === studentId; });
            if (!st) return null;

            var sppAll = window.tsDB.get("sppRecords") || {};
            var todayMonth = window.tsApp.getMonthKey();
            var targetEnd = upToMonthOpt || ensureMonth();
            if (todayMonth > targetEnd) targetEnd = todayMonth;

            var startMonth = (st.tglMasuk && st.tglMasuk.length >= 7) ? st.tglMasuk.slice(0, 7) : targetEnd;
            var monthKeys = generateMonthRange(startMonth, targetEnd);

            // Pastikan bulan lain yang punya catatan di DB juga ikut masuk
            Object.keys(sppAll).forEach(function(mk) {
                if (sppAll[mk] && sppAll[mk][studentId] && monthKeys.indexOf(mk) === -1) {
                    monthKeys.push(mk);
                }
            });
            monthKeys.sort();

            var totalPaid = 0, totalUnpaid = 0, totalDiscount = 0, paidMonths = 0, unpaidMonths = 0;
            var items = monthKeys.map(function(mk) {
                var rec = (sppAll[mk] && sppAll[mk][studentId]) ? sppAll[mk][studentId] : null;
                var fin = computeRowFinancial(st, rec);
                totalDiscount += fin.discount;
                if (fin.isPaid) {
                    paidMonths++;
                    totalPaid += fin.netTotal;
                } else {
                    unpaidMonths++;
                    totalUnpaid += fin.netTotal;
                }
                return Object.assign({ monthKey: mk, monthLabel: formatMonthLabel(mk) }, fin);
            });

            return {
                student: st,
                items: items,
                totalPaid: totalPaid,
                totalUnpaid: totalUnpaid,
                totalDiscount: totalDiscount,
                paidMonths: paidMonths,
                unpaidMonths: unpaidMonths
            };
        },

        setFilter: function(monthVal, progVal, statusVal, searchVal) {
            if (monthVal !== null && monthVal !== undefined) _selectedMonth = monthVal;
            if (progVal !== null && progVal !== undefined) _filterProgram = progVal;
            if (statusVal !== null && statusVal !== undefined) _filterPayStatus = statusVal;
            if (searchVal !== null && searchVal !== undefined) _searchQuery = searchVal;
            rerender();
        },
        onSearchSppLive: function(val) {
            clearTimeout(this._sppSearchTimer);
            this._sppSearchTimer = setTimeout(function() {
                _searchQuery = val || "";
                rerender();
                if (window.tsApp && typeof window.tsApp.restoreFocusById === "function") {
                    window.tsApp.restoreFocusById("ts-spp-search-inp");
                }
            }, 220);
        },

        // Input Diskon langsung di samping Tarif SPP -> otomatis kurangi Total Bayar & sinkron ke DB
        updateInlineDiscount: function(studentId, rawDiscountVal, monthKeyOpt) {
            var monthKey = monthKeyOpt || ensureMonth();
            var spp = window.tsDB.get("sppRecords") || {};
            if (!spp[monthKey]) spp[monthKey] = {};

            var st = (window.tsDB.get("students") || []).find(function(x) { return x.id === studentId; });
            if (!st) return;

            var existing = spp[monthKey][studentId] || {};
            var baseTarif = (existing.paid && existing.baseAmount !== undefined) ? Number(existing.baseAmount) : getStudentTarif(st);
            var disc = Math.max(0, Math.min(baseTarif, parseInt(rawDiscountVal, 10) || 0));
            var net = Math.max(0, baseTarif - disc);

            spp[monthKey][studentId] = Object.assign({}, existing, {
                paid: Boolean(existing.paid),
                baseAmount: baseTarif,
                discount: disc,
                amount: net
            });
            window.tsDB.set("sppRecords", spp);
            window.tsDB.logAudit("Ubah Diskon SPP", st.nama + " (" + formatMonthLabel(monthKey) + "): Diskon " + window.tsApp.formatRupiah(disc));
            window.tsApp.toast("Diskon " + window.tsApp.formatRupiah(disc) + " diterapkan. Total bayar: " + window.tsApp.formatRupiah(net), "success");
            rerender();
        },

        updateInlineMethod: function(studentId, methodVal, monthKeyOpt, reopenHistoryAfter) {
            var monthKey = monthKeyOpt || ensureMonth();
            var spp = window.tsDB.get("sppRecords") || {};
            if (!spp[monthKey]) spp[monthKey] = {};

            var st = (window.tsDB.get("students") || []).find(function(x) { return x.id === studentId; });
            if (!st) return;

            var existing = spp[monthKey][studentId] || {};
            var baseTarif = (existing.paid && existing.baseAmount !== undefined) ? Number(existing.baseAmount) : getStudentTarif(st);
            var disc = existing.discount !== undefined ? Number(existing.discount) : 0;
            var normMethod = normalizePayMethod(methodVal);

            spp[monthKey][studentId] = Object.assign({}, existing, {
                paid: Boolean(existing.paid),
                baseAmount: baseTarif,
                discount: disc,
                amount: Math.max(0, baseTarif - disc),
                method: normMethod
            });
            window.tsDB.set("sppRecords", spp);
            window.tsApp.toast("Metode pembayaran " + st.nama + ": " + normMethod, "success");
            rerender();
            if (reopenHistoryAfter) this.openStudentHistoryModal(studentId);
        },

        uploadInlineProof: function(studentId, inputEl, monthKeyOpt, reopenHistoryAfter) {
            var file = inputEl && inputEl.files ? inputEl.files[0] : null;
            if (inputEl) inputEl.value = "";
            if (!file) return;

            var monthKey = monthKeyOpt || ensureMonth();
            var self = this;
            readAndCompressProofFile(file, function(result, errMsg) {
                if (errMsg || !result) {
                    window.tsApp.toast(errMsg || "Gagal mengunggah bukti transfer.", "error");
                    return;
                }
                var spp = window.tsDB.get("sppRecords") || {};
                if (!spp[monthKey]) spp[monthKey] = {};
                var st = (window.tsDB.get("students") || []).find(function(x) { return x.id === studentId; });
                var existing = spp[monthKey][studentId] || {};
                var baseTarif = (existing.paid && existing.baseAmount !== undefined) ? Number(existing.baseAmount) : (st ? getStudentTarif(st) : 0);
                var disc = existing.discount !== undefined ? Number(existing.discount) : 0;

                spp[monthKey][studentId] = Object.assign({}, existing, {
                    paid: Boolean(existing.paid),
                    baseAmount: baseTarif,
                    discount: disc,
                    amount: Math.max(0, baseTarif - disc),
                    method: "Transfer",
                    proofFile: result.dataUrl,
                    proofName: result.name,
                    proofType: result.type
                });
                window.tsDB.set("sppRecords", spp);
                window.tsApp.toast("Bukti transfer berhasil diunggah!", "success");
                rerender();
                if (reopenHistoryAfter) self.openStudentHistoryModal(studentId);
            });
        },

        viewPaymentProof: function(studentId, monthKeyOpt) {
            var monthKey = monthKeyOpt || ensureMonth();
            var rec = ((window.tsDB.get("sppRecords") || {})[monthKey] || {})[studentId];
            var st = (window.tsDB.get("students") || []).find(function(x) { return x.id === studentId; });
            if (!rec || !rec.proofFile) {
                window.tsApp.toast("Belum ada bukti transfer untuk periode ini.", "error");
                return;
            }
            var esc = window.tsApp.escapeHtml;
            var isPdf = (rec.proofType && rec.proofType.indexOf("pdf") !== -1) || String(rec.proofFile).indexOf("data:application/pdf") === 0;
            var mediaHtml = isPdf
                ? '<iframe src="' + esc(rec.proofFile) + '" style="width:100%; height:62vh; border:1px solid var(--ts-border); border-radius:10px;"></iframe>'
                : '<img src="' + esc(rec.proofFile) + '" alt="Bukti Transfer" style="max-height:65vh; margin:0 auto; border-radius:12px; border:1px solid var(--ts-border);">';

            var html =
                '<div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:12px; font-size:12.5px;">' +
                    '<div><strong>' + esc(st ? st.nama : "-") + '</strong> • ' + esc(formatMonthLabel(monthKey)) + ' <span class="ts-badge ts-badge-blue">🏦 Transfer</span></div>' +
                    '<div style="display:flex; gap:6px;">' +
                        '<a href="' + esc(rec.proofFile) + '" download="' + esc(rec.proofName || "bukti_transfer") + '" class="ts-btn ts-btn-outline ts-btn-xs">📥 Unduh</a>' +
                        '<button type="button" class="ts-btn ts-btn-danger ts-btn-xs" onclick="window.tsSpp.deletePaymentProof(\'' + esc(studentId) + '\', \'' + esc(monthKey) + '\')">🗑️ Hapus Bukti</button>' +
                    '</div>' +
                '</div>' +
                '<div class="ts-text-center">' + mediaHtml + '</div>';

            window.tsApp.openDynamicModal("🧾 Bukti Transfer SPP", html, 680);
        },

        deletePaymentProof: function(studentId, monthKeyOpt) {
            var monthKey = monthKeyOpt || ensureMonth();
            window.tsApp.dialog("confirm", "Hapus Bukti Transfer", "Yakin ingin menghapus file bukti transfer ini?", "", function(ok) {
                if (!ok) return;
                var spp = window.tsDB.get("sppRecords") || {};
                if (spp[monthKey] && spp[monthKey][studentId]) {
                    spp[monthKey][studentId].proofFile = "";
                    spp[monthKey][studentId].proofName = "";
                    spp[monthKey][studentId].proofType = "";
                    window.tsDB.set("sppRecords", spp);
                }
                window.tsApp.closeModal("modal-ts-dynamic");
                window.tsApp.toast("Bukti transfer dihapus.", "");
                rerender();
            });
        },

        togglePaidQuick: function(studentId, monthKeyOpt, reopenHistoryAfter) {
            var monthKey = monthKeyOpt || ensureMonth();
            var spp = window.tsDB.get("sppRecords") || {};
            if (!spp[monthKey]) spp[monthKey] = {};

            var st = (window.tsDB.get("students") || []).find(function(x) { return x.id === studentId; });
            if (!st) return;

            var existing = spp[monthKey][studentId];
            var self = this;

            if (existing && existing.paid) {
                window.tsApp.dialog(
                    "confirm",
                    "Batalkan Status Lunas SPP?",
                    "Status bayar SPP " + formatMonthLabel(monthKey) + " untuk \"" + st.nama + "\" akan dibatalkan (catatan kasir masuk & kembalian ikut direset). Lanjutkan?",
                    "",
                    function(ok) {
                        if (!ok) return;
                        existing.paid = false;
                        existing.paidAt = "";
                        existing.cashReceived = 0;
                        existing.changeAmount = 0;
                        existing.receivedBy = "";
                        existing.receivedByUsername = "";
                        existing.by = "";
                        window.tsDB.set("sppRecords", spp);
                        window.tsDB.logAudit("Batal Lunas SPP", st.nama + " (" + formatMonthLabel(monthKey) + ") dibatalkan.");
                        window.tsApp.toast("Status bayar dibatalkan.", "");
                        rerender();
                        if (reopenHistoryAfter) self.openStudentHistoryModal(studentId);
                    }
                );
                return;
            }

            // Buka Layar Kasir SPP agar uang masuk & kembalian tercatat jelas
            this.openKasirSppModal("reguler", studentId, monthKey, Boolean(reopenHistoryAfter));
        },

        // === SISTEM KASIR PEMBAYARAN SPP (TERCATAT UANG MASUK & KEMBALIAN) ===
        openKasirSppModal: function(mode, studentId, periodOrPkgKey, reopenHistoryAfter) {
            var st = (window.tsDB.get("students") || []).find(function(x) { return x.id === studentId; });
            if (!st) return;
            var esc = window.tsApp.escapeHtml;
            var rp = window.tsApp.formatRupiah;
            var isKhusus = (mode === "khusus");
            var rec = null;
            var periodText = "";

            if (isKhusus) {
                rec = ((window.tsDB.get("sppKhususRecords") || {})[studentId] || {})[periodOrPkgKey] || {};
                var progK = (typeof window.tsDB.getKhususStudentProgress === "function") ? window.tsDB.getKhususStudentProgress(studentId) : null;
                var pkgObj = progK ? progK.packages.find(function(p) { return p.pkgKey === periodOrPkgKey; }) : null;
                periodText = "Paket " + (pkgObj ? pkgObj.pkgNum : periodOrPkgKey.replace("pkg_", "")) + " (" + (rec.periodLabel || (pkgObj ? pkgObj.periodLabel : "-")) + ")";
            } else {
                rec = ((window.tsDB.get("sppRecords") || {})[periodOrPkgKey] || {})[studentId] || {};
                periodText = formatMonthLabel(periodOrPkgKey);
            }

            var fin = computeRowFinancial(st, rec);
            this._kasirState = {
                mode: mode,
                studentId: studentId,
                key: periodOrPkgKey,
                reopenHistory: Boolean(reopenHistoryAfter),
                baseTarif: fin.baseTarif,
                discount: fin.discount,
                netTotal: fin.netTotal,
                proofFile: fin.proofFile || "",
                proofName: fin.proofName || "",
                proofType: fin.proofType || ""
            };

            var quickAmounts = [fin.netTotal];
            [50000, 100000, 150000, 200000, 250000, 300000, 500000].forEach(function(n) {
                if (n > fin.netTotal && quickAmounts.indexOf(n) === -1) quickAmounts.push(n);
            });
            quickAmounts = quickAmounts.slice(0, 5);

            var quickBtnsHtml = quickAmounts.map(function(amt, i) {
                return '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsSpp.setKasirQuickCash(' + amt + ')">' + (i === 0 ? "💵 Uang Pas (" + rp(amt) + ")" : rp(amt)) + '</button>';
            }).join("");

            var html =
                '<form onsubmit="window.tsSpp.commitKasirPayment(event)">' +
                    '<div style="background:linear-gradient(135deg, #FFF9F2, #FCE7CC); border:1.5px solid var(--ts-orange); border-radius:14px; padding:14px; margin-bottom:14px;">' +
                        '<div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px; flex-wrap:wrap;">' +
                            '<div>' +
                                '<div style="font-size:15px; font-weight:800; color:var(--ts-brown-dark);">🧾 Kasir SPP — ' + esc(st.nama) + '</div>' +
                                '<div class="ts-text-muted" style="font-size:12px;">Periode: <b>' + esc(periodText) + '</b> • Tarif ' + rp(fin.baseTarif) + (fin.discount > 0 ? ' (Diskon -' + rp(fin.discount) + ')' : '') + '</div>' +
                            '</div>' +
                            '<div style="text-align:right;">' +
                                '<div style="font-size:11px; font-weight:700; color:var(--ts-muted);">TOTAL TAGIHAN</div>' +
                                '<div style="font-family:var(--ts-font-display); font-size:24px; font-weight:700; color:#116D54; line-height:1.1;">' + rp(fin.netTotal) + '</div>' +
                            '</div>' +
                        '</div>' +
                    '</div>' +

                    '<div class="ts-form-group">' +
                        '<label class="ts-label">1. Metode Pembayaran *</label>' +
                        '<select id="kasir-method" class="ts-select" style="font-weight:700;" onchange="window.tsSpp.onKasirMethodChange(this.value)">' +
                            '<option value="Cash"' + (fin.method === "Cash" ? " selected" : "") + '>💵 Cash (Tunai)</option>' +
                            '<option value="QRIS"' + (fin.method === "QRIS" ? " selected" : "") + '>📱 QRIS</option>' +
                            '<option value="Transfer"' + (fin.method === "Transfer" ? " selected" : "") + '>🏦 Transfer (Wajib Bukti)</option>' +
                        '</select>' +
                    '</div>' +

                    '<div id="kasir-proof-box" class="ts-form-group" style="display:' + (fin.method === "Transfer" ? "block" : "none") + '; background:#F8FAFC; border:1px dashed #94A3B8; border-radius:10px; padding:10px 12px;">' +
                        '<label class="ts-label">📤 Bukti Transfer (Wajib untuk Transfer)</label>' +
                        '<div style="display:flex; gap:8px; margin-bottom:6px;">' +
                            '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="document.getElementById(\'kasir-proof-cam\').click()">📸 Kamera</button>' +
                            '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="document.getElementById(\'kasir-proof-file\').click()">📤 Upload File</button>' +
                        '</div>' +
                        '<input type="file" id="kasir-proof-cam" accept="image/*" capture="environment" style="display:none;" onchange="window.tsSpp.handleKasirProofFile(this)">' +
                        '<input type="file" id="kasir-proof-file" accept="image/*,application/pdf" style="display:none;" onchange="window.tsSpp.handleKasirProofFile(this)">' +
                        '<div id="kasir-proof-status" style="font-size:12px; font-weight:700; color:' + (fin.proofFile ? 'var(--ts-teal)' : '#B83227') + ';">' + (fin.proofFile ? '✅ Bukti tersedia: ' + esc(fin.proofName || "bukti_transfer") : '⚠️ Belum ada bukti transfer terlampir.') + '</div>' +
                    '</div>' +

                    '<div class="ts-form-group">' +
                        '<label class="ts-label">2. Uang Masuk / Diterima Kasir (Rp) *</label>' +
                        '<input type="number" id="kasir-cash-in" class="ts-input" min="0" value="' + fin.netTotal + '" required style="font-size:18px; font-weight:800; color:var(--ts-brown-dark);" oninput="window.tsSpp.recalcKasirSummary()">' +
                        '<div id="kasir-quick-btns" style="display:flex; gap:5px; flex-wrap:wrap; margin-top:7px;">' + quickBtnsHtml + '</div>' +
                    '</div>' +

                    '<div id="kasir-calc-box" style="display:grid; grid-template-columns:1fr 1fr; gap:10px; background:#F0FDF4; border:1.5px solid #86EFAC; border-radius:12px; padding:12px 14px; margin-bottom:14px;">' +
                        '<div><div style="font-size:11px; font-weight:700; color:#166534;">UANG MASUK</div><strong id="kasir-disp-in" style="font-size:17px; color:#166534;">' + rp(fin.netTotal) + '</strong></div>' +
                        '<div style="text-align:right;"><div style="font-size:11px; font-weight:700; color:#9A3412;">KEMBALIAN</div><strong id="kasir-disp-change" style="font-size:19px; color:#C2410C;">Rp0</strong></div>' +
                    '</div>' +

                    '<div class="ts-form-group">' +
                        '<label class="ts-label">Catatan Kasir (Opsional)</label>' +
                        '<input type="text" id="kasir-note" class="ts-input" value="' + esc(fin.note) + '" placeholder="Misal: Bayar dititip lewat siswa / uang tunai pas">' +
                    '</div>' +

                    '<div style="display:flex; justify-content:flex-end; gap:8px; margin-top:10px;">' +
                        '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsApp.closeModal(\'modal-ts-dynamic\')">Batal</button>' +
                        '<button type="submit" id="kasir-submit-btn" class="ts-btn ts-btn-success ts-btn-sm">✅ Proses &amp; Catat Kasir</button>' +
                    '</div>' +
                '</form>';

            window.tsApp.openDynamicModal("🧾 Kasir Pembayaran SPP", html, 540);
            this.recalcKasirSummary();
            setTimeout(function() {
                var inp = document.getElementById("kasir-cash-in");
                if (inp) { inp.focus(); inp.select(); }
            }, 70);
        },

        setKasirQuickCash: function(amount) {
            var inp = document.getElementById("kasir-cash-in");
            if (inp) {
                inp.value = String(amount);
                this.recalcKasirSummary();
            }
        },

        onKasirMethodChange: function(val) {
            var st = this._kasirState;
            var proofBox = document.getElementById("kasir-proof-box");
            var cashInp = document.getElementById("kasir-cash-in");
            var qBtns = document.getElementById("kasir-quick-btns");
            if (proofBox) proofBox.style.display = (val === "Transfer") ? "block" : "none";
            if (val !== "Cash" && cashInp && st) {
                cashInp.value = String(st.netTotal);
            }
            if (qBtns) qBtns.style.display = (val === "Cash") ? "flex" : "none";
            this.recalcKasirSummary();
        },

        handleKasirProofFile: function(inputEl) {
            var file = inputEl && inputEl.files ? inputEl.files[0] : null;
            if (!file) return;
            var stEl = document.getElementById("kasir-proof-status");
            var self = this;
            if (stEl) stEl.textContent = "⏳ Mengunggah bukti transfer ke Cloud...";
            readAndCompressProofFile(file, function(res, errMsg) {
                if (errMsg || !res) {
                    if (stEl) { stEl.style.color = "#B83227"; stEl.textContent = "❌ " + (errMsg || "Gagal upload bukti."); }
                    return;
                }
                if (self._kasirState) {
                    self._kasirState.proofFile = res.dataUrl;
                    self._kasirState.proofName = res.name;
                    self._kasirState.proofType = res.type;
                }
                if (stEl) { stEl.style.color = "var(--ts-teal)"; stEl.textContent = "✅ Bukti tersimpan: " + res.name; }
            });
        },

        recalcKasirSummary: function() {
            var st = this._kasirState;
            if (!st) return;
            var rp = window.tsApp.formatRupiah;
            var cashIn = Math.max(0, parseInt((document.getElementById("kasir-cash-in") || {}).value, 10) || 0);
            var diff = cashIn - st.netTotal;
            var box = document.getElementById("kasir-calc-box");
            var dispIn = document.getElementById("kasir-disp-in");
            var dispChg = document.getElementById("kasir-disp-change");
            var btn = document.getElementById("kasir-submit-btn");

            if (dispIn) dispIn.textContent = rp(cashIn);
            if (diff < 0) {
                if (dispChg) { dispChg.textContent = "KURANG " + rp(Math.abs(diff)); dispChg.style.color = "#DC2626"; }
                if (box) { box.style.background = "#FEF2F2"; box.style.borderColor = "#FCA5A5"; }
                if (btn) btn.disabled = true;
            } else {
                if (dispChg) { dispChg.textContent = rp(diff); dispChg.style.color = diff > 0 ? "#C2410C" : "#116D54"; }
                if (box) { box.style.background = "#F0FDF4"; box.style.borderColor = "#86EFAC"; }
                if (btn) btn.disabled = false;
            }
        },

        commitKasirPayment: function(e) {
            e.preventDefault();
            var ks = this._kasirState;
            if (!ks) return;

            var methodVal = normalizePayMethod((document.getElementById("kasir-method") || {}).value);
            if (methodVal === "Transfer" && !ks.proofFile) {
                window.tsApp.toast("Metode Transfer wajib upload bukti transfer terlebih dahulu!", "error");
                return;
            }

            var cashIn = Math.max(0, parseInt((document.getElementById("kasir-cash-in") || {}).value, 10) || 0);
            if (cashIn < ks.netTotal) {
                window.tsApp.toast("Uang masuk kurang dari total tagihan!", "error");
                return;
            }
            var changeAmt = Math.max(0, cashIn - ks.netTotal);
            var noteVal = ((document.getElementById("kasir-note") || {}).value || "").trim();
            var user = window.tsAuth.getUser();
            var receiverName = user ? user.nama : "Admin";
            var receiverUser = user ? user.username : "admin";
            var st = (window.tsDB.get("students") || []).find(function(x) { return x.id === ks.studentId; });
            var rp = window.tsApp.formatRupiah;

            if (ks.mode === "khusus") {
                var progK = (typeof window.tsDB.getKhususStudentProgress === "function") ? window.tsDB.getKhususStudentProgress(ks.studentId) : null;
                var pkgObj = progK ? progK.packages.find(function(p) { return p.pkgKey === ks.key; }) : null;
                var allK = window.tsDB.get("sppKhususRecords") || {};
                if (!allK[ks.studentId]) allK[ks.studentId] = {};
                var exK = allK[ks.studentId][ks.key] || {};
                var nowMk = window.tsApp.getMonthKey();
                var sYm = exK.startMonth || (pkgObj && pkgObj.firstDate ? pkgObj.firstDate.slice(0, 7) : nowMk);
                var eYm = exK.endMonth || (pkgObj && pkgObj.lastDate ? pkgObj.lastDate.slice(0, 7) : sYm);
                var pLabel = exK.periodLabel || (pkgObj ? pkgObj.periodLabel : formatMonthRangeIndo(sYm, eYm));

                allK[ks.studentId][ks.key] = Object.assign({}, exK, {
                    pkgNum: pkgObj ? pkgObj.pkgNum : (Number(ks.key.replace("pkg_", "")) || 1),
                    paid: true,
                    receiptNo: exK.receiptNo || window.tsDB.generateReceiptNo(nowMk),
                    paidAt: getNowTimestamp(),
                    startMonth: sYm,
                    endMonth: eYm,
                    periodLabel: pLabel,
                    baseAmount: ks.baseTarif,
                    discount: ks.discount,
                    amount: ks.netTotal,
                    cashReceived: cashIn,
                    changeAmount: changeAmt,
                    method: methodVal,
                    proofFile: methodVal === "Transfer" ? ks.proofFile : "",
                    proofName: methodVal === "Transfer" ? ks.proofName : "",
                    proofType: methodVal === "Transfer" ? ks.proofType : "",
                    receivedBy: receiverName,
                    receivedByUsername: receiverUser,
                    by: receiverName,
                    note: noteVal
                });
                window.tsDB.set("sppKhususRecords", allK);
                window.tsDB.logAudit("Kasir SPP Khusus", (st ? st.nama : ks.studentId) + " • Tagihan " + rp(ks.netTotal) + " | Masuk " + rp(cashIn) + " | Kembali " + rp(changeAmt) + " (" + methodVal + ")");
                window.tsApp.closeModal("modal-ts-dynamic");
                window.tsApp.updateAlertBadge();
                window.tsApp.toast("✅ Kasir SPP Khusus tercatat! Masuk " + rp(cashIn) + " • Kembalian " + rp(changeAmt), "success");
                rerender();
                if (ks.reopenHistory) this.openKhususHistoryModal(ks.studentId);
                return;
            }

            var spp = window.tsDB.get("sppRecords") || {};
            if (!spp[ks.key]) spp[ks.key] = {};
            var exR = spp[ks.key][ks.studentId] || {};
            spp[ks.key][ks.studentId] = Object.assign({}, exR, {
                paid: true,
                receiptNo: exR.receiptNo || window.tsDB.generateReceiptNo(ks.key),
                paidAt: getNowTimestamp(),
                baseAmount: ks.baseTarif,
                discount: ks.discount,
                amount: ks.netTotal,
                cashReceived: cashIn,
                changeAmount: changeAmt,
                method: methodVal,
                proofFile: methodVal === "Transfer" ? ks.proofFile : "",
                proofName: methodVal === "Transfer" ? ks.proofName : "",
                proofType: methodVal === "Transfer" ? ks.proofType : "",
                receivedBy: receiverName,
                receivedByUsername: receiverUser,
                by: receiverName,
                note: noteVal
            });
            window.tsDB.set("sppRecords", spp);
            window.tsDB.logAudit("Kasir SPP Reguler", (st ? st.nama : ks.studentId) + " (" + formatMonthLabel(ks.key) + ") • Tagihan " + rp(ks.netTotal) + " | Masuk " + rp(cashIn) + " | Kembali " + rp(changeAmt) + " (" + methodVal + ")");
            window.tsApp.closeModal("modal-ts-dynamic");
            window.tsApp.updateAlertBadge();
            window.tsApp.toast("✅ Kasir tercatat! Uang Masuk: " + rp(cashIn) + " • Kembalian: " + rp(changeAmt), "success");
            rerender();
            if (ks.reopenHistory) this.openStudentHistoryModal(ks.studentId);
        },

        // KLIK NAMA SISWA -> MODAL RIWAYAT LENGKAP SEMUA SPP (LUNAS & BELUM BAYAR) + CETAK PDF PER ANAK
        openStudentHistoryModal: function(studentId) {
            var hist = this.getStudentHistoryData(studentId);
            if (!hist) return;

            var st = hist.student;
            var esc = window.tsApp.escapeHtml;
            var rp = window.tsApp.formatRupiah;
            var canPrint = window.tsAuth.canPrintSppReport();

            var prog = (window.tsDB.get("programs") || []).find(function(p) { return p.id === st.programId; });

            var rows = "";
            hist.items.slice().reverse().forEach(function(it) {
                rows +=
                    '<tr style="' + (!it.isPaid ? "background:#FFF8F7;" : "") + '">' +
                        '<td><strong>' + esc(it.monthLabel) + '</strong></td>' +
                        '<td>' + rp(it.baseTarif) + '</td>' +
                        '<td style="color:var(--ts-orange); font-weight:700;">' + (it.discount > 0 ? "-" + rp(it.discount) : "-") + '</td>' +
                        '<td><strong style="color:var(--ts-brown);">' + rp(it.netTotal) + '</strong></td>' +
                        '<td>' +
                            (function() {
                                var locked = (!it.isPaid && it.method === "Transfer" && !it.proofFile);
                                return '<button type="button" class="spp-check-btn' + (it.isPaid ? " paid" : "") + '" style="padding:4px 9px; font-size:11px;' + (locked ? " opacity:0.55; cursor:not-allowed;" : "") + '" ' + (locked ? 'disabled title="Upload bukti transfer terlebih dahulu"' : '') + ' onclick="window.tsSpp.togglePaidQuick(\'' + esc(st.id) + '\', \'' + esc(it.monthKey) + '\', true)">' +
                                    (it.isPaid ? "✅ LUNAS" : (locked ? "🔒 Upload Bukti" : "⬜ Belum")) +
                                '</button>';
                            })() +
                        '</td>' +
                        '<td>' + (it.isPaid ? '<span class="ts-badge ts-badge-brown">' + esc(it.receivedBy) + '</span>' : '-') + '</td>' +
                        '<td style="font-size:11.5px;">' + esc(it.paidAt) + '</td>' +
                    '</tr>';
            });

            var bodyHtml =
                '<div style="background:var(--ts-cream); border:1px solid var(--ts-border); border-radius:14px; padding:14px; margin-bottom:14px; display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap;">' +
                    '<div>' +
                        '<div style="font-size:16px; font-weight:800; color:var(--ts-brown);">' + esc(st.nama) + '</div>' +
                        '<div class="ts-text-muted" style="font-size:12px;">' + esc(prog ? prog.nama : "-") + ' • ' + esc(st.jenisKelas || "Reguler") + ' • Masuk: ' + window.tsApp.formatTanggalIndo(st.tglMasuk) + '</div>' +
                        '<div class="ts-text-muted" style="font-size:12px;">Wali: ' + esc(st.ortuNama) + ' (' + esc(st.ortuWa) + ')</div>' +
                    '</div>' +
                    '<div style="display:flex; gap:8px; flex-wrap:wrap;">' +
                        (hist.unpaidMonths > 0
                            ? '<button type="button" class="ts-btn ts-btn-primary ts-btn-sm" onclick="window.tsSpp.openMultiMonthPayModal(\'' + esc(st.id) + '\')">💳 Bayar Multi-Bulan (' + hist.unpaidMonths + ')</button>'
                            : '') +
                        (canPrint
                            ? '<button type="button" class="ts-btn ts-btn-brown ts-btn-sm" onclick="window.tsSpp.triggerPdfPerAnak(\'' + esc(st.id) + '\')">🖨️ Cetak PDF Riwayat SPP Anak Ini</button>'
                            : '<span class="ts-badge ts-badge-brown">🔒 Cetak PDF khusus Admin/Manager</span>') +
                    '</div>' +
                '</div>' +

                '<div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:10px; margin-bottom:14px; text-align:center;">' +
                    '<div style="background:var(--ts-teal-soft); border:1px solid #A7E3D1; border-radius:12px; padding:10px;"><div style="font-size:11px; color:#116D54; font-weight:700;">Total Sudah Dibayar</div><strong style="font-size:16px; color:#116D54;">' + rp(hist.totalPaid) + '</strong><div style="font-size:10.5px;">' + hist.paidMonths + ' bulan lunas</div></div>' +
                    '<div style="background:var(--ts-coral-soft); border:1px solid #F6BEB9; border-radius:12px; padding:10px;"><div style="font-size:11px; color:#B83227; font-weight:700;">Belum Dibayar</div><strong style="font-size:16px; color:#B83227;">' + rp(hist.totalUnpaid) + '</strong><div style="font-size:10.5px;">' + hist.unpaidMonths + ' bulan tunggakan</div></div>' +
                    '<div style="background:#FFF2E0; border:1px solid #F9CEA0; border-radius:12px; padding:10px;"><div style="font-size:11px; color:#C25E00; font-weight:700;">Total Diskon</div><strong style="font-size:16px; color:#C25E00;">' + rp(hist.totalDiscount) + '</strong><div style="font-size:10.5px;">Akumulasi potongan</div></div>' +
                '</div>' +

                '<div class="ts-table-wrap">' +
                    '<table class="ts-table">' +
                        '<thead><tr><th>Bulan</th><th>Tarif</th><th>Diskon</th><th>Total Bayar</th><th>Status</th><th>Diterima Oleh</th><th>Tgl Bayar</th></tr></thead>' +
                        '<tbody>' + rows + '</tbody>' +
                    '</table>' +
                '</div>';

            window.tsApp.openDynamicModal("💳 Riwayat Lengkap SPP — " + esc(st.nama), bodyHtml, 820);
        },

        // === BAYAR MULTI-BULAN SEKALIGUS (1 STRUK TRANSFER UNTUK BEBERAPA BULAN) ===
        openMultiMonthPayModal: function(studentId) {
            var hist = this.getStudentHistoryData(studentId);
            if (!hist) return;
            var unpaid = hist.items.filter(function(it) { return !it.isPaid; });
            if (unpaid.length === 0) {
                window.tsApp.toast("Semua bulan SPP siswa ini sudah lunas.", "success");
                return;
            }

            _multiPayDraftProof = { dataUrl: "", name: "", type: "" };
            var esc = window.tsApp.escapeHtml;
            var rp = window.tsApp.formatRupiah;
            var st = hist.student;

            var monthChecks = unpaid.map(function(it) {
                return '<label class="tutor-checkbox-pill" style="justify-content:space-between;">' +
                    '<span style="display:inline-flex; align-items:center; gap:7px;">' +
                        '<input type="checkbox" class="f-mp-month-chk" value="' + esc(it.monthKey) + '" data-net="' + it.netTotal + '" checked onchange="window.tsSpp.recalcMultiMonthTotal()">' +
                        '<b>' + esc(it.monthLabel) + '</b>' +
                    '</span>' +
                    '<span style="font-size:11.5px; color:var(--ts-teal); font-weight:800;">' + rp(it.netTotal) + '</span>' +
                '</label>';
            }).join("");

            var html =
                '<form onsubmit="window.tsSpp.saveMultiMonthPayment(event, \'' + esc(st.id) + '\')">' +
                    '<div style="background:var(--ts-cream); border:1px solid var(--ts-border); border-radius:12px; padding:10px 13px; margin-bottom:12px; font-size:12.5px;">' +
                        '<div><strong>👨‍🎓 ' + esc(st.nama) + '</strong> • Pilih bulan yang dibayar sekaligus (1 bukti transfer bisa dipakai untuk semua bulan tercentang).</div>' +
                    '</div>' +
                    '<div class="ts-form-group">' +
                        '<label class="ts-label">Pilih Bulan Tunggakan yang Dibayar *</label>' +
                        '<div class="tutor-checkbox-grid" style="grid-template-columns:1fr; max-height:175px; overflow-y:auto;">' + monthChecks + '</div>' +
                    '</div>' +
                    '<div id="f-mp-total-badge" class="ts-badge ts-badge-green" style="font-size:13px; margin-bottom:12px;">Total Bayar: ' + rp(hist.totalUnpaid) + ' (' + unpaid.length + ' bulan)</div>' +
                    '<div class="portal-form-grid">' +
                        '<div class="ts-form-group"><label class="ts-label">Tanggal Bayar *</label><input type="date" id="f-mp-date" class="ts-input" value="' + window.tsApp.getTodayISO() + '" required></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Metode Pembayaran *</label>' +
                            '<select id="f-mp-method" class="ts-select" onchange="window.tsSpp.toggleMultiMonthProofBox(this.value)">' +
                                '<option value="Cash">💵 Cash (Tunai)</option>' +
                                '<option value="QRIS">📱 QRIS</option>' +
                                '<option value="Transfer">🏦 Transfer (Wajib Bukti)</option>' +
                            '</select>' +
                        '</div>' +
                        '<div id="f-mp-proof-wrap" class="ts-form-group full-span" style="display:none;">' +
                            '<label class="ts-label">📤 Lampirkan Bukti Transfer (Pilih Kamera atau File) *</label>' +
                            '<div style="display:flex; gap:8px; margin-bottom:8px;">' +
                                '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="document.getElementById(\'f-mp-proof-cam\').click()">📸 Buka Kamera</button>' +
                                '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="document.getElementById(\'f-mp-proof-file\').click()">📤 Upload File</button>' +
                            '</div>' +
                            '<input type="file" id="f-mp-proof-cam" accept="image/*" capture="environment" style="display:none;" onchange="window.tsSpp.handleMultiMonthProof(this)">' +
                            '<input type="file" id="f-mp-proof-file" accept="image/*,application/pdf" style="display:none;" onchange="window.tsSpp.handleMultiMonthProof(this)">' +
                            '<div id="f-mp-proof-status" style="margin-top:5px; font-size:12px; font-weight:700; color:var(--ts-muted);">Belum ada file bukti transfer.</div>' +
                        '</div>' +
                        '<div class="ts-form-group full-span"><label class="ts-label">Catatan (Opsional)</label><input type="text" id="f-mp-note" class="ts-input" placeholder="Misal: Bayar rapel 2 bulan sekaligus"></div>' +
                    '</div>' +
                    '<div style="display:flex; justify-content:flex-end; gap:8px; margin-top:8px;">' +
                        '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsSpp.openStudentHistoryModal(\'' + esc(st.id) + '\')">← Kembali</button>' +
                        '<button type="submit" class="ts-btn ts-btn-success ts-btn-sm">✅ Lunasi Semua Bulan Terpilih</button>' +
                    '</div>' +
                '</form>';

            window.tsApp.openDynamicModal("💳 Bayar Multi-Bulan — " + esc(st.nama), html, 580);
        },

        toggleMultiMonthProofBox: function(val) {
            var wrap = document.getElementById("f-mp-proof-wrap");
            if (wrap) wrap.style.display = (val === "Transfer") ? "block" : "none";
        },

        handleMultiMonthProof: function(inputEl) {
            var file = inputEl && inputEl.files ? inputEl.files[0] : null;
            if (!file) return;
            var statusEl = document.getElementById("f-mp-proof-status");
            if (statusEl) statusEl.textContent = "⏳ Memproses file...";
            readAndCompressProofFile(file, function(res, errMsg) {
                if (errMsg || !res) {
                    if (statusEl) statusEl.textContent = "❌ " + (errMsg || "Gagal membaca file.");
                    window.tsApp.toast(errMsg || "Gagal membaca file.", "error");
                    return;
                }
                _multiPayDraftProof = res;
                if (statusEl) {
                    statusEl.style.color = "var(--ts-teal)";
                    statusEl.textContent = "✅ File bukti siap: " + res.name;
                }
            });
        },

        recalcMultiMonthTotal: function() {
            var chks = document.querySelectorAll(".f-mp-month-chk:checked");
            var sum = 0;
            chks.forEach(function(el) { sum += Number(el.getAttribute("data-net")) || 0; });
            var badge = document.getElementById("f-mp-total-badge");
            if (badge) badge.textContent = "Total Bayar: " + window.tsApp.formatRupiah(sum) + " (" + chks.length + " bulan)";
        },

        saveMultiMonthPayment: function(e, studentId) {
            e.preventDefault();
            var picked = Array.from(document.querySelectorAll(".f-mp-month-chk:checked")).map(function(el) { return el.value; });
            if (picked.length === 0) {
                window.tsApp.toast("Centang minimal 1 bulan untuk dibayar.", "error");
                return;
            }
            var methodVal = normalizePayMethod((document.getElementById("f-mp-method") || {}).value);
            if (methodVal === "Transfer" && !_multiPayDraftProof.dataUrl) {
                window.tsApp.toast("Metode Transfer wajib mengunggah bukti transfer terlebih dahulu!", "error");
                return;
            }

            var st = (window.tsDB.get("students") || []).find(function(x) { return x.id === studentId; });
            if (!st) return;

            var spp = window.tsDB.get("sppRecords") || {};
            var user = window.tsAuth.getUser();
            var receiverName = user ? user.nama : "Admin";
            var tgl = (document.getElementById("f-mp-date") || {}).value || window.tsApp.getTodayISO();
            var nowHM = getNowTimestamp().split(" ")[1] || "09:00";
            var noteVal = ((document.getElementById("f-mp-note") || {}).value || "").trim() || ("Bayar rapel " + picked.length + " bulan");
            var totalBatch = 0;

            picked.sort();
            picked.forEach(function(mk) {
                if (!spp[mk]) spp[mk] = {};
                var ex = spp[mk][studentId] || {};
                var base = (ex.paid && ex.baseAmount !== undefined) ? Number(ex.baseAmount) : getStudentTarif(st);
                var disc = ex.discount !== undefined ? Number(ex.discount) : 0;
                var net = Math.max(0, base - disc);
                totalBatch += net;
                var rcpt = ex.receiptNo || window.tsDB.generateReceiptNo(mk);

                spp[mk][studentId] = Object.assign({}, ex, {
                    paid: true,
                    receiptNo: rcpt,
                    paidAt: tgl + " " + nowHM,
                    baseAmount: base,
                    discount: disc,
                    amount: net,
                    method: methodVal,
                    proofFile: methodVal === "Transfer" ? _multiPayDraftProof.dataUrl : "",
                    proofName: methodVal === "Transfer" ? _multiPayDraftProof.name : "",
                    proofType: methodVal === "Transfer" ? _multiPayDraftProof.type : "",
                    receivedBy: receiverName,
                    receivedByUsername: user ? user.username : "admin",
                    by: receiverName,
                    note: noteVal
                });
            });

            window.tsDB.set("sppRecords", spp);
            window.tsDB.logAudit("Bayar SPP Multi-Bulan", st.nama + " melunasi " + picked.length + " bulan (" + picked.join(", ") + ") • " + window.tsApp.formatRupiah(totalBatch));
            window.tsApp.closeModal("modal-ts-dynamic");
            window.tsApp.toast("Berhasil melunasi " + picked.length + " bulan SPP (" + window.tsApp.formatRupiah(totalBatch) + ")!", "success");
            rerender();
            this.runAutoReceiptExportAndWa(studentId, picked[picked.length - 1]);
        },

        openEditPaymentModal: function(studentId) {
            var monthKey = ensureMonth();
            var spp = window.tsDB.get("sppRecords") || {};
            var rec = (spp[monthKey] && spp[monthKey][studentId]) ? spp[monthKey][studentId] : null;
            var st = (window.tsDB.get("students") || []).find(function(x) { return x.id === studentId; });
            if (!st) return;

            var esc = window.tsApp.escapeHtml;
            var fin = computeRowFinancial(st, rec);
            var paidDatePart = (rec && rec.paidAt) ? rec.paidAt.split(" ")[0] : window.tsApp.getTodayISO();
            var methodVal = fin.method;

            _modalDraftProof = { dataUrl: fin.proofFile || "", name: fin.proofName || "", type: fin.proofType || "" };

            var html =
                '<form onsubmit="window.tsSpp.savePaymentDetail(event, \'' + esc(studentId) + '\')">' +
                    '<div style="background:var(--ts-cream); padding:12px; border-radius:12px; border:1px solid var(--ts-border); margin-bottom:14px; font-size:13px;">' +
                        '<div>Siswa: <b>' + esc(st.nama) + '</b> • Periode: <b>' + esc(formatMonthLabel(monthKey)) + '</b></div>' +
                    '</div>' +
                    '<div class="portal-form-grid">' +
                        '<div class="ts-form-group"><label class="ts-label">Tarif SPP (Rp) *</label><input type="number" id="f-spp-base" class="ts-input" value="' + fin.baseTarif + '" min="0" required oninput="window.tsSpp.recalcModalNet()"></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Diskon Bulan Ini (Rp)</label><input type="number" id="f-spp-disc" class="ts-input" value="' + fin.discount + '" min="0" oninput="window.tsSpp.recalcModalNet()"></div>' +
                        '<div class="ts-form-group full-span" style="margin-top:-6px;"><div id="f-spp-net-preview" class="ts-badge ts-badge-green">Total Harus Dibayar: ' + window.tsApp.formatRupiah(fin.netTotal) + '</div></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Tanggal Bayar *</label><input type="date" id="f-spp-date" class="ts-input" value="' + esc(paidDatePart) + '" required></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Metode Pembayaran *</label>' +
                            '<select id="f-spp-method" class="ts-select" onchange="window.tsSpp.toggleModalProofField(this.value)">' +
                                '<option value="Cash"' + (methodVal === "Cash" ? " selected" : "") + '>💵 Cash (Tunai)</option>' +
                                '<option value="QRIS"' + (methodVal === "QRIS" ? " selected" : "") + '>📱 QRIS</option>' +
                                '<option value="Transfer"' + (methodVal === "Transfer" ? " selected" : "") + '>🏦 Transfer</option>' +
                            '</select>' +
                        '</div>' +
                        '<div id="f-spp-proof-wrap" class="ts-form-group full-span" style="display:' + (methodVal === "Transfer" ? "block" : "none") + ';">' +
                            '<label class="ts-label">📤 Lampirkan Bukti Transfer (Pilih Kamera atau File)</label>' +
                            '<div style="display:flex; gap:8px; margin-bottom:8px;">' +
                                '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="document.getElementById(\'f-spp-proof-cam\').click()">📸 Buka Kamera</button>' +
                                '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="document.getElementById(\'f-spp-proof-file\').click()">📤 Upload File</button>' +
                            '</div>' +
                            '<input type="file" id="f-spp-proof-cam" accept="image/*" capture="environment" style="display:none;" onchange="window.tsSpp.handleModalProofChange(this)">' +
                            '<input type="file" id="f-spp-proof-file" accept="image/*,application/pdf" style="display:none;" onchange="window.tsSpp.handleModalProofChange(this)">' +
                            '<div id="f-spp-proof-status" style="margin-top:6px; font-size:12px; color:var(--ts-teal); font-weight:700;">' +
                                (_modalDraftProof.dataUrl ? '✅ Bukti tersimpan: ' + esc(_modalDraftProof.name || "bukti_transfer") : 'Belum ada file bukti transfer.') +
                            '</div>' +
                        '</div>' +
                        '<div class="ts-form-group"><label class="ts-label">Uang Diterima (Rp — Opsional)</label><input type="number" id="f-spp-cash-rec" class="ts-input" min="0" value="' + (fin.cashReceived > 0 ? fin.cashReceived : '') + '" placeholder="Kosongkan jika uang pas" oninput="window.tsSpp.recalcModalNet()"></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Catatan (Opsional)</label><input type="text" id="f-spp-note" class="ts-input" value="' + esc(fin.note) + '" placeholder="Misal: Diskon kakak-adik / promo"></div>' +
                    '</div>' +
                    '<div style="display:flex; justify-content:flex-end; gap:8px; margin-top:10px;">' +
                        '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsApp.closeModal(\'modal-ts-dynamic\')">Batal</button>' +
                        '<button type="submit" class="ts-btn ts-btn-success ts-btn-sm">💾 Simpan &amp; Tandai Lunas</button>' +
                    '</div>' +
                '</form>';

            window.tsApp.openDynamicModal("💳 Detail Pembayaran & Diskon SPP", html, 580);
        },

        toggleModalProofField: function(methodVal) {
            var wrap = document.getElementById("f-spp-proof-wrap");
            if (wrap) wrap.style.display = (methodVal === "Transfer") ? "block" : "none";
        },

        handleModalProofChange: function(inputEl) {
            var file = inputEl && inputEl.files ? inputEl.files[0] : null;
            if (!file) return;
            var statusEl = document.getElementById("f-spp-proof-status");
            if (statusEl) statusEl.textContent = "⏳ Memproses file...";
            readAndCompressProofFile(file, function(res, errMsg) {
                if (errMsg || !res) {
                    if (statusEl) statusEl.textContent = "❌ " + (errMsg || "Gagal membaca file.");
                    window.tsApp.toast(errMsg || "Gagal membaca file.", "error");
                    return;
                }
                _modalDraftProof = res;
                if (statusEl) statusEl.textContent = "✅ File siap disimpan: " + res.name;
            });
        },

        recalcModalNet: function() {
            var base = parseInt(document.getElementById("f-spp-base").value, 10) || 0;
            var disc = parseInt(document.getElementById("f-spp-disc").value, 10) || 0;
            var net = Math.max(0, base - disc);
            var cashRec = parseInt((document.getElementById("f-spp-cash-rec") || {}).value, 10) || 0;
            var chgTxt = cashRec > 0 ? (" • Kembalian: " + window.tsApp.formatRupiah(Math.max(0, cashRec - net))) : "";
            var el = document.getElementById("f-spp-net-preview");
            if (el) el.textContent = "Total Harus Dibayar: " + window.tsApp.formatRupiah(net) + chgTxt;
        },

        savePaymentDetail: function(e, studentId) {
            e.preventDefault();
            var monthKey = ensureMonth();
            var spp = window.tsDB.get("sppRecords") || {};
            if (!spp[monthKey]) spp[monthKey] = {};
            var user = window.tsAuth.getUser();
            var receiverName = user ? user.nama : "Admin";

            var base = Math.max(0, parseInt(document.getElementById("f-spp-base").value, 10) || 0);
            var disc = Math.max(0, Math.min(base, parseInt(document.getElementById("f-spp-disc").value, 10) || 0));
            var net = Math.max(0, base - disc);
            var cashRecRaw = parseInt((document.getElementById("f-spp-cash-rec") || {}).value, 10) || 0;
            var cashRec = cashRecRaw > 0 ? cashRecRaw : net;
            var changeAmt = Math.max(0, cashRec - net);
            var tgl = document.getElementById("f-spp-date").value || window.tsApp.getTodayISO();
            var nowHM = getNowTimestamp().split(" ")[1] || "09:00";
            var methodVal = normalizePayMethod(document.getElementById("f-spp-method").value);
            if (methodVal === "Transfer" && !_modalDraftProof.dataUrl) {
                window.tsApp.toast("Metode Transfer wajib melampirkan file bukti transfer (foto/PDF) terlebih dahulu!", "error");
                return;
            }

            var oldRec = spp[monthKey][studentId] || {};
            var receiptCode = oldRec.receiptNo || window.tsDB.generateReceiptNo(monthKey);

            spp[monthKey][studentId] = {
                paid: true,
                receiptNo: receiptCode,
                paidAt: tgl + " " + nowHM,
                baseAmount: base,
                discount: disc,
                amount: net,
                cashReceived: cashRec,
                changeAmount: changeAmt,
                method: methodVal,
                proofFile: methodVal === "Transfer" ? (_modalDraftProof.dataUrl || "") : "",
                proofName: methodVal === "Transfer" ? (_modalDraftProof.name || "") : "",
                proofType: methodVal === "Transfer" ? (_modalDraftProof.type || "") : "",
                receivedBy: receiverName,
                receivedByUsername: user ? user.username : "admin",
                by: receiverName,
                note: document.getElementById("f-spp-note").value.trim()
            };

            window.tsDB.set("sppRecords", spp);
            window.tsApp.closeModal("modal-ts-dynamic");
            window.tsApp.toast("Pembayaran SPP (" + methodVal + ") disimpan • Diterima oleh " + receiverName, "success");
            rerender();
            this.runAutoReceiptExportAndWa(studentId, monthKey);
        },

        // =================================================================
        // AUTOMASI: EKSPOR PDF KUITANSI + RIWAYAT SPP & KIRIM KE WA ORTU
        // =================================================================
        buildReceiptPdfSheetHtml: function(studentId, monthKey) {
            var hist = this.getStudentHistoryData(studentId, monthKey);
            if (!hist) return null;

            var st = hist.student;
            var prog = (window.tsDB.get("programs") || []).find(function(p) { return p.id === st.programId; });
            var curItem = hist.items.find(function(it) { return it.monthKey === monthKey; }) || hist.items[hist.items.length - 1];
            var esc = window.tsApp.escapeHtml;
            var rp = window.tsApp.formatRupiah;

            var kopHtml = (window.tsPdf && typeof window.tsPdf.buildPdfKop === "function") 
                ? window.tsPdf.buildPdfKop("KUITANSI SPP (LUNAS)") 
                : '<h2>TRIKA SENTIA</h2>';

            var rowsHtml = hist.items.map(function(it, idx) {
                return '<tr style="' + (!it.isPaid ? "background:#FFF8F7;" : "") + '">' +
                    '<td style="text-align:center;">' + (idx + 1) + '</td>' +
                    '<td><b>' + esc(it.monthLabel) + '</b></td>' +
                    '<td style="text-align:right;">' + rp(it.baseTarif) + '</td>' +
                    '<td style="text-align:right; color:#C25E00;">' + (it.discount > 0 ? "-" + rp(it.discount) : "-") + '</td>' +
                    '<td style="text-align:right; font-weight:800;">' + rp(it.netTotal) + '</td>' +
                    '<td style="text-align:center; font-weight:800; color:' + (it.isPaid ? "#1D9A78" : "#EA5B4F") + ';">' + (it.isPaid ? "LUNAS" : "BELUM") + '</td>' +
                    '<td>' + (it.isPaid ? esc(it.receivedBy) + ' <br><span style="font-size:9.5px; font-weight:normal;">' + esc(it.paidAt.split(" ")[0]) + '</span>' : '-') + '</td>' +
                '</tr>';
            }).join("");

            var sheetHtml =
                '<div class="pdf-sheet">' +
                    kopHtml +
                    '<div style="text-align:center; margin-bottom:14px;">' +
                        '<h2 style="margin:0; font-size:18px; color:#5C371C;">BUKTI PEMBAYARAN SPP (LUNAS)</h2>' +
                        '<div style="font-size:12px; color:#6E5A4B; font-weight:700;">No. Kuitansi: ' + esc(curItem.receiptNo || "-") + '</div>' +
                    '</div>' +
                    
                    '<table class="pdf-table" style="margin-bottom:14px;">' +
                        '<tr><th style="width:18%;">Nama Siswa</th><td style="width:32%;"><b>' + esc(st.nama) + '</b></td><th style="width:18%;">Periode Bayar</th><td><b>' + esc(curItem.monthLabel) + '</b></td></tr>' +
                        '<tr><th>Program / Kelas</th><td>' + esc(prog ? prog.nama : "-") + ' (' + esc(st.jenisKelas || "Reguler") + ')</td><th>Diterima Oleh</th><td>' + esc(curItem.receivedBy) + ' (' + esc(curItem.paidAt) + ')</td></tr>' +
                        '<tr><th>Orang Tua / WA</th><td colspan="3">' + esc(st.ortuNama) + ' (' + esc(st.ortuWa) + ')</td></tr>' +
                    '</table>' +

                    '<div style="display:grid; grid-template-columns:1fr 1fr; gap:12px; margin-bottom:24px;">' +
                        '<div style="background:#FFFBF6; border:1px solid #EADBC8; border-radius:10px; padding:12px; text-align:center;">' +
                            '<div style="font-size:12px; font-weight:bold; color:var(--ts-brown);">Rincian Nominal SPP ' + esc(curItem.monthLabel) + '</div>' +
                            '<div style="display:flex; justify-content:space-between; margin-top:8px; font-size:13px;"><span>Tarif SPP:</span> <span>' + rp(curItem.baseTarif) + '</span></div>' +
                            '<div style="display:flex; justify-content:space-between; margin-top:4px; font-size:13px; color:#C25E00;"><span>Diskon:</span> <span>' + (curItem.discount > 0 ? "-" + rp(curItem.discount) : "Rp0") + '</span></div>' +
                            '<hr style="border:0; border-top:1px dashed #EADBC8; margin:8px 0;">' +
                            '<div style="display:flex; justify-content:space-between; font-weight:bold; font-size:15px; color:#116D54;"><span>Total Bayar (' + esc(curItem.method) + '):</span> <span>' + rp(curItem.netTotal) + '</span></div>' +
                            (curItem.cashReceived > 0 ? '<div style="display:flex; justify-content:space-between; margin-top:4px; font-size:12px; color:#5C371C;"><span>Uang Diterima:</span> <span>' + rp(curItem.cashReceived) + '</span></div>' : '') +
                            (curItem.cashReceived > 0 ? '<div style="display:flex; justify-content:space-between; margin-top:2px; font-size:12.5px; font-weight:800; color:#C25E00;"><span>Kembalian:</span> <span>' + rp(curItem.changeAmount) + '</span></div>' : '') +
                        '</div>' +
                        '<div style="display:grid; grid-template-columns:1fr; gap:6px;">' +
                            '<div style="background:#E6F7F1; border:1px solid #A7E3D1; border-radius:10px; padding:10px; text-align:center;">' +
                                '<div style="font-size:11px; color:#116D54;">Total Telah Dibayar (' + hist.paidMonths + ' bln)</div>' +
                                '<strong style="font-size:15px; color:#116D54;">' + rp(hist.totalPaid) + '</strong>' +
                            '</div>' +
                            '<div style="background:#FDECEB; border:1px solid #F6BEB9; border-radius:10px; padding:10px; text-align:center;">' +
                                '<div style="font-size:11px; color:#B83227;">Tunggakan / Belum Dibayar (' + hist.unpaidMonths + ' bln)</div>' +
                                '<strong style="font-size:15px; color:#B83227;">' + rp(hist.totalUnpaid) + '</strong>' +
                            '</div>' +
                        '</div>' +
                    '</div>' +

                    '<div style="color:var(--ts-brown); font-weight:bold; font-size:12px; margin-bottom:6px;">RIWAYAT PEMBAYARAN SPP SISWA</div>' +
                    '<table class="pdf-table" style="font-size:11px;">' +
                        '<thead><tr><th style="width:30px; text-align:center;">No</th><th>Periode</th><th style="text-align:right;">Tarif</th><th style="text-align:right;">Diskon</th><th style="text-align:right;">Total</th><th style="text-align:center;">Status</th><th>Diterima / Tgl</th></tr></thead>' +
                        '<tbody>' + rowsHtml + '</tbody>' +
                    '</table>' +
                    '<div style="font-size:11px; color:#6E5A4B; margin-top:8px; font-style:italic;">Kuitansi digital ini diterbitkan otomatis oleh sistem Trika Sentia Learning Centre dan sah tanpa tanda tangan basah.</div>' +
                '</div>';
            return { html: sheetHtml, fileName: "Kuitansi_SPP_" + st.nama.replace(/[^a-zA-Z0-9]+/g, "_") + "_" + monthKey, hist: hist, fin: curItem, st: st, prog: prog };
        },

        runAutoReceiptExportAndWa: function(studentId, monthKey) {
            var built = this.buildReceiptPdfSheetHtml(studentId, monthKey);
            if (!built) return;

            var st = built.st;
            var fin = built.fin;
            var prog = built.prog;
            var hist = built.hist;
            var rp = window.tsApp.formatRupiah;

            var waText =
                "Halo " + (st.ortuNama || "Bapak/Ibu") + ",\n" +
                "Terima kasih! Pembayaran SPP *Trika Sentia Learning Centre* telah kami terima dengan status *LUNAS*:\n\n" +
                (fin.receiptNo && fin.receiptNo !== "-" ? "• No. Kuitansi: *" + fin.receiptNo + "*\n" : "") +
                "• Nama Siswa: *" + st.nama + "*\n" +
                "• Program: " + (prog ? prog.nama : "-") + " (" + (st.jenisKelas || "Reguler") + ")\n" +
                "• Periode: *" + formatMonthLabel(monthKey) + "*\n" +
                "• Tarif SPP: " + rp(fin.baseTarif) + "\n" +
                (fin.discount > 0 ? "• Diskon: -" + rp(fin.discount) + "\n" : "") +
                "• *Total Dibayar: " + rp(fin.netTotal) + "*\n" +
                "• Diterima Oleh: " + fin.receivedBy + " (" + fin.paidAt + ")\n" +
                (hist && hist.unpaidMonths > 0 ? "\n_Info: Masih terdapat " + hist.unpaidMonths + " bulan SPP lain yang belum tercatat lunas (rincian lengkap terlampir di Kuitansi PDF)._\n" : "\n_Seluruh riwayat SPP sampai bulan ini tercatat LUNAS._\n") +
                "\nTerima kasih atas kepercayaannya!";

            var waBtn = '<button type="button" class="ts-btn ts-btn-success ts-btn-sm" onclick="window.tsApp.openWhatsApp(\'' + window.tsApp.escapeHtml(st.ortuWa) + '\', decodeURIComponent(\'' + encodeURIComponent(waText) + '\'))">💬 Kirim WA Ortu</button>';
            
            if (window.tsPdf && typeof window.tsPdf.openPrintPreviewModal === "function") {
                window.tsPdf.openPrintPreviewModal("🧾 Kuitansi SPP Lunas", built.html, built.fileName, waBtn);
            } else {
                window.tsApp.toast("Modul PDF belum dimuat.", "error");
            }
        },

        sendReminderWa: function(studentId) {
            var monthKey = ensureMonth();
            var st = (window.tsDB.get("students") || []).find(function(x) { return x.id === studentId; });
            if (!st) return;
            var prog = (window.tsDB.get("programs") || []).find(function(p) { return p.id === st.programId; });
            var rec = ((window.tsDB.get("sppRecords") || {})[monthKey] || {})[studentId];
            var fin = computeRowFinancial(st, rec);
            var cfg = window.tsDB.get("config") || {};
            var bimbelName = cfg.brandName || "Trika Sentia Learning Centre";
            var tpls = cfg.waTemplates || {};

            var sppTpl = tpls.sppReminder || "Halo [Ortu],\nKami dari *[Bimbel]* mengingatkan dengan hormat terkait pembayaran SPP periode *[Periode]*:\n• Nama Siswa: [Siswa]\n• Program: [Program]\n• *Total yang Harus Dibayar: [TotalTagihan]*\n\nApabila sudah melakukan pembayaran, mohon kirimkan bukti transfer agar dapat kami centang di sistem. Terima kasih.";
            var msg = sppTpl
                .replace(/\[Ortu\]/g, st.ortuNama)
                .replace(/\[Bimbel\]/g, bimbelName)
                .replace(/\[Periode\]/g, formatMonthLabel(monthKey))
                .replace(/\[Siswa\]/g, st.nama)
                .replace(/\[Program\]/g, (prog ? prog.nama : "-"))
                .replace(/\[TotalTagihan\]/g, window.tsApp.formatRupiah(fin.netTotal));

            window.tsApp.openWhatsApp(st.ortuWa, msg);
        },

        openExcelPreviewModal: function(titleText, sheetLabel, headers, rows, footerCells, fileBaseName) {
            var esc = window.tsApp.escapeHtml;

            // Susun CSV siap unduh
            var csvLines = [];
            csvLines.push(headers.map(function(h) { return '"' + String(h).replace(/"/g, '""') + '"'; }).join(","));
            rows.forEach(function(r) {
                csvLines.push(r.map(function(c) {
                    var val = (c && typeof c === "object") ? c.raw : c;
                    if (typeof val === "number") return String(val);
                    return '"' + String(val === undefined || val === null ? "" : val).replace(/"/g, '""') + '"';
                }).join(","));
            });
            if (Array.isArray(footerCells) && footerCells.length > 0) {
                csvLines.push(footerCells.map(function(c) {
                    var val = (c && typeof c === "object") ? c.raw : c;
                    if (typeof val === "number") return String(val);
                    return '"' + String(val === undefined || val === null ? "" : val).replace(/"/g, '""') + '"';
                }).join(","));
            }

            // Susun tampilan grid bergaya Excel (Kolom A, B, C... & Baris 1, 2, 3...)
            var colLettersHtml = '<th style="background:#1D6F42; color:#fff; width:36px; text-align:center; border:1px solid #155331;"></th>';
            headers.forEach(function(_, i) {
                colLettersHtml += '<th style="background:#E6F2EB; color:#1D6F42; text-align:center; font-size:11px; padding:4px 8px; border:1px solid #C6DFD0;">' + String.fromCharCode(65 + i) + '</th>';
            });

            var headRowHtml = '<th style="background:#E6F2EB; color:#1D6F42; text-align:center; font-size:11px; border:1px solid #C6DFD0;">1</th>';
            var plainHeadHtml = "";
            headers.forEach(function(h) {
                headRowHtml += '<th style="background:#217346; color:#ffffff; padding:8px 10px; font-size:12px; border:1px solid #155331; white-space:nowrap;">' + esc(h) + '</th>';
                plainHeadHtml += '<th>' + esc(h) + '</th>';
            });

            var bodyPreviewHtml = "";
            var plainBodyHtml = "";
            rows.forEach(function(r, rIdx) {
                bodyPreviewHtml += '<tr><td style="background:#E6F2EB; color:#1D6F42; text-align:center; font-size:11px; font-weight:700; border:1px solid #C6DFD0;">' + (rIdx + 2) + '</td>';
                plainBodyHtml += '<tr>';
                r.forEach(function(cell) {
                    var disp = (cell && typeof cell === "object") ? cell.display : cell;
                    var raw = (cell && typeof cell === "object") ? cell.raw : cell;
                    var align = (cell && typeof cell === "object" && cell.align) ? cell.align : (typeof raw === "number" ? "right" : "left");
                    var extraStyle = (cell && typeof cell === "object" && cell.style) ? cell.style : "";
                    bodyPreviewHtml += '<td style="padding:7px 10px; font-size:12px; border:1px solid #D9E2DC; text-align:' + align + '; white-space:nowrap; ' + extraStyle + '">' + esc(disp) + '</td>';
                    plainBodyHtml += '<td style="text-align:' + align + ';">' + esc(disp) + '</td>';
                });
                bodyPreviewHtml += '</tr>';
                plainBodyHtml += '</tr>';
            });

            var footerPreviewHtml = "";
            var plainFooterHtml = "";
            if (Array.isArray(footerCells) && footerCells.length > 0) {
                footerPreviewHtml += '<tr style="background:#FFF4E5; font-weight:800;"><td style="background:#E6F2EB; color:#1D6F42; text-align:center; font-size:11px; border:1px solid #C6DFD0;">' + (rows.length + 2) + '</td>';
                plainFooterHtml += '<tr style="font-weight:bold; background:#FFF2E2;">';
                footerCells.forEach(function(cell) {
                    var disp = (cell && typeof cell === "object") ? cell.display : cell;
                    var align = (cell && typeof cell === "object" && cell.align) ? cell.align : "left";
                    footerPreviewHtml += '<td style="padding:8px 10px; font-size:12px; border:1px solid #D9C8B6; text-align:' + align + '; white-space:nowrap; color:#5C371C;">' + esc(disp) + '</td>';
                    plainFooterHtml += '<td style="text-align:' + align + ';">' + esc(disp) + '</td>';
                });
                footerPreviewHtml += '</tr>';
                plainFooterHtml += '</tr>';
            }

            var xlsDoc = '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">' +
                '<head><meta charset="utf-8"><style>table{border-collapse:collapse;font-family:Calibri,Arial,sans-serif;font-size:11pt;}th,td{border:1px solid #999;padding:6px 8px;}th{background:#217346;color:#fff;font-weight:bold;}</style></head>' +
                '<body><h3>' + esc(titleText) + ' — ' + esc(sheetLabel) + '</h3><table><thead><tr>' + plainHeadHtml + '</tr></thead><tbody>' + plainBodyHtml + plainFooterHtml + '</tbody></table></body></html>';

            _pendingExcelExport = {
                fileBaseName: fileBaseName || "Export_TrikaSentia",
                csvContent: "\uFEFF" + csvLines.join("\n"),
                xlsContent: xlsDoc
            };

            var modalBody =
                '<div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; background:#E6F2EB; border:1px solid #A8D5BA; padding:10px 14px; border-radius:12px; margin-bottom:12px;">' +
                    '<div style="font-size:12.5px; color:#155331;"><strong>📗 Preview Excel: ' + esc(sheetLabel) + '</strong> • ' + rows.length + ' baris data siap diunduh.</div>' +
                    '<div style="display:flex; gap:8px; flex-wrap:wrap;">' +
                        '<button type="button" class="ts-btn ts-btn-success ts-btn-sm" onclick="window.tsSpp.downloadPendingSpreadsheet(\'csv\')">📥 Download CSV (.csv)</button>' +
                        '<button type="button" class="ts-btn ts-btn-brown ts-btn-sm" onclick="window.tsSpp.downloadPendingSpreadsheet(\'xls\')">📗 Download Excel (.xls)</button>' +
                        '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsApp.closeModal(\'modal-ts-dynamic\')">Tutup</button>' +
                    '</div>' +
                '</div>' +
                '<div style="overflow:auto; max-height:60vh; border:1.5px solid #217346; border-radius:10px; background:#ffffff;">' +
                    '<table style="width:100%; border-collapse:collapse; font-family:\'Plus Jakarta Sans\', Arial, sans-serif;">' +
                        '<thead><tr>' + colLettersHtml + '</tr><tr>' + headRowHtml + '</tr></thead>' +
                        '<tbody>' + (bodyPreviewHtml || '<tr><td colspan="' + (headers.length + 1) + '" class="ts-text-center" style="padding:20px;">Belum ada baris data.</td></tr>') + footerPreviewHtml + '</tbody>' +
                    '</table>' +
                '</div>';

            window.tsApp.openDynamicModal("📊 Preview Spreadsheet — " + esc(titleText), modalBody, 960);
        },

        downloadPendingSpreadsheet: function(ext) {
            if (!_pendingExcelExport) return;
            var isXls = ext === "xls";
            var content = isXls ? _pendingExcelExport.xlsContent : _pendingExcelExport.csvContent;
            var mime = isXls ? "application/vnd.ms-excel;charset=utf-8;" : "text/csv;charset=utf-8;";
            var blob = new Blob([content], { type: mime });
            var url = URL.createObjectURL(blob);
            var link = document.createElement("a");
            link.href = url;
            link.download = _pendingExcelExport.fileBaseName + "." + (isXls ? "xls" : "csv");
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            setTimeout(function() { URL.revokeObjectURL(url); }, 1500);
            window.tsApp.toast("File " + (isXls ? "Excel (.xls)" : "CSV (.csv)") + " berhasil diunduh!", "success");
        },

        exportCsvSpreadsheet: function() {
            if (!window.tsAuth.canPrintSppReport()) {
                window.tsApp.toast("Akun Full Timer tidak memiliki izin ekspor/cetak laporan SPP.", "error");
                return;
            }
            var monthKey = ensureMonth();
            var rp = window.tsApp.formatRupiah;
            var students = (window.tsDB.get("students") || []).filter(function(s) { return s.status === "Aktif" && !s.isBimbelKhusus; });
            var progsMap = {};
            (window.tsDB.get("programs") || []).forEach(function(p) { progsMap[p.id] = p; });
            var monthData = (window.tsDB.get("sppRecords") || {})[monthKey] || {};

            var headers = ["No", "Periode", "Nama Siswa", "Program", "Tarif SPP", "Diskon", "Total Bayar", "Status", "Diterima Oleh", "Tanggal Bayar", "Metode"];
            var totalTarif = 0, totalDiskon = 0, totalMasuk = 0;

            var rows = students.map(function(s, idx) {
                var fin = computeRowFinancial(s, monthData[s.id]);
                totalTarif += fin.baseTarif;
                totalDiskon += fin.discount;
                if (fin.isPaid) totalMasuk += fin.netTotal;
                return [
                    { raw: idx + 1, display: idx + 1, align: "center" },
                    formatMonthLabel(monthKey),
                    s.nama,
                    progsMap[s.programId] ? progsMap[s.programId].nama : "-",
                    { raw: fin.baseTarif, display: rp(fin.baseTarif), align: "right" },
                    { raw: fin.discount, display: fin.discount > 0 ? "-" + rp(fin.discount) : "-", align: "right", style: "color:#C25E00;" },
                    { raw: fin.netTotal, display: rp(fin.netTotal), align: "right", style: "font-weight:800;" },
                    { raw: fin.isPaid ? "LUNAS" : "BELUM BAYAR", display: fin.isPaid ? "LUNAS" : "BELUM BAYAR", align: "center", style: fin.isPaid ? "color:#116D54; font-weight:800;" : "color:#B83227; font-weight:800;" },
                    fin.receivedBy,
                    fin.paidAt,
                    fin.method
                ];
            });

            var footer = ["", "", "", "TOTAL", { raw: totalTarif, display: rp(totalTarif), align: "right" }, { raw: totalDiskon, display: rp(totalDiskon), align: "right" }, { raw: totalMasuk, display: "MASUK: " + rp(totalMasuk), align: "right" }, "", "", "", ""];
            this.openExcelPreviewModal("Rekap Pembayaran SPP", formatMonthLabel(monthKey), headers, rows, footer, "Rekap_SPP_TrikaSentia_" + monthKey);
        },

        triggerPdfPerAnak: function(studentId) {
            if (!window.tsAuth.canPrintSppReport()) {
                window.tsApp.toast("Akun Full Timer tidak memiliki izin cetak laporan SPP.", "error");
                return;
            }
            if (window.tsPdf && typeof window.tsPdf.printLaporanSppPerAnak === "function") {
                window.tsPdf.printLaporanSppPerAnak(studentId, ensureMonth());
            } else {
                window.tsApp.toast("Cetak PDF Per Anak akan aktif setelah update modul-pdf-rapor.js di kiriman berikutnya.", "");
            }
        },

        triggerPdfLaporan: function() {
            if (!window.tsAuth.canPrintSppReport()) {
                window.tsApp.toast("Akun Full Timer tidak memiliki izin cetak laporan SPP.", "error");
                return;
            }
            if (window.tsPdf && typeof window.tsPdf.printLaporanSpp === "function") {
                window.tsPdf.printLaporanSpp(ensureMonth());
            }
        },

        // =================================================================
        // BUKU BESAR MANAGER: PENGELUARAN, PEMASUKAN LAIN, TUTUP BUKU & CSV
        // =================================================================
        setSubTab: function(tabName) {
            _subTab = tabName;
            rerender();
        },

        setLedgerFilterType: function(typeVal) {
            _ledgerFilterType = typeVal || "ALL";
            rerender();
        },

        getMonthLedgerData: function(monthKeyOpt) {
            var mk = monthKeyOpt || ensureMonth();
            var students = window.tsDB.get("students") || [];
            var stMap = {};
            students.forEach(function(s) { stMap[s.id] = s; });

            var entries = [];
            var totalSpp = 0;
            var totalOtherIn = 0;
            var totalExpense = 0;

            // 1A. Pemasukan dari SPP Reguler yang sudah dicentang LUNAS
            var monthSpp = (window.tsDB.get("sppRecords") || {})[mk] || {};
            Object.keys(monthSpp).forEach(function(sid) {
                var rec = monthSpp[sid];
                if (!rec || !rec.paid) return;
                var st = stMap[sid];
                var amt = Number(rec.amount) || 0;
                totalSpp += amt;
                entries.push({
                    id: "spp_" + mk + "_" + sid,
                    date: (rec.paidAt || (mk + "-01")).split(" ")[0],
                    sortTime: rec.paidAt || (mk + "-01 00:00"),
                    type: "IN",
                    source: "SPP",
                    kategori: "SPP Reguler",
                    keterangan: "SPP " + (st ? st.nama : sid) + (rec.discount > 0 ? " (Diskon " + window.tsApp.formatRupiah(rec.discount) + ")" : ""),
                    amount: amt,
                    by: rec.receivedBy || rec.by || "Admin",
                    deletable: false
                });
            });

            // 1B. Pemasukan dari SPP Khusus (Per Paket 12x Pertemuan) berdasarkan bulan tanggal bayar
            var sppKhususAll = window.tsDB.get("sppKhususRecords") || {};
            Object.keys(sppKhususAll).forEach(function(sid) {
                var pkgMap = sppKhususAll[sid] || {};
                var st = stMap[sid];
                Object.keys(pkgMap).forEach(function(pkgKey) {
                    var rec = pkgMap[pkgKey];
                    if (!rec || !rec.paid) return;
                    var paidDate = String(rec.paidAt || "").split(" ")[0];
                    if (paidDate.slice(0, 7) !== mk) return;
                    var amt = Number(rec.amount) || 0;
                    totalSpp += amt;
                    var pkgLabel = rec.periodLabel ? (" (" + rec.periodLabel + ")") : "";
                    entries.push({
                        id: "sppk_" + sid + "_" + pkgKey,
                        date: paidDate || (mk + "-01"),
                        sortTime: rec.paidAt || (mk + "-01 00:00"),
                        type: "IN",
                        source: "SPP",
                        kategori: "SPP Khusus (12x)",
                        keterangan: "SPP Khusus " + (st ? st.nama : sid) + " • Paket " + (rec.pkgNum || pkgKey.replace("pkg_", "")) + pkgLabel,
                        amount: amt,
                        by: rec.receivedBy || rec.by || "Admin",
                        deletable: false
                    });
                });
            });

            // 2. Pemasukan Lain-lain (Buku, Modul, Pendaftaran, dll.)
            (window.tsDB.get("otherIncomes") || []).forEach(function(inc) {
                var incMk = inc.monthKey || String(inc.date || "").slice(0, 7);
                if (incMk !== mk) return;
                var amt = Number(inc.amount) || 0;
                totalOtherIn += amt;
                entries.push({
                    id: inc.id,
                    date: inc.date || (mk + "-01"),
                    sortTime: (inc.date || (mk + "-01")) + " 12:00",
                    type: "IN",
                    source: "OTHER_IN",
                    kategori: inc.kategori || "Pemasukan Lain",
                    keterangan: inc.keterangan || "-",
                    amount: amt,
                    by: inc.by || "Manager",
                    deletable: true
                });
            });

            // 3. Pengeluaran Operasional
            (window.tsDB.get("expenses") || []).forEach(function(exp) {
                var expMk = exp.monthKey || String(exp.date || "").slice(0, 7);
                if (expMk !== mk) return;
                var amt = Number(exp.amount) || 0;
                totalExpense += amt;
                entries.push({
                    id: exp.id,
                    date: exp.date || (mk + "-01"),
                    sortTime: (exp.date || (mk + "-01")) + " 18:00",
                    type: "OUT",
                    source: "EXPENSE",
                    kategori: exp.kategori || "Operasional",
                    keterangan: exp.keterangan || "-",
                    amount: amt,
                    by: exp.by || "Manager",
                    deletable: true
                });
            });

            // Urutkan kronologis agar saldo berjalan buku besar akurat
            entries.sort(function(a, b) {
                return String(a.sortTime).localeCompare(String(b.sortTime));
            });

            var runningBalance = 0;
            entries.forEach(function(e) {
                runningBalance += (e.type === "IN" ? e.amount : -e.amount);
                e.saldoBerjalan = runningBalance;
            });

            var totalIncome = totalSpp + totalOtherIn;
            var closings = window.tsDB.get("monthlyClosings") || {};
            return {
                monthKey: mk,
                entries: entries,
                totalSpp: totalSpp,
                totalOtherIn: totalOtherIn,
                totalIncome: totalIncome,
                totalExpense: totalExpense,
                netIncome: totalIncome - totalExpense,
                closingRecord: closings[mk] || null
            };
        },

        openFormKasTransaksi: function(trxType) {
            if (!window.tsAuth.hasRole("manager")) return;
            var mk = ensureMonth();
            var closings = window.tsDB.get("monthlyClosings") || {};
            if (closings[mk]) {
                window.tsApp.toast("Bulan " + formatMonthLabel(mk) + " sudah Tutup Buku. Buka kunci tutup buku dulu jika ingin menambah transaksi.", "error");
                return;
            }

            var isExp = trxType === "OUT";
            var defaultDate = (window.tsApp.getTodayISO().slice(0, 7) === mk) ? window.tsApp.getTodayISO() : (mk + "-01");
            var katOpts = isExp
                ? '<option value="Honor Tutor">👩‍🏫 Honor / Gaji Tutor</option>' +
                  '<option value="Gaji Staf">💼 Gaji Admin &amp; Full Timer</option>' +
                  '<option value="Listrik & Wi-Fi">⚡ Listrik, Air &amp; Wi-Fi Trika</option>' +
                  '<option value="Sewa & Perawatan">🏠 Sewa Tempat &amp; Perawatan AC</option>' +
                  '<option value="ATK & Modul">📚 Cetak Modul, Worksheet &amp; ATK</option>' +
                  '<option value="Operasional Lain">🧾 Pengeluaran Operasional Lainnya</option>'
                : '<option value="Biaya Pendaftaran">📝 Biaya Pendaftaran Siswa</option>' +
                  '<option value="Modul & Buku">📘 Penjualan Modul / Buku</option>' +
                  '<option value="Pemasukan Lain">💰 Pemasukan Lainnya</option>';

            var html =
                '<form onsubmit="window.tsSpp.saveKasTransaksi(event, \'' + trxType + '\')">' +
                    '<div class="portal-form-grid">' +
                        '<div class="ts-form-group"><label class="ts-label">Tanggal Transaksi *</label><input type="date" id="f-kas-tgl" class="ts-input" value="' + defaultDate + '" required></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Kategori *</label><select id="f-kas-kat" class="ts-select" required>' + katOpts + '</select></div>' +
                        '<div class="ts-form-group full-span"><label class="ts-label">Nominal (Rp) *</label><input type="number" id="f-kas-amt" class="ts-input" min="1000" step="1000" required placeholder="Contoh: 150000"></div>' +
                        '<div class="ts-form-group full-span"><label class="ts-label">Keterangan Detail *</label><input type="text" id="f-kas-ket" class="ts-input" required placeholder="' + (isExp ? 'Contoh: Pembayaran token listrik bulan ini' : 'Contoh: Pembelian paket buku 3 siswa') + '"></div>' +
                    '</div>' +
                    '<div style="display:flex; justify-content:flex-end; gap:8px; margin-top:10px;">' +
                        '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsApp.closeModal(\'modal-ts-dynamic\')">Batal</button>' +
                        '<button type="submit" class="ts-btn ' + (isExp ? "ts-btn-danger" : "ts-btn-success") + ' ts-btn-sm">💾 Simpan ' + (isExp ? "Pengeluaran" : "Pemasukan") + '</button>' +
                    '</div>' +
                '</form>';

            window.tsApp.openDynamicModal(isExp ? "➖ Catat Pengeluaran Baru" : "➕ Catat Pemasukan Lain", html, 540);
        },

        saveKasTransaksi: function(e, trxType) {
            e.preventDefault();
            if (!window.tsAuth.hasRole("manager")) return;
            var tgl = document.getElementById("f-kas-tgl").value || window.tsApp.getTodayISO();
            var mk = tgl.slice(0, 7);
            var amt = Math.max(0, parseInt(document.getElementById("f-kas-amt").value, 10) || 0);
            if (amt <= 0) { window.tsApp.toast("Nominal harus lebih dari 0.", "error"); return; }

            var me = window.tsAuth.getUser();
            var rec = {
                id: (trxType === "OUT" ? "exp_" : "inc_") + Date.now(),
                date: tgl,
                monthKey: mk,
                kategori: document.getElementById("f-kas-kat").value,
                keterangan: document.getElementById("f-kas-ket").value.trim(),
                amount: amt,
                by: me ? me.nama : "Manager"
            };

            if (trxType === "OUT") {
                var exps = window.tsDB.get("expenses") || [];
                exps.unshift(rec);
                window.tsDB.set("expenses", exps);
                window.tsApp.toast("Pengeluaran " + window.tsApp.formatRupiah(amt) + " dicatat ke Buku Besar.", "success");
            } else {
                var incs = window.tsDB.get("otherIncomes") || [];
                incs.unshift(rec);
                window.tsDB.set("otherIncomes", incs);
                window.tsApp.toast("Pemasukan " + window.tsApp.formatRupiah(amt) + " dicatat ke Buku Besar.", "success");
            }

            _selectedMonth = mk;
            window.tsApp.closeModal("modal-ts-dynamic");
            rerender();
        },

        deleteKasTransaksi: function(sourceType, itemId) {
            if (!window.tsAuth.hasRole("manager")) return;
            var mk = ensureMonth();
            if ((window.tsDB.get("monthlyClosings") || {})[mk]) {
                window.tsApp.toast("Bulan ini sudah Tutup Buku. Buka kunci dulu untuk menghapus.", "error");
                return;
            }
            window.tsApp.dialog("confirm", "Hapus Transaksi", "Hapus entri transaksi ini dari Buku Besar?", "", function(ok) {
                if (!ok) return;
                if (sourceType === "EXPENSE") {
                    window.tsDB.set("expenses", (window.tsDB.get("expenses") || []).filter(function(x) { return x.id !== itemId; }));
                } else if (sourceType === "OTHER_IN") {
                    window.tsDB.set("otherIncomes", (window.tsDB.get("otherIncomes") || []).filter(function(x) { return x.id !== itemId; }));
                }
                window.tsApp.toast("Transaksi dihapus.", "");
                rerender();
            });
        },

        closeMonthlyBook: function() {
            if (!window.tsAuth.hasRole("manager")) return;
            var mk = ensureMonth();
            var data = this.getMonthLedgerData(mk);
            var rp = window.tsApp.formatRupiah;
            var msg = "Lakukan TUTUP BUKU untuk periode " + formatMonthLabel(mk) + "?\n\n" +
                "• Total Pemasukan: " + rp(data.totalIncome) + "\n" +
                "• Total Pengeluaran: " + rp(data.totalExpense) + "\n" +
                "• Pendapatan Bersih: " + rp(data.netIncome) + "\n\n" +
                "Setelah ditutup, angka ini akan dikunci ke arsip bulanan dan masuk grafik pertumbuhan pendapatan.";

            window.tsApp.dialog("confirm", "🔒 Konfirmasi Tutup Buku Bulanan", msg, "", function(ok) {
                if (!ok) return;
                var closings = window.tsDB.get("monthlyClosings") || {};
                var me = window.tsAuth.getUser();
                closings[mk] = {
                    monthKey: mk,
                    totalSpp: data.totalSpp,
                    totalOtherIn: data.totalOtherIn,
                    totalIncome: data.totalIncome,
                    totalExpense: data.totalExpense,
                    netIncome: data.netIncome,
                    closedAt: getNowTimestamp(),
                    closedBy: me ? me.nama : "Manager"
                };
                window.tsDB.set("monthlyClosings", closings);
                window.tsApp.toast("Tutup Buku " + formatMonthLabel(mk) + " berhasil dikunci!", "success");
                rerender();
            });
        },

        reopenMonthlyBook: function(monthKeyOpt) {
            if (!window.tsAuth.hasRole("manager")) return;
            var mk = monthKeyOpt || ensureMonth();
            window.tsApp.dialog("confirm", "🔓 Buka Kunci Tutup Buku", "Buka kembali pembukuan bulan " + formatMonthLabel(mk) + " agar transaksi bisa diubah?", "", function(ok) {
                if (!ok) return;
                var closings = window.tsDB.get("monthlyClosings") || {};
                delete closings[mk];
                window.tsDB.set("monthlyClosings", closings);
                window.tsApp.toast("Pembukuan " + formatMonthLabel(mk) + " dibuka kembali.", "");
                rerender();
            });
        },

        exportLedgerCsv: function() {
            if (!window.tsAuth.hasRole("manager")) return;
            var mk = ensureMonth();
            var rp = window.tsApp.formatRupiah;
            var data = this.getMonthLedgerData(mk);

            var headers = ["No", "Tanggal", "Kategori", "Keterangan", "Pemasukan", "Pengeluaran", "Saldo Berjalan", "Pencatat"];
            var rows = data.entries.map(function(e, idx) {
                return [
                    { raw: idx + 1, display: idx + 1, align: "center" },
                    e.date,
                    e.kategori,
                    e.keterangan || "-",
                    { raw: e.type === "IN" ? e.amount : 0, display: e.type === "IN" ? "+" + rp(e.amount) : "-", align: "right", style: "color:#116D54; font-weight:700;" },
                    { raw: e.type === "OUT" ? e.amount : 0, display: e.type === "OUT" ? "-" + rp(e.amount) : "-", align: "right", style: "color:#B83227; font-weight:700;" },
                    { raw: e.saldoBerjalan, display: rp(e.saldoBerjalan), align: "right", style: "font-weight:800;" },
                    e.by
                ];
            });

            var footer = ["", "", "", "TOTAL BULAN INI", { raw: data.totalIncome, display: rp(data.totalIncome), align: "right" }, { raw: data.totalExpense, display: rp(data.totalExpense), align: "right" }, { raw: data.netIncome, display: "BERSIH: " + rp(data.netIncome), align: "right" }, ""];
            this.openExcelPreviewModal("Buku Besar Keuangan", formatMonthLabel(mk), headers, rows, footer, "Buku_Besar_TrikaSentia_" + mk);
        },

        toggleArrearsFilter: function() {
            _filterArrearsOnly = !_filterArrearsOnly;
            rerender();
        },
        

        // =================================================================
        // HONOR KARYAWAN (GAJI BULANAN ADMIN/FULL TIMER + PER SESI TUTOR)
        // =================================================================
        getHonorRecapData: function(monthKeyOpt) {
            var mk = monthKeyOpt || ensureMonth();
            // Hanya hitung sesi mengajar yang sudah diselesaikan (abaikan absensi sementara yang belum lengkap)
            var allAtt = (window.tsDB.get("tutorAttendance") || []).filter(function(r) {
                return String(r.date || "").indexOf(mk) === 0 && r.isComplete !== false;
            });
            var allCheckins = (window.tsDB.get("adminCheckins") || []).filter(function(c) {
                return String(c.date || "").indexOf(mk) === 0 && Boolean(c.checkIn);
            });
            var schedules = window.tsDB.get("schedules") || [];
            var schMap = {};
            schedules.forEach(function(s) { schMap[s.id] = s; });

            var staffList = window.tsDB.getAllAssignableStaff().filter(function(st) {
                return st.role !== "manager";
            });
            var payouts = window.tsDB.get("honorPayouts") || {};
            var bonuses = window.tsDB.get("honorBonuses") || {};

            function detectClassType(rec) {
                if (rec.jenisKelas) return rec.jenisKelas;
                if (rec.slotId && schMap[rec.slotId] && schMap[rec.slotId].jenisKelas) return schMap[rec.slotId].jenisKelas;
                var cn = String(rec.className || "").toLowerCase();
                if (cn.indexOf("privat") !== -1) return "Privat";
                if (cn.indexOf("intensif") !== -1) return "Intensif";
                return "Reguler";
            }

            var items = staffList.map(function(st) {
                var isMonthly = (st.role === "admin" || st.role === "fulltimer");
                var payKey = mk + "__" + st.username;
                var bonusAmt = Math.max(0, Number(bonuses[payKey]) || 0);
                var checkinDays = allCheckins.filter(function(c) { return c.username === st.username; }).length;
                var myLogs = allAtt.filter(function(r) { return r.tutorUsername === st.username; });

                var totalSesi = 0, fullCnt = 0, halfCnt = 0, sessionHonor = 0;
                var breakdown = { Reguler: 0, Privat: 0, Intensif: 0 };

                var details = myLogs.map(function(r) {
                    var jt = detectClassType(r);
                    var val = Number(r.sesiValue) || 0;
                    var rate = window.tsDB.getStaffHonorRate(st.username, jt);
                    var sub = Math.round(val * rate);
                    totalSesi += val;
                    if (val >= 1) fullCnt++; else halfCnt++;
                    breakdown[jt] = (breakdown[jt] || 0) + val;
                    sessionHonor += sub;
                    return {
                        date: r.date,
                        className: r.className || "-",
                        jenisKelas: jt,
                        sesiValue: val,
                        rate: rate,
                        subtotal: sub,
                        mapel: r.mapel || "",
                        judulMateri: r.judulMateri || ""
                    };
                }).sort(function(a, b) { return String(a.date).localeCompare(String(b.date)); });

                var baseAmount = isMonthly ? window.tsDB.getStaffMonthlySalary(st.username) : sessionHonor;

                return {
                    username: st.username,
                    nama: st.nama,
                    role: st.role,
                    payType: isMonthly ? "monthly" : "session",
                    checkinDays: checkinDays,
                    totalSesi: totalSesi,
                    fullCnt: fullCnt,
                    halfCnt: halfCnt,
                    breakdown: breakdown,
                    baseAmount: baseAmount,
                    sessionHonor: sessionHonor,
                    bonus: bonusAmt,
                    totalHonor: baseAmount + bonusAmt,
                    details: details,
                    payout: payouts[payKey] || null
                };
            });

            var grandHonor = 0, grandBase = 0, grandBonus = 0, grandSesi = 0, paidCount = 0;
            items.forEach(function(it) {
                grandBase += it.baseAmount;
                grandBonus += it.bonus;
                grandHonor += it.totalHonor;
                if (it.payType === "session") grandSesi += it.totalSesi;
                if (it.payout) paidCount++;
            });

            return {
                monthKey: mk,
                items: items,
                grandBase: grandBase,
                grandBonus: grandBonus,
                grandHonor: grandHonor,
                grandSesi: grandSesi,
                paidCount: paidCount
            };
        },

        updateMonthlySalary: function(username, rawVal, monthKeyOpt) {
            if (!window.tsAuth.hasRole("manager")) return;
            var mk = monthKeyOpt || ensureMonth();
            var payouts = window.tsDB.get("honorPayouts") || {};
            if (payouts[mk + "__" + username]) {
                window.tsApp.toast("Gaji bulan ini sudah dicatat ke Buku Besar.", "error");
                rerender();
                return;
            }
            var users = window.tsDB.get("users") || {};
            if (!users[username]) return;
            var salaryAmt = Math.max(0, parseInt(rawVal, 10) || 0);
            users[username].monthlySalary = salaryAmt;
            window.tsDB.set("users", users);
            window.tsDB.logAudit("Atur Gaji Bulanan", users[username].nama + ": " + window.tsApp.formatRupiah(salaryAmt) + "/bulan");
            window.tsApp.toast("Gaji bulanan " + users[username].nama + " diatur ke " + window.tsApp.formatRupiah(salaryAmt), "success");
            rerender();
        },

        updateHonorBonus: function(username, rawVal, monthKeyOpt) {
            if (!window.tsAuth.hasRole("manager")) return;
            var mk = monthKeyOpt || ensureMonth();
            var closings = window.tsDB.get("monthlyClosings") || {};
            if (closings[mk]) {
                window.tsApp.toast("Bulan " + formatMonthLabel(mk) + " sudah Tutup Buku.", "error");
                rerender();
                return;
            }
            var payouts = window.tsDB.get("honorPayouts") || {};
            var payKey = mk + "__" + username;
            if (payouts[payKey]) {
                window.tsApp.toast("Honor bulan ini sudah dicatat ke Buku Besar.", "error");
                rerender();
                return;
            }

            var cleaned = String(rawVal === undefined || rawVal === null ? "" : rawVal).trim();
            var bonusAmt = cleaned === "" ? 0 : Math.max(0, parseInt(cleaned, 10) || 0);
            var bonuses = window.tsDB.get("honorBonuses") || {};
            if (bonusAmt > 0) bonuses[payKey] = bonusAmt;
            else delete bonuses[payKey];
            window.tsDB.set("honorBonuses", bonuses);

            var staffMap = window.tsDB.getStaffNameMap();
            var sName = staffMap[username] || username;
            window.tsDB.logAudit("Atur Bonus Honor", sName + " (" + formatMonthLabel(mk) + "): " + (bonusAmt > 0 ? window.tsApp.formatRupiah(bonusAmt) : "Dikosongkan"));
            window.tsApp.toast(bonusAmt > 0 ? ("Bonus " + sName + ": " + window.tsApp.formatRupiah(bonusAmt)) : ("Bonus " + sName + " dikosongkan."), "success");
            rerender();
        },

        recordHonorToLedger: function(username, monthKeyOpt) {
            if (!window.tsAuth.hasRole("manager")) return;
            var mk = monthKeyOpt || ensureMonth();
            var closings = window.tsDB.get("monthlyClosings") || {};
            if (closings[mk]) {
                window.tsApp.toast("Bulan " + formatMonthLabel(mk) + " sudah Tutup Buku. Buka kunci dulu untuk mencatat honor.", "error");
                return;
            }

            var recap = this.getHonorRecapData(mk);
            var item = recap.items.find(function(x) { return x.username === username; });
            if (!item || item.totalHonor <= 0) {
                window.tsApp.toast("Belum ada nominal gaji/honor untuk dicatat.", "error");
                return;
            }
            if (item.payout) {
                window.tsApp.toast("Honor " + item.nama + " bulan ini sudah tercatat di Buku Besar.", "");
                return;
            }

            var rp = window.tsApp.formatRupiah;
            var isMonthly = item.payType === "monthly";
            var roleLbl = item.role === "admin" ? "Admin" : (item.role === "fulltimer" ? "Full Timer" : "Tutor");
            var baseLine = isMonthly
                ? ("• Gaji Pokok Bulanan (" + roleLbl + "): " + rp(item.baseAmount))
                : ("• Honor Mengajar (" + item.totalSesi + " Sesi): " + rp(item.baseAmount));
            var bonusLine = item.bonus > 0 ? ("\n• Bonus / Tambahan: " + rp(item.bonus)) : "";
            var ketBonus = item.bonus > 0 ? (" + Bonus " + rp(item.bonus)) : "";
            var katBuku = isMonthly ? "Gaji Staf" : "Honor Tutor";
            var ketBuku = isMonthly
                ? ("Gaji Bulanan " + item.nama + " (" + roleLbl + ketBonus + " • " + formatMonthLabel(mk) + ")")
                : ("Honor Mengajar " + item.nama + " (" + item.totalSesi + " Sesi" + ketBonus + " • " + formatMonthLabel(mk) + ")");

            window.tsApp.dialog(
                "confirm",
                "💸 Catat Pembayaran ke Buku Besar?",
                "Catat pengeluaran untuk " + item.nama + " periode " + formatMonthLabel(mk) + "?\n\n" + baseLine + bonusLine + "\n• Total Diterima: " + rp(item.totalHonor) + "\n\nNominal otomatis masuk ke Pengeluaran Buku Besar (" + katBuku + ").",
                "",
                function(ok) {
                    if (!ok) return;
                    var me = window.tsAuth.getUser();
                    var today = window.tsApp.getTodayISO();
                    var expDate = today.slice(0, 7) === mk ? today : (mk + "-28");
                    var expId = "exp_hon_" + Date.now();

                    var exps = window.tsDB.get("expenses") || [];
                    exps.unshift({
                        id: expId,
                        date: expDate,
                        monthKey: mk,
                        kategori: katBuku,
                        keterangan: ketBuku,
                        amount: item.totalHonor,
                        by: me ? me.nama : "Manager"
                    });
                    window.tsDB.set("expenses", exps);

                    var payouts = window.tsDB.get("honorPayouts") || {};
                    payouts[mk + "__" + username] = {
                        expenseId: expId,
                        payType: item.payType,
                        baseAmount: item.baseAmount,
                        bonus: item.bonus,
                        amount: item.totalHonor,
                        totalSesi: item.totalSesi,
                        paidAt: getNowTimestamp(),
                        paidBy: me ? me.nama : "Manager"
                    };
                    window.tsDB.set("honorPayouts", payouts);
                    window.tsDB.logAudit("Catat Honor Karyawan", item.nama + " (" + formatMonthLabel(mk) + "): " + rp(item.totalHonor) + " masuk Buku Besar.");
                    window.tsApp.toast("Pembayaran " + item.nama + " (" + rp(item.totalHonor) + ") berhasil dicatat ke Buku Besar!", "success");
                    rerender();
                }
            );
        },

        triggerPdfSlipHonor: function(username, monthKeyOpt) {
            if (!window.tsAuth.hasRole("manager")) return;
            if (window.tsPdf && typeof window.tsPdf.printSlipHonor === "function") {
                window.tsPdf.printSlipHonor(username, monthKeyOpt || ensureMonth());
            }
        },

        triggerPdfRekapHonor: function(monthKeyOpt) {
            if (!window.tsAuth.hasRole("manager")) return;
            if (window.tsPdf && typeof window.tsPdf.printRekapHonorBulanan === "function") {
                window.tsPdf.printRekapHonorBulanan(monthKeyOpt || ensureMonth());
            }
        },

        // =================================================================
        // SPP BIMBEL KHUSUS (PER PAKET 12x PERTEMUAN • BULAN AWAL – AKHIR)
        // =================================================================
        setKhususFilter: function(progVal, statusVal, searchVal) {
            if (progVal !== null && progVal !== undefined) _khususFilterProgram = progVal;
            if (statusVal !== null && statusVal !== undefined) _khususFilterStatus = statusVal;
            if (searchVal !== null && searchVal !== undefined) _khususSearch = searchVal;
            rerender();
        },

        onSearchKhususLive: function(val) {
            clearTimeout(this._khususSearchTimer);
            this._khususSearchTimer = setTimeout(function() {
                _khususSearch = val || "";
                rerender();
                if (window.tsApp && typeof window.tsApp.restoreFocusById === "function") {
                    window.tsApp.restoreFocusById("ts-sppk-search-inp");
                }
            }, 220);
        },

        updateKhususInlineDiscount: function(studentId, pkgKey, rawVal) {
            var st = (window.tsDB.get("students") || []).find(function(x) { return x.id === studentId; });
            if (!st) return;
            var allK = window.tsDB.get("sppKhususRecords") || {};
            if (!allK[studentId]) allK[studentId] = {};
            var ex = allK[studentId][pkgKey] || {};
            var baseTarif = (ex.paid && ex.baseAmount !== undefined) ? Number(ex.baseAmount) : getStudentTarif(st);
            var disc = Math.max(0, Math.min(baseTarif, parseInt(rawVal, 10) || 0));
            var net = Math.max(0, baseTarif - disc);
            allK[studentId][pkgKey] = Object.assign({}, ex, {
                pkgNum: Number(pkgKey.replace("pkg_", "")) || 1,
                paid: Boolean(ex.paid),
                baseAmount: baseTarif,
                discount: disc,
                amount: net
            });
            window.tsDB.set("sppKhususRecords", allK);
            window.tsApp.toast("Diskon paket diterapkan. Total bayar: " + window.tsApp.formatRupiah(net), "success");
            rerender();
        },

        updateKhususInlineMethod: function(studentId, pkgKey, methodVal) {
            var st = (window.tsDB.get("students") || []).find(function(x) { return x.id === studentId; });
            if (!st) return;
            var allK = window.tsDB.get("sppKhususRecords") || {};
            if (!allK[studentId]) allK[studentId] = {};
            var ex = allK[studentId][pkgKey] || {};
            var baseTarif = (ex.paid && ex.baseAmount !== undefined) ? Number(ex.baseAmount) : getStudentTarif(st);
            var disc = ex.discount !== undefined ? Number(ex.discount) : 0;
            allK[studentId][pkgKey] = Object.assign({}, ex, {
                pkgNum: Number(pkgKey.replace("pkg_", "")) || 1,
                paid: Boolean(ex.paid),
                baseAmount: baseTarif,
                discount: disc,
                amount: Math.max(0, baseTarif - disc),
                method: normalizePayMethod(methodVal)
            });
            window.tsDB.set("sppKhususRecords", allK);
            rerender();
        },

        uploadKhususInlineProof: function(studentId, pkgKey, inputEl) {
            var file = inputEl && inputEl.files ? inputEl.files[0] : null;
            if (inputEl) inputEl.value = "";
            if (!file) return;
            readAndCompressProofFile(file, function(res, errMsg) {
                if (errMsg || !res) { window.tsApp.toast(errMsg || "Gagal membaca bukti transfer.", "error"); return; }
                var st = (window.tsDB.get("students") || []).find(function(x) { return x.id === studentId; });
                var allK = window.tsDB.get("sppKhususRecords") || {};
                if (!allK[studentId]) allK[studentId] = {};
                var ex = allK[studentId][pkgKey] || {};
                var baseTarif = (ex.paid && ex.baseAmount !== undefined) ? Number(ex.baseAmount) : (st ? getStudentTarif(st) : 0);
                var disc = ex.discount !== undefined ? Number(ex.discount) : 0;
                allK[studentId][pkgKey] = Object.assign({}, ex, {
                    pkgNum: Number(pkgKey.replace("pkg_", "")) || 1,
                    paid: Boolean(ex.paid),
                    baseAmount: baseTarif,
                    discount: disc,
                    amount: Math.max(0, baseTarif - disc),
                    method: "Transfer",
                    proofFile: res.dataUrl,
                    proofName: res.name,
                    proofType: res.type
                });
                window.tsDB.set("sppKhususRecords", allK);
                window.tsApp.toast("Bukti transfer paket tersimpan!", "success");
                rerender();
            });
        },

        viewKhususProof: function(studentId, pkgKey) {
            var rec = ((window.tsDB.get("sppKhususRecords") || {})[studentId] || {})[pkgKey];
            var st = (window.tsDB.get("students") || []).find(function(x) { return x.id === studentId; });
            if (!rec || !rec.proofFile) { window.tsApp.toast("Belum ada bukti transfer.", "error"); return; }
            var esc = window.tsApp.escapeHtml;
            var isPdf = (rec.proofType && rec.proofType.indexOf("pdf") !== -1) || String(rec.proofFile).indexOf("data:application/pdf") === 0;
            var mediaHtml = isPdf
                ? '<iframe src="' + esc(rec.proofFile) + '" style="width:100%; height:62vh; border:1px solid var(--ts-border); border-radius:10px;"></iframe>'
                : '<img src="' + esc(rec.proofFile) + '" alt="Bukti Transfer" style="max-height:65vh; margin:0 auto; border-radius:12px;">';
            window.tsApp.openDynamicModal("🧾 Bukti Transfer Paket — " + esc(st ? st.nama : "-"), '<div class="ts-text-center">' + mediaHtml + '</div>', 660);
        },

        toggleKhususPaidQuick: function(studentId, pkgKey, reopenHist) {
            var progK = (typeof window.tsDB.getKhususStudentProgress === "function") ? window.tsDB.getKhususStudentProgress(studentId) : null;
            if (!progK) return;
            var st = progK.student;
            var pkgObj = progK.packages.find(function(p) { return p.pkgKey === pkgKey; });
            var allK = window.tsDB.get("sppKhususRecords") || {};
            if (!allK[studentId]) allK[studentId] = {};
            var ex = allK[studentId][pkgKey] || {};
            var self = this;

            if (ex.paid) {
                window.tsApp.dialog("confirm", "Batalkan Lunas Paket Khusus?", "Batalkan status lunas Paket " + (pkgObj ? pkgObj.pkgNum : "") + " untuk \"" + st.nama + "\"?", "", function(ok) {
                    if (!ok) return;
                    ex.paid = false;
                    ex.paidAt = "";
                    ex.cashReceived = 0;
                    ex.changeAmount = 0;
                    ex.receivedBy = "";
                    ex.by = "";
                    allK[studentId][pkgKey] = ex;
                    window.tsDB.set("sppKhususRecords", allK);
                    window.tsDB.logAudit("Batal Lunas SPP Khusus", st.nama + " • Paket " + (pkgObj ? pkgObj.pkgNum : ""));
                    window.tsApp.updateAlertBadge();
                    rerender();
                    if (reopenHist) self.openKhususHistoryModal(studentId);
                });
                return;
            }

            this.openKasirSppModal("khusus", studentId, pkgKey, Boolean(reopenHist));
        },

        openEditKhususModal: function(studentId, pkgKey) {
            var progK = (typeof window.tsDB.getKhususStudentProgress === "function") ? window.tsDB.getKhususStudentProgress(studentId) : null;
            if (!progK) return;
            var st = progK.student;
            var pkgObj = progK.packages.find(function(p) { return p.pkgKey === pkgKey; }) || { pkgNum: 1, pkgKey: pkgKey, count: 0, firstDate: "", lastDate: "", periodLabel: "" };
            var rec = ((window.tsDB.get("sppKhususRecords") || {})[studentId] || {})[pkgKey] || {};
            var fin = computeRowFinancial(st, rec);
            var esc = window.tsApp.escapeHtml;
            var nowMk = window.tsApp.getMonthKey();
            var startYm = rec.startMonth || (pkgObj.firstDate ? pkgObj.firstDate.slice(0, 7) : nowMk);
            var endYm = rec.endMonth || (pkgObj.lastDate ? pkgObj.lastDate.slice(0, 7) : startYm);
            var paidDatePart = rec.paidAt ? rec.paidAt.split(" ")[0] : window.tsApp.getTodayISO();

            _khususDraftProof = { dataUrl: fin.proofFile || "", name: fin.proofName || "", type: fin.proofType || "" };

            var html =
                '<form onsubmit="window.tsSpp.saveKhususDetail(event, \'' + esc(studentId) + '\', \'' + esc(pkgKey) + '\')">' +
                    '<div style="background:#F5F3FF; border:1px solid #C4B5FD; border-radius:12px; padding:10px 13px; margin-bottom:12px; font-size:12.5px; color:#4C1D95;">' +
                        '<div><strong>⭐ ' + esc(st.nama) + '</strong> • Paket ' + pkgObj.pkgNum + ' (' + pkgObj.count + '/12 Pertemuan)</div>' +
                    '</div>' +
                    '<div class="portal-form-grid">' +
                        '<div class="ts-form-group"><label class="ts-label">Bulan Awal Paket *</label><input type="month" id="f-sppk-start" class="ts-input" value="' + esc(startYm) + '" required oninput="window.tsSpp.updateKhususRangePreview()"></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Bulan Akhir Paket *</label><input type="month" id="f-sppk-end" class="ts-input" value="' + esc(endYm) + '" required oninput="window.tsSpp.updateKhususRangePreview()"></div>' +
                        '<div class="ts-form-group full-span" style="margin-top:-6px;"><span id="f-sppk-range-prev" class="ts-badge ts-badge-blue">📅 Periode: ' + esc(formatMonthRangeIndo(startYm, endYm)) + '</span></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Tarif Paket (Rp) *</label><input type="number" id="f-sppk-base" class="ts-input" value="' + fin.baseTarif + '" min="0" required oninput="window.tsSpp.recalcKhususNet()"></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Diskon (Rp)</label><input type="number" id="f-sppk-disc" class="ts-input" value="' + fin.discount + '" min="0" oninput="window.tsSpp.recalcKhususNet()"></div>' +
                        '<div class="ts-form-group full-span" style="margin-top:-6px;"><span id="f-sppk-net-prev" class="ts-badge ts-badge-green">Total Bayar: ' + window.tsApp.formatRupiah(fin.netTotal) + '</span></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Tanggal Bayar *</label><input type="date" id="f-sppk-date" class="ts-input" value="' + esc(paidDatePart) + '" required></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Metode Pembayaran *</label>' +
                            '<select id="f-sppk-method" class="ts-select" onchange="document.getElementById(\'f-sppk-proof-wrap\').style.display = this.value === \'Transfer\' ? \'block\' : \'none\'">' +
                                '<option value="Cash"' + (fin.method === "Cash" ? " selected" : "") + '>💵 Cash (Tunai)</option>' +
                                '<option value="QRIS"' + (fin.method === "QRIS" ? " selected" : "") + '>📱 QRIS</option>' +
                                '<option value="Transfer"' + (fin.method === "Transfer" ? " selected" : "") + '>🏦 Transfer</option>' +
                            '</select>' +
                        '</div>' +
                        '<div id="f-sppk-proof-wrap" class="ts-form-group full-span" style="display:' + (fin.method === "Transfer" ? "block" : "none") + ';">' +
                            '<label class="ts-label">📤 Bukti Transfer (Kamera / File)</label>' +
                            '<div style="display:flex; gap:8px; margin-bottom:6px;">' +
                                '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="document.getElementById(\'f-sppk-cam\').click()">📸 Kamera</button>' +
                                '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="document.getElementById(\'f-sppk-file\').click()">📤 Upload File</button>' +
                            '</div>' +
                            '<input type="file" id="f-sppk-cam" accept="image/*" capture="environment" style="display:none;" onchange="window.tsSpp.handleKhususModalProof(this)">' +
                            '<input type="file" id="f-sppk-file" accept="image/*,application/pdf" style="display:none;" onchange="window.tsSpp.handleKhususModalProof(this)">' +
                            '<div id="f-sppk-proof-st" style="font-size:12px; font-weight:700; color:var(--ts-teal);">' + (_khususDraftProof.dataUrl ? '✅ Bukti tersimpan: ' + esc(_khususDraftProof.name || "bukti_transfer") : 'Belum ada bukti.') + '</div>' +
                        '</div>' +
                        '<div class="ts-form-group full-span"><label class="ts-label">Catatan (Opsional)</label><input type="text" id="f-sppk-note" class="ts-input" value="' + esc(fin.note) + '" placeholder="Misal: Bayar paket 12x pertemuan"></div>' +
                    '</div>' +
                    '<div style="display:flex; justify-content:flex-end; gap:8px; margin-top:10px;">' +
                        '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsApp.closeModal(\'modal-ts-dynamic\')">Batal</button>' +
                        '<button type="submit" class="ts-btn ts-btn-success ts-btn-sm">💾 Simpan &amp; Tandai Lunas</button>' +
                    '</div>' +
                '</form>';
            window.tsApp.openDynamicModal("⭐ Detail Pembayaran Paket " + pkgObj.pkgNum + " (12x)", html, 580);
        },

        updateKhususRangePreview: function() {
            var s = (document.getElementById("f-sppk-start") || {}).value;
            var e = (document.getElementById("f-sppk-end") || {}).value;
            var el = document.getElementById("f-sppk-range-prev");
            if (el) el.textContent = "📅 Periode: " + formatMonthRangeIndo(s, e);
        },

        recalcKhususNet: function() {
            var b = parseInt((document.getElementById("f-sppk-base") || {}).value, 10) || 0;
            var d = parseInt((document.getElementById("f-sppk-disc") || {}).value, 10) || 0;
            var el = document.getElementById("f-sppk-net-prev");
            if (el) el.textContent = "Total Bayar: " + window.tsApp.formatRupiah(Math.max(0, b - d));
        },

        handleKhususModalProof: function(inputEl) {
            var file = inputEl && inputEl.files ? inputEl.files[0] : null;
            if (!file) return;
            var stEl = document.getElementById("f-sppk-proof-st");
            if (stEl) stEl.textContent = "⏳ Memproses file...";
            readAndCompressProofFile(file, function(res, errMsg) {
                if (errMsg || !res) { if (stEl) stEl.textContent = "❌ " + (errMsg || "Gagal"); return; }
                _khususDraftProof = res;
                if (stEl) stEl.textContent = "✅ Siap disimpan: " + res.name;
            });
        },

        saveKhususDetail: function(e, studentId, pkgKey) {
            e.preventDefault();
            var startYm = document.getElementById("f-sppk-start").value;
            var endYm = document.getElementById("f-sppk-end").value;
            var base = Math.max(0, parseInt(document.getElementById("f-sppk-base").value, 10) || 0);
            var disc = Math.max(0, Math.min(base, parseInt(document.getElementById("f-sppk-disc").value, 10) || 0));
            var net = Math.max(0, base - disc);
            var tgl = document.getElementById("f-sppk-date").value || window.tsApp.getTodayISO();
            var methodVal = normalizePayMethod(document.getElementById("f-sppk-method").value);
            if (methodVal === "Transfer" && !_khususDraftProof.dataUrl) {
                window.tsApp.toast("Metode Transfer wajib melampirkan bukti transfer!", "error");
                return;
            }

            var allK = window.tsDB.get("sppKhususRecords") || {};
            if (!allK[studentId]) allK[studentId] = {};
            var oldRec = allK[studentId][pkgKey] || {};
            var user = window.tsAuth.getUser();
            var receiverName = user ? user.nama : "Admin";
            var nowHM = getNowTimestamp().split(" ")[1] || "09:00";
            var pLabel = formatMonthRangeIndo(startYm, endYm);
            var rcpt = oldRec.receiptNo || window.tsDB.generateReceiptNo(tgl.slice(0, 7));

            allK[studentId][pkgKey] = {
                pkgNum: Number(pkgKey.replace("pkg_", "")) || 1,
                paid: true,
                receiptNo: rcpt,
                paidAt: tgl + " " + nowHM,
                startMonth: startYm,
                endMonth: endYm,
                periodLabel: pLabel,
                baseAmount: base,
                discount: disc,
                amount: net,
                method: methodVal,
                proofFile: methodVal === "Transfer" ? (_khususDraftProof.dataUrl || "") : "",
                proofName: methodVal === "Transfer" ? (_khususDraftProof.name || "") : "",
                proofType: methodVal === "Transfer" ? (_khususDraftProof.type || "") : "",
                receivedBy: receiverName,
                by: receiverName,
                note: (document.getElementById("f-sppk-note") || {}).value.trim()
            };
            window.tsDB.set("sppKhususRecords", allK);
            window.tsApp.closeModal("modal-ts-dynamic");
            window.tsApp.updateAlertBadge();
            window.tsApp.toast("SPP Khusus (" + pLabel + ") disimpan LUNAS!", "success");
            rerender();
            this.runAutoKhususReceiptAndWa(studentId, pkgKey);
        },

        openKhususHistoryModal: function(studentId) {
            var progK = (typeof window.tsDB.getKhususStudentProgress === "function") ? window.tsDB.getKhususStudentProgress(studentId) : null;
            if (!progK) return;
            var st = progK.student;
            var esc = window.tsApp.escapeHtml;
            var rp = window.tsApp.formatRupiah;
            var allK = (window.tsDB.get("sppKhususRecords") || {})[studentId] || {};

            var rows = progK.packages.slice().reverse().map(function(pkg) {
                var fin = computeRowFinancial(st, allK[pkg.pkgKey]);
                var locked = (!fin.isPaid && fin.method === "Transfer" && !fin.proofFile);
                return '<tr style="' + (!fin.isPaid ? 'background:#FFF8F7;' : '') + '">' +
                    '<td><strong>Paket ' + pkg.pkgNum + '</strong><div class="ts-text-muted" style="font-size:11px;">' + pkg.count + ' / 12 pertemuan</div></td>' +
                    '<td><b>' + esc(pkg.periodLabel) + '</b></td>' +
                    '<td>' + rp(fin.baseTarif) + (fin.discount > 0 ? '<div style="color:var(--ts-orange); font-size:11px;">Diskon -' + rp(fin.discount) + '</div>' : '') + '</td>' +
                    '<td><strong style="color:var(--ts-brown);">' + rp(fin.netTotal) + '</strong></td>' +
                    '<td><button type="button" class="spp-check-btn' + (fin.isPaid ? ' paid' : '') + '" style="padding:4px 9px; font-size:11px;' + (locked ? ' opacity:0.55;' : '') + '" ' + (locked ? 'disabled' : '') + ' onclick="window.tsSpp.toggleKhususPaidQuick(\'' + esc(st.id) + '\', \'' + esc(pkg.pkgKey) + '\', true)">' + (fin.isPaid ? '✅ LUNAS' : (locked ? '🔒 Bukti' : '⬜ Belum')) + '</button></td>' +
                    '<td style="font-size:11.5px;">' + (fin.isPaid ? esc(fin.receivedBy) + '<div class="ts-text-muted">' + esc(fin.paidAt) + '</div>' : '-') + '</td>' +
                    '<td><div style="display:flex; gap:4px;">' +
                        '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsSpp.openEditKhususModal(\'' + esc(st.id) + '\', \'' + esc(pkg.pkgKey) + '\')">✏️</button>' +
                        (fin.isPaid ? '<button type="button" class="ts-btn ts-btn-success ts-btn-xs" onclick="window.tsSpp.runAutoKhususReceiptAndWa(\'' + esc(st.id) + '\', \'' + esc(pkg.pkgKey) + '\')">🧾</button>' : '') +
                    '</div></td>' +
                '</tr>';
            }).join("");

            var html =
                '<div style="background:#F5F3FF; border:1px solid #C4B5FD; border-radius:12px; padding:11px 14px; margin-bottom:12px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">' +
                    '<div><strong style="font-size:15px; color:#4C1D95;">⭐ ' + esc(st.nama) + '</strong><div class="ts-text-muted" style="font-size:12px;">Total Pertemuan Terhitung: <b>' + progK.totalMeetings + ' Sesi</b> • Wali: ' + esc(st.ortuNama) + '</div></div>' +
                    '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsSiswaMutasi && window.tsSiswaMutasi.openKhususProgressModal(\'' + esc(st.id) + '\')">📅 Rincian Tanggal Pertemuan</button>' +
                '</div>' +
                '<div class="ts-table-wrap"><table class="ts-table"><thead><tr><th>Paket</th><th>Bulan Awal – Akhir</th><th>Tarif</th><th>Total</th><th>Status</th><th>Penerima / Tgl</th><th>Aksi</th></tr></thead><tbody>' + rows + '</tbody></table></div>';
            window.tsApp.openDynamicModal("⭐ Riwayat Paket SPP Khusus — " + esc(st.nama), html, 820);
        },

        runAutoKhususReceiptAndWa: function(studentId, pkgKey) {
            var progK = (typeof window.tsDB.getKhususStudentProgress === "function") ? window.tsDB.getKhususStudentProgress(studentId) : null;
            if (!progK) return;
            var st = progK.student;
            var pkgObj = progK.packages.find(function(p) { return p.pkgKey === pkgKey; }) || { pkgNum: 1, count: 0, periodLabel: "-", meetings: [] };
            var rec = ((window.tsDB.get("sppKhususRecords") || {})[studentId] || {})[pkgKey] || {};
            var fin = computeRowFinancial(st, rec);
            var prog = (window.tsDB.get("programs") || []).find(function(p) { return p.id === st.programId; });
            var esc = window.tsApp.escapeHtml;
            var rp = window.tsApp.formatRupiah;
            var periodTxt = rec.periodLabel || pkgObj.periodLabel;
            var kopHtml = (window.tsPdf && typeof window.tsPdf.buildPdfKop === "function") ? window.tsPdf.buildPdfKop("KUITANSI SPP KHUSUS (12x)") : '<h2>TRIKA SENTIA</h2>';

            var meetRows = (pkgObj.meetings || []).map(function(m, i) {
                return '<tr><td style="text-align:center;">' + (i + 1) + '</td><td>' + window.tsApp.formatTanggalIndo(m.date) + '</td><td>' + esc(m.className) + '</td><td style="text-align:center;">' + esc(m.status) + '</td><td>' + esc(m.tutorName) + '</td></tr>';
            }).join("");

            var sheetHtml =
                '<div class="pdf-sheet">' +
                    kopHtml +
                    '<div style="text-align:center; margin-bottom:14px;">' +
                        '<h2 style="margin:0; font-size:18px; color:#5C371C;">BUKTI PEMBAYARAN SPP BIMBEL KHUSUS (12x PERTEMUAN)</h2>' +
                        '<div style="font-size:12px; color:#6E5A4B; font-weight:700;">No. Kuitansi: ' + esc(fin.receiptNo || "-") + '</div>' +
                    '</div>' +
                    '<table class="pdf-table" style="margin-bottom:14px;">' +
                        '<tr><th style="width:20%;">Nama Siswa</th><td style="width:30%;"><b>' + esc(st.nama) + '</b></td><th style="width:20%;">Paket</th><td><b>Paket ' + pkgObj.pkgNum + ' (' + pkgObj.count + '/12 Pertemuan)</b></td></tr>' +
                        '<tr><th>Program / Kelas</th><td>' + esc(prog ? prog.nama : "-") + ' (' + esc(st.jenisKelas || "Reguler") + ')</td><th>Periode Paket</th><td><b>' + esc(periodTxt) + '</b></td></tr>' +
                        '<tr><th>Tarif / Diskon</th><td>' + rp(fin.baseTarif) + (fin.discount > 0 ? ' (Diskon -' + rp(fin.discount) + ')' : '') + '</td><th>Total Dibayar</th><td><strong style="font-size:15px; color:#116D54;">' + rp(fin.netTotal) + ' (LUNAS)</strong></td></tr>' +
                        '<tr><th>Diterima Oleh</th><td>' + esc(fin.receivedBy) + ' (' + esc(fin.method) + ')</td><th>Tanggal Bayar</th><td>' + esc(fin.paidAt) + '</td></tr>' +
                    '</table>' +
                    '<div style="font-weight:bold; font-size:12px; color:var(--ts-brown); margin-bottom:5px;">RINCIAN PERTEMUAN PAKET ' + pkgObj.pkgNum + '</div>' +
                    '<table class="pdf-table" style="font-size:11px;"><thead><tr><th style="width:36px; text-align:center;">Ke-</th><th>Tanggal</th><th>Kelas</th><th style="text-align:center;">Status</th><th>Pengajar</th></tr></thead><tbody>' +
                    (meetRows || '<tr><td colspan="5" style="text-align:center; padding:10px;">Pembayaran di awal paket — pertemuan berjalan akan otomatis terhitung hingga 12x.</td></tr>') +
                    '</tbody></table>' +
                '</div>';

            var waText =
                "Halo " + (st.ortuNama || "Bapak/Ibu") + ",\n" +
                "Terima kasih! Pembayaran SPP *Bimbel Khusus (Paket 12x Pertemuan)* telah kami terima dengan status *LUNAS*:\n\n" +
                "• Nama Siswa: *" + st.nama + "*\n" +
                "• Paket: *Paket " + pkgObj.pkgNum + " (" + periodTxt + ")*\n" +
                "• Progres Pertemuan: " + pkgObj.count + " / 12 Pertemuan\n" +
                "• *Total Dibayar: " + rp(fin.netTotal) + "*\n" +
                "• Diterima Oleh: " + fin.receivedBy + " (" + fin.paidAt + ")\n\n" +
                "Terima kasih atas kepercayaannya bersama *Trika Sentia Learning Centre*!";

            var waBtn = '<button type="button" class="ts-btn ts-btn-success ts-btn-sm" onclick="window.tsApp.openWhatsApp(\'' + esc(st.ortuWa) + '\', decodeURIComponent(\'' + encodeURIComponent(waText) + '\'))">💬 Kirim WA Ortu</button>';
            if (window.tsPdf && typeof window.tsPdf.openPrintPreviewModal === "function") {
                window.tsPdf.openPrintPreviewModal("🧾 Kuitansi SPP Khusus", sheetHtml, "Kuitansi_SPP_Khusus_" + st.nama.replace(/[^a-zA-Z0-9]+/g, "_") + "_Paket" + pkgObj.pkgNum, waBtn);
            }
        },

        sendKhususReminderWa: function(studentId, pkgKey) {
            var progK = (typeof window.tsDB.getKhususStudentProgress === "function") ? window.tsDB.getKhususStudentProgress(studentId) : null;
            if (!progK) return;
            var st = progK.student;
            var pkgObj = progK.packages.find(function(p) { return p.pkgKey === pkgKey; }) || progK.activePkg;
            var rec = ((window.tsDB.get("sppKhususRecords") || {})[studentId] || {})[pkgObj.pkgKey];
            var fin = computeRowFinancial(st, rec);
            var cfg = window.tsDB.get("config") || {};

            var msg = "Halo " + (st.ortuNama || "Bapak/Ibu") + ",\n" +
                "Kami dari *" + (cfg.brandName || "Trika Sentia Learning Centre") + "* mengingatkan dengan hormat terkait pembayaran SPP *Bimbel Khusus (12x Pertemuan)*:\n" +
                "• Nama Siswa: *" + st.nama + "*\n" +
                "• Paket & Periode: *Paket " + pkgObj.pkgNum + " (" + pkgObj.periodLabel + ")*\n" +
                "• Pertemuan Terhitung: *" + pkgObj.count + " / 12 Pertemuan*\n" +
                "• *Total Tagihan: " + window.tsApp.formatRupiah(fin.netTotal) + "*\n\n" +
                "Apabila sudah melakukan pembayaran, mohon kirimkan bukti transfer agar dapat kami catat di sistem. Terima kasih.";
            window.tsApp.openWhatsApp(st.ortuWa, msg);
        },

        // =================================================================
        // RUANG TABUNGAN (KHUSUS MANAGER) — POS, LOKASI DANA, TARGET & PROGRESS
        // =================================================================
        setSavingsLocationFilter: function(locVal) {
            _savingsLocationFilter = locVal || "ALL";
            rerender();
        },

        openSavingsGoalModal: function(goalId) {
            if (!window.tsAuth.hasRole("manager")) return;
            var list = window.tsDB.get("savingsGoals") || [];
            var g = goalId ? list.find(function(x) { return x && x.id === goalId; }) : null;
            var esc = window.tsApp.escapeHtml;

            var iconList = ["🏦", "🛡️", "❄️", "🏫", "💻", "🎁", "🚗", "📚", "🎯"];
            var curIco = (g && g.icon) ? g.icon : "🏦";
            var icoOpts = iconList.map(function(ic) {
                return '<option value="' + ic + '"' + (ic === curIco ? " selected" : "") + '>' + ic + '</option>';
            }).join("");

            var locPresets = ["Rekening BCA", "Rekening BSI", "Rekening Mandiri", "Rekening BRI", "SeaBank / Bank Digital", "E-Wallet (GoPay / OVO / DANA)", "Brankas Tunai Bimbel"];
            var locDataList = locPresets.map(function(l) { return '<option value="' + esc(l) + '">'; }).join("");

            var html =
                '<form onsubmit="window.tsSpp.saveSavingsGoal(event, \'' + esc(g ? g.id : "") + '\')">' +
                    '<div class="portal-form-grid">' +
                        '<div class="ts-form-group" style="grid-column:span 2; display:grid; grid-template-columns:86px 1fr; gap:8px;">' +
                            '<div><label class="ts-label">Ikon</label><select id="f-sav-ico" class="ts-select" style="font-size:18px; text-align:center;">' + icoOpts + '</select></div>' +
                            '<div><label class="ts-label">Nama Pos Tabungan *</label><input type="text" id="f-sav-nama" class="ts-input" value="' + esc(g ? g.nama : "") + '" placeholder="Contoh: Dana Darurat Bimbel / Beli AC Baru" required></div>' +
                        '</div>' +
                        '<div class="ts-form-group"><label class="ts-label">Lokasi Dana *</label><input type="text" id="f-sav-loc" class="ts-input" list="ts-sav-loc-list" value="' + esc(g ? g.lokasi : "") + '" placeholder="Contoh: Rekening BCA / Brankas Tunai" required><datalist id="ts-sav-loc-list">' + locDataList + '</datalist></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Target Nominal (Rp) *</label><input type="number" id="f-sav-target" class="ts-input" min="1" step="1" value="' + (g ? (Number(g.target) || 0) : 5000000) + '" required></div>' +
                        (!g ? '<div class="ts-form-group"><label class="ts-label">Saldo Awal (Rp — Opsional)</label><input type="number" id="f-sav-init" class="ts-input" min="0" step="1" value="0"></div>' : '') +
                        '<div class="ts-form-group"><label class="ts-label">Target Tanggal (Opsional)</label><input type="date" id="f-sav-due" class="ts-input" value="' + esc(g ? (g.targetDate || "") : "") + '"></div>' +
                        '<div class="ts-form-group full-span"><label class="ts-label">Catatan / Tujuan Dana (Opsional)</label><input type="text" id="f-sav-note" class="ts-input" value="' + esc(g ? (g.note || "") : "") + '" placeholder="Misal: Cadangan 3 bulan operasional / renovasi ruang Vivara"></div>' +
                    '</div>' +
                    '<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-top:12px; flex-wrap:wrap;">' +
                        (g ? '<button type="button" class="ts-btn ts-btn-danger ts-btn-sm" onclick="window.tsSpp.deleteSavingsGoal(\'' + esc(g.id) + '\')">🗑️ Hapus Pos</button>' : '<span></span>') +
                        '<div style="display:flex; gap:8px;">' +
                            '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsApp.closeModal(\'modal-ts-dynamic\')">Batal</button>' +
                            '<button type="submit" class="ts-btn ts-btn-primary ts-btn-sm">💾 Simpan Tabungan</button>' +
                        '</div>' +
                    '</div>' +
                '</form>';

            window.tsApp.openDynamicModal(g ? "✏️ Edit Pos Tabungan" : "🏦 Buat Pos Tabungan Baru", html, 580);
        },

        saveSavingsGoal: function(e, existingId) {
            e.preventDefault();
            if (!window.tsAuth.hasRole("manager")) return;
            var list = window.tsDB.get("savingsGoals") || [];
            var nama = (document.getElementById("f-sav-nama").value || "").trim();
            var lokasi = (document.getElementById("f-sav-loc").value || "").trim();
            var target = Math.max(1, parseInt(document.getElementById("f-sav-target").value, 10) || 0);
            var icon = (document.getElementById("f-sav-ico") || {}).value || "🏦";
            var targetDate = (document.getElementById("f-sav-due") || {}).value || "";
            var note = ((document.getElementById("f-sav-note") || {}).value || "").trim();
            var me = window.tsAuth.getUser();

            if (!nama || !lokasi) {
                window.tsApp.toast("Nama pos dan lokasi dana wajib diisi.", "error");
                return;
            }

            if (existingId) {
                var idx = list.findIndex(function(x) { return x && x.id === existingId; });
                if (idx !== -1) {
                    list[idx] = Object.assign({}, list[idx], {
                        icon: icon,
                        nama: nama,
                        lokasi: lokasi,
                        target: target,
                        targetDate: targetDate,
                        note: note,
                        updatedAt: getNowTimestamp()
                    });
                }
            } else {
                var initAmt = Math.max(0, parseInt((document.getElementById("f-sav-init") || {}).value, 10) || 0);
                var initHistory = [];
                if (initAmt > 0) {
                    initHistory.push({
                        id: "stx_" + Date.now(),
                        date: window.tsApp.getTodayISO(),
                        type: "IN",
                        amount: initAmt,
                        note: "Saldo awal tabungan",
                        by: me ? me.nama : "Manager"
                    });
                }
                list.unshift({
                    id: "sav_" + Date.now(),
                    icon: icon,
                    nama: nama,
                    lokasi: lokasi,
                    target: target,
                    balance: initAmt,
                    targetDate: targetDate,
                    note: note,
                    history: initHistory,
                    createdAt: getNowTimestamp()
                });
            }

            window.tsDB.set("savingsGoals", list);
            window.tsDB.logAudit(existingId ? "Edit Pos Tabungan" : "Buat Pos Tabungan", nama + " (" + lokasi + ") • Target " + window.tsApp.formatRupiah(target));
            window.tsApp.closeModal("modal-ts-dynamic");
            window.tsApp.toast("✅ Pos tabungan \"" + nama + "\" tersimpan!", "success");
            rerender();
        },

        deleteSavingsGoal: function(goalId) {
            if (!window.tsAuth.hasRole("manager")) return;
            var list = window.tsDB.get("savingsGoals") || [];
            var g = list.find(function(x) { return x && x.id === goalId; });
            if (!g) return;
            window.tsApp.dialog("confirm", "🗑️ Hapus Pos Tabungan?", "Hapus permanen pos tabungan \"" + g.nama + "\" beserta riwayat mutasinya?", "", function(ok) {
                if (!ok) return;
                window.tsDB.set("savingsGoals", list.filter(function(x) { return x && x.id !== goalId; }));
                window.tsDB.logAudit("Hapus Pos Tabungan", g.nama + " (" + g.lokasi + ")");
                window.tsApp.closeModal("modal-ts-dynamic");
                window.tsApp.toast("Pos tabungan dihapus.", "");
                rerender();
            });
        },

        openSavingsTxModal: function(goalId, txType) {
            if (!window.tsAuth.hasRole("manager")) return;
            var g = (window.tsDB.get("savingsGoals") || []).find(function(x) { return x && x.id === goalId; });
            if (!g) return;
            var esc = window.tsApp.escapeHtml;
            var rp = window.tsApp.formatRupiah;
            var isAdd = (txType !== "OUT");
            var sisa = Math.max(0, (Number(g.target) || 0) - (Number(g.balance) || 0));

            var quickAddHtml = isAdd
                ? '<div style="display:flex; gap:5px; flex-wrap:wrap; margin-top:6px;">' +
                    [100000, 250000, 500000, 1000000].map(function(n) {
                        return '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="var i=document.getElementById(\'f-stx-amt\'); if(i) i.value=' + n + ';">+' + rp(n) + '</button>';
                    }).join("") +
                    (sisa > 0 ? '<button type="button" class="ts-btn ts-btn-gold ts-btn-xs" onclick="var i=document.getElementById(\'f-stx-amt\'); if(i) i.value=' + sisa + ';">🎯 Genapkan Target (' + rp(sisa) + ')</button>' : '') +
                  '</div>'
                : '';

            var html =
                '<form onsubmit="window.tsSpp.commitSavingsTx(event, \'' + esc(g.id) + '\', \'' + (isAdd ? "IN" : "OUT") + '\')">' +
                    '<div style="background:var(--ts-cream); border:1px solid var(--ts-border); border-radius:12px; padding:11px 14px; margin-bottom:12px; font-size:12.5px;">' +
                        '<div><strong>' + esc(g.icon || "🏦") + ' ' + esc(g.nama) + '</strong> • <span class="ts-badge ts-badge-blue">📍 ' + esc(g.lokasi) + '</span></div>' +
                        '<div style="margin-top:4px;">Saldo Saat Ini: <b style="color:#116D54;">' + rp(g.balance || 0) + '</b> / Target: <b>' + rp(g.target || 0) + '</b></div>' +
                    '</div>' +
                    '<div class="portal-form-grid">' +
                        '<div class="ts-form-group"><label class="ts-label">Tanggal *</label><input type="date" id="f-stx-date" class="ts-input" value="' + window.tsApp.getTodayISO() + '" required></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Nominal (Rp) *</label><input type="number" id="f-stx-amt" class="ts-input" min="1" step="1" ' + (!isAdd ? ('max="' + Math.max(0, Number(g.balance) || 0) + '"') : '') + ' required placeholder="Contoh: 500000"></div>' +
                        '<div class="ts-form-group full-span" style="margin-top:-6px;">' + quickAddHtml + '</div>' +
                        '<div class="ts-form-group full-span"><label class="ts-label">Keterangan</label><input type="text" id="f-stx-note" class="ts-input" placeholder="' + (isAdd ? "Misal: Sisihan laba bersih bulan ini" : "Misal: Pembelian unit AC ruang Floria") + '"></div>' +
                    '</div>' +
                    '<div style="display:flex; justify-content:flex-end; gap:8px; margin-top:10px;">' +
                        '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsApp.closeModal(\'modal-ts-dynamic\')">Batal</button>' +
                        '<button type="submit" class="ts-btn ' + (isAdd ? "ts-btn-success" : "ts-btn-danger") + ' ts-btn-sm">' + (isAdd ? "➕ Simpan Tambah Dana" : "➖ Catat Penarikan") + '</button>' +
                    '</div>' +
                '</form>';

            window.tsApp.openDynamicModal(isAdd ? "➕ Tambah Dana Tabungan" : "➖ Tarik Dana Tabungan", html, 520);
            setTimeout(function() { var i = document.getElementById("f-stx-amt"); if (i) i.focus(); }, 60);
        },

        commitSavingsTx: function(e, goalId, txType) {
            e.preventDefault();
            if (!window.tsAuth.hasRole("manager")) return;
            var list = window.tsDB.get("savingsGoals") || [];
            var g = list.find(function(x) { return x && x.id === goalId; });
            if (!g) return;

            var amt = Math.max(0, parseInt((document.getElementById("f-stx-amt") || {}).value, 10) || 0);
            var dateVal = (document.getElementById("f-stx-date") || {}).value || window.tsApp.getTodayISO();
            var noteVal = ((document.getElementById("f-stx-note") || {}).value || "").trim();
            if (amt <= 0) { window.tsApp.toast("Nominal harus lebih dari 0.", "error"); return; }

            var curBal = Number(g.balance) || 0;
            if (txType === "OUT" && amt > curBal) {
                window.tsApp.toast("Nominal penarikan melebihi saldo tabungan saat ini (" + window.tsApp.formatRupiah(curBal) + ").", "error");
                return;
            }

            var me = window.tsAuth.getUser();
            if (!Array.isArray(g.history)) g.history = [];
            g.history.unshift({
                id: "stx_" + Date.now(),
                date: dateVal,
                type: txType,
                amount: amt,
                note: noteVal || (txType === "IN" ? "Tambah dana tabungan" : "Penarikan dana tabungan"),
                by: me ? me.nama : "Manager"
            });
            g.balance = txType === "IN" ? (curBal + amt) : Math.max(0, curBal - amt);
            g.updatedAt = getNowTimestamp();

            window.tsDB.set("savingsGoals", list);
            window.tsDB.logAudit(txType === "IN" ? "Setor Tabungan" : "Tarik Tabungan", g.nama + " (" + g.lokasi + "): " + (txType === "IN" ? "+" : "-") + window.tsApp.formatRupiah(amt));
            window.tsApp.closeModal("modal-ts-dynamic");
            window.tsApp.toast((txType === "IN" ? "✅ Berhasil menambah " : "➖ Penarikan ") + window.tsApp.formatRupiah(amt) + " pada " + g.nama + "!", "success");
            rerender();
        },

        openSavingsHistoryModal: function(goalId) {
            if (!window.tsAuth.hasRole("manager")) return;
            var g = (window.tsDB.get("savingsGoals") || []).find(function(x) { return x && x.id === goalId; });
            if (!g) return;
            var esc = window.tsApp.escapeHtml;
            var rp = window.tsApp.formatRupiah;
            var hist = Array.isArray(g.history) ? g.history : [];
            var pct = g.target > 0 ? Math.min(100, Math.round(((Number(g.balance) || 0) / Number(g.target)) * 100)) : 0;

            var rows = hist.map(function(tx, idx) {
                var isIn = tx.type !== "OUT";
                return '<tr>' +
                    '<td>' + (idx + 1) + '</td>' +
                    '<td style="white-space:nowrap;">' + window.tsApp.formatTanggalIndo(tx.date) + '</td>' +
                    '<td><span class="ts-badge ' + (isIn ? "ts-badge-green" : "ts-badge-red") + '">' + (isIn ? "➕ Setor" : "➖ Tarik") + '</span></td>' +
                    '<td style="font-weight:800; color:' + (isIn ? "#116D54" : "#B83227") + ';">' + (isIn ? "+" : "-") + rp(tx.amount) + '</td>' +
                    '<td style="font-size:12px;">' + esc(tx.note || "-") + '<div class="ts-text-muted" style="font-size:10.5px;">Oleh: ' + esc(tx.by || "Manager") + '</div></td>' +
                    '<td><button type="button" class="ts-btn ts-btn-danger ts-btn-xs" onclick="window.tsSpp.deleteSavingsTx(\'' + esc(g.id) + '\', \'' + esc(tx.id) + '\')" title="Hapus & koreksi saldo">🗑️</button></td>' +
                '</tr>';
            }).join("");

            var html =
                '<div style="background:var(--ts-cream); border:1px solid var(--ts-border); border-radius:12px; padding:12px 14px; margin-bottom:12px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">' +
                    '<div><strong>' + esc(g.icon || "🏦") + ' ' + esc(g.nama) + '</strong> • <span class="ts-badge ts-badge-blue">📍 ' + esc(g.lokasi) + '</span>' +
                    '<div style="font-size:12px; margin-top:3px;">Terkumpul: <b style="color:#116D54;">' + rp(g.balance || 0) + '</b> / Target <b>' + rp(g.target || 0) + '</b> (' + pct + '%)</div></div>' +
                    '<div style="display:flex; gap:6px;"><button type="button" class="ts-btn ts-btn-success ts-btn-xs" onclick="window.tsSpp.openSavingsTxModal(\'' + esc(g.id) + '\', \'IN\')">➕ Tambah Dana</button><button type="button" class="ts-btn ts-btn-danger ts-btn-xs" onclick="window.tsSpp.openSavingsTxModal(\'' + esc(g.id) + '\', \'OUT\')">➖ Tarik</button></div>' +
                '</div>' +
                '<div class="ts-table-wrap"><table class="ts-table"><thead><tr><th>No</th><th>Tanggal</th><th>Jenis</th><th>Nominal</th><th>Keterangan</th><th>Aksi</th></tr></thead><tbody>' +
                (rows || '<tr><td colspan="6" class="ts-text-center ts-text-muted" style="padding:20px;">Belum ada riwayat transaksi tabungan.</td></tr>') +
                '</tbody></table></div>';

            window.tsApp.openDynamicModal("📜 Riwayat Tabungan — " + esc(g.nama), html, 700);
        },

        deleteSavingsTx: function(goalId, txId) {
            if (!window.tsAuth.hasRole("manager")) return;
            var self = this;
            window.tsApp.dialog("confirm", "Hapus Transaksi Tabungan?", "Saldo pos tabungan akan otomatis disesuaikan kembali. Lanjutkan?", "", function(ok) {
                if (!ok) return;
                var list = window.tsDB.get("savingsGoals") || [];
                var g = list.find(function(x) { return x && x.id === goalId; });
                if (!g || !Array.isArray(g.history)) return;
                var tx = g.history.find(function(t) { return t && t.id === txId; });
                if (!tx) return;
                g.history = g.history.filter(function(t) { return t && t.id !== txId; });
                var cur = Number(g.balance) || 0;
                g.balance = tx.type === "OUT" ? (cur + (Number(tx.amount) || 0)) : Math.max(0, cur - (Number(tx.amount) || 0));
                window.tsDB.set("savingsGoals", list);
                window.tsApp.toast("Transaksi dihapus & saldo disesuaikan.", "");
                rerender();
                self.openSavingsHistoryModal(goalId);
            });
        }
    };

    function formatCompactRp(num) {
        var n = Number(num) || 0;
        var sign = n < 0 ? "-" : "";
        var abs = Math.abs(n);
        if (abs >= 1000000) return sign + (abs / 1000000).toFixed(1).replace(".0", "") + "jt";
        if (abs >= 1000) return sign + Math.round(abs / 1000) + "rb";
        return sign + abs;
    }

    function buildGrowthChartHtml(activeMonthKey) {
        var closings = window.tsDB.get("monthlyClosings") || {};
        var monthSet = {};
        Object.keys(closings).forEach(function(k) { monthSet[k] = true; });
        monthSet[activeMonthKey] = true;

        var keys = Object.keys(monthSet).sort();
        if (keys.length > 6) keys = keys.slice(keys.length - 6);

        var series = keys.map(function(mk) {
            if (closings[mk]) {
                return {
                    monthKey: mk,
                    label: formatMonthLabel(mk).split(" ")[0].slice(0, 3) + " " + mk.slice(2, 4),
                    income: Number(closings[mk].totalIncome) || 0,
                    expense: Number(closings[mk].totalExpense) || 0,
                    net: Number(closings[mk].netIncome) || 0,
                    closed: true
                };
            }
            var live = window.tsSpp.getMonthLedgerData(mk);
            return {
                monthKey: mk,
                label: formatMonthLabel(mk).split(" ")[0].slice(0, 3) + " " + mk.slice(2, 4),
                income: live.totalIncome,
                expense: live.totalExpense,
                net: live.netIncome,
                closed: false
            };
        });

        // Hitung pertumbuhan/penurunan pendapatan bersih bulan terakhir vs bulan sebelumnya
        var growthBadge = '<span class="ts-badge ts-badge-brown">Belum ada pembanding bulan sebelumnya</span>';
        if (series.length >= 2) {
            var curNet = series[series.length - 1].net;
            var prevNet = series[series.length - 2].net;
            var diff = curNet - prevNet;
            var pct = prevNet !== 0 ? Math.round((diff / Math.abs(prevNet)) * 100) : (curNet > 0 ? 100 : 0);
            if (diff > 0) {
                growthBadge = '<span class="ts-badge ts-badge-green">📈 Pertumbuhan Naik +' + pct + '% (+' + window.tsApp.formatRupiah(diff) + ')</span>';
            } else if (diff < 0) {
                growthBadge = '<span class="ts-badge ts-badge-red">📉 Penurunan ' + pct + '% (' + window.tsApp.formatRupiah(diff) + ')</span>';
            } else {
                growthBadge = '<span class="ts-badge ts-badge-orange">➖ Stabil (0%) vs bulan lalu</span>';
            }
        }

        // Bangun Grafik SVG Responsif (Batang Pemasukan & Pengeluaran + Garis Tren Pendapatan Bersih)
        var svgW = 720, svgH = 230;
        var padL = 56, padR = 24, padT = 26, padB = 38;
        var plotW = svgW - padL - padR;
        var plotH = svgH - padT - padB;

        var maxVal = 500000;
        var minVal = 0;
        series.forEach(function(pt) {
            if (pt.income > maxVal) maxVal = pt.income;
            if (pt.expense > maxVal) maxVal = pt.expense;
            if (pt.net > maxVal) maxVal = pt.net;
            if (pt.net < minVal) minVal = pt.net;
        });
        maxVal = Math.ceil(maxVal / 250000) * 250000;
        if (minVal < 0) minVal = Math.floor(minVal / 250000) * 250000;
        var span = Math.max(1, maxVal - minVal);

        function yPos(val) {
            return padT + ((maxVal - val) / span) * plotH;
        }

        var zeroY = yPos(0);
        var gridLines = "";
        for (var g = 0; g <= 4; g++) {
            var gv = minVal + (span * g / 4);
            var gy = yPos(gv);
            gridLines += '<line x1="' + padL + '" y1="' + gy.toFixed(1) + '" x2="' + (svgW - padR) + '" y2="' + gy.toFixed(1) + '" stroke="#EFE3D5" stroke-dasharray="4 4"/>';
            gridLines += '<text x="' + (padL - 8) + '" y="' + (gy + 4).toFixed(1) + '" text-anchor="end" font-size="10" fill="#6E5A4B">' + formatCompactRp(gv) + '</text>';
        }

        var stepX = plotW / Math.max(1, series.length);
        var barsHtml = "";
        var linePoints = [];
        var dotsHtml = "";

        series.forEach(function(pt, idx) {
            var cx = padL + stepX * idx + stepX / 2;
            var barW = Math.min(26, stepX * 0.24);

            // Batang Pemasukan (Hijau)
            var hIn = Math.max(2, zeroY - yPos(pt.income));
            barsHtml += '<rect x="' + (cx - barW - 2).toFixed(1) + '" y="' + (zeroY - hIn).toFixed(1) + '" width="' + barW.toFixed(1) + '" height="' + hIn.toFixed(1) + '" rx="4" fill="#1D9A78" opacity="0.82"/>';

            // Batang Pengeluaran (Coral)
            var hOut = Math.max(2, zeroY - yPos(pt.expense));
            barsHtml += '<rect x="' + (cx + 2).toFixed(1) + '" y="' + (zeroY - hOut).toFixed(1) + '" width="' + barW.toFixed(1) + '" height="' + hOut.toFixed(1) + '" rx="4" fill="#EA5B4F" opacity="0.82"/>';

            // Titik Tren Pendapatan Bersih (Oranye/Cokelat)
            var ny = yPos(pt.net);
            linePoints.push(cx.toFixed(1) + "," + ny.toFixed(1));
            dotsHtml += '<circle cx="' + cx.toFixed(1) + '" cy="' + ny.toFixed(1) + '" r="5.5" fill="#F58A1F" stroke="#5C371C" stroke-width="2"/>';
            dotsHtml += '<text x="' + cx.toFixed(1) + '" y="' + (ny - 9).toFixed(1) + '" text-anchor="middle" font-size="10.5" font-weight="800" fill="#5C371C">' + formatCompactRp(pt.net) + '</text>';

            // Label Bulan Bawah
            barsHtml += '<text x="' + cx.toFixed(1) + '" y="' + (svgH - 14) + '" text-anchor="middle" font-size="11" font-weight="700" fill="#5C371C">' + pt.label + (pt.closed ? ' 🔒' : '') + '</text>';
        });

        var polylineHtml = linePoints.length > 1
            ? '<polyline fill="none" stroke="#F58A1F" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" points="' + linePoints.join(" ") + '"/>'
            : '';

        return '' +
            '<div class="ledger-chart-box">' +
                '<div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; margin-bottom:12px;">' +
                    '<div>' +
                        '<h3 style="margin:0; font-size:16.5px;">📈 Grafik Pertumbuhan &amp; Penurunan Pendapatan Bulanan</h3>' +
                        '<div class="ts-text-muted" style="font-size:11.5px;">Perbandingan Pemasukan, Pengeluaran, dan Pendapatan Bersih (Tutup Buku ditandai 🔒).</div>' +
                    '</div>' +
                    growthBadge +
                '</div>' +
                '<svg class="ledger-chart-svg" viewBox="0 0 ' + svgW + ' ' + svgH + '" role="img" aria-label="Grafik Pendapatan Bulanan">' +
                    gridLines +
                    '<line x1="' + padL + '" y1="' + zeroY.toFixed(1) + '" x2="' + (svgW - padR) + '" y2="' + zeroY.toFixed(1) + '" stroke="#8B5A2B" stroke-width="1.2"/>' +
                    barsHtml + polylineHtml + dotsHtml +
                '</svg>' +
                '<div style="display:flex; justify-content:center; gap:16px; flex-wrap:wrap; margin-top:8px; font-size:11.5px; font-weight:700; color:var(--ts-brown);">' +
                    '<span><i style="display:inline-block; width:11px; height:11px; background:#1D9A78; border-radius:3px; margin-right:5px;"></i>Pemasukan</span>' +
                    '<span><i style="display:inline-block; width:11px; height:11px; background:#EA5B4F; border-radius:3px; margin-right:5px;"></i>Pengeluaran</span>' +
                    '<span><i style="display:inline-block; width:11px; height:11px; background:#F58A1F; border-radius:50%; margin-right:5px;"></i>Tren Pendapatan Bersih</span>' +
                '</div>' +
            '</div>';
    }

    function renderLedgerManagerView(monthKey) {
        var esc = window.tsApp.escapeHtml;
        var rp = window.tsApp.formatRupiah;
        var ledger = window.tsSpp.getMonthLedgerData(monthKey);
        var isClosed = Boolean(ledger.closingRecord);

        var filteredEntries = ledger.entries.filter(function(e) {
            return _ledgerFilterType === "ALL" || e.type === _ledgerFilterType;
        });

        var closedBannerHtml = isClosed
            ? '<div class="ledger-closed-banner">' +
                '<span>🔒 <b>Tutup Buku ' + esc(formatMonthLabel(monthKey)) + ' Selesai</b> pada ' + esc(ledger.closingRecord.closedAt) + ' oleh ' + esc(ledger.closingRecord.closedBy) + ' (Pendapatan Bersih: ' + rp(ledger.closingRecord.netIncome) + ')</span>' +
                '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsSpp.reopenMonthlyBook(\'' + esc(monthKey) + '\')">🔓 Buka Kunci</button>' +
              '</div>'
            : '';

        var rowsHtml = filteredEntries.map(function(e, idx) {
            var isIn = e.type === "IN";
            return '<tr>' +
                '<td>' + (idx + 1) + '</td>' +
                '<td style="white-space:nowrap;">' + window.tsApp.formatTanggalIndo(e.date) + '</td>' +
                '<td><span class="ts-badge ' + (isIn ? "ts-badge-green" : "ts-badge-red") + '">' + esc(e.kategori) + '</span></td>' +
                '<td>' + esc(e.keterangan) + '<div class="ts-text-muted" style="font-size:11px;">Oleh: ' + esc(e.by) + '</div></td>' +
                '<td style="text-align:right;">' + (isIn ? '<span class="ledger-amt-in">+' + rp(e.amount) + '</span>' : '-') + '</td>' +
                '<td style="text-align:right;">' + (!isIn ? '<span class="ledger-amt-out">-' + rp(e.amount) + '</span>' : '-') + '</td>' +
                '<td style="text-align:right; font-weight:800; color:' + (e.saldoBerjalan >= 0 ? "var(--ts-brown)" : "#B83227") + ';">' + rp(e.saldoBerjalan) + '</td>' +
                '<td>' +
                    (e.deletable && !isClosed
                        ? '<button type="button" class="ts-btn ts-btn-danger ts-btn-xs" onclick="window.tsSpp.deleteKasTransaksi(\'' + esc(e.source) + '\', \'' + esc(e.id) + '\')">🗑️</button>'
                        : '<span class="ts-text-muted" style="font-size:11px;">' + (e.source === "SPP" ? "Auto SPP" : "Terkunci") + '</span>') +
                '</td>' +
            '</tr>';
        }).join("");

        // Riwayat Arsip Tutup Buku
        var closings = window.tsDB.get("monthlyClosings") || {};
        var closingKeys = Object.keys(closings).sort().reverse();
        var closingRows = closingKeys.map(function(k, idx) {
            var c = closings[k];
            return '<tr>' +
                '<td>' + (idx + 1) + '</td>' +
                '<td><strong>' + esc(formatMonthLabel(k)) + '</strong></td>' +
                '<td class="ledger-amt-in">' + rp(c.totalIncome) + '</td>' +
                '<td class="ledger-amt-out">' + rp(c.totalExpense) + '</td>' +
                '<td><strong style="color:' + (c.netIncome >= 0 ? "#116D54" : "#B83227") + ';">' + rp(c.netIncome) + '</strong></td>' +
                '<td style="font-size:12px;">' + esc(c.closedAt || "-") + ' • ' + esc(c.closedBy || "-") + '</td>' +
                '<td><button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsSpp.setFilter(\'' + esc(k) + '\', null, null, null)">👁️ Lihat</button></td>' +
            '</tr>';
        }).join("");

        return '' +
            closedBannerHtml +
            '<div class="portal-kpi-grid">' +
                '<div class="portal-kpi-card teal"><div class="portal-kpi-label">Total Pemasukan (' + esc(formatMonthLabel(monthKey)) + ')</div><div class="portal-kpi-value">' + rp(ledger.totalIncome) + '</div><div class="portal-kpi-sub">SPP: ' + rp(ledger.totalSpp) + ' • Lain: ' + rp(ledger.totalOtherIn) + '</div></div>' +
                '<div class="portal-kpi-card coral"><div class="portal-kpi-label">Total Pengeluaran</div><div class="portal-kpi-value">' + rp(ledger.totalExpense) + '</div><div class="portal-kpi-sub">Honor, Wi-Fi, ATK &amp; operasional</div></div>' +
                '<div class="portal-kpi-card ' + (ledger.netIncome >= 0 ? "brown" : "coral") + '"><div class="portal-kpi-label">Pendapatan Bersih Bulan Ini</div><div class="portal-kpi-value">' + rp(ledger.netIncome) + '</div><div class="portal-kpi-sub">Pemasukan dikurangi Pengeluaran</div></div>' +
                '<div class="portal-kpi-card blue"><div class="portal-kpi-label">Status Pembukuan</div><div class="portal-kpi-value">' + (isClosed ? "🔒 Ditutup" : "📂 Berjalan") + '</div><div class="portal-kpi-sub">' + ledger.entries.length + ' transaksi tercatat</div></div>' +
            '</div>' +

            buildGrowthChartHtml(monthKey) +

            '<div class="portal-toolbar">' +
                '<div class="portal-toolbar-filters">' +
                    '<input type="month" class="ts-input" value="' + esc(monthKey) + '" onchange="window.tsSpp.setFilter(this.value, null, null, null)">' +
                    '<select class="ts-select" onchange="window.tsSpp.setLedgerFilterType(this.value)">' +
                        '<option value="ALL"' + (_ledgerFilterType === "ALL" ? " selected" : "") + '>📋 Semua Transaksi</option>' +
                        '<option value="IN"' + (_ledgerFilterType === "IN" ? " selected" : "") + '>🟢 Hanya Pemasukan</option>' +
                        '<option value="OUT"' + (_ledgerFilterType === "OUT" ? " selected" : "") + '>🔴 Hanya Pengeluaran</option>' +
                    '</select>' +
                '</div>' +
                '<div class="portal-toolbar-actions">' +
                    '<button type="button" class="ts-btn ts-btn-danger ts-btn-sm" ' + (isClosed ? "disabled" : "") + ' onclick="window.tsSpp.openFormKasTransaksi(\'OUT\')">➖ Catat Pengeluaran</button>' +
                    '<button type="button" class="ts-btn ts-btn-success ts-btn-sm" ' + (isClosed ? "disabled" : "") + ' onclick="window.tsSpp.openFormKasTransaksi(\'IN\')">➕ Pemasukan Lain</button>' +
                    '<button type="button" class="ts-btn ts-btn-gold ts-btn-sm" ' + (isClosed ? "disabled" : "") + ' onclick="window.tsSpp.closeMonthlyBook()">🔒 Tutup Buku Bulan Ini</button>' +
                    '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" ' + (isClosed ? "disabled" : "") + ' onclick="window.tsImport && window.tsImport.openModal(\'bukubesar\')">📥 Import Excel/PDF</button>' +
                    '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsSpp.exportLedgerCsv()">📊 CSV</button>' +
                '</div>' +
            '</div>' +

            '<div class="ts-table-wrap" style="margin-bottom:22px;">' +
                '<table class="ts-table">' +
                    '<thead><tr><th>No</th><th>Tanggal</th><th>Kategori</th><th>Keterangan</th><th style="text-align:right;">Pemasukan</th><th style="text-align:right;">Pengeluaran</th><th style="text-align:right;">Saldo</th><th>Aksi</th></tr></thead>' +
                    '<tbody>' + (rowsHtml || '<tr><td colspan="8" class="ts-text-center" style="padding:24px; color:var(--ts-muted);">Belum ada transaksi di bulan ' + esc(formatMonthLabel(monthKey)) + '.</td></tr>') + '</tbody>' +
                '</table>' +
            '</div>' +

            '<h3 style="margin:0 0 10px; font-size:16px;">🗄️ Arsip Tutup Buku Bulanan (' + closingKeys.length + ' Bulan)</h3>' +
            '<div class="ts-table-wrap">' +
                '<table class="ts-table">' +
                    '<thead><tr><th>No</th><th>Periode Bulan</th><th>Total Pemasukan</th><th>Total Pengeluaran</th><th>Pendapatan Bersih</th><th>Waktu Tutup Buku</th><th>Aksi</th></tr></thead>' +
                    '<tbody>' + (closingRows || '<tr><td colspan="7" class="ts-text-center" style="padding:20px;">Belum ada arsip tutup buku.</td></tr>') + '</tbody>' +
                '</table>' +
            '</div>';
    }

    function renderHonorTutorView(monthKey) {
        var esc = window.tsApp.escapeHtml;
        var rp = window.tsApp.formatRupiah;
        var recap = window.tsSpp.getHonorRecapData(monthKey);

        var rowsHtml = recap.items.map(function(it, idx) {
            var isMonthly = it.payType === "monthly";
            var roleLbl = it.role === "admin" ? "Admin" : (it.role === "fulltimer" ? "Full Timer" : "Tutor");
            var roleBadgeCls = isMonthly ? "ts-badge-blue" : "ts-badge-brown";

            var subInfoHtml = "";
            var skemaColHtml = "";
            var pokokColHtml = "";

            if (isMonthly) {
                subInfoHtml = '<div class="ts-text-muted" style="font-size:11px;">Skema: Gaji Tetap per Bulan (Tidak per sesi)</div>';
                skemaColHtml = '<div><span class="ts-badge ts-badge-blue">💼 Gaji Bulanan</span></div>' +
                    '<div class="ts-text-muted" style="font-size:11px; margin-top:3px;">Check-in: <b>' + it.checkinDays + ' hari</b></div>';
                pokokColHtml =
                    '<input type="number" class="ts-input" style="width:128px; padding:5px 8px; font-size:12px; font-weight:700;" min="0" step="50000" value="' + it.baseAmount + '" ' +
                    (it.payout ? 'disabled title="Sudah dicatat di Buku Besar"' : 'title="Ubah gaji pokok bulanan karyawan ini"') +
                    ' onchange="window.tsSpp.updateMonthlySalary(\'' + esc(it.username) + '\', this.value, \'' + esc(monthKey) + '\')">';
            } else {
                var rates = {
                    Reguler: window.tsDB.getStaffHonorRate(it.username, "Reguler"),
                    Privat: window.tsDB.getStaffHonorRate(it.username, "Privat"),
                    Intensif: window.tsDB.getStaffHonorRate(it.username, "Intensif")
                };
                var breakdownParts = [];
                if (it.breakdown.Reguler > 0) breakdownParts.push("Reg: " + it.breakdown.Reguler);
                if (it.breakdown.Privat > 0) breakdownParts.push("Priv: " + it.breakdown.Privat);
                if (it.breakdown.Intensif > 0) breakdownParts.push("Int: " + it.breakdown.Intensif);

                subInfoHtml = '<div class="ts-text-muted" style="font-size:11px;">Tarif/Sesi: Reg ' + rp(rates.Reguler) + ' • Priv ' + rp(rates.Privat) + ' • Int ' + rp(rates.Intensif) + '</div>';
                skemaColHtml = '<div><b>' + it.totalSesi + ' Sesi</b> <span class="ts-badge ts-badge-green" style="font-size:10px;">' + it.fullCnt + 'x 1.0</span>' + (it.halfCnt > 0 ? ' <span class="ts-badge ts-badge-orange" style="font-size:10px;">' + it.halfCnt + 'x 0.5</span>' : '') + '</div>' +
                    '<div class="ts-text-muted" style="font-size:11px;">' + (breakdownParts.length > 0 ? breakdownParts.join(" • ") : "Belum ada sesi") + '</div>';
                pokokColHtml = '<strong style="color:var(--ts-brown);">' + rp(it.baseAmount) + '</strong>';
            }

            return '<tr>' +
                '<td>' + (idx + 1) + '</td>' +
                '<td><strong>' + esc(it.nama) + '</strong> <span class="ts-badge ' + roleBadgeCls + '" style="font-size:10px;">' + roleLbl + '</span>' + subInfoHtml + '</td>' +
                '<td>' + skemaColHtml + '</td>' +
                '<td>' + pokokColHtml + '</td>' +
                '<td>' +
                    '<input type="number" class="ts-input" style="width:110px; padding:5px 8px; font-size:12px;" min="0" step="5000" value="' + (it.bonus > 0 ? it.bonus : '') + '" placeholder="Kosong" ' + (it.payout ? 'disabled title="Sudah dicatat di Buku Besar"' : 'title="Isi bonus (Rp). Kosongkan jika tidak ada bonus"') + ' onchange="window.tsSpp.updateHonorBonus(\'' + esc(it.username) + '\', this.value, \'' + esc(monthKey) + '\')">' +
                '</td>' +
                '<td>' +
                    '<strong style="color:var(--ts-brown); font-size:14px;">' + rp(it.totalHonor) + '</strong>' +
                    (it.bonus > 0 ? '<div class="ts-text-muted" style="font-size:10.5px;">Pokok ' + rp(it.baseAmount) + ' + Bonus ' + rp(it.bonus) + '</div>' : '') +
                '</td>' +
                '<td>' + (it.payout ? '<span class="ts-badge ts-badge-green">✅ Tercatat</span><div class="ts-text-muted" style="font-size:10.5px;">' + esc(it.payout.paidAt) + '</div>' : '<span class="ts-badge ts-badge-orange">⏳ Belum Dicatat</span>') + '</td>' +
                '<td><div style="display:flex; gap:5px; flex-wrap:wrap;">' +
                    '<button type="button" class="ts-btn ts-btn-brown ts-btn-xs" onclick="window.tsSpp.triggerPdfSlipHonor(\'' + esc(it.username) + '\', \'' + esc(monthKey) + '\')">🖨️ Slip PDF</button>' +
                    (!it.payout && it.totalHonor > 0 ? '<button type="button" class="ts-btn ts-btn-success ts-btn-xs" onclick="window.tsSpp.recordHonorToLedger(\'' + esc(it.username) + '\', \'' + esc(monthKey) + '\')">💸 Catat</button>' : '') +
                    '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsSiswaMutasi && window.tsSiswaMutasi.openFormTutor(\'' + esc(it.username) + '\')" title="Atur Gaji Bulanan / Tarif Sesi">⚙️</button>' +
                '</div></td>' +
            '</tr>';
        }).join("");

        return '' +
            '<div class="portal-kpi-grid">' +
                '<div class="portal-kpi-card brown"><div class="portal-kpi-label">Total Honor Karyawan (' + esc(formatMonthLabel(monthKey)) + ')</div><div class="portal-kpi-value">' + rp(recap.grandHonor) + '</div><div class="portal-kpi-sub">Pokok ' + rp(recap.grandBase) + (recap.grandBonus > 0 ? ' + Bonus ' + rp(recap.grandBonus) : '') + '</div></div>' +
                '<div class="portal-kpi-card teal"><div class="portal-kpi-label">Total Karyawan Aktif</div><div class="portal-kpi-value">' + recap.items.length + ' Orang</div><div class="portal-kpi-sub">Admin, Full Timer &amp; Tutor</div></div>' +
                '<div class="portal-kpi-card blue"><div class="portal-kpi-label">Sudah Masuk Buku Besar</div><div class="portal-kpi-value">' + recap.paidCount + ' / ' + recap.items.length + '</div><div class="portal-kpi-sub">Karyawan terbayar bulan ini</div></div>' +
                '<div class="portal-kpi-card"><div class="portal-kpi-label">Total Sesi Tutor Valid</div><div class="portal-kpi-value">' + recap.grandSesi + ' Sesi</div><div class="portal-kpi-sub">Sesi Cancel tidak dihitung</div></div>' +
            '</div>' +
            '<div class="portal-toolbar">' +
                '<div class="portal-toolbar-filters">' +
                    '<strong style="color:var(--ts-brown);">📅 Periode Honor:</strong>' +
                    '<input type="month" class="ts-input" value="' + esc(monthKey) + '" onchange="window.tsSpp.setFilter(this.value, null, null, null)">' +
                '</div>' +
                '<div class="portal-toolbar-actions">' +
                    '<button type="button" class="ts-btn ts-btn-brown ts-btn-sm" onclick="window.tsSpp.triggerPdfRekapHonor(\'' + esc(monthKey) + '\')">🖨️ Rekap Honor (PDF)</button>' +
                '</div>' +
            '</div>' +
            '<div class="ts-table-wrap">' +
                '<table class="ts-table">' +
                    '<thead><tr><th>No</th><th>Karyawan &amp; Skema</th><th>Rincian / Kehadiran</th><th>Gaji / Honor Pokok</th><th>Bonus (Rp)</th><th>Estimasi Honor</th><th>Status Buku Besar</th><th>Aksi</th></tr></thead>' +
                    '<tbody>' + (rowsHtml || '<tr><td colspan="8" class="ts-text-center" style="padding:24px;">Belum ada data karyawan aktif.</td></tr>') + '</tbody>' +
                '</table>' +
            '</div>';
    }

    function renderSppKhususView() {
        var esc = window.tsApp.escapeHtml;
        var rp = window.tsApp.formatRupiah;
        var isManager = window.tsAuth.hasRole("manager");
        var programs = window.tsDB.get("programs") || [];
        var progsMap = {};
        programs.forEach(function(p) { progsMap[p.id] = p; });

        var khususStudents = (window.tsDB.get("students") || []).filter(function(s) {
            return s.status === "Aktif" && Boolean(s.isBimbelKhusus);
        });
        var allK = window.tsDB.get("sppKhususRecords") || {};

        var paidTotal = 0, unpaidTotal = 0, paidCnt = 0, unpaidCnt = 0, reminderCnt = 0;

        var rowsData = khususStudents.map(function(s) {
            var progK = (typeof window.tsDB.getKhususStudentProgress === "function") ? window.tsDB.getKhususStudentProgress(s.id) : null;
            if (!progK) return null;

            // Pilih paket prioritas: paket belum lunas paling lama, atau paket aktif saat ini
            var targetPkg = progK.packages.find(function(p) { return !p.isPaid; }) || progK.activePkg;
            var rec = (allK[s.id] && allK[s.id][targetPkg.pkgKey]) ? allK[s.id][targetPkg.pkgKey] : null;
            var fin = computeRowFinancial(s, rec);

            if (fin.isPaid) { paidCnt++; paidTotal += fin.netTotal; }
            else { unpaidCnt++; unpaidTotal += fin.netTotal; }
            if (progK.needReminder) reminderCnt++;

            return { student: s, progK: progK, pkg: targetPkg, fin: fin };
        }).filter(Boolean);

        var filtered = rowsData.filter(function(item) {
            if (_khususFilterProgram !== "ALL" && item.student.programId !== _khususFilterProgram) return false;
            if (_khususSearch && item.student.nama.toLowerCase().indexOf(_khususSearch.toLowerCase()) === -1) return false;
            if (_khususFilterStatus === "PAID" && !item.fin.isPaid) return false;
            if (_khususFilterStatus === "UNPAID" && item.fin.isPaid) return false;
            if (_khususFilterStatus === "REMINDER" && !item.progK.needReminder) return false;
            return true;
        });

        var progOpts = '<option value="ALL">Semua Program</option>' + programs.map(function(p) {
            return '<option value="' + esc(p.id) + '"' + (_khususFilterProgram === p.id ? " selected" : "") + '>' + esc(p.nama) + '</option>';
        }).join("");

        var rowsHtml = filtered.map(function(item, idx) {
            var s = item.student, pkg = item.pkg, fin = item.fin, progK = item.progK;
            var prog = progsMap[s.programId];
            var pct = Math.min(100, Math.round((pkg.count / 12) * 100));
            var isLocked = (!fin.isPaid && fin.method === "Transfer" && !fin.proofFile);

            var proofHtml = "";
            if (fin.method === "Transfer") {
                var idCam = "sppk-cam-" + idx, idFile = "sppk-file-" + idx;
                proofHtml =
                    '<div style="display:flex; gap:4px; margin-top:4px; flex-wrap:wrap;">' +
                        '<input type="file" id="' + idCam + '" accept="image/*" capture="environment" style="display:none;" onchange="window.tsSpp.uploadKhususInlineProof(\'' + esc(s.id) + '\', \'' + esc(pkg.pkgKey) + '\', this)">' +
                        '<input type="file" id="' + idFile + '" accept="image/*,application/pdf" style="display:none;" onchange="window.tsSpp.uploadKhususInlineProof(\'' + esc(s.id) + '\', \'' + esc(pkg.pkgKey) + '\', this)">' +
                        (fin.proofFile
                            ? '<button type="button" class="ts-btn ts-btn-success ts-btn-xs" onclick="window.tsSpp.viewKhususProof(\'' + esc(s.id) + '\', \'' + esc(pkg.pkgKey) + '\')">🖼️ Bukti</button>'
                            : '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="document.getElementById(\'' + idCam + '\').click()">📸</button><button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="document.getElementById(\'' + idFile + '\').click()">📤 File</button>') +
                    '</div>';
            }

            return '<tr style="' + (progK.needReminder ? 'background:#FFF7EA;' : '') + '">' +
                '<td>' + (idx + 1) + '</td>' +
                '<td>' +
                    '<button type="button" class="spp-student-link" onclick="window.tsSpp.openKhususHistoryModal(\'' + esc(s.id) + '\')" title="Klik untuk riwayat semua paket">' + esc(s.nama) + '</button>' +
                    '<div class="ts-text-muted" style="font-size:11px;">' + esc(s.ortuNama) + ' • ' + esc(prog ? prog.nama : "-") + ' (' + esc(s.jenisKelas || "Reguler") + ')</div>' +
                    (progK.needReminder ? '<span class="ts-badge ts-badge-red" style="font-size:10px; margin-top:3px;">🔔 Pengingat SPP (' + progK.activePkg.count + '/12)</span>' : '') +
                '</td>' +
                '<td>' +
                    '<div><strong style="color:#5B21B6;">Paket ' + pkg.pkgNum + '</strong> • <span class="ts-badge ' + (pkg.count >= 11 ? 'ts-badge-orange' : 'ts-badge-blue') + '" style="font-size:10.5px;">' + pkg.count + ' / 12</span></div>' +
                    '<div class="portal-quota-bar" style="width:110px; height:6px;"><div class="portal-quota-fill ' + (pkg.count >= 11 ? 'warn' : '') + '" style="width:' + pct + '%;"></div></div>' +
                    '<div style="font-size:11.5px; font-weight:700; color:var(--ts-brown); margin-top:3px;">📅 ' + esc(pkg.periodLabel) + '</div>' +
                '</td>' +
                '<td>' + rp(fin.baseTarif) + '</td>' +
                '<td><input type="number" class="ts-input" style="width:90px; padding:5px 7px; font-size:12px;" min="0" step="5000" value="' + fin.discount + '" onchange="window.tsSpp.updateKhususInlineDiscount(\'' + esc(s.id) + '\', \'' + esc(pkg.pkgKey) + '\', this.value)"></td>' +
                '<td><strong style="color:var(--ts-brown);">' + rp(fin.netTotal) + '</strong></td>' +
                '<td>' +
                    '<select class="ts-select" style="width:108px; padding:5px 6px; font-size:12px; font-weight:700;" onchange="window.tsSpp.updateKhususInlineMethod(\'' + esc(s.id) + '\', \'' + esc(pkg.pkgKey) + '\', this.value)">' +
                        '<option value="Cash"' + (fin.method === "Cash" ? " selected" : "") + '>💵 Cash</option>' +
                        '<option value="QRIS"' + (fin.method === "QRIS" ? " selected" : "") + '>📱 QRIS</option>' +
                        '<option value="Transfer"' + (fin.method === "Transfer" ? " selected" : "") + '>🏦 Transfer</option>' +
                    '</select>' + proofHtml +
                '</td>' +
                '<td><button type="button" class="spp-check-btn' + (fin.isPaid ? ' paid' : '') + '" onclick="window.tsSpp.toggleKhususPaidQuick(\'' + esc(s.id) + '\', \'' + esc(pkg.pkgKey) + '\', false)">' + (fin.isPaid ? '✅ LUNAS' : '🧾 Bayar') + '</button></td>' +
                '<td style="font-size:11.5px; white-space:nowrap;">' +
                    (fin.isPaid
                        ? '<div>Masuk: <b style="color:#116D54;">' + rp(fin.cashReceived > 0 ? fin.cashReceived : fin.netTotal) + '</b></div>' +
                          '<div>Kembali: <b style="color:' + (fin.changeAmount > 0 ? '#C25E00' : 'var(--ts-muted)') + ';">' + rp(fin.changeAmount) + '</b></div>' +
                          '<div class="ts-text-muted" style="font-size:10.5px;">👤 ' + esc(fin.receivedBy) + ' • ' + esc(fin.paidAt) + '</div>'
                        : '<span class="ts-text-muted">Belum bayar</span>') +
                '</td>' +
                '<td><div style="display:flex; gap:4px; flex-wrap:wrap;">' +
                    '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsSpp.openEditKhususModal(\'' + esc(s.id) + '\', \'' + esc(pkg.pkgKey) + '\')" title="Edit Periode Bulan Awal-Akhir & Nominal">✏️</button>' +
                    (fin.isPaid ? '<button type="button" class="ts-btn ts-btn-success ts-btn-xs" onclick="window.tsSpp.runAutoKhususReceiptAndWa(\'' + esc(s.id) + '\', \'' + esc(pkg.pkgKey) + '\')" title="Kuitansi PDF">🧾</button>' : '<button type="button" class="ts-btn ts-btn-gold ts-btn-xs" onclick="window.tsSpp.sendKhususReminderWa(\'' + esc(s.id) + '\', \'' + esc(pkg.pkgKey) + '\')" title="Kirim Pengingat WA">💬 WA</button>') +
                '</div></td>' +
            '</tr>';
        }).join("");

        var kpiHtml = isManager
            ? '<div class="portal-kpi-grid">' +
                '<div class="portal-kpi-card brown"><div class="portal-kpi-label">Siswa Bimbel Khusus</div><div class="portal-kpi-value">' + khususStudents.length + ' Siswa</div><div class="portal-kpi-sub">Sistem paket 12x pertemuan</div></div>' +
                '<div class="portal-kpi-card coral"><div class="portal-kpi-label">Pengingat (≥ 11/12)</div><div class="portal-kpi-value">' + reminderCnt + ' Siswa</div><div class="portal-kpi-sub">Wajib diingatkan bayar SPP</div></div>' +
                '<div class="portal-kpi-card teal"><div class="portal-kpi-label">Paket Aktif Lunas</div><div class="portal-kpi-value">' + rp(paidTotal) + '</div><div class="portal-kpi-sub">' + paidCnt + ' paket lunas</div></div>' +
                '<div class="portal-kpi-card"><div class="portal-kpi-label">Tagihan Paket Belum Lunas</div><div class="portal-kpi-value">' + rp(unpaidTotal) + '</div><div class="portal-kpi-sub">' + unpaidCnt + ' paket berjalan</div></div>' +
              '</div>'
            : '';

        return '' +
            kpiHtml +
            '<div style="background:#F5F3FF; border:1px solid #C4B5FD; border-left:4px solid #7C3AED; border-radius:12px; padding:10px 14px; margin-bottom:12px; font-size:12px; color:#4C1D95;">' +
                '⭐ <b>SPP Bimbel Khusus (Per Paket 12x Pertemuan):</b> Rentang <b>Bulan Awal – Bulan Akhir</b> otomatis mengikuti tanggal pertemuan 1 s.d terakhir (bisa disesuaikan lewat tombol ✏️). Pembayaran otomatis masuk ke Buku Besar.' +
            '</div>' +
            '<div class="portal-toolbar">' +
                '<div class="portal-toolbar-filters">' +
                    '<select class="ts-select" onchange="window.tsSpp.setKhususFilter(this.value, null, null)">' + progOpts + '</select>' +
                    '<select class="ts-select" onchange="window.tsSpp.setKhususFilter(null, this.value, null)">' +
                        '<option value="ALL"' + (_khususFilterStatus === "ALL" ? " selected" : "") + '>Semua Status</option>' +
                        '<option value="REMINDER"' + (_khususFilterStatus === "REMINDER" ? " selected" : "") + '>🔔 Pengingat (≥ 11/12)</option>' +
                        '<option value="UNPAID"' + (_khususFilterStatus === "UNPAID" ? " selected" : "") + '>⏳ Belum Lunas</option>' +
                        '<option value="PAID"' + (_khususFilterStatus === "PAID" ? " selected" : "") + '>✅ Lunas</option>' +
                    '</select>' +
                    '<input type="text" id="ts-sppk-search-inp" class="ts-input" placeholder="🔍 Cari nama siswa khusus..." value="' + esc(_khususSearch) + '" oninput="window.tsSpp.onSearchKhususLive(this.value)">' +
                '</div>' +
            '</div>' +
            '<div class="ts-table-wrap"><table class="ts-table"><thead><tr><th>No</th><th>Siswa (Klik Riwayat Paket)</th><th>Paket &amp; Periode (Bulan Awal–Akhir)</th><th>Tarif</th><th>Diskon</th><th>Total</th><th>Metode</th><th>Centang</th><th>Penerima &amp; Tgl</th><th>Aksi</th></tr></thead><tbody>' +
            (rowsHtml || '<tr><td colspan="10" class="ts-text-center" style="padding:24px; color:var(--ts-muted);">Belum ada siswa aktif di Bimbel Khusus. Tambahkan siswa &amp; centang <b>Bimbel Khusus</b> di menu Jadwal &amp; Siswa.</td></tr>') +
            '</tbody></table></div>';
    }

    function renderTabunganManagerView() {
        var esc = window.tsApp.escapeHtml;
        var rp = window.tsApp.formatRupiah;
        var goals = window.tsDB.get("savingsGoals") || [];

        var totalBal = 0, totalTarget = 0, achievedCount = 0;
        var locSummary = {};
        goals.forEach(function(g) {
            if (!g) return;
            var bal = Math.max(0, Number(g.balance) || 0);
            var tgt = Math.max(1, Number(g.target) || 0);
            totalBal += bal;
            totalTarget += tgt;
            if (bal >= tgt) achievedCount++;
            var locKey = String(g.lokasi || "Lainnya").trim() || "Lainnya";
            locSummary[locKey] = (locSummary[locKey] || 0) + bal;
        });

        var overallPct = totalTarget > 0 ? Math.min(100, Math.round((totalBal / totalTarget) * 100)) : 0;
        var locKeys = Object.keys(locSummary).sort();
        if (_savingsLocationFilter !== "ALL" && locKeys.indexOf(_savingsLocationFilter) === -1) {
            _savingsLocationFilter = "ALL";
        }

        var locPillsHtml = locKeys.length > 0
            ? '<div style="background:#FFFBF6; border:1px solid var(--ts-border); border-radius:12px; padding:10px 14px; margin-bottom:14px; display:flex; align-items:center; gap:8px; flex-wrap:wrap;">' +
                '<strong style="font-size:12px; color:var(--ts-brown);">📍 Sebaran Lokasi Dana:</strong>' +
                locKeys.map(function(lk) {
                    var isAct = (_savingsLocationFilter === lk);
                    return '<button type="button" class="ts-btn ' + (isAct ? "ts-btn-primary" : "ts-btn-outline") + ' ts-btn-xs" onclick="window.tsSpp.setSavingsLocationFilter(\'' + window.tsApp.escapeJsStr(isAct ? "ALL" : lk) + '\')">' +
                        esc(lk) + ': <b>' + rp(locSummary[lk]) + '</b>' +
                    '</button>';
                }).join("") +
              '</div>'
            : '';

        var filtered = goals.filter(function(g) {
            if (!g) return false;
            if (_savingsLocationFilter !== "ALL" && String(g.lokasi || "Lainnya").trim() !== _savingsLocationFilter) return false;
            return true;
        });

        var cardsHtml = filtered.map(function(g) {
            var bal = Math.max(0, Number(g.balance) || 0);
            var tgt = Math.max(1, Number(g.target) || 1);
            var rawPct = (bal / tgt) * 100;
            var pct = Math.min(100, Math.round(rawPct));
            var isDone = bal >= tgt;
            var sisa = Math.max(0, tgt - bal);
            var barColor = isDone ? "#16A34A" : (pct >= 50 ? "#0284C7" : "#F58A1F");
            var histLen = Array.isArray(g.history) ? g.history.length : 0;

            return '<div class="portal-class-card" style="gap:11px;' + (isDone ? ' border-color:#16A34A; background:linear-gradient(180deg,#F0FDF4 0%,#FFFFFF 40%);' : '') + '">' +
                '<div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">' +
                    '<div style="min-width:0;">' +
                        '<div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap; margin-bottom:4px;">' +
                            '<span class="ts-badge ts-badge-blue" style="font-size:10.5px;">📍 ' + esc(g.lokasi || "-") + '</span>' +
                            (g.targetDate ? '<span class="ts-badge ts-badge-brown" style="font-size:10px;">🗓️ ' + window.tsApp.formatTanggalIndo(g.targetDate) + '</span>' : '') +
                        '</div>' +
                        '<h4 style="margin:0; font-size:16.5px; color:var(--ts-brown-dark);">' + esc(g.icon || "🏦") + ' ' + esc(g.nama) + '</h4>' +
                    '</div>' +
                    '<span class="ts-badge ' + (isDone ? "ts-badge-green" : "ts-badge-orange") + '" style="font-size:12px; font-weight:800; flex-shrink:0;">' + (isDone ? "🎉 100%" : (pct + "%")) + '</span>' +
                '</div>' +

                (g.note ? '<div class="ts-text-muted" style="font-size:12px;">' + esc(g.note) + '</div>' : '') +

                '<div style="background:var(--ts-bg); border:1px solid var(--ts-border); border-radius:12px; padding:11px 12px;">' +
                    '<div style="display:flex; justify-content:space-between; align-items:baseline; gap:8px; flex-wrap:wrap; margin-bottom:7px;">' +
                        '<div><div style="font-size:10.5px; font-weight:700; color:var(--ts-muted);">TERKUMPUL</div><strong style="font-size:18px; color:' + (isDone ? "#15803D" : "var(--ts-brown-dark)") + ';">' + rp(bal) + '</strong></div>' +
                        '<div style="text-align:right;"><div style="font-size:10.5px; font-weight:700; color:var(--ts-muted);">TARGET</div><strong style="font-size:14px; color:var(--ts-brown);">' + rp(tgt) + '</strong></div>' +
                    '</div>' +
                    '<div style="width:100%; height:11px; background:#E2E8F0; border-radius:999px; overflow:hidden;">' +
                        '<div style="width:' + pct + '%; height:100%; background:' + barColor + '; border-radius:999px; transition:width 0.25s ease;"></div>' +
                    '</div>' +
                    '<div style="display:flex; justify-content:space-between; align-items:center; font-size:11px; font-weight:700; margin-top:6px;">' +
                        '<span style="color:' + (isDone ? "#15803D" : "#64748B") + ';">' + (isDone ? "✅ Target Tercapai!" : ("Kurang " + rp(sisa) + " lagi")) + '</span>' +
                        '<span style="color:' + barColor + ';">' + pct + '% tercapai</span>' +
                    '</div>' +
                '</div>' +

                '<div style="display:flex; gap:6px; flex-wrap:wrap; margin-top:auto;">' +
                    '<button type="button" class="ts-btn ts-btn-success ts-btn-xs" style="flex:1;" onclick="window.tsSpp.openSavingsTxModal(\'' + esc(g.id) + '\', \'IN\')">➕ Tambah Dana</button>' +
                    '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsSpp.openSavingsTxModal(\'' + esc(g.id) + '\', \'OUT\')">➖ Tarik</button>' +
                    '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsSpp.openSavingsHistoryModal(\'' + esc(g.id) + '\')">📜 (' + histLen + ')</button>' +
                    '<button type="button" class="ts-btn ts-btn-gold ts-btn-xs" onclick="window.tsSpp.openSavingsGoalModal(\'' + esc(g.id) + '\')" title="Edit Pos Tabungan">✏️</button>' +
                '</div>' +
            '</div>';
        }).join("");

        var locOpts = '<option value="ALL">📍 Semua Lokasi Dana</option>' + locKeys.map(function(lk) {
            return '<option value="' + esc(lk) + '"' + (_savingsLocationFilter === lk ? " selected" : "") + '>' + esc(lk) + ' (' + rp(locSummary[lk]) + ')</option>';
        }).join("");

        return '' +
            '<div class="portal-kpi-grid">' +
                '<div class="portal-kpi-card teal"><div class="portal-kpi-label">Total Saldo Tabungan</div><div class="portal-kpi-value">' + rp(totalBal) + '</div><div class="portal-kpi-sub">Tersebar di ' + locKeys.length + ' lokasi dana</div></div>' +
                '<div class="portal-kpi-card brown"><div class="portal-kpi-label">Total Target Tabungan</div><div class="portal-kpi-value">' + rp(totalTarget) + '</div><div class="portal-kpi-sub">Sisa menuju semua target: ' + rp(Math.max(0, totalTarget - totalBal)) + '</div></div>' +
                '<div class="portal-kpi-card blue"><div class="portal-kpi-label">Ketercapaian Keseluruhan</div><div class="portal-kpi-value">' + overallPct + '%</div><div style="width:100%; height:6px; background:rgba(255,255,255,0.28); border-radius:999px; margin-top:6px; overflow:hidden;"><div style="width:' + overallPct + '%; height:100%; background:#ffffff; border-radius:999px;"></div></div></div>' +
                '<div class="portal-kpi-card"><div class="portal-kpi-label">Pos Target Tercapai</div><div class="portal-kpi-value">' + achievedCount + ' / ' + goals.length + '</div><div class="portal-kpi-sub">Pos tabungan aktif</div></div>' +
            '</div>' +
            locPillsHtml +
            '<div class="portal-toolbar">' +
                '<div class="portal-toolbar-filters">' +
                    '<strong style="color:var(--ts-brown);">🏦 Daftar Pos Tabungan Lembaga (Khusus Manager)</strong>' +
                    (locKeys.length > 0 ? '<select class="ts-select" onchange="window.tsSpp.setSavingsLocationFilter(this.value)">' + locOpts + '</select>' : '') +
                '</div>' +
                '<div class="portal-toolbar-actions">' +
                    '<button type="button" class="ts-btn ts-btn-primary ts-btn-sm" onclick="window.tsSpp.openSavingsGoalModal()">➕ Buat Pos Tabungan</button>' +
                '</div>' +
            '</div>' +
            (cardsHtml
                ? '<div class="portal-cards-grid">' + cardsHtml + '</div>'
                : '<div class="portal-empty-box"><div style="font-size:36px; margin-bottom:6px;">🏦</div><strong>Belum Ada Pos Tabungan</strong><div class="ts-text-muted" style="margin:4px 0 12px;">Catat dana cadangan, rencana beli AC/peralatan, atau target renovasi lengkap dengan lokasi dana &amp; progress bar.</div><button type="button" class="ts-btn ts-btn-primary ts-btn-sm" onclick="window.tsSpp.openSavingsGoalModal()">➕ Buat Pos Tabungan Pertama</button></div>');
    }

    window.renderTabSppKeuangan = function(container) {
        if (!container) return;
        var monthKey = ensureMonth();
        var esc = window.tsApp.escapeHtml;
        var rp = window.tsApp.formatRupiah;
        var isManager = window.tsAuth.hasRole("manager");
        var canPrint = window.tsAuth.canPrintSppReport();

        if (!isManager && (_subTab === "bukubesar" || _subTab === "honor" || _subTab === "nota" || _subTab === "tabungan")) _subTab = "spp";

        // Hitung jumlah siswa khusus yang mencapai >= 11/12 untuk badge pengingat di tab
        var khususRemCount = 0;
        if (typeof window.tsDB.getKhususStudentProgress === "function") {
            (window.tsDB.get("students") || []).forEach(function(s) {
                if (s.status === "Aktif" && s.isBimbelKhusus) {
                    var pk = window.tsDB.getKhususStudentProgress(s.id);
                    if (pk && pk.needReminder) khususRemCount++;
                }
            });
        }

        var subTabsHtml =
            '<div class="portal-subtabs">' +
                '<button type="button" class="portal-subtab-btn' + (_subTab === "spp" ? " active" : "") + '" onclick="window.tsSpp.setSubTab(\'spp\')">💳 SPP Reguler</button>' +
                '<button type="button" class="portal-subtab-btn' + (_subTab === "spp-khusus" ? " active" : "") + '" onclick="window.tsSpp.setSubTab(\'spp-khusus\')">⭐ SPP Khusus (12x)' + (khususRemCount > 0 ? ' <span class="portal-subtab-count danger">' + khususRemCount + '</span>' : '') + '</button>' +
                (isManager ? '<button type="button" class="portal-subtab-btn' + (_subTab === "nota" ? " active" : "") + '" onclick="window.tsSpp.setSubTab(\'nota\')">🧾 Nota</button>' : '') +
                (isManager ? '<button type="button" class="portal-subtab-btn' + (_subTab === "honor" ? " active" : "") + '" onclick="window.tsSpp.setSubTab(\'honor\')">💼 Honor &amp; Slip</button>' : '') +
                (isManager ? '<button type="button" class="portal-subtab-btn' + (_subTab === "bukubesar" ? " active" : "") + '" onclick="window.tsSpp.setSubTab(\'bukubesar\')">📒 Buku Besar</button>' : '') +
                (isManager ? '<button type="button" class="portal-subtab-btn' + (_subTab === "tabungan" ? " active" : "") + '" onclick="window.tsSpp.setSubTab(\'tabungan\')">🏦 Tabungan</button>' : '') +
            '</div>';

        if (_subTab === "spp-khusus") {
            container.innerHTML = subTabsHtml + renderSppKhususView();
            return;
        }

        if (isManager && _subTab === "honor") {
            container.innerHTML = subTabsHtml + renderHonorTutorView(monthKey);
            return;
        }

        if (isManager && _subTab === "bukubesar") {
            container.innerHTML = subTabsHtml + renderLedgerManagerView(monthKey);
            return;
        }

        if (isManager && _subTab === "nota") {
            container.innerHTML = subTabsHtml + window.tsSpp.renderNotaGeneratorView();
            return;
        }

        if (isManager && _subTab === "tabungan") {
            container.innerHTML = subTabsHtml + renderTabunganManagerView();
            return;
        }

        var students = (window.tsDB.get("students") || []).filter(function(s) { return s.status === "Aktif" && !s.isBimbelKhusus; });
        var programs = window.tsDB.get("programs") || [];
        var progsMap = {};
        programs.forEach(function(p) { progsMap[p.id] = p; });

        var monthData = (window.tsDB.get("sppRecords") || {})[monthKey] || {};
        var arrearsMap = {};
        var arrearsCountTotal = 0;

        var paidCount = 0, unpaidCount = 0, totalMasuk = 0, totalPotensi = 0, totalDiskonBulan = 0;
        students.forEach(function(s) {
            var fin = computeRowFinancial(s, monthData[s.id]);
            totalDiskonBulan += fin.discount;
            if (fin.isPaid) {
                paidCount++;
                totalMasuk += fin.netTotal;
            } else {
                unpaidCount++;
                totalPotensi += fin.netTotal;
            }
            var h = window.tsSpp.getStudentHistoryData(s.id, monthKey);
            arrearsMap[s.id] = h ? { months: h.unpaidMonths, total: h.totalUnpaid } : { months: 0, total: 0 };
            if (arrearsMap[s.id].months > 0) arrearsCountTotal++;
        });

        var progOpts = '<option value="ALL">Semua Program</option>';
        programs.forEach(function(p) {
            progOpts += '<option value="' + esc(p.id) + '"' + (_filterProgram === p.id ? " selected" : "") + '>' + esc(p.nama) + '</option>';
        });

        var filtered = students.filter(function(s) {
            if (_filterArrearsOnly && (!arrearsMap[s.id] || arrearsMap[s.id].months <= 0)) return false;
            if (_filterProgram !== "ALL" && s.programId !== _filterProgram) return false;
            if (_searchQuery && s.nama.toLowerCase().indexOf(_searchQuery.toLowerCase()) === -1) return false;
            var isPaid = Boolean(monthData[s.id] && monthData[s.id].paid);
            if (!_filterArrearsOnly) {
                if (_filterPayStatus === "PAID" && !isPaid) return false;
                if (_filterPayStatus === "UNPAID" && isPaid) return false;
            }
            return true;
        });

        if (_filterArrearsOnly) {
            filtered.sort(function(a, b) {
                return (arrearsMap[b.id].months || 0) - (arrearsMap[a.id].months || 0);
            });
        }

        var rowsHtml = "";
        filtered.forEach(function(s, idx) {
            var fin = computeRowFinancial(s, monthData[s.id]);
            var prog = progsMap[s.programId];
            var subInfo = (prog ? prog.nama : "-") + (s.jenjang ? (" • " + s.jenjang) : "") + " (" + (s.jenisKelas || "Reguler") + ")";
            var arrInfo = arrearsMap[s.id] || { months: 0, total: 0 };
            var arrBadgeHtml = arrInfo.months > 1
                ? '<div style="margin-top:3px;"><span class="ts-badge ts-badge-red" style="font-size:10px;">⚠️ Tunggakan ' + arrInfo.months + ' bln (' + rp(arrInfo.total) + ')</span></div>'
                : (arrInfo.months === 1 && !fin.isPaid ? '' : (arrInfo.months === 1 ? '<div style="margin-top:3px;"><span class="ts-badge ts-badge-orange" style="font-size:10px;">⚠️ Ada 1 bln lalu belum lunas</span></div>' : ''));

            var proofCtrlHtml = "";
            if (fin.method === "Transfer") {
                var inputIdFile = "spp-proof-up-file-" + idx;
                var inputIdCam = "spp-proof-up-cam-" + idx;
                proofCtrlHtml =
                    '<div style="display:flex; align-items:center; gap:4px; margin-top:5px; flex-wrap:wrap;">' +
                        '<input type="file" id="' + inputIdFile + '" accept="image/*,application/pdf" style="display:none;" onchange="window.tsSpp.uploadInlineProof(\'' + esc(s.id) + '\', this)">' +
                        '<input type="file" id="' + inputIdCam + '" accept="image/*" capture="environment" style="display:none;" onchange="window.tsSpp.uploadInlineProof(\'' + esc(s.id) + '\', this)">' +
                        (fin.proofFile
                            ? '<button type="button" class="ts-btn ts-btn-success ts-btn-xs" onclick="window.tsSpp.viewPaymentProof(\'' + esc(s.id) + '\')" title="Lihat Bukti">🖼️ Bukti</button>' +
                              '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="document.getElementById(\'' + inputIdCam + '\').click()" title="Foto Ulang">📸</button>' +
                              '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="document.getElementById(\'' + inputIdFile + '\').click()" title="Ganti File">🔄</button>'
                            : '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="document.getElementById(\'' + inputIdCam + '\').click()" title="Foto Langsung">📸 Kamera</button>' +
                              '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="document.getElementById(\'' + inputIdFile + '\').click()" title="Upload File/PDF">📤 File</button>') +
                    '</div>';
            }

            rowsHtml +=
                '<tr>' +
                    '<td>' + (idx + 1) + '</td>' +
                    '<td>' +
                        '<button type="button" class="spp-student-link" onclick="window.tsSpp.openStudentHistoryModal(\'' + esc(s.id) + '\')" title="Klik untuk melihat riwayat SPP lengkap, bayar multi-bulan, &amp; cetak PDF">' + esc(s.nama) + '</button>' +
                        '<div class="ts-text-muted" style="font-size:11px;">' + esc(s.ortuNama) + ' • ' + esc(subInfo) + '</div>' +
                        arrBadgeHtml +
                    '</td>' +
                    '<td>' + rp(fin.baseTarif) + '</td>' +
                    '<td>' +
                        '<input type="number" class="ts-input" style="width:94px; padding:5px 8px; font-size:12px;" min="0" step="5000" value="' + fin.discount + '" title="Diskon SPP bulan ini (Rp)" onchange="window.tsSpp.updateInlineDiscount(\'' + esc(s.id) + '\', this.value)">' +
                    '</td>' +
                    '<td><strong style="color:var(--ts-brown); font-size:13.5px;">' + rp(fin.netTotal) + '</strong></td>' +
                    '<td>' +
                        '<select class="ts-select" style="width:112px; padding:5px 7px; font-size:12px; font-weight:700;" onchange="window.tsSpp.updateInlineMethod(\'' + esc(s.id) + '\', this.value)">' +
                            '<option value="Cash"' + (fin.method === "Cash" ? " selected" : "") + '>💵 Cash</option>' +
                            '<option value="QRIS"' + (fin.method === "QRIS" ? " selected" : "") + '>📱 QRIS</option>' +
                            '<option value="Transfer"' + (fin.method === "Transfer" ? " selected" : "") + '>🏦 Transfer</option>' +
                        '</select>' +
                        proofCtrlHtml +
                    '</td>' +
                    '<td>' +
                        '<button type="button" class="spp-check-btn' + (fin.isPaid ? " paid" : "") + '" onclick="window.tsSpp.togglePaidQuick(\'' + esc(s.id) + '\')">' +
                            (fin.isPaid ? "✅ LUNAS" : "🧾 Bayar") +
                        '</button>' +
                    '</td>' +
                    '<td style="font-size:11.5px; white-space:nowrap;">' +
                        (fin.isPaid
                            ? '<div>Masuk: <b style="color:#116D54;">' + rp(fin.cashReceived > 0 ? fin.cashReceived : fin.netTotal) + '</b></div>' +
                              '<div>Kembali: <b style="color:' + (fin.changeAmount > 0 ? '#C25E00' : 'var(--ts-muted)') + ';">' + rp(fin.changeAmount) + '</b></div>' +
                              '<div class="ts-text-muted" style="font-size:10.5px;">👤 ' + esc(fin.receivedBy) + '</div>'
                            : '<span class="ts-text-muted">-</span>') +
                    '</td>' +
                    '<td style="font-size:11.5px; white-space:nowrap;">' + (fin.isPaid ? '<b>' + esc(fin.paidAt) + '</b>' + (fin.receiptNo && fin.receiptNo !== "-" ? '<div class="ts-text-muted" style="font-size:10px;">' + esc(fin.receiptNo) + '</div>' : '') : '<span class="ts-text-muted">Belum bayar</span>') + '</td>' +
                    '<td>' +
                        '<div style="display:flex; gap:4px; flex-wrap:wrap;">' +
                            (canPrint ? '<button type="button" class="ts-btn ts-btn-brown ts-btn-xs" onclick="window.tsSpp.triggerPdfPerAnak(\'' + esc(s.id) + '\')" title="Cetak PDF Riwayat SPP Anak Ini">🖨️ PDF</button>' : '') +
                            (fin.isPaid ? '<button type="button" class="ts-btn ts-btn-success ts-btn-xs" onclick="window.tsSpp.runAutoReceiptExportAndWa(\'' + esc(s.id) + '\', \'' + esc(monthKey) + '\')" title="Generate Nota / Kuitansi">🧾 Nota</button>' : '') +
                            '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsSpp.openEditPaymentModal(\'' + esc(s.id) + '\')">✏️</button>' +
                            (!fin.isPaid ? '<button type="button" class="ts-btn ts-btn-gold ts-btn-xs" onclick="window.tsSpp.sendReminderWa(\'' + esc(s.id) + '\')">💬 WA</button>' : '') +
                        '</div>' +
                    '</td>' +
                '</tr>';
        });

        // Hanya Manager yang boleh melihat kartu KPI akumulasi uang SPP masuk & tombol Rekap Bulanan
        var kpiAccumulationHtml = isManager
            ? '<div class="portal-kpi-grid">' +
                '<div class="portal-kpi-card teal"><div class="portal-kpi-label">Pemasukan SPP (' + esc(formatMonthLabel(monthKey)) + ')</div><div class="portal-kpi-value">' + rp(totalMasuk) + '</div><div class="portal-kpi-sub">' + paidCount + ' siswa lunas</div></div>' +
                '<div class="portal-kpi-card coral"><div class="portal-kpi-label">Belum Bayar</div><div class="portal-kpi-value">' + unpaidCount + ' Siswa</div><div class="portal-kpi-sub">Tagihan tersisa: ' + rp(totalPotensi) + '</div></div>' +
                '<div class="portal-kpi-card"><div class="portal-kpi-label">Total Diskon Bulan Ini</div><div class="portal-kpi-value">' + rp(totalDiskonBulan) + '</div><div class="portal-kpi-sub">Otomatis memotong tagihan</div></div>' +
                '<div class="portal-kpi-card blue"><div class="portal-kpi-label">Persentase Lunas</div><div class="portal-kpi-value">' + (students.length > 0 ? Math.round((paidCount / students.length) * 100) : 0) + '%</div><div class="portal-kpi-sub">Klik nama siswa untuk riwayat penuh</div></div>' +
              '</div>'
            : '';

        container.innerHTML =
            subTabsHtml +
            kpiAccumulationHtml +

            '<div class="portal-toolbar">' +
                '<div class="portal-toolbar-filters">' +
                    '<input type="month" class="ts-input" value="' + esc(monthKey) + '" onchange="window.tsSpp.setFilter(this.value, null, null, null)">' +
                    '<select class="ts-select" onchange="window.tsSpp.setFilter(null, this.value, null, null)">' + progOpts + '</select>' +
                    '<select class="ts-select" onchange="window.tsSpp.setFilter(null, null, this.value, null)">' +
                        '<option value="ALL"' + (_filterPayStatus === "ALL" ? " selected" : "") + '>Semua Status</option>' +
                        '<option value="PAID"' + (_filterPayStatus === "PAID" ? " selected" : "") + '>✅ Lunas</option>' +
                        '<option value="UNPAID"' + (_filterPayStatus === "UNPAID" ? " selected" : "") + '>⏳ Belum Bayar</option>' +
                    '</select>' +
                    '<input type="text" id="ts-spp-search-inp" class="ts-input" placeholder="🔍 Cari nama siswa..." value="' + esc(_searchQuery) + '" oninput="window.tsSpp.onSearchSppLive(this.value)">' +
                    '<button type="button" class="ts-btn ' + (_filterArrearsOnly ? 'ts-btn-danger' : 'ts-btn-outline') + ' ts-btn-sm" onclick="window.tsSpp.toggleArrearsFilter()">🚨 Penunggak Lintas Bulan (' + arrearsCountTotal + ')</button>' +
                '</div>' +
                '<div class="portal-toolbar-actions">' +
                    '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsImport && window.tsImport.openModal(\'spp\')">📥 Import Excel/PDF</button>' +
                    (isManager
                        ? '<button type="button" class="ts-btn ts-btn-success ts-btn-sm" onclick="window.tsSpp.exportCsvSpreadsheet()">📊 Export CSV</button>' +
                          '<button type="button" class="ts-btn ts-btn-brown ts-btn-sm" onclick="window.tsSpp.triggerPdfLaporan()">🖨️ Rekap Bulanan (PDF)</button>'
                        : '') +
                '</div>' +
            '</div>' +

            (function() {
                var todayStr = window.tsApp.getTodayISO();
                var trxToday = 0, kasirIn = 0, kasirOut = 0, kasirNet = 0;
                Object.keys(monthData).forEach(function(sid) {
                    var r = monthData[sid];
                    if (!r || !r.paid) return;
                    if (String(r.paidAt || "").indexOf(todayStr) !== 0) return;
                    trxToday++;
                    var net = Number(r.amount) || 0;
                    var recIn = Number(r.cashReceived) > 0 ? Number(r.cashReceived) : net;
                    var chg = Math.max(0, Number(r.changeAmount) || (recIn - net));
                    kasirIn += recIn;
                    kasirOut += chg;
                    kasirNet += net;
                });
                return '<div style="background:#F0FDF4; border:1.5px solid #86EFAC; border-radius:12px; padding:10px 14px; margin-bottom:10px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; font-size:12px; color:#166534;">' +
                    '<div>🧾 <b>Catatan Kasir Hari Ini (' + window.tsApp.formatTanggalIndo(todayStr) + '):</b> ' + trxToday + ' transaksi</div>' +
                    '<div style="display:flex; gap:12px; flex-wrap:wrap;">' +
                        '<span>Uang Masuk: <b>' + rp(kasirIn) + '</b></span>' +
                        '<span>Kembalian: <b style="color:#C2410C;">' + rp(kasirOut) + '</b></span>' +
                        '<span>Kas Bersih: <b>' + rp(kasirNet) + '</b></span>' +
                    '</div>' +
                '</div>';
            })() +

            '<div class="ts-text-muted" style="font-size:12px; margin-bottom:8px;">💡 <b>Tips Kasir:</b> Klik <b>🧾 Bayar</b> untuk mencatat uang masuk &amp; kembalian otomatis. Klik <b>Nama Siswa</b> untuk riwayat penuh.</div>' +

            '<div class="ts-table-wrap">' +
                '<table class="ts-table">' +
                    '<thead><tr><th>No</th><th>Nama Siswa (Klik Riwayat)</th><th>Tarif SPP</th><th>Diskon (Rp)</th><th>Total Bayar</th><th>Metode</th><th>Kasir Bayar</th><th>Kasir (Masuk &amp; Kembali)</th><th>Tanggal Bayar</th><th>Aksi</th></tr></thead>' +
                    '<tbody>' + (rowsHtml || '<tr><td colspan="10" class="ts-text-center" style="padding:24px; color:var(--ts-muted);">Tidak ada siswa aktif.</td></tr>') + '</tbody>' +
                '</table>' +
            '</div>';
    };
})();