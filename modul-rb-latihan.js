/* =========================================================================
   TRIKA SENTIA — RUANG LATIHAN PER-TP 2 KOLOM HYBRID (KHUSUS MENGAJAR TUTOR)
   File: modul-rb-latihan.js
   - Kiri: Dropdown kartu Sub Bab -> Daftar TP
   - Kanan: Kartu Paket Soal Hybrid (Kustom rbLatihanTp + Auto-Link Bank Soal)
   - Runner Soal In-Place: Mode 1 Slide (geser kiri/kanan) & Mode Semua,
     pembahasan langsung tampil otomatis setelah soal dijawab, plus Cetak PDF/Word
   - Editor Kartu Soal (semua staf bisa buat/edit): Daftar Soal, Tarik dari
     Bank Soal, Tarik dari Pre/Post Test, & Tulis/Paste Teks + Prompt AI
   ========================================================================= */

(function() {
    "use strict";

    var _state = {
        active: false,
        rootSlug: "",
        rootTitle: "",
        expandedSubs: {},
        selectedTpUid: "",
        manageMode: false,
        quizSession: null, // { tpObj, card, soal, statusJawab, hasilBenar, jawaban, drafts, bahasOpen, skor, viewMode, focusIdx, filterMode, finished }
        editor: null       // { tpObj, cardId, title, level, desc, soal, tab, impBank, impBankPicked, impPpId, impPpPicked }
    };

    var _swipeStartX = 0;
    var _swipeStartY = 0;

    function esc(s) {
        return window.tsApp ? window.tsApp.escapeHtml(s) : String(s === undefined || s === null ? "" : s)
            .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    }

    function escJs(s) {
        return window.tsApp ? window.tsApp.escapeJsStr(s) : String(s === undefined || s === null ? "" : s)
            .replace(/\\/g, "\\\\").replace(/'/g, "\\'");
    }

    function stripHash(str) {
        return String(str === undefined || str === null ? "" : str)
            .replace(/^\s*#{1,6}\s*/gm, "")
            .replace(/#{2,}/g, "")
            .trim();
    }

    function getLatihanMap() {
        var m = window.tsDB ? window.tsDB.get("rbLatihanTp") : {};
        return (m && typeof m === "object") ? m : {};
    }

    function saveLatihanMap(map) {
        if (window.tsDB) window.tsDB.set("rbLatihanTp", map);
    }

    function ringkasTopik(teks) {
        if (window.tsRuangBelajar && typeof window.tsRuangBelajar.ringkasTopikDariTP === "function") {
            return window.tsRuangBelajar.ringkasTopikDariTP(teks);
        }
        return String(teks || "").trim();
    }

    // =========================================================================
    // 1. NORMALISASI, PARSER, & SERIALIZER SOAL
    // =========================================================================
    function normQuestion(rawQ) {
        if (!rawQ || typeof rawQ !== "object") return null;
        var qText = stripHash(rawQ.question || rawQ.soal || "").replace(/^soal\s*:\s*/i, "").trim();
        if (!qText) return null;

        var rawOpts = Array.isArray(rawQ.options) ? rawQ.options : Object.values(rawQ.options || {});
        var opts = rawOpts.map(function(o, i) {
            if (typeof o === "object" && o !== null) {
                return { label: String(o.label || String.fromCharCode(65 + i)).toUpperCase().trim(), text: stripHash(o.text || "") };
            }
            return { label: String.fromCharCode(65 + i), text: stripHash(o || "").replace(/^[A-Ea-e][\.\)]\s*/, "") };
        }).filter(function(o) { return o.text !== ""; });

        var tRaw = String(rawQ.type || rawQ.tipe || "PG").toUpperCase().trim();
        var type = "PG";
        if (tRaw.indexOf("PGK") !== -1 || tRaw.indexOf("KOMPLEKS") !== -1) type = "PGK";
        else if (tRaw === "ESSAY" || tRaw === "ESAI" || tRaw === "URAIAN") type = "Essay";
        else if (tRaw === "IS" || tRaw === "ISIAN" || tRaw === "SHORT_ANSWER" || opts.length === 0) type = "IS";

        var rawCorr = rawQ.correct !== undefined ? rawQ.correct : (rawQ.correctAnswers || rawQ.kunci || []);
        if (typeof rawCorr === "string") rawCorr = type === "IS" ? rawCorr.split("|") : [rawCorr];
        else if (!Array.isArray(rawCorr)) rawCorr = Object.values(rawCorr || {});

        var correct = [];
        if (type === "IS") {
            rawCorr.forEach(function(k) {
                String(k || "").split("|").forEach(function(part) {
                    var cl = stripHash(part);
                    if (cl) correct.push(cl);
                });
            });
        } else if (type === "Essay") {
            correct = rawCorr.map(stripHash).filter(Boolean);
        } else {
            var letters = [];
            rawCorr.forEach(function(k) {
                String(k || "").toUpperCase().split(/[,|;\s]+/).forEach(function(tok) {
                    var ch = tok.replace(/[^A-F]/g, "").charAt(0);
                    if (ch && letters.indexOf(ch) === -1) letters.push(ch);
                });
            });
            if (letters.length > 1) type = "PGK";
            correct = letters.length > 0 ? letters.sort() : ["A"];
        }

        return {
            type: type,
            question: qText,
            options: opts,
            correct: correct,
            explanation: stripHash(rawQ.explanation || rawQ.pembahasan || "")
        };
    }

    function parseRawQuestions(rawText) {
        var cleaned = stripHash(rawText);
        if (window.tsRuangBelajar && typeof window.tsRuangBelajar.parseRawQuestions === "function") {
            return window.tsRuangBelajar.parseRawQuestions(cleaned).map(normQuestion).filter(Boolean);
        }
        return [];
    }

    function serializeQuestions(arr) {
        if (window.tsRuangBelajar && typeof window.tsRuangBelajar.serializeQuestions === "function") {
            return window.tsRuangBelajar.serializeQuestions(arr || []);
        }
        return "";
    }

    // =========================================================================
    // 2. HYBRID DATA SOURCE: KARTU KUSTOM (rbLatihanTp) + AUTO-LINK BANK SOAL
    // =========================================================================
    function getAutoBankCardsForTp(tpObj) {
        if (!tpObj || !window.tsDB) return [];
        var bank = window.tsDB.get("bankSoal") || {};
        var tpKode = !tpObj.isFallback ? String(tpObj.kode || "").trim() : "";
        var tpSlug = String(tpObj.slug || "").trim().toLowerCase();
        var babLow = String(tpObj.babTitle || "").trim().toLowerCase();
        var topikLow = ringkasTopik(tpObj.teks || "").trim().toLowerCase();
        var subLow = String(tpObj.subTitle || "").trim().toLowerCase();

        var matches = [];
        Object.keys(bank).forEach(function(k) {
            var it = bank[k];
            if (!it || !Array.isArray(it.soal) || it.soal.length === 0) return;

            var hit = false;
            var itSlug = String(it.sourceSlug || "").trim().toLowerCase();
            var itKode = String(it.tpKode || "").trim();
            var itBab = String(it.bab || "").trim().toLowerCase();
            var itTopik = String(it.topik || "").trim().toLowerCase();

            if (tpKode && itKode && itKode === tpKode && ((itSlug && itSlug === tpSlug) || (babLow && itBab === babLow))) {
                hit = true;
            } else if (!tpKode && itSlug && itSlug === tpSlug) {
                hit = true;
            } else if (babLow && itBab === babLow && topikLow && itTopik && (itTopik === topikLow || itTopik === subLow)) {
                hit = true;
            }

            if (hit) {
                var lvl = String(it.kesulitan || "LOTS").toUpperCase();
                matches.push({
                    id: "bank_" + k,
                    _bankKey: k,
                    _isAutoBank: true,
                    title: (it.topik && it.topik !== "Umum" ? it.topik : it.bab) + " (" + lvl + ")",
                    level: lvl,
                    desc: "Tersinkron otomatis dari Bank Soal (" + (it.kelas || "Umum") + " • " + (it.mapel || "-") + ")",
                    soal: it.soal.map(normQuestion).filter(Boolean)
                });
            }
        });

        var order = { LOTS: 1, MOTS: 2, HOTS: 3 };
        matches.sort(function(a, b) { return (order[a.level] || 9) - (order[b.level] || 9); });
        return matches;
    }

    function getAllCardsForTp(tpObj) {
        if (!tpObj) return [];
        var customRaw = getLatihanMap()[tpObj.uid];
        var customList = Array.isArray(customRaw) ? customRaw.filter(Boolean).map(function(c) {
            return Object.assign({}, c, {
                _isAutoBank: false,
                soal: Array.isArray(c.soal) ? c.soal.map(normQuestion).filter(Boolean) : []
            });
        }) : [];
        var autoList = getAutoBankCardsForTp(tpObj);
        return customList.concat(autoList);
    }

    function countCardsForTp(tpObj) {
        return getAllCardsForTp(tpObj).length;
    }

    // =========================================================================
    // 3. PENGELOMPOKAN SUB BAB -> TP DARI KATALOG TREE
    // =========================================================================
    function buildGroupsFromNode(node) {
        if (!node) return [];
        var groups = [];
        var collectFn = (window.tsRbKatalog && typeof window.tsRbKatalog.collectTpsInNode === "function")
            ? window.tsRbKatalog.collectTpsInNode
            : function(n, acc) {
                if (Array.isArray(n.tps)) n.tps.forEach(function(t) { acc.push(t); });
                if (Array.isArray(n.children)) n.children.forEach(function(c) { collectFn(c, acc); });
                return acc;
            };

        if (Array.isArray(node.tps) && node.tps.length > 0) {
            groups.push({ key: node.slug + "__self", title: node.title, slug: node.slug, tps: node.tps.slice() });
        }
        (node.children || []).forEach(function(ch, idx) {
            var tps = [];
            collectFn(ch, tps);
            groups.push({ key: ch.slug || ("sub_" + idx), title: ch.title, slug: ch.slug, tps: tps });
        });
        return groups;
    }

    function findTargetBabNodeForSlug(tree, slug) {
        var foundNode = window.tsRbKatalog ? window.tsRbKatalog.findNodeBySlug(tree, slug) : null;
        if (!foundNode) return null;

        // Jika node yang diklik adalah Sub Bab (di bawah Bab), naik 1 tingkat ke Bab induknya agar panel kiri menampilkan semua Sub Bab dalam Bab tersebut
        function findParentBab(nodes, targetSlug, currentBab) {
            for (var i = 0; i < (nodes || []).length; i++) {
                var n = nodes[i];
                var nextBab = n.isBabNode ? n : currentBab;
                if (n.slug === targetSlug) return nextBab || n;
                if (n.children && n.children.length > 0) {
                    var res = findParentBab(n.children, targetSlug, nextBab);
                    if (res) return res;
                }
            }
            return null;
        }
        return findParentBab(tree, slug, null) || foundNode;
    }

    function findTpInGroups(groups, tpUid) {
        for (var i = 0; i < groups.length; i++) {
            var hit = (groups[i].tps || []).find(function(t) { return t.uid === tpUid; });
            if (hit) return hit;
        }
        return null;
    }

    // =========================================================================
    // 4. CSS RUANG LATIHAN 2-KOLOM & RUNNER IN-PLACE
    // =========================================================================
    function injectStyles() {
        if (document.getElementById("ts-rb-latihan-css")) return;
        var st = document.createElement("style");
        st.id = "ts-rb-latihan-css";
        st.textContent =
            ".rbl-wrap { flex:1; min-height:0; overflow-y:auto; padding:18px 22px 40px; max-width:1240px; width:100%; margin:0 auto; box-sizing:border-box; }" +
            ".rbl-split { display:grid; grid-template-columns:335px minmax(0, 1fr); gap:18px; align-items:start; }" +
            ".rbl-pane { background:#FFFFFF; border:1.5px solid #E2E8F0; border-radius:16px; padding:15px; box-shadow:0 4px 16px rgba(15,23,42,0.06); box-sizing:border-box; }" +
            "#rb-katalog-overlay.is-dark .rbl-pane { background:#1E293B; border-color:#334155; color:#F8FAFC; }" +
            ".rbl-pane-hdr { font-size:13px; font-weight:800; color:#072531; margin-bottom:10px; padding-bottom:8px; border-bottom:1.5px solid #F1F5F9; display:flex; justify-content:space-between; align-items:center; gap:6px; }" +
            "#rb-katalog-overlay.is-dark .rbl-pane-hdr { color:#F8FAFC; border-bottom-color:#334155; }" +
            ".rbl-sub-list { display:flex; flex-direction:column; gap:8px; max-height:70vh; overflow-y:auto; padding-right:2px; }" +
            ".rbl-sub-card { border:1.5px solid #E2E8F0; border-radius:12px; overflow:hidden; background:#F8FAFC; }" +
            ".rbl-sub-card.is-open { border-color:var(--ts-orange); background:#FFFFFF; }" +
            "#rb-katalog-overlay.is-dark .rbl-sub-card { background:#0F172A; border-color:#334155; }" +
            ".rbl-sub-head { width:100%; border:none; background:transparent; padding:10px 11px; display:flex; align-items:center; gap:9px; cursor:pointer; font-family:inherit; text-align:left; }" +
            ".rbl-sub-num { width:26px; height:26px; border-radius:8px; background:#072531; color:#FBC02D; font-size:11.5px; font-weight:800; display:flex; align-items:center; justify-content:center; flex-shrink:0; }" +
            ".rbl-sub-title { font-size:12.5px; font-weight:800; color:#0F172A; line-height:1.3; }" +
            "#rb-katalog-overlay.is-dark .rbl-sub-title { color:#F8FAFC; }" +
            ".rbl-sub-tps { display:flex; flex-direction:column; gap:5px; padding:6px 8px 9px; border-top:1px dashed #E2E8F0; background:#F8FAFC; }" +
            "#rb-katalog-overlay.is-dark .rbl-sub-tps { background:#0F172A; border-top-color:#334155; }" +
            ".rbl-tp-btn { width:100%; border:1px solid #E2E8F0; background:#FFFFFF; border-radius:9px; padding:7px 9px; display:flex; align-items:center; gap:7px; cursor:pointer; font-family:inherit; text-align:left; transition:0.14s; }" +
            ".rbl-tp-btn:hover { border-color:var(--ts-orange); background:#FFF9F2; }" +
            ".rbl-tp-btn.is-active { background:var(--ts-orange); border-color:var(--ts-orange); color:#FFFFFF; }" +
            "#rb-katalog-overlay.is-dark .rbl-tp-btn:not(.is-active) { background:#1E293B; border-color:#475569; color:#F8FAFC; }" +
            ".rbl-tp-code { background:#E0F2FE; color:#0369A1; font-size:10.5px; font-weight:900; padding:2px 7px; border-radius:6px; flex-shrink:0; }" +
            ".rbl-tp-btn.is-active .rbl-tp-code { background:rgba(255,255,255,0.22); color:#FFFFFF; }" +
            ".rbl-tp-txt { flex:1; min-width:0; font-size:11.5px; font-weight:700; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }" +
            ".rbl-tp-cnt { min-width:20px; height:20px; padding:0 5px; border-radius:999px; background:#E2E8F0; color:#475569; font-size:10px; font-weight:800; display:inline-flex; align-items:center; justify-content:center; flex-shrink:0; }" +
            ".rbl-tp-cnt.has-q { background:#DCFCE7; color:#15803D; }" +
            ".rbl-tp-btn.is-active .rbl-tp-cnt { background:#FFFFFF; color:#5C371C; }" +

            /* GRID KARTU PAKET SOAL (KANAN) */
            ".rbl-cards-grid { display:grid; grid-template-columns:repeat(auto-fill, minmax(260px, 1fr)); gap:12px; }" +
            ".rbl-qcard { background:#FFFDF9; border:1.5px solid #E2E8F0; border-radius:14px; padding:14px; display:flex; flex-direction:column; gap:8px; transition:0.15s; }" +
            ".rbl-qcard:hover { transform:translateY(-2px); border-color:var(--ts-orange); box-shadow:0 8px 20px rgba(245,138,31,0.12); background:#FFFFFF; }" +
            "#rb-katalog-overlay.is-dark .rbl-qcard { background:#0F172A; border-color:#334155; }" +
            ".rbl-lvl-pill { font-size:10px; font-weight:900; padding:2px 8px; border-radius:999px; color:#FFFFFF; }" +
            ".rbl-lvl-pill.lots { background:#16A34A; }" +
            ".rbl-lvl-pill.mots { background:#D97706; }" +
            ".rbl-lvl-pill.hots { background:#DC2626; }" +
            ".rbl-lvl-pill.mix  { background:#7C3AED; }" +

            /* RUNNER SOAL IN-PLACE (1 SLIDE & DAFTAR) */
            ".rbl-runner { max-width:860px; margin:0 auto; display:flex; flex-direction:column; gap:12px; }" +
            ".rbl-run-bar { background:#FFFFFF; border:1.5px solid #CBD5E1; border-radius:14px; padding:12px 15px; display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; }" +
            "#rb-katalog-overlay.is-dark .rbl-run-bar, #rb-katalog-overlay.is-dark .rbl-qbox, #rb-katalog-overlay.is-dark .rbl-foot-nav { background:#1E293B; border-color:#334155; color:#F8FAFC; }" +
            ".rbl-nums-row { display:flex; gap:5px; flex-wrap:wrap; }" +
            ".rbl-num-btn { min-width:32px; height:32px; padding:0 6px; border-radius:9px; border:1.5px solid #CBD5E1; background:#FFFFFF; color:#334155; font-size:12px; font-weight:800; cursor:pointer; }" +
            ".rbl-num-btn.is-cur { background:var(--ts-orange); border-color:var(--ts-orange); color:#FFFFFF; box-shadow:0 0 0 3px rgba(245,138,31,0.22); }" +
            ".rbl-num-btn.is-ok { background:#DCFCE7; border-color:#16A34A; color:#15803D; }" +
            ".rbl-num-btn.is-err { background:#FEE2E2; border-color:#DC2626; color:#B91C1C; }" +
            ".rbl-num-btn.is-info { background:#F3E8FF; border-color:#9333EA; color:#6B21A8; }" +
            ".rbl-qbox { background:#FFFFFF; border:1.5px solid #E2E8F0; border-left:4px solid var(--ts-orange); border-radius:15px; padding:20px 22px; box-shadow:0 4px 16px rgba(15,23,42,0.06); }" +
            ".rbl-qtext { font-size:16.5px; font-weight:600; color:#0F172A; line-height:1.55; margin-bottom:15px; }" +
            "#rb-katalog-overlay.is-dark .rbl-qtext { color:#F8FAFC; }" +
            ".rbl-qtext img, .rbl-opt-txt img, .rbl-bahas img { max-width:100%; height:auto; border-radius:8px; margin:6px 0; }" +
            ".rbl-opt { width:100%; border:1.5px solid #CBD5E1; background:#FFFFFF; border-radius:11px; padding:11px 14px; display:flex; align-items:flex-start; gap:10px; font-family:inherit; font-size:14.5px; color:#1E293B; cursor:pointer; text-align:left; transition:0.14s; }" +
            ".rbl-opt:hover:not(:disabled) { border-color:var(--ts-orange); background:#FFF9F2; }" +
            ".rbl-opt:disabled { cursor:not-allowed; }" +
            ".rbl-opt.is-picked { border-color:#0284C7; background:#E0F2FE; font-weight:700; }" +
            ".rbl-opt.is-ok { background:#DCFCE7 !important; border-color:#16A34A !important; color:#14532D !important; font-weight:800; }" +
            ".rbl-opt.is-err { background:#FEE2E2 !important; border-color:#DC2626 !important; color:#7F1D1D !important; font-weight:800; }" +
            ".rbl-opt.is-dim { opacity:0.58; }" +
            ".rbl-opt-key { width:26px; height:26px; border-radius:7px; background:#F1F5F9; border:1px solid #CBD5E1; color:#334155; font-size:12px; font-weight:800; display:inline-flex; align-items:center; justify-content:center; flex-shrink:0; }" +
            ".rbl-opt.is-ok .rbl-opt-key { background:#16A34A; border-color:#16A34A; color:#FFFFFF; }" +
            ".rbl-opt.is-err .rbl-opt-key { background:#DC2626; border-color:#DC2626; color:#FFFFFF; }" +
            ".rbl-bahas { margin-top:12px; padding:13px 15px; background:#FFFDF5; border:1px solid #FDE68A; border-left:4px solid #8E44AD; border-radius:10px; font-size:13.5px; color:#1E293B; line-height:1.55; }" +
            ".rbl-foot-nav { display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; background:#FFFFFF; border:1.5px solid #CBD5E1; border-radius:13px; padding:10px 14px; }" +

            /* EDITOR MODAL HELPER */
            ".rbl-ed-list { display:flex; flex-direction:column; gap:7px; max-height:290px; overflow-y:auto; padding-right:3px; }" +
            ".rbl-ed-row { display:flex; align-items:flex-start; gap:9px; padding:9px 11px; border:1px solid #E2E8F0; border-radius:10px; background:#F8FAFC; font-size:12.5px; }" +
            ".rbl-ed-row.picked { border-color:var(--ts-orange); background:#FFF9F2; }" +

            "@media (max-width: 860px) { .rbl-wrap { padding:12px 10px 32px; } .rbl-split { grid-template-columns:1fr; } .rbl-sub-list { max-height:34vh; } .rbl-qbox { padding:15px 14px; } .rbl-qtext { font-size:14.5px; } }";
        document.head.appendChild(st);
    }

    // =========================================================================
    // 5. RENDER OVERLAY LATIHAN (2-KOLOM & RUNNER IN-PLACE)
    // =========================================================================
    function renderOverlayShell() {
        injectStyles();
        var ov = document.getElementById("rb-katalog-overlay");
        if (!ov) return;

        var isDark = Boolean(document.getElementById("rb-room-root") && document.getElementById("rb-room-root").classList.contains("is-dark"));
        ov.classList.toggle("is-dark", isDark);

        var inRunner = Boolean(_state.quizSession);
        var backBtnHtml = inRunner
            ? '<button type="button" class="rbk-back-btn" onclick="window.tsRbLatihan.backToCards()">← Pilihan Paket Soal</button>'
            : '<button type="button" class="rbk-back-btn" onclick="window.tsRbLatihan.backToKatalog()">← Kembali ke Katalog</button>';

        var manageBtnHtml = !inRunner
            ? '<button type="button" class="rbk-back-btn" style="' + (_state.manageMode ? 'background:#F58A1F; border-color:#F58A1F;' : '') + '" onclick="window.tsRbLatihan.toggleManageMode()">' + (_state.manageMode ? '✅ Selesai Kelola' : '✏️ Kelola Kartu Soal') + '</button>'
            : '';

        ov.innerHTML =
            '<div class="rbk-topbar">' +
                '<div class="rbk-tb-left">' +
                    backBtnHtml +
                    '<div class="rbk-bc-trail">' +
                        '<button type="button" class="rbk-bc-btn" onclick="window.tsRbKatalog.jumpBreadcrumb(-1)">🧭 Katalog</button>' +
                        '<span style="opacity:0.5;">›</span>' +
                        '<span class="rbk-bc-btn is-cur">📝 Latihan: ' + esc(_state.rootTitle || "Materi") + '</span>' +
                    '</div>' +
                '</div>' +
                '<div style="display:flex; align-items:center; gap:7px; flex-shrink:0;">' +
                    manageBtnHtml +
                    '<button type="button" class="rbk-close-btn" onclick="window.tsRbKatalog.closeOverlay()">✕ Tutup</button>' +
                '</div>' +
            '</div>' +
            '<div class="rbl-wrap" id="rbl-wrap-body"></div>';

        if (inRunner) renderRunnerBody();
        else renderSplitBody();
    }

    function renderSplitBody() {
        var host = document.getElementById("rbl-wrap-body");
        if (!host) return;

        var tree = window.tsRbKatalog ? window.tsRbKatalog.buildCurriculumTree() : [];
        var rootNode = window.tsRbKatalog ? window.tsRbKatalog.findNodeBySlug(tree, _state.rootSlug) : null;
        if (!rootNode) {
            host.innerHTML = '<div class="portal-empty-box">Data Bab / Ruang tidak ditemukan.</div>';
            return;
        }

        var groups = buildGroupsFromNode(rootNode);
        var activeTp = findTpInGroups(groups, _state.selectedTpUid);
        if (!activeTp) {
            var firstGrp = groups.find(function(g) { return g.tps.length > 0; });
            if (firstGrp && firstGrp.tps[0]) {
                activeTp = firstGrp.tps[0];
                _state.selectedTpUid = activeTp.uid;
                _state.expandedSubs[firstGrp.key] = true;
            }
        }

        // Kolom Kiri: Dropdown Sub Bab -> TP
        var leftHtml = groups.map(function(grp, gIdx) {
            var isOpen = Boolean(_state.expandedSubs[grp.key]);
            var totCards = grp.tps.reduce(function(sum, tp) { return sum + countCardsForTp(tp); }, 0);

            var tpsHtml = isOpen
                ? '<div class="rbl-sub-tps">' +
                    (grp.tps.length === 0
                        ? '<div class="ts-text-muted" style="font-size:11px; text-align:center; padding:6px;">Belum ada TP.</div>'
                        : grp.tps.map(function(tp) {
                            var isSel = tp.uid === _state.selectedTpUid;
                            var cnt = countCardsForTp(tp);
                            return '<button type="button" class="rbl-tp-btn' + (isSel ? " is-active" : "") + '" onclick="window.tsRbLatihan.selectTp(\'' + escJs(tp.uid) + '\')">' +
                                '<span class="rbl-tp-code">' + esc(tp.kode) + '</span>' +
                                '<span class="rbl-tp-txt" title="' + esc(tp.teks) + '">' + esc(tp.teks) + '</span>' +
                                '<span class="rbl-tp-cnt' + (cnt > 0 ? " has-q" : "") + '">' + cnt + '</span>' +
                            '</button>';
                        }).join("")) +
                  '</div>'
                : "";

            return '<div class="rbl-sub-card' + (isOpen ? " is-open" : "") + '">' +
                '<button type="button" class="rbl-sub-head" onclick="window.tsRbLatihan.toggleSub(\'' + escJs(grp.key) + '\')">' +
                    '<div class="rbl-sub-num">' + (gIdx + 1) + '</div>' +
                    '<div style="flex:1; min-width:0;">' +
                        '<div class="rbl-sub-title">' + esc(grp.title) + '</div>' +
                        '<div class="ts-text-muted" style="font-size:10.5px;">' + grp.tps.length + ' TP • ' + totCards + ' Paket Soal</div>' +
                    '</div>' +
                    '<span style="font-size:14px; font-weight:900; color:#64748B;">' + (isOpen ? "▾" : "▸") + '</span>' +
                '</button>' +
                tpsHtml +
            '</div>';
        }).join("");

        // Kolom Kanan: Kartu Paket Soal Hybrid untuk TP terpilih
        var rightHtml = "";
        if (!activeTp) {
            rightHtml = '<div class="portal-empty-box">Pilih salah satu TP di kolom kiri untuk membuka paket latihan soal.</div>';
        } else {
            var cards = getAllCardsForTp(activeTp);
            var tpUidJs = escJs(activeTp.uid);
            var tpSlugJs = escJs(activeTp.slug);
            var tpKodeJs = escJs(activeTp.isFallback ? "" : activeTp.kode);

            var cardsBody = cards.length === 0
                ? '<div class="portal-empty-box" style="padding:32px 16px;">' +
                    '<div style="font-size:36px; margin-bottom:6px;">📝</div>' +
                    '<div style="font-size:15px; font-weight:800; color:var(--ts-brown-dark); margin-bottom:4px;">Belum Ada Paket Latihan untuk TP ' + esc(activeTp.kode) + '</div>' +
                    '<div class="ts-text-muted" style="max-width:440px; margin:0 auto 14px;">Buat kartu latihan khusus TP ini — Anda bisa menarik soal dari <b>Bank Soal</b>, <b>Pre/Post Test</b>, atau langsung tulis/paste soal baru.</div>' +
                    '<button type="button" class="ts-btn ts-btn-primary ts-btn-sm" onclick="window.tsRbLatihan.openEditorModal(\'' + tpUidJs + '\', \'\')">➕ Buat Kartu Latihan Pertama</button>' +
                  '</div>'
                : '<div class="rbl-cards-grid">' + cards.map(function(c) {
                    var cnt = Array.isArray(c.soal) ? c.soal.length : 0;
                    var lvUp = String(c.level || "LOTS").toUpperCase();
                    var lvCls = lvUp === "HOTS" ? "hots" : (lvUp === "MOTS" ? "mots" : (lvUp === "CAMPURAN" ? "mix" : "lots"));
                    var cIdJs = escJs(c.id);

                    var editBtns = (!c._isAutoBank && _state.manageMode)
                        ? '<div style="margin-left:auto; display:flex; gap:4px;">' +
                            '<button type="button" class="ts-btn ts-btn-gold ts-btn-xs" title="Edit Kartu" onclick="window.tsRbLatihan.openEditorModal(\'' + tpUidJs + '\',\'' + cIdJs + '\')">✏️</button>' +
                            '<button type="button" class="ts-btn ts-btn-danger ts-btn-xs" title="Hapus Kartu" onclick="window.tsRbLatihan.deleteCard(\'' + tpUidJs + '\',\'' + cIdJs + '\')">🗑️</button>' +
                          '</div>'
                        : (c._isAutoBank
                            ? '<span class="ts-badge ts-badge-blue" style="margin-left:auto; font-size:9.5px;">🔗 Bank Soal</span>'
                            : '');

                    return '<div class="rbl-qcard">' +
                        '<div style="display:flex; align-items:center; gap:5px; flex-wrap:wrap;">' +
                            '<span class="rbl-lvl-pill ' + lvCls + '">' + esc(c.level || "LOTS") + '</span>' +
                            '<span class="ts-badge ts-badge-brown" style="font-size:10px;">📝 ' + cnt + ' Soal</span>' +
                            editBtns +
                        '</div>' +
                        '<div style="font-family:var(--ts-font-display); font-size:15px; font-weight:700; line-height:1.3;">' + esc(c.title) + '</div>' +
                        (c.desc ? '<div class="ts-text-muted" style="font-size:11.5px;">' + esc(c.desc) + '</div>' : '') +
                        '<div style="margin-top:auto; padding-top:9px; border-top:1px dashed var(--ts-border); display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:wrap;">' +
                            '<div style="display:flex; gap:4px;">' +
                                '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" title="Cetak PDF" onclick="window.tsRbLatihan.printCard(\'pdf\',\'' + tpUidJs + '\',\'' + cIdJs + '\')">🖨️ PDF</button>' +
                                '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" title="Export Word" onclick="window.tsRbLatihan.printCard(\'word\',\'' + tpUidJs + '\',\'' + cIdJs + '\')">📄 Word</button>' +
                            '</div>' +
                            '<button type="button" class="ts-btn ts-btn-primary ts-btn-xs" ' + (cnt === 0 ? "disabled" : "") + ' onclick="window.tsRbLatihan.startRunner(\'' + tpUidJs + '\',\'' + cIdJs + '\')">▶ Mulai Latihan</button>' +
                        '</div>' +
                    '</div>';
                }).join("") + '</div>';

            rightHtml =
                '<div style="display:flex; justify-content:space-between; align-items:flex-start; gap:10px; flex-wrap:wrap; padding-bottom:12px; margin-bottom:14px; border-bottom:1.5px solid var(--ts-border);">' +
                    '<div style="flex:1; min-width:200px;">' +
                        '<div style="font-size:11px; font-weight:800; color:#0284C7; margin-bottom:2px;">🎯 TP ' + esc(activeTp.kode) + ' • ' + esc(activeTp.subTitle || _state.rootTitle) + '</div>' +
                        '<div style="font-size:15px; font-weight:800; line-height:1.4;">' + esc(activeTp.teks) + '</div>' +
                    '</div>' +
                    '<div style="display:flex; gap:6px; flex-wrap:wrap;">' +
                        '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsRbKatalog.openTpMaterial(\'' + tpSlugJs + '\',\'' + tpKodeJs + '\',\'' + tpUidJs + '\')">📖 Buka Materi</button>' +
                        '<button type="button" class="ts-btn ts-btn-primary ts-btn-xs" onclick="window.tsRbLatihan.openEditorModal(\'' + tpUidJs + '\', \'\')">➕ Tambah Kartu Soal</button>' +
                    '</div>' +
                '</div>' +
                cardsBody;
        }

        host.innerHTML =
            '<div class="rbl-split">' +
                '<aside class="rbl-pane">' +
                    '<div class="rbl-pane-hdr"><span>📂 Sub Bab &amp; TP (' + groups.length + ')</span></div>' +
                    '<div class="rbl-sub-list">' + leftHtml + '</div>' +
                '</aside>' +
                '<section class="rbl-pane">' + rightHtml + '</section>' +
            '</div>';
    }

    function renderRunnerBody() {
        var host = document.getElementById("rbl-wrap-body");
        var qs = _state.quizSession;
        if (!host || !qs) return;

        var total = qs.soal.length;
        var answeredCnt = qs.statusJawab.filter(Boolean).length;
        var okCnt = qs.skor;
        var wrongCnt = qs.statusJawab.filter(function(done, i) { return done && qs.hasilBenar[i] === false; }).length;
        var isFocus = (qs.viewMode === "focus" && qs.filterMode !== "wrong");

        // Layar Ringkasan Akhir
        if (qs.finished) {
            var score = total > 0 ? Math.round((okCnt / total) * 100) : 0;
            var reviewCards = qs.soal.map(function(q, i) {
                var done = qs.statusJawab[i];
                var ok = qs.hasilBenar[i];
                var ans = qs.jawaban[i];
                var ansStr = Array.isArray(ans) ? ans.join(", ") : (ans || "(Belum dijawab)");
                var keyStr = (q.correct || []).join((q.type === "IS" || q.type === "Essay") ? " | " : ", ") || "-";
                var borderCol = !done ? "#F59E0B" : (ok === true ? "#16A34A" : (ok === "info" ? "#8E44AD" : "#DC2626"));
                var pill = !done ? '<span class="ts-badge ts-badge-orange">⬜ Belum</span>' : (ok === true ? '<span class="ts-badge ts-badge-green">✅ Benar</span>' : (ok === "info" ? '<span class="ts-badge ts-badge-blue">📝 Uraian</span>' : '<span class="ts-badge ts-badge-red">❌ Salah</span>'));

                return '<div class="rbl-qbox" style="border-left-color:' + borderCol + '; padding:15px 18px;">' +
                    '<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:6px;"><strong>Soal #' + (i + 1) + ' (' + esc(q.type) + ')</strong>' + pill + '</div>' +
                    '<div style="font-size:14.5px; font-weight:600; margin-bottom:6px;">' + q.question + '</div>' +
                    '<div style="font-size:12.5px; color:#475569;">Jawaban: <b>' + esc(ansStr) + '</b> • Kunci: <b style="color:#15803D;">' + esc(keyStr) + '</b></div>' +
                    '<div class="rbl-bahas" style="margin-top:8px;">💡 <b>Pembahasan:</b> ' + (q.explanation || "Tidak ada catatan pembahasan.") + '</div>' +
                '</div>';
            }).join("");

            host.innerHTML =
                '<div class="rbl-runner">' +
                    '<div style="background:linear-gradient(135deg,#072531,#0E4D64); color:#FFFFFF; border-radius:16px; padding:20px; text-align:center;">' +
                        '<h3 style="margin:0 0 4px; color:#FFFFFF; font-size:20px;">📘 Ringkasan Pembahasan — ' + esc(qs.card.title) + '</h3>' +
                        '<div style="font-size:13px; color:#BAE6FD; margin-bottom:14px;">Skor Sesi: <b style="color:#FDE047; font-size:16px;">' + score + '</b> • Benar <b>' + okCnt + '/' + total + '</b> soal</div>' +
                        '<div style="display:flex; justify-content:center; gap:8px; flex-wrap:wrap;">' +
                            '<button type="button" class="ts-btn ts-btn-gold ts-btn-sm" onclick="window.tsRbLatihan.restartRunner()">🔄 Ulangi Sesi</button>' +
                            '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsRbLatihan.closeSummary()">◀ Kembali ke Slide</button>' +
                            '<button type="button" class="ts-btn ts-btn-primary ts-btn-sm" onclick="window.tsRbLatihan.backToCards()">← Daftar Paket Soal</button>' +
                        '</div>' +
                    '</div>' +
                    reviewCards +
                '</div>';
            return;
        }

        var navNums = qs.soal.map(function(_, i) {
            var done = qs.statusJawab[i];
            var ok = qs.hasilBenar[i];
            var cls = "rbl-num-btn" + (isFocus && i === qs.focusIdx ? " is-cur" : "") + (done ? (ok === true ? " is-ok" : (ok === "info" ? " is-info" : " is-err")) : "");
            return '<button type="button" class="' + cls + '" onclick="window.tsRbLatihan.jumpSoal(' + i + ')">' + (i + 1) + '</button>';
        }).join("");

        var cardsHtml = qs.soal.map(function(q, idx) {
            if (qs.filterMode === "wrong") {
                if (!(qs.statusJawab[idx] && qs.hasilBenar[idx] === false)) return "";
            } else if (isFocus && idx !== qs.focusIdx) {
                return "";
            }

            var done = qs.statusJawab[idx];
            var ok = qs.hasilBenar[idx];
            var ans = done ? qs.jawaban[idx] : qs.drafts[idx];
            var isBahas = Boolean(qs.bahasOpen[idx]);
            var kArr = Array.isArray(q.correct) ? q.correct : [];
            var kStr = kArr.join((q.type === "IS" || q.type === "Essay") ? " | " : ", ") || "-";
            var bodyInput = "";

            if (q.type === "IS" || q.type === "Essay" || !q.options || q.options.length === 0) {
                var inpStyle = done
                    ? (ok === true ? "border-color:#16A34A; background:#DCFCE7; font-weight:800;" : (ok === false ? "border-color:#DC2626; background:#FEE2E2; font-weight:800;" : ""))
                    : "";
                if (q.type === "Essay") {
                    bodyInput =
                        '<textarea id="rbl-txt-' + idx + '" class="ts-textarea" rows="3" style="' + inpStyle + '" ' + (done ? "disabled" : "") + ' placeholder="Ketik poin jawaban uraian..." oninput="window.tsRbLatihan.setDraftText(' + idx + ', this.value)">' + esc(ans || "") + '</textarea>' +
                        (!done ? '<div style="margin-top:8px;"><button type="button" class="ts-btn ts-btn-success ts-btn-sm" onclick="window.tsRbLatihan.checkText(' + idx + ')">✅ Cek Kunci &amp; Pembahasan</button></div>' : '');
                } else {
                    bodyInput =
                        '<div style="display:flex; gap:8px; flex-wrap:wrap;">' +
                            '<input type="text" id="rbl-txt-' + idx + '" class="ts-input" style="flex:1; min-width:200px; ' + inpStyle + '" value="' + esc(ans || "") + '" ' + (done ? "disabled" : "") + ' placeholder="Ketik jawaban singkat lalu tekan Enter..." oninput="window.tsRbLatihan.setDraftText(' + idx + ', this.value)" onkeydown="if(event.key===\'Enter\'){event.preventDefault(); window.tsRbLatihan.checkText(' + idx + ');}">' +
                            (!done ? '<button type="button" class="ts-btn ts-btn-success ts-btn-sm" onclick="window.tsRbLatihan.checkText(' + idx + ')">✅ Cek Jawaban</button>' : '') +
                        '</div>';
                }
            } else if (q.type === "PGK") {
                var arr = Array.isArray(ans) ? ans : [];
                bodyInput =
                    '<div style="display:flex; flex-direction:column; gap:8px;">' +
                        q.options.map(function(o) {
                            var picked = arr.indexOf(o.label) !== -1;
                            var stCls = done ? (kArr.indexOf(o.label) !== -1 ? " is-ok" : (picked ? " is-err" : " is-dim")) : (picked ? " is-picked" : "");
                            return '<button type="button" class="rbl-opt' + stCls + '" ' + (done ? "disabled" : "") + ' onclick="window.tsRbLatihan.togglePgk(' + idx + ',\'' + escJs(o.label) + '\')">' +
                                '<span class="rbl-opt-key">' + (picked ? "☑" : "☐") + '</span>' +
                                '<span class="rbl-opt-txt"><b>' + esc(o.label) + '.</b> ' + o.text + '</span>' +
                            '</button>';
                        }).join("") +
                    '</div>' +
                    (!done ? '<div style="margin-top:9px;"><button type="button" class="ts-btn ts-btn-success ts-btn-sm" onclick="window.tsRbLatihan.checkPgk(' + idx + ')">✅ Cek Jawaban PGK</button></div>' : '');
            } else {
                bodyInput =
                    '<div style="display:flex; flex-direction:column; gap:8px;">' +
                        q.options.map(function(o) {
                            var picked = ans === o.label;
                            var stCls = done ? (kArr.indexOf(o.label) !== -1 ? " is-ok" : (picked ? " is-err" : " is-dim")) : "";
                            return '<button type="button" class="rbl-opt' + stCls + '" ' + (done ? "disabled" : "") + ' onclick="window.tsRbLatihan.answerPg(' + idx + ',\'' + escJs(o.label) + '\')">' +
                                '<span class="rbl-opt-key">' + esc(o.label) + '</span>' +
                                '<span class="rbl-opt-txt">' + o.text + '</span>' +
                            '</button>';
                        }).join("") +
                    '</div>';
            }

            var statusNote = done
                ? '<div style="margin-top:11px; padding:9px 12px; border-radius:9px; font-size:13px; font-weight:700; ' +
                    (ok === true ? 'background:#DCFCE7; color:#166534; border:1px solid #86EFAC;' : (ok === "info" ? 'background:#EEF2FF; color:#1E3A8A; border:1px solid #C7D4FE;' : 'background:#FEE2E2; color:#991B1B; border:1px solid #FCA5A5;')) + '">' +
                    (ok === true ? "🎉 Jawaban Benar!" : (ok === "info" ? "📝 Cocokkan jawaban uraian dengan kunci di bawah." : ("❌ Belum Tepat — Kunci: " + esc(kStr)))) +
                  '</div>'
                : "";

            return '<div class="rbl-qbox" ontouchstart="window.tsRbLatihan.onSwipeStart(event)" ontouchend="window.tsRbLatihan.onSwipeEnd(event)">' +
                '<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:10px;">' +
                    '<strong style="font-size:13px; color:#0284C7;">Soal ' + (idx + 1) + ' dari ' + total + '</strong>' +
                    '<span class="ts-badge ts-badge-brown" style="font-size:10px;">' + esc(q.type) + '</span>' +
                '</div>' +
                '<div class="rbl-qtext">' + q.question + '</div>' +
                bodyInput +
                statusNote +
                '<div style="margin-top:12px; padding-top:10px; border-top:1px dashed #E2E8F0; display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">' +
                    '<button type="button" class="ts-btn ts-btn-xs" style="background:#8E44AD; color:#FFFFFF;" onclick="window.tsRbLatihan.toggleBahas(' + idx + ')">' + (isBahas ? "− Tutup Pembahasan" : "+ Buka Kunci &amp; Pembahasan") + '</button>' +
                    '<span class="ts-text-muted" style="font-size:11px;">Otomatis terbuka saat jawaban dipilih</span>' +
                '</div>' +
                '<div class="rbl-bahas" style="display:' + (isBahas ? "block" : "none") + ';">' +
                    '<div style="margin-bottom:4px; color:#5C371C;">🔑 <b>Kunci Jawaban:</b> ' + esc(kStr) + '</div>' +
                    '<div>💡 <b>Pembahasan:</b><br>' + (q.explanation || '<span class="ts-text-muted">Belum ada pembahasan pada soal ini.</span>') + '</div>' +
                '</div>' +
            '</div>';
        }).join("");

        var footNavHtml = isFocus
            ? '<div class="rbl-foot-nav">' +
                '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" ' + (qs.focusIdx <= 0 ? "disabled" : "") + ' onclick="window.tsRbLatihan.stepSoal(-1)">◀ Sebelumnya</button>' +
                '<span style="font-size:12.5px; font-weight:800;">Slide ' + (qs.focusIdx + 1) + ' / ' + total + '</span>' +
                (qs.focusIdx < total - 1
                    ? '<button type="button" class="ts-btn ts-btn-primary ts-btn-sm" onclick="window.tsRbLatihan.stepSoal(1)">Selanjutnya ▶</button>'
                    : '<button type="button" class="ts-btn ts-btn-success ts-btn-sm" onclick="window.tsRbLatihan.openSummary()">🏁 Ringkasan ▶</button>') +
              '</div>'
            : '<div style="display:flex; justify-content:center; margin-top:4px;"><button type="button" class="ts-btn ts-btn-success ts-btn-sm" onclick="window.tsRbLatihan.openSummary()">🏁 Lihat Ringkasan Pembahasan</button></div>';

        host.innerHTML =
            '<div class="rbl-runner">' +
                '<div class="rbl-run-bar">' +
                    '<div>' +
                        '<div style="font-size:14.5px; font-weight:800;">📝 ' + esc(qs.card.title) + ' <span class="ts-badge ts-badge-orange" style="font-size:10px;">' + esc(qs.card.level || "LOTS") + '</span></div>' +
                        '<div class="ts-text-muted" style="font-size:11.5px; margin-top:2px;">TP ' + esc(qs.tpObj.kode) + ' • Terjawab: <b>' + answeredCnt + '/' + total + '</b> • Benar: <b style="color:#15803D;">' + okCnt + '</b></div>' +
                    '</div>' +
                    '<div style="display:flex; gap:5px; flex-wrap:wrap;">' +
                        '<button type="button" class="ts-btn ' + (isFocus ? "ts-btn-brown" : "ts-btn-outline") + ' ts-btn-xs" onclick="window.tsRbLatihan.setViewMode(\'focus\')">⚡ 1 Slide</button>' +
                        '<button type="button" class="ts-btn ' + (!isFocus && qs.filterMode !== "wrong" ? "ts-btn-brown" : "ts-btn-outline") + ' ts-btn-xs" onclick="window.tsRbLatihan.setViewMode(\'list\')">📜 Semua</button>' +
                        (wrongCnt > 0 ? '<button type="button" class="ts-btn ' + (qs.filterMode === "wrong" ? "ts-btn-danger" : "ts-btn-outline") + ' ts-btn-xs" onclick="window.tsRbLatihan.toggleFilterWrong()">❌ Salah (' + wrongCnt + ')</button>' : '') +
                        '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsRbLatihan.printActiveRunner(\'pdf\')">🖨️ PDF</button>' +
                        '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsRbLatihan.printActiveRunner(\'word\')">📄 Word</button>' +
                        '<button type="button" class="ts-btn ts-btn-gold ts-btn-xs" onclick="window.tsRbLatihan.restartRunner()">🔄 Ulangi</button>' +
                    '</div>' +
                '</div>' +
                '<div class="rbl-nums-row">' + navNums + '</div>' +
                (cardsHtml || '<div class="portal-empty-box">Tidak ada soal pada filter ini.</div>') +
                footNavHtml +
            '</div>';
    }

    // =========================================================================
    // 6. EDITOR KARTU SOAL (TARIK BANK SOAL, PRE/POST TEST, & TULIS/PASTE)
    // =========================================================================
    function renderEditorModal() {
        var ed = _state.editor;
        if (!ed) return;

        var tabBody = "";
        if (ed.tab === "daftar") {
            tabBody = ed.soal.length === 0
                ? '<div class="portal-empty-box" style="padding:24px;">Belum ada soal di kartu ini.<br>Pilih tab <b>📥 Dari Bank Soal</b>, <b>🎯 Pre/Post Test</b>, atau <b>✏️ Tulis / Paste</b> di atas.</div>'
                : '<div class="rbl-ed-list">' + ed.soal.map(function(q, i) {
                    var kStr = (q.correct || []).join(q.type === "IS" ? " | " : ", ");
                    return '<div class="rbl-ed-row">' +
                        '<div style="flex:1; min-width:0;">' +
                            '<div><b>#' + (i + 1) + '</b> <span class="ts-badge ts-badge-brown" style="font-size:10px;">' + esc(q.type) + '</span> ' + q.question + '</div>' +
                            '<div style="font-size:11px; color:#0F766E; font-weight:700; margin-top:3px;">🔑 Kunci: ' + esc(kStr) + '</div>' +
                        '</div>' +
                        '<div style="display:flex; gap:3px; flex-shrink:0;">' +
                            '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" ' + (i === 0 ? "disabled" : "") + ' onclick="window.tsRbLatihan.edMoveSoal(' + i + ',-1)">▲</button>' +
                            '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" ' + (i === ed.soal.length - 1 ? "disabled" : "") + ' onclick="window.tsRbLatihan.edMoveSoal(' + i + ',1)">▼</button>' +
                            '<button type="button" class="ts-btn ts-btn-danger ts-btn-xs" onclick="window.tsRbLatihan.edRemoveSoal(' + i + ')">🗑️</button>' +
                        '</div>' +
                    '</div>';
                }).join("") + '</div>';
        } else if (ed.tab === "teks") {
            tabBody =
                '<div style="display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:wrap; margin-bottom:6px;">' +
                    '<span class="ts-text-muted" style="font-size:11.5px;">Format: <code>Soal:</code>, opsi <code>A.–E.</code>, <code>Kunci:</code>, <code>Pembahasan:</code>, pisahkan dengan <code>---</code></span>' +
                    '<button type="button" class="ts-btn ts-btn-gold ts-btn-xs" onclick="window.tsRbLatihan.edCopyAiPrompt()">🤖 Salin Prompt AI</button>' +
                '</div>' +
                '<textarea id="rbl-ed-raw" class="ts-textarea" rows="10" style="font-family:monospace; font-size:12px;" placeholder="Soal: ...\nA. ...\nB. ...\nKunci: A\nPembahasan: ...">' + esc(serializeQuestions(ed.soal)) + '</textarea>' +
                '<div style="display:flex; justify-content:flex-end; gap:7px; margin-top:8px;">' +
                    '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsRbLatihan.edApplyText(\'append\')">➕ Tambahkan ke Daftar</button>' +
                    '<button type="button" class="ts-btn ts-btn-primary ts-btn-xs" onclick="window.tsRbLatihan.edApplyText(\'replace\')">🔄 Terapkan / Ganti Daftar</button>' +
                '</div>';
        } else if (ed.tab === "bank") {
            var bank = window.tsDB.get("bankSoal") || {};
            var f = ed.impBank;
            var klsSet = [], babSet = [], items = [];

            Object.keys(bank).sort().forEach(function(bKey) {
                var it = bank[bKey];
                if (!it || !Array.isArray(it.soal)) return;
                if (it.kelas && klsSet.indexOf(it.kelas) === -1) klsSet.push(it.kelas);
                if (f.kelas !== "ALL" && it.kelas !== f.kelas) return;
                if (it.bab && babSet.indexOf(it.bab) === -1) babSet.push(it.bab);
                if (f.bab !== "ALL" && it.bab !== f.bab) return;
                var lv = String(it.kesulitan || "LOTS").toUpperCase();
                if (f.level !== "ALL" && lv !== f.level) return;

                it.soal.forEach(function(q, qIdx) {
                    if (!q || !q.question) return;
                    items.push({ uid: bKey + "__" + qIdx, bab: it.bab, topik: it.topik || "Umum", level: lv, q: q });
                });
            });

            var pickedCnt = Object.keys(ed.impBankPicked).filter(function(k) { return ed.impBankPicked[k]; }).length;
            var rows = items.slice(0, 80).map(function(it) {
                var ck = Boolean(ed.impBankPicked[it.uid]);
                return '<label class="rbl-ed-row' + (ck ? " picked" : "") + '" style="cursor:pointer;">' +
                    '<input type="checkbox" ' + (ck ? "checked" : "") + ' style="width:16px; height:16px; margin-top:2px; accent-color:var(--ts-orange);" onchange="window.tsRbLatihan.edTogglePickBank(\'' + escJs(it.uid) + '\', this.checked)">' +
                    '<div style="flex:1; min-width:0;">' +
                        '<div style="font-size:10.5px; font-weight:800; color:#0284C7;">' + esc(it.level + " • " + it.bab + (it.topik !== "Umum" ? " • " + it.topik : "")) + '</div>' +
                        '<div>' + stripHash(it.q.question) + '</div>' +
                    '</div>' +
                '</label>';
            }).join("");

            tabBody =
                '<div style="display:flex; gap:6px; flex-wrap:wrap; margin-bottom:8px;">' +
                    '<select class="ts-select" style="width:auto; flex:1; min-width:120px; padding:6px 8px; font-size:12px;" onchange="window.tsRbLatihan.edSetBankFilter(\'kelas\',this.value)">' +
                        '<option value="ALL">Semua Kelas</option>' +
                        klsSet.sort().map(function(k) { return '<option value="' + esc(k) + '"' + (f.kelas === k ? " selected" : "") + '>' + esc(k) + '</option>'; }).join("") +
                    '</select>' +
                    '<select class="ts-select" style="width:auto; flex:1; min-width:130px; padding:6px 8px; font-size:12px;" onchange="window.tsRbLatihan.edSetBankFilter(\'bab\',this.value)">' +
                        '<option value="ALL">Semua Bab</option>' +
                        babSet.sort().map(function(b) { return '<option value="' + esc(b) + '"' + (f.bab === b ? " selected" : "") + '>' + esc(b) + '</option>'; }).join("") +
                    '</select>' +
                    '<select class="ts-select" style="width:auto; padding:6px 8px; font-size:12px;" onchange="window.tsRbLatihan.edSetBankFilter(\'level\',this.value)">' +
                        '<option value="ALL"' + (f.level === "ALL" ? " selected" : "") + '>Semua Level</option>' +
                        ["LOTS", "MOTS", "HOTS"].map(function(l) { return '<option value="' + l + '"' + (f.level === l ? " selected" : "") + '>' + l + '</option>'; }).join("") +
                    '</select>' +
                    '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsRbLatihan.edPickAllBank()">☑ Pilih Semua</button>' +
                '</div>' +
                '<div class="rbl-ed-list">' + (rows || '<div class="portal-empty-box" style="padding:18px;">Tidak ada soal Bank Soal sesuai filter.</div>') + '</div>' +
                '<div style="display:flex; justify-content:flex-end; margin-top:8px;"><button type="button" class="ts-btn ts-btn-success ts-btn-xs" onclick="window.tsRbLatihan.edImportBank()">📥 Masukkan ' + pickedCnt + ' Soal Terpilih</button></div>';
        } else {
            var ppMap = window.tsDB.get("bankPrePost") || {};
            var ppIds = Object.keys(ppMap).filter(function(k) { return ppMap[k] && Array.isArray(ppMap[k].soal); });
            if (!ed.impPpId && ppIds.length > 0) ed.impPpId = ppIds[0];
            var curPp = ed.impPpId ? ppMap[ed.impPpId] : null;
            var ppArr = curPp ? curPp.soal : [];
            var pickedPp = Object.keys(ed.impPpPicked).filter(function(k) { return ed.impPpPicked[k]; }).length;

            var ppRows = ppArr.map(function(q, i) {
                var ck = Boolean(ed.impPpPicked[i]);
                return '<label class="rbl-ed-row' + (ck ? " picked" : "") + '" style="cursor:pointer;">' +
                    '<input type="checkbox" ' + (ck ? "checked" : "") + ' style="width:16px; height:16px; margin-top:2px; accent-color:var(--ts-orange);" onchange="window.tsRbLatihan.edTogglePickPp(' + i + ', this.checked)">' +
                    '<div style="flex:1; min-width:0;"><b>#' + (i + 1) + '</b> (' + esc(q.type || "PG") + ') ' + stripHash(q.question || "") + '</div>' +
                '</label>';
            }).join("");

            tabBody =
                '<div style="display:flex; gap:6px; flex-wrap:wrap; margin-bottom:8px;">' +
                    '<select class="ts-select" style="flex:1; padding:6px 8px; font-size:12px;" onchange="window.tsRbLatihan.edSelectPp(this.value)">' +
                        (ppIds.length === 0 ? '<option value="">Belum ada paket Pre/Post Test</option>' : ppIds.map(function(id) {
                            var p = ppMap[id];
                            return '<option value="' + esc(id) + '"' + (ed.impPpId === id ? " selected" : "") + '>🎯 ' + esc(p.judul + " (" + p.kelas + " - " + p.mapel + ")") + '</option>';
                        }).join("")) +
                    '</select>' +
                    '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsRbLatihan.edPickAllPp()">☑ Pilih Semua</button>' +
                '</div>' +
                '<div class="rbl-ed-list">' + (ppRows || '<div class="portal-empty-box" style="padding:18px;">Belum ada paket soal Pre/Post Test.</div>') + '</div>' +
                '<div style="display:flex; justify-content:flex-end; margin-top:8px;"><button type="button" class="ts-btn ts-btn-success ts-btn-xs" onclick="window.tsRbLatihan.edImportPp()">🎯 Masukkan ' + pickedPp + ' Soal Terpilih</button></div>';
        }

        var html =
            '<div style="background:#FFF9F2; border:1px solid var(--ts-border); border-radius:10px; padding:8px 12px; margin-bottom:10px; font-size:12px;">' +
                '<b>🎯 Target TP ' + esc(ed.tpObj.kode) + ':</b> ' + esc(ed.tpObj.teks) +
            '</div>' +
            '<div style="display:grid; grid-template-columns:2fr 1fr; gap:8px; margin-bottom:8px;">' +
                '<input type="text" class="ts-input" placeholder="Judul Kartu (mis: Latihan Konsep Dasar) *" value="' + esc(ed.title) + '" oninput="window.tsRbLatihan.edSetMeta(\'title\',this.value)">' +
                '<select class="ts-select" onchange="window.tsRbLatihan.edSetMeta(\'level\',this.value)">' +
                    ["LOTS", "MOTS", "HOTS", "Campuran"].map(function(l) { return '<option value="' + l + '"' + (ed.level === l ? " selected" : "") + '>' + l + '</option>'; }).join("") +
                '</select>' +
            '</div>' +
            '<input type="text" class="ts-input" style="margin-bottom:10px;" placeholder="Catatan / deskripsi singkat (opsional)..." value="' + esc(ed.desc) + '" oninput="window.tsRbLatihan.edSetMeta(\'desc\',this.value)">' +
            '<div style="display:flex; gap:5px; flex-wrap:wrap; margin-bottom:10px;">' +
                '<button type="button" class="ts-btn ' + (ed.tab === "daftar" ? "ts-btn-brown" : "ts-btn-outline") + ' ts-btn-xs" onclick="window.tsRbLatihan.edSetTab(\'daftar\')">📋 Daftar (' + ed.soal.length + ')</button>' +
                '<button type="button" class="ts-btn ' + (ed.tab === "bank" ? "ts-btn-brown" : "ts-btn-outline") + ' ts-btn-xs" onclick="window.tsRbLatihan.edSetTab(\'bank\')">📥 Dari Bank Soal</button>' +
                '<button type="button" class="ts-btn ' + (ed.tab === "prepost" ? "ts-btn-brown" : "ts-btn-outline") + ' ts-btn-xs" onclick="window.tsRbLatihan.edSetTab(\'prepost\')">🎯 Dari Pre/Post</button>' +
                '<button type="button" class="ts-btn ' + (ed.tab === "teks" ? "ts-btn-brown" : "ts-btn-outline") + ' ts-btn-xs" onclick="window.tsRbLatihan.edSetTab(\'teks\')">✏️ Tulis / Paste</button>' +
            '</div>' +
            tabBody +
            '<div style="display:flex; justify-content:flex-end; gap:8px; margin-top:14px; padding-top:10px; border-top:1px solid var(--ts-border);">' +
                '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsApp.closeModal(\'modal-ts-dynamic\')">Batal</button>' +
                '<button type="button" class="ts-btn ts-btn-success ts-btn-sm" onclick="window.tsRbLatihan.saveEditorCard()">💾 Simpan Kartu (' + ed.soal.length + ' Soal)</button>' +
            '</div>';

        window.tsApp.openDynamicModal(ed.cardId ? "✏️ Edit Kartu Latihan TP" : "➕ Buat Kartu Latihan TP Baru", html, 760);
    }

    // =========================================================================
    // 7. PUBLIC API window.tsRbLatihan
    // =========================================================================
    window.tsRbLatihan = {
        countCardsForTp: countCardsForTp,

        resetSession: function() {
            _state.active = false;
            _state.quizSession = null;
            _state.editor = null;
        },

        handleEscape: function() {
            if (!_state.active) return false;
            if (_state.quizSession) {
                this.backToCards();
                return true;
            }
            this.backToKatalog();
            return true;
        },

        openForSlug: function(slug) {
            var tree = window.tsRbKatalog ? window.tsRbKatalog.buildCurriculumTree() : [];
            var targetBab = findTargetBabNodeForSlug(tree, slug);
            if (!targetBab) {
                window.tsApp.toast("Materi tidak ditemukan di katalog.", "error");
                return;
            }
            _state.active = true;
            _state.rootSlug = targetBab.slug;
            _state.rootTitle = targetBab.title;
            _state.quizSession = null;
            _state.manageMode = Boolean(window.tsRuangBelajar && !window.tsRuangBelajar.isPreviewMode());

            var groups = buildGroupsFromNode(targetBab);
            _state.expandedSubs = {};
            var picked = groups.find(function(g) { return g.slug === slug || (g.tps || []).some(function(t) { return t.slug === slug; }); }) || groups[0];
            if (picked) {
                _state.expandedSubs[picked.key] = true;
                _state.selectedTpUid = picked.tps && picked.tps[0] ? picked.tps[0].uid : "";
            } else {
                _state.selectedTpUid = "";
            }
            renderOverlayShell();
        },

        openForTp: function(tpUid, slug) {
            this.openForSlug(slug);
            if (!tpUid) return;
            var tree = window.tsRbKatalog ? window.tsRbKatalog.buildCurriculumTree() : [];
            var rootNode = window.tsRbKatalog ? window.tsRbKatalog.findNodeBySlug(tree, _state.rootSlug) : null;
            if (rootNode) {
                var groups = buildGroupsFromNode(rootNode);
                var hitGrp = groups.find(function(g) { return (g.tps || []).some(function(t) { return t.uid === tpUid; }); });
                if (hitGrp) _state.expandedSubs[hitGrp.key] = true;
            }
            _state.selectedTpUid = tpUid;
            renderOverlayShell();
        },

        backToKatalog: function() {
            _state.active = false;
            _state.quizSession = null;
            if (window.tsRbKatalog) window.tsRbKatalog.renderOverlay();
        },

        toggleManageMode: function() {
            _state.manageMode = !_state.manageMode;
            renderOverlayShell();
        },

        toggleSub: function(subKey) {
            _state.expandedSubs[subKey] = !_state.expandedSubs[subKey];
            renderSplitBody();
        },

        selectTp: function(tpUid) {
            _state.selectedTpUid = tpUid;
            _state.quizSession = null;
            renderSplitBody();
        },

        // --- RUNNER ACTIONS ---
        startRunner: function(tpUid, cardId) {
            var tree = window.tsRbKatalog ? window.tsRbKatalog.buildCurriculumTree() : [];
            var rootNode = window.tsRbKatalog ? window.tsRbKatalog.findNodeBySlug(tree, _state.rootSlug) : null;
            var groups = rootNode ? buildGroupsFromNode(rootNode) : [];
            var tpObj = findTpInGroups(groups, tpUid) || { uid: tpUid, kode: "TP", teks: _state.rootTitle, slug: _state.rootSlug };
            var card = getAllCardsForTp(tpObj).find(function(c) { return c.id === cardId; });
            if (!card || !card.soal || card.soal.length === 0) {
                window.tsApp.toast("Paket ini belum memiliki soal.", "error");
                return;
            }
            _state.quizSession = {
                tpObj: tpObj,
                card: card,
                soal: card.soal.map(normQuestion).filter(Boolean),
                statusJawab: new Array(card.soal.length).fill(false),
                hasilBenar: new Array(card.soal.length).fill(null),
                jawaban: {},
                drafts: {},
                bahasOpen: {},
                skor: 0,
                viewMode: "focus",
                focusIdx: 0,
                filterMode: "all",
                finished: false
            };
            renderOverlayShell();
        },

        backToCards: function() {
            _state.quizSession = null;
            renderOverlayShell();
        },

        restartRunner: function() {
            if (!_state.quizSession) return;
            this.startRunner(_state.quizSession.tpObj.uid, _state.quizSession.card.id);
        },

        setViewMode: function(mode) {
            if (!_state.quizSession) return;
            _state.quizSession.viewMode = (mode === "list") ? "list" : "focus";
            if (_state.quizSession.viewMode === "focus") _state.quizSession.filterMode = "all";
            renderRunnerBody();
        },

        toggleFilterWrong: function() {
            if (!_state.quizSession) return;
            _state.quizSession.filterMode = _state.quizSession.filterMode === "wrong" ? "all" : "wrong";
            renderRunnerBody();
        },

        jumpSoal: function(idx) {
            if (!_state.quizSession) return;
            _state.quizSession.focusIdx = Math.max(0, Math.min(_state.quizSession.soal.length - 1, Number(idx) || 0));
            _state.quizSession.filterMode = "all";
            _state.quizSession.finished = false;
            renderRunnerBody();
        },

        stepSoal: function(delta) {
            if (!_state.quizSession) return;
            var next = _state.quizSession.focusIdx + delta;
            if (next < 0) next = 0;
            if (next >= _state.quizSession.soal.length) {
                _state.quizSession.finished = true;
                renderRunnerBody();
                return;
            }
            _state.quizSession.focusIdx = next;
            renderRunnerBody();
        },

        openSummary: function() {
            if (_state.quizSession) { _state.quizSession.finished = true; renderRunnerBody(); }
        },

        closeSummary: function() {
            if (_state.quizSession) { _state.quizSession.finished = false; renderRunnerBody(); }
        },

        toggleBahas: function(idx) {
            if (!_state.quizSession) return;
            _state.quizSession.bahasOpen[idx] = !_state.quizSession.bahasOpen[idx];
            renderRunnerBody();
        },

        answerPg: function(idx, label) {
            var qs = _state.quizSession;
            if (!qs || qs.statusJawab[idx]) return;
            var q = qs.soal[idx];
            var pick = String(label || "").toUpperCase().trim().charAt(0);
            var ok = (q.correct || []).indexOf(pick) !== -1;
            qs.statusJawab[idx] = true;
            qs.hasilBenar[idx] = ok;
            qs.jawaban[idx] = pick;
            qs.bahasOpen[idx] = true;
            if (ok) qs.skor++;
            renderRunnerBody();
        },

        togglePgk: function(idx, label) {
            var qs = _state.quizSession;
            if (!qs || qs.statusJawab[idx]) return;
            var cur = Array.isArray(qs.drafts[idx]) ? qs.drafts[idx].slice() : [];
            var p = cur.indexOf(label);
            if (p === -1) cur.push(label); else cur.splice(p, 1);
            qs.drafts[idx] = cur.sort();
            renderRunnerBody();
        },

        checkPgk: function(idx) {
            var qs = _state.quizSession;
            if (!qs || qs.statusJawab[idx]) return;
            var picked = Array.isArray(qs.drafts[idx]) ? qs.drafts[idx].slice().sort() : [];
            if (picked.length === 0) { window.tsApp.toast("Centang minimal 1 pilihan terlebih dahulu.", "error"); return; }
            var keyArr = (qs.soal[idx].correct || []).slice().sort();
            var ok = picked.length === keyArr.length && picked.every(function(v, i) { return v === keyArr[i]; });
            qs.statusJawab[idx] = true;
            qs.hasilBenar[idx] = ok;
            qs.jawaban[idx] = picked;
            qs.bahasOpen[idx] = true;
            if (ok) qs.skor++;
            renderRunnerBody();
        },

        setDraftText: function(idx, val) {
            if (_state.quizSession && !_state.quizSession.statusJawab[idx]) _state.quizSession.drafts[idx] = val;
        },

        checkText: function(idx) {
            var qs = _state.quizSession;
            if (!qs || qs.statusJawab[idx]) return;
            var inp = document.getElementById("rbl-txt-" + idx);
            var val = inp ? inp.value.trim() : String(qs.drafts[idx] || "").trim();
            var q = qs.soal[idx];
            if (q.type !== "Essay" && !val) { window.tsApp.toast("Ketik jawaban terlebih dahulu.", "error"); return; }
            qs.statusJawab[idx] = true;
            qs.jawaban[idx] = val || "(Dibuka)";
            qs.bahasOpen[idx] = true;
            if (q.type === "Essay") {
                qs.hasilBenar[idx] = "info";
            } else {
                var keys = (q.correct || []).map(function(k) { return String(k).trim().toLowerCase(); });
                var ok = keys.indexOf(val.toLowerCase()) !== -1;
                qs.hasilBenar[idx] = ok;
                if (ok) qs.skor++;
            }
            renderRunnerBody();
        },

        onSwipeStart: function(e) {
            if (!e || !e.touches || e.touches.length !== 1) return;
            _swipeStartX = e.touches[0].clientX;
            _swipeStartY = e.touches[0].clientY;
        },

        onSwipeEnd: function(e) {
            var qs = _state.quizSession;
            if (!qs || qs.viewMode !== "focus" || qs.finished || qs.filterMode === "wrong") return;
            if (!e || !e.changedTouches || e.changedTouches.length !== 1) return;
            var dx = e.changedTouches[0].clientX - _swipeStartX;
            var dy = e.changedTouches[0].clientY - _swipeStartY;
            if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.4) {
                if (dx < 0) this.stepSoal(1);
                else this.stepSoal(-1);
            }
        },

        printCard: function(format, tpUid, cardId) {
            var tree = window.tsRbKatalog ? window.tsRbKatalog.buildCurriculumTree() : [];
            var rootNode = window.tsRbKatalog ? window.tsRbKatalog.findNodeBySlug(tree, _state.rootSlug) : null;
            var groups = rootNode ? buildGroupsFromNode(rootNode) : [];
            var tpObj = findTpInGroups(groups, tpUid) || { uid: tpUid, kode: "TP", kelas: "", mapel: "" };
            var card = getAllCardsForTp(tpObj).find(function(c) { return c.id === cardId; });
            if (!card || !card.soal || card.soal.length === 0) return;
            if (window.tsPrinterSoal && typeof window.tsPrinterSoal.cetakDokumen === "function") {
                window.tsPrinterSoal.cetakDokumen(format, card.title + " — TP " + tpObj.kode, card.soal, { kelas: tpObj.kelas, mapel: tpObj.mapel });
            }
        },

        printActiveRunner: function(format) {
            var qs = _state.quizSession;
            if (!qs) return;
            if (window.tsPrinterSoal && typeof window.tsPrinterSoal.cetakDokumen === "function") {
                window.tsPrinterSoal.cetakDokumen(format, qs.card.title + " — TP " + qs.tpObj.kode, qs.soal, { kelas: qs.tpObj.kelas, mapel: qs.tpObj.mapel });
            }
        },

        // --- EDITOR ACTIONS ---
        openEditorModal: function(tpUid, cardId) {
            var tree = window.tsRbKatalog ? window.tsRbKatalog.buildCurriculumTree() : [];
            var rootNode = window.tsRbKatalog ? window.tsRbKatalog.findNodeBySlug(tree, _state.rootSlug) : null;
            var groups = rootNode ? buildGroupsFromNode(rootNode) : [];
            var tpObj = findTpInGroups(groups, tpUid) || { uid: tpUid, kode: "TP", teks: _state.rootTitle, kelas: "Umum", mapel: "Umum" };

            var customArr = getLatihanMap()[tpUid] || [];
            var card = cardId ? customArr.find(function(c) { return c && c.id === cardId; }) : null;

            _state.editor = {
                tpObj: tpObj,
                cardId: card ? card.id : "",
                title: card ? (card.title || "") : ("Latihan TP " + tpObj.kode),
                level: card ? (card.level || "LOTS") : "LOTS",
                desc: card ? (card.desc || "") : "",
                soal: card ? (card.soal || []).map(normQuestion).filter(Boolean) : [],
                tab: "daftar",
                impBank: { kelas: "ALL", bab: "ALL", level: "ALL" },
                impBankPicked: {},
                impPpId: "",
                impPpPicked: {}
            };
            renderEditorModal();
        },

        edSetMeta: function(k, v) { if (_state.editor) _state.editor[k] = v; },
        edSetTab: function(t) { if (_state.editor) { _state.editor.tab = t; renderEditorModal(); } },
        edMoveSoal: function(i, dir) {
            var ed = _state.editor; if (!ed) return;
            var n = i + dir; if (n < 0 || n >= ed.soal.length) return;
            var tmp = ed.soal[i]; ed.soal[i] = ed.soal[n]; ed.soal[n] = tmp;
            renderEditorModal();
        },
        edRemoveSoal: function(i) { if (_state.editor) { _state.editor.soal.splice(i, 1); renderEditorModal(); } },

        edApplyText: function(mode) {
            var ed = _state.editor;
            var ta = document.getElementById("rbl-ed-raw");
            if (!ed || !ta) return;
            var parsed = parseRawQuestions(ta.value);
            if (parsed.length === 0) { window.tsApp.toast("Format soal tidak dikenali. Awali dengan 'Soal:'.", "error"); return; }
            ed.soal = mode === "replace" ? parsed : ed.soal.concat(parsed);
            ed.tab = "daftar";
            window.tsApp.toast("✅ " + parsed.length + " soal diproses!", "success");
            renderEditorModal();
        },

        edCopyAiPrompt: function() {
            var ed = _state.editor; if (!ed) return;
            var p = [
                "Kamu adalah pembuat soal profesional di Trika Sentia Learning Centre.",
                "Buatkan soal latihan untuk " + (ed.tpObj.kelas || "SD/SMP") + ", mapel " + (ed.tpObj.mapel || "Umum") + ", tingkat " + (ed.level || "LOTS") + ".",
                "Fokus TP [" + ed.tpObj.kode + "]: " + ed.tpObj.teks,
                "",
                "Gunakan format persis (JANGAN gunakan tanda ## atau nomor di depan 'Soal:', pisahkan soal dengan ---):",
                "Soal: ...",
                "A. ...",
                "B. ...",
                "C. ...",
                "D. ...",
                "Kunci: A",
                "Pembahasan: ...",
                "---"
            ].join("\n");
            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(p).then(function() { window.tsApp.toast("🤖 Prompt AI disalin!", "success"); }).catch(function() {});
            }
        },

        edSetBankFilter: function(k, v) {
            var ed = _state.editor; if (!ed) return;
            ed.impBank[k] = v;
            if (k === "kelas") ed.impBank.bab = "ALL";
            renderEditorModal();
        },

        edTogglePickBank: function(uid, ck) {
            if (_state.editor) { _state.editor.impBankPicked[uid] = ck; renderEditorModal(); }
        },

        edPickAllBank: function() {
            var ed = _state.editor; if (!ed) return;
            var bank = window.tsDB.get("bankSoal") || {};
            var f = ed.impBank;
            Object.keys(bank).forEach(function(bKey) {
                var it = bank[bKey]; if (!it || !Array.isArray(it.soal)) return;
                if (f.kelas !== "ALL" && it.kelas !== f.kelas) return;
                if (f.bab !== "ALL" && it.bab !== f.bab) return;
                if (f.level !== "ALL" && String(it.kesulitan || "LOTS").toUpperCase() !== f.level) return;
                it.soal.forEach(function(_, i) { ed.impBankPicked[bKey + "__" + i] = true; });
            });
            renderEditorModal();
        },

        edImportBank: function() {
            var ed = _state.editor; if (!ed) return;
            var keys = Object.keys(ed.impBankPicked).filter(function(k) { return ed.impBankPicked[k]; });
            if (keys.length === 0) { window.tsApp.toast("Centang minimal 1 soal terlebih dahulu.", "error"); return; }
            var bank = window.tsDB.get("bankSoal") || {};
            var added = 0;
            keys.forEach(function(uid) {
                var sepIdx = uid.lastIndexOf("__");
                var bKey = uid.slice(0, sepIdx), qIdx = parseInt(uid.slice(sepIdx + 2), 10);
                var pkt = bank[bKey];
                var q = pkt && Array.isArray(pkt.soal) ? normQuestion(pkt.soal[qIdx]) : null;
                if (q) { ed.soal.push(q); added++; }
            });
            ed.impBankPicked = {};
            ed.tab = "daftar";
            window.tsApp.toast("✅ " + added + " soal dimasukkan dari Bank Soal!", "success");
            renderEditorModal();
        },

        edSelectPp: function(id) {
            if (_state.editor) { _state.editor.impPpId = id; _state.editor.impPpPicked = {}; renderEditorModal(); }
        },

        edTogglePickPp: function(idx, ck) {
            if (_state.editor) { _state.editor.impPpPicked[idx] = ck; renderEditorModal(); }
        },

        edPickAllPp: function() {
            var ed = _state.editor; if (!ed || !ed.impPpId) return;
            var pp = (window.tsDB.get("bankPrePost") || {})[ed.impPpId];
            if (pp && Array.isArray(pp.soal)) {
                pp.soal.forEach(function(_, i) { ed.impPpPicked[i] = true; });
                renderEditorModal();
            }
        },

        edImportPp: function() {
            var ed = _state.editor; if (!ed || !ed.impPpId) return;
            var keys = Object.keys(ed.impPpPicked).filter(function(k) { return ed.impPpPicked[k]; });
            if (keys.length === 0) { window.tsApp.toast("Centang minimal 1 soal terlebih dahulu.", "error"); return; }
            var pp = (window.tsDB.get("bankPrePost") || {})[ed.impPpId];
            var added = 0;
            if (pp && Array.isArray(pp.soal)) {
                keys.forEach(function(k) {
                    var q = normQuestion(pp.soal[parseInt(k, 10)]);
                    if (q) { ed.soal.push(q); added++; }
                });
            }
            ed.impPpPicked = {};
            ed.tab = "daftar";
            window.tsApp.toast("✅ " + added + " soal dimasukkan dari Pre/Post Test!", "success");
            renderEditorModal();
        },

        saveEditorCard: function() {
            var ed = _state.editor; if (!ed) return;
            var title = String(ed.title || "").trim();
            if (!title) { window.tsApp.toast("Judul kartu wajib diisi.", "error"); return; }
            if (!ed.soal || ed.soal.length === 0) { window.tsApp.toast("Tambahkan minimal 1 soal.", "error"); return; }

            var map = getLatihanMap();
            var uid = ed.tpObj.uid;
            var arr = Array.isArray(map[uid]) ? map[uid].slice() : [];
            var cardObj = {
                id: ed.cardId || ("rbl_" + Date.now() + "_" + Math.floor(Math.random() * 999)),
                title: title,
                level: ed.level || "LOTS",
                desc: String(ed.desc || "").trim(),
                soal: ed.soal,
                updatedAt: Date.now()
            };
            var exIdx = arr.findIndex(function(c) { return c && c.id === cardObj.id; });
            if (exIdx >= 0) arr[exIdx] = cardObj;
            else arr.push(cardObj);

            map[uid] = arr;
            saveLatihanMap(map);
            _state.editor = null;
            window.tsApp.closeModal("modal-ts-dynamic");
            window.tsApp.toast("💾 Kartu latihan tersimpan & tersinkron ke Cloud!", "success");
            renderSplitBody();
        },

        deleteCard: function(tpUid, cardId) {
            window.tsApp.dialog("confirm", "🗑️ Hapus Kartu Latihan?", "Kartu paket soal ini akan dihapus permanen dari TP ini.", "", function(ok) {
                if (!ok) return;
                var map = getLatihanMap();
                var next = (Array.isArray(map[tpUid]) ? map[tpUid] : []).filter(function(c) { return c && c.id !== cardId; });
                if (next.length > 0) map[tpUid] = next;
                else delete map[tpUid];
                saveLatihanMap(map);
                window.tsApp.toast("Kartu latihan dihapus.", "");
                renderSplitBody();
            });
        }
    };

    // Shortcut panah kiri/kanan saat di Runner Mode 1 Slide
    document.addEventListener("keydown", function(e) {
        var qs = _state.quizSession;
        if (!_state.active || !qs || qs.viewMode !== "focus" || qs.finished || qs.filterMode === "wrong") return;
        var act = document.activeElement;
        if (act && (act.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/i.test(act.tagName))) return;
        if (e.key === "ArrowRight") { e.preventDefault(); window.tsRbLatihan.stepSoal(1); }
        else if (e.key === "ArrowLeft") { e.preventDefault(); window.tsRbLatihan.stepSoal(-1); }
    });
})();
