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
        var cont = document.getElementById("portal-main-content");
        if (cont) window.renderTabBankSoal(cont);
    }

    function rerenderPrePost() {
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
                    '<div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:8px;">' +
                        '<span class="ts-text-muted" style="font-size:11.5px;">Format: <b>Soal:</b>, Opsi <b>A. - E.</b>, <b>Tipe: IS / Essay</b>, <b>Kunci:</b>, <b>Pembahasan:</b> (Pisahkan dengan <code>---</code>)</span>' +
                        '<button type="button" class="ts-btn ts-btn-gold ts-btn-xs" onclick="window.tsBankSoal.copyAiPrompt(\'f-bs-kelas\',\'f-bs-mapel\',\'f-bs-bab\',\'f-bs-level\')">🤖 Salin Prompt Buat Soal ke AI</button>' +
                    '</div>' +
                    '<textarea id="f-bs-raw" class="ts-textarea" rows="11" placeholder="Paste soal Pilihan Ganda, PG Kompleks, Isian Singkat, atau Essay di sini..." required style="font-family:monospace; font-size:12.5px;">' + esc(rawSoal) + '</textarea>' +
                    '<button type="submit" class="ts-btn ts-w-full" style="margin-top:12px; background:#8e44ad; color:#fff; padding:12px; font-size:14px;">' + (item ? 'Simpan Perubahan 💾' : 'Arsipkan 💾') + '</button>' +
                '</form>';

            window.tsApp.openDynamicModal(item ? ("✏️ Edit Arsip Soal (" + selLvl + ")") : "📥 Arsip Bank Soal", html, 680);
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
                    '<div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:8px;">' +
                        '<span class="ts-text-muted" style="font-size:11.5px;">Paket soal ini akan muncul di ruang <b>Pre-Test &amp; Post-Test</b>.</span>' +
                        '<button type="button" class="ts-btn ts-btn-gold ts-btn-xs" onclick="window.tsBankSoal.copyAiPrompt(\'f-pp-kelas\',\'f-pp-mapel\',\'f-pp-judul\',\'\')">🤖 Salin Prompt Buat Soal ke AI</button>' +
                    '</div>' +
                    '<textarea id="f-pp-raw" class="ts-textarea" rows="11" placeholder="Paste soal untuk Pre-Test & Post-Test di sini..." required style="font-family:monospace; font-size:12.5px;">' + esc(rawSoal) + '</textarea>' +
                    '<button type="submit" class="ts-btn ts-btn-primary ts-w-full" style="margin-top:12px; padding:12px; font-size:14px;">💾 Simpan Paket Soal Pre-Test &amp; Post-Test</button>' +
                '</form>';

            window.tsApp.openDynamicModal(item ? "✏️ Edit Soal Pre-Test & Post-Test" : "🎯 Buat Soal Pre-Test & Post-Test", html, 680);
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

        // --- CETAK PDF & EXPORT WORD ---
        exportBabDocument: function(format, kelas, mapel, bab, prePostId) {
            var gabungan = [];
            var judulDoc = "";

            if (prePostId) {
                var pkt = (window.tsDB.get("bankPrePost") || {})[prePostId];
                if (!pkt) return;
                gabungan = pkt.soal || [];
                judulDoc = pkt.judul + " (" + pkt.mapel + " - " + pkt.kelas + ")";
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
            var esc = window.tsApp.escapeHtml;

            var itemsHtml = gabungan.map(function(q, i) {
                var qTxt = stripHashSymbols(q.question);
                if (q.type === "IS" && qTxt.indexOf("....") === -1) qTxt += " ....";
                if (q.type === "Essay") qTxt += "<br>............................................................................................................";
                var opts = "";
                if (q.options && q.options.length > 0 && q.type !== "IS" && q.type !== "Essay") {
                    opts = q.options.map(function(o) {
                        return '<div style="padding-left:14px; font-size:11pt;">' + esc(o.label) + '. ' + stripHashSymbols(o.text) + '</div>';
                    }).join("");
                }
                return '<div style="margin-bottom:11pt; break-inside:avoid;"><div style="font-size:11pt;"><b>' + (i + 1) + '.</b> ' + qTxt + '</div>' + opts + '</div>';
            }).join("");

            var kop = (window.tsPdf && typeof window.tsPdf.buildPdfKop === "function")
                ? window.tsPdf.buildPdfKop("LEMBAR EVALUASI & LATIHAN")
                : '<h2 style="text-align:center;">TRIKA SENTIA LEARNING CENTRE</h2>';

            var sheetHtml =
                '<div class="pdf-sheet">' +
                    kop +
                    '<div style="text-align:center; margin-bottom:12px;">' +
                        '<h3 style="margin:0; font-size:15.5px; color:#5C371C; text-transform:uppercase;">' + esc(judulDoc) + '</h3>' +
                        '<div style="font-size:11.5px; color:#6E5A4B;">Jumlah Soal: ' + gabungan.length + ' Butir</div>' +
                    '</div>' +
                    '<table class="pdf-table" style="margin-bottom:14px;"><tr><th style="width:16%;">Nama Siswa</th><td style="width:34%;"></td><th style="width:16%;">Tanggal</th><td></td></tr></table>' +
                    '<div style="column-count:2; column-gap:22px;">' + itemsHtml + '</div>' +
                '</div>';

            if (format === "word") {
                var wordDoc = '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8"><title>' + esc(judulDoc) + '</title></head><body>' + sheetHtml + '</body></html>';
                var blob = new Blob(["\ufeff", wordDoc], { type: "application/msword" });
                var url = URL.createObjectURL(blob);
                var a = document.createElement("a");
                a.href = url;
                a.download = judulDoc.replace(/[^a-zA-Z0-9]/g, "_") + ".doc";
                document.body.appendChild(a); a.click(); document.body.removeChild(a);
                return;
            }

            if (window.tsPdf && typeof window.tsPdf.openPrintPreviewModal === "function") {
                window.tsPdf.openPrintPreviewModal("🖨️ Preview PDF Soal", sheetHtml, "Soal_" + judulDoc.replace(/[^a-zA-Z0-9]/g, "_"));
            }
        }
    };

    // --- 3. RENDERER RUANG BANK SOAL (KARTU BAB SEPERTI FOTO) ---
    window.renderTabBankSoal = function(container) {
        if (!container) return;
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