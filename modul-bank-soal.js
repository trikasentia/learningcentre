/* =========================================================================
   TRIKA SENTIA — MODUL BANK SOAL (LOTS, MOTS, HOTS) & PRE-TEST / POST-TEST
   ========================================================================= */

(function() {
    var KELAS_LIST = [
        "Calistung",
        "SD Kelas 1", "SD Kelas 2", "SD Kelas 3", "SD Kelas 4", "SD Kelas 5", "SD Kelas 6",
        "SMP Kelas 7", "SMP Kelas 8", "SMP Kelas 9",
        "SMA Kelas 10", "SMA Kelas 11", "SMA Kelas 12"
    ];

    var MAPEL_LIST = [
        "IPAS (SD)", "MTK", "Math", "Science", "B. Indonesia", "Seni Budaya", "PJOK",
        "B. Inggris", "PKN", "IPA (SMP)", "IPS (SMP)"
    ];

    var LEVEL_LIST = ["LOTS", "MOTS", "HOTS"];

    var _filterKelas = "ALL";
    var _filterMapel = "ALL";
    var _bankSubMode = "reguler"; // "reguler" atau "prepost"

    var _ppSubTab = "mulai"; // "mulai", " pengerjaan", "rekap"
    var _ppFilterKelas = "ALL";
    var _ppFilterMapel = "ALL";
    var _activeTestSession = null;
    var _activePracticeSession = null;

    function stripHashSymbols(str) {
        return String(str === undefined || str === null ? "" : str)
            .replace(/^\s*#{1,6}\s*/gm, "")
            .replace(/#{2,}/g, "")
            .replace(/[ \t]{2,}/g, " ")
            .trim();
    }

    // --- 1. PARSER SOAL FORMAT TRIKA SENTIA (PG, PGK, IS, ESSAY) ---
    function parseRawQuestions(rawText) {
        var text = String(rawText || "")
            .replace(/\r\n/g, "\n")
            .replace(/^\s*#{1,6}\s*/gm, "")
            .replace(/#{2,}/g, "");
        var lines = text.split("\n");
        var blocks = [];
        var curBlock = [];
        var hasContentInBlock = false;

        // Pisahkan blok soal dengan "---", baris kosong, atau "Soal:" baru setelah soal sebelumnya
        lines.forEach(function(line) {
            var trimmed = line.trim();
            if (trimmed === "---") {
                if (curBlock.length > 0) { blocks.push(curBlock); curBlock = []; hasContentInBlock = false; }
                return;
            }
            if (trimmed === "") {
                if (curBlock.length > 0 && hasContentInBlock) {
                    blocks.push(curBlock); curBlock = []; hasContentInBlock = false;
                }
                return;
            }
            if (/^soal\s*:/i.test(trimmed) && curBlock.length > 0 && hasContentInBlock) {
                blocks.push(curBlock);
                curBlock = [trimmed];
                hasContentInBlock = false;
                return;
            }
            if (/^([a-eA-E][\.\)]|kunci\s*:|pembahasan\s*:|tipe\s*:)/i.test(trimmed)) {
                hasContentInBlock = true;
            }
            curBlock.push(trimmed);
        });
        if (curBlock.length > 0) blocks.push(curBlock);

        var questions = [];
        var reBenar = /[\(\[]\s*benar\s*[\)\]][\.\;\,\s]*$/i;
        var reSalah = /[\(\[]\s*salah\s*[\)\]][\.\;\,\s]*$/i;

        blocks.forEach(function(bLines) {
            var qObj = { type: "PG", question: "", options: [], correct: [], explanation: "" };
            var state = "Q";

            bLines.forEach(function(ln) {
                var low = ln.toLowerCase();
                if (low.indexOf("soal:") === 0) {
                    qObj.question = ln.substring(5).trim();
                    state = "Q";
                } else if (low.indexOf("tipe:") === 0) {
                    var tVal = low.substring(5).trim();
                    if (tVal === "is" || tVal.indexOf("isian") !== -1) qObj.type = "IS";
                    else if (tVal === "essay" || tVal === "esai" || tVal === "uraian") qObj.type = "Essay";
                    else if (tVal === "pgk" || tVal.indexOf("kompleks") !== -1) qObj.type = "PGK";
                } else if (low.indexOf("kunci:") === 0) {
                    state = "K";
                    var kStr = ln.substring(6).trim();
                    if (qObj.type === "IS") {
                        qObj.correct = kStr.split("|").map(function(s) { return s.trim(); }).filter(Boolean);
                    } else if (qObj.type === "Essay") {
                        qObj.correct = [kStr];
                    } else {
                        var letters = kStr.toUpperCase().split(/[,|;\s]+/).map(function(s) { return s.replace(/[^A-E]/g, ""); }).filter(Boolean);
                        if (letters.length > 1) qObj.type = "PGK";
                        if (letters.length > 0) qObj.correct = Array.from(new Set(qObj.correct.concat(letters)));
                    }
                } else if (low.indexOf("pembahasan:") === 0) {
                    state = "P";
                    qObj.explanation = ln.substring(11).trim();
                } else if (/^[a-eA-E][\.\)]\s*/.test(ln)) {
                    state = "O";
                    var lbl = ln.charAt(0).toUpperCase();
                    var oTxt = ln.replace(/^[a-eA-E][\.\)]\s*/, "").trim();
                    if (reBenar.test(oTxt)) {
                        qObj.type = "PGK";
                        oTxt = oTxt.replace(reBenar, "").trim();
                        if (qObj.correct.indexOf(lbl) === -1) qObj.correct.push(lbl);
                    } else if (reSalah.test(oTxt)) {
                        qObj.type = "PGK";
                        oTxt = oTxt.replace(reSalah, "").trim();
                    }
                    qObj.options.push({ label: lbl, text: oTxt });
                } else {
                    if (state === "O" && qObj.options.length > 0) {
                        var lastO = qObj.options[qObj.options.length - 1];
                        lastO.text += " " + ln;
                        if (reBenar.test(lastO.text)) {
                            qObj.type = "PGK";
                            lastO.text = lastO.text.replace(reBenar, "").trim();
                            if (qObj.correct.indexOf(lastO.label) === -1) qObj.correct.push(lastO.label);
                        } else if (reSalah.test(lastO.text)) {
                            qObj.type = "PGK";
                            lastO.text = lastO.text.replace(reSalah, "").trim();
                        }
                    } else if (state === "P") {
                        qObj.explanation += " " + ln;
                    } else if (state === "Q") {
                        qObj.question = qObj.question ? (qObj.question + "<br>" + ln) : ln;
                    }
                }
            });

            if (qObj.options.length === 0 && qObj.type === "PG") {
                qObj.type = "IS";
            }
            if (qObj.question) questions.push(qObj);
        });

        return questions;
    }

    function serializeQuestionsToRaw(soalArr) {
        return (soalArr || []).map(function(q) {
            var out = ["Soal: " + String(q.question || "").replace(/<br\s*\/?>/gi, "\n")];
            if (q.type === "IS") {
                out.push("Tipe: IS");
                out.push("Kunci: " + (Array.isArray(q.correct) ? q.correct.join(" | ") : (q.correct || "")));
            } else if (q.type === "Essay") {
                out.push("Tipe: Essay");
                out.push("Kunci: " + (Array.isArray(q.correct) ? q.correct.join(" ") : (q.correct || "")));
            } else if (q.type === "PGK") {
                var corr = Array.isArray(q.correct) ? q.correct : [];
                (q.options || []).forEach(function(o) {
                    var tag = corr.indexOf(o.label) !== -1 ? " (benar)" : " (salah)";
                    out.push(o.label + ". " + o.text + tag);
                });
            } else {
                (q.options || []).forEach(function(o) {
                    out.push(o.label + ". " + o.text);
                });
                out.push("Kunci: " + ((Array.isArray(q.correct) && q.correct[0]) ? q.correct[0] : "A"));
            }
            if (q.explanation) out.push("Pembahasan: " + q.explanation);
            return out.join("\n");
        }).join("\n---\n");
    }

    function rerenderBank() {
        var rbHost = document.getElementById("rb-banksoal-host");
        if (rbHost) {
            window.renderTabBankSoal(rbHost);
            return;
        }
        var hubHost = document.getElementById("ts-bshub-body");
        if (hubHost && window.tsApp && window.tsApp.getActiveTab() === "pre-post-test") {
            window.renderTabBankSoal(hubHost);
            return;
        }
        var cont = document.getElementById("portal-main-content");
        if (cont) window.renderTabBankSoal(cont);
    }

    function rerenderPrePost() {
        var rbHost = document.getElementById("rb-prepost-host");
        if (rbHost) {
            window.renderTabPrePostTest(rbHost);
            return;
        }
        var hubHost = document.getElementById("ts-bshub-body");
        if (hubHost && window.tsApp && window.tsApp.getActiveTab() === "pre-post-test") {
            window.renderTabPrePostTest(hubHost);
            return;
        }
        var cont = document.getElementById("portal-main-content");
        if (cont) window.renderTabPrePostTest(cont);
    }

    // --- 2. CONTROLLER BANK SOAL & PROMPT AI ---
    window.tsBankSoal = {
        setFilter: function(kls, mapel, subMode) {
            if (kls !== null && kls !== undefined) _filterKelas = kls;
            if (mapel !== null && mapel !== undefined) _filterMapel = mapel;
            if (subMode !== null && subMode !== undefined) _bankSubMode = subMode;
            rerenderBank();
        },

        copyAiPrompt: function(kelasId, mapelId, babId, levelId) {
            var kls = (document.getElementById(kelasId) || {}).value || "Calistung / SD / SMP / SMA";
            var mpl = (document.getElementById(mapelId) || {}).value || "Mata Pelajaran";
            var babRaw = ((document.getElementById(babId) || {}).value || "").trim();
            var bab = /^materi pokok$/i.test(babRaw) ? "" : babRaw;
            var lvl = (levelId && document.getElementById(levelId)) ? document.getElementById(levelId).value : "LOTS, MOTS, dan HOTS";

            var promptText = [
                "Kamu adalah pembuat soal profesional di Trika Sentia Learning Centre.",
                "Buatkan soal latihan untuk siswa jenjang/kelas " + kls + ", mata pelajaran " + mpl + ", dengan tingkat kesulitan " + lvl + ".",
                "",
                "PENYESUAIAN JENJANG (WAJIB DIPERHATIKAN):",
                "Sesuaikan gaya bahasa, tingkat kedalaman konsep, konteks cerita, dan jumlah opsi Pilihan Ganda sesuai jenjang siswa di atas:",
                "- Calistung (PAUD / SD Awal): kalimat sangat pendek, kosakata dasar sehari-hari, konkret, dan Pilihan Ganda 3 opsi (A–C).",
                "- SD (Kelas 1–6): bahasa ramah anak, jelas, dekat dengan keseharian, dan Pilihan Ganda 4 opsi (A–D).",
                "- SMP (Kelas 7–9): bahasa komunikatif dan logis, mulai melibatkan penalaran/aplikasi, dan Pilihan Ganda 4 opsi (A–D).",
                "- SMA (Kelas 10–12): bahasa akademis yang presisi, analisis konsep mendalam, dan Pilihan Ganda 5 opsi (A–E).",
                "",
                "FORMAT OUTPUT WAJIB:",
                "Ikuti format persis di bawah ini (JANGAN beri nomor di depan kata \"Soal:\", pisahkan setiap soal dengan baris ---). Contoh berikut HANYA acuan struktur format, BUKAN materi soal:",
                "",
                "Format Pilihan Ganda",
                "Soal: Apa organel yang berfungsi mensintesis protein?",
                "A. Mitokondria",
                "B. Ribosom",
                "C. Nukleus",
                "D. Lisosom",
                "E. Badan Golgi",
                "Kunci: B",
                "Pembahasan: Ribosom adalah tempat perakitan asam amino menjadi protein.",
                "---",
                "Format Isian Singkat",
                "Soal: Alat untuk mengukur kuat arus listrik disebut...",
                "Tipe: IS",
                "Kunci: Amperemeter | Ampere meter | ampermeter",
                "Pembahasan: Amperemeter dipasang secara seri untuk mengukur kuat arus listrik.",
                "---",
                "Format Essay",
                "Soal: Jelaskan proses terjadinya fotosintesis pada tumbuhan hijau!",
                "Tipe: Essay",
                "Kunci: Klorofil menyerap cahaya matahari untuk mengubah air dan CO2 menjadi glukosa dan oksigen.",
                "Pembahasan: Terjadi di kloroplas melalui reaksi terang dan gelap.",
                "---",
                "Format PG Kompleks (PGK)",
                "Soal: Di bawah ini yang termasuk organel sel adalah...",
                "A. Ribosom (benar)",
                "B. Hati (salah)",
                "C. Nukleus (benar)",
                "D. Lisosom (benar)",
                "E. Lambung (salah)",
                "Pembahasan: Organel sel berada di dalam sitoplasma sel.",
                "",
                "ATURAN WAJIB KUALITAS SOAL:",
                "1. Jumlah opsi Pilihan Ganda mengikuti aturan jenjang di atas (3 opsi untuk Calistung, 4 opsi untuk SD/SMP, 5 opsi untuk SMA).",
                "2. Kunci jawaban Pilihan Ganda harus tersebar acak, merata, dan tidak berpola.",
                "3. Panjang teks setiap opsi harus seimbang — jangan membuat kunci jawaban selalu paling panjang atau paling pendek.",
                "4. Untuk Isian Singkat (IS), berikan banyak kunci jawaban alternatif yang wajar (dipisahkan tanda |, mencakup variasi ejaan, spasi, atau sinonim).",
                "5. Untuk PG Kompleks (PGK), jumlah pernyataan benar harus bervariasi (jangan selalu 2 benar atau selalu 3 benar).",
                "6. Langsung tampilkan daftar soal siap salin tanpa kata pembuka atau penutup.",
                "7. JANGAN gunakan simbol Markdown seperti ##, ###, atau ** pada soal, opsi, kunci, maupun pembahasan.",
                "",
                "Buatkan soal-soal tersebut sesuai jenjang, tingkat kesulitan, dan seluruh aturan di atas berdasarkan materi yang saya masukkan di bawah ini:",
                bab ? ("Materi / Bab: " + bab + "\n") : ""
            ].join("\n");

            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(promptText).then(function() {
                    window.tsApp.toast("📋 Prompt AI disalin! Paste ke AI lalu tambahkan materi di baris paling bawah.", "success");
                });
            } else {
                window.tsApp.dialog("prompt", "📋 Salin Prompt AI", "Copy teks prompt berikut:", promptText, function() {});
            }
        },

        // Modal Arsip Bank Soal (Konsep sesuai foto: Kelas, Mapel, Bab, Topik, Tingkat LOTS/MOTS/HOTS)
        openModalArsipSoal: function(editKey, presetKelas, presetMapel, presetBab, presetTopik, presetLevel) {
            var bank = window.tsDB.get("bankSoal") || {};
            var item = editKey ? bank[editKey] : null;
            var esc = window.tsApp.escapeHtml;

            var selKls = item ? item.kelas : (presetKelas || KELAS_LIST[0]);
            var selMpl = item ? item.mapel : (presetMapel || MAPEL_LIST[0]);
            var selBab = item ? item.bab : (presetBab || "");
            var selTopik = item ? (item.topik === "Umum" ? "" : (item.topik || "")) : (presetTopik || "");
            var selLvl = item ? item.kesulitan : (presetLevel || "LOTS");
            var rawSoal = item ? serializeQuestionsToRaw(item.soal || []) : "";
            var lockMeta = Boolean(item);

            var klsOpts = KELAS_LIST.map(function(k) { return '<option value="' + esc(k) + '"' + (k === selKls ? " selected" : "") + '>' + esc(k) + '</option>'; }).join("");
            var mplOpts = MAPEL_LIST.map(function(m) { return '<option value="' + esc(m) + '"' + (m === selMpl ? " selected" : "") + '>' + esc(m) + '</option>'; }).join("");
            var lvlOpts = LEVEL_LIST.map(function(l) { return '<option value="' + l + '"' + (l === selLvl ? " selected" : "") + '>Tingkat ' + l + '</option>'; }).join("");

            var html =
                '<form onsubmit="window.tsBankSoal.saveArsipSoal(event, \'' + esc(editKey || "") + '\')">' +
                    '<div style="display:grid; grid-template-columns:1fr 1fr 1.3fr; gap:10px; margin-bottom:10px;">' +
                        '<select id="f-bs-kelas" class="ts-select" ' + (lockMeta ? 'disabled' : '') + '>' + klsOpts + '</select>' +
                        '<select id="f-bs-mapel" class="ts-select" ' + (lockMeta ? 'disabled' : '') + '>' + mplOpts + '</select>' +
                        '<input type="text" id="f-bs-bab" class="ts-input" placeholder="Nama Bab (mis: Pecahan / Sel)" value="' + esc(selBab) + '" required ' + (lockMeta ? 'disabled' : '') + '>' +
                    '</div>' +
                    '<div style="display:grid; grid-template-columns:1.6fr 1fr; gap:10px; margin-bottom:10px;">' +
                        '<input type="text" id="f-bs-topik" class="ts-input" placeholder="Topik / Sub-Bab (Opsional)" value="' + esc(selTopik) + '">' +
                        '<select id="f-bs-level" class="ts-select" ' + (lockMeta ? 'disabled' : '') + '>' + lvlOpts + '</select>' +
                    '</div>' +
                    '<div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px; margin-bottom:8px;">' +
                        '<span class="ts-text-muted" style="font-size:11.5px;">Format: <b>Soal:</b>, Opsi <b>A.–E.</b>, <b>Kunci:</b>, <b>Pembahasan:</b> • 💡 Bisa <b>Paste Gambar (Ctrl/Cmd+V)</b> langsung di kotak soal!</span>' +
                        '<div style="display:flex; gap:5px; flex-wrap:wrap;">' +
                            '<button type="button" class="ts-btn ts-btn-primary ts-btn-xs" onclick="window.tsBankSoal.pickImageForRawTextarea(\'f-bs-raw\')">🖼️ Sisip Gambar</button>' +
                            '<button type="button" class="ts-btn ts-btn-gold ts-btn-xs" onclick="window.tsBankSoal.copyAiPrompt(\'f-bs-kelas\',\'f-bs-mapel\',\'f-bs-bab\',\'f-bs-level\')">🤖 Prompt AI</button>' +
                        '</div>' +
                    '</div>' +
                    '<div id="f-bs-raw-img-status" style="font-size:11.5px; font-weight:700; color:#0284C7; margin-bottom:5px; display:none;"></div>' +
                    '<textarea id="f-bs-raw" class="ts-textarea" rows="11" oninput="window.tsBankSoal.refreshRawImagePreview(\'f-bs-raw\')" placeholder="Paste soal Pilihan Ganda, PG Kompleks, Isian Singkat, Essay, atau langsung tekan Ctrl/Cmd+V untuk menyisipkan gambar di posisi kursor..." required style="font-family:monospace; font-size:12.5px;">' + esc(rawSoal) + '</textarea>' +
                    '<div id="f-bs-raw-img-preview" style="margin-top:8px;"></div>' +
                    '<button type="submit" class="ts-btn ts-w-full" style="margin-top:12px; background:#8e44ad; color:#fff; padding:12px; font-size:14px;">' + (item ? 'Simpan Perubahan 💾' : 'Arsipkan 💾') + '</button>' +
                '</form>';

            window.tsApp.openDynamicModal(item ? ("✏️ Edit Arsip Soal (" + selLvl + ")") : "📥 Arsip Bank Soal", html, 700);
            setTimeout(function() { window.tsBankSoal.refreshRawImagePreview("f-bs-raw"); }, 40);
        },

        saveArsipSoal: function(e, editKey) {
            e.preventDefault();
            var bank = window.tsDB.get("bankSoal") || {};
            var kls = document.getElementById("f-bs-kelas").value;
            var mpl = document.getElementById("f-bs-mapel").value;
            var bab = document.getElementById("f-bs-bab").value.trim();
            var topik = document.getElementById("f-bs-topik").value.trim() || "Umum";
            var lvl = document.getElementById("f-bs-level").value;
            var raw = document.getElementById("f-bs-raw").value;

            var parsed = parseRawQuestions(raw);
            if (parsed.length === 0) {
                window.tsApp.toast("Gagal membaca soal. Pastikan diawali kata 'Soal:'", "error");
                return;
            }

            var user = window.tsAuth.getUser();
            if (editKey && bank[editKey]) {
                bank[editKey].topik = topik;
                bank[editKey].soal = parsed;
                bank[editKey].updatedAt = window.tsApp.getTodayISO();
            } else {
                var foundKey = Object.keys(bank).find(function(k) {
                    var it = bank[k];
                    return it && it.kelas === kls && it.mapel === mpl && it.bab.toLowerCase() === bab.toLowerCase() && (it.topik || "Umum").toLowerCase() === topik.toLowerCase() && it.kesulitan === lvl;
                });
                if (foundKey) {
                    bank[foundKey].soal = (bank[foundKey].soal || []).concat(parsed);
                    bank[foundKey].updatedAt = window.tsApp.getTodayISO();
                } else {
                    var newId = "bs_" + Date.now();
                    bank[newId] = {
                        id: newId, kelas: kls, mapel: mpl, bab: bab, topik: topik, kesulitan: lvl,
                        soal: parsed, author: user ? user.nama : "Tutor", updatedAt: window.tsApp.getTodayISO()
                    };
                }
            }

            window.tsDB.set("bankSoal", bank);
            window.tsApp.closeModal("modal-ts-dynamic");
            window.tsApp.toast("Berhasil menyimpan " + parsed.length + " soal ke Bank Soal!", "success");
            rerenderBank();
        },

        deleteBabGroup: function(kelas, mapel, bab) {
            window.tsApp.dialog("confirm", "Hapus Bab Soal", "Hapus seluruh soal (LOTS, MOTS, HOTS) pada bab \"" + bab + "\" (" + kelas + " - " + mapel + ")?", "", function(ok) {
                if (!ok) return;
                var bank = window.tsDB.get("bankSoal") || {};
                Object.keys(bank).forEach(function(k) {
                    var it = bank[k];
                    if (it && it.kelas === kelas && it.mapel === mapel && it.bab === bab) delete bank[k];
                });
                window.tsDB.set("bankSoal", bank);
                window.tsApp.toast("Bab soal dihapus.", "");
                rerenderBank();
            });
        },

        // --- MODAL KHUSUS BUAT SOAL PRE-TEST & POST-TEST ---
        openModalPrePostSoal: function(editId) {
            var bankPP = window.tsDB.get("bankPrePost") || {};
            var item = editId ? bankPP[editId] : null;
            var esc = window.tsApp.escapeHtml;

            var selKls = item ? item.kelas : KELAS_LIST[0];
            var selMpl = item ? item.mapel : MAPEL_LIST[0];
            var selJudul = item ? item.judul : "";
            var rawSoal = item ? serializeQuestionsToRaw(item.soal || []) : "";

            var klsOpts = KELAS_LIST.map(function(k) { return '<option value="' + esc(k) + '"' + (k === selKls ? " selected" : "") + '>' + esc(k) + '</option>'; }).join("");
            var mplOpts = MAPEL_LIST.map(function(m) { return '<option value="' + esc(m) + '"' + (m === selMpl ? " selected" : "") + '>' + esc(m) + '</option>'; }).join("");

            var html =
                '<form onsubmit="window.tsBankSoal.savePrePostSoal(event, \'' + esc(editId || "") + '\')">' +
                    '<div style="display:grid; grid-template-columns:1fr 1fr; gap:10px; margin-bottom:10px;">' +
                        '<div><label class="ts-label">Pilih Kelas (SD 1-6 / SMP 7-9) *</label><select id="f-pp-kelas" class="ts-select">' + klsOpts + '</select></div>' +
                        '<div><label class="ts-label">Mata Pelajaran *</label><select id="f-pp-mapel" class="ts-select">' + mplOpts + '</select></div>' +
                    '</div>' +
                    '<div class="ts-form-group">' +
                        '<label class="ts-label">Judul Paket Soal Pre-Test &amp; Post-Test *</label>' +
                        '<input type="text" id="f-pp-judul" class="ts-input" value="' + esc(selJudul) + '" placeholder="Contoh: Evaluasi Operasi Pecahan & Desimal" required>' +
                    '</div>' +
                    '<div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px; margin-bottom:8px;">' +
                        '<span class="ts-text-muted" style="font-size:11.5px;">Paket soal muncul di <b>Pre-Test &amp; Post-Test</b> • 💡 Bisa <b>Paste Gambar (Ctrl/Cmd+V)</b> langsung di kotak soal!</span>' +
                        '<div style="display:flex; gap:5px; flex-wrap:wrap;">' +
                            '<button type="button" class="ts-btn ts-btn-primary ts-btn-xs" onclick="window.tsBankSoal.pickImageForRawTextarea(\'f-pp-raw\')">🖼️ Sisip Gambar</button>' +
                            '<button type="button" class="ts-btn ts-btn-gold ts-btn-xs" onclick="window.tsBankSoal.copyAiPrompt(\'f-pp-kelas\',\'f-pp-mapel\',\'f-pp-judul\',\'\')">🤖 Prompt AI</button>' +
                        '</div>' +
                    '</div>' +
                    '<div id="f-pp-raw-img-status" style="font-size:11.5px; font-weight:700; color:#0284C7; margin-bottom:5px; display:none;"></div>' +
                    '<textarea id="f-pp-raw" class="ts-textarea" rows="11" oninput="window.tsBankSoal.refreshRawImagePreview(\'f-pp-raw\')" placeholder="Paste soal atau tekan Ctrl/Cmd+V untuk langsung menyisipkan gambar di posisi kursor..." required style="font-family:monospace; font-size:12.5px;">' + esc(rawSoal) + '</textarea>' +
                    '<div id="f-pp-raw-img-preview" style="margin-top:8px;"></div>' +
                    '<button type="submit" class="ts-btn ts-btn-primary ts-w-full" style="margin-top:12px; padding:12px; font-size:14px;">💾 Simpan Paket Soal Pre-Test &amp; Post-Test</button>' +
                '</form>';

            window.tsApp.openDynamicModal(item ? "✏️ Edit Soal Pre-Test & Post-Test" : "🎯 Buat Soal Pre-Test & Post-Test", html, 700);
            setTimeout(function() { window.tsBankSoal.refreshRawImagePreview("f-pp-raw"); }, 40);
        },

        savePrePostSoal: function(e, editId) {
            e.preventDefault();
            var bankPP = window.tsDB.get("bankPrePost") || {};
            var kls = document.getElementById("f-pp-kelas").value;
            var mpl = document.getElementById("f-pp-mapel").value;
            var judul = document.getElementById("f-pp-judul").value.trim();
            var raw = document.getElementById("f-pp-raw").value;

            var parsed = parseRawQuestions(raw);
            if (parsed.length === 0) {
                window.tsApp.toast("Gagal membaca soal. Pastikan format menggunakan 'Soal:'", "error");
                return;
            }

            var id = editId || ("pp_" + Date.now());
            var user = window.tsAuth.getUser();
            bankPP[id] = {
                id: id, kelas: kls, mapel: mpl, judul: judul,
                soal: parsed, author: user ? user.nama : "Tutor", updatedAt: window.tsApp.getTodayISO()
            };
            window.tsDB.set("bankPrePost", bankPP);
            window.tsApp.closeModal("modal-ts-dynamic");
            _bankSubMode = "prepost";
            window.tsApp.toast("Paket Soal Pre-Test & Post-Test tersimpan (" + parsed.length + " soal)!", "success");
            rerenderBank();
        },

        deletePrePostSoal: function(id) {
            window.tsApp.dialog("confirm", "Hapus Soal Pre/Post Test", "Yakin ingin menghapus paket soal Pre-Test & Post-Test ini?", "", function(ok) {
                if (!ok) return;
                var bankPP = window.tsDB.get("bankPrePost") || {};
                delete bankPP[id];
                window.tsDB.set("bankPrePost", bankPP);
                rerenderBank();
            });
        },

        // --- CETAK PDF & EXPORT WORD (PRINTER UNIVERSAL TRIKA SENTIA + LJK) ---
        exportBabDocument: function(format, kelas, mapel, bab, prePostId) {
            var gabungan = [];
            var judulDoc = "";
            var metaInfo = { kelas: kelas || "", mapel: mapel || "" };

            if (prePostId) {
                var pkt = (window.tsDB.get("bankPrePost") || {})[prePostId];
                if (!pkt) return;
                gabungan = pkt.soal || [];
                judulDoc = pkt.judul + " (" + pkt.mapel + " - " + pkt.kelas + ")";
                metaInfo = { kelas: pkt.kelas || "", mapel: pkt.mapel || "" };
            } else {
                var bank = window.tsDB.get("bankSoal") || {};
                var order = { LOTS: 1, MOTS: 2, HOTS: 3 };
                var list = Object.keys(bank).map(function(k) { return bank[k]; }).filter(function(it) {
                    return it && it.kelas === kelas && it.mapel === mapel && it.bab === bab;
                }).sort(function(a, b) { return (order[a.kesulitan] || 9) - (order[b.kesulitan] || 9); });

                list.forEach(function(p) { gabungan = gabungan.concat(p.soal || []); });
                judulDoc = bab + " — " + mapel + " (" + kelas + ")";
            }

            if (gabungan.length === 0) return window.tsApp.toast("Belum ada soal untuk dicetak.", "error");

            if (window.tsPrinterSoal && typeof window.tsPrinterSoal.cetakDokumen === "function") {
                window.tsPrinterSoal.cetakDokumen(format, judulDoc, gabungan, metaInfo);
            } else {
                window.tsApp.toast("Mesin Printer Soal belum termuat. Silakan muat ulang halaman.", "error");
            }
        },

        // --- MESIN PASTE & UPLOAD GAMBAR DI TEXTAREA PEMBUATAN BANK SOAL ---
        pickImageForRawTextarea: function(taId) {
            var inp = document.getElementById("ts-bs-raw-file-inp");
            if (!inp) {
                inp = document.createElement("input");
                inp.type = "file";
                inp.id = "ts-bs-raw-file-inp";
                inp.accept = "image/*";
                inp.style.display = "none";
                document.body.appendChild(inp);
            }
            var self = this;
            inp.onchange = function() {
                var f = this.files && this.files[0];
                this.value = "";
                if (f) self.insertImageIntoRawTextarea(taId, f);
            };
            inp.click();
        },

        insertImageIntoRawTextarea: async function(taId, fileBlob) {
            var ta = document.getElementById(taId);
            if (!ta || !fileBlob) return;
            var stEl = document.getElementById(taId + "-img-status");
            if (stEl) {
                stEl.style.display = "block";
                stEl.textContent = "⏳ Mengunggah gambar ke Cloudinary...";
            }
            var sPos = typeof ta.selectionStart === "number" ? ta.selectionStart : ta.value.length;
            var ePos = typeof ta.selectionEnd === "number" ? ta.selectionEnd : ta.value.length;

            try {
                var up = await this._uploadPracticeImageToCloud(fileBlob);
                var imgTag = '<img src="' + up.url + '" style="max-width:100%; width:320px; height:auto; display:block; margin:6px 0; border-radius:8px;">';
                var before = ta.value.slice(0, sPos);
                var after = ta.value.slice(ePos);
                var padBefore = (before && !/\s$/.test(before)) ? " " : "";
                ta.value = before + padBefore + imgTag + after;
                var nextPos = (before + padBefore + imgTag).length;
                ta.focus();
                try { ta.setSelectionRange(nextPos, nextPos); } catch (e) {}

                this.refreshRawImagePreview(taId);
                if (stEl) {
                    stEl.textContent = "✅ Gambar berhasil disisipkan (" + (up.via === "cloudinary" ? "Cloud" : "Lokal") + ")!";
                    setTimeout(function() { if (stEl) stEl.style.display = "none"; }, 2400);
                }
                window.tsApp.toast("🖼️ Gambar disisipkan ke soal!", "success");
            } catch (err) {
                if (stEl) stEl.textContent = "❌ Gagal mengunggah gambar: " + (err ? err.message : "Error");
                window.tsApp.toast("Gagal upload gambar.", "error");
            }
        },

        refreshRawImagePreview: function(taId) {
            var ta = document.getElementById(taId);
            var box = document.getElementById(taId + "-img-preview");
            if (!ta || !box) return;
            var esc = window.tsApp.escapeHtml;
            var matches = [];
            var re = /<img\s+[^>]*src=["']([^"']+)["'][^>]*>/gi;
            var m;
            while ((m = re.exec(ta.value)) !== null) {
                var wMatch = m[0].match(/width\s*:\s*(\d+)px/i);
                matches.push({ full: m[0], src: m[1], w: wMatch ? parseInt(wMatch[1], 10) : 320, idx: matches.length });
            }
            if (matches.length === 0) {
                box.innerHTML = "";
                return;
            }
            var cards = matches.map(function(it) {
                return '<div style="display:inline-flex; flex-direction:column; gap:4px; background:#F8FAFC; border:1px solid #CBD5E1; border-radius:9px; padding:6px; width:132px;">' +
                    '<img src="' + esc(it.src) + '" style="width:100%; height:72px; object-fit:contain; background:#fff; border-radius:6px;">' +
                    '<div style="font-size:10px; font-weight:800; color:#334155; text-align:center;">Gambar #' + (it.idx + 1) + ' (' + it.w + 'px)</div>' +
                    '<div style="display:flex; gap:3px; justify-content:center;">' +
                        '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" style="padding:1px 5px; font-size:10px;" onclick="window.tsBankSoal.resizeRawImgAt(\'' + taId + '\',' + it.idx + ',220)">S</button>' +
                        '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" style="padding:1px 5px; font-size:10px;" onclick="window.tsBankSoal.resizeRawImgAt(\'' + taId + '\',' + it.idx + ',340)">M</button>' +
                        '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" style="padding:1px 5px; font-size:10px;" onclick="window.tsBankSoal.resizeRawImgAt(\'' + taId + '\',' + it.idx + ',500)">L</button>' +
                        '<button type="button" class="ts-btn ts-btn-danger ts-btn-xs" style="padding:1px 5px; font-size:10px;" onclick="window.tsBankSoal.removeRawImgAt(\'' + taId + '\',' + it.idx + ')">✕</button>' +
                    '</div>' +
                '</div>';
            }).join("");
            box.innerHTML =
                '<div style="font-size:11px; font-weight:800; color:#072531; margin-bottom:5px;">🖼️ Pratinjau Gambar dalam Paket Ini (' + matches.length + '):</div>' +
                '<div style="display:flex; gap:7px; flex-wrap:wrap;">' + cards + '</div>';
        },

        resizeRawImgAt: function(taId, imgIndex, newWidthPx) {
            var ta = document.getElementById(taId);
            if (!ta) return;
            var cur = 0;
            ta.value = ta.value.replace(/<img\s+[^>]*>/gi, function(tag) {
                if (cur++ !== imgIndex) return tag;
                if (/width\s*:\s*\d+px/i.test(tag)) return tag.replace(/width\s*:\s*\d+px/i, "width:" + newWidthPx + "px");
                if (/style=["']/i.test(tag)) return tag.replace(/style=(["'])/i, "style=$1width:" + newWidthPx + "px; ");
                return tag.replace(/<img\s+/i, '<img style="max-width:100%; width:' + newWidthPx + 'px; height:auto; display:block; margin:6px 0; border-radius:8px;" ');
            });
            this.refreshRawImagePreview(taId);
        },

        removeRawImgAt: function(taId, imgIndex) {
            var ta = document.getElementById(taId);
            if (!ta) return;
            var cur = 0;
            ta.value = ta.value.replace(/<img\s+[^>]*>/gi, function(tag) {
                return (cur++ === imgIndex) ? "" : tag;
            });
            this.refreshRawImagePreview(taId);
        },

        // --- MODE LATIHAN 1-SLIDE + MODE EDIT LANGSUNG & SISIP GAMBAR (CLOUDINARY) ---
        startPractice: function(kelas, mapel, bab, prePostId, openInEditMode) {
            var allQuestions = [];
            var titleStr = "";
            var klsLabel = kelas || "";
            var mplLabel = mapel || "";
            var defaultStore = prePostId ? "bankPrePost" : "bankSoal";
            var defaultKey = prePostId || "";

            if (prePostId) {
                var pkt = (window.tsDB.get("bankPrePost") || {})[prePostId];
                if (!pkt || !Array.isArray(pkt.soal) || pkt.soal.length === 0) {
                    return window.tsApp.toast("Belum ada soal di paket ini.", "error");
                }
                titleStr = pkt.judul;
                klsLabel = pkt.kelas || "";
                mplLabel = pkt.mapel || "";
                pkt.soal.forEach(function(q, oIdx) {
                    allQuestions.push(Object.assign({}, q, {
                        _level: "PRE/POST",
                        _store: "bankPrePost",
                        _key: prePostId,
                        _origIdx: oIdx
                    }));
                });
            } else {
                var bank = window.tsDB.get("bankSoal") || {};
                var order = { LOTS: 1, MOTS: 2, HOTS: 3 };
                var list = Object.keys(bank).map(function(k) { return { key: k, data: bank[k] }; }).filter(function(entry) {
                    var it = entry.data;
                    return it && it.kelas === kelas && it.mapel === mapel && it.bab === bab;
                }).sort(function(a, b) { return (order[a.data.kesulitan] || 9) - (order[b.data.kesulitan] || 9); });

                if (list.length > 0) defaultKey = list[0].key;
                list.forEach(function(entry) {
                    var pack = entry.data;
                    (pack.soal || []).forEach(function(q, oIdx) {
                        allQuestions.push(Object.assign({}, q, {
                            _level: pack.kesulitan || "LOTS",
                            _topik: pack.topik || "Umum",
                            _store: "bankSoal",
                            _key: entry.key,
                            _origIdx: oIdx
                        }));
                    });
                });
                titleStr = bab;
            }

            if (allQuestions.length === 0) {
                return window.tsApp.toast("Belum ada soal untuk latihan.", "error");
            }

            var cleanDisplay = function(str) {
                return stripHashSymbols(str).replace(/^soal\s*:\s*/i, "").trim();
            };

            var normList = allQuestions.map(function(q) {
                var rawT = String(q.type || "PG").toUpperCase();
                var tipe = "PG";
                if (rawT === "IS" || rawT === "SHORT_ANSWER" || rawT === "ISIAN") tipe = "IS";
                else if (rawT === "ESSAY" || rawT === "ESAI") tipe = "Essay";
                else if (rawT.indexOf("PGK") !== -1) tipe = "PGK";

                var opts = (Array.isArray(q.options) ? q.options : []).map(function(o, i) {
                    if (typeof o === "object" && o !== null) {
                        return { label: String(o.label || String.fromCharCode(65 + i)).toUpperCase(), text: stripHashSymbols(o.text || "") };
                    }
                    return { label: String.fromCharCode(65 + i), text: stripHashSymbols(o || "").replace(/^[A-Ea-e][\.\)]\s*/, "") };
                });
                if (opts.length === 0 && tipe === "PG") tipe = "IS";

                var corr = Array.isArray(q.correct) ? q.correct.slice() : (q.correct ? [String(q.correct)] : []);
                corr = corr.map(function(c) { return stripHashSymbols(c); }).filter(Boolean);
                if (tipe === "PG" && corr.length > 1) tipe = "PGK";

                return {
                    type: tipe,
                    level: q._level || "LOTS",
                    topik: q._topik || "",
                    question: cleanDisplay(q.question || ""),
                    options: opts,
                    correct: corr,
                    explanation: stripHashSymbols(q.explanation || ""),
                    _store: q._store || defaultStore,
                    _key: q._key || defaultKey,
                    _origIdx: q._origIdx
                };
            });

            _activePracticeSession = {
                title: titleStr,
                kelas: klsLabel,
                mapel: mplLabel,
                prePostId: prePostId || "",
                defaultStore: defaultStore,
                defaultKey: defaultKey,
                levelFilter: "ALL",
                currentIdx: 0,
                editMode: Boolean(openInEditMode),
                fullscreen: false,
                showSummary: false,
                allQuestions: normList,
                answered: {},
                results: {},
                bahasOpen: {}
            };
            rerenderBank();
            window.scrollTo({ top: 0, behavior: "smooth" });
        },

        closePractice: function() {
            this._hidePracticeImgTools();
            document.body.classList.remove("ts-lat-fs-lock");
            _activePracticeSession = null;
            rerenderBank();
        },

        resetPractice: function() {
            if (!_activePracticeSession) return;
            _activePracticeSession.answered = {};
            _activePracticeSession.results = {};
            _activePracticeSession.bahasOpen = {};
            _activePracticeSession.currentIdx = 0;
            _activePracticeSession.showSummary = false;
            rerenderBank();
        },

        togglePracticeEditMode: function(toEdit) {
            if (!_activePracticeSession) return;
            this._hidePracticeImgTools();
            _activePracticeSession.editMode = typeof toEdit === "boolean" ? toEdit : !_activePracticeSession.editMode;
            _activePracticeSession.showSummary = false;
            rerenderBank();
        },

        togglePracticeFullscreen: function(forceVal) {
            if (!_activePracticeSession) return;
            _activePracticeSession.fullscreen = typeof forceVal === "boolean" ? forceVal : !_activePracticeSession.fullscreen;
            document.body.classList.toggle("ts-lat-fs-lock", _activePracticeSession.fullscreen);
            rerenderBank();
        },

        setPracticeLevel: function(lvl) {
            if (!_activePracticeSession) return;
            this._hidePracticeImgTools();
            _activePracticeSession.levelFilter = lvl || "ALL";
            _activePracticeSession.currentIdx = 0;
            _activePracticeSession.showSummary = false;
            _activePracticeSession.answered = {};
            _activePracticeSession.results = {};
            _activePracticeSession.bahasOpen = {};
            rerenderBank();
        },

        _getVisiblePracticeQuestions: function() {
            if (!_activePracticeSession) return [];
            var lf = _activePracticeSession.levelFilter;
            return _activePracticeSession.allQuestions.filter(function(q) {
                return lf === "ALL" || q.level === lf;
            });
        },

        goPracticeSlide: function(targetIdxOrDelta, isDelta) {
            if (!_activePracticeSession) return;
            this._hidePracticeImgTools();
            var vis = this._getVisiblePracticeQuestions();
            if (vis.length === 0) return;
            var nextIdx = isDelta ? (_activePracticeSession.currentIdx + targetIdxOrDelta) : targetIdxOrDelta;
            if (nextIdx < 0) nextIdx = 0;
            if (nextIdx >= vis.length) {
                if (!_activePracticeSession.editMode && isDelta) {
                    _activePracticeSession.showSummary = true;
                    rerenderBank();
                    return;
                }
                nextIdx = vis.length - 1;
            }
            _activePracticeSession.showSummary = false;
            _activePracticeSession.currentIdx = nextIdx;
            rerenderBank();
        },

        openPracticeSummary: function() {
            if (!_activePracticeSession) return;
            this._hidePracticeImgTools();
            _activePracticeSession.editMode = false;
            _activePracticeSession.showSummary = true;
            rerenderBank();
        },

        onPracticeTouchStart: function(e) {
            if (!e || !e.touches || e.touches.length !== 1) return;
            this._swipeStartX = e.touches[0].clientX;
            this._swipeStartY = e.touches[0].clientY;
        },

        onPracticeTouchEnd: function(e) {
            if (!_activePracticeSession || _activePracticeSession.showSummary) return;
            if (!e || !e.changedTouches || e.changedTouches.length !== 1) return;
            var activeEl = document.activeElement;
            if (activeEl && (activeEl.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/i.test(activeEl.tagName))) return;

            var dx = e.changedTouches[0].clientX - (this._swipeStartX || 0);
            var dy = e.changedTouches[0].clientY - (this._swipeStartY || 0);
            if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.4) {
                if (dx < 0) this.goPracticeSlide(1, true);
                else this.goPracticeSlide(-1, true);
            }
        },

        printPracticeDocument: function(format) {
            if (!_activePracticeSession) return;
            var sess = _activePracticeSession;
            var list = this._getVisiblePracticeQuestions();
            var ttl = sess.title + (sess.levelFilter !== "ALL" ? (" (" + sess.levelFilter + ")") : "") + " — " + sess.mapel + " (" + sess.kelas + ")";
            if (window.tsPrinterSoal && typeof window.tsPrinterSoal.cetakDokumen === "function") {
                window.tsPrinterSoal.cetakDokumen(format, ttl, list, { kelas: sess.kelas, mapel: sess.mapel });
            }
        },

        // --- INTERAKSI MENJAWAB SOAL (OTOMATIS KELUAR PEMBAHASAN DI SLIDE AKTIF) ---
        togglePracticeBahas: function(qIdx, forceOpen) {
            if (!_activePracticeSession) return;
            var cur = Boolean(_activePracticeSession.bahasOpen[qIdx]);
            var willOpen = typeof forceOpen === "boolean" ? forceOpen : !cur;
            _activePracticeSession.bahasOpen[qIdx] = willOpen;
            var box = document.getElementById("ts-lat-bahas-" + qIdx);
            var ico = document.getElementById("ts-lat-bahas-ico-" + qIdx);
            if (box) box.style.display = willOpen ? "block" : "none";
            if (ico) ico.textContent = willOpen ? "− Tutup Pembahasan" : "+ Buka Pembahasan";
        },

        answerPracticePG: function(qIdx, pickedLabel) {
            var sess = _activePracticeSession;
            if (!sess || sess.editMode || sess.answered[qIdx]) return;
            var vis = this._getVisiblePracticeQuestions();
            var q = vis[qIdx];
            if (!q) return;

            var keyArr = (q.correct || []).map(function(k) { return String(k).toUpperCase().trim().charAt(0); });
            var pickUp = String(pickedLabel || "").toUpperCase().trim().charAt(0);
            var isOk = keyArr.indexOf(pickUp) !== -1;

            sess.answered[qIdx] = pickUp;
            sess.results[qIdx] = isOk ? "correct" : "wrong";
            sess.bahasOpen[qIdx] = true;
            rerenderBank();
        },

        checkPracticePGK: function(qIdx) {
            var sess = _activePracticeSession;
            if (!sess || sess.editMode || sess.answered[qIdx]) return;
            var vis = this._getVisiblePracticeQuestions();
            var q = vis[qIdx];
            if (!q) return;

            var chks = Array.from(document.querySelectorAll(".ts-lat-pgk-chk-" + qIdx));
            var picked = chks.filter(function(c) { return c.checked; }).map(function(c) { return c.value; }).sort();
            if (picked.length === 0) {
                window.tsApp.toast("Centang minimal 1 jawaban terlebih dahulu.", "error");
                return;
            }

            var keyArr = (q.correct || []).map(function(k) { return String(k).toUpperCase().trim().charAt(0); }).sort();
            var isOk = (picked.length === keyArr.length) && picked.every(function(v, i) { return v === keyArr[i]; });

            sess.answered[qIdx] = picked;
            sess.results[qIdx] = isOk ? "correct" : "wrong";
            sess.bahasOpen[qIdx] = true;
            rerenderBank();
        },

        checkPracticeText: function(qIdx) {
            var sess = _activePracticeSession;
            if (!sess || sess.editMode || sess.answered[qIdx]) return;
            var vis = this._getVisiblePracticeQuestions();
            var q = vis[qIdx];
            if (!q) return;

            var inp = document.getElementById("ts-lat-txt-" + qIdx);
            var val = inp ? inp.value.trim() : "";
            if (q.type === "IS" && !val) {
                window.tsApp.toast("Ketik jawaban isian terlebih dahulu.", "error");
                return;
            }

            if (q.type === "Essay") {
                sess.answered[qIdx] = val || "(Dibuka)";
                sess.results[qIdx] = "info";
                sess.bahasOpen[qIdx] = true;
                rerenderBank();
                return;
            }

            var keys = [];
            (q.correct || []).forEach(function(k) {
                String(k).split("|").forEach(function(part) {
                    var cl = part.trim().toLowerCase();
                    if (cl) keys.push(cl);
                });
            });
            var isOk = keys.indexOf(val.toLowerCase()) !== -1;
            sess.answered[qIdx] = val;
            sess.results[qIdx] = isOk ? "correct" : "wrong";
            sess.bahasOpen[qIdx] = true;
            rerenderBank();
        },

        // --- MODE EDIT LANGSUNG: AUTO-SIMPAN KE DB & UPLOAD GAMBAR CLOUDINARY ---
        _persistPracticeQuestion: function(q, immediate) {
            if (!q || !q._store || !q._key || typeof q._origIdx !== "number") return;
            var doWrite = function() {
                var storeObj = window.tsDB.get(q._store) || {};
                var pack = storeObj[q._key];
                if (!pack || !Array.isArray(pack.soal) || !pack.soal[q._origIdx]) return;
                pack.soal[q._origIdx] = {
                    type: q.type,
                    question: q.question,
                    options: (q.options || []).map(function(o) { return { label: o.label, text: o.text }; }),
                    correct: Array.isArray(q.correct) ? q.correct.slice() : [],
                    explanation: q.explanation || ""
                };
                pack.updatedAt = window.tsApp.getTodayISO();
                window.tsDB.set(q._store, storeObj);
                var ind = document.getElementById("ts-lat-save-ind");
                if (ind) ind.innerHTML = "✅ Tersimpan";
            };

            var indEl = document.getElementById("ts-lat-save-ind");
            if (indEl) indEl.innerHTML = "⏳ Menyimpan...";
            clearTimeout(this._practiceSaveTimer);
            if (immediate) doWrite();
            else this._practiceSaveTimer = setTimeout(doWrite, 420);
        },

        _cleanEditableHtml: function(el) {
            if (!el) return "";
            var clone = el.cloneNode(true);
            clone.querySelectorAll("img.ts-lat-img-selected").forEach(function(im) { im.classList.remove("ts-lat-img-selected"); });
            clone.querySelectorAll(".ts-lat-img-ph").forEach(function(ph) { ph.remove(); });
            return clone.innerHTML.trim();
        },

        onEditPracticeField: function(qIdx, field, optIdx, el, isImmediate) {
            var vis = this._getVisiblePracticeQuestions();
            var q = vis[qIdx];
            if (!q || !el) return;
            var htmlVal = this._cleanEditableHtml(el);
            if (field === "q") q.question = htmlVal;
            else if (field === "o" && q.options && q.options[optIdx]) q.options[optIdx].text = htmlVal;
            else if (field === "e") q.explanation = htmlVal;
            this._persistPracticeQuestion(q, Boolean(isImmediate));
        },

        onEditPracticeType: function(qIdx, newType) {
            var vis = this._getVisiblePracticeQuestions();
            var q = vis[qIdx];
            if (!q) return;
            q.type = newType;
            if ((newType === "PG" || newType === "PGK") && (!Array.isArray(q.options) || q.options.length < 2)) {
                q.options = [
                    { label: "A", text: "" },
                    { label: "B", text: "" },
                    { label: "C", text: "" },
                    { label: "D", text: "" }
                ];
                q.correct = ["A"];
            }
            this._persistPracticeQuestion(q, true);
            rerenderBank();
        },

        onEditPracticeKeyPG: function(qIdx, optLabel) {
            var vis = this._getVisiblePracticeQuestions();
            var q = vis[qIdx];
            if (!q) return;
            q.correct = [optLabel];
            this._persistPracticeQuestion(q, true);
        },

        onEditPracticeKeyPGK: function(qIdx, optLabel, isChecked) {
            var vis = this._getVisiblePracticeQuestions();
            var q = vis[qIdx];
            if (!q) return;
            var arr = Array.isArray(q.correct) ? q.correct.slice() : [];
            if (isChecked && arr.indexOf(optLabel) === -1) arr.push(optLabel);
            if (!isChecked) arr = arr.filter(function(x) { return x !== optLabel; });
            q.correct = arr.sort();
            this._persistPracticeQuestion(q, true);
        },

        onEditPracticeKeyText: function(qIdx, rawVal) {
            var vis = this._getVisiblePracticeQuestions();
            var q = vis[qIdx];
            if (!q) return;
            var cleaned = String(rawVal || "").trim();
            q.correct = q.type === "IS"
                ? cleaned.split("|").map(function(s) { return s.trim(); }).filter(Boolean)
                : (cleaned ? [cleaned] : []);
            this._persistPracticeQuestion(q, false);
        },

        addPracticeOption: function(qIdx) {
            var vis = this._getVisiblePracticeQuestions();
            var q = vis[qIdx];
            if (!q) return;
            if (!Array.isArray(q.options)) q.options = [];
            if (q.options.length >= 6) return window.tsApp.toast("Maksimal 6 opsi (A–F).", "error");
            var nextLabel = String.fromCharCode(65 + q.options.length);
            q.options.push({ label: nextLabel, text: "" });
            this._persistPracticeQuestion(q, true);
            rerenderBank();
        },

        removePracticeOption: function(qIdx, optIdx) {
            var vis = this._getVisiblePracticeQuestions();
            var q = vis[qIdx];
            if (!q || !Array.isArray(q.options) || q.options.length <= 2) return;
            q.options.splice(optIdx, 1);
            q.options.forEach(function(o, i) { o.label = String.fromCharCode(65 + i); });
            var validLabels = q.options.map(function(o) { return o.label; });
            q.correct = (q.correct || []).filter(function(c) { return validLabels.indexOf(c) !== -1; });
            if (q.correct.length === 0) q.correct = ["A"];
            this._persistPracticeQuestion(q, true);
            rerenderBank();
        },

        addPracticeQuestion: function() {
            var sess = _activePracticeSession;
            if (!sess) return;
            var vis = this._getVisiblePracticeQuestions();
            var curQ = vis[sess.currentIdx] || sess.allQuestions[sess.allQuestions.length - 1];
            var targetStore = (curQ && curQ._store) ? curQ._store : sess.defaultStore;
            var targetKey = (curQ && curQ._key) ? curQ._key : sess.defaultKey;
            var storeObj = window.tsDB.get(targetStore) || {};
            var pack = storeObj[targetKey];
            if (!pack) return window.tsApp.toast("Paket soal tidak ditemukan.", "error");
            if (!Array.isArray(pack.soal)) pack.soal = [];

            var newRaw = {
                type: "PG",
                question: "Ketik pertanyaan baru di sini...",
                options: [
                    { label: "A", text: "Opsi A" },
                    { label: "B", text: "Opsi B" },
                    { label: "C", text: "Opsi C" },
                    { label: "D", text: "Opsi D" }
                ],
                correct: ["A"],
                explanation: "Ketik pembahasan di sini..."
            };
            var newOrigIdx = pack.soal.length;
            pack.soal.push(newRaw);
            pack.updatedAt = window.tsApp.getTodayISO();
            window.tsDB.set(targetStore, storeObj);

            var newItem = Object.assign({}, newRaw, {
                level: (curQ && curQ.level) ? curQ.level : (pack.kesulitan || "LOTS"),
                topik: (curQ && curQ.topik) ? curQ.topik : (pack.topik || "Umum"),
                _store: targetStore,
                _key: targetKey,
                _origIdx: newOrigIdx
            });
            sess.allQuestions.push(newItem);
            var nextVis = this._getVisiblePracticeQuestions();
            sess.currentIdx = Math.max(0, nextVis.length - 1);
            window.tsApp.toast("✅ Soal baru ditambahkan!", "success");
            rerenderBank();
        },

        deletePracticeQuestion: function(qIdx) {
            var sess = _activePracticeSession;
            if (!sess) return;
            var vis = this._getVisiblePracticeQuestions();
            var q = vis[qIdx];
            if (!q) return;
            var self = this;

            window.tsApp.dialog("confirm", "🗑️ Hapus Soal Nomor " + (qIdx + 1) + "?", "Soal ini akan dihapus permanen dari Bank Soal.", "", function(ok) {
                if (!ok) return;
                var storeObj = window.tsDB.get(q._store) || {};
                var pack = storeObj[q._key];
                if (pack && Array.isArray(pack.soal) && typeof q._origIdx === "number") {
                    pack.soal.splice(q._origIdx, 1);
                    pack.updatedAt = window.tsApp.getTodayISO();
                    window.tsDB.set(q._store, storeObj);
                }

                // Geser indeks _origIdx untuk soal lain di paket yang sama
                sess.allQuestions.forEach(function(item) {
                    if (item._store === q._store && item._key === q._key && item._origIdx > q._origIdx) {
                        item._origIdx -= 1;
                    }
                });
                var allPos = sess.allQuestions.indexOf(q);
                if (allPos !== -1) sess.allQuestions.splice(allPos, 1);

                sess.answered = {};
                sess.results = {};
                sess.bahasOpen = {};
                var rem = self._getVisiblePracticeQuestions();
                if (rem.length === 0) {
                    self.closePractice();
                    window.tsApp.toast("Semua soal di paket ini telah dihapus.", "");
                    return;
                }
                if (sess.currentIdx >= rem.length) sess.currentIdx = rem.length - 1;
                window.tsApp.toast("Soal dihapus.", "");
                rerenderBank();
            });
        },

        _uploadPracticeImageToCloud: async function(fileBlob) {
            var isGif = (fileBlob.type === "image/gif") || (fileBlob.name && /\.gif$/i.test(fileBlob.name));
            var isPng = (fileBlob.type === "image/png") || (fileBlob.name && /\.png$/i.test(fileBlob.name));

            var processed = await new Promise(function(resolve, reject) {
                var reader = new FileReader();
                reader.onload = function(ev) {
                    if (isGif) {
                        return resolve({ blob: fileBlob, dataUrl: ev.target.result, ext: "gif" });
                    }
                    var im = new Image();
                    im.onload = function() {
                        var w = im.width || 1, h = im.height || 1, maxDim = 1000;
                        if (w > maxDim || h > maxDim) {
                            var r = Math.min(maxDim / w, maxDim / h);
                            w = Math.max(1, Math.round(w * r));
                            h = Math.max(1, Math.round(h * r));
                        }
                        var cvs = document.createElement("canvas");
                        cvs.width = w; cvs.height = h;
                        var ctx = cvs.getContext("2d");
                        if (!isPng) {
                            ctx.fillStyle = "#ffffff";
                            ctx.fillRect(0, 0, w, h);
                        }
                        ctx.drawImage(im, 0, 0, w, h);
                        var mime = isPng ? "image/png" : "image/jpeg";
                        var fallbackUrl = cvs.toDataURL(mime, 0.80);
                        if (cvs.toBlob) {
                            cvs.toBlob(function(b) {
                                resolve({ blob: b || fileBlob, dataUrl: fallbackUrl, ext: isPng ? "png" : "jpg" });
                            }, mime, 0.82);
                        } else {
                            resolve({ blob: fileBlob, dataUrl: fallbackUrl, ext: isPng ? "png" : "jpg" });
                        }
                    };
                    im.onerror = function() { reject(new Error("File gambar tidak valid.")); };
                    im.src = ev.target.result;
                };
                reader.onerror = function() { reject(new Error("Gagal membaca file gambar.")); };
                reader.readAsDataURL(fileBlob);
            });

            if (navigator.onLine === false) return { url: processed.dataUrl, via: "offline" };

            var cfg = (window.tsDB && window.tsDB.get("config")) || {};
            var cl = cfg.cloudinary || {};
            var cloudName = cl.cloudName || "gftacjon";
            var uploadPreset = cl.uploadPreset || "trika_preset";

            try {
                var fd = new FormData();
                fd.append("file", processed.blob, "soal_trika_" + Date.now() + "." + processed.ext);
                fd.append("upload_preset", uploadPreset);
                var res = await fetch("https://api.cloudinary.com/v1_1/" + cloudName + "/image/upload", { method: "POST", body: fd });
                var json = await res.json().catch(function() { return {}; });
                if (res.ok && json && json.secure_url) {
                    return { url: json.secure_url, via: "cloudinary" };
                }
            } catch (e) {}

            return { url: processed.dataUrl, via: "fallback" };
        },

        insertImageIntoPracticeField: async function(targetEl, fileBlob, rangeOpt) {
            if (!targetEl || !fileBlob) return;
            var ph = document.createElement("span");
            ph.className = "ts-lat-img-ph";
            ph.setAttribute("contenteditable", "false");
            ph.style.cssText = "display:inline-block; padding:3px 9px; margin:4px 0; background:#E0F2FE; color:#0369A1; border:1px dashed #38BDF8; border-radius:6px; font-size:11px; font-weight:700;";
            ph.textContent = "⏳ Mengunggah gambar...";

            if (rangeOpt && targetEl.contains(rangeOpt.commonAncestorContainer)) {
                try {
                    rangeOpt.deleteContents();
                    rangeOpt.insertNode(ph);
                } catch (e) { targetEl.appendChild(ph); }
            } else {
                targetEl.appendChild(ph);
            }

            try {
                var up = await this._uploadPracticeImageToCloud(fileBlob);
                var img = document.createElement("img");
                img.src = up.url;
                img.alt = "Gambar Soal";
                img.style.cssText = "max-width:100%; width:320px; height:auto; display:block; margin:6px 0; border-radius:8px;";
                if (ph.parentNode) ph.parentNode.replaceChild(img, ph);
                else targetEl.appendChild(img);

                var qIdx = parseInt(targetEl.getAttribute("data-qidx"), 10);
                var field = targetEl.getAttribute("data-field");
                var optRaw = targetEl.getAttribute("data-oidx");
                var optIdx = (optRaw !== null && optRaw !== "") ? parseInt(optRaw, 10) : null;
                this.onEditPracticeField(qIdx, field, optIdx, targetEl, true);
                window.tsApp.toast(up.via === "cloudinary" ? "☁️ Gambar tersimpan di Cloudinary & soal diperbarui!" : "✅ Gambar disisipkan ke soal!", "success");
            } catch (err) {
                if (ph.parentNode) ph.remove();
                window.tsApp.toast("❌ Gagal menyisipkan gambar: " + (err ? err.message : "Error"), "error");
            }
        },

        pickImageForPracticeField: function(qIdx, field, optIdx) {
            var inp = document.getElementById("ts-lat-img-file-inp");
            if (!inp) {
                inp = document.createElement("input");
                inp.type = "file";
                inp.id = "ts-lat-img-file-inp";
                inp.accept = "image/*";
                inp.style.display = "none";
                document.body.appendChild(inp);
            }
            var self = this;
            inp.onchange = function() {
                var f = this.files && this.files[0];
                this.value = "";
                if (!f) return;
                var sel = '.ts-lat-editable[data-qidx="' + qIdx + '"][data-field="' + field + '"]';
                if (field === "o" && typeof optIdx === "number") sel += '[data-oidx="' + optIdx + '"]';
                var el = document.querySelector(sel);
                if (el) self.insertImageIntoPracticeField(el, f, null);
            };
            inp.click();
        },

        _showPracticeImgTools: function(imgEl) {
            this._hidePracticeImgTools();
            if (!imgEl) return;
            this._selectedPracticeImg = imgEl;
            imgEl.classList.add("ts-lat-img-selected");

            var bar = document.getElementById("ts-lat-img-mini-bar");
            if (!bar) {
                bar = document.createElement("div");
                bar.id = "ts-lat-img-mini-bar";
                bar.style.cssText = "position:fixed; z-index:100005; background:#0F172A; color:#fff; padding:5px 8px; border-radius:999px; display:flex; align-items:center; gap:5px; box-shadow:0 8px 20px rgba(0,0,0,0.35); border:1px solid #38BDF8;";
                bar.innerHTML =
                    '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" style="background:#1E293B; color:#fff; border-color:#475569;" onclick="window.tsBankSoal._resizeSelectedPracticeImg(-50)">➖</button>' +
                    '<span id="ts-lat-img-w-lbl" style="font-size:11px; font-weight:800; color:#FDE047; padding:0 4px;"></span>' +
                    '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" style="background:#1E293B; color:#fff; border-color:#475569;" onclick="window.tsBankSoal._resizeSelectedPracticeImg(50)">➕</button>' +
                    '<button type="button" class="ts-btn ts-btn-danger ts-btn-xs" onclick="window.tsBankSoal._deleteSelectedPracticeImg()">🗑️ Hapus</button>';
                document.body.appendChild(bar);
            }
            var rect = imgEl.getBoundingClientRect();
            bar.style.display = "flex";
            bar.style.top = Math.max(8, rect.top - 40) + "px";
            bar.style.left = Math.max(8, Math.min(window.innerWidth - 220, rect.left)) + "px";
            var lbl = document.getElementById("ts-lat-img-w-lbl");
            if (lbl) lbl.textContent = Math.round(imgEl.offsetWidth || 280) + "px";
        },

        _hidePracticeImgTools: function() {
            if (this._selectedPracticeImg) {
                this._selectedPracticeImg.classList.remove("ts-lat-img-selected");
                this._selectedPracticeImg = null;
            }
            var bar = document.getElementById("ts-lat-img-mini-bar");
            if (bar) bar.style.display = "none";
        },

        _resizeSelectedPracticeImg: function(delta) {
            var img = this._selectedPracticeImg;
            if (!img || !document.body.contains(img)) return;
            var host = img.closest(".ts-lat-editable");
            var maxW = host ? Math.max(120, host.clientWidth - 10) : 680;
            var nextW = Math.max(60, Math.min(maxW, (img.offsetWidth || 280) + delta));
            img.style.width = nextW + "px";
            img.style.height = "auto";
            this._showPracticeImgTools(img);
            if (host) {
                var qIdx = parseInt(host.getAttribute("data-qidx"), 10);
                var field = host.getAttribute("data-field");
                var optRaw = host.getAttribute("data-oidx");
                this.onEditPracticeField(qIdx, field, (optRaw !== null && optRaw !== "") ? parseInt(optRaw, 10) : null, host, true);
            }
        },

        _deleteSelectedPracticeImg: function() {
            var img = this._selectedPracticeImg;
            if (!img) return;
            var host = img.closest(".ts-lat-editable");
            img.remove();
            this._hidePracticeImgTools();
            if (host) {
                var qIdx = parseInt(host.getAttribute("data-qidx"), 10);
                var field = host.getAttribute("data-field");
                var optRaw = host.getAttribute("data-oidx");
                this.onEditPracticeField(qIdx, field, (optRaw !== null && optRaw !== "") ? parseInt(optRaw, 10) : null, host, true);
            }
        }
    };

    // Event Global: Paste Gambar (Ctrl+V) di Mode Edit + Panah Kiri/Kanan Geser Slide + Klik Gambar untuk Resize/Hapus
    if (!window._tsPracticeListenersBound) {
        window._tsPracticeListenersBound = true;

        document.addEventListener("paste", function(e) {
            var clip = e.clipboardData || window.clipboardData;
            if (!clip || !clip.items) return;

            var imgBlob = null;
            for (var i = 0; i < clip.items.length; i++) {
                var item = clip.items[i];
                if (item && item.kind === "file" && item.type && item.type.indexOf("image/") === 0) {
                    imgBlob = item.getAsFile();
                    break;
                }
            }
            if (!imgBlob) return;

            // A. Paste gambar langsung di Textarea Pembuatan Bank Soal / Pre-Post / Kuis Massal
            var rawTa = e.target && e.target.tagName === "TEXTAREA" ? e.target : null;
            if (rawTa && ["f-bs-raw", "f-pp-raw", "rb-bulk-raw", "rb-qf-q", "rbl-ed-raw"].indexOf(rawTa.id) !== -1) {
                e.preventDefault();
                e.stopPropagation();
                window.tsBankSoal.insertImageIntoRawTextarea(rawTa.id, imgBlob);
                return;
            }

            // B. Paste gambar di Mode Edit Visual Slide Soal
            if (!_activePracticeSession || !_activePracticeSession.editMode) return;
            var targetEd = (e.target && e.target.closest) ? e.target.closest(".ts-lat-editable") : null;
            if (!targetEd) return;
            e.preventDefault();
            e.stopPropagation();
            var sel = window.getSelection();
            var rng = (sel && sel.rangeCount > 0) ? sel.getRangeAt(0).cloneRange() : null;
            window.tsBankSoal.insertImageIntoPracticeField(targetEd, imgBlob, rng);
        }, true);

        document.addEventListener("keydown", function(e) {
            if (!_activePracticeSession) return;
            if (e.key === "Escape" && _activePracticeSession.fullscreen) {
                window.tsBankSoal.togglePracticeFullscreen(false);
                return;
            }
            var activeEl = document.activeElement;
            if (activeEl && (activeEl.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/i.test(activeEl.tagName))) return;
            if (_activePracticeSession.showSummary) return;

            if (e.key === "ArrowRight") {
                e.preventDefault();
                window.tsBankSoal.goPracticeSlide(1, true);
            } else if (e.key === "ArrowLeft") {
                e.preventDefault();
                window.tsBankSoal.goPracticeSlide(-1, true);
            }
        });

        document.addEventListener("click", function(e) {
            if (!_activePracticeSession || !_activePracticeSession.editMode) {
                if (window.tsBankSoal && window.tsBankSoal._selectedPracticeImg) window.tsBankSoal._hidePracticeImgTools();
                return;
            }
            if (e.target && e.target.tagName === "IMG" && e.target.closest(".ts-lat-editable")) {
                e.stopPropagation();
                window.tsBankSoal._showPracticeImgTools(e.target);
            } else if (!e.target.closest("#ts-lat-img-mini-bar")) {
                window.tsBankSoal._hidePracticeImgTools();
            }
        });
    }

    function ensurePracticeStyles() {
        var old = document.getElementById("ts-latihan-inline-css");
        if (old) old.remove();
        var st = document.createElement("style");
        st.id = "ts-latihan-inline-css";
        st.textContent =
            "body.ts-lat-fs-lock { overflow:hidden !important; }" +
            ".ts-lat-stage { background:#0F172A; color:#F8FAFC; border-radius:16px; padding:16px 18px 18px; display:flex; flex-direction:column; gap:14px; box-shadow:0 12px 32px rgba(15,23,42,0.28); }" +
            ".ts-lat-stage.is-fullscreen { position:fixed; inset:0; z-index:9600; border-radius:0; overflow-y:auto; padding:16px 24px 24px; }" +
            ".ts-lat-topbar { display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; padding-bottom:12px; border-bottom:1px solid rgba(148,163,184,0.22); }" +
            ".ts-lat-top-left { display:flex; align-items:center; gap:8px; flex-wrap:wrap; }" +
            ".ts-lat-top-title { font-family:var(--ts-font-display); font-size:17px; font-weight:700; color:#FFFFFF; }" +
            ".ts-lat-top-pill { background:#FDE047; color:#3E2411; font-size:11px; font-weight:800; padding:3px 10px; border-radius:999px; }" +
            ".ts-lat-top-actions { display:flex; align-items:center; gap:6px; flex-wrap:wrap; }" +
            ".ts-lat-mode-switch { display:inline-flex; background:#1E293B; border:1px solid rgba(148,163,184,0.3); border-radius:999px; padding:3px; gap:3px; }" +
            ".ts-lat-mode-btn { border:none; background:transparent; color:#CBD5E1; font-size:11.5px; font-weight:800; padding:5px 12px; border-radius:999px; cursor:pointer; transition:0.15s; }" +
            ".ts-lat-mode-btn.active { background:#F58A1F; color:#FFFFFF; }" +
            ".ts-lat-mode-btn.active-edit { background:#0284C7; color:#FFFFFF; }" +
            ".ts-lat-dark-btn { border:1px solid rgba(148,163,184,0.35); background:#1E293B; color:#F8FAFC; font-size:11.5px; font-weight:700; padding:6px 12px; border-radius:999px; cursor:pointer; transition:0.15s; }" +
            ".ts-lat-dark-btn:hover { border-color:#38BDF8; background:#334155; }" +
            ".ts-lat-dark-btn.is-exit { background:#DC2626; border-color:#EF4444; color:#FFFFFF; }" +
            ".ts-lat-dark-btn.is-exit:hover { background:#B91C1C; }" +
            ".ts-lat-nav-strip { display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; }" +
            ".ts-lat-nav-pills { display:flex; gap:6px; flex-wrap:wrap; }" +
            ".ts-lat-nav-btn { min-width:34px; height:34px; padding:0 8px; border-radius:10px; border:1.5px solid #334155; background:#1E293B; color:#CBD5E1; font-weight:800; font-size:12.5px; cursor:pointer; transition:0.14s; }" +
            ".ts-lat-nav-btn:hover { border-color:#38BDF8; color:#FFFFFF; }" +
            ".ts-lat-nav-btn.is-current { background:#38BDF8; border-color:#7DD3FC; color:#0B3954; box-shadow:0 0 0 3px rgba(56,189,248,0.28); }" +
            ".ts-lat-nav-btn.is-correct { background:#16A34A; border-color:#4ADE80; color:#FFFFFF; }" +
            ".ts-lat-nav-btn.is-wrong { background:#DC2626; border-color:#F87171; color:#FFFFFF; }" +
            ".ts-lat-nav-btn.is-info { background:#8E44AD; border-color:#C084FC; color:#FFFFFF; }" +
            ".ts-lat-slide-card { background:#FFFFFF; color:#0F172A; border-radius:16px; padding:22px 24px; box-shadow:0 10px 28px rgba(0,0,0,0.25); min-height:360px; display:flex; flex-direction:column; gap:14px; animation:tsLatSlideIn 0.18s ease; }" +
            "@keyframes tsLatSlideIn { from { opacity:0.65; transform:translateY(4px); } to { opacity:1; transform:translateY(0); } }" +
            ".ts-lat-card-head { display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; }" +
            ".ts-lat-qtext { font-size:18px; font-weight:700; color:#0F172A; line-height:1.55; }" +
            ".ts-lat-qtext img, .ts-lat-opt-text img, .ts-lat-bahas-body img { max-width:100%; height:auto; border-radius:8px; margin:6px 0; }" +
            ".ts-lat-opts { display:flex; flex-direction:column; gap:9px; }" +
            ".ts-lat-opt-btn { width:100%; display:flex; align-items:center; gap:12px; text-align:left; background:#FFFFFF; border:1.5px solid #CBD5E1; border-radius:12px; padding:12px 15px; font-family:var(--ts-font-body); font-size:15px; color:#1E293B; cursor:pointer; transition:all 0.14s ease; }" +
            ".ts-lat-opt-btn:hover:not(:disabled) { border-color:#38BDF8; background:#F0F9FF; }" +
            ".ts-lat-opt-btn:disabled { cursor:not-allowed; }" +
            ".ts-lat-opt-badge { width:28px; height:28px; border-radius:8px; background:#F1F5F9; border:1px solid #CBD5E1; color:#334155; font-size:12.5px; font-weight:800; display:inline-flex; align-items:center; justify-content:center; flex-shrink:0; }" +
            ".ts-lat-opt-text { flex:1; min-width:0; line-height:1.45; }" +
            ".ts-lat-opt-btn.is-correct { background:#DCFCE7 !important; border-color:#16A34A !important; color:#14532D !important; font-weight:800; }" +
            ".ts-lat-opt-btn.is-correct .ts-lat-opt-badge { background:#16A34A; border-color:#16A34A; color:#FFFFFF; }" +
            ".ts-lat-opt-btn.is-wrong { background:#FEE2E2 !important; border-color:#DC2626 !important; color:#7F1D1D !important; font-weight:800; }" +
            ".ts-lat-opt-btn.is-wrong .ts-lat-opt-badge { background:#DC2626; border-color:#DC2626; color:#FFFFFF; }" +
            ".ts-lat-opt-btn.is-dim { opacity:0.58; }" +
            ".ts-lat-feedback { padding:10px 14px; border-radius:10px; font-size:13.5px; }" +
            ".ts-lat-feedback.is-correct { background:#DCFCE7; color:#166534; border:1px solid #86EFAC; }" +
            ".ts-lat-feedback.is-wrong { background:#FEE2E2; color:#991B1B; border:1px solid #FCA5A5; }" +
            ".ts-lat-feedback.is-info { background:#EEF2FF; color:#1E3A8A; border:1px solid #C7D4FE; }" +
            ".ts-lat-bahas-box { padding:14px 16px; background:#FFFDF5; border:1px solid #FDE68A; border-left:4px solid #8E44AD; border-radius:10px; font-size:14px; color:#1E293B; line-height:1.55; }" +
            ".ts-lat-bottom-nav { display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; margin-top:auto; }" +
            ".ts-lat-step-btn { border:none; border-radius:12px; padding:10px 18px; font-size:13.5px; font-weight:800; cursor:pointer; display:inline-flex; align-items:center; gap:6px; transition:0.15s; }" +
            ".ts-lat-step-btn.prev { background:#1E293B; color:#E2E8F0; border:1px solid #334155; }" +
            ".ts-lat-step-btn.prev:hover:not(:disabled) { background:#334155; }" +
            ".ts-lat-step-btn.next { background:#38BDF8; color:#0B3954; }" +
            ".ts-lat-step-btn.next:hover { background:#0EA5E9; color:#FFFFFF; }" +
            ".ts-lat-step-btn.finish { background:#16A34A; color:#FFFFFF; }" +
            ".ts-lat-step-btn:disabled { opacity:0.4; cursor:not-allowed; }" +
            ".ts-lat-editable { min-height:38px; padding:10px 12px; border:1.5px dashed #94A3B8; border-radius:10px; background:#F8FAFC; color:#0F172A; outline:none; line-height:1.5; font-size:14.5px; }" +
            ".ts-lat-editable:focus { border-color:#0284C7; background:#FFFFFF; box-shadow:0 0 0 3px rgba(2,132,199,0.14); }" +
            ".ts-lat-editable img { cursor:pointer; max-width:100%; height:auto; border-radius:8px; }" +
            "img.ts-lat-img-selected { outline:3px solid #0284C7 !important; box-shadow:0 4px 14px rgba(2,132,199,0.35); }" +
            ".ts-lat-edit-opt-row { display:flex; align-items:flex-start; gap:8px; }" +
            ".ts-lat-summary-grid { display:grid; grid-template-columns:repeat(3, minmax(0,1fr)); gap:10px; margin:12px 0; }" +
            ".ts-lat-sum-box { background:rgba(255,255,255,0.1); border:1px solid rgba(255,255,255,0.2); border-radius:12px; padding:14px; text-align:center; }" +
            "@media (max-width:680px) { .ts-lat-slide-card { padding:15px 14px; } .ts-lat-qtext { font-size:15.5px; } .ts-lat-summary-grid { grid-template-columns:1fr; } }";
        document.head.appendChild(st);
    }

    function renderPracticeModeView(container) {
        ensurePracticeStyles();
        var esc = window.tsApp.escapeHtml;
        var sess = _activePracticeSession;
        var vis = window.tsBankSoal._getVisiblePracticeQuestions();
        if (sess.currentIdx >= vis.length) sess.currentIdx = Math.max(0, vis.length - 1);

        var total = vis.length;
        var ansCnt = Object.keys(sess.answered).length;
        var okCnt = Object.keys(sess.results).filter(function(k) { return sess.results[k] === "correct"; }).length;

        var lvlCounts = { LOTS: 0, MOTS: 0, HOTS: 0 };
        sess.allQuestions.forEach(function(q) { if (lvlCounts[q.level] !== undefined) lvlCounts[q.level]++; });
        var hasMultiLevels = !sess.prePostId && (["LOTS", "MOTS", "HOTS"].filter(function(l) { return lvlCounts[l] > 0; }).length > 1);

        var levelPillsHtml = hasMultiLevels
            ? '<div style="display:flex; gap:5px; flex-wrap:wrap;">' +
                '<button type="button" class="ts-lat-dark-btn" style="padding:3px 9px; font-size:10.5px;' + (sess.levelFilter === "ALL" ? ' background:#F58A1F; border-color:#F58A1F;' : '') + '" onclick="window.tsBankSoal.setPracticeLevel(\'ALL\')">Semua (' + sess.allQuestions.length + ')</button>' +
                ["LOTS", "MOTS", "HOTS"].map(function(l) {
                    if (lvlCounts[l] <= 0) return "";
                    return '<button type="button" class="ts-lat-dark-btn" style="padding:3px 9px; font-size:10.5px;' + (sess.levelFilter === l ? ' background:#F58A1F; border-color:#F58A1F;' : '') + '" onclick="window.tsBankSoal.setPracticeLevel(\'' + l + '\')">' + l + ' (' + lvlCounts[l] + ')</button>';
                }).join("") +
              '</div>'
            : "";

        var topBarHtml =
            '<div class="ts-lat-topbar">' +
                '<div class="ts-lat-top-left">' +
                    '<span class="ts-lat-top-title">🧩 ' + esc(sess.title) + '</span>' +
                    '<span class="ts-lat-top-pill">' + esc(sess.kelas || "Umum") + ' • ' + esc(sess.mapel || "-") + '</span>' +
                    levelPillsHtml +
                '</div>' +
                '<div class="ts-lat-top-actions">' +
                    '<div class="ts-lat-mode-switch">' +
                        '<button type="button" class="ts-lat-mode-btn' + (!sess.editMode ? " active" : "") + '" onclick="window.tsBankSoal.togglePracticeEditMode(false)">▶️ Latihan</button>' +
                        '<button type="button" class="ts-lat-mode-btn' + (sess.editMode ? " active-edit" : "") + '" onclick="window.tsBankSoal.togglePracticeEditMode(true)">✏️ Mode Edit</button>' +
                    '</div>' +
                    '<button type="button" class="ts-lat-dark-btn" onclick="window.tsBankSoal.printPracticeDocument(\'pdf\')">🖨️ PDF</button>' +
                    '<button type="button" class="ts-lat-dark-btn" onclick="window.tsBankSoal.printPracticeDocument(\'word\')">📄 Word</button>' +
                    '<button type="button" class="ts-lat-dark-btn" onclick="window.tsBankSoal.togglePracticeFullscreen()">' + (sess.fullscreen ? "🗗 Perkecil" : "⛶ Layar Penuh") + '</button>' +
                    '<button type="button" class="ts-lat-dark-btn is-exit" onclick="window.tsBankSoal.closePractice()">✕ Keluar</button>' +
                '</div>' +
            '</div>';

        // === LAYAR RINGKASAN HASIL & PEMBAHASAN ===
        if (sess.showSummary) {
            var score = total > 0 ? Math.round((okCnt / total) * 100) : 0;
            var reviewCards = vis.map(function(q, idx) {
                var userAns = sess.answered[idx];
                var res = sess.results[idx];
                var ansDisp = Array.isArray(userAns) ? userAns.join(", ") : (userAns || "(Belum dijawab)");
                var sep = (q.type === "IS" || q.type === "Essay") ? " | " : ", ";
                var keyStr = (q.correct && q.correct.length > 0) ? q.correct.join(sep) : "-";
                var statusPill = res === "correct"
                    ? '<span class="ts-badge ts-badge-green">✅ Benar</span>'
                    : (res === "wrong" ? '<span class="ts-badge ts-badge-red">❌ Perlu Pendalaman</span>' : '<span class="ts-badge ts-badge-orange">⬜ Belum Dijawab</span>');

                return '<div style="background:#FFFFFF; color:#0F172A; border-radius:12px; padding:14px 16px; margin-bottom:10px; border-left:4px solid ' + (res === "correct" ? "#16A34A" : (res === "wrong" ? "#DC2626" : "#F59E0B")) + ';">' +
                    '<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:6px;">' +
                        '<strong style="font-size:13.5px; color:#0B3954;">Soal #' + (idx + 1) + ' (' + esc(q.type) + ')</strong>' +
                        statusPill +
                    '</div>' +
                    '<div style="font-size:14px; font-weight:600; margin-bottom:6px;">' + q.question + '</div>' +
                    '<div style="font-size:12.5px; color:#475569; margin-bottom:6px;">Jawaban Anda: <b>' + esc(ansDisp) + '</b> &nbsp;|&nbsp; Kunci: <b style="color:#15803D;">' + esc(keyStr) + '</b></div>' +
                    '<div style="background:#FFFBEB; border:1px solid #FDE68A; border-radius:8px; padding:8px 10px; font-size:12.5px;">💡 <b>Pembahasan:</b> ' + (q.explanation || "Tidak ada pembahasan.") + '</div>' +
                '</div>';
            }).join("");

            container.innerHTML =
                '<div class="ts-lat-stage' + (sess.fullscreen ? " is-fullscreen" : "") + '">' +
                    topBarHtml +
                    '<div style="background:linear-gradient(135deg, #0369A1, #0284C7); border-radius:14px; padding:20px; text-align:center;">' +
                        '<h3 style="margin:0 0 4px; color:#FFFFFF; font-size:20px;">📘 Latihan Selesai — Pelajari Pembahasannya</h3>' +
                        '<div style="font-size:13px; color:#E0F2FE;">Anda menjawab benar ' + okCnt + ' dari ' + total + ' soal.</div>' +
                        '<div class="ts-lat-summary-grid">' +
                            '<div class="ts-lat-sum-box"><div style="font-size:26px; font-weight:900; color:#FDE047;">' + score + '</div><div style="font-size:11.5px; color:#E0F2FE;">Skor Latihan</div></div>' +
                            '<div class="ts-lat-sum-box"><div style="font-size:26px; font-weight:900; color:#FFFFFF;">' + okCnt + ' / ' + total + '</div><div style="font-size:11.5px; color:#E0F2FE;">Jawaban Benar</div></div>' +
                            '<div class="ts-lat-sum-box"><div style="font-size:26px; font-weight:900; color:#A7F3D0;">' + ansCnt + ' / ' + total + '</div><div style="font-size:11.5px; color:#E0F2FE;">Soal Terjawab</div></div>' +
                        '</div>' +
                        '<div style="display:flex; justify-content:center; gap:8px; flex-wrap:wrap; margin-top:8px;">' +
                            '<button type="button" class="ts-btn ts-btn-gold ts-btn-sm" onclick="window.tsBankSoal.resetPractice()">🔄 Ulangi Latihan</button>' +
                            '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsBankSoal.goPracticeSlide(0, false)">◀ Kembali ke Slide</button>' +
                            '<button type="button" class="ts-btn ts-btn-success ts-btn-sm" onclick="window.tsBankSoal.closePractice()">✓ Kembali ke Bank Soal</button>' +
                        '</div>' +
                    '</div>' +
                    '<div>' + reviewCards + '</div>' +
                '</div>';
            return;
        }

        // === BAR NOMOR SLIDE (1, 2, 3...) ===
        var navPillsHtml = vis.map(function(_, i) {
            var res = sess.results[i];
            var cls = "ts-lat-nav-btn" + (i === sess.currentIdx ? " is-current" : "") + (!sess.editMode && res ? (" is-" + res) : "");
            return '<button type="button" class="' + cls + '" onclick="window.tsBankSoal.goPracticeSlide(' + i + ', false)">' + (i + 1) + '</button>';
        }).join("");

        var idx = sess.currentIdx;
        var q = vis[idx];
        var slideInnerHtml = "";

        if (q && sess.editMode) {
            // === MODE EDIT LANGSUNG (1 SLIDE: EDIT SOAL, OPSI, KUNCI, PEMBAHASAN, & GAMBAR) ===
            var isChoice = (q.type === "PG" || q.type === "PGK");
            var optsEditHtml = "";

            if (isChoice) {
                var corrList = Array.isArray(q.correct) ? q.correct : [];
                optsEditHtml =
                    '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">' +
                        '<span style="font-size:12px; font-weight:800; color:#0B3954;">Opsi Jawaban (' + (q.type === "PGK" ? "Centang semua jawaban benar" : "Pilih 1 kunci jawaban benar") + ')</span>' +
                        '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsBankSoal.addPracticeOption(' + idx + ')">➕ Tambah Opsi</button>' +
                    '</div>' +
                    '<div style="display:flex; flex-direction:column; gap:8px;">' +
                        (q.options || []).map(function(o, oIdx) {
                            var isK = corrList.indexOf(o.label) !== -1;
                            var keyCtrl = q.type === "PGK"
                                ? '<input type="checkbox" ' + (isK ? "checked" : "") + ' style="width:18px; height:18px; margin-top:10px; accent-color:#16A34A; cursor:pointer;" onchange="window.tsBankSoal.onEditPracticeKeyPGK(' + idx + ',\'' + esc(o.label) + '\', this.checked)" title="Tandai sebagai kunci benar">'
                                : '<input type="radio" name="ts-lat-ed-key-' + idx + '" ' + (isK ? "checked" : "") + ' style="width:18px; height:18px; margin-top:10px; accent-color:#16A34A; cursor:pointer;" onchange="window.tsBankSoal.onEditPracticeKeyPG(' + idx + ',\'' + esc(o.label) + '\')" title="Jadikan kunci jawaban">';
                            return '<div class="ts-lat-edit-opt-row">' +
                                keyCtrl +
                                '<span class="ts-lat-opt-badge" style="margin-top:6px;">' + esc(o.label) + '</span>' +
                                '<div class="ts-lat-editable" contenteditable="true" data-qidx="' + idx + '" data-field="o" data-oidx="' + oIdx + '" style="flex:1;" oninput="window.tsBankSoal.onEditPracticeField(' + idx + ',\'o\',' + oIdx + ',this,false)" onblur="window.tsBankSoal.onEditPracticeField(' + idx + ',\'o\',' + oIdx + ',this,true)">' + (o.text || "") + '</div>' +
                                '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" style="margin-top:5px;" onclick="window.tsBankSoal.pickImageForPracticeField(' + idx + ',\'o\',' + oIdx + ')" title="Sisipkan Gambar ke Opsi ' + esc(o.label) + '">🖼️</button>' +
                                (q.options.length > 2 ? '<button type="button" class="ts-btn ts-btn-danger ts-btn-xs" style="margin-top:5px;" onclick="window.tsBankSoal.removePracticeOption(' + idx + ',' + oIdx + ')" title="Hapus Opsi">✕</button>' : '') +
                            '</div>';
                        }).join("") +
                    '</div>';
            } else {
                var kJoin = Array.isArray(q.correct) ? q.correct.join(" | ") : "";
                optsEditHtml =
                    '<div>' +
                        '<label class="ts-label">🔑 Kunci Jawaban (' + (q.type === "IS" ? "Pisahkan alternatif jawaban dengan tanda |" : "Poin kunci uraian") + ')</label>' +
                        '<input type="text" class="ts-input" value="' + esc(kJoin) + '" placeholder="Contoh: Fotosintesis | fotosintesis" oninput="window.tsBankSoal.onEditPracticeKeyText(' + idx + ', this.value)">' +
                    '</div>';
            }

            slideInnerHtml =
                '<div class="ts-lat-card-head">' +
                    '<div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">' +
                        '<strong style="font-size:14px; color:#0284C7;">✏️ Edit Slide ' + (idx + 1) + ' dari ' + total + '</strong>' +
                        '<select class="ts-select" style="width:auto; padding:4px 10px; font-size:12px; font-weight:700;" onchange="window.tsBankSoal.onEditPracticeType(' + idx + ', this.value)">' +
                            '<option value="PG"' + (q.type === "PG" ? " selected" : "") + '>PG (1 Jawaban)</option>' +
                            '<option value="PGK"' + (q.type === "PGK" ? " selected" : "") + '>PGK (Multi Jawaban)</option>' +
                            '<option value="IS"' + (q.type === "IS" ? " selected" : "") + '>IS (Isian Singkat)</option>' +
                            '<option value="Essay"' + (q.type === "Essay" ? " selected" : "") + '>Essay (Uraian)</option>' +
                        '</select>' +
                        '<span id="ts-lat-save-ind" style="font-size:11.5px; font-weight:700; color:#15803D;">✅ Auto-Simpan Aktif</span>' +
                    '</div>' +
                    '<div style="display:flex; gap:6px; flex-wrap:wrap;">' +
                        '<button type="button" class="ts-btn ts-btn-primary ts-btn-xs" onclick="window.tsBankSoal.addPracticeQuestion()">➕ Tambah Slide Soal</button>' +
                        '<button type="button" class="ts-btn ts-btn-danger ts-btn-xs" onclick="window.tsBankSoal.deletePracticeQuestion(' + idx + ')">🗑️ Hapus Soal</button>' +
                    '</div>' +
                '</div>' +

                '<div style="background:#F0F9FF; border:1px dashed #38BDF8; border-radius:9px; padding:7px 11px; font-size:11.5px; color:#0369A1; font-weight:600;">' +
                    '💡 Klik langsung kotak di bawah untuk mengedit teks, klik <b>🖼️</b> atau <b>Paste (Ctrl+V)</b> untuk memasukkan gambar, dan klik gambar yang sudah masuk untuk mengatur ukuran/menghapus.' +
                '</div>' +

                '<div>' +
                    '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:5px;">' +
                        '<span style="font-size:12px; font-weight:800; color:#0B3954;">Pertanyaan Soal #' + (idx + 1) + '</span>' +
                        '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsBankSoal.pickImageForPracticeField(' + idx + ',\'q\',null)">🖼️ Sisip Gambar ke Soal</button>' +
                    '</div>' +
                    '<div class="ts-lat-editable" contenteditable="true" data-qidx="' + idx + '" data-field="q" style="min-height:68px; font-size:15.5px; font-weight:600;" oninput="window.tsBankSoal.onEditPracticeField(' + idx + ',\'q\',null,this,false)" onblur="window.tsBankSoal.onEditPracticeField(' + idx + ',\'q\',null,this,true)">' + (q.question || "") + '</div>' +
                '</div>' +

                '<div>' + optsEditHtml + '</div>' +

                '<div>' +
                    '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:5px;">' +
                        '<span style="font-size:12px; font-weight:800; color:#6B21A8;">📖 Pembahasan Soal</span>' +
                        '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsBankSoal.pickImageForPracticeField(' + idx + ',\'e\',null)">🖼️ Sisip Gambar ke Pembahasan</button>' +
                    '</div>' +
                    '<div class="ts-lat-editable" contenteditable="true" data-qidx="' + idx + '" data-field="e" style="min-height:64px; background:#FFFDF5; border-color:#C084FC;" oninput="window.tsBankSoal.onEditPracticeField(' + idx + ',\'e\',null,this,false)" onblur="window.tsBankSoal.onEditPracticeField(' + idx + ',\'e\',null,this,true)">' + (q.explanation || "") + '</div>' +
                '</div>';
        } else if (q) {
            // === MODE LATIHAN (1 SLIDE PER SOAL — OTOMATIS KELUAR PEMBAHASAN) ===
            var isAnswered = sess.answered[idx] !== undefined;
            var userAns = sess.answered[idx];
            var resState = sess.results[idx] || "";
            var isBahasOpen = Boolean(sess.bahasOpen[idx]);
            var kunciSep = (q.type === "IS" || q.type === "Essay") ? " | " : ", ";
            var kunciStr = (q.correct && q.correct.length > 0) ? q.correct.join(kunciSep) : "-";
            var keyUpperArr = (q.correct || []).map(function(k) { return String(k).toUpperCase().trim().charAt(0); });
            var inputArea = "";

            if (q.type === "IS") {
                var inpStyle = isAnswered
                    ? (resState === "correct" ? "border-color:#16A34A; background:#DCFCE7; font-weight:800;" : "border-color:#DC2626; background:#FEE2E2; font-weight:800;")
                    : "";
                inputArea =
                    '<div style="display:flex; gap:8px; flex-wrap:wrap;">' +
                        '<input type="text" id="ts-lat-txt-' + idx + '" class="ts-input" style="flex:1; min-width:200px; font-size:15px; ' + inpStyle + '" value="' + esc(isAnswered ? userAns : "") + '" ' + (isAnswered ? "disabled" : "") + ' placeholder="Ketik jawaban singkat lalu tekan Enter..." onkeydown="if(event.key===\'Enter\'){event.preventDefault(); window.tsBankSoal.checkPracticeText(' + idx + ');}">' +
                        (!isAnswered ? '<button type="button" class="ts-btn ts-btn-success ts-btn-sm" onclick="window.tsBankSoal.checkPracticeText(' + idx + ')">✅ Cek Jawaban</button>' : '') +
                    '</div>';
            } else if (q.type === "Essay") {
                inputArea =
                    '<textarea id="ts-lat-txt-' + idx + '" class="ts-textarea" rows="3" ' + (isAnswered ? "disabled" : "") + ' placeholder="Ketik poin jawaban uraian Anda di sini...">' + esc(isAnswered ? userAns : "") + '</textarea>' +
                    (!isAnswered ? '<div style="margin-top:8px;"><button type="button" class="ts-btn ts-btn-success ts-btn-sm" onclick="window.tsBankSoal.checkPracticeText(' + idx + ')">✅ Cek Kunci &amp; Pembahasan</button></div>' : '');
            } else if (q.type === "PGK") {
                var pickedArr = Array.isArray(userAns) ? userAns : [];
                inputArea =
                    '<div class="ts-lat-opts">' +
                        (q.options || []).map(function(o) {
                            var extraCls = "";
                            if (isAnswered) {
                                if (keyUpperArr.indexOf(o.label) !== -1) extraCls = " is-correct";
                                else if (pickedArr.indexOf(o.label) !== -1) extraCls = " is-wrong";
                                else extraCls = " is-dim";
                            }
                            return '<label class="ts-lat-opt-btn' + extraCls + '">' +
                                '<input type="checkbox" class="ts-lat-pgk-chk-' + idx + '" value="' + esc(o.label) + '" ' + (pickedArr.indexOf(o.label) !== -1 ? "checked" : "") + ' ' + (isAnswered ? "disabled" : "") + ' style="width:18px; height:18px; accent-color:#16A34A; flex-shrink:0;">' +
                                '<span class="ts-lat-opt-badge">' + esc(o.label) + '</span>' +
                                '<span class="ts-lat-opt-text">' + o.text + '</span>' +
                            '</label>';
                        }).join("") +
                    '</div>' +
                    (!isAnswered ? '<div style="margin-top:10px;"><button type="button" class="ts-btn ts-btn-success ts-btn-sm" onclick="window.tsBankSoal.checkPracticePGK(' + idx + ')">✅ Cek Jawaban PGK</button></div>' : '');
            } else {
                inputArea =
                    '<div class="ts-lat-opts">' +
                        (q.options || []).map(function(o) {
                            var extraCls = "";
                            if (isAnswered) {
                                if (keyUpperArr.indexOf(o.label) !== -1) extraCls = " is-correct";
                                else if (o.label === userAns && resState === "wrong") extraCls = " is-wrong";
                                else extraCls = " is-dim";
                            }
                            return '<button type="button" class="ts-lat-opt-btn' + extraCls + '" ' + (isAnswered ? "disabled" : "") + ' onclick="window.tsBankSoal.answerPracticePG(' + idx + ',\'' + esc(o.label) + '\')">' +
                                '<span class="ts-lat-opt-badge">' + esc(o.label) + '</span>' +
                                '<span class="ts-lat-opt-text">' + o.text + '</span>' +
                            '</button>';
                        }).join("") +
                    '</div>';
            }

            var feedbackHtml = "";
            if (isAnswered) {
                var fbTxt = resState === "correct"
                    ? "🎉 <b>Jawaban Benar!</b> Simak pembahasannya di bawah ini."
                    : (resState === "wrong"
                        ? ("❌ <b>Kurang Tepat.</b> Kunci jawaban: <b>" + esc(kunciStr) + "</b>.")
                        : "📝 <b>Cocokkan jawaban uraian Anda dengan kunci &amp; pembahasan di bawah ini.</b>");
                feedbackHtml = '<div class="ts-lat-feedback is-' + resState + '">' + fbTxt + '</div>';
            }

            slideInnerHtml =
                '<div class="ts-lat-card-head">' +
                    '<strong style="font-size:13.5px; color:#334155;">Soal ' + (idx + 1) + ' dari ' + total + '</strong>' +
                    '<div style="display:flex; gap:6px; align-items:center;">' +
                        '<span class="ts-badge ts-badge-green" style="font-size:10.5px;">' + esc(q.level) + '</span>' +
                        '<span class="ts-badge ts-badge-blue" style="font-size:10.5px;">' + esc(q.type) + '</span>' +
                    '</div>' +
                '</div>' +
                '<div class="ts-lat-qtext">' + q.question + '</div>' +
                inputArea +
                feedbackHtml +
                '<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; padding-top:8px; border-top:1px dashed #E2E8F0; flex-wrap:wrap;">' +
                    '<button type="button" class="ts-btn ts-btn-xs" style="background:#8E44AD; color:#fff;" onclick="window.tsBankSoal.togglePracticeBahas(' + idx + ')">' +
                        '<span id="ts-lat-bahas-ico-' + idx + '">' + (isBahasOpen ? "− Tutup Pembahasan" : "+ Buka Pembahasan") + '</span>' +
                    '</button>' +
                    '<span class="ts-text-muted" style="font-size:11.5px;">Geser kiri/kanan atau pakai tombol panah ◀ ▶</span>' +
                '</div>' +
                '<div id="ts-lat-bahas-' + idx + '" class="ts-lat-bahas-box" style="display:' + (isBahasOpen ? "block" : "none") + ';">' +
                    '<div style="margin-bottom:5px; color:#5C371C;">🔑 <b>Kunci Jawaban:</b> ' + esc(kunciStr) + '</div>' +
                    '<div class="ts-lat-bahas-body">📖 <b>Pembahasan:</b><br>' + (q.explanation || '<span class="ts-text-muted">Belum ada catatan pembahasan pada soal ini.</span>') + '</div>' +
                '</div>';
        }

        var isFirst = (idx <= 0);
        var isLast = (idx >= total - 1);
        var rightStepBtn = (!sess.editMode && isLast)
            ? '<button type="button" class="ts-lat-step-btn finish" onclick="window.tsBankSoal.openPracticeSummary()">🏁 Selesai &amp; Ringkasan ▶</button>'
            : '<button type="button" class="ts-lat-step-btn next" ' + (isLast ? "disabled" : "") + ' onclick="window.tsBankSoal.goPracticeSlide(1, true)">Selanjutnya ▶</button>';

        container.innerHTML =
            '<div class="ts-lat-stage' + (sess.fullscreen ? " is-fullscreen" : "") + '">' +
                topBarHtml +
                '<div class="ts-lat-nav-strip">' +
                    '<div class="ts-lat-nav-pills">' + navPillsHtml + '</div>' +
                    '<div style="font-size:13px; font-weight:700; color:#E2E8F0;">' +
                        (sess.editMode
                            ? '✏️ Slide ' + (idx + 1) + ' / ' + total
                            : 'Terjawab: <b style="color:#38BDF8;">' + ansCnt + ' / ' + total + '</b> &nbsp;•&nbsp; Benar: <b style="color:#4ADE80;">' + okCnt + '</b>') +
                    '</div>' +
                '</div>' +
                '<div class="ts-lat-slide-card" ontouchstart="window.tsBankSoal.onPracticeTouchStart(event)" ontouchend="window.tsBankSoal.onPracticeTouchEnd(event)">' +
                    slideInnerHtml +
                '</div>' +
                '<div class="ts-lat-bottom-nav">' +
                    '<button type="button" class="ts-lat-step-btn prev" ' + (isFirst ? "disabled" : "") + ' onclick="window.tsBankSoal.goPracticeSlide(-1, true)">◀ Sebelumnya</button>' +
                    '<div style="display:flex; gap:8px; align-items:center;">' +
                        (!sess.editMode && ansCnt > 0 ? '<button type="button" class="ts-lat-dark-btn" onclick="window.tsBankSoal.openPracticeSummary()">📊 Ringkasan (' + okCnt + '/' + total + ')</button>' : '') +
                        (!sess.editMode ? '<button type="button" class="ts-lat-dark-btn" onclick="window.tsBankSoal.resetPractice()">🔄 Ulangi</button>' : '') +
                    '</div>' +
                    rightStepBtn +
                '</div>' +
            '</div>';
    }

    // --- 3. RENDERER RUANG BANK SOAL (KARTU BAB SEPERTI FOTO) ---
    window.renderTabBankSoal = function(container) {
        if (!container) return;
        if (_activePracticeSession) {
            renderPracticeModeView(container);
            return;
        }
        var esc = window.tsApp.escapeHtml;

        var klsFilterOpts = '<option value="ALL">Semua Kelas (SD 1-6 &amp; SMP 7-9)</option>' + KELAS_LIST.map(function(k) {
            return '<option value="' + esc(k) + '"' + (_filterKelas === k ? " selected" : "") + '>' + esc(k) + '</option>';
        }).join("");

        var mplFilterOpts = '<option value="ALL">Semua Mata Pelajaran</option>' + MAPEL_LIST.map(function(m) {
            return '<option value="' + esc(m) + '"' + (_filterMapel === m ? " selected" : "") + '>' + esc(m) + '</option>';
        }).join("");

        var subTabs =
            '<div class="portal-subtabs">' +
                '<button type="button" class="portal-subtab-btn' + (_bankSubMode === "reguler" ? " active" : "") + '" onclick="window.tsBankSoal.setFilter(null,null,\'reguler\')">📚 Bank Soal</button>' +
                '<button type="button" class="portal-subtab-btn' + (_bankSubMode === "prepost" ? " active" : "") + '" onclick="window.tsBankSoal.setFilter(null,null,\'prepost\')">🎯 Soal Pre/Post</button>' +
            '</div>';

        var toolbar =
            '<div class="portal-toolbar">' +
                '<div class="portal-toolbar-filters">' +
                    '<select class="ts-select" onchange="window.tsBankSoal.setFilter(this.value, null, null)">' + klsFilterOpts + '</select>' +
                    '<select class="ts-select" onchange="window.tsBankSoal.setFilter(null, this.value, null)">' + mplFilterOpts + '</select>' +
                '</div>' +
                '<div class="portal-toolbar-actions">' +
                    '<button type="button" class="ts-btn ts-btn-gold ts-btn-sm" onclick="window.tsBankSoal.openModalPrePostSoal()">🎯 + Buat Soal Pre-Test &amp; Post-Test</button>' +
                    '<button type="button" class="ts-btn ts-btn-primary ts-btn-sm" onclick="window.tsBankSoal.openModalArsipSoal()">📥 + Tambah / Arsipkan Bank Soal</button>' +
                '</div>' +
            '</div>';

        if (_bankSubMode === "prepost") {
            var bankPP = window.tsDB.get("bankPrePost") || {};
            var ppList = Object.keys(bankPP).map(function(k) { return bankPP[k]; }).filter(function(it) {
                if (!it) return false;
                if (_filterKelas !== "ALL" && it.kelas !== _filterKelas) return false;
                if (_filterMapel !== "ALL" && it.mapel !== _filterMapel) return false;
                return true;
            });

            var ppCards = ppList.map(function(it) {
                var jml = (it.soal || []).length;
                return '<div class="portal-class-card" style="gap:10px;">' +
                    '<div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">' +
                        '<div><strong style="font-size:15.5px; color:var(--ts-brown-dark);">🎯 ' + esc(it.judul) + '</strong> <span class="ts-text-muted">(' + esc(it.mapel) + ')</span></div>' +
                    '</div>' +
                    '<div style="display:flex; gap:6px; flex-wrap:wrap;">' +
                        '<span class="ts-badge ts-badge-blue">' + esc(it.kelas) + '</span>' +
                        '<span class="ts-badge ts-badge-orange">' + esc(it.mapel) + '</span>' +
                        '<span class="ts-badge ts-badge-green">Pre-Test &amp; Post-Test</span>' +
                    '</div>' +
                    '<div style="font-size:13px; font-weight:800; color:var(--ts-teal);">' + jml + ' Total Soal</div>' +
                    '<div style="display:flex; gap:6px; flex-wrap:wrap; margin-top:auto;">' +
                        '<button type="button" class="ts-btn ts-btn-success ts-btn-xs" onclick="window.tsBankSoal.startPractice(\'\',\'\',\'\',\'' + esc(it.id) + '\',false)">▶️ Mulai Latihan</button>' +
                        '<button type="button" class="ts-btn ts-btn-primary ts-btn-xs" onclick="window.tsBankSoal.startPractice(\'\',\'\',\'\',\'' + esc(it.id) + '\',true)">🖼️ Edit Visual</button>' +
                        '<button type="button" class="ts-btn ts-btn-brown ts-btn-xs" onclick="window.tsBankSoal.exportBabDocument(\'pdf\',\'\',\'\',\'\',\'' + esc(it.id) + '\')">🖨️ PDF</button>' +
                        '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsBankSoal.exportBabDocument(\'word\',\'\',\'\',\'\',\'' + esc(it.id) + '\')">📄 Word</button>' +
                        '<button type="button" class="ts-btn ts-btn-gold ts-btn-xs" onclick="window.tsBankSoal.openModalPrePostSoal(\'' + esc(it.id) + '\')">✏️ Edit</button>' +
                        '<button type="button" class="ts-btn ts-btn-danger ts-btn-xs" onclick="window.tsBankSoal.deletePrePostSoal(\'' + esc(it.id) + '\')">🗑️ Hapus</button>' +
                    '</div>' +
                '</div>';
            }).join("");

            container.innerHTML = subTabs + toolbar + (ppCards ? '<div class="portal-cards-grid">' + ppCards + '</div>' : '<div class="portal-empty-box">Belum ada paket soal Pre-Test &amp; Post-Test. Klik tombol <b>🎯 + Buat Soal Pre-Test &amp; Post-Test</b> di kanan atas.</div>');
            return;
        }

        var bank = window.tsDB.get("bankSoal") || {};
        var grouped = {};
        Object.keys(bank).forEach(function(k) {
            var it = bank[k];
            if (!it || !it.bab) return;
            if (_filterKelas !== "ALL" && it.kelas !== _filterKelas) return;
            if (_filterMapel !== "ALL" && it.mapel !== _filterMapel) return;

            var gKey = it.kelas + "__" + it.mapel + "__" + it.bab;
            if (!grouped[gKey]) {
                grouped[gKey] = {
                    kelas: it.kelas, mapel: it.mapel, bab: it.bab,
                    LOTS: { key: null, count: 0 },
                    MOTS: { key: null, count: 0 },
                    HOTS: { key: null, count: 0 },
                    total: 0
                };
            }
            var cnt = (it.soal || []).length;
            var lvl = LEVEL_LIST.indexOf(it.kesulitan) !== -1 ? it.kesulitan : "LOTS";
            grouped[gKey][lvl].key = k;
            grouped[gKey][lvl].count += cnt;
            grouped[gKey].total += cnt;
        });

        function renderLevelBadge(slot, label, bgCol) {
            if (slot && slot.key && slot.count > 0) {
                return '<span onclick="window.tsBankSoal.openModalArsipSoal(\'' + esc(slot.key) + '\')" style="background:' + bgCol + '; color:#fff; padding:3px 10px; border-radius:99px; font-size:11px; font-weight:800; cursor:pointer;" title="Klik untuk edit soal ' + label + '">' + label + ': ' + slot.count + ' ✏️</span>';
            }
            return '<span style="background:#E2E8F0; color:#64748B; padding:3px 10px; border-radius:99px; font-size:11px; font-weight:700;">' + label + ': 0</span>';
        }

        var cardsHtml = Object.keys(grouped).sort().map(function(gKey) {
            var g = grouped[gKey];
            var sKls = window.tsApp.escapeJsStr(g.kelas);
            var sMpl = window.tsApp.escapeJsStr(g.mapel);
            var sBab = window.tsApp.escapeJsStr(g.bab);

            return '<div class="portal-class-card" style="gap:10px;">' +
                '<div><strong style="font-size:16px; color:var(--ts-brown-dark);">🚀 ' + esc(g.bab) + '</strong> <span class="ts-text-muted">(' + esc(g.mapel) + ')</span></div>' +
                '<div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">' +
                    '<span style="background:#0B3954; color:#fff; padding:3px 10px; border-radius:99px; font-size:11px; font-weight:800;">' + esc(g.kelas) + '</span>' +
                    renderLevelBadge(g.LOTS, "LOTS", "#27AE60") +
                    renderLevelBadge(g.MOTS, "MOTS", "#F39C12") +
                    renderLevelBadge(g.HOTS, "HOTS", "#E74C3C") +
                '</div>' +
                '<div style="font-size:13px; font-weight:800; color:var(--ts-teal);">' + g.total + ' Total Soal</div>' +
                '<div style="display:flex; gap:6px; flex-wrap:wrap; margin-top:auto;">' +
                    '<button type="button" class="ts-btn ts-btn-success ts-btn-xs" onclick="window.tsBankSoal.startPractice(\'' + sKls + '\',\'' + sMpl + '\',\'' + sBab + '\',\'\',false)">▶️ Mulai Latihan</button>' +
                    '<button type="button" class="ts-btn ts-btn-primary ts-btn-xs" onclick="window.tsBankSoal.startPractice(\'' + sKls + '\',\'' + sMpl + '\',\'' + sBab + '\',\'\',true)">🖼️ Edit Visual</button>' +
                    '<button type="button" class="ts-btn ts-btn-brown ts-btn-xs" onclick="window.tsBankSoal.exportBabDocument(\'pdf\',\'' + sKls + '\',\'' + sMpl + '\',\'' + sBab + '\')">🖨️ PDF</button>' +
                    '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsBankSoal.exportBabDocument(\'word\',\'' + sKls + '\',\'' + sMpl + '\',\'' + sBab + '\')">📄 Word</button>' +
                    '<button type="button" class="ts-btn ts-btn-gold ts-btn-xs" onclick="window.tsBankSoal.openModalArsipSoal(\'\',\'' + sKls + '\',\'' + sMpl + '\',\'' + sBab + '\')">➕ Tambah</button>' +
                    '<button type="button" class="ts-btn ts-btn-danger ts-btn-xs" onclick="window.tsBankSoal.deleteBabGroup(\'' + sKls + '\',\'' + sMpl + '\',\'' + sBab + '\')">🗑️ Hapus</button>' +
                '</div>' +
            '</div>';
        }).join("");

        container.innerHTML = subTabs + toolbar + (cardsHtml ? '<div class="portal-cards-grid">' + cardsHtml + '</div>' : '<div class="portal-empty-box">Belum ada arsip soal pada filter ini. Klik <b>📥 + Tambah / Arsipkan Bank Soal</b> untuk mulai membuat soal.</div>');
    };

    // =========================================================================
    // 4. RUANG PRE-TEST & POST-TEST (PILIH SISWA, KERJAKAN TES, & 3 EXPORT ANALISIS)
    // =========================================================================
    function getAllAvailableTestPackages() {
        var list = [];
        var bankPP = window.tsDB.get("bankPrePost") || {};
        Object.keys(bankPP).forEach(function(k) {
            var p = bankPP[k];
            if (p && p.soal && p.soal.length > 0) {
                list.push({ id: "PP:" + p.id, label: "[Pre/Post] " + p.judul + " — " + p.mapel + " (" + p.kelas + ") [" + p.soal.length + " Soal]", kelas: p.kelas, mapel: p.mapel, judul: p.judul, soal: p.soal });
            }
        });
        var bank = window.tsDB.get("bankSoal") || {};
        Object.keys(bank).forEach(function(k) {
            var b = bank[k];
            if (b && b.soal && b.soal.length > 0) {
                list.push({ id: "BS:" + b.id, label: "[Bank Soal - " + b.kesulitan + "] " + b.bab + " — " + b.mapel + " (" + b.kelas + ") [" + b.soal.length + " Soal]", kelas: b.kelas, mapel: b.mapel, judul: b.bab + " (" + b.kesulitan + ")", soal: b.soal });
            }
        });
        return list;
    }

    window.tsPrePost = {
        getAllPackages: getAllAvailableTestPackages,
        setRekapRoom: function() {},
        setSubTab: function(t) { _ppSubTab = t; rerenderPrePost(); },
        setFilterRekap: function(kls, mpl) {
            if (kls !== null && kls !== undefined) _ppFilterKelas = kls;
            if (mpl !== null && mpl !== undefined) _ppFilterMapel = mpl;
            rerenderPrePost();
        },

        startTest: function(e) {
            e.preventDefault();
            var studentId = document.getElementById("pp-sel-student").value;
            var jenisTes = document.getElementById("pp-sel-type").value; // "PRE" atau "POST"
            var paketKey = document.getElementById("pp-sel-paket").value;

            var students = window.tsDB.get("students") || [];
            var st = students.find(function(s) { return s.id === studentId; });
            var packages = getAllAvailableTestPackages();
            var pkt = packages.find(function(p) { return p.id === paketKey; });

            if (!st || !pkt) {
                window.tsApp.toast("Pilih Siswa dan Paket Soal terlebih dahulu!", "error");
                return;
            }

            _activeTestSession = {
                studentId: st.id,
                studentName: st.nama,
                jenisTes: jenisTes,
                paketId: pkt.id,
                judulPaket: pkt.judul,
                kelas: pkt.kelas,
                mapel: pkt.mapel,
                soal: JSON.parse(JSON.stringify(pkt.soal)),
                answers: {}
            };
            _ppSubTab = "pengerjaan";
            rerenderPrePost();
        },

        setAnswerPG: function(qIdx, label) {
            if (!_activeTestSession) return;
            _activeTestSession.answers[qIdx] = label;
            rerenderPrePost();
        },

        toggleAnswerPGK: function(qIdx, label, isChecked) {
            if (!_activeTestSession) return;
            var cur = Array.isArray(_activeTestSession.answers[qIdx]) ? _activeTestSession.answers[qIdx] : [];
            if (isChecked && cur.indexOf(label) === -1) cur.push(label);
            if (!isChecked) cur = cur.filter(function(x) { return x !== label; });
            cur.sort();
            _activeTestSession.answers[qIdx] = cur;
        },

        setAnswerText: function(qIdx, val) {
            if (!_activeTestSession) return;
            _activeTestSession.answers[qIdx] = val;
        },

        submitTest: function() {
            if (!_activeTestSession) return;
            var sess = _activeTestSession;
            var benar = 0;
            var total = sess.soal.length;

            var details = sess.soal.map(function(q, idx) {
                var ans = sess.answers[idx];
                var isCorrect = false;
                var kunciArr = Array.isArray(q.correct) ? q.correct : [q.correct || ""];

                if (q.type === "PG") {
                    isCorrect = Boolean(ans && kunciArr[0] && String(ans).toUpperCase() === String(kunciArr[0]).toUpperCase());
                } else if (q.type === "PGK") {
                    var aArr = Array.isArray(ans) ? ans.slice().sort() : [];
                    var kArr = kunciArr.map(function(k) { return String(k).toUpperCase(); }).sort();
                    isCorrect = (aArr.length > 0 && aArr.length === kArr.length && aArr.every(function(v, i) { return v === kArr[i]; }));
                } else {
                    var cleanAns = String(ans || "").trim().toLowerCase();
                    isCorrect = Boolean(cleanAns && kunciArr.some(function(k) { return String(k).trim().toLowerCase() === cleanAns; }));
                }

                if (isCorrect) benar++;
                return {
                    no: idx + 1,
                    type: q.type,
                    answer: Array.isArray(ans) ? ans.join(",") : (ans || "-"),
                    key: kunciArr.join("|"),
                    correct: isCorrect ? 1 : 0
                };
            });

            var score = total > 0 ? Math.round((benar / total) * 100) : 0;
            var user = window.tsAuth.getUser();
            var results = window.tsDB.get("prePostResults") || [];

            results.unshift({
                id: "ppr_" + Date.now(),
                date: window.tsApp.getTodayISO(),
                studentId: sess.studentId,
                studentName: sess.studentName,
                jenisTes: sess.jenisTes, // "PRE" atau "POST"
                paketId: sess.paketId,
                judulPaket: sess.judulPaket,
                kelas: sess.kelas,
                mapel: sess.mapel,
                totalSoal: total,
                benar: benar,
                score: score,
                details: details,
                tutorName: user ? user.nama : "Tutor"
            });

            window.tsDB.set("prePostResults", results);
            _activeTestSession = null;
            _ppSubTab = "rekap";
            window.tsApp.toast("✅ Hasil " + (sess.jenisTes === "PRE" ? "Pre-Test" : "Post-Test") + " " + sess.studentName + " tersimpan! Skor: " + score, "success");
            rerenderPrePost();
        },

        deleteResult: function(id) {
            window.tsApp.dialog("confirm", "Hapus Hasil Tes", "Hapus data hasil tes ini?", "", function(ok) {
                if (!ok) return;
                var res = (window.tsDB.get("prePostResults") || []).filter(function(r) { return r.id !== id; });
                window.tsDB.set("prePostResults", res);
                rerenderPrePost();
            });
        },

        // --- 3 EXPORT DATA ANALISIS (1. PRE-TEST, 2. POST-TEST, 3. PERBANDINGAN PRE & POST) ---
        exportAnalisis: function(mode) {
            var all = (window.tsDB.get("prePostResults") || []).filter(function(r) {
                if (_ppFilterKelas !== "ALL" && r.kelas !== _ppFilterKelas) return false;
                if (_ppFilterMapel !== "ALL" && r.mapel !== _ppFilterMapel) return false;
                return true;
            });

            if (mode === "PRE" || mode === "POST") {
                var list = all.filter(function(r) { return r.jenisTes === mode; });
                if (list.length === 0) return window.tsApp.toast("Belum ada data " + (mode === "PRE" ? "Pre-Test" : "Post-Test") + " untuk diekspor.", "error");

                var headers = ["No", "Tanggal", "Nama Siswa", "Kelas", "Mata Pelajaran", "Paket Soal", "Benar", "Total Soal", "Skor Akhir", "Pengajar"];
                var rows = list.map(function(r, idx) {
                    return [idx + 1, r.date, r.studentName, r.kelas, r.mapel, r.judulPaket, r.benar, r.totalSoal, r.score, r.tutorName];
                });

                if (window.tsSpp && typeof window.tsSpp.openExcelPreviewModal === "function") {
                    window.tsSpp.openExcelPreviewModal("Analisis " + (mode === "PRE" ? "Pre-Test" : "Post-Test"), mode + "-TEST", headers, rows, [], "Analisis_" + mode + "_Test_TrikaSentia");
                }
                return;
            }

            // Mode 3: ANALISIS PERBANDINGAN PRE-TEST & POST-TEST
            var pairMap = {};
            all.slice().reverse().forEach(function(r) {
                var key = r.studentId + "__" + r.mapel + "__" + r.judulPaket;
                if (!pairMap[key]) {
                    pairMap[key] = {
                        studentName: r.studentName,
                        kelas: r.kelas,
                        mapel: r.mapel,
                        judulPaket: r.judulPaket,
                        preScore: null,
                        preDate: "-",
                        postScore: null,
                        postDate: "-"
                    };
                }
                if (r.jenisTes === "PRE") { pairMap[key].preScore = r.score; pairMap[key].preDate = r.date; }
                if (r.jenisTes === "POST") { pairMap[key].postScore = r.score; pairMap[key].postDate = r.date; }
            });

            var pairs = Object.keys(pairMap).map(function(k) { return pairMap[k]; });
            if (pairs.length === 0) return window.tsApp.toast("Belum ada data untuk analisis perbandingan.", "error");

            var headersComp = ["No", "Nama Siswa", "Kelas", "Mata Pelajaran", "Paket Soal", "Nilai Pre-Test", "Nilai Post-Test", "Selisih (Gain)", "Status Perkembangan"];
            var rowsComp = pairs.map(function(p, idx) {
                var pre = p.preScore !== null ? p.preScore : "-";
                var post = p.postScore !== null ? p.postScore : "-";
                var diff = (p.preScore !== null && p.postScore !== null) ? (p.postScore - p.preScore) : null;
                var diffStr = diff !== null ? (diff > 0 ? "+" + diff : String(diff)) : "-";
                var status = "Belum Lengkap";
                if (diff !== null) {
                    status = diff > 0 ? "Meningkat (+" + diff + " Poin)" : (diff === 0 ? "Stabil" : "Menurun (" + diff + " Poin)");
                }
                return [idx + 1, p.studentName, p.kelas, p.mapel, p.judulPaket, pre, post, diffStr, status];
            });

            if (window.tsSpp && typeof window.tsSpp.openExcelPreviewModal === "function") {
                window.tsSpp.openExcelPreviewModal("Analisis Perbandingan Pre-Test vs Post-Test", "Perbandingan Pre & Post", headersComp, rowsComp, [], "Analisis_Perbandingan_PrePost_TrikaSentia");
            }
        }
    };

    window.renderTabPrePostTest = function(container) {
        if (!container) return;
        var esc = window.tsApp.escapeHtml;
        var results = window.tsDB.get("prePostResults") || [];

        var subTabs =
            '<div class="portal-subtabs">' +
                '<button type="button" class="portal-subtab-btn' + (_ppSubTab === "mulai" ? " active" : "") + '" onclick="window.tsPrePost.setSubTab(\'mulai\')">🚀 Mulai Tes</button>' +
                (_activeTestSession ? '<button type="button" class="portal-subtab-btn' + (_ppSubTab === "pengerjaan" ? " active" : "") + '" onclick="window.tsPrePost.setSubTab(\'pengerjaan\')">✍️ Pengerjaan</button>' : '') +
                '<button type="button" class="portal-subtab-btn' + (_ppSubTab === "rekap" ? " active" : "") + '" onclick="window.tsPrePost.setSubTab(\'rekap\')">📊 Rekap (' + results.length + ')</button>' +
            '</div>';

        if (_ppSubTab === "pengerjaan" && _activeTestSession) {
            var sess = _activeTestSession;
            var qCards = sess.soal.map(function(q, idx) {
                var curAns = sess.answers[idx];
                var inputArea = "";

                if (q.type === "IS" || q.type === "Essay" || !q.options || q.options.length === 0) {
                    inputArea = '<input type="text" class="ts-input" placeholder="Ketik jawaban..." value="' + esc(curAns || "") + '" oninput="window.tsPrePost.setAnswerText(' + idx + ', this.value)">';
                } else if (q.type === "PGK") {
                    var arrA = Array.isArray(curAns) ? curAns : [];
                    inputArea = '<div style="display:flex; flex-direction:column; gap:6px;">' + q.options.map(function(o) {
                        var isCk = arrA.indexOf(o.label) !== -1;
                        return '<label style="display:flex; align-items:center; gap:8px; padding:8px 12px; border:1.5px solid ' + (isCk ? 'var(--ts-orange)' : 'var(--ts-border)') + '; border-radius:10px; background:' + (isCk ? '#FFF4E5' : '#fff') + '; cursor:pointer;">' +
                            '<input type="checkbox" ' + (isCk ? 'checked' : '') + ' onchange="window.tsPrePost.toggleAnswerPGK(' + idx + ', \'' + esc(o.label) + '\', this.checked)">' +
                            '<b>' + esc(o.label) + '.</b> <span>' + o.text + '</span></label>';
                    }).join("") + '</div>';
                } else {
                    inputArea = '<div style="display:flex; flex-direction:column; gap:6px;">' + q.options.map(function(o) {
                        var isSel = (curAns === o.label);
                        return '<button type="button" onclick="window.tsPrePost.setAnswerPG(' + idx + ', \'' + esc(o.label) + '\')" style="text-align:left; padding:9px 13px; border-radius:10px; border:1.5px solid ' + (isSel ? 'var(--ts-teal)' : 'var(--ts-border)') + '; background:' + (isSel ? 'var(--ts-teal-soft)' : '#fff') + '; font-weight:' + (isSel ? '800' : '600') + '; cursor:pointer;">' +
                            '<b>' + esc(o.label) + '.</b> ' + o.text + '</button>';
                    }).join("") + '</div>';
                }

                return '<div class="ts-card" style="margin-bottom:14px;">' +
                    '<div style="font-weight:800; color:var(--ts-brown); margin-bottom:8px;">Soal ' + (idx + 1) + ' <span class="ts-badge ts-badge-brown" style="font-size:10px;">' + esc(q.type) + '</span></div>' +
                    '<div style="font-size:14.5px; margin-bottom:12px;">' + q.question + '</div>' +
                    inputArea +
                '</div>';
            }).join("");

            container.innerHTML = subTabs +
                '<div class="ts-card" style="margin-bottom:16px; background:var(--ts-cream); border:1.5px solid var(--ts-orange); display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">' +
                    '<div><strong style="font-size:16px;">👨‍🎓 ' + esc(sess.studentName) + '</strong> • <span class="ts-badge ' + (sess.jenisTes === "PRE" ? "ts-badge-orange" : "ts-badge-green") + '">' + (sess.jenisTes === "PRE" ? "PRE-TEST (Sebelum Les)" : "POST-TEST (Sesudah Les)") + '</span><div class="ts-text-muted" style="font-size:12px; margin-top:3px;">Paket: ' + esc(sess.judulPaket) + ' (' + esc(sess.mapel) + ' • ' + esc(sess.kelas) + ')</div></div>' +
                    '<button type="button" class="ts-btn ts-btn-success" onclick="window.tsPrePost.submitTest()">✅ Selesai &amp; Hitung Skor</button>' +
                '</div>' + qCards +
                '<div style="text-align:right; margin-top:12px;"><button type="button" class="ts-btn ts-btn-primary" onclick="window.tsPrePost.submitTest()">✅ Selesai &amp; Simpan Hasil Tes</button></div>';
            return;
        }

        if (_ppSubTab === "rekap") {
            var klsOpts = '<option value="ALL">Semua Kelas</option>' + KELAS_LIST.map(function(k) { return '<option value="' + esc(k) + '"' + (_ppFilterKelas === k ? " selected" : "") + '>' + esc(k) + '</option>'; }).join("");
            var mplOpts = '<option value="ALL">Semua Mapel</option>' + MAPEL_LIST.map(function(m) { return '<option value="' + esc(m) + '"' + (_ppFilterMapel === m ? " selected" : "") + '>' + esc(m) + '</option>'; }).join("");

            var filteredRes = results.filter(function(r) {
                if (_ppFilterKelas !== "ALL" && r.kelas !== _ppFilterKelas) return false;
                if (_ppFilterMapel !== "ALL" && r.mapel !== _ppFilterMapel) return false;
                return true;
            });

            // Cari pasangan Pre-Test untuk menghitung selisih peningkatan langsung di tabel
            var preLookup = {};
            results.forEach(function(r) {
                if (r.jenisTes === "PRE") preLookup[r.studentId + "__" + r.mapel + "__" + r.judulPaket] = r.score;
            });

            var rows = filteredRes.map(function(r, idx) {
                var pairKey = r.studentId + "__" + r.mapel + "__" + r.judulPaket;
                var gainBadge = "-";
                if (r.jenisTes === "POST" && preLookup[pairKey] !== undefined) {
                    var diff = r.score - preLookup[pairKey];
                    gainBadge = diff >= 0
                        ? '<span class="ts-badge ts-badge-green">📈 +' + diff + ' Poin (Pre: ' + preLookup[pairKey] + ')</span>'
                        : '<span class="ts-badge ts-badge-red">📉 ' + diff + ' Poin (Pre: ' + preLookup[pairKey] + ')</span>';
                }

                return '<tr>' +
                    '<td>' + (idx + 1) + '</td>' +
                    '<td>' + window.tsApp.formatTanggalIndo(r.date) + '</td>' +
                    '<td><strong>' + esc(r.studentName) + '</strong></td>' +
                    '<td><span class="ts-badge ' + (r.jenisTes === "PRE" ? "ts-badge-orange" : "ts-badge-green") + '">' + (r.jenisTes === "PRE" ? "PRE-TEST" : "POST-TEST") + '</span></td>' +
                    '<td><b>' + esc(r.judulPaket) + '</b><div class="ts-text-muted" style="font-size:11px;">' + esc(r.mapel) + ' • ' + esc(r.kelas) + '</div></td>' +
                    '<td>' + r.benar + ' / ' + r.totalSoal + '</td>' +
                    '<td><strong style="font-size:16px; color:var(--ts-brown);">' + r.score + '</strong></td>' +
                    '<td>' + gainBadge + '</td>' +
                    '<td><button type="button" class="ts-btn ts-btn-danger ts-btn-xs" onclick="window.tsPrePost.deleteResult(\'' + esc(r.id) + '\')">🗑️</button></td>' +
                '</tr>';
            }).join("");

            container.innerHTML = subTabs +
                '<div class="portal-toolbar">' +
                    '<div class="portal-toolbar-filters">' +
                        '<select class="ts-select" onchange="window.tsPrePost.setFilterRekap(this.value, null)">' + klsOpts + '</select>' +
                        '<select class="ts-select" onchange="window.tsPrePost.setFilterRekap(null, this.value)">' + mplOpts + '</select>' +
                    '</div>' +
                    '<div class="portal-toolbar-actions">' +
                        '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsPrePost.exportAnalisis(\'PRE\')">📊 1. Export Pre-Test</button>' +
                        '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsPrePost.exportAnalisis(\'POST\')">📊 2. Export Post-Test</button>' +
                        '<button type="button" class="ts-btn ts-btn-success ts-btn-sm" onclick="window.tsPrePost.exportAnalisis(\'COMPARE\')">📈 3. Export Perbandingan Pre &amp; Post</button>' +
                    '</div>' +
                '</div>' +
                '<div class="ts-table-wrap"><table class="ts-table"><thead><tr><th>No</th><th>Tanggal</th><th>Nama Siswa</th><th>Jenis Tes</th><th>Paket &amp; Mapel</th><th>Benar</th><th>Skor</th><th>Perbandingan (Pre vs Post)</th><th>Aksi</th></tr></thead><tbody>' +
                (rows || '<tr><td colspan="9" class="ts-text-center" style="padding:24px;">Belum ada riwayat Pre-Test / Post-Test.</td></tr>') +
                '</tbody></table></div>';
            return;
        }

        // TAB 1: GERBANG MULAI PRE-TEST / POST-TEST (PILIH DATA SISWA DARI AKADEMIK & JADWAL)
        var students = (window.tsDB.get("students") || []).filter(function(s) { return s.status === "Aktif"; });
        var stOpts = '<option value="">-- 1. Pilih Data Siswa Aktif --</option>' + students.map(function(s) {
            return '<option value="' + esc(s.id) + '">' + esc(s.nama) + (s.sekolah ? ' (' + esc(s.sekolah) + ')' : '') + '</option>';
        }).join("");

        var packages = getAllAvailableTestPackages();
        var pktOpts = '<option value="">-- 3. Pilih Paket Soal yang Digunakan --</option>' + packages.map(function(p) {
            return '<option value="' + esc(p.id) + '">' + esc(p.label) + '</option>';
        }).join("");

        container.innerHTML = subTabs +
            '<div class="ts-card" style="max-width:620px; margin:0 auto;">' +
                '<h3 style="margin:0 0 6px; font-size:18px;">🎯 Mulai Sesi Pre-Test &amp; Post-Test Siswa</h3>' +
                '<p class="ts-text-muted" style="margin:0 0 16px;">Evaluasi kemampuan siswa sebelum les dimulai (Pre-Test) dan sesudah les selesai (Post-Test) untuk mengukur peningkatan pemahaman siswa.</p>' +
                '<form onsubmit="window.tsPrePost.startTest(event)">' +
                    '<div class="ts-form-group">' +
                        '<label class="ts-label">1. Pilih Nama Siswa (Dari Data Akademik &amp; Jadwal) *</label>' +
                        '<select id="pp-sel-student" class="ts-select" required>' + stOpts + '</select>' +
                    '</div>' +
                    '<div class="ts-form-group">' +
                        '<label class="ts-label">2. Pilih Jenis Evaluasi *</label>' +
                        '<select id="pp-sel-type" class="ts-select" required>' +
                            '<option value="PRE">🟠 Pre-Test (Tes Awal Sebelum Les)</option>' +
                            '<option value="POST">🟢 Post-Test (Tes Akhir Sesudah Les)</option>' +
                        '</select>' +
                    '</div>' +
                    '<div class="ts-form-group">' +
                        '<label class="ts-label">3. Pilih Paket Soal *</label>' +
                        '<select id="pp-sel-paket" class="ts-select" required>' + pktOpts + '</select>' +
                        '<div class="ts-text-muted" style="font-size:11px; margin-top:4px;">💡 Soal dapat ditambahkan melalui ruang <b>Bank Soal ➔ 🎯 Buat Soal Pre-Test &amp; Post-Test</b>.</div>' +
                    '</div>' +
                    '<button type="submit" class="ts-btn ts-btn-primary ts-w-full" style="padding:12px; font-size:14px;">🚀 Mulai Kerjakan Sekarang ➔</button>' +
                '</form>' +
            '</div>';
    };
})();

/* =========================================================================
   TRIKA SENTIA — HUB BANK SOAL (2 RUANG: BANK SOAL LATIHAN & PRE/POST TEST)
   + PANEL ANTREAN POST-TEST ANTI-NYANGKUT
   ========================================================================= */
(function() {
    var _hubTab = "latihan"; // "latihan" | "prepost"

    function esc(s) {
        return window.tsApp ? window.tsApp.escapeHtml(s) : String(s || "");
    }

    function escJs(s) {
        return window.tsApp ? window.tsApp.escapeJsStr(s) : String(s || "").replace(/\\/g, "\\\\").replace(/'/g, "\\'");
    }

    function norm(s) {
        return String(s || "").trim().toLowerCase();
    }

    function extractPrePostPendingList() {
        var results = (window.tsDB && window.tsDB.get("prePostResults")) || [];
        if (!Array.isArray(results)) results = Object.values(results || {});

        var bankPP = (window.tsDB && window.tsDB.get("bankPrePost")) || {};
        var students = (window.tsDB && window.tsDB.get("students")) || [];
        var byPair = {};

        results.forEach(function(r, idx) {
            if (!r || typeof r !== "object") return;

            var sId = String(r.studentId || r.siswaId || r.idSiswa || "").trim();
            var sName = String(r.studentName || r.namaSiswa || r.siswaNama || r.nama || "").trim();
            if (!sName && sId && Array.isArray(students)) {
                var foundS = students.find(function(st) { return st && String(st.id) === sId; });
                if (foundS) sName = foundS.nama || foundS.name || "";
            }
            if (!sName) sName = sId || "Siswa";

            var pId = String(r.paketId || r.packageId || r.paketKey || r.quizId || r.bankId || "").trim();
            var pTitle = String(r.paketJudul || r.paketName || r.packageName || r.judulPaket || r.judul || "").trim();
            if (!pTitle && pId && bankPP[pId]) {
                pTitle = bankPP[pId].judul || bankPP[pId].title || bankPP[pId].topik || bankPP[pId].bab || pId;
            }
            if (!pTitle) {
                pTitle = [r.kelas, r.mapel, r.bab || r.topik].filter(Boolean).join(" • ") || pId || "Paket Evaluasi";
            }

            var rawType = norm(r.jenisTes || r.jenis || r.type || r.tipe || r.evaluasi || r.mode || r.testType || "");
            var isPost = rawType.indexOf("post") !== -1;
            var isPre = !isPost && (rawType.indexOf("pre") !== -1 || rawType === "awal");
            if (!isPre && !isPost) return;

            var score = r.skor !== undefined ? r.skor : (r.score !== undefined ? r.score : (r.nilai !== undefined ? r.nilai : "-"));
            var tgl = String(r.tanggal || r.date || "").trim() || "-";
            var idTs = Number(String(r.id || "").replace(/^ppr_/, "")) || 0;
            var ts = Number(r.timestamp || r.createdAt || idTs || 0) || (results.length - idx);

            var pairKey = norm(sId || sName) + "__" + norm(pId || pTitle);
            if (!byPair[pairKey]) {
                byPair[pairKey] = {
                    pairKey: pairKey,
                    studentId: sId,
                    studentName: sName,
                    paketId: pId,
                    paketTitle: pTitle,
                    lastPre: null,
                    lastPost: null
                };
            }
            if (isPre) {
                if (!byPair[pairKey].lastPre || ts >= byPair[pairKey].lastPre.ts) {
                    byPair[pairKey].lastPre = { score: score, tanggal: tgl, ts: ts };
                }
            } else if (isPost) {
                if (!byPair[pairKey].lastPost || ts >= byPair[pairKey].lastPost.ts) {
                    byPair[pairKey].lastPost = { score: score, tanggal: tgl, ts: ts };
                }
            }
        });

        var waitingPost = [];
        var completedBoth = [];
        Object.keys(byPair).forEach(function(k) {
            var item = byPair[k];
            if (!item.lastPre) return;
            if (!item.lastPost || item.lastPre.ts > item.lastPost.ts) waitingPost.push(item);
            else completedBoth.push(item);
        });
        waitingPost.sort(function(a, b) { return (b.lastPre.ts || 0) - (a.lastPre.ts || 0); });
        return { waitingPost: waitingPost, completedBoth: completedBoth };
    }

    // Cari secara spesifik kartu form Pre-Test & Post-Test (TIDAK PERNAH menyentuh toolbar Ruang Belajar)
    function findPrePostFormCard(hostEl) {
        if (!hostEl) return null;
        if (hostEl.querySelector("#rb-room-root") && hostEl.id !== "rb-prepost-host") return null;

        var cards = hostEl.querySelectorAll(".ts-card");
        for (var i = 0; i < cards.length; i++) {
            var card = cards[i];
            if (card.id === "ts-pp-waiting-post-panel") continue;
            if (card.closest(".rb-toolbar-wrap") || card.closest("#rb-blocks-host")) continue;
            var sels = card.querySelectorAll("select");
            var txt = norm(card.textContent || "");
            if (sels.length >= 3 && (txt.indexOf("mulai sesi pre-test") !== -1 || txt.indexOf("pilih jenis evaluasi") !== -1)) {
                return card;
            }
        }
        return null;
    }

    function selectBestOption(selEl, idVal, labelVal, keyword) {
        if (!selEl || !selEl.options) return false;
        var opts = Array.from(selEl.options);
        var idLow = norm(idVal), lblLow = norm(labelVal), kwLow = norm(keyword);
        var matched = null;

        if (idLow) matched = opts.find(function(o) { return norm(o.value) === idLow; });
        if (!matched && lblLow) {
            matched = opts.find(function(o) {
                var t = norm(o.textContent);
                return t === lblLow || t.indexOf(lblLow) !== -1 || (t.length > 3 && lblLow.indexOf(t) !== -1);
            });
        }
        if (!matched && kwLow) {
            matched = opts.find(function(o) {
                return norm(o.value).indexOf(kwLow) !== -1 || norm(o.textContent).indexOf(kwLow) !== -1;
            });
        }
        if (matched) {
            selEl.value = matched.value;
            selEl.dispatchEvent(new Event("change", { bubbles: true }));
            return true;
        }
        return false;
    }

    function injectPrePostFollowupPanel(hostEl) {
        if (!hostEl) return;
        var oldPanel = hostEl.querySelector("#ts-pp-waiting-post-panel");
        if (oldPanel) oldPanel.remove();

        var formCard = findPrePostFormCard(hostEl);
        if (!formCard || !formCard.parentNode) return;

        var data = extractPrePostPendingList();
        var waiting = data.waitingPost;
        var doneCnt = data.completedBoth.length;

        var panel = document.createElement("div");
        panel.id = "ts-pp-waiting-post-panel";
        panel.className = "ts-card";
        panel.style.cssText = "max-width:760px; margin:0 auto 16px auto; border:1.5px solid #F59E0B; background:#FFFDF7;";

        var rowsHtml = "";
        if (waiting.length === 0) {
            rowsHtml =
                '<div style="font-size:12.5px; color:#15803D; background:#E6F7F1; border:1px solid #9EE0CB; border-radius:10px; padding:10px 12px; font-weight:700;">' +
                    '✅ Tidak ada antrean tertunda. Semua siswa yang sudah Pre-Test telah menyelesaikan Post-Test' +
                    (doneCnt > 0 ? (' (' + doneCnt + ' sesi Pre &amp; Post tuntas).') : '.') +
                '</div>';
        } else {
            rowsHtml = waiting.map(function(it) {
                return '<div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; background:#FFFFFF; border:1px solid var(--ts-border); border-left:4px solid var(--ts-orange); border-radius:10px; padding:10px 12px; margin-bottom:8px;">' +
                    '<div style="flex:1; min-width:210px;">' +
                        '<div style="font-weight:800; font-size:13.5px; color:var(--ts-brown-dark);">👤 ' + esc(it.studentName) + '</div>' +
                        '<div style="font-size:12px; color:var(--ts-muted); margin-top:2px;">📦 Paket: <b>' + esc(it.paketTitle) + '</b></div>' +
                        '<div style="display:flex; gap:6px; flex-wrap:wrap; margin-top:4px;">' +
                            '<span class="ts-badge ts-badge-orange" style="font-size:10.5px;">Skor Pre-Test: ' + esc(String(it.lastPre.score)) + '</span>' +
                            '<span class="ts-badge ts-badge-brown" style="font-size:10.5px;">📅 ' + esc(it.lastPre.tanggal) + '</span>' +
                            '<span class="ts-badge ts-badge-red" style="font-size:10.5px;">⏳ Belum Post-Test</span>' +
                        '</div>' +
                    '</div>' +
                    '<button type="button" class="ts-btn ts-btn-success ts-btn-sm" onclick="window.tsPrePostFollowup.directToPostTest(\'' + escJs(it.studentId) + '\',\'' + escJs(it.studentName) + '\',\'' + escJs(it.paketId) + '\',\'' + escJs(it.paketTitle) + '\')">🎯 Arahkan ke Post-Test →</button>' +
                '</div>';
            }).join("");
        }

        panel.innerHTML =
            '<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:10px;">' +
                '<div>' +
                    '<h3 style="margin:0; font-size:15.5px; color:var(--ts-brown-dark);">⏳ Siswa Sudah Pre-Test — Siap Diarahkan ke Post-Test</h3>' +
                    '<div class="ts-text-muted" style="font-size:12px; margin-top:2px;">Klik tombol <b>Arahkan ke Post-Test</b> untuk mengisi form evaluasi Post-Test siswa secara otomatis.</div>' +
                '</div>' +
                '<span class="ts-badge ' + (waiting.length > 0 ? 'ts-badge-orange' : 'ts-badge-green') + '" style="font-size:11.5px;">' + waiting.length + ' Menunggu Post-Test</span>' +
            '</div>' +
            rowsHtml;

        formCard.parentNode.insertBefore(panel, formCard);
    }

    window.tsPrePostFollowup = {
        directToPostTest: function(studentId, studentName, paketId, paketTitle) {
            var host = document.getElementById("ts-bshub-body") || document.getElementById("rb-prepost-host") || document.getElementById("portal-main-content");
            var formCard = findPrePostFormCard(host);
            if (!formCard) return;
            var selects = formCard.querySelectorAll("select");
            if (selects.length < 3) return;

            selectBestOption(selects[0], studentId, studentName, "");
            selectBestOption(selects[1], "post", "Post-Test", "post");
            selectBestOption(selects[2], paketId, paketTitle, "");

            formCard.style.boxShadow = "0 0 0 3px rgba(29,154,120,0.45)";
            formCard.scrollIntoView({ behavior: "smooth", block: "center" });
            setTimeout(function() { formCard.style.boxShadow = ""; }, 2200);

            if (window.tsApp && typeof window.tsApp.toast === "function") {
                window.tsApp.toast("✅ Form siap untuk Post-Test " + studentName + "! Klik 'Mulai Kerjakan Sekarang'.", "success");
            }
        }
    };

    // Bungkus renderTabPrePostTest dengan observer aman yang hanya aktif pada container Pre/Post Test
    if (typeof window.renderTabPrePostTest === "function" && !window.renderTabPrePostTest._wrappedFollowup) {
        var _origRenderPrePost = window.renderTabPrePostTest;
        window.renderTabPrePostTest = function(container) {
            var res = _origRenderPrePost.apply(this, arguments);
            if (container) {
                setTimeout(function() { injectPrePostFollowupPanel(container); }, 25);
                if (!container.getAttribute("data-pp-safe-obs")) {
                    container.setAttribute("data-pp-safe-obs", "1");
                    var _ppTimer = null;
                    new MutationObserver(function() {
                        if (container.querySelector("#ts-pp-waiting-post-panel")) return;
                        clearTimeout(_ppTimer);
                        _ppTimer = setTimeout(function() {
                            if (findPrePostFormCard(container) && !container.querySelector("#ts-pp-waiting-post-panel")) {
                                injectPrePostFollowupPanel(container);
                            }
                        }, 45);
                    }).observe(container, { childList: true, subtree: true });
                }
            }
            return res;
        };
        window.renderTabPrePostTest._wrappedFollowup = true;
    }

    // === HUB UTAMA MENU "BANK SOAL" (COMPACT + ANTI-HILANG SAAT GANTI SUB-TAB) ===
    var _isWrappingHub = false;

    function ensureHubStyles() {
        var old = document.getElementById("ts-bshub-css");
        if (old) old.remove();
        var st = document.createElement("style");
        st.id = "ts-bshub-css";
        st.textContent =
            ".ts-bshub-switcher { display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:10px; margin-bottom:10px; }" +
            ".ts-bshub-card { position:relative; display:flex; align-items:center; gap:10px; text-align:left; padding:8px 12px; border-radius:11px; border:1.5px solid var(--ts-border); background:#FFFFFF; color:var(--ts-brown-dark); cursor:pointer; transition:all 0.16s ease; box-shadow:var(--ts-shadow-sm); font-family:var(--ts-font-body); min-height:0; }" +
            ".ts-bshub-card:hover { border-color:var(--ts-orange); box-shadow:var(--ts-shadow-md); }" +
            ".ts-bshub-ico { width:32px; height:32px; border-radius:9px; background:var(--ts-cream); display:flex; align-items:center; justify-content:center; font-size:16px; flex-shrink:0; }" +
            ".ts-bshub-info { flex:1; min-width:0; }" +
            ".ts-bshub-title { font-family:var(--ts-font-display); font-size:13.5px; font-weight:700; line-height:1.2; display:flex; align-items:center; gap:6px; flex-wrap:wrap; }" +
            ".ts-bshub-desc { font-size:11px; color:var(--ts-muted); margin-top:1px; line-height:1.3; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }" +
            ".ts-bshub-pill { font-size:10px; font-weight:800; padding:2px 8px; border-radius:999px; background:var(--ts-cream); color:var(--ts-brown); flex-shrink:0; white-space:nowrap; }" +
            ".ts-bshub-card.active-latihan { background:linear-gradient(135deg, #4A2B13 0%, #8A4A16 65%, #D97706 100%); border-color:#4A2B13; color:#FFF9F2; box-shadow:0 4px 12px rgba(74,43,19,0.2); }" +
            ".ts-bshub-card.active-prepost { background:linear-gradient(135deg, #0E5A45 0%, #1D9A78 100%); border-color:#0E5A45; color:#FFFFFF; box-shadow:0 4px 12px rgba(14,90,69,0.2); }" +
            ".ts-bshub-card.active-latihan .ts-bshub-ico, .ts-bshub-card.active-prepost .ts-bshub-ico { background:rgba(255,255,255,0.18); }" +
            ".ts-bshub-card.active-latihan .ts-bshub-desc, .ts-bshub-card.active-prepost .ts-bshub-desc { color:rgba(255,255,255,0.88); }" +
            ".ts-bshub-card.active-latihan .ts-bshub-pill { background:#FBC02D; color:#3B220E; }" +
            ".ts-bshub-card.active-prepost .ts-bshub-pill { background:#FFFFFF; color:#0E5A45; }" +
            ".ts-bshub-stage { background:#FFFFFF; border:1.5px solid var(--ts-border); border-top:3px solid #8A4A16; border-radius:14px; padding:12px 14px; box-shadow:var(--ts-shadow-sm); }" +
            ".ts-bshub-stage.is-prepost { border-top-color:#1D9A78; }" +
            "@media (max-width: 700px) { .ts-bshub-switcher { grid-template-columns:1fr; gap:7px; } .ts-bshub-stage { padding:10px; } }";
        document.head.appendChild(st);
    }

    function buildHubSwitcherHtml() {
        var waitingCnt = extractPrePostPendingList().waitingPost.length;
        var isLat = (_hubTab === "latihan");
        return '<div class="ts-bshub-switcher">' +
            '<button type="button" class="ts-bshub-card' + (isLat ? ' active-latihan' : '') + '" onclick="window.tsBankSoalHub.setRoom(\'latihan\')">' +
                '<div class="ts-bshub-ico">📚</div>' +
                '<div class="ts-bshub-info">' +
                    '<div class="ts-bshub-title">Kelola Bank Soal</div>' +
                    '<div class="ts-bshub-desc">Arsip soal latihan, buat paket Pre/Post, &amp; cetak PDF/Word</div>' +
                '</div>' +
                '<span class="ts-bshub-pill">' + (isLat ? '✓ Aktif' : 'Buka →') + '</span>' +
            '</button>' +
            '<button type="button" class="ts-bshub-card' + (!isLat ? ' active-prepost' : '') + '" onclick="window.tsBankSoalHub.setRoom(\'prepost\')">' +
                '<div class="ts-bshub-ico">🎯</div>' +
                '<div class="ts-bshub-info">' +
                    '<div class="ts-bshub-title">Sesi Pre-Test &amp; Post-Test' + (waitingCnt > 0 ? ' <span class="ts-badge ts-badge-red" style="font-size:10px;">' + waitingCnt + '</span>' : '') + '</div>' +
                    '<div class="ts-bshub-desc">Mulai tes siswa, antrean Post-Test, &amp; rekap evaluasi</div>' +
                '</div>' +
                '<span class="ts-bshub-pill">' + (!isLat ? '✓ Aktif' : 'Buka →') + '</span>' +
            '</button>' +
        '</div>';
    }

    function ensureHubShell(container) {
        ensureHubStyles();
        var bodyHost = container.querySelector("#ts-bshub-body");
        var sw = container.querySelector(".ts-bshub-switcher");
        var stage = container.querySelector(".ts-bshub-stage");
        if (!bodyHost || !sw || !stage) {
            _isWrappingHub = true;
            container.innerHTML =
                buildHubSwitcherHtml() +
                '<div class="ts-bshub-stage' + (_hubTab === "prepost" ? ' is-prepost' : '') + '">' +
                    '<div id="ts-bshub-body"></div>' +
                '</div>';
            _isWrappingHub = false;
            bodyHost = container.querySelector("#ts-bshub-body");
        } else {
            var tmp = document.createElement("div");
            tmp.innerHTML = buildHubSwitcherHtml();
            sw.replaceWith(tmp.firstChild);
            stage.classList.toggle("is-prepost", _hubTab === "prepost");
        }
        return bodyHost;
    }

    function bindHubProtectionObserver(portalMain) {
        if (!portalMain || portalMain.getAttribute("data-bshub-obs") === "1") return;
        portalMain.setAttribute("data-bshub-obs", "1");

        new MutationObserver(function() {
            if (_isWrappingHub) return;
            if (!window.tsApp || window.tsApp.getActiveTab() !== "pre-post-test") return;
            if (portalMain.querySelector(".ts-bshub-switcher") || portalMain.querySelector("#rb-room-root")) return;
            if (!portalMain.childNodes || portalMain.childNodes.length === 0) return;

            // Jika sub-tab internal menimpa #portal-main-content langsung, bungkus kembali dengan kartu Hub tanpa merender ulang
            _isWrappingHub = true;
            try {
                ensureHubStyles();
                var frag = document.createDocumentFragment();
                while (portalMain.firstChild) frag.appendChild(portalMain.firstChild);

                var wrapTmp = document.createElement("div");
                wrapTmp.innerHTML =
                    buildHubSwitcherHtml() +
                    '<div class="ts-bshub-stage' + (_hubTab === "prepost" ? ' is-prepost' : '') + '">' +
                        '<div id="ts-bshub-body"></div>' +
                    '</div>';

                var bodyEl = wrapTmp.querySelector("#ts-bshub-body");
                bodyEl.appendChild(frag);
                while (wrapTmp.firstChild) portalMain.appendChild(wrapTmp.firstChild);

                if (_hubTab === "prepost") {
                    setTimeout(function() { injectPrePostFollowupPanel(bodyEl); }, 25);
                }
            } finally {
                _isWrappingHub = false;
            }
        }).observe(portalMain, { childList: true });
    }

    // Arahkan pemanggilan ulang window.renderTabBankSoal & window.renderTabPrePostTest ke #ts-bshub-body saat sedang di tab Bank Soal
    if (typeof window.renderTabBankSoal === "function" && !window.renderTabBankSoal._hubRedirected) {
        var _origBS = window.renderTabBankSoal;
        window.renderTabBankSoal = function(container) {
            if (container && container.id === "portal-main-content" && window.tsApp && window.tsApp.getActiveTab() === "pre-post-test") {
                _hubTab = "latihan";
                var bodyHost = ensureHubShell(container);
                return _origBS.call(this, bodyHost);
            }
            return _origBS.apply(this, arguments);
        };
        window.renderTabBankSoal._hubRedirected = true;
    }

    if (typeof window.renderTabPrePostTest === "function" && !window.renderTabPrePostTest._hubRedirected) {
        var _origPP = window.renderTabPrePostTest;
        window.renderTabPrePostTest = function(container) {
            if (container && container.id === "portal-main-content" && window.tsApp && window.tsApp.getActiveTab() === "pre-post-test") {
                _hubTab = "prepost";
                var bodyHost = ensureHubShell(container);
                return _origPP.call(this, bodyHost);
            }
            return _origPP.apply(this, arguments);
        };
        window.renderTabPrePostTest._hubRedirected = true;
    }

    window.tsBankSoalHub = {
        setRoom: function(room) {
            _hubTab = (room === "prepost") ? "prepost" : "latihan";
            var cont = document.getElementById("portal-main-content");
            if (cont && window.tsApp && window.tsApp.getActiveTab() === "pre-post-test") {
                window.renderTabBankSoalHub(cont);
            }
        }
    };

    window.renderTabBankSoalHub = function(container) {
        if (!container) return;
        bindHubProtectionObserver(container);
        var bodyHost = ensureHubShell(container);
        if (!bodyHost) return;

        if (_hubTab === "prepost") {
            if (typeof window.renderTabPrePostTest === "function") window.renderTabPrePostTest(bodyHost);
        } else {
            if (typeof window.renderTabBankSoal === "function") window.renderTabBankSoal(bodyHost);
        }
    };
})();