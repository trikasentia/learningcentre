/* =========================================================================
   TRIKA SENTIA — MESIN PRINTER SOAL UNIVERSAL (PDF & WORD + LJK SINKRON)
   & MESIN FOTO PEMBACA LJK (OMR PG/PGK + OCR KOTAK HURUF IS + KOREKSI)
   ========================================================================= */

(function() {
    var LJK_SPEC = {
        maxPgPerCol: 40,
        maxIsSplit: 20,
        maxIsFullPage: 20,
        isBoxesSplit: 20,
        isBoxesFull: 20
    };

    var _ljkPreviewPhotoMap = {};
    var _scannerFilesMap = {};
    var _activeScanTarget = null;
    var _koreksiResultId = "";
    var _koreksiModePG = false;
    var _koreksiShowPhoto = false;

    function escHtml(s) {
        return window.tsApp ? window.tsApp.escapeHtml(s) : String(s || "");
    }

    function bersihkanTeksSoal(teks) {
        var s = String(teks || "")
            .replace(/^\s*#{1,6}\s*/gm, "")
            .replace(/#{2,}/g, "")
            .trim();
        s = s.replace(/^\d+[\.\)]\s*/, "");
        while (s.toLowerCase().endsWith("<br>")) s = s.slice(0, -4).trim();
        return s;
    }

    function normalisasiKunciPGK(ans, options) {
        if (ans === undefined || ans === null || ans === "") return [];
        var rawArr = Array.isArray(ans) ? ans : String(ans).split(/[,|;\s]+/);
        var opts = Array.isArray(options) ? options : [];
        var hasil = [];
        rawArr.forEach(function(item) {
            var s = String(item || "").trim();
            if (!s) return;
            var upper = s.toUpperCase();
            if (/^[A-E]$/.test(upper)) {
                if (hasil.indexOf(upper) === -1) hasil.push(upper);
                return;
            }
            var matchOpt = opts.find(function(o) {
                return String(o.label || "").toUpperCase() === upper || String(o.text || "").trim().toLowerCase() === s.toLowerCase();
            });
            if (matchOpt && matchOpt.label) {
                var lbl = String(matchOpt.label).toUpperCase();
                if (hasil.indexOf(lbl) === -1) hasil.push(lbl);
            } else {
                var cleanL = upper.replace(/[^A-E]/g, "");
                if (cleanL.length === 1 && hasil.indexOf(cleanL) === -1) hasil.push(cleanL);
            }
        });
        return hasil.sort();
    }

    function apakahPGKBenar(ans, correct, options) {
        var normAns = normalisasiKunciPGK(ans, options);
        var normKey = normalisasiKunciPGK(correct, options);
        if (normAns.length === 0 || normAns.length !== normKey.length) return false;
        return normAns.every(function(v, i) { return v === normKey[i]; });
    }

    function normalisasiSoalUntukCetak(dataSoal) {
        return (dataSoal || []).filter(Boolean).map(function(q) {
            var rawType = String(q.type || q.tipe || "PG").trim().toUpperCase();
            var tipe = "PG";
            if (rawType === "IS" || rawType === "SHORT_ANSWER" || rawType === "ISIAN" || rawType === "ISIAN SINGKAT") tipe = "IS";
            else if (rawType === "ESSAY" || rawType === "ESAI" || rawType === "URAIAN") tipe = "Essay";
            else if (rawType.indexOf("PGK") !== -1 || rawType.indexOf("KOMPLEKS") !== -1) tipe = "PGK";

            var rawOpts = Array.isArray(q.options) ? q.options : [];
            var bersihRingan = function(s) {
                return String(s === undefined || s === null ? "" : s)
                    .replace(/^\s*#{1,6}\s*/gm, "")
                    .replace(/#{2,}/g, "")
                    .trim();
            };

            var opsiBersih = rawOpts.map(function(opt, idx) {
                var lbl = typeof opt === "object" ? String(opt.label || String.fromCharCode(65 + idx)).toUpperCase().trim() : String.fromCharCode(65 + idx);
                var txt = typeof opt === "object" ? bersihRingan(opt.text !== undefined ? opt.text : "") : bersihRingan(opt || "").replace(/^[A-Ea-e][\.\)]\s*/, "");
                return { label: lbl, text: txt };
            });

            if (opsiBersih.length === 0 && tipe === "PG") tipe = "IS";

            var rawCorrect = q.correct || q.correctAnswers || q.kunci || [];
            if (typeof rawCorrect === "string") rawCorrect = tipe === "IS" ? rawCorrect.split("|") : [rawCorrect];
            else if (!Array.isArray(rawCorrect)) rawCorrect = Object.values(rawCorrect);
            rawCorrect = rawCorrect.map(function(c) { return bersihRingan(c); }).filter(Boolean);

            if (tipe === "PG" && opsiBersih.length > 0) {
                var pecahan = normalisasiKunciPGK(rawCorrect, opsiBersih);
                if (pecahan.length > 1) {
                    tipe = "PGK";
                    rawCorrect = pecahan;
                }
            }

            return {
                type: tipe,
                question: bersihkanTeksSoal(q.question || q.soal || ""),
                options: opsiBersih,
                correct: rawCorrect,
                explanation: bersihRingan(q.explanation || q.pembahasan || "")
            };
        });
    }

    function hitungKonfigurasiLayoutLJK(jmlPG, jmlIS) {
        var pg = Math.max(0, parseInt(jmlPG, 10) || 0);
        var is = Math.max(0, parseInt(jmlIS, 10) || 0);
        var pages = [];
        var startIsianNo = pg + 1;

        if (pg === 0 && is === 0) return { pg: 0, is: 0, pages: [] };

        if (pg > 0 && pg <= LJK_SPEC.maxPgPerCol && is <= LJK_SPEC.maxIsSplit) {
            pages.push({
                mode: is > 0 ? "split" : "pg-single",
                pgLeft: { start: 1, end: pg, count: pg },
                pgRight: null,
                isBlock: is > 0 ? { start: startIsianNo, end: pg + is, count: is, boxes: LJK_SPEC.isBoxesSplit } : null
            });
            return { pg: pg, is: is, pages: pages };
        }

        var offsetPG = 0;
        while (offsetPG < pg) {
            var lStart = offsetPG + 1;
            var lEnd = Math.min(pg, offsetPG + LJK_SPEC.maxPgPerCol);
            var rStart = offsetPG + LJK_SPEC.maxPgPerCol + 1;
            var rEnd = Math.min(pg, offsetPG + LJK_SPEC.maxPgPerCol * 2);
            var hasRight = rEnd >= rStart;
            pages.push({
                mode: hasRight ? "pg-double" : "pg-single",
                pgLeft: { start: lStart, end: lEnd, count: lEnd - lStart + 1 },
                pgRight: hasRight ? { start: rStart, end: rEnd, count: rEnd - rStart + 1 } : null,
                isBlock: null
            });
            offsetPG += LJK_SPEC.maxPgPerCol * 2;
        }

        var offsetIS = 0;
        while (offsetIS < is) {
            var chunk = Math.min(LJK_SPEC.maxIsFullPage, is - offsetIS);
            var cStart = startIsianNo + offsetIS;
            pages.push({
                mode: "is-full",
                pgLeft: null,
                pgRight: null,
                isBlock: { start: cStart, end: cStart + chunk - 1, count: chunk, boxes: LJK_SPEC.isBoxesFull }
            });
            offsetIS += chunk;
        }
        return { pg: pg, is: is, pages: pages };
    }

    function ringkasanLayoutLJK(jmlPG, jmlIS) {
        var cfg = hitungKonfigurasiLayoutLJK(jmlPG, jmlIS);
        if (cfg.pages.length === 0) return "Belum ada baris PG maupun Isian yang dicetak.";
        return cfg.pages.map(function(p, idx) {
            var pref = "Hal " + (idx + 1) + ": ";
            if (p.mode === "split") return pref + "Kiri PG No. " + p.pgLeft.start + "–" + p.pgLeft.end + " • Kanan IS Kotak (" + p.isBlock.boxes + " huruf) No. " + p.isBlock.start + "–" + p.isBlock.end;
            if (p.mode === "pg-double") return pref + "PG Kiri No. " + p.pgLeft.start + "–" + p.pgLeft.end + " & Kanan No. " + p.pgRight.start + "–" + p.pgRight.end;
            if (p.mode === "pg-single") return pref + "PG No. " + p.pgLeft.start + "–" + p.pgLeft.end;
            return pref + "IS Kotak Penuh (" + p.isBlock.boxes + " huruf) No. " + p.isBlock.start + "–" + p.isBlock.end;
        }).join(" | ") + ".";
    }

    // =========================================================================
    // 1. PEMBANGUN KOMPONEN CETAK (KOP TRIKA SENTIA, TABEL LJK, MARKER 4 SUDUT)
    // =========================================================================
    function bangunKopTrikaSentia() {
        var cfg = window.tsDB.get("config") || {};
        var brand = escHtml(cfg.brandName || "TRIKA SENTIA LEARNING CENTRE");
        var levels = escHtml(cfg.levelsText || "TK - SD - SMP - SMA - UMUM");
        var tagline = escHtml(cfg.tagline || "Belajar Sepenuh Hati, Bertumbuh Setiap Hari.");
        var addr = escHtml(cfg.address || "Perum Pemda II Batu Aji, Jalan Pulau Mendora No. 159, Batam");
        var wa = escHtml(cfg.whatsappDisplay || "0878-8241-2877");
        var ig = escHtml(cfg.instagram || "@bimbeltrikasentia");
        var email = escHtml(cfg.email || "trikasentia.lc@gmail.com");
        var logoAbsUrl = window.location.href.replace(/[^/]*$/, "") + "icon-192.png";

        return '' +
            '<table style="width:100%; border-collapse:collapse; border-bottom:3px solid #5C371C; margin-bottom:2pt;">' +
                '<tr>' +
                    '<td style="width:15%; text-align:center; vertical-align:middle; padding-bottom:5pt;">' +
                        '<img src="' + logoAbsUrl + '" style="width:74px; height:74px; border-radius:10px; object-fit:contain;">' +
                    '</td>' +
                    '<td style="width:85%; text-align:center; vertical-align:middle; line-height:1.22; padding-bottom:5pt;">' +
                        '<div style="font-size:10pt; font-weight:bold; color:#8B5A2B; font-family:\'Times New Roman\',Times,serif;">BIMBINGAN BELAJAR ' + levels + '</div>' +
                        '<div style="font-size:16pt; font-weight:bold; color:#5C371C; font-family:\'Times New Roman\',Times,serif; text-transform:uppercase; margin:1pt 0;">' + brand + '</div>' +
                        '<div style="font-size:10pt; font-weight:bold; color:#C25E00; font-style:italic; margin-bottom:2pt; font-family:\'Times New Roman\',Times,serif;">"' + tagline + '"</div>' +
                        '<div style="font-size:8.5pt; color:#111; font-family:\'Times New Roman\',Times,serif;">' + addr + '</div>' +
                        '<div style="font-size:8.5pt; color:#111; font-family:\'Times New Roman\',Times,serif;">WhatsApp: ' + wa + ' • Instagram: ' + ig + ' • Email: ' + email + '</div>' +
                    '</td>' +
                '</tr>' +
            '</table>' +
            '<div style="border-top:1px solid #5C371C; width:100%; height:1px; margin-bottom:14pt;"></div>';
    }

    function bangunTabelPGLJK(startNo, endNo) {
        if (endNo < startNo) return "";
        var jml = endNo - startNo + 1;
        var rowH = jml <= 25 ? "17pt" : (jml <= 32 ? "15pt" : "13.5pt");
        var html = '<table style="width:100%; border-collapse:collapse; table-layout:fixed; text-align:center; font-size:9pt; border:2px solid #000;">' +
            '<tr style="height:16pt; background:#efefef;">' +
                '<td style="border:1.5px solid #000; width:16%; font-weight:bold; padding:0;">NO</td>' +
                '<td style="border:1.5px solid #000; width:16.8%; font-weight:bold; padding:0;">A</td>' +
                '<td style="border:1.5px solid #000; width:16.8%; font-weight:bold; padding:0;">B</td>' +
                '<td style="border:1.5px solid #000; width:16.8%; font-weight:bold; padding:0;">C</td>' +
                '<td style="border:1.5px solid #000; width:16.8%; font-weight:bold; padding:0;">D</td>' +
                '<td style="border:1.5px solid #000; width:16.8%; font-weight:bold; padding:0;">E</td>' +
            '</tr>';
        for (var no = startNo; no <= endNo; no++) {
            html += '<tr style="height:' + rowH + ';"><td style="border:1px solid #000; border-right:1.5px solid #000; font-weight:bold; padding:0;">' + no + '</td>';
            ["A", "B", "C", "D", "E"].forEach(function(opt) {
                html += '<td style="border:1px solid #000; font-weight:bold; padding:0;">' + opt + '</td>';
            });
            html += "</tr>";
        }
        return html + "</table>";
    }

    function bangunTabelIsianKotakLJK(startNo, jmlBaris, isHalamanPenuh, jmlKotakOpt) {
        if (!jmlBaris || jmlBaris <= 0) return "";
        var jmlKotak = jmlKotakOpt || (isHalamanPenuh ? LJK_SPEC.isBoxesFull : LJK_SPEC.isBoxesSplit) || 20;
        var noColW = isHalamanPenuh ? 6 : 7;
        var kotakW = ((100 - noColW) / jmlKotak).toFixed(4);
        var rowHeight = isHalamanPenuh ? "22pt" : "18pt";

        var html = '<table style="width:100%; border-collapse:collapse; table-layout:fixed; text-align:center; font-size:8.5pt; border:1.8px solid #000;">' +
            '<tr style="height:16pt; background:#efefef;">' +
                '<td style="border:1.2px solid #000; width:' + noColW + '%; font-weight:bold; padding:0;">NO</td>' +
                '<td colspan="' + jmlKotak + '" style="border:1.2px solid #000; font-weight:bold; font-size:7.5pt; letter-spacing:0.2px; padding:0;">JAWABAN (1 HURUF / KOTAK • KOSONGKAN 1 KOTAK UNTUK SPASI)</td>' +
            '</tr>';
        for (var i = 0; i < jmlBaris; i++) {
            html += '<tr style="height:' + rowHeight + ';"><td style="border:1px solid #000; border-right:1.4px solid #000; font-weight:bold; padding:0; font-size:8.5pt;">' + (startNo + i) + '</td>';
            for (var k = 0; k < jmlKotak; k++) {
                html += '<td style="border:1px solid #000; width:' + kotakW + '%; height:' + rowHeight + '; padding:0; background:#ffffff;">&nbsp;</td>';
            }
            html += "</tr>";
        }
        return html + "</table>";
    }

    function bangunTabelPGKLJK(startNo, endNo, jmlOpsiOpt) {
        if (endNo < startNo) return "";
        var jmlOpsi = (jmlOpsiOpt === 4) ? 4 : 5;
        var huruf = (jmlOpsi === 4) ? ["A", "B", "C", "D"] : ["A", "B", "C", "D", "E"];
        var noW = (jmlOpsi === 4) ? "18%" : "16%";
        var optW = (jmlOpsi === 4) ? "20.5%" : "16.8%";
        var jml = endNo - startNo + 1;
        var rowH = jml <= 25 ? "17pt" : (jml <= 32 ? "15pt" : "13.5pt");

        var garisTebal = '<div style="width:100%; margin:0 0 10pt 0; line-height:0;"><svg width="100%" height="9pt" viewBox="0 0 400 12" preserveAspectRatio="none" style="display:block;"><rect x="0" y="0" width="400" height="12" fill="#000000"/></svg></div>';
        var html = garisTebal + '<table style="width:100%; border-collapse:collapse; table-layout:fixed; text-align:center; font-size:9pt; border:2px solid #000;">' +
            '<tr style="height:16pt; background:#efefef;"><td style="border:1.5px solid #000; width:' + noW + '; font-weight:bold; padding:0;">NO</td>';
        huruf.forEach(function(h) { html += '<td style="border:1.5px solid #000; width:' + optW + '; font-weight:bold; padding:0;">' + h + '</td>'; });
        html += "</tr>";
        for (var no = startNo; no <= endNo; no++) {
            html += '<tr style="height:' + rowH + ';"><td style="border:1px solid #000; border-right:1.5px solid #000; font-weight:bold; padding:0;">' + no + '</td>';
            huruf.forEach(function(opt) { html += '<td style="border:1px solid #000; font-weight:bold; padding:0;">' + opt + '</td>'; });
            html += "</tr>";
        }
        return html + "</table>";
    }

    function bangunBlokPetunjukContohLJK(modeHalaman) {
        var contohTeks = "TRIKA SENTIA";
        var totalKotak = 20;
        var tblPG =
            '<table style="width:100%; border-collapse:collapse; table-layout:fixed; text-align:center; font-size:7.5pt; border:1px solid #000;">' +
                '<tr style="height:13pt;">' +
                    '<td style="border:1px solid #000; width:16%; font-weight:bold; padding:0; background:#efefef;">1</td>' +
                    '<td style="border:1px solid #000; width:16.8%; font-weight:bold; padding:0;">A</td>' +
                    '<td style="border:1px solid #000; width:16.8%; font-weight:bold; padding:0;">B</td>' +
                    '<td bgcolor="#000000" style="border:1px solid #000; width:16.8%; font-weight:bold; padding:0; background:#000000 !important; color:#ffffff !important; -webkit-print-color-adjust:exact; print-color-adjust:exact;">C</td>' +
                    '<td style="border:1px solid #000; width:16.8%; font-weight:bold; padding:0;">D</td>' +
                    '<td style="border:1px solid #000; width:16.8%; font-weight:bold; padding:0;">E</td>' +
                '</tr>' +
            '</table>';

        var selIS = "";
        var kotakW = (93 / totalKotak).toFixed(4);
        for (var i = 0; i < totalKotak; i++) {
            var ch = i < contohTeks.length ? contohTeks.charAt(i) : " ";
            selIS += '<td style="border:1px solid #000; width:' + kotakW + '%; font-weight:bold; padding:0; background:#ffffff;">' + (ch === " " ? "&nbsp;" : ch) + '</td>';
        }
        var tblIS = '<table style="width:100%; border-collapse:collapse; table-layout:fixed; text-align:center; font-size:7.5pt; border:1px solid #000;"><tr style="height:13pt;"><td style="border:1px solid #000; width:7%; font-weight:bold; padding:0; background:#efefef;">6</td>' + selIS + '</tr></table>';

        if (modeHalaman === "is-full") {
            return '<div style="margin:0 0 8pt 0; padding:5pt 7pt; border:1px dashed #666; background:#fafafa; font-family:\'Times New Roman\',Times,serif;"><div style="font-size:8pt; line-height:1.3; margin:0 0 3.5pt 0; color:#111;"><b>Contoh IS:</b> Tulis <b>HURUF KAPITAL</b> 1 huruf/kotak, kosongkan 1 kotak untuk spasi (misal: <b>' + contohTeks + '</b>).</div>' + tblIS + '</div>';
        }
        if (modeHalaman === "pg-single" || modeHalaman === "pg-double") {
            return '<div style="margin:0 0 8pt 0; padding:5pt 7pt; border:1px dashed #666; background:#fafafa; font-family:\'Times New Roman\',Times,serif;"><table style="width:100%; border-collapse:collapse; border:none;"><tr><td style="width:30%; vertical-align:middle; border:none; padding-right:8pt;">' + tblPG + '</td><td style="width:70%; vertical-align:middle; border:none; font-size:8pt; line-height:1.3; color:#111;"><b>Contoh PG:</b> Hitamkan penuh kotak jawaban (misal <b>C</b>).</td></tr></table></div>';
        }
        return '<div style="margin:0 0 8pt 0; padding:5pt 6pt; border:1px dashed #666; background:#fafafa; font-family:\'Times New Roman\',Times,serif;"><table style="width:100%; border-collapse:collapse; border:none;"><tr><td style="width:27%; vertical-align:bottom; border:none; padding-right:6pt;"><div style="font-size:7.5pt; line-height:1.25; margin:0 0 3pt 0; color:#111;"><b>Contoh PG:</b><br>Hitamkan penuh kotak (misal <b>C</b>).</div>' + tblPG + '</td><td style="width:73%; vertical-align:bottom; border:none; padding-left:5pt;"><div style="font-size:7.5pt; line-height:1.25; margin:0 0 3pt 0; color:#111;"><b>Contoh IS:</b><br>Tulis <b>HURUF KAPITAL</b> 1 huruf/kotak, kosongkan 1 kotak untuk spasi.</div>' + tblIS + '</td></tr></table></div>';
    }

    function bangunBlokPetunjukContohPGK(jmlOpsiOpt) {
        var jmlOpsi = (jmlOpsiOpt === 4) ? 4 : 5;
        var huruf = (jmlOpsi === 4) ? ["A", "B", "C", "D"] : ["A", "B", "C", "D", "E"];
        var noW = (jmlOpsi === 4) ? "18%" : "16%";
        var optW = (jmlOpsi === 4) ? "20.5%" : "16.8%";
        var sel = '<td style="border:1px solid #000; width:' + noW + '; font-weight:bold; padding:0; background:#efefef;">1</td>';
        huruf.forEach(function(h) {
            if (h === "A" || h === "C") {
                sel += '<td bgcolor="#000000" style="border:1px solid #000; width:' + optW + '; font-weight:bold; padding:0; background:#000000 !important; color:#ffffff !important; -webkit-print-color-adjust:exact; print-color-adjust:exact;">' + h + '</td>';
            } else {
                sel += '<td style="border:1px solid #000; width:' + optW + '; font-weight:bold; padding:0;">' + h + '</td>';
            }
        });
        return '<div style="margin:0 0 8pt 0; padding:5pt 7pt; border:1px dashed #666; background:#fafafa; font-family:\'Times New Roman\',Times,serif;"><table style="width:100%; border-collapse:collapse; border:none;"><tr><td style="width:32%; vertical-align:middle; border:none; padding-right:8pt;"><table style="width:100%; border-collapse:collapse; table-layout:fixed; text-align:center; font-size:7.5pt; border:1px solid #000;"><tr style="height:13pt;">' + sel + '</tr></table></td><td style="width:68%; vertical-align:middle; border:none; font-size:8pt; line-height:1.3; color:#111;"><b>Contoh PGK:</b> Hitamkan penuh <b>semua kotak pernyataan yang BENAR</b> (misal: <b>A</b> dan <b>C</b>).</td></tr></table></div>';
    }

    function bungkusDenganMarker4Sudut(innerHtml) {
        var kotakHitam = '<svg width="11pt" height="11pt" viewBox="0 0 20 20" style="display:block;"><rect x="0" y="0" width="20" height="20" fill="#000000"/></svg>';
        var tdM = 'bgcolor="#000000" style="width:11pt; height:11pt; padding:0; border:none; background:#000000 !important; -webkit-print-color-adjust:exact; print-color-adjust:exact;"';
        return '<table style="width:100%; border-collapse:collapse; border:none; margin-top:2pt;">' +
            '<tr><td ' + tdM + '>' + kotakHitam + '</td><td style="border:none; padding:0;"></td><td ' + tdM + '>' + kotakHitam + '</td></tr>' +
            '<tr><td style="border:none; padding:0; width:11pt;"></td><td style="border:none; padding:5pt 6pt;">' + innerHtml + '</td><td style="border:none; padding:0; width:11pt;"></td></tr>' +
            '<tr><td ' + tdM + '>' + kotakHitam + '</td><td style="border:none; padding:0;"></td><td ' + tdM + '>' + kotakHitam + '</td></tr>' +
        '</table>';
    }

    function bangunHalamanJawabanEssay(halamanKe, totalHal, hasFooter) {
        var jumlahGaris = hasFooter ? 34 : 36;
        var labelHal = totalHal > 1 ? (" (" + halamanKe + "/" + totalHal + ")") : "";
        var baris = "";
        for (var i = 0; i < jumlahGaris; i++) {
            baris += '<div style="width:100%; height:7.35mm; border-bottom:1px solid #000000; box-sizing:border-box;">&nbsp;</div>';
        }
        return '<div style="width:100%; margin:0; padding:0; font-family:\'Times New Roman\',Times,serif;"><div style="font-size:9.5pt; font-weight:bold; letter-spacing:0.4px; margin:0 0 1mm 0;">JAWABAN ESSAY' + labelHal + '</div>' + baris + '</div>';
    }

    // =========================================================================
    // 2. PRINTER UNIVERSAL SOAL & LJK (MODAL PENGATURAN + EKSEKUSI PDF / WORD)
    // =========================================================================
    var _pendingPrintState = null;

    window.tsPrinterSoal = {
        hitungKonfigurasiLayoutLJK: hitungKonfigurasiLayoutLJK,
        normalisasiSoalUntukCetak: normalisasiSoalUntukCetak,
        normalisasiKunciPGK: normalisasiKunciPGK,
        apakahPGKBenar: apakahPGKBenar,

        cetakDokumen: function(format, judul, dataSoal, metaOpt) {
            var soalList = normalisasiSoalUntukCetak(dataSoal);
            if (!soalList || soalList.length === 0) {
                window.tsApp.toast("Belum ada soal untuk dicetak!", "error");
                return;
            }

            var jmlPG = soalList.filter(function(q) { return q.type === "PG" || q.type === "PGK"; }).length;
            var jmlPGK = soalList.filter(function(q) { return q.type === "PGK"; }).length;
            var jmlIS = soalList.filter(function(q) { return q.type === "IS"; }).length;
            var jmlEssay = soalList.filter(function(q) { return q.type === "Essay"; }).length;
            var defPGOnly = Math.max(0, jmlPG - jmlPGK);
            var maxOpsiPGK = soalList.filter(function(q) { return q.type === "PGK"; }).reduce(function(m, q) { return Math.max(m, (q.options || []).length); }, 0);
            var defOpsiPGK = (maxOpsiPGK > 0 && maxOpsiPGK <= 4) ? 4 : 5;
            var isSemuaPGK = (jmlPGK > 0 && defPGOnly === 0 && jmlIS === 0);

            var savedEnter = parseFloat(localStorage.getItem("ts_pref_pdf_enter"));
            var defEnter = (!isNaN(savedEnter) && savedEnter >= 0 && savedEnter <= 15) ? savedEnter : 3;
            var isPDF = (format === "pdf");

            _pendingPrintState = {
                format: format,
                judul: judul || "EVALUASI TRIKA SENTIA",
                soalList: soalList,
                meta: metaOpt || {},
                defPG: jmlPG,
                defIS: jmlIS,
                defPGK: jmlPGK,
                defEssay: jmlEssay
            };

            var ringkasanSub = (defPGOnly > 0 ? defPGOnly + " PG" : "") +
                (jmlPGK > 0 ? ((defPGOnly > 0 ? ", " : "") + jmlPGK + " PGK") : "") +
                (jmlIS > 0 ? ((jmlPG > 0 ? ", " : "") + jmlIS + " IS") : "") +
                (jmlEssay > 0 ? (((jmlPG > 0 || jmlIS > 0) ? ", " : "") + jmlEssay + " Essay") : "");

            var formatKopHtml = isPDF
                ? '<div style="margin-bottom:10px;">' +
                    '<div class="ts-label">1. Format Halaman Soal</div>' +
                    '<div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">' +
                        '<label style="display:flex; flex-direction:column; gap:3px; padding:10px; border-radius:10px; border:1.5px solid var(--ts-brown); background:var(--ts-cream); cursor:pointer;">' +
                            '<span style="font-weight:800; font-size:12.5px; color:var(--ts-brown);"><input type="radio" name="ts-exp-tpl" value="trika" checked> 🏫 Kop Trika Sentia</span>' +
                            '<span class="ts-text-muted" style="font-size:11px;">Pakai kop resmi Trika Sentia &amp; jarak standar.</span>' +
                        '</label>' +
                        '<label style="display:flex; flex-direction:column; gap:4px; padding:10px; border-radius:10px; border:1.5px solid var(--ts-border); background:#fff; cursor:pointer;">' +
                            '<span style="font-weight:800; font-size:12.5px; color:var(--ts-brown);"><input type="radio" id="ts-rad-umum" name="ts-exp-tpl" value="umum"> 📄 Umum (Tanpa Kop)</span>' +
                            '<div style="display:flex; align-items:center; gap:5px; font-size:11px; font-weight:700;" onclick="event.stopPropagation()">Jarak: <input type="number" id="ts-inp-enter" min="0" max="15" step="0.5" value="' + defEnter + '" style="width:52px; padding:2px 5px; border:1px solid var(--ts-orange); border-radius:6px; text-align:center;" onfocus="document.getElementById(\'ts-rad-umum\').checked=true"> × Enter</div>' +
                        '</label>' +
                    '</div>' +
                  '</div>'
                : "";

            var footerHtml = isPDF
                ? '<div style="margin-bottom:10px;">' +
                    '<div class="ts-label">2. Teks Footer (Bawah Halaman)</div>' +
                    '<div style="display:grid; grid-template-columns:1fr 1fr; gap:6px; background:#fff; border:1px solid var(--ts-border); border-radius:10px; padding:9px 11px; font-size:11.5px; font-weight:700;">' +
                        '<label style="cursor:pointer;"><input type="radio" name="ts-exp-footer" value="latihan" checked> Latihan Soal [Judul]</label>' +
                        '<label style="cursor:pointer;"><input type="radio" name="ts-exp-footer" value="prepost"> Pre-Test / Post-Test Trika Sentia</label>' +
                        '<label style="cursor:pointer;"><input type="radio" name="ts-exp-footer" value="evaluasi"> Evaluasi: [Judul]</label>' +
                        '<label style="cursor:pointer;"><input type="radio" name="ts-exp-footer" value="none"> Tanpa Footer</label>' +
                    '</div>' +
                  '</div>'
                : "";

            var bodyHtml =
                '<div style="background:var(--ts-cream); border:1px solid var(--ts-border); border-radius:10px; padding:8px 12px; margin-bottom:10px; font-size:12px;">' +
                    '<strong>' + escHtml(judul) + '</strong> <span class="ts-badge ts-badge-brown" style="font-size:10.5px;">' + escHtml(ringkasanSub || "0 Soal") + '</span>' +
                '</div>' +
                formatKopHtml +
                '<label style="display:flex; align-items:center; gap:8px; background:#FFFBEB; border:1.5px solid #F59E0B; border-radius:10px; padding:9px 11px; margin-bottom:10px; cursor:pointer; font-size:12px; color:#78350F;">' +
                    '<input type="checkbox" id="ts-exp-kunci" style="width:16px; height:16px; accent-color:#D97706;">' +
                    '<span><b>🔑 Sertakan Kunci Jawaban &amp; Pembahasan</b> (untuk arsip tutor)</span>' +
                '</label>' +
                footerHtml +
                '<div class="ts-label">' + (isPDF ? "3. " : "") + 'Lembar Jawaban Siswa (Sinkron Mesin Foto Pembaca LJK)</div>' +
                '<div style="display:flex; flex-direction:column; gap:8px; margin-bottom:12px;">' +
                    '<label style="display:flex; align-items:center; gap:8px; background:#fff; border:1.5px solid var(--ts-border); border-radius:10px; padding:8px 11px; cursor:pointer; font-size:12px; font-weight:700;">' +
                        '<input type="radio" name="ts-exp-ljk" value="none"> Tanpa Lembar Jawaban' +
                    '</label>' +
                    '<div style="background:#fff; border:2px solid var(--ts-blue); border-radius:10px; padding:10px 12px; display:flex; flex-direction:column; gap:7px;">' +
                        '<label style="display:flex; justify-content:space-between; align-items:center; cursor:pointer; font-size:12px; font-weight:800; color:var(--ts-brown);">' +
                            '<span><input type="radio" id="ts-rad-ljk-auto" name="ts-exp-ljk" value="auto"' + (!isSemuaPGK ? " checked" : "") + '> 📋 LJK Sinkron (PG + IS Kotak 20 Huruf + 4 Sudut Kalibrasi)</span>' +
                            '<span class="ts-badge ts-badge-blue" style="font-size:10px;">Auto-Scan</span>' +
                        '</label>' +
                        '<div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap; padding-left:20px; font-size:11.5px; font-weight:700;">' +
                            'Jml PG: <input type="number" id="ts-ljk-pg" min="0" max="120" value="' + jmlPG + '" style="width:54px; padding:3px 5px; border:1.5px solid var(--ts-blue); border-radius:6px; text-align:center;" oninput="window.tsPrinterSoal.updateLjkPreview()">' +
                            'Jml IS: <input type="number" id="ts-ljk-is" min="0" max="80" value="' + jmlIS + '" style="width:54px; padding:3px 5px; border:1.5px solid var(--ts-blue); border-radius:6px; text-align:center;" oninput="window.tsPrinterSoal.updateLjkPreview()">' +
                            '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsPrinterSoal.setLjkPreset(' + jmlPG + ',' + jmlIS + ')">↺ Sesuai Soal</button>' +
                            '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsPrinterSoal.setLjkPreset(40,20)">40 PG + 20 IS</button>' +
                            '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsPrinterSoal.setLjkPreset(80,0)">80 PG</button>' +
                        '</div>' +
                        '<div id="ts-ljk-auto-info" style="margin-left:20px; background:var(--ts-blue-soft); border:1px dashed #93C5FD; border-radius:7px; padding:5px 9px; font-size:11px; color:#1D4ED8; font-weight:700;">' + ringkasanLayoutLJK(jmlPG, jmlIS) + '</div>' +
                    '</div>' +
                    '<div style="background:#FAF5FF; border:2px solid #8E44AD; border-radius:10px; padding:9px 12px; display:flex; flex-direction:column; gap:6px;">' +
                        '<label style="display:flex; justify-content:space-between; align-items:center; cursor:pointer; font-size:12px; font-weight:800; color:#6B21A8;">' +
                            '<span><input type="radio" id="ts-rad-ljk-pgk" name="ts-exp-ljk" value="pgk"' + (isSemuaPGK ? " checked" : "") + '> ☑️ LJK Khusus PGK (Multi-Jawaban Hitam)</span>' +
                            '<span class="ts-badge" style="background:#F3E8FF; color:#6B21A8; font-size:10px;">PGK</span>' +
                        '</label>' +
                        '<div style="display:flex; gap:10px; align-items:center; flex-wrap:wrap; padding-left:20px; font-size:11.5px; font-weight:700; color:#4C1D95;">' +
                            'Jml PGK: <input type="number" id="ts-ljk-pgk-cnt" min="1" max="120" value="' + (jmlPGK || jmlPG || 20) + '" style="width:54px; padding:3px 5px; border:1.5px solid #8E44AD; border-radius:6px; text-align:center;" oninput="document.getElementById(\'ts-rad-ljk-pgk\').checked=true">' +
                            'Opsi: <select id="ts-ljk-pgk-opsi" style="padding:3px 7px; border:1.5px solid #8E44AD; border-radius:6px;" onchange="document.getElementById(\'ts-rad-ljk-pgk\').checked=true"><option value="4"' + (defOpsiPGK === 4 ? " selected" : "") + '>4 Opsi (A–D)</option><option value="5"' + (defOpsiPGK === 5 ? " selected" : "") + '>5 Opsi (A–E)</option></select>' +
                        '</div>' +
                    '</div>' +
                    '<label style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; background:#fff; border:1.5px solid var(--ts-border); border-radius:10px; padding:8px 11px; cursor:pointer; font-size:12px; font-weight:700;">' +
                        '<span><input type="checkbox" id="ts-exp-essay"' + (jmlEssay > 0 ? " checked" : "") + ' style="accent-color:var(--ts-teal);"> ✍️ Sertakan Halaman Jawaban Essay (Full Garis Spasi 1,5)</span>' +
                        '<span onclick="event.stopPropagation()">Hal: <input type="number" id="ts-exp-essay-hal" min="1" max="4" value="1" style="width:46px; padding:2px 5px; border:1px solid var(--ts-teal); border-radius:6px; text-align:center;" oninput="document.getElementById(\'ts-exp-essay\').checked=true"></span>' +
                    '</label>' +
                '</div>' +
                '<div style="display:flex; justify-content:flex-end; gap:8px;">' +
                    '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsApp.closeModal(\'modal-ts-dynamic\')">Batal</button>' +
                    '<button type="button" class="ts-btn ts-btn-success ts-btn-sm" onclick="window.tsPrinterSoal.eksekusiCetak()">' + (isPDF ? "🖨️ Cetak / Simpan PDF Sekarang" : "📄 Download Word (.doc) Sekarang") + '</button>' +
                '</div>';

            window.tsApp.openDynamicModal(isPDF ? "🖨️ Pengaturan Cetak Soal & LJK (PDF)" : "📄 Pengaturan Export Soal & LJK (Word)", bodyHtml, 580);
        },

        setLjkPreset: function(pg, is) {
            var elPg = document.getElementById("ts-ljk-pg");
            var elIs = document.getElementById("ts-ljk-is");
            if (elPg) elPg.value = String(pg);
            if (elIs) elIs.value = String(is);
            this.updateLjkPreview();
        },

        updateLjkPreview: function() {
            var rad = document.getElementById("ts-rad-ljk-auto");
            if (rad) rad.checked = true;
            var pg = Math.max(0, Math.min(120, parseInt((document.getElementById("ts-ljk-pg") || {}).value, 10) || 0));
            var is = Math.max(0, Math.min(80, parseInt((document.getElementById("ts-ljk-is") || {}).value, 10) || 0));
            var info = document.getElementById("ts-ljk-auto-info");
            if (info) info.innerText = ringkasanLayoutLJK(pg, is);
        },

        eksekusiCetak: function() {
            var st = _pendingPrintState;
            if (!st) return;

            var tplEl = document.querySelector('input[name="ts-exp-tpl"]:checked');
            var modeTpl = tplEl ? tplEl.value : "trika";
            var ljkEl = document.querySelector('input[name="ts-exp-ljk"]:checked');
            var jenisLjk = ljkEl ? ljkEl.value : "auto";
            var footEl = document.querySelector('input[name="ts-exp-footer"]:checked');
            var footerType = footEl ? footEl.value : "latihan";

            var cetakKunci = Boolean((document.getElementById("ts-exp-kunci") || {}).checked);
            var cetakEssay = Boolean((document.getElementById("ts-exp-essay") || {}).checked);
            var jmlHalEssay = Math.max(1, Math.min(4, parseInt((document.getElementById("ts-exp-essay-hal") || {}).value, 10) || 1));
            var totalLjkPG = Math.max(0, Math.min(120, parseInt((document.getElementById("ts-ljk-pg") || {}).value, 10) || 0));
            var totalLjkIS = Math.max(0, Math.min(80, parseInt((document.getElementById("ts-ljk-is") || {}).value, 10) || 0));
            var totalLjkPGK = Math.max(1, Math.min(120, parseInt((document.getElementById("ts-ljk-pgk-cnt") || {}).value, 10) || 20));
            var opsiPGK = parseInt((document.getElementById("ts-ljk-pgk-opsi") || {}).value, 10) === 4 ? 4 : 5;
            var enterUmum = parseFloat((document.getElementById("ts-inp-enter") || {}).value);
            if (isNaN(enterUmum) || enterUmum < 0) enterUmum = 3;
            if (modeTpl === "umum") { try { localStorage.setItem("ts_pref_pdf_enter", String(enterUmum)); } catch (e) {} }

            window.tsApp.closeModal("modal-ts-dynamic");

            var isUmum = (modeTpl === "umum");
            var kopAktif = isUmum ? "" : bangunKopTrikaSentia();
            var judulUpper = String(st.judul || "EVALUASI TRIKA SENTIA").trim().toUpperCase();
            var labelKunci = cetakKunci ? " (KUNCI &amp; PEMBAHASAN)" : "";
            var kelasInfo = (st.meta && st.meta.kelas) ? (" • " + st.meta.kelas) : "";

            var footerText = "";
            if (st.format === "pdf" && footerType !== "none") {
                if (footerType === "latihan") footerText = "Latihan Soal " + judulUpper + kelasInfo;
                else if (footerType === "prepost") footerText = "Pre-Test / Post-Test — Trika Sentia Learning Centre";
                else if (footerType === "evaluasi") footerText = "Evaluasi: " + judulUpper;
            }

            var jmlPGOnly = Math.max(0, st.defPG - st.defPGK);
            var perintahHtml = "";
            if (!cetakKunci) {
                if (jenisLjk === "pgk" || (st.defPGK > 0 && jmlPGOnly === 0 && st.defIS === 0)) {
                    perintahHtml = '<p class="MsoNormal" style="margin:6pt 0 0 0; font-family:\'Times New Roman\',Times,serif; font-size:9.5pt; font-style:italic;"><b>Petunjuk:</b> Soal berupa <b>Pilihan Ganda Kompleks (PGK)</b>. Hitamkan penuh <b>semua kotak jawaban yang benar</b> pada Lembar Jawaban.</p>';
                } else if (st.defPGK > 0) {
                    perintahHtml = '<p class="MsoNormal" style="margin:6pt 0 0 0; font-family:\'Times New Roman\',Times,serif; font-size:9.5pt; font-style:italic;"><b>Petunjuk:</b> Untuk PG hitamkan 1 jawaban paling tepat; untuk PGK hitamkan semua jawaban yang benar.</p>';
                }
            }

            var identitasSoalHtml =
                '<div style="margin-bottom:13pt; page-break-inside:avoid; break-inside:avoid;">' +
                    '<p class="MsoNormal" align="center" style="margin:0 0 8pt 0; font-family:\'Times New Roman\',Times,serif; font-size:14pt; font-weight:bold; text-align:center; line-height:1.45; text-transform:uppercase;">' + escHtml(judulUpper) + labelKunci + '</p>' +
                    (cetakKunci ? "" : '<p class="MsoNormal" style="margin:0; font-family:\'Times New Roman\',Times,serif; font-size:10pt; line-height:1.5;">NAMA &nbsp;: _______________________ &nbsp;&nbsp;&nbsp; TANGGAL : ___________________</p><p class="MsoNormal" style="margin:0; font-family:\'Times New Roman\',Times,serif; font-size:10pt; line-height:1.5;">KELAS : _______________________</p>' + perintahHtml) +
                '</div>';

            var identitasLjkHtml =
                '<div style="margin-bottom:8pt; page-break-inside:avoid; break-inside:avoid;">' +
                    '<p class="MsoNormal" style="margin:0; font-family:\'Times New Roman\',Times,serif; font-size:10pt; line-height:1.5;">NAMA &nbsp;: _______________________ &nbsp;&nbsp;&nbsp; TANGGAL : ___________________</p>' +
                    '<p class="MsoNormal" style="margin:0; font-family:\'Times New Roman\',Times,serif; font-size:10pt; line-height:1.5;">KELAS : _______________________ &nbsp;&nbsp;&nbsp; JENIS &nbsp;&nbsp;: [ ] Pre-Test &nbsp; [ ] Post-Test</p>' +
                '</div>';

            var jarakBawah = isUmum ? (Number((enterUmum * 14).toFixed(1)) + "pt") : "12pt";
            var soalHtml = "";
            st.soalList.forEach(function(q, i) {
                var qText = q.question;
                if (q.type === "IS" && qText.indexOf("....") === -1) qText += " ....";
                else if (q.type === "Essay" && !cetakKunci) qText += "<br>........................................................................................................................<br>........................................................................................................................";

                soalHtml += '<div class="soal-item-cetak" style="margin-bottom:' + jarakBawah + '; page-break-inside:auto; break-inside:auto;">';
                soalHtml += '<p class="MsoNormal" style="margin:0; font-family:\'Times New Roman\',Times,serif; font-size:10pt; line-height:1.25; text-align:justify;">' + (i + 1) + ". " + qText + "</p>";
                if (q.options.length > 0 && q.type !== "IS" && q.type !== "Essay") {
                    q.options.forEach(function(o) {
                        soalHtml += '<p class="MsoNormal" style="margin:0; font-family:\'Times New Roman\',Times,serif; font-size:10pt; line-height:1.25; text-align:justify;">' + o.label + ". " + o.text + "</p>";
                    });
                }
                if (cetakKunci) {
                    var sep = (q.type === "IS" || q.type === "Essay") ? " | " : ", ";
                    var kStr = q.correct.length > 0 ? q.correct.join(sep) : "-";
                    soalHtml += '<div style="margin-top:4pt; padding:4pt 6pt; border-left:2.5px solid #5C371C; background:#F7F2EC; font-family:\'Times New Roman\',Times,serif; font-size:9.5pt; line-height:1.25;"><b>Kunci:</b> ' + escHtml(kStr) + '<br><b>Pembahasan:</b> ' + escHtml(q.explanation || "Tidak ada pembahasan.") + '</div>';
                }
                soalHtml += "</div>";
            });

            var ljkPages = [];
            if (jenisLjk === "pgk" && totalLjkPGK > 0) {
                var offPgk = 0, halKe = 1, totHalPgk = Math.ceil(totalLjkPGK / 80);
                var ptjPgk = bangunBlokPetunjukContohPGK(opsiPGK);
                while (offPgk < totalLjkPGK) {
                    var lS = offPgk + 1, lE = Math.min(totalLjkPGK, offPgk + 40);
                    var rS = offPgk + 41, rE = Math.min(totalLjkPGK, offPgk + 80);
                    var hasR = rE >= rS;
                    var badgeH = totHalPgk > 1 ? (" — HALAMAN " + halKe) : "";
                    var isiPgk = hasR
                        ? '<table style="width:100%; border-collapse:collapse; border:none; font-family:\'Times New Roman\',Times,serif;"><tr><td style="width:48%; vertical-align:top; border:none; padding-right:10pt;"><p style="font-weight:bold; font-size:9.5pt; margin:0 0 4pt 0;">PGK (' + lS + " - " + lE + ")</p>" + bangunTabelPGKLJK(lS, lE, opsiPGK) + '</td><td style="width:4%; border:none;"></td><td style="width:48%; vertical-align:top; border:none; padding-left:10pt;"><p style="font-weight:bold; font-size:9.5pt; margin:0 0 4pt 0;">PGK (' + rS + " - " + rE + ")</p>" + bangunTabelPGKLJK(rS, rE, opsiPGK) + "</td></tr></table>"
                        : '<table style="width:100%; border-collapse:collapse; border:none; font-family:\'Times New Roman\',Times,serif;"><tr><td style="width:45%; vertical-align:top; border:none;"><p style="font-weight:bold; font-size:9.5pt; margin:0 0 4pt 0;">PGK (' + lS + " - " + lE + ")</p>" + bangunTabelPGKLJK(lS, lE, opsiPGK) + '</td><td style="width:55%; border:none;"></td></tr></table>';
                    ljkPages.push(kopAktif + '<p class="MsoNormal" align="center" style="text-align:center; font-family:\'Times New Roman\',Times,serif; font-size:13pt; font-weight:bold; margin:4pt 0 6pt 0;">LEMBAR JAWABAN PGK' + badgeH + "</p>" + identitasLjkHtml + ptjPgk + bungkusDenganMarker4Sudut(isiPgk));
                    offPgk += 80;
                    halKe++;
                }
            } else if (jenisLjk === "auto" && (totalLjkPG > 0 || totalLjkIS > 0)) {
                var layoutLjk = hitungKonfigurasiLayoutLJK(totalLjkPG, totalLjkIS);
                layoutLjk.pages.forEach(function(pageCfg, pIdx) {
                    var badgeHal = layoutLjk.pages.length > 1 ? (" — HALAMAN " + (pIdx + 1)) : "";
                    var ptj = bangunBlokPetunjukContohLJK(pageCfg.mode);
                    var isiTbl = "";
                    var judulLjk = "LEMBAR JAWABAN SISWA";
                    if (pageCfg.mode === "split") {
                        isiTbl = '<table style="width:100%; border-collapse:collapse; border:none; font-family:\'Times New Roman\',Times,serif;"><tr>' +
                            '<td style="width:27%; vertical-align:top; border:none; padding-right:7pt;"><p style="font-weight:bold; font-size:9pt; margin:0 0 4pt 0;">PILIHAN GANDA (' + pageCfg.pgLeft.start + " - " + pageCfg.pgLeft.end + ")</p>" + bangunTabelPGLJK(pageCfg.pgLeft.start, pageCfg.pgLeft.end) + '</td>' +
                            '<td style="width:73%; vertical-align:top; border:none; padding-left:7pt;"><p style="font-weight:bold; font-size:9pt; margin:0 0 4pt 0;">ISIAN SINGKAT (' + pageCfg.isBlock.start + " - " + pageCfg.isBlock.end + ")</p>" + bangunTabelIsianKotakLJK(pageCfg.isBlock.start, pageCfg.isBlock.count, false, pageCfg.isBlock.boxes) + "</td>" +
                        "</tr></table>";
                    } else if (pageCfg.mode === "pg-single") {
                        isiTbl = '<table style="width:100%; border-collapse:collapse; border:none; font-family:\'Times New Roman\',Times,serif;"><tr><td style="width:45%; vertical-align:top; border:none;"><p style="font-weight:bold; font-size:9.5pt; margin:0 0 4pt 0;">PILIHAN GANDA (' + pageCfg.pgLeft.start + " - " + pageCfg.pgLeft.end + ")</p>" + bangunTabelPGLJK(pageCfg.pgLeft.start, pageCfg.pgLeft.end) + '</td><td style="width:55%; border:none;"></td></tr></table>';
                    } else if (pageCfg.mode === "pg-double") {
                        isiTbl = '<table style="width:100%; border-collapse:collapse; border:none; font-family:\'Times New Roman\',Times,serif;"><tr><td style="width:48%; vertical-align:top; border:none; padding-right:10pt;"><p style="font-weight:bold; font-size:9.5pt; margin:0 0 4pt 0;">PILIHAN GANDA (' + pageCfg.pgLeft.start + " - " + pageCfg.pgLeft.end + ")</p>" + bangunTabelPGLJK(pageCfg.pgLeft.start, pageCfg.pgLeft.end) + '</td><td style="width:4%; border:none;"></td><td style="width:48%; vertical-align:top; border:none; padding-left:10pt;"><p style="font-weight:bold; font-size:9.5pt; margin:0 0 4pt 0;">PILIHAN GANDA (' + pageCfg.pgRight.start + " - " + pageCfg.pgRight.end + ")</p>" + bangunTabelPGLJK(pageCfg.pgRight.start, pageCfg.pgRight.end) + "</td></tr></table>";
                    } else if (pageCfg.mode === "is-full") {
                        judulLjk = "LEMBAR JAWABAN ISIAN";
                        isiTbl = '<p style="font-weight:bold; font-size:9.5pt; margin:0 0 4pt 0; font-family:\'Times New Roman\',Times,serif;">ISIAN SINGKAT (' + pageCfg.isBlock.start + " - " + pageCfg.isBlock.end + ")</p>" + bangunTabelIsianKotakLJK(pageCfg.isBlock.start, pageCfg.isBlock.count, true, pageCfg.isBlock.boxes);
                    }
                    ljkPages.push(kopAktif + '<p class="MsoNormal" align="center" style="text-align:center; font-family:\'Times New Roman\',Times,serif; font-size:13pt; font-weight:bold; margin:4pt 0 6pt 0;">' + judulLjk + badgeHal + "</p>" + identitasLjkHtml + ptj + bungkusDenganMarker4Sudut(isiTbl));
                });
            }

            if (cetakEssay) {
                var adaFoot = (st.format === "pdf" && footerType !== "none");
                for (var eP = 1; eP <= jmlHalEssay; eP++) ljkPages.push(bangunHalamanJawabanEssay(eP, jmlHalEssay, adaFoot));
            }

            // EXPORT WORD (.doc — PRINT LAYOUT 2 KOLOM + LJK)
            if (st.format === "word") {
                var wordHtml =
                    '<html xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">' +
                    '<head><meta charset="utf-8"><title>' + escHtml(judulUpper) + '</title>' +
                    '<!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View><w:Zoom>100</w:Zoom><w:DoNotOptimizeForBrowser/></w:WordDocument></xml><![endif]-->' +
                    '<style>' +
                        'p.MsoNormal, div.MsoNormal, li.MsoNormal { margin:0in; font-size:10.0pt; font-family:"Times New Roman",Times,serif; }' +
                        '@page Section1 { size:595.3pt 841.9pt; margin:36.0pt 36.0pt 0pt 36.0pt; mso-header-margin:36.0pt; mso-footer-margin:36.0pt; mso-paper-source:0; }' +
                        'div.Section1 { page:Section1; }' +
                        '@page Section2 { size:595.3pt 841.9pt; margin:10pt 36.0pt 36.0pt 36.0pt; mso-columns:2 even 21.3pt; mso-header-margin:36.0pt; mso-footer-margin:36.0pt; mso-paper-source:0; }' +
                        'div.Section2 { page:Section2; }' +
                        '@page Section3 { size:595.3pt 841.9pt; margin:36.0pt 36.0pt 14.4pt 36.0pt; mso-header-margin:36.0pt; mso-footer-margin:14.4pt; mso-paper-source:0; }' +
                        'div.Section3 { page:Section3; }' +
                    '</style></head><body lang="ID" style="tab-interval:36.0pt; margin:0; padding:0;">' +
                    '<div class="Section1">' + kopAktif + identitasSoalHtml + '</div>' +
                    '<span style="font-size:10.0pt; font-family:\'Times New Roman\',Times,serif;"><br clear="all" style="page-break-before:auto; mso-break-type:section-break"></span>' +
                    '<div class="Section2">' + soalHtml + '</div>';
                ljkPages.forEach(function(pHtml) {
                    wordHtml += '<span style="font-size:10.0pt; font-family:\'Times New Roman\',Times,serif;"><br clear="all" style="page-break-before:always; mso-break-type:section-break"></span>' +
                                '<div class="Section3">' + pHtml + '</div>';
                });
                wordHtml += "</body></html>";

                var blob = new Blob(["\ufeff", wordHtml], { type: "application/msword" });
                var url = URL.createObjectURL(blob);
                var link = document.createElement("a");
                link.href = url;
                link.download = judulUpper.replace(/[^a-zA-Z0-9]/g, "_") + ".doc";
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
                setTimeout(function() { URL.revokeObjectURL(url); }, 1500);
                return;
            }

            // CETAK PDF (A4 2 KOLOM TIMES NEW ROMAN + LJK + MATHJAX)
            var cssFoot = footerText.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\r?\n/g, " ");
            var pageRule = cssFoot
                ? '@page { size:A4 portrait; margin:0.5in 0.5in 0.72in 0.5in; @bottom-left { content:"' + cssFoot + '"; font-family:"Times New Roman",Times,serif; font-size:9pt; font-style:italic; color:#333; border-top:1px solid #000; padding-top:4pt; margin-top:6pt; vertical-align:top; } @bottom-right { content:"Hal. " counter(page); font-family:"Times New Roman",Times,serif; font-size:9pt; font-style:italic; color:#333; border-top:1px solid #000; padding-top:4pt; margin-top:6pt; vertical-align:top; white-space:nowrap; } }'
                : '@page { size:A4 portrait; margin:0.5in; }';

            var baseHref = window.location.href.replace(/[^/]*$/, "");
            var pdfHtml =
                '<!DOCTYPE html><html><head><meta charset="utf-8"><base href="' + baseHref + '"><title>' + escHtml(judulUpper) + '</title>' +
                '<script>window.MathJax = { tex: { inlineMath: [["$","$"],["\\\\(","\\\\)"]], displayMath: [["$$","$$"],["\\\\[","\\\\]"]] }, startup: { pageReady: function() { return MathJax.startup.defaultPageReady().then(function() { window.mathjaxRendered = true; }); } } };</script>' +
                '<script async src="https://cdn.jsdelivr.net/npm/mathjax@3/es5/tex-mml-chtml.js"></script>' +
                '<style>' + pageRule + ' * { box-sizing:border-box; -webkit-print-color-adjust:exact !important; print-color-adjust:exact !important; } body { font-family:"Times New Roman",Times,serif; font-size:10pt; color:#000; margin:0; padding:0; background:#fff; } img { max-width:100%; height:auto; } .satu-kolom { width:100%; text-align:left; } .dua-kolom { column-count:2; column-gap:2.13ch; width:100%; text-align:left; column-fill:auto; } .soal-item-cetak, .dua-kolom p { break-inside:auto !important; page-break-inside:auto !important; orphans:1; widows:1; } .dua-kolom .soal-item-cetak:last-child { margin-bottom:0 !important; } .page-break { page-break-before:always; break-before:page; }</style></head>' +
                '<body><div class="satu-kolom">' + kopAktif + identitasSoalHtml + '</div><div class="dua-kolom">' + soalHtml + '</div>';
            ljkPages.forEach(function(pHtml) { pdfHtml += '<div class="page-break satu-kolom">' + pHtml + '</div>'; });
            pdfHtml += "</body></html>";

            var printWin = window.open("", "_blank", "width=860,height=720");
            if (!printWin) {
                window.tsApp.toast("Pop-up diblokir browser. Izinkan pop-up untuk mencetak PDF.", "error");
                return;
            }
            printWin.document.open();
            printWin.document.write(pdfHtml);
            printWin.document.close();

            var printed = false;
            function lanjutPrint() {
                if (printed) return;
                printed = true;
                printWin.focus();
                var attempts = 35;
                var timer = setInterval(function() {
                    if (printWin.mathjaxRendered || attempts <= 0) {
                        clearInterval(timer);
                        setTimeout(function() { printWin.print(); printWin.close(); }, 300);
                    }
                    attempts--;
                }, 100);
            }

            var imgs = Array.from(printWin.document.querySelectorAll("img")).filter(function(im) { return !im.complete; });
            if (imgs.length > 0) {
                var sisa = imgs.length;
                imgs.forEach(function(im) {
                    im.onload = im.onerror = function() { sisa--; if (sisa <= 0) lanjutPrint(); };
                });
                setTimeout(lanjutPrint, 1800);
            } else {
                lanjutPrint();
            }
        }
    };

    // =========================================================================
    // 3. MESIN PENGOLAH CITRA & PEMBACA FOTO LJK (4-CORNER HOMOGRAPHY + OMR + OCR)
    // =========================================================================
    function buatIntegralImageGray(gray, w, h) {
        var stride = w + 1;
        var sat = new Int32Array(stride * (h + 1));
        for (var y = 0; y < h; y++) {
            var rowSum = 0, yOff = y * w, satRow = (y + 1) * stride, satPrev = y * stride;
            for (var x = 0; x < w; x++) {
                rowSum += gray[yOff + x];
                sat[satRow + x + 1] = sat[satPrev + x + 1] + rowSum;
            }
        }
        return sat;
    }

    function binarisasiAdaptif(gray, sat, w, h, radius, offsetC) {
        var stride = w + 1, bin = new Uint8Array(w * h), r = radius || 18, c = offsetC || 14;
        for (var y = 0; y < h; y++) {
            var y1 = Math.max(0, y - r), y2 = Math.min(h - 1, y + r);
            var rowY1 = y1 * stride, rowY2 = (y2 + 1) * stride, dy = y2 - y1 + 1, outRow = y * w;
            for (var x = 0; x < w; x++) {
                var x1 = Math.max(0, x - r), x2 = Math.min(w - 1, x + r);
                var sum = sat[rowY2 + x2 + 1] - sat[rowY1 + x2 + 1] - sat[rowY2 + x1] + sat[rowY1 + x1];
                bin[outRow + x] = (gray[outRow + x] < (sum / (dy * (x2 - x1 + 1)) - c)) ? 1 : 0;
            }
        }
        return bin;
    }

    function cariPuncakProyeksi(arr, startIdx, endIdx, threshold, minGap) {
        var peaks = [], s = Math.max(0, startIdx), e = Math.min(arr.length - 1, endIdx), i = s;
        while (i <= e) {
            if (arr[i] >= threshold) {
                var bestIdx = i, bestVal = arr[i], j = i + 1;
                while (j <= e && (j - bestIdx) <= minGap) {
                    if (arr[j] > bestVal) { bestVal = arr[j]; bestIdx = j; }
                    j++;
                }
                peaks.push({ idx: bestIdx, val: bestVal });
                i = bestIdx + minGap;
            } else i++;
        }
        return peaks;
    }

    function snapGaris(peaks, expected, tol) {
        var best = expected, bestScore = -1;
        for (var i = 0; i < peaks.length; i++) {
            if (Math.abs(peaks[i].idx - expected) <= tol && peaks[i].val > bestScore) {
                bestScore = peaks[i].val;
                best = peaks[i].idx;
            }
        }
        return Math.round(best);
    }

    function selesaikanHomografi4Titik(dstPts, srcPts) {
        var A = [], b = [];
        for (var i = 0; i < 4; i++) {
            var u = dstPts[i].x, v = dstPts[i].y, x = srcPts[i].x, y = srcPts[i].y;
            A.push([u, v, 1, 0, 0, 0, -u * x, -v * x]); b.push(x);
            A.push([0, 0, 0, u, v, 1, -u * y, -v * y]); b.push(y);
        }
        for (var col = 0; col < 8; col++) {
            var maxRow = col;
            for (var r = col + 1; r < 8; r++) if (Math.abs(A[r][col]) > Math.abs(A[maxRow][col])) maxRow = r;
            var tmpA = A[col]; A[col] = A[maxRow]; A[maxRow] = tmpA;
            var tmpB = b[col]; b[col] = b[maxRow]; b[maxRow] = tmpB;
            var piv = A[col][col];
            if (Math.abs(piv) < 1e-10) return null;
            for (var c = col; c < 8; c++) A[col][c] /= piv;
            b[col] /= piv;
            for (var r2 = 0; r2 < 8; r2++) {
                if (r2 === col) continue;
                var f = A[r2][col];
                for (var c2 = col; c2 < 8; c2++) A[r2][c2] -= f * A[col][c2];
                b[r2] -= f * b[col];
            }
        }
        return [b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7], 1];
    }

    function deteksiDanLuruskan4Sudut(mainCanv, bin, w, h) {
        var dw = Math.floor(w / 2), dh = Math.floor(h / 2);
        var dBin = new Uint8Array(dw * dh);
        for (var y = 0; y < dh; y++) {
            var r0 = (y * 2) * w, r1 = (y * 2 + 1) * w, outR = y * dw;
            for (var x = 0; x < dw; x++) {
                var x2 = x * 2;
                dBin[outR + x] = (bin[r0 + x2] + bin[r0 + x2 + 1] + bin[r1 + x2] + bin[r1 + x2 + 1] >= 2) ? 1 : 0;
            }
        }
        var visited = new Uint8Array(dw * dh), stack = new Int32Array(dw * dh);
        var minDim = Math.max(6, Math.round(dw * 0.009)), maxDim = Math.round(dw * 0.048), candidates = [];

        for (var yy = Math.round(dh * 0.08); yy < Math.round(dh * 0.98); yy++) {
            var rowOff = yy * dw;
            for (var xx = 2; xx < dw - 2; xx++) {
                var idx = rowOff + xx;
                if (!dBin[idx] || visited[idx]) continue;
                var sp = 0; stack[sp++] = idx; visited[idx] = 1;
                var area = 0, minX = xx, maxX = xx, minY = yy, maxY = yy;
                while (sp > 0) {
                    var cur = stack[--sp], cy = Math.floor(cur / dw), cx = cur - cy * dw;
                    area++;
                    if (cx < minX) minX = cx; if (cx > maxX) maxX = cx;
                    if (cy < minY) minY = cy; if (cy > maxY) maxY = cy;
                    if (cx > 0 && dBin[cur - 1] && !visited[cur - 1]) { visited[cur - 1] = 1; stack[sp++] = cur - 1; }
                    if (cx < dw - 1 && dBin[cur + 1] && !visited[cur + 1]) { visited[cur + 1] = 1; stack[sp++] = cur + 1; }
                    if (cy > 0 && dBin[cur - dw] && !visited[cur - dw]) { visited[cur - dw] = 1; stack[sp++] = cur - dw; }
                    if (cy < dh - 1 && dBin[cur + dw] && !visited[cur + dw]) { visited[cur + dw] = 1; stack[sp++] = cur + dw; }
                }
                var bw = maxX - minX + 1, bh = maxY - minY + 1;
                if (bw < minDim || bh < minDim || bw > maxDim || bh > maxDim) continue;
                var ratio = bw / bh, fill = area / (bw * bh);
                if (ratio < 0.62 || ratio > 1.62 || fill < 0.72) continue;
                candidates.push({ cx: ((minX + maxX) / 2) * 2, cy: ((minY + maxY) / 2) * 2, size: bw + bh, fill: fill });
            }
        }
        if (candidates.length < 4) return null;

        var leftC = candidates.filter(function(c) { return c.cx < w * 0.42; });
        var rightC = candidates.filter(function(c) { return c.cx > w * 0.58; });
        if (leftC.length < 2 || rightC.length < 2) return null;

        var bestQuad = null, bestScore = -1;
        for (var i = 0; i < leftC.length; i++) {
            for (var j = 0; j < leftC.length; j++) {
                var tl = leftC[i], bl = leftC[j];
                if (bl.cy <= tl.cy + w * 0.08 || Math.abs(bl.cx - tl.cx) > w * 0.14) continue;
                for (var k = 0; k < rightC.length; k++) {
                    var tr = rightC[k];
                    if (tr.cx - tl.cx < w * 0.48 || Math.abs(tr.cy - tl.cy) > h * 0.14) continue;
                    for (var m = 0; m < rightC.length; m++) {
                        var br = rightC[m];
                        if (br.cy <= tr.cy + w * 0.08 || Math.abs(br.cx - tr.cx) > w * 0.14 || Math.abs(br.cy - bl.cy) > h * 0.14) continue;
                        var sz = [tl.size, tr.size, bl.size, br.size];
                        var minS = Math.min.apply(null, sz), maxS = Math.max.apply(null, sz);
                        if (maxS / Math.max(1, minS) > 1.75) continue;
                        var topW = Math.hypot(tr.cx - tl.cx, tr.cy - tl.cy), botW = Math.hypot(br.cx - bl.cx, br.cy - bl.cy);
                        var leftH = Math.hypot(bl.cx - tl.cx, bl.cy - tl.cy), rightH = Math.hypot(br.cx - tr.cx, br.cy - tr.cy);
                        var wDiff = Math.abs(topW - botW) / Math.max(topW, botW), hDiff = Math.abs(leftH - rightH) / Math.max(leftH, rightH);
                        if (wDiff > 0.16 || hDiff > 0.16) continue;
                        var score = (topW / w) * 3.0 + ((tl.fill + tr.fill + bl.fill + br.fill) / 4) * 2.0 - (wDiff + hDiff) * 3.5 - ((maxS - minS) / maxS);
                        if (score > bestScore) { bestScore = score; bestQuad = { tl: tl, tr: tr, br: br, bl: bl }; }
                    }
                }
            }
        }
        if (!bestQuad) return null;

        var avgW = (Math.hypot(bestQuad.tr.cx - bestQuad.tl.cx, bestQuad.tr.cy - bestQuad.tl.cy) + Math.hypot(bestQuad.br.cx - bestQuad.bl.cx, bestQuad.br.cy - bestQuad.bl.cy)) / 2;
        var avgH = (Math.hypot(bestQuad.bl.cx - bestQuad.tl.cx, bestQuad.bl.cy - bestQuad.tl.cy) + Math.hypot(bestQuad.br.cx - bestQuad.tr.cx, bestQuad.br.cy - bestQuad.tr.cy)) / 2;
        var outW = 1400, outH = Math.max(220, Math.min(2200, Math.round(outW * (avgH / Math.max(1, avgW)))));
        var H = selesaikanHomografi4Titik(
            [{ x: 0, y: 0 }, { x: outW, y: 0 }, { x: outW, y: outH }, { x: 0, y: outH }],
            [{ x: bestQuad.tl.cx, y: bestQuad.tl.cy }, { x: bestQuad.tr.cx, y: bestQuad.tr.cy }, { x: bestQuad.br.cx, y: bestQuad.br.cy }, { x: bestQuad.bl.cx, y: bestQuad.bl.cy }]
        );
        if (!H) return null;

        var srcData = mainCanv.getContext("2d").getImageData(0, 0, w, h).data;
        var rectCanv = document.createElement("canvas"); rectCanv.width = outW; rectCanv.height = outH;
        var rCtx = rectCanv.getContext("2d"), dstImg = rCtx.createImageData(outW, outH), dst = dstImg.data;
        var gray = new Uint8Array(outW * outH);

        for (var v = 0; v < outH; v++) {
            var rowDst = v * outW;
            for (var u = 0; u < outW; u++) {
                var denom = H[6] * u + H[7] * v + 1;
                var sx = (H[0] * u + H[1] * v + H[2]) / denom, sy = (H[3] * u + H[4] * v + H[5]) / denom;
                var x0 = Math.floor(sx), y0 = Math.floor(sy), pOut = (rowDst + u) * 4;
                if (x0 < 0 || y0 < 0 || x0 >= w - 1 || y0 >= h - 1) {
                    dst[pOut] = 255; dst[pOut + 1] = 255; dst[pOut + 2] = 255; dst[pOut + 3] = 255; gray[rowDst + u] = 255; continue;
                }
                var fx = sx - x0, fy = sy - y0;
                var w00 = (1 - fx) * (1 - fy), w10 = fx * (1 - fy), w01 = (1 - fx) * fy, w11 = fx * fy;
                var i00 = (y0 * w + x0) * 4, i10 = i00 + 4, i01 = i00 + w * 4, i11 = i01 + 4;
                var rr = Math.round(srcData[i00] * w00 + srcData[i10] * w10 + srcData[i01] * w01 + srcData[i11] * w11);
                var gg = Math.round(srcData[i00 + 1] * w00 + srcData[i10 + 1] * w10 + srcData[i01 + 1] * w01 + srcData[i11 + 1] * w11);
                var bb = Math.round(srcData[i00 + 2] * w00 + srcData[i10 + 2] * w10 + srcData[i01 + 2] * w01 + srcData[i11 + 2] * w11);
                dst[pOut] = rr; dst[pOut + 1] = gg; dst[pOut + 2] = bb; dst[pOut + 3] = 255;
                gray[rowDst + u] = Math.round(0.299 * rr + 0.587 * gg + 0.114 * bb);
            }
        }
        rCtx.putImageData(dstImg, 0, 0);

        var sat = buatIntegralImageGray(gray, outW, outH);
        var rectBin = binarisasiAdaptif(gray, sat, outW, outH, Math.max(14, Math.round(outW * 0.013)), 14);
        for (var my = 0; my < 22; my++) {
            for (var mx = 0; mx < 22; mx++) {
                rectBin[my * outW + mx] = 0; rectBin[my * outW + (outW - 1 - mx)] = 0;
                rectBin[(outH - 1 - my) * outW + mx] = 0; rectBin[(outH - 1 - my) * outW + (outW - 1 - mx)] = 0;
            }
        }

        var annotCanv = document.createElement("canvas"); annotCanv.width = outW; annotCanv.height = outH;
        var aCtx = annotCanv.getContext("2d");
        aCtx.drawImage(rectCanv, 0, 0);
        aCtx.strokeStyle = "#06B6D4"; aCtx.lineWidth = 4; aCtx.strokeRect(2, 2, outW - 4, outH - 4);
        aCtx.fillStyle = "rgba(6, 182, 212, 0.9)"; aCtx.fillRect(10, 6, 215, 20);
        aCtx.fillStyle = "#fff"; aCtx.font = "bold 12px sans-serif"; aCtx.fillText("🎯 Kalibrasi 4 Sudut Terkunci", 16, 20);

        return { cw: outW, ch: outH, bin: rectBin, annotCanv: annotCanv, aCtx: aCtx, isRectified: true };
    }

    async function muatDanBinarisasiFoto(file) {
        var imgObj = await new Promise(function(resolve, reject) {
            var reader = new FileReader();
            reader.onload = function(ev) {
                var im = new Image();
                im.onload = function() { resolve(im); };
                im.onerror = function() { reject(new Error("Gagal membaca file gambar.")); };
                im.src = ev.target.result;
            };
            reader.onerror = function() { reject(new Error("Gagal membuka file.")); };
            reader.readAsDataURL(file);
        });

        var maxW = 1600, sc = imgObj.naturalWidth > maxW ? (maxW / imgObj.naturalWidth) : 1;
        var cw = Math.max(400, Math.round(imgObj.naturalWidth * sc)), ch = Math.max(400, Math.round(imgObj.naturalHeight * sc));
        var mainCanv = document.createElement("canvas"); mainCanv.width = cw; mainCanv.height = ch;
        var mCtx = mainCanv.getContext("2d"); mCtx.drawImage(imgObj, 0, 0, cw, ch);

        var rawRGBA = mCtx.getImageData(0, 0, cw, ch).data;
        var gray = new Uint8Array(cw * ch);
        for (var i = 0, p = 0; i < gray.length; i++, p += 4) {
            gray[i] = Math.round(0.299 * rawRGBA[p] + 0.587 * rawRGBA[p + 1] + 0.114 * rawRGBA[p + 2]);
        }
        var sat = buatIntegralImageGray(gray, cw, ch);
        var bin = binarisasiAdaptif(gray, sat, cw, ch, Math.max(14, Math.round(cw * 0.013)), 14);
        var rect = deteksiDanLuruskan4Sudut(mainCanv, bin, cw, ch);
        if (rect) return rect;

        var annotCanv = document.createElement("canvas"); annotCanv.width = cw; annotCanv.height = ch;
        var aCtx = annotCanv.getContext("2d"); aCtx.drawImage(mainCanv, 0, 0);
        return { cw: cw, ch: ch, bin: bin, annotCanv: annotCanv, aCtx: aCtx, isRectified: false };
    }

    function deteksiSatuTabel(bin, w, h, xMinFrac, xMaxFrac, numDataRows, minTableWidthFrac, isRectified) {
        var xMin = Math.max(2, Math.round(w * xMinFrac)), xMax = Math.min(w - 3, Math.round(w * xMaxFrac));
        var yScanTop = isRectified ? Math.round(h * 0.01) : Math.round(h * 0.10), yScanBot = Math.round(h * 0.985);
        var minRunLen = isRectified
            ? Math.max(34, Math.round(w * Math.min(0.28, (numDataRows + 1) * 0.015)))
            : Math.max(46, Math.round(h * Math.min(0.18, Math.max(0.045, (numDataRows + 1) * 0.011))));

        var borderCandidates = [];
        for (var x = xMin; x <= xMax; x++) {
            var bestLen = 0, bestStart = 0, bestEnd = 0, curStart = -1, gap = 0;
            for (var y = yScanTop; y <= yScanBot; y++) {
                var yOff = y * w;
                if (bin[yOff + x] || bin[yOff + x - 1] || bin[yOff + x + 1]) {
                    if (curStart === -1) curStart = y;
                    gap = 0;
                } else if (curStart !== -1) {
                    gap++;
                    if (gap > 4) {
                        var runEnd = y - gap;
                        if (runEnd - curStart > bestLen) { bestLen = runEnd - curStart; bestStart = curStart; bestEnd = runEnd; }
                        curStart = -1; gap = 0;
                    }
                }
            }
            if (curStart !== -1 && (yScanBot - gap - curStart) > bestLen) {
                bestLen = yScanBot - gap - curStart; bestStart = curStart; bestEnd = yScanBot - gap;
            }
            if (bestLen >= minRunLen) borderCandidates.push({ x: x, len: bestLen, top: bestStart, bot: bestEnd });
        }

        var tLeft = Math.round(w * (xMinFrac + 0.02)), tRight = Math.round(w * (xMaxFrac - 0.02));
        var tTop = Math.round(h * 0.18), tBot = Math.round(h * 0.85);
        if (borderCandidates.length >= 2) {
            var maxLen = borderCandidates.reduce(function(m, c) { return Math.max(m, c.len); }, 0);
            var strong = borderCandidates.filter(function(c) { return c.len >= maxLen * 0.68; });
            if (strong.length >= 2 && (strong[strong.length - 1].x - strong[0].x) >= w * (minTableWidthFrac || 0.16)) {
                tLeft = strong[0].x; tRight = strong[strong.length - 1].x;
                tTop = Math.min(strong[0].top, strong[strong.length - 1].top);
                tBot = Math.max(strong[0].bot, strong[strong.length - 1].bot);
            }
        }

        var tH = Math.max(30, tBot - tTop);
        function cariBatasKiriSub(yA, yB, xC) {
            var bX = xC, bV = -1, rX = Math.max(6, Math.round(w * 0.018));
            for (var xi = Math.max(0, xC - rX); xi <= Math.min(w - 1, xC + rX); xi++) {
                var c = 0; for (var yi = yA; yi < yB; yi++) if (bin[yi * w + xi]) c++;
                if (c > bV) { bV = c; bX = xi; }
            }
            return bX;
        }
        var slant = (cariBatasKiriSub(tTop + Math.round(tH * 0.70), tTop + Math.round(tH * 0.95), tLeft) - cariBatasKiriSub(tTop + Math.round(tH * 0.05), tTop + Math.round(tH * 0.30), tLeft)) / Math.max(1, tH * 0.65);
        if (Math.abs(slant) > 0.07) slant = 0;
        var refY = (tTop + tBot) / 2;

        var yLo = Math.max(2, tTop - 12), yHi = Math.min(h - 3, tBot + 12), hProj = new Float32Array(h);
        for (var yy = yLo; yy <= yHi; yy++) {
            var sh = Math.round((yy - refY) * slant), x1 = Math.max(0, tLeft + sh + 3), x2 = Math.min(w - 1, tRight + sh - 3), cnt = 0;
            for (var xx = x1; xx <= x2; xx++) if (bin[yy * w + xx]) cnt++;
            hProj[yy] = cnt / Math.max(1, x2 - x1);
        }
        var estH = tH / Math.max(1, numDataRows + 1);
        var hPeaks = cariPuncakProyeksi(hProj, yLo, yHi, 0.42, Math.max(4, Math.round(estH * 0.45)));
        if (hPeaks.length >= 2) { tTop = hPeaks[0].idx; tBot = hPeaks[hPeaks.length - 1].idx; }

        var dataTop = tTop + ((tBot - tTop) / (numDataRows + 1));
        if (hPeaks.length >= 2) {
            var gap1 = hPeaks[1].idx - hPeaks[0].idx, expH = (tBot - tTop) / (numDataRows + 1);
            if (gap1 >= expH * 0.55 && gap1 <= expH * 1.9) dataTop = hPeaks[1].idx;
        }

        var rowY = [], step = (tBot - dataTop) / Math.max(1, numDataRows);
        for (var rr = 0; rr <= numDataRows; rr++) rowY.push(snapGaris(hPeaks, dataTop + rr * step, step * 0.32));

        var vProj = new Float32Array(w), vy1 = Math.min(h - 2, Math.round(dataTop + 3)), vy2 = Math.min(h - 1, Math.round(tBot - 3)), vSpan = Math.max(1, vy2 - vy1);
        for (var vx = Math.max(0, tLeft - 10); vx <= Math.min(w - 1, tRight + 10); vx++) {
            var vc = 0;
            for (var vy = vy1; vy <= vy2; vy++) {
                var sx = vx + Math.round((vy - refY) * slant);
                if (sx >= 0 && sx < w && bin[vy * w + sx]) vc++;
            }
            vProj[vx] = vc / vSpan;
        }

        return { left: tLeft, right: tRight, top: tTop, bottom: tBot, width: Math.max(40, tRight - tLeft), slantPerY: slant, refY: refY, rowY: rowY, vProj: vProj, numRows: numDataRows };
    }

    function deteksiPGRow(bin, w, h, pgTable, rowIdx, isPGK, numOpts) {
        if (!pgTable || rowIdx < 0 || rowIdx >= pgTable.numRows) return { jawaban: isPGK ? [] : "-", boxes: [] };
        var nOpt = (numOpts === 4) ? 4 : 5;
        var huruf = (nOpt === 4) ? ["A", "B", "C", "D"] : ["A", "B", "C", "D", "E"];
        var colFrac = (nOpt === 4) ? [0, 0.18, 0.385, 0.59, 0.795, 1.0] : [0, 0.16, 0.328, 0.496, 0.664, 0.832, 1.0];

        var y0 = pgTable.rowY[rowIdx], y1 = pgTable.rowY[rowIdx + 1], rowH = Math.max(8, y1 - y0);
        var slantShift = Math.round((((y0 + y1) / 2) - pgTable.refY) * pgTable.slantPerY);
        var vPeaks = pgTable.colPeaksV || [];
        var colX = colFrac.map(function(fr) { return snapGaris(vPeaks, pgTable.left + fr * pgTable.width, pgTable.width * 0.055); });

        var padY = Math.max(2, Math.round(rowH * 0.16)), cy1 = Math.max(0, y0 + padY), cy2 = Math.min(h - 1, y1 - padY);
        var stats = [];
        for (var c = 0; c < nOpt; c++) {
            var x0 = colX[c + 1] + slantShift, x1 = colX[c + 2] + slantShift, padX = Math.max(2, Math.round(Math.max(10, x1 - x0) * 0.13));
            var cx1 = Math.max(0, x0 + padX), cx2 = Math.min(w - 1, x1 - padX);
            var inW = Math.max(1, cx2 - cx1 + 1), inH = Math.max(1, cy2 - cy1 + 1);
            var cX1 = cx1 + Math.round(inW * 0.33), cX2 = cx1 + Math.round(inW * 0.67);
            var cY1 = cy1 + Math.round(inH * 0.16), cY2 = cy1 + Math.round(inH * 0.84);
            var totPx = 0, totDark = 0, outPx = 0, outDark = 0;
            for (var y = cy1; y <= cy2; y++) {
                var yOff = y * w, inCY = (y >= cY1 && y <= cY2);
                for (var x = cx1; x <= cx2; x++) {
                    totPx++;
                    var dk = bin[yOff + x];
                    if (dk) totDark++;
                    if (!(inCY && x >= cX1 && x <= cX2)) { outPx++; if (dk) outDark++; }
                }
            }
            stats.push({ label: huruf[c], cx1: cx1, cy1: cy1, cx2: cx2, cy2: cy2, totalInk: totDark / Math.max(1, totPx), outerInk: outDark / Math.max(1, outPx) });
        }

        var sTot = stats.map(function(s) { return s.totalInk; }).sort(function(a, b) { return a - b; });
        var sOut = stats.map(function(s) { return s.outerInk; }).sort(function(a, b) { return a - b; });
        var baseTot = (sTot[0] + sTot[1]) / 2, baseOut = (sOut[0] + sOut[1]) / 2;

        stats.forEach(function(s) {
            s.excessTotal = Math.max(0, s.totalInk - baseTot);
            s.excessOuter = Math.max(0, s.outerInk - baseOut);
            s.score = (1.6 * s.excessTotal) + s.excessOuter;
        });

        var cand = stats.filter(function(s) { return s.score >= 0.055 && s.excessTotal >= 0.04; }).sort(function(a, b) { return b.score - a.score; });
        if (cand.length === 0) return { jawaban: isPGK ? [] : "-", boxes: [] };
        if (isPGK) {
            var picked = cand.filter(function(s) { return s.score >= 0.065 && s.excessTotal >= 0.045; });
            return { jawaban: picked.map(function(s) { return s.label; }).sort(), boxes: picked };
        }
        return { jawaban: cand[0].label, boxes: [cand[0]] };
    }

    function ekstrakSatuKotakHuruf(bin, w, h, x0, y0, x1, y1) {
        var bw = x1 - x0, bh = y1 - y0;
        if (bw < 8 || bh < 8) return { kosong: true };
        var padX = Math.max(2, Math.round(bw * 0.14)), padY = Math.max(2, Math.round(bh * 0.14));
        var ix1 = Math.max(0, Math.round(x0 + padX)), ix2 = Math.min(w - 1, Math.round(x1 - padX));
        var iy1 = Math.max(0, Math.round(y0 + padY)), iy2 = Math.min(h - 1, Math.round(y1 - padY));
        var cw = ix2 - ix1 + 1, ch = iy2 - iy1 + 1;
        if (cw < 5 || ch < 5) return { kosong: true };

        var local = new Uint8Array(cw * ch);
        for (var y = 0; y < ch; y++) for (var x = 0; x < cw; x++) local[y * cw + x] = bin[(iy1 + y) * w + ix1 + x];

        var clean = new Uint8Array(local), darkCount = 0, minX = cw, maxX = -1, minY = ch, maxY = -1;
        for (var yy = 0; yy < ch; yy++) {
            for (var xx = 0; xx < cw; xx++) {
                if (!local[yy * cw + xx]) continue;
                var nb = 0;
                for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) {
                    if (dx === 0 && dy === 0) continue;
                    var ny = yy + dy, nx = xx + dx;
                    if (ny >= 0 && ny < ch && nx >= 0 && nx < cw && local[ny * cw + nx]) nb++;
                }
                if (nb === 0) clean[yy * cw + xx] = 0;
                else {
                    darkCount++;
                    if (xx < minX) minX = xx; if (xx > maxX) maxX = xx;
                    if (yy < minY) minY = yy; if (yy > maxY) maxY = yy;
                }
            }
        }
        var ratio = darkCount / Math.max(1, cw * ch);
        if (darkCount < 9 || ratio < 0.022 || ratio > 0.62 || maxX < minX || maxY < minY) return { kosong: true, box: { x1: ix1, y1: iy1, x2: ix2, y2: iy2 } };

        var cropW = maxX - minX + 1, cropH = maxY - minY + 1;
        if (cropW < cw * 0.14 && cropH < ch * 0.28) return { kosong: true, box: { x1: ix1, y1: iy1, x2: ix2, y2: iy2 } };

        var rawC = document.createElement("canvas"); rawC.width = cropW; rawC.height = cropH;
        var rCtx = rawC.getContext("2d"), imgD = rCtx.createImageData(cropW, cropH);
        for (var ry = 0; ry < cropH; ry++) for (var rx = 0; rx < cropW; rx++) {
            var v = clean[(minY + ry) * cw + (minX + rx)] ? 10 : 255, p = (ry * cropW + rx) * 4;
            imgD.data[p] = v; imgD.data[p + 1] = v; imgD.data[p + 2] = v; imgD.data[p + 3] = 255;
        }
        rCtx.putImageData(imgD, 0, 0);

        var outSize = 84, sc = Math.min(44 / cropW, 44 / cropH);
        var dW = Math.max(4, Math.round(cropW * sc)), dH = Math.max(4, Math.round(cropH * sc));
        var outC = document.createElement("canvas"); outC.width = outSize; outC.height = outSize;
        var oCtx = outC.getContext("2d"); oCtx.fillStyle = "#fff"; oCtx.fillRect(0, 0, outSize, outSize);
        oCtx.drawImage(rawC, Math.round((outSize - dW) / 2), Math.round((outSize - dH) / 2), dW, dH);

        return { kosong: false, canvas: outC, cropW: cropW, cropH: cropH, innerH: ch, innerW: cw, box: { x1: ix1, y1: iy1, x2: ix2, y2: iy2 } };
    }

    function perbaikiKarakterAmbigu(rawWord) {
        var teks = String(rawWord || "").trim().toUpperCase().replace(/\s+/g, " ");
        if (!teks) return "";
        return teks.split(" ").map(function(kata) {
            var h = (kata.match(/[A-Z]/g) || []).length, a = (kata.match(/[0-9]/g) || []).length, tot = h + a;
            if (tot === 0) return kata;
            if (h >= 2 && (h / tot) >= 0.6) return kata.replace(/0/g, "O").replace(/1/g, "I").replace(/5/g, "S").replace(/8/g, "B").replace(/2/g, "Z").replace(/6/g, "G");
            if (a >= 2 && (a / tot) >= 0.6) return kata.replace(/O/g, "0").replace(/[IL]/g, "1").replace(/S/g, "5").replace(/B/g, "8").replace(/Z/g, "2");
            return kata;
        }).join(" ");
    }

    async function bacaSatuBarisIS(bin, w, h, isTable, rowIdx, jmlKotak, isFull, worker, aCtx) {
        if (!isTable || rowIdx < 0 || rowIdx >= isTable.numRows) return "";
        var y0 = isTable.rowY[rowIdx], y1 = isTable.rowY[rowIdx + 1];
        var slant = Math.round((((y0 + y1) / 2) - isTable.refY) * isTable.slantPerY);
        var noFrac = isFull ? 0.06 : 0.07, vPeaks = isTable.colPeaksV || [];
        var colSplit = snapGaris(vPeaks, isTable.left + isTable.width * noFrac, isTable.width * 0.045);
        var boxAreaW = Math.max(40, isTable.right - colSplit), estBoxW = boxAreaW / jmlKotak;

        var edges = [];
        for (var k = 0; k <= jmlKotak; k++) {
            var expX = colSplit + (k / jmlKotak) * boxAreaW;
            edges.push((k === 0 ? colSplit : (k === jmlKotak ? isTable.right : snapGaris(vPeaks, expX, estBoxW * 0.24))) + slant);
        }

        var chars = [];
        for (var b = 0; b < jmlKotak; b++) {
            var cell = ekstrakSatuKotakHuruf(bin, w, h, edges[b], y0, edges[b + 1], y1);
            if (cell.kosong) { chars.push(""); continue; }
            var ch = "";
            if (worker && cell.canvas) {
                var res = await worker.recognize(cell.canvas);
                var txt = (res && res.data && res.data.text) ? res.data.text : "";
                var conf = (res && res.data && typeof res.data.confidence === "number") ? res.data.confidence : 0;
                var cleanCh = String(txt).toUpperCase().replace(/[^A-Z0-9\-]/g, "").charAt(0) || "";
                if (!cleanCh || conf < 20) {
                    if (cell.cropH >= cell.cropW * 2.5 && cell.cropH >= cell.innerH * 0.38) cleanCh = "I";
                    else if (cell.cropW >= cell.cropH * 2.4 && cell.cropW >= cell.innerW * 0.30) cleanCh = "-";
                    else if (conf < 16) cleanCh = "";
                }
                ch = cleanCh;
            }
            chars.push(ch);
            if (aCtx && cell.box) {
                aCtx.strokeStyle = ch ? "#F59E0B" : "#EF4444"; aCtx.lineWidth = 1.8;
                aCtx.strokeRect(cell.box.x1, cell.box.y1, cell.box.x2 - cell.box.x1, cell.box.y2 - cell.box.y1);
                if (ch) {
                    aCtx.fillStyle = "rgba(92,55,28,0.85)"; aCtx.fillRect(cell.box.x1, Math.max(0, cell.box.y1 - 13), 13, 13);
                    aCtx.fillStyle = "#FDE047"; aCtx.font = "bold 11px sans-serif"; aCtx.fillText(ch, cell.box.x1 + 2, Math.max(10, cell.box.y1 - 2));
                }
            }
        }

        var firstF = chars.findIndex(function(c) { return c !== ""; });
        if (firstF === -1) return "";
        var lastF = chars.length - 1;
        while (lastF > firstF && chars[lastF] === "") lastF--;

        var assembled = "", prevEmpty = false;
        for (var ii = firstF; ii <= lastF; ii++) {
            if (chars[ii] === "") { if (!prevEmpty) { assembled += " "; prevEmpty = true; } }
            else { assembled += chars[ii]; prevEmpty = false; }
        }
        return perbaikiKarakterAmbigu(assembled);
    }

    function levenshtein(a, b) {
        var s1 = String(a || "").toLowerCase(), s2 = String(b || "").toLowerCase();
        var m = s1.length, n = s2.length;
        if (!m) return n; if (!n) return m;
        var dp = new Array(n + 1);
        for (var j = 0; j <= n; j++) dp[j] = j;
        for (var i = 1; i <= m; i++) {
            var prev = dp[0]; dp[0] = i;
            for (var jj = 1; jj <= n; jj++) {
                var tmp = dp[jj];
                dp[jj] = Math.min(dp[jj] + 1, dp[jj - 1] + 1, prev + (s1[i - 1] === s2[jj - 1] ? 0 : 1));
                prev = tmp;
            }
        }
        return dp[n];
    }

    function cocokkanIsian(ansSiswa, kunciArr) {
        var bersih = String(ansSiswa || "").trim().toLowerCase();
        if (!bersih || bersih === "-") return false;
        var listK = (Array.isArray(kunciArr) ? kunciArr : String(kunciArr || "").split("|")).map(function(k) { return String(k || "").trim().toLowerCase(); }).filter(Boolean);
        for (var j = 0; j < listK.length; j++) {
            var k = listK[j], sA = bersih.replace(/[^a-z0-9]/g, ""), kA = k.replace(/[^a-z0-9]/g, "");
            if (!kA) continue;
            if (bersih === k || sA === kA) return true;
            if (kA.length >= 4 && sA.indexOf(kA) !== -1) return true;
            var maxTypo = kA.length >= 11 ? 2 : (kA.length >= 6 ? 1 : 0);
            if (maxTypo > 0 && Math.abs(sA.length - kA.length) <= maxTypo && levenshtein(sA, kA) <= maxTypo) return true;
        }
        return false;
    }

    function findPackageById(paketId) {
        if (!paketId) return null;
        if (window.tsPrePost && typeof window.tsPrePost.getAllPackages === "function") {
            return window.tsPrePost.getAllPackages().find(function(p) { return p.id === paketId; }) || null;
        }
        return null;
    }

    // =========================================================================
    // 4. CONTROLLER SCANNER FOTO LJK & MODAL KOREKSI JAWABAN TRIKA SENTIA
    // =========================================================================
    window.tsLjkScanner = {
        openScanModal: function(studentId, jenisTes, paketId, overwriteResultId) {
            var students = window.tsDB.get("students") || [];
            var st = students.find(function(s) { return s.id === studentId; });
            var pkt = findPackageById(paketId);

            if (!st || !pkt) {
                window.tsApp.toast("Pilih Siswa dan Paket Soal terlebih dahulu sebelum Scan LJK!", "error");
                return;
            }

            var soalNorm = normalisasiSoalUntukCetak(pkt.soal);
            var defPG = soalNorm.filter(function(q) { return q.type === "PG" || q.type === "PGK"; }).length;
            var defIS = soalNorm.filter(function(q) { return q.type === "IS"; }).length;
            var defEss = soalNorm.filter(function(q) { return q.type === "Essay"; }).length;

            _scannerFilesMap = {};
            _activeScanTarget = {
                studentId: st.id,
                studentName: st.nama,
                jenisTes: jenisTes === "POST" ? "POST" : "PRE",
                paket: pkt,
                soalNorm: soalNorm,
                overwriteResultId: overwriteResultId || ""
            };

            var bodyHtml =
                '<div style="background:var(--ts-cream); border:1px solid var(--ts-border); border-radius:12px; padding:10px 14px; margin-bottom:12px; font-size:12.5px;">' +
                    '<div><strong>👨‍🎓 ' + escHtml(st.nama) + '</strong> • <span class="ts-badge ' + (_activeScanTarget.jenisTes === "PRE" ? "ts-badge-orange" : "ts-badge-green") + '">' + (_activeScanTarget.jenisTes === "PRE" ? "PRE-TEST" : "POST-TEST") + '</span></div>' +
                    '<div class="ts-text-muted" style="font-size:11.5px; margin-top:2px;">Paket: <b>' + escHtml(pkt.judul) + '</b> (' + escHtml(pkt.mapel) + ' • ' + escHtml(pkt.kelas) + ')</div>' +
                '</div>' +

                '<div style="background:#fff; border:1.5px solid var(--ts-border); border-radius:12px; padding:12px; margin-bottom:12px;">' +
                    '<div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px; margin-bottom:8px;">' +
                        '<strong style="font-size:12.5px; color:var(--ts-brown);">1. Jumlah Baris pada Kertas LJK</strong>' +
                        '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsLjkScanner.resetScanGrid(' + defPG + ',' + defIS + ')">↺ Sesuai Soal (' + defPG + ' PG, ' + defIS + ' IS' + (defEss > 0 ? ', ' + defEss + ' Essay' : '') + ')</button>' +
                    '</div>' +
                    '<div style="display:flex; gap:10px; flex-wrap:wrap; align-items:center; font-size:12px; font-weight:700;">' +
                        'PG: <input type="number" id="ts-scan-pg" min="0" max="120" value="' + defPG + '" style="width:58px; padding:4px 6px; border:1.5px solid var(--ts-blue); border-radius:7px; text-align:center;" oninput="window.tsLjkScanner.renderScanSlots()">' +
                        'IS: <input type="number" id="ts-scan-is" min="0" max="80" value="' + defIS + '" style="width:58px; padding:4px 6px; border:1.5px solid var(--ts-blue); border-radius:7px; text-align:center;" oninput="window.tsLjkScanner.renderScanSlots()">' +
                        'Kotak IS: <input type="number" id="ts-scan-box" min="8" max="26" value="20" style="width:54px; padding:4px 6px; border:1.5px solid #8E44AD; border-radius:7px; text-align:center;" oninput="window.tsLjkScanner.renderScanSlots()">' +
                    '</div>' +
                    '<div id="ts-scan-layout-info" style="margin-top:8px; background:var(--ts-blue-soft); border:1px dashed #93C5FD; border-radius:8px; padding:6px 10px; font-size:11px; color:#1D4ED8; font-weight:700;"></div>' +
                '</div>' +

                '<div style="background:#fff; border:1.5px solid var(--ts-border); border-radius:12px; padding:12px; margin-bottom:14px;">' +
                    '<strong style="font-size:12.5px; color:var(--ts-brown); display:block; margin-bottom:8px;">2. Foto Kamera HP / Upload Lembar LJK</strong>' +
                    '<div id="ts-scan-slots-box" style="display:flex; flex-direction:column; gap:8px;"></div>' +
                    '<div class="ts-text-muted" style="font-size:11px; margin-top:7px;">💡 Pastikan 4 kotak hitam sudut kalibrasi terlihat utuh di foto agar koreksi perspektif otomatis bekerja optimal.</div>' +
                '</div>' +

                '<div style="display:flex; justify-content:flex-end; gap:8px;">' +
                    '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsApp.closeModal(\'modal-ts-dynamic\')">Batal</button>' +
                    '<button type="button" class="ts-btn ts-btn-success ts-btn-sm" onclick="window.tsLjkScanner.executeScanNow()">🚀 Pindai &amp; Koreksi Sekarang</button>' +
                '</div>';

            window.tsApp.openDynamicModal("📷 Mesin Foto Pembaca LJK — " + escHtml(st.nama), bodyHtml, 560);
            this.renderScanSlots();
        },

        resetScanGrid: function(pg, is) {
            var eP = document.getElementById("ts-scan-pg"), eI = document.getElementById("ts-scan-is");
            if (eP) eP.value = String(pg);
            if (eI) eI.value = String(is);
            this.renderScanSlots();
        },

        renderScanSlots: function() {
            var pg = Math.max(0, Math.min(120, parseInt((document.getElementById("ts-scan-pg") || {}).value, 10) || 0));
            var is = Math.max(0, Math.min(80, parseInt((document.getElementById("ts-scan-is") || {}).value, 10) || 0));
            var cfg = hitungKonfigurasiLayoutLJK(pg, is);

            var infoEl = document.getElementById("ts-scan-layout-info");
            if (infoEl) infoEl.innerText = ringkasanLayoutLJK(pg, is);

            var boxEl = document.getElementById("ts-scan-slots-box");
            if (!boxEl) return;

            if (cfg.pages.length === 0) {
                boxEl.innerHTML = '<div class="ts-text-muted">Masukkan jumlah baris PG atau IS minimal 1.</div>';
                return;
            }

            boxEl.innerHTML = cfg.pages.map(function(p, idx) {
                var lbl = p.mode === "split"
                    ? ("Halaman " + (idx + 1) + " (PG 1–" + p.pgLeft.end + " + IS " + p.isBlock.start + "–" + p.isBlock.end + ")")
                    : (p.mode === "is-full" ? ("Halaman " + (idx + 1) + " (IS Kotak " + p.isBlock.start + "–" + p.isBlock.end + ")") : ("Halaman " + (idx + 1) + " (PG " + p.pgLeft.start + "–" + (p.pgRight ? p.pgRight.end : p.pgLeft.end) + ")"));
                var f = _scannerFilesMap[idx];
                return '<div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap; background:var(--ts-bg); border:1px solid var(--ts-border); border-radius:10px; padding:8px 10px;">' +
                    '<div style="flex:1; min-width:160px;">' +
                        '<div style="font-size:12px; font-weight:800; color:var(--ts-brown);">📄 ' + escHtml(lbl) + '</div>' +
                        '<div id="ts-scan-st-' + idx + '" style="font-size:11px; font-weight:700; color:' + (f ? "var(--ts-teal)" : "var(--ts-muted)") + ';">' + (f ? ("✅ " + escHtml(f.name)) : "Belum ada foto dipilih") + '</div>' +
                    '</div>' +
                    '<div style="display:flex; gap:5px;">' +
                        '<input type="file" id="ts-scan-cam-' + idx + '" accept="image/*" capture="environment" style="display:none;" onchange="window.tsLjkScanner.onPickSlotFile(' + idx + ', this)">' +
                        '<input type="file" id="ts-scan-file-' + idx + '" accept="image/*" style="display:none;" onchange="window.tsLjkScanner.onPickSlotFile(' + idx + ', this)">' +
                        '<button type="button" class="ts-btn ts-btn-primary ts-btn-xs" onclick="document.getElementById(\'ts-scan-cam-' + idx + '\').click()">📸 Kamera</button>' +
                        '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="document.getElementById(\'ts-scan-file-' + idx + '\').click()">📤 File</button>' +
                    '</div>' +
                '</div>';
            }).join("");
        },

        onPickSlotFile: function(slotIdx, inputEl) {
            var f = inputEl && inputEl.files ? inputEl.files[0] : null;
            if (!f) return;
            _scannerFilesMap[slotIdx] = f;
            var stEl = document.getElementById("ts-scan-st-" + slotIdx);
            if (stEl) { stEl.style.color = "var(--ts-teal)"; stEl.innerText = "✅ " + f.name; }

            var pg = parseInt((document.getElementById("ts-scan-pg") || {}).value, 10) || 0;
            var is = parseInt((document.getElementById("ts-scan-is") || {}).value, 10) || 0;
            if (hitungKonfigurasiLayoutLJK(pg, is).pages.length === 1) {
                this.executeScanNow();
            }
        },

        executeScanNow: async function() {
            var tgt = _activeScanTarget;
            if (!tgt) return;
            var pgKertas = Math.max(0, parseInt((document.getElementById("ts-scan-pg") || {}).value, 10) || 0);
            var isKertas = Math.max(0, parseInt((document.getElementById("ts-scan-is") || {}).value, 10) || 0);
            var kotakIS = Math.max(8, Math.min(26, parseInt((document.getElementById("ts-scan-box") || {}).value, 10) || 20));
            var cfg = hitungKonfigurasiLayoutLJK(pgKertas, isKertas);

            var filesArr = cfg.pages.map(function(_, idx) { return _scannerFilesMap[idx] || null; });
            if (!filesArr.some(Boolean)) {
                window.tsApp.toast("Ambil foto atau pilih minimal 1 file LJK terlebih dahulu!", "error");
                return;
            }

            window.tsApp.closeModal("modal-ts-dynamic");
            var toast = document.createElement("div");
            toast.style.cssText = "position:fixed; top:20px; left:50%; transform:translateX(-50%); background:#5C371C; color:#fff; padding:12px 22px; border-radius:26px; font-size:13px; font-weight:700; box-shadow:0 8px 24px rgba(0,0,0,0.3); z-index:9999999; text-align:center;";
            toast.innerHTML = "⏳ Memindai LJK " + escHtml(tgt.studentName) + "...";
            document.body.appendChild(toast);

            var worker = null;
            try {
                var soalArr = tgt.soalNorm;
                var pgIndices = [], isIndices = [];
                soalArr.forEach(function(q, idx) {
                    if (q.type === "PG" || q.type === "PGK") pgIndices.push(idx);
                    else if (q.type === "IS") isIndices.push(idx);
                });

                var adaIS = cfg.pages.some(function(p, idx) { return Boolean(p.isBlock && filesArr[idx]); });
                if (adaIS && isIndices.length > 0) {
                    if (!window.Tesseract && typeof window.tsLoadExtScript === "function") {
                        toast.innerHTML = "⏳ Memuat Mesin Pembaca Huruf (Tesseract)...";
                        await window.tsLoadExtScript("https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js");
                    }
                    if (window.Tesseract) {
                        try { worker = await window.Tesseract.createWorker("ind"); }
                        catch (e) { worker = await window.Tesseract.createWorker("eng"); }
                        if (worker && typeof worker.setParameters === "function") {
                            await worker.setParameters({ tessedit_pageseg_mode: "10", tessedit_char_whitelist: "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-" });
                        }
                    }
                }

                var ansMap = {};
                var annotCanvases = [];

                for (var pIdx = 0; pIdx < cfg.pages.length; pIdx++) {
                    var pageCfg = cfg.pages[pIdx], file = filesArr[pIdx];
                    if (!file) continue;

                    toast.innerHTML = "🖼️ Mendeteksi Grid &amp; 4 Sudut LJK (Hal " + (pIdx + 1) + ")...";
                    var img = await muatDanBinarisasiFoto(file);
                    var bin = img.bin, cw = img.cw, ch = img.ch, aCtx = img.aCtx, isRect = Boolean(img.isRectified);

                    var pgBlocks = [];
                    if (pageCfg.mode === "split" && pageCfg.pgLeft) pgBlocks.push({ block: pageCfg.pgLeft, xMin: 0.012, xMax: isRect ? 0.278 : 0.32, minW: 0.14 });
                    else if (pageCfg.mode === "pg-single" && pageCfg.pgLeft) pgBlocks.push({ block: pageCfg.pgLeft, xMin: 0.012, xMax: 0.62, minW: 0.18 });
                    else if (pageCfg.mode === "pg-double") {
                        if (pageCfg.pgLeft) pgBlocks.push({ block: pageCfg.pgLeft, xMin: 0.012, xMax: 0.50, minW: 0.22 });
                        if (pageCfg.pgRight) pgBlocks.push({ block: pageCfg.pgRight, xMin: 0.49, xMax: 0.99, minW: 0.22 });
                    }

                    var pgRightFrac = 0.275;
                    pgBlocks.forEach(function(pb) {
                        var tblPG = deteksiSatuTabel(bin, cw, ch, pb.xMin, pb.xMax, pb.block.count, pb.minW, isRect);
                        tblPG.colPeaksV = cariPuncakProyeksi(tblPG.vProj, Math.max(0, tblPG.left - 8), Math.min(cw - 1, tblPG.right + 8), 0.35, Math.max(5, Math.round(tblPG.width * 0.08)));
                        pgRightFrac = tblPG.right / cw;
                        aCtx.strokeStyle = "#0284C7"; aCtx.lineWidth = 2; aCtx.strokeRect(tblPG.left, tblPG.top, tblPG.width, tblPG.bottom - tblPG.top);

                        for (var r = 0; r < pb.block.count; r++) {
                            var pgPos = (pb.block.start - 1) + r;
                            if (pgPos >= pgIndices.length) break;
                            var sIdx = pgIndices[pgPos], q = soalArr[sIdx];
                            var nOpts = (q.options && q.options.length > 0 && q.options.length <= 4) ? 4 : 5;
                            var det = deteksiPGRow(bin, cw, ch, tblPG, r, q.type === "PGK", nOpts);
                            aCtx.strokeStyle = "#16A34A"; aCtx.lineWidth = 2.8;
                            (det.boxes || []).forEach(function(bx) { aCtx.strokeRect(bx.cx1, bx.cy1, bx.cx2 - bx.cx1, bx.cy2 - bx.cy1); });
                            ansMap[sIdx] = det.jawaban;
                        }
                    });

                    if (pageCfg.isBlock) {
                        var isBlk = pageCfg.isBlock, isFull = (pageCfg.mode === "is-full");
                        var isXMin = isFull ? 0.012 : (isRect ? 0.282 : Math.min(0.42, Math.max(0.22, pgRightFrac + 0.006)));
                        var tblIS = deteksiSatuTabel(bin, cw, ch, isXMin, 0.99, isBlk.count, isFull ? 0.55 : 0.45, isRect);
                        var estBW = (tblIS.width * (isFull ? 0.94 : 0.93)) / kotakIS;
                        tblIS.colPeaksV = cariPuncakProyeksi(tblIS.vProj, Math.max(0, tblIS.left - 8), Math.min(cw - 1, tblIS.right + 8), 0.30, Math.max(4, Math.round(estBW * 0.45)));
                        aCtx.strokeStyle = "#7C3AED"; aCtx.lineWidth = 2; aCtx.strokeRect(tblIS.left, tblIS.top, tblIS.width, tblIS.bottom - tblIS.top);

                        for (var ri = 0; ri < isBlk.count; ri++) {
                            var isPos = (isBlk.start - (pgKertas + 1)) + ri;
                            if (isPos < 0 || isPos >= isIndices.length) continue;
                            toast.innerHTML = "🔤 Membaca IS Kotak No. " + (isBlk.start + ri) + " (" + (ri + 1) + "/" + isBlk.count + ")...";
                            ansMap[isIndices[isPos]] = await bacaSatuBarisIS(bin, cw, ch, tblIS, ri, kotakIS, isFull, worker, aCtx);
                        }
                    }
                    annotCanvases.push(img.annotCanv);
                }

                if (worker) { await worker.terminate(); worker = null; }

                var totalSoal = soalArr.length || 1;
                var poinPerSoal = 100 / totalSoal;
                var totalPoin = 0, benarCount = 0;

                var details = soalArr.map(function(q, idx) {
                    var rawA = ansMap[idx], ansStr = "", poin = 0, status = "Salah", isBenar = false;
                    if (q.type === "PG") {
                        ansStr = (typeof rawA === "string" && rawA) ? rawA : "-";
                        var kPG = normalisasiKunciPGK(q.correct, q.options);
                        if (ansStr !== "-" && kPG.length > 0 && ansStr === kPG[0]) { poin = poinPerSoal; status = "Benar"; isBenar = true; }
                    } else if (q.type === "PGK") {
                        var arrA = Array.isArray(rawA) ? rawA : [];
                        ansStr = arrA.length > 0 ? arrA.join(", ") : "-";
                        if (apakahPGKBenar(arrA, q.correct, q.options)) { poin = poinPerSoal; status = "Benar Sempurna"; isBenar = true; }
                    } else if (q.type === "IS") {
                        ansStr = typeof rawA === "string" ? rawA.trim() : "";
                        if (ansStr && cocokkanIsian(ansStr, q.correct)) { poin = poinPerSoal; status = "Benar"; isBenar = true; }
                        else status = ansStr ? "Salah" : "Menunggu Guru";
                    } else {
                        ansStr = "";
                        status = "Menunggu Guru";
                    }
                    if (isBenar) benarCount++;
                    totalPoin += poin;
                    return {
                        no: idx + 1,
                        soal: q.question || "",
                        type: q.type,
                        answer: ansStr,
                        key: (q.correct || []).join(q.type === "IS" ? " | " : ", "),
                        kunciArr: q.correct || [],
                        explanation: q.explanation || "",
                        correct: isBenar ? 1 : 0,
                        poinDidapat: poin,
                        maxPoin: poinPerSoal,
                        status: status
                    };
                });

                var score = Math.round(totalPoin);
                var user = window.tsAuth.getUser();
                var results = window.tsDB.get("prePostResults") || [];
                var recId = tgt.overwriteResultId || ("ppr_" + Date.now());

                var payload = {
                    id: recId,
                    date: window.tsApp.getTodayISO(),
                    studentId: tgt.studentId,
                    studentName: tgt.studentName,
                    jenisTes: tgt.jenisTes,
                    paketId: tgt.paket.id,
                    judulPaket: tgt.paket.judul,
                    kelas: tgt.paket.kelas,
                    mapel: tgt.paket.mapel,
                    totalSoal: soalArr.length,
                    benar: benarCount,
                    score: score,
                    details: details,
                    tutorName: user ? user.nama : "Tutor",
                    viaLjkScan: true,
                    sudahDikoreksi: false
                };

                if (tgt.overwriteResultId) {
                    var eIdx = results.findIndex(function(r) { return r.id === tgt.overwriteResultId; });
                    if (eIdx !== -1) results[eIdx] = payload;
                    else results.unshift(payload);
                } else {
                    results.unshift(payload);
                }
                window.tsDB.set("prePostResults", results);

                if (annotCanvases.length > 0) {
                    try {
                        if (annotCanvases.length === 1) {
                            _ljkPreviewPhotoMap[recId] = annotCanvases[0].toDataURL("image/jpeg", 0.72);
                        } else {
                            var mw = annotCanvases.reduce(function(m, c) { return Math.max(m, c.width); }, 0);
                            var sh = annotCanvases.reduce(function(s, c) { return s + c.height + 10; }, 0);
                            var comb = document.createElement("canvas"); comb.width = mw; comb.height = sh;
                            var cc = comb.getContext("2d"); cc.fillStyle = "#111"; cc.fillRect(0, 0, mw, sh);
                            var cy = 0; annotCanvases.forEach(function(c) { cc.drawImage(c, 0, cy); cy += c.height + 10; });
                            _ljkPreviewPhotoMap[recId] = comb.toDataURL("image/jpeg", 0.68);
                        }
                    } catch (e) {}
                }

                toast.style.background = "#1D9A78";
                toast.innerHTML = "✅ LJK Selesai Dipindai! Skor Sementara: <b>" + score + "</b>";
                setTimeout(function() { if (toast.parentNode) toast.remove(); }, 2500);

                if (window.tsPrePost && typeof window.tsPrePost.setSubTab === "function") {
                    window.tsPrePost.setSubTab("rekap");
                    window.tsPrePost.setRekapRoom(tgt.jenisTes === "POST" ? "POST" : "PRE");
                }
                this.openKoreksiModal(recId);
            } catch (err) {
                if (worker) { try { await worker.terminate(); } catch (e) {} }
                console.error(err);
                toast.style.background = "#EA5B4F";
                toast.innerHTML = "❌ Gagal Scan LJK: " + escHtml(err ? err.message : "Error");
                setTimeout(function() { if (toast.parentNode) toast.remove(); }, 3500);
            }
        },

        // =====================================================================
        // 5. MODAL KOREKSI & EDIT JAWABAN SISWA (PG, PGK, IS, ESSAY + FOTO LJK)
        // =====================================================================
        openKoreksiModal: function(resultId) {
            var results = window.tsDB.get("prePostResults") || [];
            var rec = results.find(function(r) { return r.id === resultId; });
            if (!rec) { window.tsApp.toast("Data hasil tes tidak ditemukan.", "error"); return; }

            _koreksiResultId = resultId;
            _koreksiShowPhoto = false;

            var pkt = findPackageById(rec.paketId);
            var bankSoal = (pkt && pkt.soal) ? normalisasiSoalUntukCetak(pkt.soal) : [];
            var totalS = (rec.details && rec.details.length) || bankSoal.length || 1;
            var defMaxP = 100 / totalS;

            // Lengkapi field detail jika berasal dari pengerjaan langsung di web
            rec.details = (rec.details || []).map(function(d, idx) {
                var qRef = bankSoal[idx] || {};
                var maxP = Number(d.maxPoin) > 0 ? Number(d.maxPoin) : defMaxP;
                var poinD = d.poinDidapat !== undefined ? Number(d.poinDidapat) : (d.correct ? maxP : 0);
                var kArr = Array.isArray(d.kunciArr) ? d.kunciArr : (qRef.correct || String(d.key || "").split(/[,|]+/).map(function(s) { return s.trim(); }).filter(Boolean));
                return Object.assign({}, d, {
                    no: d.no || (idx + 1),
                    soal: d.soal || qRef.question || ("Soal Nomor " + (idx + 1)),
                    type: d.type || qRef.type || "PG",
                    explanation: d.explanation || qRef.explanation || "",
                    kunciArr: kArr,
                    maxPoin: maxP,
                    poinDidapat: poinD
                });
            });

            var hasIsEssay = rec.details.some(function(d) { return d.type === "IS" || d.type === "Essay"; });
            _koreksiModePG = !hasIsEssay;
            this.renderKoreksiModalContent(rec);
        },

        renderKoreksiModalContent: function(rec) {
            var photoSrc = _ljkPreviewPhotoMap[rec.id] || "";
            var pgCards = [], isCards = [];

            rec.details.forEach(function(d, idx) {
                var isEss = d.type === "Essay", isIS = d.type === "IS", isPGK = d.type === "PGK";
                var maxP = Number(d.maxPoin) || 0, pGot = Number(d.poinDidapat) || 0;
                var isBenar = pGot > 0;
                var kunciStr = (d.kunciArr && d.kunciArr.length > 0) ? d.kunciArr.join(isIS ? " | " : ", ") : (d.key || "-");

                if (isIS || isEss) {
                    var frak = maxP > 0 ? Math.max(0, Math.min(1, pGot / maxP)) : 0;
                    var rawAns = (d.answer === "-" || !d.answer) ? "" : String(d.answer);
                    var inpJwb = isEss
                        ? '<textarea id="ts-kor-txt-' + idx + '" class="ts-textarea" rows="2" placeholder="Ketik/edit jawaban siswa...">' + escHtml(rawAns) + '</textarea>'
                        : '<input type="text" id="ts-kor-txt-' + idx + '" class="ts-input" value="' + escHtml(rawAns) + '" placeholder="Ketik/edit jawaban siswa..." oninput="window.tsLjkScanner.onEditTextAns(' + idx + ', this.value)">';
                    var ctrl = isEss
                        ? '<div style="display:flex; align-items:center; gap:6px; font-size:12px; font-weight:700;">Skor (0–1): <input type="number" id="ts-kor-ess-' + idx + '" min="0" max="1" step="0.1" value="' + frak.toFixed(2) + '" style="width:66px; padding:4px; text-align:center; border:1.5px solid var(--ts-orange); border-radius:6px; font-weight:800;" oninput="window.tsLjkScanner.recalcKoreksiLive()"></div>'
                        : '<label style="display:inline-flex; align-items:center; gap:6px; background:var(--ts-teal-soft); border:1px solid var(--ts-teal); padding:5px 10px; border-radius:8px; font-size:12px; font-weight:800; color:#0E5A45; cursor:pointer;"><input type="checkbox" id="ts-kor-is-' + idx + '" ' + (isBenar ? "checked" : "") + ' onchange="window.tsLjkScanner.recalcKoreksiLive()"> BENAR</label>';

                    isCards.push(
                        '<div class="ts-card" style="padding:12px; margin-bottom:10px; border-left:4px solid ' + (isBenar ? "var(--ts-teal)" : "var(--ts-orange)") + ';">' +
                            '<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:6px;"><strong>Soal ' + d.no + ' <span class="ts-badge ts-badge-orange" style="font-size:10px;">' + escHtml(d.type) + '</span></strong>' + ctrl + '</div>' +
                            '<div style="font-size:13px; margin-bottom:8px;">' + d.soal + '</div>' +
                            inpJwb +
                            '<div style="font-size:11.5px; color:var(--ts-brown); margin-top:6px;">🔑 <b>Kunci:</b> ' + escHtml(kunciStr) + '</div>' +
                        '</div>'
                    );
                } else {
                    var normA = normalisasiKunciPGK(d.answer, []);
                    var curH = normA[0] || "-";
                    var editCtrl = "";
                    if (!isPGK) {
                        var btns = ["-", "A", "B", "C", "D", "E"].map(function(opt) {
                            var act = (curH === opt);
                            var bg = act ? (isBenar ? "#16A34A" : (opt === "-" ? "#64748B" : "#DC2626")) : "#fff";
                            return '<button type="button" class="ts-kor-pgbtn-' + idx + '" data-opt="' + opt + '" onclick="window.tsLjkScanner.setKoreksiPG(' + idx + ',\'' + opt + '\')" style="width:30px; height:28px; border-radius:6px; border:1px solid var(--ts-border); background:' + bg + '; color:' + (act ? "#fff" : "#333") + '; font-weight:800; cursor:pointer;">' + opt + '</button>';
                        }).join("");
                        editCtrl = '<div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:6px;"><div style="display:flex; gap:4px;">' + btns + '</div><label style="font-size:11.5px; font-weight:800; color:#0E5A45; cursor:pointer;"><input type="checkbox" id="ts-kor-pg-' + idx + '" ' + (isBenar ? "checked" : "") + ' onchange="window.tsLjkScanner.recalcKoreksiLive()"> BENAR</label></div>';
                    } else {
                        var frPgk = maxP > 0 ? Math.max(0, Math.min(1, pGot / maxP)) : 0;
                        var chks = ["A", "B", "C", "D", "E"].map(function(opt) {
                            return '<label style="padding:3px 7px; border:1px solid var(--ts-border); border-radius:6px; font-size:11.5px; font-weight:800; cursor:pointer;"><input type="checkbox" class="ts-kor-pgk-' + idx + '" value="' + opt + '" ' + (normA.indexOf(opt) !== -1 ? "checked" : "") + ' onchange="window.tsLjkScanner.setKoreksiPGK(' + idx + ')"> ' + opt + '</label>';
                        }).join("");
                        editCtrl = '<div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:6px;"><div style="display:flex; gap:4px;">' + chks + '</div><span style="font-size:11.5px; font-weight:700;">Skor (0–1): <input type="number" id="ts-kor-pgkval-' + idx + '" min="0" max="1" step="0.1" value="' + frPgk.toFixed(2) + '" style="width:58px; padding:3px; text-align:center;" oninput="window.tsLjkScanner.recalcKoreksiLive()"></span></div>';
                    }
                    pgCards.push(
                        '<div class="ts-card" style="padding:12px; margin-bottom:10px; border-left:4px solid ' + (isBenar ? "var(--ts-teal)" : "var(--ts-coral)") + ';">' +
                            '<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:6px;"><strong>Soal ' + d.no + ' <span class="ts-badge ts-badge-blue" style="font-size:10px;">' + escHtml(d.type) + '</span></strong><span class="ts-badge ts-badge-brown" style="font-size:10.5px;">🔑 Kunci: ' + escHtml(kunciStr) + '</span></div>' +
                            '<div style="font-size:13px; margin-bottom:8px;">' + d.soal + '</div>' +
                            editCtrl +
                        '</div>'
                    );
                }
            });

            var bodyHtml =
                '<div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; background:var(--ts-cream); border:1px solid var(--ts-border); border-radius:12px; padding:10px 14px; margin-bottom:12px;">' +
                    '<div><strong>👨‍🎓 ' + escHtml(rec.studentName) + '</strong> • <span class="ts-badge ' + (rec.jenisTes === "PRE" ? "ts-badge-orange" : "ts-badge-green") + '">' + (rec.jenisTes === "PRE" ? "PRE-TEST" : "POST-TEST") + '</span><div class="ts-text-muted" style="font-size:11.5px;">' + escHtml(rec.judulPaket) + ' (' + escHtml(rec.mapel) + ')</div></div>' +
                    '<div style="text-align:right;"><div style="font-size:11px; color:var(--ts-muted); font-weight:700;">SKOR LIVE</div><strong id="ts-kor-score-live" style="font-size:24px; color:var(--ts-teal);">' + rec.score + '</strong></div>' +
                '</div>' +

                '<div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px; margin-bottom:12px;">' +
                    '<div style="display:flex; gap:6px; flex-wrap:wrap;">' +
                        '<button type="button" class="ts-btn ' + (!_koreksiModePG ? "ts-btn-primary" : "ts-btn-outline") + ' ts-btn-xs" onclick="window.tsLjkScanner.switchKoreksiMode(false)">✍️ IS &amp; Essay (' + isCards.length + ')</button>' +
                        '<button type="button" class="ts-btn ' + (_koreksiModePG ? "ts-btn-primary" : "ts-btn-outline") + ' ts-btn-xs" onclick="window.tsLjkScanner.switchKoreksiMode(true)">📋 PG &amp; PGK (' + pgCards.length + ')</button>' +
                    '</div>' +
                    '<div style="display:flex; gap:6px; flex-wrap:wrap;">' +
                        (photoSrc ? '<button type="button" class="ts-btn ts-btn-success ts-btn-xs" onclick="window.tsLjkScanner.toggleKoreksiPhoto()">🖼️ Foto LJK</button>' : '') +
                        '<button type="button" class="ts-btn ts-btn-gold ts-btn-xs" onclick="window.tsLjkScanner.openScanModal(\'' + escHtml(rec.studentId) + '\',\'' + escHtml(rec.jenisTes) + '\',\'' + escHtml(rec.paketId) + '\',\'' + escHtml(rec.id) + '\')">📷 Scan LJK</button>' +
                    '</div>' +
                '</div>' +

                (photoSrc ? '<div id="ts-kor-photo-box" style="display:' + (_koreksiShowPhoto ? "block" : "none") + '; background:#111; padding:10px; border-radius:10px; text-align:center; margin-bottom:12px;"><div style="color:#A7F3D0; font-size:11px; font-weight:700; margin-bottom:6px;">Hijau = PG Terdeteksi • Oranye = Huruf IS Terbaca</div><img src="' + photoSrc + '" style="max-width:100%; max-height:380px; margin:0 auto; border-radius:6px;"></div>' : '') +

                '<div id="ts-kor-sec-is" style="display:' + (!_koreksiModePG ? "block" : "none") + '; max-height:48vh; overflow-y:auto; padding-right:4px;">' + (isCards.join("") || '<div class="ts-text-muted ts-text-center" style="padding:20px;">Tidak ada soal Isian/Essay di paket ini. Klik tab <b>📋 PG &amp; PGK</b> di atas.</div>') + '</div>' +
                '<div id="ts-kor-sec-pg" style="display:' + (_koreksiModePG ? "block" : "none") + '; max-height:48vh; overflow-y:auto; padding-right:4px;">' + (pgCards.join("") || '<div class="ts-text-muted ts-text-center" style="padding:20px;">Tidak ada soal PG/PGK di paket ini.</div>') + '</div>' +

                '<div style="display:flex; justify-content:flex-end; gap:8px; margin-top:14px; padding-top:10px; border-top:1px solid var(--ts-border);">' +
                    '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsApp.closeModal(\'modal-ts-dynamic\')">Tutup</button>' +
                    '<button type="button" class="ts-btn ts-btn-success ts-btn-sm" onclick="window.tsLjkScanner.saveKoreksiChanges()">💾 Simpan Hasil Koreksi</button>' +
                '</div>';

            window.tsApp.openDynamicModal("✏️ Koreksi &amp; Detail Jawaban — " + escHtml(rec.studentName), bodyHtml, 740);
            this._activeKoreksiRec = rec;
            this.recalcKoreksiLive();
        },

        switchKoreksiMode: function(toPG) {
            _koreksiModePG = Boolean(toPG);
            var sI = document.getElementById("ts-kor-sec-is"), sP = document.getElementById("ts-kor-sec-pg");
            if (sI) sI.style.display = _koreksiModePG ? "none" : "block";
            if (sP) sP.style.display = _koreksiModePG ? "block" : "none";
        },

        toggleKoreksiPhoto: function() {
            _koreksiShowPhoto = !_koreksiShowPhoto;
            var el = document.getElementById("ts-kor-photo-box");
            if (el) el.style.display = _koreksiShowPhoto ? "block" : "none";
        },

        setKoreksiPG: function(idx, huruf) {
            var rec = this._activeKoreksiRec;
            if (!rec || !rec.details[idx]) return;
            var d = rec.details[idx];
            d.answer = huruf;
            var k = normalisasiKunciPGK(d.kunciArr, []);
            var isOk = (huruf !== "-" && k.length > 0 && huruf === k[0]);
            var chk = document.getElementById("ts-kor-pg-" + idx);
            if (chk) chk.checked = isOk;
            document.querySelectorAll(".ts-kor-pgbtn-" + idx).forEach(function(b) {
                var act = b.getAttribute("data-opt") === huruf;
                b.style.background = act ? (isOk ? "#16A34A" : (huruf === "-" ? "#64748B" : "#DC2626")) : "#fff";
                b.style.color = act ? "#fff" : "#333";
            });
            this.recalcKoreksiLive();
        },

        setKoreksiPGK: function(idx) {
            var rec = this._activeKoreksiRec;
            if (!rec || !rec.details[idx]) return;
            var picked = Array.from(document.querySelectorAll(".ts-kor-pgk-" + idx + ":checked")).map(function(cb) { return cb.value; }).sort();
            rec.details[idx].answer = picked.length > 0 ? picked.join(", ") : "-";
            var inp = document.getElementById("ts-kor-pgkval-" + idx);
            if (inp) inp.value = apakahPGKBenar(picked, rec.details[idx].kunciArr, []) ? "1.00" : "0.00";
            this.recalcKoreksiLive();
        },

        onEditTextAns: function(idx, val) {
            var rec = this._activeKoreksiRec;
            if (!rec || !rec.details[idx]) return;
            rec.details[idx].answer = val;
            var chk = document.getElementById("ts-kor-is-" + idx);
            if (chk) {
                if (cocokkanIsian(val, rec.details[idx].kunciArr)) chk.checked = true;
                else if (!val.trim()) chk.checked = false;
            }
            this.recalcKoreksiLive();
        },

        recalcKoreksiLive: function() {
            var rec = this._activeKoreksiRec;
            if (!rec) return;
            var totP = 0, totMax = 0;
            rec.details.forEach(function(d, idx) {
                var maxP = Number(d.maxPoin) || 1;
                totMax += maxP;
                if (d.type === "Essay") {
                    var elE = document.getElementById("ts-kor-ess-" + idx);
                    totP += Math.max(0, Math.min(1, parseFloat(elE ? elE.value : 0) || 0)) * maxP;
                } else if (d.type === "IS") {
                    var elI = document.getElementById("ts-kor-is-" + idx);
                    if (elI && elI.checked) totP += maxP;
                } else if (d.type === "PGK") {
                    var elPgk = document.getElementById("ts-kor-pgkval-" + idx);
                    totP += Math.max(0, Math.min(1, parseFloat(elPgk ? elPgk.value : 0) || 0)) * maxP;
                } else {
                    var elPg = document.getElementById("ts-kor-pg-" + idx);
                    if (elPg && elPg.checked) totP += maxP;
                }
            });
            var sc = totMax > 0 ? Math.round((totP / totMax) * 100) : 0;
            var el = document.getElementById("ts-kor-score-live");
            if (el) el.innerText = String(sc);
        },

        saveKoreksiChanges: function() {
            var rec = this._activeKoreksiRec;
            if (!rec) return;
            var totP = 0, totMax = 0, benarCnt = 0;

            rec.details.forEach(function(d, idx) {
                var maxP = Number(d.maxPoin) || 1;
                totMax += maxP;
                var inpTxt = document.getElementById("ts-kor-txt-" + idx);
                if (inpTxt) d.answer = inpTxt.value.trim();

                var pGot = 0;
                if (d.type === "Essay") {
                    var elE = document.getElementById("ts-kor-ess-" + idx);
                    pGot = Math.max(0, Math.min(1, parseFloat(elE ? elE.value : 0) || 0)) * maxP;
                } else if (d.type === "IS") {
                    var elI = document.getElementById("ts-kor-is-" + idx);
                    pGot = (elI && elI.checked) ? maxP : 0;
                } else if (d.type === "PGK") {
                    var elPgk = document.getElementById("ts-kor-pgkval-" + idx);
                    pGot = Math.max(0, Math.min(1, parseFloat(elPgk ? elPgk.value : 0) || 0)) * maxP;
                } else {
                    var elPg = document.getElementById("ts-kor-pg-" + idx);
                    pGot = (elPg && elPg.checked) ? maxP : 0;
                }

                d.poinDidapat = pGot;
                d.correct = pGot > 0 ? 1 : 0;
                d.status = pGot >= maxP * 0.99 ? "Benar" : (pGot > 0 ? "Parsial" : "Salah");
                if (pGot > 0) benarCnt++;
                totP += pGot;
            });

            rec.score = totMax > 0 ? Math.round((totP / totMax) * 100) : 0;
            rec.benar = benarCnt;
            rec.sudahDikoreksi = true;

            var results = window.tsDB.get("prePostResults") || [];
            var rIdx = results.findIndex(function(r) { return r.id === rec.id; });
            if (rIdx !== -1) results[rIdx] = rec;
            window.tsDB.set("prePostResults", results);

            window.tsApp.closeModal("modal-ts-dynamic");
            window.tsApp.toast("💾 Hasil koreksi " + rec.studentName + " disimpan (Skor: " + rec.score + ")!", "success");
            var cont = document.getElementById("portal-main-content");
            if (cont && typeof window.renderTabPrePostTest === "function") window.renderTabPrePostTest(cont);
        }
    };
})();