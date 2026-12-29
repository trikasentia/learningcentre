/* =========================================================================
   TRIKA SENTIA — MESIN CONTENT BLOCK A4 LANDSCAPE & TOOLBAR LENGKAP
   File: modul-rb-blocks.js
   - Lembar A4 Landscape Fix: 1123 x 794 px (297 x 210 mm, margin 1,5 cm)
   - Deteksi overflow + Garis potong merah + Tombol Pisah ke Lembar Baru
   - Toolbar Rich-Text Lengkap + Media Cloudinary + Link Embed + Simbol + LaTeX
   - Mode Coret (Draw) di atas kertas + Setting Pola/Warna Blok
   - Blok Kuis Inline (Edit/Preview, Tarik Bank Soal, Focus Mode, Auto-Sync)
   - Mode Presentasi 1-Page Fullscreen & Cetak PDF / Export Word A4 Landscape
   ========================================================================= */

(function() {
    var A4_W = 1123;
    var A4_H = 794;
    var A4_MARGIN = 56.7;

    var _activeBlockIdx = 0;
    var _activeCol = 1;
    var _savedRange = null;
    var _quizModeMap = {};
    var _saveTimers = {};
    var _focusQuizSession = null;
    var _presentActive = false;
    var _presentIdx = 0;
    var _presentSlug = "";
    var _presentPickerOpen = false;
    var _presentDrawActive = false;
    var _qFormState = { slug: "", blockIdx: -1, qIdx: -1, options: ["", "", "", "", ""], correct: ["A"] };

    // State Mode Coret (Draw)
    var _drawMode = false;
    var _drawColor = "#EA5B4F";
    var _drawSize = 3;
    var _drawEraser = false;

    var SYMBOLS_LIST = [
        "±", "×", "÷", "≠", "≈", "≤", "≥", "∞", "√", "∛", "π", "θ", "α", "β", "γ", "Δ", "Σ", "Ω",
        "°", "°C", "²", "³", "½", "¼", "¾", "→", "←", "↔", "⇒", "⇔", "↑", "↓", "∈", "∉", "⊂", "∪", "∩", "∅", "∴", "∵", "∠", "⊥", "∥"
    ];

    function esc(s) {
        return window.tsApp ? window.tsApp.escapeHtml(s) : String(s || "");
    }

    function escJs(s) {
        return window.tsApp ? window.tsApp.escapeJsStr(s) : String(s || "").replace(/\\/g, "\\\\").replace(/'/g, "\\'");
    }

    function stripHtml(html) {
        var d = document.createElement("div");
        d.innerHTML = String(html || "").replace(/<br\s*\/?>/gi, " ");
        return (d.textContent || d.innerText || "").replace(/\s+/g, " ").trim();
    }

    function sanitizeKey(raw) {
        return String(raw || "x").trim().toLowerCase().replace(/[^a-z0-9_-]+/g, "_").replace(/^_+|_+$/g, "") || "x";
    }

    function getContentsMap() {
        var m = window.tsDB.get("rbContents");
        return (m && typeof m === "object") ? m : {};
    }

    function normalizeBlock(b, fallbackId) {
        var obj = Object.assign({
            id: fallbackId || ("blk_" + Date.now() + "_" + Math.floor(Math.random() * 999)),
            type: "text",
            sheetType: "a4",
            title: "Judul Materi...",
            html: "<p>Ketik materi pembelajaran di sini...</p>",
            html2: "",
            cols: 1,
            bg: "#ffffff",
            color: "#1e293b",
            pattern: "",
            drawing: "",
            collapsed: false,
            tpKode: "",
            tpLevel: "LOTS",
            questions: [],
            slides: [],
            activeSlide: 0,
            voiceMode: "monolog",
            voiceAccent: "en-US",
            voiceScript: "",
            voiceSpeakers: [],
            audioUrl: ""
        }, b || {});
        if (obj.type === "quiz" || obj.type === "pdf_slides" || obj.type === "voice") obj.sheetType = "media";
        if (!obj.sheetType) obj.sheetType = "a4";
        if (!Array.isArray(obj.slides)) obj.slides = [];
        return obj;
    }

    function getBlocksForSlug(slug) {
        var map = getContentsMap();
        var arr = map[slug];
        if (!Array.isArray(arr) || arr.length === 0) {
            return [normalizeBlock({
                id: "blk_" + sanitizeKey(slug) + "_init",
                type: "text",
                sheetType: "a4",
                title: "Judul Materi...",
                html: "<p>Ketik materi pembelajaran pada lembar <b>A4 Landscape</b> ini, atau gunakan toolbar di atas untuk menyisipkan <b>Media</b>, <b>Link</b>, <b>Tabel</b>, <b>Simbol</b>, <b>LaTeX</b>, maupun <b>Kuis</b>...</p>"
            })];
        }
        return arr.map(function(b, i) { return normalizeBlock(b, "blk_" + sanitizeKey(slug) + "_" + i); });
    }

    function saveBlocksForSlug(slug, blocks, skipSyncQuiz) {
        var map = getContentsMap();
        map[slug] = blocks;
        window.tsDB.set("rbContents", map);
        if (window.tsRuangBelajar && typeof window.tsRuangBelajar.setSyncStatus === "function") {
            window.tsRuangBelajar.setSyncStatus("☁️ Tersimpan", "#86EFAC");
        }
        if (!skipSyncQuiz) {
            syncPageQuizzesToBankSoal(slug, blocks, false);
        }
    }

    function rerenderPage() {
        if (window.tsRuangBelajar && typeof window.tsRuangBelajar.rerender === "function") {
            window.tsRuangBelajar.rerender();
        }
    }

    // Rekam seleksi teks agar tombol toolbar tidak kehilangan fokus
    if (!window._rbSelectionBound) {
        window._rbSelectionBound = true;
        document.addEventListener("selectionchange", function() {
            var sel = window.getSelection();
            if (!sel || sel.rangeCount === 0) return;
            var r = sel.getRangeAt(0);
            var node = r.commonAncestorContainer;
            var el = node.nodeType === 3 ? node.parentElement : node;
            if (el && el.closest && el.closest(".rb-a4-editable")) {
                _savedRange = r.cloneRange();
            }
        });
    }

    function restoreEditorSelection() {
        var ed = document.getElementById("rb-ed-" + _activeBlockIdx + "-" + _activeCol) || document.getElementById("rb-ed-" + _activeBlockIdx + "-1");
        if (ed) ed.focus();
        if (_savedRange) {
            try {
                var sel = window.getSelection();
                sel.removeAllRanges();
                sel.addRange(_savedRange);
            } catch (e) {}
        }
        return ed;
    }

    // =========================================================================
    // 1. CSS TOOLBAR LENGKAP & LEMBAR KERTAS A4 LANDSCAPE (1123 x 794 PX)
    // =========================================================================
    function injectBlockStyles() {
        if (document.getElementById("ts-rb-blocks-css-v2")) return;
        var oldCss = document.getElementById("ts-rb-blocks-css");
        if (oldCss) oldCss.remove();

        var st = document.createElement("style");
        st.id = "ts-rb-blocks-css-v2";
        st.textContent =
            /* TOOLBAR RICH-TEXT LENGKAP */
            ".rb-toolbar-wrap { position:sticky; top:94px; z-index:400; width:100%; background:#FFFFFF; border-bottom:1.5px solid #CBD5E1; padding:6px 12px; display:flex; align-items:center; justify-content:center; gap:4px; flex-wrap:wrap; box-shadow:0 3px 10px rgba(15,23,42,0.08); }" +
            ".rb-tb-group { display:inline-flex; align-items:center; gap:3px; padding:0 4px; border-right:1px solid #E2E8F0; }" +
            ".rb-tb-group:last-child { border-right:none; }" +
            ".rb-tb-btn { border:1px solid transparent; background:transparent; color:#1E293B; border-radius:6px; padding:4px 7px; font-family:var(--ts-font-body); font-size:12px; font-weight:700; cursor:pointer; display:inline-flex; align-items:center; gap:4px; transition:0.12s; white-space:nowrap; }" +
            ".rb-tb-btn:hover { background:#F1F5F9; border-color:#CBD5E1; }" +
            ".rb-tb-btn.is-active { background:#072531; color:#FBC02D; border-color:#072531; }" +
            ".rb-tb-sel { border:1px solid #CBD5E1; background:#F8FAFC; color:#1E293B; border-radius:6px; padding:3px 6px; font-family:var(--ts-font-body); font-size:11.5px; font-weight:700; cursor:pointer; outline:none; }" +
            ".rb-tb-sel:focus { border-color:var(--ts-orange); }" +
            ".rb-tb-pill { border:1px solid transparent; border-radius:7px; padding:4px 9px; font-family:var(--ts-font-body); font-size:11.5px; font-weight:800; cursor:pointer; display:inline-flex; align-items:center; gap:4px; white-space:nowrap; }" +
            ".rb-tb-pill.media { background:#E0F2FE; color:#0369A1; border-color:#7DD3FC; }" +
            ".rb-tb-pill.link  { background:#DCFCE7; color:#15803D; border-color:#86EFAC; }" +
            ".rb-tb-pill.quiz  { background:#F3E8FF; color:#6D28D9; border-color:#D8B4FE; }" +
            ".rb-tb-pill.voice { background:#CCFBF1; color:#0F766E; border-color:#5EEAD4; }" +
            ".rb-tb-pill.sym   { background:#E0E7FF; color:#3730A3; border-color:#A5B4FC; }" +
            ".rb-tb-pill.latex { background:#FEF3C7; color:#B45309; border-color:#FCD34D; }" +
            ".rb-tb-pill.draw  { background:#FFF4CC; color:#7A3B00; border-color:#F59E0B; }" +
            ".rb-tb-pill.draw.is-on { background:#EA5B4F; color:#FFFFFF; border-color:#DC2626; }" +
            ".rb-tb-pill.add   { background:var(--ts-orange); color:#FFFFFF; }" +
            ".rb-tb-color { width:24px; height:24px; padding:1px; border:1px solid #CBD5E1; border-radius:5px; cursor:pointer; background:#fff; }" +

            /* BAR KONTROL CORET (DRAW) */
            ".rb-draw-subbar { position:sticky; top:138px; z-index:395; width:100%; background:#FEF9C3; border-bottom:1.5px solid #F59E0B; padding:6px 14px; display:flex; align-items:center; justify-content:center; gap:10px; flex-wrap:wrap; font-size:12px; font-weight:700; color:#78350F; }" +
            ".rb-draw-swatch { width:22px; height:22px; border-radius:50%; border:2px solid #fff; box-shadow:0 0 0 1px #94A3B8; cursor:pointer; }" +
            ".rb-draw-swatch.active { transform:scale(1.2); box-shadow:0 0 0 2.5px #072531; }" +

            /* KONTAINER SEMUA BLOK */
            ".rb-blocks-stack { width:100%; display:flex; flex-direction:column; align-items:center; gap:26px; }" +
            ".rb-block-outer { width:100%; display:flex; flex-direction:column; align-items:center; position:relative; }" +

            /* LEMBAR A4 LANDSCAPE FIX: 1123 x 794 px (Skala presisi via zoom) */
            ".rb-sheet-shell.is-a4 { width:1123px; max-width:1123px; min-width:1123px; zoom:var(--rb-a4-scale, 1); background:#FFFFFF; border-radius:6px; box-shadow:0 10px 28px rgba(15,23,42,0.16); border:1px solid #94A3B8; overflow:visible; position:relative; }" +
            ".rb-sheet-shell.is-media { width:var(--rb-a4-visual-w, 940px); max-width:100%; zoom:1; background:#FFFFFF; border-radius:10px; box-shadow:0 8px 24px rgba(15,23,42,0.12); border:1.5px solid #CBD5E1; overflow:visible; position:relative; }" +

            /* STRIP ADMIN GELAP DI ATAS KERTAS (ALA MARDIKAWAN) */
            ".rb-a4-strip { background:#1E293B; color:#F8FAFC; padding:6px 12px; border-radius:6px 6px 0 0; display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap; font-size:11px; }" +
            ".rb-a4-strip-left { display:flex; align-items:center; gap:6px; flex-wrap:wrap; flex:1; min-width:200px; }" +
            ".rb-a4-strip-right { display:flex; align-items:center; gap:5px; flex-wrap:wrap; flex-shrink:0; }" +
            ".rb-head-tp-sel { max-width:210px; border:1px solid #7DD3FC; background:#E0F2FE; color:#0369A1; border-radius:999px; padding:4px 10px; font-family:var(--ts-font-body); font-size:11px; font-weight:800; cursor:pointer; outline:none; text-overflow:ellipsis; }" +
            ".rb-head-tp-sel:focus { border-color:#0284C7; background:#FFFFFF; }" +
            ".rb-strip-sel.lvl { border:1px solid #C084FC; background:#6D28D9; color:#FFFFFF; border-radius:999px; padding:3px 9px; font-size:10.5px; font-weight:800; cursor:pointer; outline:none; }" +
            ".rb-strip-pill { border:1px solid rgba(255,255,255,0.28); background:rgba(255,255,255,0.12); color:#FFFFFF; border-radius:999px; padding:3px 10px; font-size:10.5px; font-weight:700; cursor:pointer; white-space:nowrap; }" +
            ".rb-strip-pill:hover { background:#FBC02D; color:#0F172A; border-color:#FBC02D; }" +
            ".rb-strip-pill.is-split { background:#EA580C; border-color:#FDE047; color:#FFFFFF; }" +
            ".rb-badge-fit { background:#15803D; color:#DCFCE7; padding:2px 8px; border-radius:999px; font-weight:800; font-size:10.5px; }" +
            ".rb-badge-over { background:#B91C1C; color:#FEE2E2; padding:2px 9px; border-radius:999px; font-weight:800; font-size:10.5px; }" +

            /* BAR JUDUL BLOK & KONTROL CEPAT */
            ".rb-blk-head { background:#F8FAFC; border-bottom:1px solid #E2E8F0; padding:9px 16px; display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap; }" +
            ".rb-blk-title-inp { flex:1; min-width:180px; border:none; background:transparent; font-family:var(--ts-font-display); font-size:16.5px; font-weight:700; color:#1E293B; outline:none; padding:2px 6px; border-radius:6px; }" +
            ".rb-blk-title-inp:focus { background:#FFFFFF; box-shadow:0 0 0 2px rgba(2,132,199,0.25); }" +
            ".rb-blk-ctrl-bar { display:inline-flex; align-items:center; gap:4px; background:#FFFFFF; border:1px solid #CBD5E1; border-radius:8px; padding:3px 5px; }" +
            ".rb-blk-ctrl-btn { border:none; background:transparent; color:#334155; padding:3px 7px; border-radius:5px; font-size:11px; font-weight:700; cursor:pointer; }" +
            ".rb-blk-ctrl-btn:hover { background:#F1F5F9; color:#072531; }" +
            ".rb-blk-ctrl-btn.danger:hover { background:#FEE2E2; color:#DC2626; }" +

            /* AREA KERTAS A4 LANDSCAPE (1123 x 794 PX, MARGIN 1.5 CM = 56.7 PX) */
            ".rb-paper-stage { position:relative; width:100%; }" +
            ".rb-sheet-shell.is-a4 .rb-a4-body { width:1123px; min-height:794px; padding:56.7px; box-sizing:border-box; position:relative; font-size:12pt; line-height:1.5; }" +
            ".rb-sheet-shell.is-a4.is-edit-guides .rb-a4-body:not(.pat-lines):not(.pat-grid):not(.pat-dots) { background-image:url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='1123' height='794' viewBox='0 0 1123 794'%3E%3Cpath d='M 36 56.7 L 56.7 56.7 L 56.7 36' fill='none' stroke='%23cbd5e1' stroke-width='1.5'/%3E%3Cpath d='M 1087 56.7 L 1066.3 56.7 L 1066.3 36' fill='none' stroke='%23cbd5e1' stroke-width='1.5'/%3E%3Cpath d='M 36 737.3 L 56.7 737.3 L 56.7 758' fill='none' stroke='%23cbd5e1' stroke-width='1.5'/%3E%3Cpath d='M 1087 737.3 L 1066.3 737.3 L 1066.3 758' fill='none' stroke='%23cbd5e1' stroke-width='1.5'/%3E%3C/svg%3E\"); background-repeat:no-repeat; background-position:top center; }" +
            ".rb-sheet-shell.is-media .rb-a4-body { width:100%; min-height:120px; padding:22px 26px; box-sizing:border-box; font-size:12pt; line-height:1.6; }" +

            /* POLA KERTAS */
            ".pat-lines { background-image:repeating-linear-gradient(0deg, transparent, transparent 31px, #E2E8F0 31px, #E2E8F0 32px) !important; }" +
            ".pat-grid  { background-image:linear-gradient(to right, #E2E8F0 1px, transparent 1px), linear-gradient(to bottom, #E2E8F0 1px, transparent 1px) !important; background-size:28px 28px !important; }" +
            ".pat-dots  { background-image:radial-gradient(#CBD5E1 1.3px, transparent 1.3px) !important; background-size:22px 22px !important; }" +

            ".rb-cols-grid { display:grid; gap:28px; width:100%; }" +
            ".rb-cols-grid.cols-2 { grid-template-columns:1fr 1fr; }" +
            ".rb-a4-editable { min-height:140px; outline:none; word-break:break-word; }" +
            ".rb-a4-editable > :first-child { margin-top:0 !important; padding-top:0 !important; }" +
            ".rb-a4-editable p, .rb-a4-editable div { margin-top:0; margin-bottom:0.45em; }" +
            ".rb-a4-editable h1, .rb-a4-editable h2, .rb-a4-editable h3 { margin:0.5em 0 0.3em 0; }" +
            ".rb-a4-editable ul, .rb-a4-editable ol { margin:0 0 0.45em 0; padding-left:1.5em; }" +
            ".rb-a4-editable.col-2 { border-left:2px dashed #CBD5E1; padding-left:22px; }" +
            ".rb-a4-editable img { max-width:100%; height:auto; border-radius:8px; margin:8px 0; }" +
            ".rb-a4-editable table { width:auto; max-width:100%; border-collapse:collapse; margin:10px 0; }" +
            ".rb-a4-editable th, .rb-a4-editable td { border:1px solid #64748B; padding:6px 10px; vertical-align:top; min-width:44px; }" +
            ".rb-qf-rich { min-height:54px; max-height:220px; overflow-y:auto; padding:8px 11px; border:1.5px solid var(--ts-border); border-radius:10px; background:#FFFFFF; font-family:var(--ts-font-body); font-size:13.5px; line-height:1.5; outline:none; word-break:break-word; }" +
            ".rb-qf-rich:focus { border-color:var(--ts-orange); box-shadow:0 0 0 3px rgba(245,138,31,0.16); }" +
            ".rb-qf-rich.is-opt { min-height:36px; max-height:130px; padding:6px 10px; flex:1; }" +
            ".rb-qf-rich img { max-width:100%; height:auto; border-radius:6px; margin:4px 0; }" +
            ".rb-a4-editable th { background:#F1F5F9; font-weight:800; }" +
            ".rb-callout-box { background:#FFF7EC; border-left:4px solid var(--ts-orange); border-radius:8px; padding:12px 16px; margin:10px 0; }" +

            /* GARIS POTONG MERAH BATAS 1 HALAMAN A4 LANDSCAPE (794PX) */
            ".rb-overflow-cut { position:absolute; left:0; right:0; top:794px; border-top:2.5px dashed #DC2626; z-index:45; pointer-events:none; text-align:center; }" +
            ".rb-overflow-cut span { display:inline-block; transform:translateY(-50%); background:#DC2626; color:#FFFFFF; font-size:10px; font-weight:800; padding:2px 12px; border-radius:999px; }" +

            /* KANVAS CORET (DRAW LAYER) */
            ".rb-draw-canvas { position:absolute; inset:0; width:100%; height:100%; z-index:35; pointer-events:none; touch-action:none; }" +
            ".rb-draw-canvas.active { pointer-events:auto; cursor:crosshair; }" +

            /* TOMBOL + TAMBAH BLOK DI BAWAH KERTAS */
            ".rb-add-below-btn { position:absolute; left:50%; bottom:-16px; transform:translateX(-50%); z-index:55; width:32px; height:32px; border-radius:50%; border:2px solid #FFFFFF; background:var(--ts-orange); color:#FFFFFF; font-size:18px; font-weight:800; cursor:pointer; box-shadow:0 4px 12px rgba(245,138,31,0.45); display:flex; align-items:center; justify-content:center; }" +
            ".rb-add-below-btn:hover { background:var(--ts-brown); transform:translateX(-50%) scale(1.1); }" +

            /* MEDIA EMBED & LINK CARD */
            ".rb-media-embed { margin:12px 0; border:1.5px solid #CBD5E1; border-radius:10px; overflow:hidden; background:#F8FAFC; }" +
            ".rb-media-embed iframe { width:100%; height:420px; border:none; display:block; }" +
            ".rb-media-embed video { width:100%; max-height:440px; display:block; background:#000; }" +
            ".rb-media-cap { padding:6px 12px; font-size:12px; font-weight:700; color:#334155; background:#F1F5F9; display:flex; justify-content:space-between; align-items:center; }" +
            ".rb-link-card { display:flex; align-items:center; justify-content:space-between; gap:10px; padding:10px 14px; margin:10px 0; background:#EFF6FF; border:1.5px solid #93C5FD; border-radius:10px; text-decoration:none; color:#1E3A8A; font-size:14px; }" +

            /* BLOK KUIS INLINE */
            ".rb-quiz-shell { display:flex; flex-direction:column; gap:12px; }" +
            ".rb-quiz-modebar { display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; padding-bottom:10px; border-bottom:1.5px solid #E2E8F0; }" +
            ".rb-quiz-qcard { background:#F8FAFC; border:1.5px solid #CBD5E1; border-left:4px solid #0284C7; border-radius:10px; padding:12px 14px; }" +
            ".rb-quiz-start { background:linear-gradient(135deg, #072531 0%, #0E4D64 60%, #0284C7 100%); color:#FFFFFF; border-radius:14px; padding:32px 20px; text-align:center; }" +

            /* OVERLAY FOCUS KUIS (FULL-SCREEN EFISIEN) & PRESENTASI 1-PAGE */
            "#rb-focus-overlay { position:fixed; inset:0; z-index:99500; background:#0F172A; display:flex; flex-direction:column; color:#0F172A; }" +
            ".rb-fr-top { background:#072531; color:#FFFFFF; padding:8px 16px; display:flex; justify-content:space-between; align-items:center; gap:12px; flex-wrap:nowrap; border-bottom:2px solid #38BDF8; flex-shrink:0; }" +
            ".rb-fr-top-left { display:flex; align-items:center; gap:10px; flex-shrink:0; min-width:0; }" +
            ".rb-fr-nums-strip { display:flex; align-items:center; gap:5px; overflow-x:auto; flex:1; justify-content:center; padding:2px 4px; scrollbar-width:none; }" +
            ".rb-fr-nums-strip::-webkit-scrollbar { display:none; }" +
            ".rb-fr-body { flex:1; min-height:0; overflow-y:auto; padding:12px 16px; display:flex; flex-direction:column; align-items:stretch; }" +
            ".rb-fr-stage { width:100%; max-width:none; flex:1; display:flex; flex-direction:column; gap:12px; min-height:0; }" +
            ".rb-fr-card { flex:1; width:100%; background:#FFFFFF; border-radius:14px; padding:26px 36px; box-shadow:0 12px 34px rgba(0,0,0,0.35); display:flex; flex-direction:column; box-sizing:border-box; }" +
            ".rb-fr-qmeta { display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:12px; padding-bottom:10px; border-bottom:1.5px solid #F1F5F9; }" +
            ".rb-fr-qtext { font-size:clamp(19px, 2vw, 25px); font-weight:700; color:#0F172A; margin-bottom:22px; line-height:1.52; }" +
            ".rb-fr-qtext img, .rb-fr-opt img, .rb-fr-bahas img { max-width:100%; height:auto; border-radius:8px; margin:6px 0; }" +
            ".rb-fr-opts-grid { display:grid; grid-template-columns:1fr; gap:12px; }" +
            ".rb-fr-opts-grid.is-2col { grid-template-columns:repeat(2, minmax(0, 1fr)); gap:14px; }" +
            ".rb-fr-opt { width:100%; text-align:left; padding:15px 18px; border:2px solid #CBD5E1; border-radius:12px; background:#FFFFFF; font-family:var(--ts-font-body); font-size:clamp(16px, 1.45vw, 20px); font-weight:600; color:#1E293B; cursor:pointer; display:flex; gap:12px; align-items:flex-start; line-height:1.4; transition:0.14s; }" +
            ".rb-fr-opt:hover:not(:disabled) { border-color:#0284C7; background:#F0F9FF; transform:translateY(-1px); }" +
            ".rb-fr-opt-key { min-width:32px; height:32px; border-radius:8px; background:#F1F5F9; border:1.5px solid #CBD5E1; color:#072531; font-size:15px; font-weight:800; display:inline-flex; align-items:center; justify-content:center; flex-shrink:0; }" +
            ".rb-fr-opt.is-picked { border-color:#0284C7; background:#E0F2FE; color:#072531; font-weight:800; }" +
            ".rb-fr-opt.is-picked .rb-fr-opt-key { background:#0284C7; border-color:#0284C7; color:#FFFFFF; }" +
            ".rb-fr-opt.is-correct { border-color:#16A34A !important; background:#DCFCE7 !important; color:#14532D !important; font-weight:800; }" +
            ".rb-fr-opt.is-correct .rb-fr-opt-key { background:#16A34A; border-color:#16A34A; color:#FFFFFF; }" +
            ".rb-fr-opt.is-wrong { border-color:#DC2626 !important; background:#FEE2E2 !important; color:#7F1D1D !important; font-weight:800; }" +
            ".rb-fr-opt.is-wrong .rb-fr-opt-key { background:#DC2626; border-color:#DC2626; color:#FFFFFF; }" +
            ".rb-fr-opt.is-dim { opacity:0.58; }" +
            ".rb-fr-opt:disabled { cursor:not-allowed; }" +
            ".rb-fr-fb { margin-top:16px; padding:12px 16px; border-radius:11px; font-size:clamp(14.5px, 1.25vw, 17px); }" +
            ".rb-fr-fb.is-correct { background:#DCFCE7; color:#166534; border:1.5px solid #86EFAC; }" +
            ".rb-fr-fb.is-wrong { background:#FEE2E2; color:#991B1B; border:1.5px solid #FCA5A5; }" +
            ".rb-fr-fb.is-info { background:#EEF2FF; color:#1E3A8A; border:1.5px solid #C7D4FE; }" +
            ".rb-fr-bahas { margin-top:12px; padding:15px 18px; background:#FFFDF5; border:1.5px solid #FDE68A; border-left:5px solid #8E44AD; border-radius:11px; font-size:clamp(14.5px, 1.25vw, 17px); color:#1E293B; line-height:1.58; }" +
            ".rb-fr-bottom { background:#072531; border-top:1px solid rgba(148,163,184,0.28); padding:10px 18px; display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; flex-shrink:0; }" +
            ".rb-fr-numbtn { min-width:30px; height:30px; padding:0 6px; border-radius:8px; border:1.5px solid rgba(255,255,255,0.28); background:rgba(255,255,255,0.1); color:#FFFFFF; font-size:12.5px; font-weight:800; cursor:pointer; flex-shrink:0; }" +
            ".rb-fr-numbtn.is-done { background:#16A34A; border-color:#86EFAC; }" +
            ".rb-fr-numbtn.is-wrong { background:#DC2626; border-color:#FCA5A5; }" +
            ".rb-fr-numbtn.is-info { background:#8E44AD; border-color:#D8B4FE; }" +
            ".rb-fr-numbtn.is-cur { background:#FBC02D; color:#072531; border-color:#FFFFFF; box-shadow:0 0 0 2px rgba(251,192,45,0.45); }" +
            ".rb-fr-rev-grid { display:grid; grid-template-columns:repeat(auto-fill, minmax(460px, 1fr)); gap:12px; }" +
            "@media (max-width: 820px) { .rb-fr-top { flex-wrap:wrap; padding:8px 12px; } .rb-fr-nums-strip { order:3; flex:1 0 100%; justify-content:flex-start; } .rb-fr-body { padding:8px 10px; } .rb-fr-card { padding:16px; } .rb-fr-opts-grid.is-2col { grid-template-columns:1fr; } .rb-fr-rev-grid { grid-template-columns:1fr; } .rb-fr-bottom { padding:8px 12px; } }" +

            /* TP PILL 1-BARIS DI HEADER BLOK (MODE MENGAJAR) */
            ".rb-tp-head-pill { display:inline-flex; align-items:center; gap:6px; max-width:360px; padding:3px 10px 3px 4px; border-radius:999px; background:#E0F2FE; border:1px solid #7DD3FC; color:#0C4A6E; font-size:11.5px; font-weight:700; cursor:pointer; }" +
            ".rb-tp-head-pill:hover { background:#BAE6FD; }" +
            ".rb-tp-head-pill .tp-cd { background:#0284C7; color:#FFFFFF; padding:1px 7px; border-radius:999px; font-size:10.5px; font-weight:800; flex-shrink:0; }" +
            ".rb-tp-head-pill .tp-tx { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; min-width:0; }" +
            ".rb-tp-head-pill.is-exp { border-radius:10px; align-items:flex-start; } .rb-tp-head-pill.is-exp .tp-tx { white-space:normal; }" +

            /* BAR BAWAH PRESENTASI 1-PAGE FULLSCREEN (PAGE PICKER + DRAW) */
            ".rb-pres-stage { flex:1; overflow:auto; display:flex; align-items:stretch; justify-content:center; padding:8px 10px 48px; position:relative; }" +
            ".rb-pres-full-sheet { width:100%; max-width:none; min-height:calc(100dvh - 58px); padding:26px 40px 46px 40px; border-radius:10px; box-shadow:0 14px 40px rgba(0,0,0,0.45); position:relative; box-sizing:border-box; font-size:15.5pt; line-height:1.58; display:flex; flex-direction:column; }" +
            ".rb-pres-full-sheet img { max-width:100%; height:auto; border-radius:8px; }" +
            ".rb-pres-full-sheet table { width:100%; border-collapse:collapse; margin:10px 0; } .rb-pres-full-sheet th, .rb-pres-full-sheet td { border:1px solid #64748B; padding:7px 11px; }" +
            ".rb-pres-full-sheet .rb-slide-footer { left:40px; right:40px; bottom:12px; }" +
            "@media (max-width:780px) { .rb-pres-full-sheet { padding:16px 16px 42px 16px; font-size:13pt; } .rb-pres-full-sheet .rb-slide-footer { left:16px; right:16px; } }" +
            ".rb-pres-draw-bar { position:fixed; top:10px; left:50%; transform:translateX(-50%); z-index:99700; background:rgba(15,23,42,0.94); color:#F8FAFC; border:1px solid rgba(148,163,184,0.35); border-radius:999px; padding:5px 12px; display:flex; align-items:center; gap:8px; box-shadow:0 8px 24px rgba(0,0,0,0.45); }" +
            ".rb-pres-corner { position:fixed; left:16px; bottom:10px; z-index:99610; max-width:calc(50vw - 190px); color:#E2E8F0; font-size:13px; font-weight:800; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; pointer-events:none; text-shadow:0 1px 4px rgba(0,0,0,0.65); }" +
            ".rb-pres-nav { position:fixed; bottom:8px; left:50%; transform:translateX(-50%); z-index:99620; display:flex; align-items:center; gap:6px; padding:5px 10px; max-width:96vw; background:rgba(15,23,42,0.93); backdrop-filter:blur(8px); color:#F8FAFC; border:1px solid rgba(148,163,184,0.35); border-radius:999px; box-shadow:0 8px 24px rgba(0,0,0,0.48); }" +
            ".rb-pnav-btn { border:1px solid rgba(255,255,255,0.22); background:rgba(255,255,255,0.1); color:#FFFFFF; border-radius:999px; padding:4px 10px; font-family:inherit; font-size:11px; font-weight:700; cursor:pointer; white-space:nowrap; }" +
            ".rb-pnav-btn:hover:not(:disabled) { background:#38BDF8; color:#072531; border-color:#38BDF8; }" +
            ".rb-pnav-btn:disabled { opacity:0.35; cursor:not-allowed; }" +
            ".rb-pnav-btn.is-draw { background:#FEF08A; color:#072531; border-color:#FACC15; }" +
            ".rb-pnav-btn.is-draw.on { background:#16A34A; color:#FFFFFF; border-color:#4ADE80; }" +
            ".rb-pnav-btn.is-exit { background:#DC2626; border-color:#EF4444; color:#FFFFFF; }" +
            ".rb-pres-menu { position:absolute; bottom:calc(100% + 10px); left:50%; transform:translateX(-50%); width:min(330px, 88vw); background:#0F172A; border:1.5px solid #38BDF8; border-radius:12px; box-shadow:0 14px 36px rgba(0,0,0,0.6); overflow:hidden; display:flex; flex-direction:column; }" +
            ".rb-pres-mitem { width:100%; border:none; background:transparent; color:#E2E8F0; text-align:left; padding:8px 11px; border-radius:8px; font-size:12px; font-weight:600; cursor:pointer; display:flex; align-items:center; gap:8px; }" +
            ".rb-pres-mitem:hover { background:rgba(56,189,248,0.2); color:#FFFFFF; }" +
            ".rb-pres-mitem.active { background:#0284C7; color:#FFFFFF; font-weight:800; }" +
            ".rb-slide-footer { position:absolute; left:56.7px; right:56.7px; bottom:14px; padding-top:5px; border-top:1px solid #CBD5E1; display:flex; justify-content:space-between; align-items:center; font-size:10.5pt; color:#475569; pointer-events:none; }" +

            "@media (max-width: 780px) { .rb-toolbar-wrap { top:54px; padding:5px 6px; } .rb-sheet-shell.is-a4, .rb-sheet-shell.is-media { width:100% !important; min-width:0 !important; max-width:100% !important; zoom:1 !important; } .rb-sheet-shell.is-a4 .rb-a4-body { width:100% !important; min-height:260px !important; padding:16px 14px !important; font-size:14.5px !important; } .rb-cols-grid.cols-2 { grid-template-columns:1fr; } .rb-a4-editable.col-2 { border-left:none; border-top:2px dashed #CBD5E1; padding-left:0; padding-top:12px; } .rb-tp-head-pill { max-width:170px; font-size:10.5px; } .rb-pres-corner { display:none; } }";
        document.head.appendChild(st);
    }

    // =========================================================================
    // 2. AUTO-SYNC SOAL BLOK KUIS -> BANK SOAL TRIKA SENTIA
    // =========================================================================
    function syncPageQuizzesToBankSoal(slug, blocks, showToast) {
        if (!window.tsRuangBelajar) return;
        var ctx = window.tsRuangBelajar.getActivePageContext();
        if (!ctx || ctx.page.slug !== slug) return;

        var bank = window.tsDB.get("bankSoal") || {};
        var prefix = "rb_" + sanitizeKey(slug) + "_";
        var groups = {};
        var user = window.tsAuth.getUser();

        (blocks || []).forEach(function(b) {
            if (!b || b.type !== "quiz" || !Array.isArray(b.questions) || b.questions.length === 0) return;
            var kode = String(b.tpKode || "").trim();
            var lvl = ["LOTS", "MOTS", "HOTS"].indexOf(b.tpLevel) !== -1 ? b.tpLevel : "LOTS";
            var tpObj = ctx.tpList.find(function(t) { return t.kode === kode; });
            var topik = tpObj ? (window.tsRuangBelajar.ringkasTopikDariTP(tpObj.teks) || kode) : (b.title && b.title !== "Kuis Pemahaman" ? b.title : "Umum");
            var safeK = sanitizeKey(kode || b.id);
            var syncKey = prefix + safeK + "_" + lvl.toLowerCase();

            if (!groups[syncKey]) {
                groups[syncKey] = {
                    id: syncKey,
                    kelas: ctx.kelas === "Umum" ? "SD Kelas 4" : ctx.kelas,
                    mapel: ctx.mapel === "Umum" ? "MTK" : ctx.mapel,
                    bab: ctx.babTitle || ctx.page.title,
                    topik: topik,
                    tpKode: kode,
                    kesulitan: lvl,
                    fromRuangBelajar: true,
                    sourceSlug: slug,
                    soal: [],
                    author: user ? user.nama : "Tutor",
                    updatedAt: window.tsApp.getTodayISO()
                };
            }
            groups[syncKey].soal = groups[syncKey].soal.concat(JSON.parse(JSON.stringify(b.questions)));
        });

        var activeKeys = Object.keys(groups);
        var changed = false;
        Object.keys(bank).forEach(function(k) {
            if (k.indexOf(prefix) === 0 && activeKeys.indexOf(k) === -1) {
                delete bank[k];
                changed = true;
            }
        });
        activeKeys.forEach(function(k) {
            bank[k] = groups[k];
            changed = true;
        });
        if (changed) window.tsDB.set("bankSoal", bank);

        if (showToast) {
            var totalQ = activeKeys.reduce(function(sum, k) { return sum + groups[k].soal.length; }, 0);
            window.tsApp.toast(totalQ > 0 ? ("🔗 " + totalQ + " soal tersinkron otomatis ke Bank Soal!") : "Belum ada soal di blok kuis halaman ini.", totalQ > 0 ? "success" : "");
        }
    }

    // =========================================================================
    // 3. HELPER CLOUDINARY, LINK EMBED, & DETEKSI MELUBER A4 LANDSCAPE
    // =========================================================================
    async function uploadFileToCloudinary(file) {
        var cfg = window.tsDB.get("config") || {};
        var cl = cfg.cloudinary || {};
        var cloudName = cl.cloudName || "gftacjon";
        var uploadPreset = cl.uploadPreset || "trika_preset";

        var fd = new FormData();
        fd.append("file", file);
        fd.append("upload_preset", uploadPreset);

        var res = await fetch("https://api.cloudinary.com/v1_1/" + cloudName + "/auto/upload", { method: "POST", body: fd });
        var data = await res.json().catch(function() { return {}; });
        if (!res.ok || !data || !data.secure_url) {
            throw new Error((data && data.error && data.error.message) ? data.error.message : ("HTTP " + res.status));
        }
        return { url: data.secure_url, resourceType: data.resource_type || "auto" };
    }

    function buildEmbedHtmlFromUrl(rawUrl, titleOpt) {
        var url = String(rawUrl || "").trim();
        if (!url) return "";
        if (!/^https?:\/\//i.test(url)) url = "https://" + url;
        var title = String(titleOpt || "").trim();

        var ytMatch = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/);
        if (ytMatch && ytMatch[1]) {
            return '<div class="rb-media-embed" contenteditable="false"><iframe src="https://www.youtube.com/embed/' + ytMatch[1] + '" allowfullscreen></iframe><div class="rb-media-cap"><span>▶️ ' + esc(title || "Video YouTube") + '</span><a href="' + esc(url) + '" target="_blank" rel="noopener">Buka ↗</a></div></div><p><br></p>';
        }
        var gdMatch = url.match(/drive\.google\.com\/file\/d\/([A-Za-z0-9_-]+)/);
        if (gdMatch && gdMatch[1]) {
            return '<div class="rb-media-embed" contenteditable="false"><iframe src="https://drive.google.com/file/d/' + gdMatch[1] + '/preview" allowfullscreen></iframe><div class="rb-media-cap"><span>📄 ' + esc(title || "Dokumen Google Drive") + '</span><a href="' + esc(url) + '" target="_blank" rel="noopener">Buka ↗</a></div></div><p><br></p>';
        }
        if (/\.(png|jpe?g|gif|webp|svg)(\?.*)?$/i.test(url)) {
            return '<div class="rb-media-embed" contenteditable="false"><img src="' + esc(url) + '" alt="' + esc(title || "Gambar") + '" style="width:100%; max-height:460px; object-fit:contain; background:#fff; display:block;">' + (title ? '<div class="rb-media-cap"><span>🖼️ ' + esc(title) + '</span></div>' : '') + '</div><p><br></p>';
        }
        if (/\.(mp4|webm|mov)(\?.*)?$/i.test(url)) {
            return '<div class="rb-media-embed" contenteditable="false"><video src="' + esc(url) + '" controls></video>' + (title ? '<div class="rb-media-cap"><span>🎬 ' + esc(title) + '</span></div>' : '') + '</div><p><br></p>';
        }
        return '<a href="' + esc(url) + '" target="_blank" rel="noopener" class="rb-link-card" contenteditable="false"><div><div style="font-weight:800;">🔗 ' + esc(title || url) + '</div><div style="font-size:11.5px; opacity:0.8; word-break:break-all;">' + esc(url) + '</div></div><span class="ts-badge ts-badge-blue">Buka ↗</span></a><p><br></p>';
    }

    function insertHtmlIntoActiveBlock(htmlSnippet, switchToMediaIfEmbed) {
        var ctx = window.tsRuangBelajar && window.tsRuangBelajar.getActivePageContext();
        if (!ctx) return;
        var slug = ctx.page.slug;
        var blocks = getBlocksForSlug(slug);
        var idx = Math.max(0, Math.min(blocks.length - 1, _activeBlockIdx));

        if (!blocks[idx] || blocks[idx].type !== "text") {
            blocks.splice(idx + 1, 0, normalizeBlock({
                id: "blk_" + Date.now(),
                type: "text",
                sheetType: switchToMediaIfEmbed ? "media" : "a4",
                title: switchToMediaIfEmbed ? "Media & Referensi" : "Judul Materi...",
                html: htmlSnippet,
                tpKode: blocks[idx] ? (blocks[idx].tpKode || "") : ""
            }));
            _activeBlockIdx = idx + 1;
            saveBlocksForSlug(slug, blocks, true);
            rerenderPage();
            return;
        }

        var field = (_activeCol === 2 && blocks[idx].cols === 2) ? "html2" : "html";
        var edEl = document.getElementById("rb-ed-" + idx + "-" + (field === "html2" ? "2" : "1"));
        if (edEl) {
            edEl.innerHTML = edEl.innerHTML + htmlSnippet;
            blocks[idx][field] = edEl.innerHTML;
        } else {
            blocks[idx][field] = (blocks[idx][field] || "") + htmlSnippet;
        }
        if (switchToMediaIfEmbed) blocks[idx].sheetType = "media";
        saveBlocksForSlug(slug, blocks, true);
        rerenderPage();
    }

    function refreshA4OverflowSingle(idx) {
        var bodyEl = document.getElementById("rb-a4-body-" + idx);
        var badgeEl = document.getElementById("rb-a4-badge-" + idx);
        var splitBtn = document.getElementById("rb-a4-split-" + idx);
        var cutEl = document.getElementById("rb-a4-cut-" + idx);
        if (!bodyEl) return;

        var h = bodyEl.scrollHeight || 0;
        var isOver = h > (A4_H + 8);
        if (badgeEl) {
            if (isOver) {
                badgeEl.className = "rb-badge-over";
                badgeEl.textContent = "⚠️ Melebihi 1 hal (~" + (h / A4_H).toFixed(1) + ")";
            } else {
                badgeEl.className = "rb-badge-fit";
                badgeEl.textContent = "✅ Pas 1 Hal A4";
            }
        }
        if (splitBtn) splitBtn.style.display = isOver ? "inline-flex" : "none";
        if (cutEl) cutEl.style.display = isOver ? "block" : "none";
    }

    // =========================================================================
    // 4. KANVAS CORET (DRAW LAYER) PER CONTENT BLOCK
    // =========================================================================
    function getDrawingSourceForBlock(b) {
        if (!b) return "";
        if (b.type === "pdf_slides") {
            var sls = Array.isArray(b.slides) ? b.slides : [];
            var sIdx = Math.max(0, Math.min(sls.length - 1, Number(b.activeSlide) || 0));
            return (sls[sIdx] && sls[sIdx].drawing) ? sls[sIdx].drawing : "";
        }
        return b.drawing || "";
    }

    function setDrawingSourceForBlock(b, dataUrl) {
        if (!b) return;
        if (b.type === "pdf_slides") {
            var sls = Array.isArray(b.slides) ? b.slides : [];
            var sIdx = Math.max(0, Math.min(sls.length - 1, Number(b.activeSlide) || 0));
            if (sls[sIdx]) sls[sIdx].drawing = dataUrl;
        } else {
            b.drawing = dataUrl;
        }
    }

    function initDrawCanvasesForSlug(slug) {
        var blocks = getBlocksForSlug(slug);
        blocks.forEach(function(b, idx) {
            var cvs = document.getElementById("rb-draw-cvs-" + idx);
            var stage = document.getElementById("rb-stage-" + idx);
            if (!cvs || !stage) return;

            var w = Math.max(300, stage.offsetWidth || A4_W);
            var h = Math.max(200, stage.offsetHeight || A4_H);
            cvs.width = w;
            cvs.height = h;
            var ctx2d = cvs.getContext("2d");
            ctx2d.clearRect(0, 0, w, h);

            var drawSrc = getDrawingSourceForBlock(b);
            if (drawSrc) {
                var img = new Image();
                img.onload = function() { ctx2d.drawImage(img, 0, 0, w, h); };
                img.src = drawSrc;
            }

            if (cvs.getAttribute("data-bound") === "1") return;
            cvs.setAttribute("data-bound", "1");

            var drawing = false, lastX = 0, lastY = 0;
            function getPt(ev) {
                var rc = cvs.getBoundingClientRect();
                return {
                    x: ((ev.clientX - rc.left) / Math.max(1, rc.width)) * cvs.width,
                    y: ((ev.clientY - rc.top) / Math.max(1, rc.height)) * cvs.height
                };
            }
            cvs.addEventListener("pointerdown", function(ev) {
                if (!_drawMode) return;
                ev.preventDefault();
                drawing = true;
                var pt = getPt(ev);
                lastX = pt.x; lastY = pt.y;
                try { cvs.setPointerCapture(ev.pointerId); } catch (e) {}
            });
            cvs.addEventListener("pointermove", function(ev) {
                if (!drawing || !_drawMode) return;
                ev.preventDefault();
                var pt = getPt(ev);
                var c2 = cvs.getContext("2d");
                c2.save();
                if (_drawEraser) {
                    c2.globalCompositeOperation = "destination-out";
                    c2.lineWidth = 22;
                } else {
                    c2.globalCompositeOperation = "source-over";
                    c2.strokeStyle = _drawColor;
                    c2.lineWidth = _drawSize;
                }
                c2.lineCap = "round";
                c2.lineJoin = "round";
                c2.beginPath();
                c2.moveTo(lastX, lastY);
                c2.lineTo(pt.x, pt.y);
                c2.stroke();
                c2.restore();
                lastX = pt.x; lastY = pt.y;
            });
            function endStroke(ev) {
                if (!drawing) return;
                drawing = false;
                try { cvs.releasePointerCapture(ev.pointerId); } catch (e) {}
                var list = getBlocksForSlug(slug);
                if (list[idx]) {
                    setDrawingSourceForBlock(list[idx], cvs.toDataURL("image/png"));
                    saveBlocksForSlug(slug, list, true);
                }
            }
            cvs.addEventListener("pointerup", endStroke);
            cvs.addEventListener("pointercancel", endStroke);
        });
    }

    // =========================================================================
    // 5. BUILDER KUIS INLINE (EDIT / PREVIEW)
    // =========================================================================
    function renderQuizBlockBodyHtml(ctx, b, bIdx, isPagePreview) {
        var qs = Array.isArray(b.questions) ? b.questions : [];
        var modeKey = ctx.page.slug + "__" + b.id;
        var activeTab = isPagePreview ? "preview" : (_quizModeMap[modeKey] || "edit");
        var slugJs = escJs(ctx.page.slug);
        var idJs = escJs(b.id);

        var modeBar = !isPagePreview
            ? '<div class="rb-quiz-modebar">' +
                '<div style="display:flex; gap:5px;">' +
                    '<button type="button" class="ts-btn ' + (activeTab === "edit" ? 'ts-btn-brown' : 'ts-btn-outline') + ' ts-btn-xs" onclick="window.tsRbBlocks.setQuizMode(\'' + slugJs + '\',\'' + idJs + '\',\'edit\')">✏️ Edit (' + qs.length + ')</button>' +
                    '<button type="button" class="ts-btn ' + (activeTab === "preview" ? 'ts-btn-primary' : 'ts-btn-outline') + ' ts-btn-xs" onclick="window.tsRbBlocks.setQuizMode(\'' + slugJs + '\',\'' + idJs + '\',\'preview\')">👁️ Preview</button>' +
                '</div>' +
                '<div style="display:flex; gap:5px; flex-wrap:wrap;">' +
                    '<button type="button" class="ts-btn ts-btn-primary ts-btn-xs" onclick="window.tsRbBlocks.openQuestionFormModal(' + bIdx + ', -1)">➕ Tambah Soal</button>' +
                    '<button type="button" class="ts-btn ts-btn-gold ts-btn-xs" onclick="window.tsRbBlocks.openBulkEditQuizModal(' + bIdx + ')">✏️ Edit Massal</button>' +
                    '<button type="button" class="ts-btn ts-btn-success ts-btn-xs" onclick="window.tsRbBlocks.openPullFromBankModal(' + bIdx + ')">📥 Tarik Bank Soal</button>' +
                    '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsRbBlocks.exportQuizDoc(\'pdf\',' + bIdx + ')">🖨️ PDF</button>' +
                    '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsRbBlocks.exportQuizDoc(\'word\',' + bIdx + ')">📄 Word</button>' +
                '</div>' +
              '</div>'
            : '';

        if (activeTab === "preview") {
            return '<div class="rb-quiz-shell">' + modeBar +
                '<div class="rb-quiz-start">' +
                    '<div style="font-size:32px; margin-bottom:6px;">🧩</div>' +
                    '<h3 style="margin:0 0 6px; color:#ffffff; font-size:20px;">' + esc(b.title || "Kuis Pemahaman") + '</h3>' +
                    '<div style="font-size:12.5px; color:#BAE6FD; margin-bottom:16px;">' + qs.length + ' Butir Soal' + (b.tpKode ? ' • TP ' + esc(b.tpKode) : '') + ' • Tingkat ' + esc(b.tpLevel || "LOTS") + '</div>' +
                    (qs.length > 0
                        ? '<button type="button" class="ts-btn ts-btn-gold" style="padding:12px 30px; font-size:15px;" onclick="window.tsRbBlocks.startFocusQuiz(' + bIdx + ')">🚀 Mulai Kuis Sekarang (' + qs.length + ' Soal)</button>'
                        : '<div style="font-size:12.5px; color:#FDE047;">Belum ada soal. Pindah ke tab <b>✏️ Edit</b> untuk menambahkan soal.</div>') +
                '</div>' +
            '</div>';
        }

        if (qs.length === 0) {
            return '<div class="rb-quiz-shell">' + modeBar +
                '<div class="portal-empty-box" style="padding:24px;">Belum ada soal. Klik <b>➕ Tambah Soal</b>, <b>✏️ Edit Massal</b>, atau <b>📥 Tarik Bank Soal</b>.<div class="ts-text-muted" style="font-size:11.5px; margin-top:5px;">🔗 Setiap soal otomatis tersinkron ke <b>Bank Soal</b>.</div></div>' +
            '</div>';
        }

        var cardsHtml = qs.map(function(q, qIdx) {
            var preview = stripHtml(q.question || "");
            if (preview.length > 165) preview = preview.slice(0, 165) + "…";
            var keyStr = Array.isArray(q.correct) ? q.correct.join(q.type === "IS" ? " | " : ", ") : (q.correct || "-");
            var badgeCls = q.type === "PG" ? "ts-badge-blue" : (q.type === "PGK" ? "ts-badge-orange" : (q.type === "IS" ? "ts-badge-green" : "ts-badge-red"));

            return '<div class="rb-quiz-qcard">' +
                '<div style="display:flex; justify-content:space-between; align-items:flex-start; gap:10px; flex-wrap:wrap;">' +
                    '<div style="flex:1; min-width:200px;">' +
                        '<div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap; margin-bottom:5px;">' +
                            '<span class="ts-badge ts-badge-brown">#' + (qIdx + 1) + '</span>' +
                            '<span class="ts-badge ' + badgeCls + '" style="font-size:10px;">' + esc(q.type || "PG") + '</span>' +
                        '</div>' +
                        '<div style="font-size:13.5px; font-weight:700; color:#0F172A;">' + esc(preview) + '</div>' +
                        '<div style="font-size:11.5px; color:#0F766E; margin-top:5px; font-weight:700;">🔑 Kunci: ' + esc(keyStr) + '</div>' +
                    '</div>' +
                    '<div style="display:flex; gap:4px; flex-shrink:0;">' +
                        '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsRbBlocks.moveQuizQuestion(' + bIdx + ',' + qIdx + ',-1)" ' + (qIdx === 0 ? 'disabled' : '') + '>▲</button>' +
                        '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsRbBlocks.moveQuizQuestion(' + bIdx + ',' + qIdx + ',1)" ' + (qIdx === qs.length - 1 ? 'disabled' : '') + '>▼</button>' +
                        '<button type="button" class="ts-btn ts-btn-gold ts-btn-xs" onclick="window.tsRbBlocks.openQuestionFormModal(' + bIdx + ',' + qIdx + ')">✏️ Edit</button>' +
                        '<button type="button" class="ts-btn ts-btn-danger ts-btn-xs" onclick="window.tsRbBlocks.deleteQuizQuestion(' + bIdx + ',' + qIdx + ')">🗑️</button>' +
                    '</div>' +
                '</div>' +
            '</div>';
        }).join("");

        return '<div class="rb-quiz-shell">' + modeBar + cardsHtml + '</div>';
    }

    // =========================================================================
    // 6. CONTROLLER UTAMA window.tsRbBlocks
    // =========================================================================
    window.tsRbBlocks = {
        renderToolbarHtml: function() {
            injectBlockStyles();
            var fontSizes = [8, 9, 10, 11, 12, 14, 16, 18, 20, 22, 24, 28, 32, 36, 48];
            var sizeOpts = '<option value="">12pt</option>' + fontSizes.map(function(sz) { return '<option value="' + sz + '">' + sz + ' pt</option>'; }).join("");

            var drawBar = _drawMode
                ? '<div class="rb-draw-subbar">' +
                    '<span>🖍️ Mode Coret Aktif:</span>' +
                    '<button type="button" class="rb-draw-swatch' + (!_drawEraser && _drawColor === "#EA5B4F" ? " active" : "") + '" style="background:#EA5B4F;" onclick="window.tsRbBlocks.setDrawTool(\'#EA5B4F\',false)"></button>' +
                    '<button type="button" class="rb-draw-swatch' + (!_drawEraser && _drawColor === "#0284C7" ? " active" : "") + '" style="background:#0284C7;" onclick="window.tsRbBlocks.setDrawTool(\'#0284C7\',false)"></button>' +
                    '<button type="button" class="rb-draw-swatch' + (!_drawEraser && _drawColor === "#16A34A" ? " active" : "") + '" style="background:#16A34A;" onclick="window.tsRbBlocks.setDrawTool(\'#16A34A\',false)"></button>' +
                    '<button type="button" class="rb-draw-swatch' + (!_drawEraser && _drawColor === "#1E293B" ? " active" : "") + '" style="background:#1E293B;" onclick="window.tsRbBlocks.setDrawTool(\'#1E293B\',false)"></button>' +
                    '<select class="rb-tb-sel" onchange="window.tsRbBlocks.setDrawSize(this.value)">' +
                        '<option value="2"' + (_drawSize === 2 ? " selected" : "") + '>Tipis (2px)</option>' +
                        '<option value="3"' + (_drawSize === 3 ? " selected" : "") + '>Sedang (3px)</option>' +
                        '<option value="6"' + (_drawSize === 6 ? " selected" : "") + '>Tebal (6px)</option>' +
                        '<option value="12"' + (_drawSize === 12 ? " selected" : "") + '>Stabilo (12px)</option>' +
                    '</select>' +
                    '<button type="button" class="ts-btn ' + (_drawEraser ? 'ts-btn-danger' : 'ts-btn-outline') + ' ts-btn-xs" onclick="window.tsRbBlocks.setDrawTool(null,true)">🧽 Penghapus</button>' +
                    '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsRbBlocks.clearActiveBlockDrawing()">🗑️ Bersihkan Coretan Blok</button>' +
                    '<button type="button" class="ts-btn ts-btn-success ts-btn-xs" onclick="window.tsRbBlocks.toggleDrawMode()">✅ Selesai Coret</button>' +
                  '</div>'
                : '';

            return '<div class="rb-toolbar-wrap">' +
                '<div class="rb-tb-group">' +
                    '<button type="button" class="rb-tb-btn" onmousedown="event.preventDefault()" onclick="window.tsRbBlocks.execFmt(\'undo\')" title="Undo">↩</button>' +
                    '<button type="button" class="rb-tb-btn" onmousedown="event.preventDefault()" onclick="window.tsRbBlocks.execFmt(\'redo\')" title="Redo">↪</button>' +
                '</div>' +

                '<div class="rb-tb-group">' +
                    '<select class="rb-tb-sel" onchange="window.tsRbBlocks.execFmt(\'fontName\',this.value); this.value=\'\';" title="Jenis Huruf">' +
                        '<option value="">Font</option>' +
                        '<option value="Plus Jakarta Sans">Jakarta Sans</option>' +
                        '<option value="Fredoka">Fredoka</option>' +
                        '<option value="Times New Roman">Times New Roman</option>' +
                        '<option value="Arial">Arial</option>' +
                        '<option value="Courier New">Monospace</option>' +
                    '</select>' +
                    '<button type="button" class="rb-tb-btn" onmousedown="event.preventDefault()" onclick="window.tsRbBlocks.stepFontSize(-2)" title="Perkecil Font">−</button>' +
                    '<select class="rb-tb-sel" onchange="window.tsRbBlocks.applyFontPt(this.value); this.value=\'\';" title="Ukuran Font (pt)">' + sizeOpts + '</select>' +
                    '<button type="button" class="rb-tb-btn" onmousedown="event.preventDefault()" onclick="window.tsRbBlocks.stepFontSize(2)" title="Perbesar Font">+</button>' +
                    '<select class="rb-tb-sel" onchange="window.tsRbBlocks.execFmt(\'formatBlock\',this.value); this.value=\'\';" title="Gaya Paragraf">' +
                        '<option value="">Style</option>' +
                        '<option value="P">Normal</option>' +
                        '<option value="H1">Heading 1</option>' +
                        '<option value="H2">Heading 2</option>' +
                        '<option value="H3">Heading 3</option>' +
                        '<option value="BLOCKQUOTE">Kutipan</option>' +
                    '</select>' +
                    '<select class="rb-tb-sel" onchange="window.tsRbBlocks.setLineSpacing(this.value); this.value=\'\';" title="Spasi Baris">' +
                        '<option value="">Space</option>' +
                        '<option value="1.15">1.15</option>' +
                        '<option value="1.35">1.35</option>' +
                        '<option value="1.5">1.5 (Standar)</option>' +
                        '<option value="1.8">1.8</option>' +
                        '<option value="2.0">2.0</option>' +
                    '</select>' +
                '</div>' +

                '<div class="rb-tb-group">' +
                    '<button type="button" class="rb-tb-btn" onmousedown="event.preventDefault()" onclick="window.tsRbBlocks.execFmt(\'bold\')" title="Tebal"><b>B</b></button>' +
                    '<button type="button" class="rb-tb-btn" onmousedown="event.preventDefault()" onclick="window.tsRbBlocks.execFmt(\'italic\')" title="Miring"><i>I</i></button>' +
                    '<button type="button" class="rb-tb-btn" onmousedown="event.preventDefault()" onclick="window.tsRbBlocks.execFmt(\'underline\')" title="Garis Bawah"><u>U</u></button>' +
                    '<button type="button" class="rb-tb-btn" onmousedown="event.preventDefault()" onclick="window.tsRbBlocks.execFmt(\'strikeThrough\')" title="Coret"><s>S</s></button>' +
                    '<button type="button" class="rb-tb-btn" onmousedown="event.preventDefault()" onclick="window.tsRbBlocks.execFmt(\'superscript\')" title="Pangkat Atas">x²</button>' +
                    '<button type="button" class="rb-tb-btn" onmousedown="event.preventDefault()" onclick="window.tsRbBlocks.execFmt(\'subscript\')" title="Indeks Bawah">x₂</button>' +
                    '<button type="button" class="rb-tb-btn" onmousedown="event.preventDefault()" onclick="window.tsRbBlocks.transformCase(\'upper\')" title="HURUF BESAR">AA</button>' +
                    '<button type="button" class="rb-tb-btn" onmousedown="event.preventDefault()" onclick="window.tsRbBlocks.transformCase(\'lower\')" title="huruf kecil">aa</button>' +
                '</div>' +

                '<div class="rb-tb-group">' +
                    '<input type="color" class="rb-tb-color" value="#1E293B" title="Warna Teks" onchange="window.tsRbBlocks.execFmt(\'foreColor\',this.value)">' +
                    '<input type="color" class="rb-tb-color" value="#FEF08A" title="Stabilo Latar Teks" onchange="window.tsRbBlocks.execFmt(\'hiliteColor\',this.value)">' +
                    '<button type="button" class="rb-tb-btn" onmousedown="event.preventDefault()" onclick="window.tsRbBlocks.execFmt(\'removeFormat\')" title="Bersihkan Format">Tx</button>' +
                '</div>' +

                '<div class="rb-tb-group">' +
                    '<button type="button" class="rb-tb-btn" onmousedown="event.preventDefault()" onclick="window.tsRbBlocks.execFmt(\'insertUnorderedList\')" title="Bullet List">•—</button>' +
                    '<button type="button" class="rb-tb-btn" onmousedown="event.preventDefault()" onclick="window.tsRbBlocks.execFmt(\'insertOrderedList\')" title="Numbered List">1—</button>' +
                    '<button type="button" class="rb-tb-btn" onmousedown="event.preventDefault()" onclick="window.tsRbBlocks.execFmt(\'justifyLeft\')" title="Rata Kiri">⬅</button>' +
                    '<button type="button" class="rb-tb-btn" onmousedown="event.preventDefault()" onclick="window.tsRbBlocks.execFmt(\'justifyCenter\')" title="Rata Tengah">⬌</button>' +
                    '<button type="button" class="rb-tb-btn" onmousedown="event.preventDefault()" onclick="window.tsRbBlocks.execFmt(\'justifyRight\')" title="Rata Kanan">➡</button>' +
                    '<button type="button" class="rb-tb-btn" onmousedown="event.preventDefault()" onclick="window.tsRbBlocks.sortSelectedLines(\'az\')" title="Urutkan A-Z">A↓Z</button>' +
                    '<button type="button" class="rb-tb-btn" onmousedown="event.preventDefault()" onclick="window.tsRbBlocks.sortSelectedLines(\'za\')" title="Urutkan Z-A">Z↓A</button>' +
                '</div>' +

                '<div class="rb-tb-group">' +
                    '<button type="button" class="rb-tb-btn" onclick="window.tsRbBlocks.openTableModal()" title="Sisipkan Tabel">📊</button>' +
                    '<button type="button" class="rb-tb-btn" onclick="window.tsRbBlocks.insertCalloutBox()" title="Sisipkan Kotak Sorotan / Info">📌</button>' +
                    '<button type="button" class="rb-tb-pill link" onclick="window.tsRbBlocks.openInsertLinkModal()" title="Sisipkan Link / YouTube / Drive">🔗 Link</button>' +
                    '<button type="button" class="rb-tb-pill media" onclick="window.tsRbBlocks.openInsertMediaModal()" title="Upload Gambar / Video / PDF ke Cloudinary">🖼️ Media</button>' +
                    '<button type="button" class="rb-tb-pill quiz" onclick="window.tsRbBlocks.addBlock(\'quiz\')" title="Tambah Blok Kuis">🧩 Kuis</button>' +
                    '<button type="button" class="rb-tb-pill voice" onclick="window.tsRbBlocks.addBlock(\'voice\')" title="Tambah Blok Voice Over / Audio Listening">🎙️ Voice</button>' +
                    '<button type="button" class="rb-tb-pill sym" onclick="window.tsRbBlocks.openSymbolModal()" title="Sisipkan Simbol Matematika/Sains">Σ Simbol</button>' +
                    '<button type="button" class="rb-tb-pill latex" onmousedown="event.preventDefault()" onclick="window.tsRbBlocks.openLatexModal()" title="Blok teks rumus lalu klik untuk ubah ke LaTeX">LaTeX</button>' +
                    '<button type="button" class="rb-tb-pill draw' + (_drawMode ? ' is-on' : '') + '" onclick="window.tsRbBlocks.toggleDrawMode()" title="Mode Coret di Atas Kertas">🖍️ Draw</button>' +
                    '<button type="button" class="rb-tb-pill add" onclick="window.tsRbBlocks.addBlock(\'text\')" title="Tambah Lembar A4 Landscape Baru">➕ Lembar</button>' +
                '</div>' +
            '</div>' + drawBar;
        },

        renderBlocksHtml: function(ctx, isPreview) {
            injectBlockStyles();
            if (window.tsRuangBelajar) window.tsRuangBelajar.computeA4Scale();
            var blocks = getBlocksForSlug(ctx.page.slug);
            var slugJs = escJs(ctx.page.slug);

            var cardsHtml = blocks.map(function(b, idx) {
                var isQuiz = (b.type === "quiz");
                var isPdfSlides = (b.type === "pdf_slides");
                var isVoice = (b.type === "voice");
                var isA4 = (!isQuiz && !isPdfSlides && !isVoice && b.sheetType !== "media");
                var shellCls = "rb-sheet-shell " + (isA4 ? "is-a4" : "is-media") + (!isPreview ? " is-edit-guides" : "");

                var tpOpts = '<option value="">-- Tautkan Kode TP --</option>' + (ctx.tpList || []).map(function(tp) {
                    return '<option value="' + esc(tp.kode) + '"' + (b.tpKode === tp.kode ? " selected" : "") + '>' + esc(tp.kode + " — " + tp.teks) + '</option>';
                }).join("");
                if (b.tpKode && !(ctx.tpList || []).some(function(t) { return t.kode === b.tpKode; })) {
                    tpOpts += '<option value="' + esc(b.tpKode) + '" selected>' + esc(b.tpKode) + '</option>';
                }
                var lvlOpts = ["LOTS", "MOTS", "HOTS"].map(function(lv) {
                    return '<option value="' + lv + '"' + ((b.tpLevel || "LOTS") === lv ? " selected" : "") + '>' + lv + '</option>';
                }).join("");

                var adminStrip = !isPreview
                    ? '<div class="rb-a4-strip">' +
                        '<div class="rb-a4-strip-left">' +
                            (isQuiz ? '<select class="rb-strip-sel lvl" onchange="window.tsRbBlocks.setBlockMeta(' + idx + ',\'tpLevel\',this.value)">' + lvlOpts + '</select><span class="rb-badge-fit">🔗 Sync Bank Soal (' + (b.questions ? b.questions.length : 0) + ')</span>' : '') +
                            (isPdfSlides ? '<span class="rb-badge-fit">📄 Slide PDF (' + (b.slides ? b.slides.length : 0) + ' Hal)</span>' : '') +
                            (isVoice ? '<span class="rb-badge-fit">🎙️ Voice Over MP3</span>' : '') +
                        '</div>' +
                        '<div class="rb-a4-strip-right">' +
                            (isA4 ? '<span id="rb-a4-badge-' + idx + '" class="rb-badge-fit">✅ Pas 1 Hal A4</span>' : '') +
                            (isA4 ? '<button type="button" id="rb-a4-split-' + idx + '" class="rb-strip-pill is-split" style="display:none;" onclick="window.tsRbBlocks.splitOverflowToNextSheet(' + idx + ')">✂️ Pisah ke Lembar Baru</button>' : '') +
                            '<button type="button" class="rb-strip-pill" onclick="window.tsRbBlocks.openPresentMode(' + idx + ')">🖥️ 1-Page</button>' +
                            (!isQuiz && !isPdfSlides && !isVoice ? '<button type="button" class="rb-strip-pill" onclick="window.tsRbBlocks.toggleSheetType(' + idx + ')">' + (isA4 ? '🔄 Jadikan Blok Media' : '🔄 Jadikan A4 Landscape') + '</button>' : '') +
                        '</div>' +
                      '</div>'
                    : '';

                var headTpSelectHtml = (!isPreview && ctx.hasTp)
                    ? '<select class="rb-head-tp-sel" title="Tautkan Kode TP untuk blok ini" onchange="window.tsRbBlocks.setBlockMeta(' + idx + ',\'tpKode\',this.value)">' + tpOpts + '</select>'
                    : '';

                var matchedTpObj = b.tpKode ? (ctx.tpList || []).find(function(t) { return t.kode === b.tpKode; }) : null;
                var tpReadPillHtml = b.tpKode
                    ? '<span class="rb-tp-head-pill" title="' + esc(b.tpKode + (matchedTpObj ? " — " + matchedTpObj.teks : "")) + '" onclick="this.classList.toggle(\'is-exp\')">' +
                        '<span class="tp-cd">' + esc(b.tpKode) + '</span>' +
                        (matchedTpObj ? '<span class="tp-tx">' + esc(matchedTpObj.teks) + '</span>' : '') +
                      '</span>'
                    : '';

                var headHtml =
                    '<div class="rb-blk-head">' +
                        '<div style="display:flex; align-items:center; gap:8px; flex:1; min-width:140px;">' +
                            '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" style="padding:2px 8px;" onclick="window.tsRbBlocks.toggleCollapse(' + idx + ')">' + (b.collapsed ? '▸' : '▾') + '</button>' +
                            (!isPreview
                                ? '<input type="text" class="rb-blk-title-inp" value="' + esc(b.title || "") + '" placeholder="Judul Materi..." onchange="window.tsRbBlocks.setBlockMeta(' + idx + ',\'title\',this.value)">'
                                : '<strong style="font-size:16px; color:#072531; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">' + esc(b.title || (isQuiz ? "Kuis Pemahaman" : (isPdfSlides ? "Slide PDF" : (isVoice ? "Audio Listening English" : "Materi")))) + '</strong>') +
                        '</div>' +
                        (!isPreview
                            ? '<div style="display:flex; align-items:center; gap:7px; flex-wrap:wrap;">' +
                                headTpSelectHtml +
                                '<div class="rb-blk-ctrl-bar">' +
                                '<button type="button" class="rb-blk-ctrl-btn" onclick="window.tsRbBlocks.moveBlock(' + idx + ',-1)" title="Geser Naik" ' + (idx === 0 ? 'disabled' : '') + '>⬆</button>' +
                                '<button type="button" class="rb-blk-ctrl-btn" onclick="window.tsRbBlocks.moveBlock(' + idx + ',1)" title="Geser Turun" ' + (idx === blocks.length - 1 ? 'disabled' : '') + '>⬇</button>' +
                                '<button type="button" class="rb-blk-ctrl-btn" onclick="window.tsRbBlocks.openBlockSettingsModal(' + idx + ')" title="Setting Kertas &amp; Pola">⚙️ Setting</button>' +
                                (!isQuiz && !isPdfSlides && !isVoice ? '<button type="button" class="rb-blk-ctrl-btn" onclick="window.tsRbBlocks.toggleTwoCols(' + idx + ')">' + (b.cols === 2 ? '▭ 1 Kolom' : '◫ 2 Kolom') + '</button>' : '') +
                                '<button type="button" class="rb-blk-ctrl-btn danger" onclick="window.tsRbBlocks.deleteBlock(' + idx + ')">🗑️ Delete</button>' +
                              '</div></div>'
                            : '<div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap; justify-content:flex-end;">' +
                                tpReadPillHtml +
                                '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsRbBlocks.openPresentMode(' + idx + ')">🖥️ 1-Page</button>' +
                              '</div>') +
                    '</div>';

                var innerStage = "";
                if (!b.collapsed) {
                    var patCls = b.pattern ? (" " + b.pattern) : "";
                    var bodyStyle = "background-color:" + esc(b.bg || "#ffffff") + "; color:" + esc(b.color || "#1e293b") + ";";

                    if (isQuiz) {
                        innerStage = '<div id="rb-stage-' + idx + '" class="rb-paper-stage"><div id="rb-a4-body-' + idx + '" class="rb-a4-body" style="' + bodyStyle + '">' + renderQuizBlockBodyHtml(ctx, b, idx, isPreview) + '</div></div>';
                    } else if (isVoice) {
                        var voiceBodyHtml = (window.tsRbVoice && typeof window.tsRbVoice.renderVoiceBlockHtml === "function")
                            ? window.tsRbVoice.renderVoiceBlockHtml(ctx, b, idx, isPreview)
                            : '<div class="portal-empty-box">Modul Voice Over belum termuat.</div>';
                        innerStage = '<div id="rb-stage-' + idx + '" class="rb-paper-stage"><div id="rb-a4-body-' + idx + '" class="rb-a4-body" style="' + bodyStyle + '">' + voiceBodyHtml + '</div></div>';
                    } else if (isPdfSlides) {
                        var slidesArr = Array.isArray(b.slides) ? b.slides : [];
                        var sIdx = Math.max(0, Math.min(slidesArr.length - 1, Number(b.activeSlide) || 0));
                        var curSlide = slidesArr[sIdx] || { bg: "", drawing: "" };
                        innerStage =
                            '<div class="rb-pdf-slide-bar">' +
                                '<div style="display:flex; align-items:center; gap:6px;">' +
                                    '<button type="button" ' + (sIdx <= 0 ? 'disabled' : '') + ' onclick="window.tsRbBlocks.stepPdfSlide(' + idx + ',-1)">◀ Prev</button>' +
                                    '<span style="font-weight:800; color:#FBC02D; display:inline-flex; align-items:center; gap:4px;">Hal ' +
                                        '<input type="number" min="1" max="' + Math.max(1, slidesArr.length) + '" value="' + (slidesArr.length > 0 ? (sIdx + 1) : 0) + '" style="width:42px; text-align:center; font-weight:800; background:rgba(255,255,255,0.16); color:#FBC02D; border:1px solid rgba(255,255,255,0.3); border-radius:5px; padding:2px;" onchange="window.tsRbBlocks.jumpPdfSlide(' + idx + ', this.value)"> / ' + slidesArr.length +
                                    '</span>' +
                                    '<button type="button" ' + (sIdx >= slidesArr.length - 1 ? 'disabled' : '') + ' onclick="window.tsRbBlocks.stepPdfSlide(' + idx + ',1)">Next ▶</button>' +
                                '</div>' +
                                '<div style="font-weight:700; color:#E2E8F0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; max-width:340px;">📄 ' + esc(b.title || "Dokumen PDF") + '</div>' +
                                '<div style="display:flex; align-items:center; gap:5px;">' +
                                    '<button type="button" style="background:#FEF08A; color:#072531; border-color:#FACC15;" onclick="window.tsRbBlocks.toggleDrawMode()">🖍️ Draw</button>' +
                                    '<button type="button" style="background:#0284C7; border-color:#38BDF8;" onclick="window.tsRbBlocks.openPresentMode(' + idx + ')">🖥️ 1-Page</button>' +
                                '</div>' +
                            '</div>' +
                            '<div id="rb-stage-' + idx + '" class="rb-pdf-slide-stage">' +
                                (curSlide.bg
                                    ? '<img class="rb-pdf-slide-img" src="' + esc(curSlide.bg) + '" alt="Halaman ' + (sIdx + 1) + '" onload="window.tsRbBlocks.reinitDrawForSlug(\'' + slugJs + '\')">'
                                    : '<div class="ts-text-muted" style="padding:40px;">Slide PDF kosong.</div>') +
                                '<canvas id="rb-draw-cvs-' + idx + '" class="rb-draw-canvas' + (_drawMode ? ' active' : '') + '"></canvas>' +
                            '</div>';
                    } else {
                        var is2 = (b.cols === 2);
                        var editAttr1 = isPreview ? '' : ' contenteditable="true" onfocus="window.tsRbBlocks.setActiveTarget(' + idx + ',1)" oninput="window.tsRbBlocks.onEditBlockHtml(\'' + slugJs + '\',' + idx + ',1,this)"';
                        var editAttr2 = isPreview ? '' : ' contenteditable="true" onfocus="window.tsRbBlocks.setActiveTarget(' + idx + ',2)" oninput="window.tsRbBlocks.onEditBlockHtml(\'' + slugJs + '\',' + idx + ',2,this)"';
                        innerStage =
                            '<div id="rb-stage-' + idx + '" class="rb-paper-stage">' +
                                '<canvas id="rb-draw-cvs-' + idx + '" class="rb-draw-canvas' + (_drawMode ? ' active' : '') + '"></canvas>' +
                                (isA4 && !isPreview ? '<div id="rb-a4-cut-' + idx + '" class="rb-overflow-cut" style="display:none;"><span>✂️ BATAS BAWAH KERTAS A4 LANDSCAPE (210 mm)</span></div>' : '') +
                                '<div id="rb-a4-body-' + idx + '" class="rb-a4-body' + patCls + '" style="' + bodyStyle + '">' +
                                    '<div class="rb-cols-grid' + (is2 ? ' cols-2' : '') + '">' +
                                        '<div id="rb-ed-' + idx + '-1" class="rb-a4-editable"' + editAttr1 + '>' + (b.html || "") + '</div>' +
                                        (is2 ? '<div id="rb-ed-' + idx + '-2" class="rb-a4-editable col-2"' + editAttr2 + '>' + (b.html2 || "<p>Kolom kanan...</p>") + '</div>' : '') +
                                    '</div>' +
                                '</div>' +
                            '</div>';
                    }
                }

                var addBelowBtn = !isPreview
                    ? '<button type="button" class="rb-add-below-btn" onclick="window.tsRbBlocks.addBlockAfter(' + idx + ',\'text\')" title="Tambah Lembar A4 Baru di Bawah Blok Ini">+</button>'
                    : '';

                return '<div class="rb-block-outer" data-rb-block="' + idx + '" data-rb-tp="' + esc(b.tpKode || "") + '">' +
                    '<div class="' + shellCls + '">' + adminStrip + headHtml + innerStage + addBelowBtn + '</div>' +
                '</div>';
            }).join("");

            setTimeout(function() {
                window.tsRbBlocks.refreshA4OverflowAll();
                initDrawCanvasesForSlug(ctx.page.slug);
            }, 60);

            return '<div class="rb-blocks-stack">' + cardsHtml + '</div>';
        },

        refreshA4OverflowAll: function() {
            var ctx = window.tsRuangBelajar && window.tsRuangBelajar.getActivePageContext();
            if (!ctx) return;
            var blocks = getBlocksForSlug(ctx.page.slug);
            blocks.forEach(function(b, idx) {
                if (b.type === "text" && b.sheetType !== "media" && !b.collapsed) {
                    refreshA4OverflowSingle(idx);
                }
            });
        },

        // Pisahkan konten yang melewati batas 794px ke lembar A4 Landscape baru
        splitOverflowToNextSheet: function(idx) {
            var ctx = window.tsRuangBelajar.getActivePageContext();
            if (!ctx) return;
            var ed = document.getElementById("rb-ed-" + idx + "-1");
            var bodyEl = document.getElementById("rb-a4-body-" + idx);
            if (!ed || !bodyEl) return;

            var children = Array.from(ed.childNodes).filter(function(n) {
                return !(n.nodeType === 3 && !n.textContent.trim());
            });
            if (children.length <= 1) {
                window.tsApp.toast("Tekan Enter untuk membagi paragraf agar bisa dipisah ke lembar baru.", "error");
                return;
            }

            var bodyRect = bodyEl.getBoundingClientRect();
            var scale = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--rb-a4-scale")) || 1;
            var safeBottomY = bodyRect.top + ((A4_H - A4_MARGIN) * scale);

            var moveNodes = [];
            for (var i = 1; i < children.length; i++) {
                var n = children[i];
                var r = null;
                if (n.nodeType === 1) r = n.getBoundingClientRect();
                else {
                    var rng = document.createRange();
                    rng.selectNodeContents(n);
                    r = rng.getBoundingClientRect();
                }
                if (r && r.bottom > safeBottomY) {
                    moveNodes = children.slice(i);
                    break;
                }
            }
            if (moveNodes.length === 0) {
                window.tsApp.toast("Konten sudah pas dalam 1 lembar A4 Landscape.", "");
                return;
            }

            var movedHtml = moveNodes.map(function(n) { return n.nodeType === 1 ? n.outerHTML : ("<p>" + esc(n.textContent) + "</p>"); }).join("");
            moveNodes.forEach(function(n) { if (n.parentNode) n.parentNode.removeChild(n); });

            var blocks = getBlocksForSlug(ctx.page.slug);
            blocks[idx].html = ed.innerHTML;
            blocks.splice(idx + 1, 0, normalizeBlock({
                id: "blk_" + Date.now(),
                type: "text",
                sheetType: "a4",
                title: (blocks[idx].title || "Materi") + " (Lanjutan)",
                html: movedHtml,
                tpKode: blocks[idx].tpKode || "",
                bg: blocks[idx].bg || "#ffffff",
                color: blocks[idx].color || "#1e293b",
                pattern: blocks[idx].pattern || ""
            }));
            saveBlocksForSlug(ctx.page.slug, blocks, true);
            window.tsApp.toast("✂️ Konten meluber dipindahkan ke lembar A4 Landscape baru!", "success");
            rerenderPage();
        },

        // === RICH-TEXT FORMATTING COMMANDS ===
        setActiveTarget: function(idx, col) {
            _activeBlockIdx = idx;
            _activeCol = col || 1;
        },

        execFmt: function(cmd, val) {
            if ((cmd === "fontName" || cmd === "formatBlock") && !val) return;
            var ed = restoreEditorSelection();
            try {
                var arg = (cmd === "formatBlock" && val && val.indexOf("<") !== 0) ? ("<" + val + ">") : (val || null);
                document.execCommand(cmd, false, arg);
            } catch (e) {}
            var ctx = window.tsRuangBelajar && window.tsRuangBelajar.getActivePageContext();
            if (ed && ctx) this.onEditBlockHtml(ctx.page.slug, _activeBlockIdx, _activeCol, ed);
        },

        applyFontPt: function(ptVal) {
            var pt = parseFloat(ptVal);
            if (isNaN(pt) || pt <= 0) return;
            var ed = restoreEditorSelection();
            var sel = window.getSelection();
            if (sel && sel.rangeCount > 0 && !sel.isCollapsed) {
                var txt = sel.toString();
                document.execCommand("insertHTML", false, '<span style="font-size:' + pt + 'pt;">' + esc(txt) + '</span>');
            } else if (ed) {
                ed.style.fontSize = pt + "pt";
            }
            var ctx = window.tsRuangBelajar && window.tsRuangBelajar.getActivePageContext();
            if (ed && ctx) this.onEditBlockHtml(ctx.page.slug, _activeBlockIdx, _activeCol, ed);
        },

        stepFontSize: function(delta) {
            var ed = restoreEditorSelection();
            if (!ed) return;
            var cur = parseFloat(getComputedStyle(ed).fontSize) * 0.75 || 12;
            this.applyFontPt(Math.max(8, Math.min(72, Math.round(cur + delta))));
        },

        setLineSpacing: function(val) {
            if (!val) return;
            var ed = restoreEditorSelection();
            if (!ed) return;
            ed.style.lineHeight = val;
            var ctx = window.tsRuangBelajar && window.tsRuangBelajar.getActivePageContext();
            if (ctx) this.onEditBlockHtml(ctx.page.slug, _activeBlockIdx, _activeCol, ed);
        },

        transformCase: function(mode) {
            var ed = restoreEditorSelection();
            var sel = window.getSelection();
            if (!sel || sel.isCollapsed) { window.tsApp.toast("Blok teks terlebih dahulu.", ""); return; }
            var txt = sel.toString();
            document.execCommand("insertText", false, mode === "upper" ? txt.toUpperCase() : txt.toLowerCase());
            var ctx = window.tsRuangBelajar && window.tsRuangBelajar.getActivePageContext();
            if (ed && ctx) this.onEditBlockHtml(ctx.page.slug, _activeBlockIdx, _activeCol, ed);
        },

        sortSelectedLines: function(dir) {
            var ed = restoreEditorSelection();
            var sel = window.getSelection();
            if (!sel || sel.isCollapsed) { window.tsApp.toast("Blok beberapa baris untuk disortir.", ""); return; }
            var lines = sel.toString().split(/\r?\n/).map(function(s) { return s.trim(); }).filter(Boolean);
            if (lines.length < 2) { window.tsApp.toast("Blok minimal 2 baris kalimat.", ""); return; }
            lines.sort(function(a, b) { return dir === "za" ? b.localeCompare(a, "id", { numeric: true }) : a.localeCompare(b, "id", { numeric: true }); });
            document.execCommand("insertHTML", false, lines.map(function(l) { return "<div>" + esc(l) + "</div>"; }).join(""));
            var ctx = window.tsRuangBelajar && window.tsRuangBelajar.getActivePageContext();
            if (ed && ctx) this.onEditBlockHtml(ctx.page.slug, _activeBlockIdx, _activeCol, ed);
        },

        insertCalloutBox: function() {
            insertHtmlIntoActiveBlock('<div class="rb-callout-box"><b>📌 Catatan Penting:</b><br>Ketik ringkasan konsep inti di sini...</div><p><br></p>', false);
        },

        openTableModal: function() {
            var html =
                '<form onsubmit="window.tsRbBlocks.commitInsertTable(event)">' +
                    '<div class="portal-form-grid">' +
                        '<div class="ts-form-group"><label class="ts-label">Jumlah Kolom *</label><input type="number" id="rb-tbl-cols" class="ts-input" min="1" max="10" value="3" required></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Jumlah Baris *</label><input type="number" id="rb-tbl-rows" class="ts-input" min="1" max="20" value="3" required></div>' +
                    '</div>' +
                    '<div style="display:flex; justify-content:flex-end; gap:8px;"><button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsApp.closeModal(\'modal-ts-dynamic\')">Batal</button><button type="submit" class="ts-btn ts-btn-primary ts-btn-sm">📊 Sisipkan Tabel</button></div>' +
                '</form>';
            window.tsApp.openDynamicModal("📊 Sisipkan Tabel Baru", html, 420);
        },

        commitInsertTable: function(e) {
            e.preventDefault();
            var cols = Math.max(1, Math.min(10, parseInt((document.getElementById("rb-tbl-cols") || {}).value, 10) || 3));
            var rows = Math.max(1, Math.min(20, parseInt((document.getElementById("rb-tbl-rows") || {}).value, 10) || 3));
            var h = '<table style="width:auto; table-layout:fixed;"><thead><tr>';
            for (var c = 1; c <= cols; c++) h += '<th style="width:130px;">Kolom ' + c + '</th>';
            h += '</tr></thead><tbody>';
            for (var r = 1; r < rows; r++) {
                h += '<tr>';
                for (var c2 = 1; c2 <= cols; c2++) h += '<td style="width:130px;"><br></td>';
                h += '</tr>';
            }
            h += '</tbody></table><p><br></p>';
            window.tsApp.closeModal("modal-ts-dynamic");
            insertHtmlIntoActiveBlock(h, false);
        },

        openSymbolModal: function() {
            var btns = SYMBOLS_LIST.map(function(sym) {
                return '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" style="min-width:44px; font-size:16px;" onclick="window.tsRbBlocks.insertSymbol(\'' + escJs(sym) + '\')">' + esc(sym) + '</button>';
            }).join("");
            window.tsApp.openDynamicModal("Σ Sisipkan Simbol Matematika & Sains", '<div style="display:flex; flex-wrap:wrap; gap:6px;">' + btns + '</div>', 520);
        },

        insertSymbol: function(sym) {
            window.tsApp.closeModal("modal-ts-dynamic");
            var ed = restoreEditorSelection();
            document.execCommand("insertText", false, sym);
            var ctx = window.tsRuangBelajar && window.tsRuangBelajar.getActivePageContext();
            if (ed && ctx) this.onEditBlockHtml(ctx.page.slug, _activeBlockIdx, _activeCol, ed);
        },

        openLatexModal: function() {
            var ed = restoreEditorSelection();
            // Jika tutor sudah memblok teks rumus di editor, langsung ubah di tempat tanpa memecah baris/alignment
            if (window.tsRbMathJax && window.tsRbMathJax.tryConvertSelectedText(ed, _savedRange)) {
                window.tsApp.toast("🧮 Rumus LaTeX diterapkan! Klik 2x rumus untuk edit ulang.", "success");
                return;
            }

            var presets = [
                { lbl: "Pecahan", tex: "\\frac{a}{b}" },
                { lbl: "Akar", tex: "\\sqrt{x^2 + y^2}" },
                { lbl: "Pangkat", tex: "a^m \\times a^n = a^{m+n}" },
                { lbl: "Kuadrat", tex: "x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}" },
                { lbl: "Sigma", tex: "\\sum_{i=1}^{n} x_i" },
                { lbl: "Reaksi", tex: "6CO_2 + 6H_2O \\rightarrow C_6H_{12}O_6 + 6O_2" }
            ];
            var presetBtns = presets.map(function(pr) {
                return '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsRbMathJax && window.tsRbMathJax.fillPreset(\'' + escJs(pr.tex) + '\')">' + esc(pr.lbl) + '</button>';
            }).join("");

            var html =
                '<form onsubmit="window.tsRbBlocks.commitInsertLatex(event)">' +
                    '<div style="display:flex; gap:5px; flex-wrap:wrap; margin-bottom:10px;">' + presetBtns + '</div>' +
                    '<div class="ts-form-group"><label class="ts-label">Tuliskan Rumus Matematika / Sains (Format LaTeX) *</label>' +
                        '<input type="text" id="rb-latex-inp" class="ts-input" placeholder="Contoh: \\frac{3}{4} + \\sqrt{16}" oninput="window.tsRbMathJax && window.tsRbMathJax.previewInput(this.value)" required>' +
                    '</div>' +
                    '<div id="rb-latex-live-prev" style="min-height:46px; padding:10px 14px; background:#F8FAFC; border:1px solid #CBD5E1; border-radius:10px; display:flex; align-items:center; justify-content:center; font-size:17px; margin-bottom:10px;"><span class="ts-text-muted">Pratinjau rumus muncul di sini...</span></div>' +
                    '<label style="display:flex; align-items:center; gap:7px; font-size:12px; font-weight:700; margin-bottom:12px; cursor:pointer;"><input type="checkbox" id="rb-latex-isblock"> Tampilkan rata tengah (baris sendiri)</label>' +
                    '<div class="ts-text-muted" style="font-size:11px; margin-bottom:10px;">💡 Tips cepat: Blok teks rumus di kertas lalu klik <b>LaTeX</b>, atau ketik <code>$...$</code> langsung.</div>' +
                    '<div style="display:flex; justify-content:flex-end; gap:8px;"><button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsApp.closeModal(\'modal-ts-dynamic\')">Batal</button><button type="submit" class="ts-btn ts-btn-primary ts-btn-sm">🧮 Sisipkan Rumus</button></div>' +
                '</form>';
            window.tsApp.openDynamicModal("🧮 Sisipkan Rumus LaTeX (MathJax)", html, 540);
            setTimeout(function() { var inp = document.getElementById("rb-latex-inp"); if (inp) inp.focus(); }, 60);
        },

        commitInsertLatex: function(e) {
            e.preventDefault();
            var raw = ((document.getElementById("rb-latex-inp") || {}).value || "").trim();
            var isBlock = Boolean((document.getElementById("rb-latex-isblock") || {}).checked);
            if (!raw) return;
            window.tsApp.closeModal("modal-ts-dynamic");

            var ed = document.getElementById("rb-ed-" + _activeBlockIdx + "-" + _activeCol) || document.getElementById("rb-ed-" + _activeBlockIdx + "-1");
            if (ed && window.tsRbMathJax && window.tsRbMathJax.insertLatexAtRange(ed, _savedRange, raw, isBlock)) {
                return;
            }
            var snippet = (window.tsRbMathJax && typeof window.tsRbMathJax.buildLatexSpanHtml === "function")
                ? window.tsRbMathJax.buildLatexSpanHtml(raw, isBlock)
                : ('<span class="rb-latex-inline" contenteditable="false" data-raw="' + esc(raw) + '">\\(' + esc(raw) + '\\)</span>');
            insertHtmlIntoActiveBlock(snippet, false);
        },

        // === MODE CORET (DRAW) ===
        toggleDrawMode: function() {
            _drawMode = !_drawMode;
            rerenderPage();
        },
        setDrawTool: function(colorHex, isEraser) {
            _drawEraser = Boolean(isEraser);
            if (colorHex) _drawColor = colorHex;
            rerenderPage();
        },
        setDrawSize: function(sz) { _drawSize = parseInt(sz, 10) || 3; },
        reinitDrawForSlug: function(slug) {
            initDrawCanvasesForSlug(slug);
        },

        stepPdfSlide: function(bIdx, delta) {
            var ctx = window.tsRuangBelajar.getActivePageContext(); if (!ctx) return;
            var blocks = getBlocksForSlug(ctx.page.slug);
            var b = blocks[bIdx];
            if (!b || b.type !== "pdf_slides" || !Array.isArray(b.slides) || b.slides.length === 0) return;
            var next = Math.max(0, Math.min(b.slides.length - 1, (Number(b.activeSlide) || 0) + delta));
            if (next === b.activeSlide) return;
            b.activeSlide = next;
            _activeBlockIdx = bIdx;
            saveBlocksForSlug(ctx.page.slug, blocks, true);
            rerenderPage();
        },

        jumpPdfSlide: function(bIdx, pageOneBased) {
            var ctx = window.tsRuangBelajar.getActivePageContext(); if (!ctx) return;
            var blocks = getBlocksForSlug(ctx.page.slug);
            var b = blocks[bIdx];
            if (!b || b.type !== "pdf_slides" || !Array.isArray(b.slides) || b.slides.length === 0) return;
            var target = Math.max(0, Math.min(b.slides.length - 1, (parseInt(pageOneBased, 10) || 1) - 1));
            b.activeSlide = target;
            _activeBlockIdx = bIdx;
            saveBlocksForSlug(ctx.page.slug, blocks, true);
            rerenderPage();
        },

        clearActiveBlockDrawing: function() {
            var ctx = window.tsRuangBelajar.getActivePageContext();
            if (!ctx) return;
            var blocks = getBlocksForSlug(ctx.page.slug);
            var idx = Math.max(0, Math.min(blocks.length - 1, _activeBlockIdx));
            if (blocks[idx]) {
                setDrawingSourceForBlock(blocks[idx], "");
                saveBlocksForSlug(ctx.page.slug, blocks, true);
                window.tsApp.toast("Coretan pada blok #" + (idx + 1) + " dibersihkan.", "");
                rerenderPage();
            }
        },

        // === SETTING KERTAS & OPERASI BLOK ===
        openBlockSettingsModal: function(idx) {
            var ctx = window.tsRuangBelajar.getActivePageContext();
            if (!ctx) return;
            var b = getBlocksForSlug(ctx.page.slug)[idx];
            if (!b) return;
            var html =
                '<form onsubmit="window.tsRbBlocks.saveBlockSettings(event,' + idx + ')">' +
                    '<div class="portal-form-grid">' +
                        '<div class="ts-form-group"><label class="ts-label">Warna Latar Kertas</label><input type="color" id="rb-set-bg" class="ts-input" style="height:42px; padding:4px;" value="' + esc(b.bg || "#ffffff") + '"></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Warna Teks Utama</label><input type="color" id="rb-set-col" class="ts-input" style="height:42px; padding:4px;" value="' + esc(b.color || "#1e293b") + '"></div>' +
                        '<div class="ts-form-group full-span"><label class="ts-label">Pola Kertas</label>' +
                            '<select id="rb-set-pat" class="ts-select">' +
                                '<option value=""' + (!b.pattern ? " selected" : "") + '>Polos (Standar A4)</option>' +
                                '<option value="pat-lines"' + (b.pattern === "pat-lines" ? " selected" : "") + '>Bergaris (Buku Tulis)</option>' +
                                '<option value="pat-grid"' + (b.pattern === "pat-grid" ? " selected" : "") + '>Kotak-Kotak (Matematika)</option>' +
                                '<option value="pat-dots"' + (b.pattern === "pat-dots" ? " selected" : "") + '>Titik-Titik (Dot Grid)</option>' +
                            '</select>' +
                        '</div>' +
                    '</div>' +
                    '<div style="display:flex; justify-content:flex-end; gap:8px;"><button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsApp.closeModal(\'modal-ts-dynamic\')">Batal</button><button type="submit" class="ts-btn ts-btn-primary ts-btn-sm">💾 Terapkan</button></div>' +
                '</form>';
            window.tsApp.openDynamicModal("⚙️ Pengaturan Lembar Blok #" + (idx + 1), html, 460);
        },

        saveBlockSettings: function(e, idx) {
            e.preventDefault();
            var ctx = window.tsRuangBelajar.getActivePageContext();
            if (!ctx) return;
            var blocks = getBlocksForSlug(ctx.page.slug);
            if (!blocks[idx]) return;
            blocks[idx].bg = (document.getElementById("rb-set-bg") || {}).value || "#ffffff";
            blocks[idx].color = (document.getElementById("rb-set-col") || {}).value || "#1e293b";
            blocks[idx].pattern = (document.getElementById("rb-set-pat") || {}).value || "";
            saveBlocksForSlug(ctx.page.slug, blocks, true);
            window.tsApp.closeModal("modal-ts-dynamic");
            rerenderPage();
        },

        onEditBlockHtml: function(slug, idx, col, el) {
            if (!el) return;
            var htmlVal = (window.tsRbMathJax && typeof window.tsRbMathJax.serializeCleanHtml === "function")
                ? window.tsRbMathJax.serializeCleanHtml(el)
                : el.innerHTML;
            refreshA4OverflowSingle(idx);
            if (window.tsRuangBelajar) window.tsRuangBelajar.setSyncStatus("✍️ Mengetik...", "#FBC02D");
            clearTimeout(_saveTimers[slug + "_" + idx + "_" + col]);
            _saveTimers[slug + "_" + idx + "_" + col] = setTimeout(function() {
                var blocks = getBlocksForSlug(slug);
                if (!blocks[idx]) return;
                if (col === 2) blocks[idx].html2 = htmlVal;
                else blocks[idx].html = htmlVal;
                saveBlocksForSlug(slug, blocks, true);
            }, 450);
        },

        setBlockMeta: function(idx, key, val) {
            var ctx = window.tsRuangBelajar.getActivePageContext();
            if (!ctx) return;
            var blocks = getBlocksForSlug(ctx.page.slug);
            if (!blocks[idx]) return;
            blocks[idx][key] = val;
            saveBlocksForSlug(ctx.page.slug, blocks, blocks[idx].type !== "quiz");
            if (key === "tpKode" || key === "tpLevel") rerenderPage();
        },

        toggleSheetType: function(idx) {
            var ctx = window.tsRuangBelajar.getActivePageContext();
            if (!ctx) return;
            var blocks = getBlocksForSlug(ctx.page.slug);
            if (!blocks[idx]) return;
            blocks[idx].sheetType = (blocks[idx].sheetType === "media") ? "a4" : "media";
            saveBlocksForSlug(ctx.page.slug, blocks, true);
            rerenderPage();
        },

        toggleCollapse: function(idx) {
            var ctx = window.tsRuangBelajar.getActivePageContext();
            if (!ctx) return;
            var blocks = getBlocksForSlug(ctx.page.slug);
            if (!blocks[idx]) return;
            blocks[idx].collapsed = !blocks[idx].collapsed;
            saveBlocksForSlug(ctx.page.slug, blocks, true);
            rerenderPage();
        },

        toggleTwoCols: function(idx) {
            var ctx = window.tsRuangBelajar.getActivePageContext();
            if (!ctx) return;
            var blocks = getBlocksForSlug(ctx.page.slug);
            if (!blocks[idx]) return;
            blocks[idx].cols = (blocks[idx].cols === 2) ? 1 : 2;
            if (blocks[idx].cols === 2 && !blocks[idx].html2) blocks[idx].html2 = "<p>Ketik materi kolom kanan...</p>";
            saveBlocksForSlug(ctx.page.slug, blocks, true);
            rerenderPage();
        },

        addBlock: function(type) {
            var ctx = window.tsRuangBelajar.getActivePageContext();
            if (!ctx) return;
            var blocks = getBlocksForSlug(ctx.page.slug);
            this.addBlockAfter(blocks.length - 1, type);
        },

        addBlockAfter: function(afterIdx, type) {
            var ctx = window.tsRuangBelajar.getActivePageContext();
            if (!ctx) return;
            var blocks = getBlocksForSlug(ctx.page.slug);
            var ref = blocks[afterIdx] || blocks[blocks.length - 1];
            var pos = Math.max(0, Math.min(blocks.length, afterIdx + 1));
            var blkType = (type === "quiz" || type === "voice") ? type : "text";
            var blkTitle = blkType === "quiz" ? "Kuis Pemahaman" : (blkType === "voice" ? "Audio Listening English" : "Judul Materi...");
            blocks.splice(pos, 0, normalizeBlock({
                id: "blk_" + Date.now(),
                type: blkType,
                sheetType: blkType === "text" ? "a4" : "media",
                title: blkTitle,
                html: blkType === "text" ? "<p>Ketik isi materi di sini...</p>" : "",
                tpKode: ref ? (ref.tpKode || "") : ""
            }));
            _activeBlockIdx = pos;
            _activeCol = 1;
            saveBlocksForSlug(ctx.page.slug, blocks, blkType !== "quiz");
            rerenderPage();
        },

        moveBlock: function(idx, dir) {
            var ctx = window.tsRuangBelajar.getActivePageContext();
            if (!ctx) return;
            var blocks = getBlocksForSlug(ctx.page.slug);
            var target = idx + dir;
            if (target < 0 || target >= blocks.length) return;
            var tmp = blocks[idx]; blocks[idx] = blocks[target]; blocks[target] = tmp;
            saveBlocksForSlug(ctx.page.slug, blocks, true);
            rerenderPage();
        },

        deleteBlock: function(idx) {
            var ctx = window.tsRuangBelajar.getActivePageContext();
            if (!ctx) return;
            var blocks = getBlocksForSlug(ctx.page.slug);
            if (!blocks[idx]) return;
            window.tsApp.dialog("confirm", "🗑️ Hapus Content Block", "Yakin ingin menghapus blok \"" + (blocks[idx].title || "Materi") + "\"?", "", function(ok) {
                if (!ok) return;
                blocks.splice(idx, 1);
                saveBlocksForSlug(ctx.page.slug, blocks, false);
                window.tsApp.toast("Blok dihapus.", "");
                rerenderPage();
            });
        },

        syncNow: function() {
            var ctx = window.tsRuangBelajar.getActivePageContext();
            if (!ctx) return;
            syncPageQuizzesToBankSoal(ctx.page.slug, getBlocksForSlug(ctx.page.slug), true);
        },

        // === MEDIA CLOUDINARY & LINK EMBED ===
        openInsertMediaModal: function() {
            var html =
                '<form onsubmit="window.tsRbBlocks.processCloudinaryUpload(event)">' +
                    '<div style="background:var(--ts-cream); border:1px solid var(--ts-border); border-radius:12px; padding:10px 13px; margin-bottom:12px; font-size:12px;">☁️ File diunggah langsung ke <b>Cloudinary Trika Sentia</b> dan disisipkan ke Content Block aktif.</div>' +
                    '<div class="ts-form-group"><label class="ts-label">Pilih File (Gambar, Video MP4, atau PDF) *</label><input type="file" id="rb-media-file" class="ts-input" accept="image/*,video/*,application/pdf" required></div>' +
                    '<div class="ts-form-group"><label class="ts-label">Keterangan Media (Opsional)</label><input type="text" id="rb-media-caption" class="ts-input" placeholder="Contoh: Ilustrasi Pecahan Senilai"></div>' +
                    '<div id="rb-media-status" style="font-size:12px; font-weight:700; color:var(--ts-orange); margin-bottom:10px;"></div>' +
                    '<div style="display:flex; justify-content:flex-end; gap:8px;"><button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsApp.closeModal(\'modal-ts-dynamic\')">Batal</button><button type="submit" id="rb-media-submit" class="ts-btn ts-btn-primary ts-btn-sm">☁️ Upload &amp; Sisipkan</button></div>' +
                '</form>';
            window.tsApp.openDynamicModal("🖼️ Upload Media ke Cloudinary", html, 520);
        },

        processCloudinaryUpload: async function(e) {
            e.preventDefault();
            var inp = document.getElementById("rb-media-file");
            var file = inp && inp.files ? inp.files[0] : null;
            if (!file) return;
            var rawCap = ((document.getElementById("rb-media-caption") || {}).value || "").trim();
            var cap = rawCap || file.name;
            var btn = document.getElementById("rb-media-submit");
            var st = document.getElementById("rb-media-status");
            if (btn) btn.disabled = true;

            try {
                // 1. JIKA FILE PDF -> KONVERSI JADI SLIDE GAMBAR ALA MARDIKAWAN (BEBAS 401 ACL CLOUDINARY)
                var isPdf = (file.type === "application/pdf") || /\.pdf$/i.test(file.name || "");
                if (isPdf) {
                    if (!window.tsRbEditorPro || typeof window.tsRbEditorPro.convertPdfToSlides !== "function") {
                        throw new Error("Modul konverter PDF belum siap. Refresh halaman lalu coba lagi.");
                    }
                    var converted = await window.tsRbEditorPro.convertPdfToSlides(file, function(msg) {
                        if (st) st.textContent = msg;
                    });
                    var ctx = window.tsRuangBelajar && window.tsRuangBelajar.getActivePageContext();
                    if (!ctx) throw new Error("Halaman aktif tidak ditemukan.");
                    var blocks = getBlocksForSlug(ctx.page.slug);
                    var pos = Math.max(0, Math.min(blocks.length, _activeBlockIdx + 1));
                    var ref = blocks[_activeBlockIdx];
                    blocks.splice(pos, 0, normalizeBlock({
                        id: "blk_pdf_" + Date.now(),
                        type: "pdf_slides",
                        sheetType: "media",
                        title: rawCap || converted.title || "Slide PDF",
                        slides: converted.slides,
                        activeSlide: 0,
                        tpKode: ref ? (ref.tpKode || "") : ""
                    }));
                    _activeBlockIdx = pos;
                    saveBlocksForSlug(ctx.page.slug, blocks, true);
                    window.tsApp.closeModal("modal-ts-dynamic");
                    window.tsApp.toast("✅ PDF berhasil dikonversi menjadi " + converted.slides.length + " halaman slide!", "success");
                    rerenderPage();
                    return;
                }

                if (st) st.textContent = "⏳ Mengunggah \"" + file.name + "\" ke Cloudinary...";
                var up = await uploadFileToCloudinary(file);
                var htmlSnippet = "";
                var isVideo = false;
                if (file.type.indexOf("image/") === 0 || up.resourceType === "image") {
                    // Sisipkan <img> langsung agar bisa di-resize lewat sudut kanan bawah & toolbar gambar
                    htmlSnippet = '<img src="' + esc(up.url) + '" alt="' + esc(cap) + '" style="width:420px; max-width:100%; height:auto; display:block; margin:10px auto; border-radius:8px;"><p><br></p>';
                } else {
                    isVideo = true;
                    htmlSnippet = '<div class="rb-media-embed" contenteditable="false"><video src="' + esc(up.url) + '" controls></video><div class="rb-media-cap"><span>🎬 ' + esc(cap) + '</span><a href="' + esc(up.url) + '" target="_blank" rel="noopener">Unduh ↗</a></div></div><p><br></p>';
                }
                insertHtmlIntoActiveBlock(htmlSnippet, isVideo);
                window.tsApp.closeModal("modal-ts-dynamic");
                window.tsApp.toast("✅ Media berhasil diunggah ke Cloudinary!", "success");
            } catch (err) {
                if (st) st.textContent = "❌ " + (err ? err.message : "Gagal upload.");
                if (btn) btn.disabled = false;
            }
        },

        openInsertLinkModal: function() {
            var html =
                '<form onsubmit="window.tsRbBlocks.commitInsertLink(event)">' +
                    '<div style="background:var(--ts-teal-soft); border:1px solid #9EE0CB; border-radius:11px; padding:9px 12px; margin-bottom:12px; font-size:12px; color:#0E5A45;">💡 Mendukung embed otomatis untuk <b>YouTube</b>, <b>Google Drive</b>, <b>URL Gambar</b>, maupun <b>Link Web/Canva</b>.</div>' +
                    '<div class="ts-form-group"><label class="ts-label">Alamat Link (URL) *</label><input type="url" id="rb-link-url" class="ts-input" placeholder="https://www.youtube.com/watch?v=... atau https://..." required></div>' +
                    '<div class="ts-form-group"><label class="ts-label">Judul Tampilan (Opsional)</label><input type="text" id="rb-link-title" class="ts-input" placeholder="Contoh: Video Pembahasan"></div>' +
                    '<div style="display:flex; justify-content:flex-end; gap:8px;"><button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsApp.closeModal(\'modal-ts-dynamic\')">Batal</button><button type="submit" class="ts-btn ts-btn-success ts-btn-sm">🔗 Sisipkan</button></div>' +
                '</form>';
            window.tsApp.openDynamicModal("🔗 Sisipkan Link / Embed Media", html, 520);
        },

        commitInsertLink: function(e) {
            e.preventDefault();
            var url = ((document.getElementById("rb-link-url") || {}).value || "").trim();
            var title = ((document.getElementById("rb-link-title") || {}).value || "").trim();
            if (!url) return;
            var isEmbed = /youtube\.com|youtu\.be|drive\.google\.com\/file/i.test(url);
            insertHtmlIntoActiveBlock(buildEmbedHtmlFromUrl(url, title), isEmbed);
            window.tsApp.closeModal("modal-ts-dynamic");
            window.tsApp.toast("🔗 Link berhasil disisipkan!", "success");
        },

        // === KUIS INLINE ===
        setQuizMode: function(slug, blockId, mode) { _quizModeMap[slug + "__" + blockId] = (mode === "preview") ? "preview" : "edit"; rerenderPage(); },

        moveQuizQuestion: function(bIdx, qIdx, dir) {
            var ctx = window.tsRuangBelajar.getActivePageContext(); if (!ctx) return;
            var blocks = getBlocksForSlug(ctx.page.slug), qs = blocks[bIdx] && blocks[bIdx].questions, t = qIdx + dir;
            if (!qs || t < 0 || t >= qs.length) return;
            var tmp = qs[qIdx]; qs[qIdx] = qs[t]; qs[t] = tmp;
            saveBlocksForSlug(ctx.page.slug, blocks, false); rerenderPage();
        },

        deleteQuizQuestion: function(bIdx, qIdx) {
            var ctx = window.tsRuangBelajar.getActivePageContext(); if (!ctx) return;
            var blocks = getBlocksForSlug(ctx.page.slug);
            window.tsApp.dialog("confirm", "Hapus Soal", "Hapus soal nomor " + (qIdx + 1) + "?", "", function(ok) {
                if (!ok) return;
                blocks[bIdx].questions.splice(qIdx, 1);
                saveBlocksForSlug(ctx.page.slug, blocks, false); rerenderPage();
            });
        },

        pickImgForQForm: function(targetId) {
            var inp = document.getElementById("rb-qf-img-inp");
            if (!inp) {
                inp = document.createElement("input");
                inp.type = "file";
                inp.id = "rb-qf-img-inp";
                inp.accept = "image/*";
                inp.style.display = "none";
                document.body.appendChild(inp);
            }
            inp.onchange = async function() {
                var f = this.files && this.files[0];
                this.value = "";
                if (!f) return;
                var box = document.getElementById(targetId);
                if (!box) return;
                window.tsApp.toast("⏳ Mengunggah gambar ke Cloudinary...", "");
                try {
                    var url = (window.tsRbEditorPro && typeof window.tsRbEditorPro.uploadCompressedImage === "function")
                        ? await window.tsRbEditorPro.uploadCompressedImage(f)
                        : (await uploadFileToCloudinary(f)).url;
                    var img = document.createElement("img");
                    img.src = url;
                    img.alt = "Gambar Soal";
                    img.style.cssText = "width:320px; max-width:100%; height:auto; display:block; margin:6px 0; border-radius:6px;";
                    box.appendChild(img);
                    window.tsApp.toast("🖼️ Gambar masuk! Klik gambar untuk atur ukuran.", "success");
                } catch (err) {
                    window.tsApp.toast("❌ Gagal upload gambar.", "error");
                }
            };
            inp.click();
        },

        openQuestionFormModal: function(bIdx, qIdx) {
            var ctx = window.tsRuangBelajar.getActivePageContext(); if (!ctx) return;
            var b = getBlocksForSlug(ctx.page.slug)[bIdx]; if (!b) return;
            var q = (qIdx >= 0 && b.questions && b.questions[qIdx]) ? b.questions[qIdx] : null;
            var tipe = q ? (q.type || "PG") : "PG";

            _qFormState = {
                slug: ctx.page.slug, blockIdx: bIdx, qIdx: q ? qIdx : -1,
                options: (q && Array.isArray(q.options) && q.options.length > 0) ? q.options.map(function(o) { return o.text || ""; }) : ["", "", "", "", ""],
                correct: (q && Array.isArray(q.correct)) ? q.correct.slice() : ["A"]
            };

            var qHtmlInit = q ? String(q.question || "").replace(/^soal\s*:\s*/i, "").trim() : "";
            var expHtmlInit = q ? String(q.explanation || "").trim() : "";

            var html =
                '<form onsubmit="window.tsRbBlocks.saveQuestionForm(event)">' +
                    '<div style="background:#F0F9FF; border:1px dashed #38BDF8; border-radius:9px; padding:7px 11px; font-size:11.5px; color:#0369A1; margin-bottom:10px;">💡 Langsung <b>Paste Gambar (Ctrl/Cmd+V)</b> atau klik <b>🖼️</b> di kotak Pertanyaan, Opsi, maupun Pembahasan. Klik gambar untuk atur ukuran / geser!</div>' +
                    '<div class="ts-form-group"><label class="ts-label">Tipe Soal *</label><select id="rb-qf-type" class="ts-select" onchange="window.tsRbBlocks.onQFormTypeChange()"><option value="PG"' + (tipe === "PG" ? " selected" : "") + '>Pilihan Ganda (PG)</option><option value="PGK"' + (tipe === "PGK" ? " selected" : "") + '>Pilihan Ganda Kompleks (PGK)</option><option value="IS"' + (tipe === "IS" ? " selected" : "") + '>Isian Singkat (IS)</option><option value="Essay"' + (tipe === "Essay" ? " selected" : "") + '>Uraian / Essay</option></select></div>' +
                    '<div class="ts-form-group">' +
                        '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;"><label class="ts-label" style="margin:0;">Pertanyaan *</label><button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsRbBlocks.pickImgForQForm(\'rb-qf-q\')">🖼️ Sisip Gambar</button></div>' +
                        '<div id="rb-qf-q" class="rb-qf-rich" contenteditable="true">' + qHtmlInit + '</div>' +
                    '</div>' +
                    '<div id="rb-qf-opts-wrap" class="ts-form-group"><label class="ts-label">Opsi Jawaban (Pilih Kunci Benar)</label><div id="rb-qf-opts-list" style="display:flex; flex-direction:column; gap:6px;"></div></div>' +
                    '<div id="rb-qf-key-wrap" class="ts-form-group" style="display:none;"><label class="ts-label">Kunci Jawaban (Pisahkan variasi dgn |)</label><input type="text" id="rb-qf-key" class="ts-input" value="' + esc(q && Array.isArray(q.correct) ? q.correct.join(" | ") : "") + '"></div>' +
                    '<div class="ts-form-group">' +
                        '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;"><label class="ts-label" style="margin:0;">Pembahasan (Opsional)</label><button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsRbBlocks.pickImgForQForm(\'rb-qf-exp\')">🖼️ Sisip Gambar</button></div>' +
                        '<div id="rb-qf-exp" class="rb-qf-rich" contenteditable="true" style="min-height:48px;">' + expHtmlInit + '</div>' +
                    '</div>' +
                    '<div style="display:flex; justify-content:flex-end; gap:8px;"><button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsRbEditorPro && window.tsRbEditorPro.hideImageOverlays(); window.tsApp.closeModal(\'modal-ts-dynamic\')">Batal</button><button type="submit" class="ts-btn ts-btn-primary ts-btn-sm">💾 Simpan Soal</button></div>' +
                '</form>';
            window.tsApp.openDynamicModal(q ? ("✏️ Edit Soal #" + (qIdx + 1)) : "➕ Tambah Soal Kuis", html, 680);
            this.onQFormTypeChange();
        },

        onQFormTypeChange: function() {
            var tipe = (document.getElementById("rb-qf-type") || {}).value || "PG";
            var isOpsi = (tipe === "PG" || tipe === "PGK");
            var ow = document.getElementById("rb-qf-opts-wrap"), kw = document.getElementById("rb-qf-key-wrap");
            if (ow) ow.style.display = isOpsi ? "block" : "none";
            if (kw) kw.style.display = isOpsi ? "none" : "block";
            if (!isOpsi) return;
            var list = document.getElementById("rb-qf-opts-list");
            if (!list) return;
            list.innerHTML = _qFormState.options.map(function(txt, i) {
                var lbl = String.fromCharCode(65 + i);
                var ck = _qFormState.correct.indexOf(lbl) !== -1;
                var optId = "rb-qf-opt-" + lbl;
                var ctrl = tipe === "PGK"
                    ? '<input type="checkbox" class="rb-qf-chk" value="' + lbl + '"' + (ck ? " checked" : "") + ' style="width:17px; height:17px; margin-top:8px; accent-color:var(--ts-teal); flex-shrink:0;">'
                    : '<input type="radio" name="rb-qf-rad" class="rb-qf-rad" value="' + lbl + '"' + (ck ? " checked" : "") + ' style="width:17px; height:17px; margin-top:8px; accent-color:var(--ts-teal); flex-shrink:0;">';
                return '<div style="display:flex; align-items:flex-start; gap:7px;">' +
                    ctrl +
                    '<b style="width:18px; margin-top:7px; flex-shrink:0;">' + lbl + '.</b>' +
                    '<div id="' + optId + '" class="rb-qf-rich is-opt rb-qf-opt-inp" contenteditable="true" data-lbl="' + lbl + '">' + (txt || "") + '</div>' +
                    '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" style="margin-top:4px;" onclick="window.tsRbBlocks.pickImgForQForm(\'' + optId + '\')" title="Sisip Gambar ke Opsi ' + lbl + '">🖼️</button>' +
                '</div>';
            }).join("");
        },

        saveQuestionForm: function(e) {
            e.preventDefault();
            if (window.tsRbEditorPro) window.tsRbEditorPro.hideImageOverlays();
            var tipe = (document.getElementById("rb-qf-type") || {}).value || "PG";
            var qEl = document.getElementById("rb-qf-q");
            var expEl = document.getElementById("rb-qf-exp");
            var cleanRich = function(el) {
                if (!el) return "";
                return el.innerHTML.replace(/\u200B/g, "").replace(/^(&nbsp;|\s|<br\s*\/?>)+|(&nbsp;|\s|<br\s*\/?>)+$/gi, "").trim();
            };
            var qTxt = cleanRich(qEl).replace(/^soal\s*:\s*/i, "").trim();
            var expTxt = cleanRich(expEl);
            if (!qTxt) { window.tsApp.toast("Pertanyaan tidak boleh kosong.", "error"); return; }

            var qObj = { type: tipe, question: qTxt, options: [], correct: [], explanation: expTxt };
            if (tipe === "PG" || tipe === "PGK") {
                document.querySelectorAll(".rb-qf-opt-inp").forEach(function(el) {
                    var t = cleanRich(el);
                    if (t) qObj.options.push({ label: el.getAttribute("data-lbl"), text: t });
                });
                if (qObj.options.length < 2) { window.tsApp.toast("Isi minimal 2 opsi jawaban.", "error"); return; }
                if (tipe === "PG") {
                    var r = document.querySelector(".rb-qf-rad:checked");
                    qObj.correct = [r ? r.value : qObj.options[0].label];
                } else {
                    qObj.correct = Array.from(document.querySelectorAll(".rb-qf-chk:checked")).map(function(c) { return c.value; });
                    if (qObj.correct.length === 0) { window.tsApp.toast("Centang minimal 1 jawaban benar.", "error"); return; }
                }
            } else {
                var rawK = ((document.getElementById("rb-qf-key") || {}).value || "").trim();
                qObj.correct = tipe === "IS" ? rawK.split("|").map(function(s) { return s.trim(); }).filter(Boolean) : [rawK];
            }
            var blocks = getBlocksForSlug(_qFormState.slug), b = blocks[_qFormState.blockIdx];
            if (!b) return;
            if (!Array.isArray(b.questions)) b.questions = [];
            if (_qFormState.qIdx >= 0) b.questions[_qFormState.qIdx] = qObj; else b.questions.push(qObj);
            saveBlocksForSlug(_qFormState.slug, blocks, false);
            window.tsApp.closeModal("modal-ts-dynamic");
            window.tsApp.toast("✅ Soal tersimpan & tersinkron ke Bank Soal!", "success");
            rerenderPage();
        },

        getQuizFormatTemplate: function() {
            return [
                "Soal: Bagian tumbuhan yang berfungsi menyerap air dan mineral dari dalam tanah adalah...",
                "A. Daun",
                "B. Batang",
                "C. Akar",
                "D. Bunga",
                "Kunci: C",
                "Pembahasan: Akar memiliki rambut akar yang menyerap air serta zat hara dari tanah.",
                "---",
                "Soal: Manakah pernyataan yang benar tentang proses fotosintesis? (Pilih lebih dari satu)",
                "A. Membutuhkan cahaya matahari (benar)",
                "B. Menghasilkan gas oksigen (benar)",
                "C. Terjadi terutama di bagian akar (salah)",
                "D. Memerlukan karbon dioksida dan air (benar)",
                "Pembahasan: Fotosintesis terjadi di daun yang berklorofil menggunakan cahaya, air, dan CO2 menghasilkan glukosa serta oksigen.",
                "---",
                "Soal: Zat hijau daun yang berperan menangkap energi cahaya matahari disebut ...",
                "Tipe: IS",
                "Kunci: klorofil | chlorophyll",
                "Pembahasan: Klorofil adalah pigmen hijau di kloroplas yang menyerap cahaya untuk fotosintesis.",
                "---",
                "Soal: Jelaskan mengapa keberadaan tumbuhan sangat penting bagi kehidupan manusia dan hewan di Bumi!",
                "Tipe: Essay",
                "Kunci: Tumbuhan menghasilkan oksigen untuk bernapas dan menyediakan sumber makanan sebagai produsen utama.",
                "Pembahasan: Melalui fotosintesis, tumbuhan memasok oksigen dan energi kimia bagi seluruh rantai makanan."
            ].join("\n");
        },

        copyQuizBulkFormat: function() {
            var tpl = this.getQuizFormatTemplate();
            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(tpl).then(function() {
                    window.tsApp.toast("📋 Format kuis (PG, PGK, IS, Essay) berhasil disalin!", "success");
                }).catch(function() {
                    window.tsApp.toast("Gagal menyalin format otomatis.", "error");
                });
            }
        },

        fillQuizBulkTemplate: function() {
            var ta = document.getElementById("rb-bulk-raw");
            if (!ta) return;
            var tpl = this.getQuizFormatTemplate();
            ta.value = ta.value.trim() ? (ta.value.trim() + "\n---\n" + tpl) : tpl;
            ta.focus();
            window.tsApp.toast("📥 Contoh format soal dimasukkan ke editor.", "success");
        },

        copyQuizAiPrompt: function(bIdx) {
            var ctx = window.tsRuangBelajar.getActivePageContext();
            var b = ctx ? getBlocksForSlug(ctx.page.slug)[bIdx] : null;
            var tpObj = (ctx && b && b.tpKode) ? (ctx.tpList || []).find(function(t) { return t.kode === b.tpKode; }) : null;
            var kelas = (ctx && ctx.kelas && ctx.kelas !== "Umum") ? ctx.kelas : (ctx && ctx.rootPage ? ctx.rootPage.title : "Calistung / SD / SMP / SMA");
            var mapel = (ctx && ctx.mapel && ctx.mapel !== "Umum") ? ctx.mapel : "Umum";
            var level = (b && b.tpLevel) ? b.tpLevel : "LOTS";
            var infoMateri = [
                ctx && ctx.babTitle ? ("Bab: " + ctx.babTitle) : "",
                tpObj ? ("Fokus TP: [" + tpObj.kode + "] " + tpObj.teks) : ""
            ].filter(Boolean).join("\n");

            var promptTxt = [
                "Kamu adalah pembuat soal profesional di Trika Sentia Learning Centre.",
                "Buatkan soal latihan untuk siswa jenjang/kelas " + kelas + ", mata pelajaran " + mapel + ", dengan tingkat kesulitan " + level + ".",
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
                this.getQuizFormatTemplate(),
                "",
                "ATURAN WAJIB KUALITAS SOAL:",
                "1. Jumlah opsi Pilihan Ganda mengikuti aturan jenjang di atas (3 opsi untuk Calistung, 4 opsi untuk SD/SMP, 5 opsi untuk SMA).",
                "2. Kunci jawaban Pilihan Ganda harus tersebar acak, merata, dan tidak berpola.",
                "3. Panjang teks setiap opsi harus seimbang — jangan membuat kunci jawaban selalu paling panjang atau paling pendek.",
                "4. Untuk Isian Singkat (IS), berikan banyak kunci jawaban alternatif yang wajar (dipisahkan tanda |, mencakup variasi ejaan, spasi, atau sinonim).",
                "5. Untuk PG Kompleks (PGK), jumlah pernyataan benar harus bervariasi (jangan selalu 2 benar atau selalu 3 benar).",
                "6. Langsung tampilkan daftar soal siap salin tanpa kata pembuka atau penutup.",
                "",
                "Buatkan soal-soal tersebut sesuai jenjang, tingkat kesulitan, dan seluruh aturan di atas berdasarkan materi yang saya masukkan di bawah ini:",
                infoMateri ? (infoMateri + "\n") : ""
            ].join("\n");

            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(promptTxt).then(function() {
                    window.tsApp.toast("🤖 Prompt AI disalin! Paste ke AI lalu tambahkan materi di baris paling bawah.", "success");
                }).catch(function() {});
            }
        },

        openBulkEditQuizModal: function(bIdx) {
            var ctx = window.tsRuangBelajar.getActivePageContext(); if (!ctx) return;
            var b = getBlocksForSlug(ctx.page.slug)[bIdx]; if (!b) return;
            var raw = window.tsRuangBelajar.serializeQuestions(b.questions || []);
            var placeholderEx =
                "Soal: Tulis pertanyaan di sini...\n" +
                "A. Pilihan A\n" +
                "B. Pilihan B\n" +
                "C. Pilihan C\n" +
                "D. Pilihan D\n" +
                "Kunci: A\n" +
                "Pembahasan: Penjelasan singkat jawaban...\n" +
                "---";

            var html =
                '<form onsubmit="window.tsRbBlocks.saveBulkEditQuiz(event,' + bIdx + ')">' +
                    '<div style="background:#F8FAFC; border:1px solid #CBD5E1; border-radius:10px; padding:10px 12px; margin-bottom:10px; font-size:11.5px; line-height:1.55; color:#334155;">' +
                        '<div style="display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:wrap; margin-bottom:6px;">' +
                            '<b style="color:#072531; font-size:12px;">📋 Panduan Format Kuis Inline</b>' +
                            '<div style="display:flex; gap:5px; flex-wrap:wrap;">' +
                                '<button type="button" class="ts-btn ts-btn-primary ts-btn-xs" onclick="window.tsRbBlocks.copyQuizBulkFormat()">📋 Salin Format</button>' +
                                '<button type="button" class="ts-btn ts-btn-gold ts-btn-xs" onclick="window.tsRbBlocks.copyQuizAiPrompt(' + bIdx + ')">🤖 Prompt AI</button>' +
                                '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsRbBlocks.fillQuizBulkTemplate()">📥 Isi Contoh</button>' +
                            '</div>' +
                        '</div>' +
                        '• <b>PG:</b> <code>Soal:</code> → opsi <code>A.</code>–<code>E.</code> → <code>Kunci: A</code> → <code>Pembahasan:</code><br>' +
                        '• <b>PGK:</b> beri akhiran <code>(benar)</code> / <code>(salah)</code> di tiap opsi, atau <code>Kunci: A, C</code><br>' +
                        '• <b>Isian (IS):</b> tambahkan <code>Tipe: IS</code> dan <code>Kunci: jawaban1 | jawaban2</code><br>' +
                        '• <b>Uraian (Essay):</b> tambahkan <code>Tipe: Essay</code> dan <code>Kunci: pedoman jawaban</code><br>' +
                        '• Pisahkan setiap nomor soal dengan baris <code>---</code>' +
                    '</div>' +
                    '<textarea id="rb-bulk-raw" class="ts-textarea" rows="13" style="font-family:monospace; font-size:12px; line-height:1.5;" placeholder="' + esc(placeholderEx) + '">' + esc(raw) + '</textarea>' +
                    '<div style="display:flex; justify-content:flex-end; gap:8px; margin-top:10px;">' +
                        '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsApp.closeModal(\'modal-ts-dynamic\')">Batal</button>' +
                        '<button type="submit" class="ts-btn ts-btn-success ts-btn-sm">💾 Simpan &amp; Sync Bank Soal</button>' +
                    '</div>' +
                '</form>';
            window.tsApp.openDynamicModal("✏️ Edit Massal Soal Kuis", html, 720);
        },

        saveBulkEditQuiz: function(e, bIdx) {
            e.preventDefault();
            var ctx = window.tsRuangBelajar.getActivePageContext(); if (!ctx) return;
            var raw = ((document.getElementById("rb-bulk-raw") || {}).value || "").trim();
            var parsed = raw ? window.tsRuangBelajar.parseRawQuestions(raw) : [];
            if (raw && parsed.length === 0) { window.tsApp.toast("Format tidak dikenali.", "error"); return; }
            var blocks = getBlocksForSlug(ctx.page.slug);
            if (!blocks[bIdx]) return;
            blocks[bIdx].questions = parsed;
            saveBlocksForSlug(ctx.page.slug, blocks, false);
            window.tsApp.closeModal("modal-ts-dynamic");
            window.tsApp.toast("✅ " + parsed.length + " soal disimpan & tersinkron!", "success");
            rerenderPage();
        },

        openPullFromBankModal: function(bIdx) {
            var bank = window.tsDB.get("bankSoal") || {};
            var items = Object.keys(bank).map(function(k) { return bank[k]; }).filter(function(it) { return it && Array.isArray(it.soal) && it.soal.length > 0; });
            if (items.length === 0) { window.tsApp.toast("Belum ada soal di Bank Soal.", "error"); return; }
            var opts = items.map(function(it) { return '<option value="' + esc(it.id) + '">' + esc("[" + it.kelas + " • " + it.mapel + "] " + it.bab + " (" + (it.topik || "Umum") + " — " + it.kesulitan + ") [" + it.soal.length + " Soal]") + '</option>'; }).join("");
            var html =
                '<form onsubmit="window.tsRbBlocks.commitPullFromBank(event,' + bIdx + ')">' +
                    '<div class="ts-form-group"><label class="ts-label">Pilih Paket dari Bank Soal *</label><select id="rb-pull-key" class="ts-select" required>' + opts + '</select></div>' +
                    '<div class="ts-form-group"><label class="ts-label">Jumlah Soal (0 = Semua)</label><input type="number" id="rb-pull-cnt" class="ts-input" min="0" value="0"></div>' +
                    '<label style="display:flex; align-items:center; gap:7px; font-size:12.5px; font-weight:700; margin-bottom:12px;"><input type="checkbox" id="rb-pull-shuf"> Acak urutan soal</label>' +
                    '<div style="display:flex; justify-content:flex-end; gap:8px;"><button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsApp.closeModal(\'modal-ts-dynamic\')">Batal</button><button type="submit" class="ts-btn ts-btn-success ts-btn-sm">📥 Tarik</button></div>' +
                '</form>';
            window.tsApp.openDynamicModal("📥 Tarik Soal dari Bank Soal", html, 560);
        },

        commitPullFromBank: function(e, bIdx) {
            e.preventDefault();
            var key = (document.getElementById("rb-pull-key") || {}).value;
            var cnt = parseInt((document.getElementById("rb-pull-cnt") || {}).value, 10) || 0;
            var shuf = Boolean((document.getElementById("rb-pull-shuf") || {}).checked);
            var src = (window.tsDB.get("bankSoal") || {})[key];
            if (!src || !Array.isArray(src.soal)) return;
            var list = JSON.parse(JSON.stringify(src.soal));
            if (shuf) list.sort(function() { return Math.random() - 0.5; });
            if (cnt > 0) list = list.slice(0, cnt);
            var ctx = window.tsRuangBelajar.getActivePageContext(); if (!ctx) return;
            var blocks = getBlocksForSlug(ctx.page.slug); if (!blocks[bIdx]) return;
            blocks[bIdx].questions = (blocks[bIdx].questions || []).concat(list);
            saveBlocksForSlug(ctx.page.slug, blocks, false);
            window.tsApp.closeModal("modal-ts-dynamic");
            window.tsApp.toast("✅ " + list.length + " soal berhasil ditarik!", "success");
            rerenderPage();
        },

        exportQuizDoc: function(format, bIdx) {
            var ctx = window.tsRuangBelajar.getActivePageContext(); if (!ctx) return;
            var b = getBlocksForSlug(ctx.page.slug)[bIdx];
            if (!b || !Array.isArray(b.questions) || b.questions.length === 0) { window.tsApp.toast("Belum ada soal untuk dicetak.", "error"); return; }
            var judul = (b.title || ctx.page.title) + " (" + ctx.kelas + " - " + ctx.mapel + ")";
            if (window.tsPrinterSoal && typeof window.tsPrinterSoal.cetakDokumen === "function") {
                window.tsPrinterSoal.cetakDokumen(format, judul, b.questions, { kelas: ctx.kelas, mapel: ctx.mapel });
            } else {
                window.tsApp.toast("Printer Soal belum siap.", "error");
            }
        },

        // === RUANG KUIS FOKUS (1 SLIDE — OTOMATIS KELUAR JAWABAN & PEMBAHASAN) ===
        startFocusQuiz: function(bIdx) {
            var ctx = window.tsRuangBelajar.getActivePageContext(); if (!ctx) return;
            var b = getBlocksForSlug(ctx.page.slug)[bIdx];
            if (!b || !Array.isArray(b.questions) || b.questions.length === 0) return;
            var cleanQs = JSON.parse(JSON.stringify(b.questions)).map(function(q) {
                q.question = String(q.question || "").replace(/^\s*#{1,6}\s*/gm, "").replace(/#{2,}/g, "").replace(/^soal\s*:\s*/i, "").trim();
                q.explanation = String(q.explanation || "").replace(/^\s*#{1,6}\s*/gm, "").replace(/#{2,}/g, "").trim();
                if (Array.isArray(q.options)) {
                    q.options.forEach(function(o) {
                        if (o && typeof o.text === "string") {
                            o.text = o.text.replace(/^\s*#{1,6}\s*/gm, "").replace(/#{2,}/g, "").trim();
                        }
                    });
                }
                return q;
            });
            _focusQuizSession = {
                title: b.title || "Kuis Pemahaman",
                questions: cleanQs,
                answers: {},
                drafts: {},
                locked: {},
                results: {},
                bahasOpen: {},
                curIdx: 0,
                finished: false
            };
            this.renderFocusQuizOverlay();
        },
        closeFocusQuiz: function() { _focusQuizSession = null; var ov = document.getElementById("rb-focus-overlay"); if (ov) ov.remove(); },
        resetFocusQuiz: function() {
            if (!_focusQuizSession) return;
            _focusQuizSession.answers = {};
            _focusQuizSession.drafts = {};
            _focusQuizSession.locked = {};
            _focusQuizSession.results = {};
            _focusQuizSession.bahasOpen = {};
            _focusQuizSession.curIdx = 0;
            _focusQuizSession.finished = false;
            this.renderFocusQuizOverlay();
        },
        renderFocusQuizOverlay: function() {
            var s = _focusQuizSession; if (!s) return;
            var ov = document.getElementById("rb-focus-overlay");
            if (!ov) { ov = document.createElement("div"); ov.id = "rb-focus-overlay"; document.body.appendChild(ov); }

            if (s.finished) {
                var benar = 0;
                var revHtml = s.questions.map(function(q, i) {
                    var ans = s.answers[i], kArr = Array.isArray(q.correct) ? q.correct : [];
                    var res = s.results[i];
                    var ok = (res === "correct");
                    if (res === undefined) {
                        if (q.type === "PG") ok = Boolean(ans && kArr[0] && String(ans).toUpperCase() === String(kArr[0]).toUpperCase());
                        else if (q.type === "PGK") {
                            var aS = Array.isArray(ans) ? ans.slice().sort() : [], kS = kArr.map(function(x) { return String(x).toUpperCase(); }).sort();
                            ok = aS.length > 0 && aS.length === kS.length && aS.every(function(v, idx) { return v === kS[idx]; });
                        } else if (q.type === "IS") {
                            var cl = String(ans || "").trim().toLowerCase();
                            ok = Boolean(cl && kArr.some(function(x) { return String(x).trim().toLowerCase() === cl; }));
                        } else ok = Boolean(ans);
                    }
                    if (ok) benar++;
                    return '<div class="ts-card" style="border-left:5px solid ' + (ok ? '#16A34A' : (res === "info" ? '#8E44AD' : '#DC2626')) + '; padding:16px 18px;">' +
                        '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;"><strong>Soal #' + (i + 1) + ' (' + esc(q.type || "PG") + ')</strong><span class="ts-badge ' + (ok ? 'ts-badge-green' : (res === "info" ? 'ts-badge-blue' : 'ts-badge-red')) + '">' + (ok ? '✅ Benar' : (res === "info" ? '📝 Uraian' : '❌ Review')) + '</span></div>' +
                        '<div style="font-size:15px; font-weight:600; margin-bottom:8px; line-height:1.45;">' + q.question + '</div>' +
                        '<div style="font-size:13px;">Jawaban: <b>' + esc(Array.isArray(ans) ? ans.join(", ") : (ans || "-")) + '</b> • Kunci: <b style="color:#15803D;">' + esc(kArr.join(q.type === "IS" ? " | " : ", ")) + '</b></div>' +
                        (q.explanation ? '<div style="margin-top:8px; padding:9px 12px; background:#FFFDF5; border:1px solid #FDE68A; border-radius:8px; font-size:13px; line-height:1.45;"><b>💡 Pembahasan:</b> ' + q.explanation + '</div>' : '') +
                    '</div>';
                }).join("");
                var sc = Math.round((benar / Math.max(1, s.questions.length)) * 100);
                ov.innerHTML =
                    '<div class="rb-fr-top">' +
                        '<strong>🧩 ' + esc(s.title) + ' — Ringkasan Kuis</strong>' +
                        '<div style="display:flex; gap:6px;">' +
                            '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" style="background:rgba(255,255,255,0.12); color:#fff; border-color:rgba(255,255,255,0.28);" onclick="window.tsRbBlocks.reopenQuizFromSummary()">◀ Kembali ke Slide</button>' +
                            '<button type="button" class="ts-btn ts-btn-gold ts-btn-xs" onclick="window.tsRbBlocks.resetFocusQuiz()">🔄 Ulangi</button>' +
                            '<button type="button" class="ts-btn ts-btn-danger ts-btn-xs" onclick="window.tsRbBlocks.closeFocusQuiz()">✕ Tutup</button>' +
                        '</div>' +
                    '</div>' +
                    '<div class="rb-fr-body">' +
                        '<div class="rb-fr-stage">' +
                            '<div class="rb-quiz-start" style="padding:20px 24px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; text-align:left;">' +
                                '<div><h2 style="margin:0 0 4px; color:#fff; font-size:22px;">🏆 Skor Sesi: ' + sc + '</h2><div style="color:#BAE6FD; font-size:14px;">Benar <b>' + benar + '</b> dari <b>' + s.questions.length + '</b> soal</div></div>' +
                                '<div style="display:flex; gap:8px; flex-wrap:wrap;">' +
                                    '<button type="button" class="ts-btn ts-btn-gold ts-btn-sm" onclick="window.tsRbBlocks.resetFocusQuiz()">🔄 Ulangi Kuis</button>' +
                                    '<button type="button" class="ts-btn ts-btn-danger ts-btn-sm" onclick="window.tsRbBlocks.closeFocusQuiz()">✕ Selesai</button>' +
                                '</div>' +
                            '</div>' +
                            '<div class="rb-fr-rev-grid">' + revHtml + '</div>' +
                        '</div>' +
                    '</div>';
                if (window.tsRbMathJax) window.tsRbMathJax.typeset(ov, 40);
                return;
            }

            var idx = s.curIdx;
            var q = s.questions[idx];
            var isLocked = Boolean(s.locked[idx]);
            var ans = isLocked ? s.answers[idx] : s.drafts[idx];
            var resState = s.results[idx] || "";
            var isBahasOpen = Boolean(s.bahasOpen[idx]);
            var kArr = Array.isArray(q.correct) ? q.correct : [];
            var kUpper = kArr.map(function(x) { return String(x).toUpperCase().trim().charAt(0); });
            var kStr = kArr.join((q.type === "IS" || q.type === "Essay") ? " | " : ", ") || "-";

            var answeredCnt = Object.keys(s.locked).length;
            var okCnt = Object.keys(s.results).filter(function(k) { return s.results[k] === "correct"; }).length;

            var nums = s.questions.map(function(_, i) {
                var r = s.results[i];
                var cls = "rb-fr-numbtn" + (i === idx ? " is-cur" : (r === "correct" ? " is-done" : (r === "wrong" ? " is-wrong" : (r === "info" ? " is-info" : ""))));
                return '<button type="button" class="' + cls + '" onclick="window.tsRbBlocks.jumpQuiz(' + i + ')">' + (i + 1) + '</button>';
            }).join("");

            // Pakai grid 2 kolom otomatis jika semua opsi singkat & tidak berisi gambar/tabel
            var useTwoColsOpt = Array.isArray(q.options) && q.options.length >= 2 && q.options.every(function(o) {
                var raw = String((o && o.text) || "");
                if (/<img|<table|<div/i.test(raw)) return false;
                return stripHtml(raw).length <= 68;
            });

            var inpArea = "";
            if (q.type === "IS" || q.type === "Essay" || !q.options || q.options.length === 0) {
                var isEssay = (q.type === "Essay");
                var inpStyle = isLocked
                    ? (resState === "correct" ? "border-color:#16A34A; background:#DCFCE7; font-weight:800;" : (resState === "wrong" ? "border-color:#DC2626; background:#FEE2E2; font-weight:800;" : "background:#F8FAFC;"))
                    : "";
                if (isEssay) {
                    inpArea =
                        '<textarea id="rb-fr-txt-inp" class="ts-textarea" rows="4" style="font-size:17px; ' + inpStyle + '" ' + (isLocked ? "disabled" : "") + ' placeholder="Ketik jawaban uraian..." oninput="window.tsRbBlocks.answerQuizText(this.value)">' + esc(ans || "") + '</textarea>' +
                        (!isLocked ? '<div style="margin-top:10px;"><button type="button" class="ts-btn ts-btn-success" onclick="window.tsRbBlocks.checkFocusText()">✅ Cek Kunci &amp; Pembahasan</button></div>' : '');
                } else {
                    inpArea =
                        '<div style="display:flex; gap:10px; flex-wrap:wrap;">' +
                            '<input type="text" id="rb-fr-txt-inp" class="ts-input" style="flex:1; min-width:220px; font-size:18px; padding:12px 16px; ' + inpStyle + '" value="' + esc(ans || "") + '" ' + (isLocked ? "disabled" : "") + ' placeholder="Ketik jawaban singkat lalu tekan Enter..." oninput="window.tsRbBlocks.answerQuizText(this.value)" onkeydown="if(event.key===\'Enter\'){event.preventDefault(); window.tsRbBlocks.checkFocusText();}">' +
                            (!isLocked ? '<button type="button" class="ts-btn ts-btn-success" onclick="window.tsRbBlocks.checkFocusText()">✅ Cek Jawaban</button>' : '') +
                        '</div>';
                }
            } else if (q.type === "PGK") {
                var arr = Array.isArray(ans) ? ans : [];
                inpArea =
                    '<div class="rb-fr-opts-grid' + (useTwoColsOpt ? ' is-2col' : '') + '">' +
                        q.options.map(function(o) {
                            var picked = arr.indexOf(o.label) !== -1;
                            var stCls = "";
                            if (isLocked) {
                                if (kUpper.indexOf(o.label) !== -1) stCls = " is-correct";
                                else if (picked) stCls = " is-wrong";
                                else stCls = " is-dim";
                            } else if (picked) {
                                stCls = " is-picked";
                            }
                            return '<button type="button" class="rb-fr-opt' + stCls + '" ' + (isLocked ? "disabled" : "") + ' onclick="window.tsRbBlocks.toggleQuizPgk(\'' + escJs(o.label) + '\')"><span class="rb-fr-opt-key">' + (picked ? '☑' : '☐') + ' ' + esc(o.label) + '</span><span style="flex:1;">' + o.text + '</span></button>';
                        }).join("") +
                    '</div>' +
                    (!isLocked ? '<div style="margin-top:12px;"><button type="button" class="ts-btn ts-btn-success" onclick="window.tsRbBlocks.checkFocusPgk()">✅ Cek Jawaban PGK</button></div>' : '');
            } else {
                inpArea =
                    '<div class="rb-fr-opts-grid' + (useTwoColsOpt ? ' is-2col' : '') + '">' +
                        q.options.map(function(o) {
                            var picked = (ans === o.label);
                            var stCls = "";
                            if (isLocked) {
                                if (kUpper.indexOf(o.label) !== -1) stCls = " is-correct";
                                else if (picked) stCls = " is-wrong";
                                else stCls = " is-dim";
                            }
                            return '<button type="button" class="rb-fr-opt' + stCls + '" ' + (isLocked ? "disabled" : "") + ' onclick="window.tsRbBlocks.pickQuizPg(\'' + escJs(o.label) + '\')"><span class="rb-fr-opt-key">' + esc(o.label) + '</span><span style="flex:1;">' + o.text + '</span></button>';
                        }).join("") +
                    '</div>';
            }

            var feedbackHtml = "";
            if (isLocked) {
                var fbMsg = resState === "correct"
                    ? "🎉 <b>Jawaban Benar!</b> Simak pembahasannya di bawah ini."
                    : (resState === "wrong"
                        ? ("❌ <b>Kurang Tepat.</b> Jawaban yang benar adalah <b>" + esc(kStr) + "</b>.")
                        : "📝 <b>Cocokkan jawaban uraian Anda dengan kunci &amp; pembahasan di bawah ini.</b>");
                feedbackHtml = '<div class="rb-fr-fb is-' + resState + '">' + fbMsg + '</div>';
            }

            var bahasHtml =
                '<div class="rb-fr-bahas" style="display:' + (isBahasOpen ? "block" : "none") + ';">' +
                    '<div style="margin-bottom:6px; color:#5C371C;">🔑 <b>Kunci Jawaban:</b> ' + esc(kStr) + '</div>' +
                    '<div>💡 <b>Pembahasan:</b><br>' + (q.explanation || '<span class="ts-text-muted">Belum ada pembahasan pada soal ini.</span>') + '</div>' +
                '</div>';

            ov.innerHTML =
                '<div class="rb-fr-top">' +
                    '<div class="rb-fr-top-left">' +
                        '<strong style="white-space:nowrap;">🧩 ' + esc(s.title) + '</strong>' +
                        '<span class="ts-badge ts-badge-blue" style="background:rgba(56,189,248,0.2); color:#BAE6FD; border-color:rgba(125,211,252,0.35); font-size:11px; white-space:nowrap;">' + answeredCnt + '/' + s.questions.length + ' • Benar ' + okCnt + '</span>' +
                    '</div>' +
                    '<div class="rb-fr-nums-strip">' + nums + '</div>' +
                    '<div style="display:flex; gap:6px; flex-shrink:0;">' +
                        '<button type="button" class="ts-btn ts-btn-gold ts-btn-xs" onclick="window.tsRbBlocks.resetFocusQuiz()">🔄 Ulangi</button>' +
                        '<button type="button" class="ts-btn ts-btn-danger ts-btn-xs" onclick="window.tsRbBlocks.closeFocusQuiz()">✕ Keluar</button>' +
                    '</div>' +
                '</div>' +
                '<div class="rb-fr-body">' +
                    '<div class="rb-fr-stage">' +
                        '<div class="rb-fr-card">' +
                            '<div class="rb-fr-qmeta">' +
                                '<span style="font-size:14px; font-weight:800; color:#0284C7;">Soal #' + (idx + 1) + ' dari ' + s.questions.length + '</span>' +
                                '<span class="ts-badge ts-badge-brown" style="font-size:11px;">' + esc(q.type || "PG") + '</span>' +
                            '</div>' +
                            '<div class="rb-fr-qtext">' + q.question + '</div>' +
                            inpArea + feedbackHtml + bahasHtml +
                        '</div>' +
                    '</div>' +
                '</div>' +
                '<div class="rb-fr-bottom">' +
                    '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" style="background:rgba(255,255,255,0.1); color:#fff; border-color:rgba(255,255,255,0.25);" ' + (idx === 0 ? 'disabled' : '') + ' onclick="window.tsRbBlocks.jumpQuiz(' + (idx - 1) + ')">◀ Sebelumnya</button>' +
                    '<div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap; justify-content:center;">' +
                        '<button type="button" class="ts-btn ts-btn-sm" style="background:#8E44AD; color:#fff;" onclick="window.tsRbBlocks.toggleFocusBahas()">' +
                            (isBahasOpen ? "− Tutup Pembahasan" : "+ Buka Pembahasan") +
                        '</button>' +
                        '<span style="color:#CBD5E1; font-size:12px; font-weight:700;">Soal ' + (idx + 1) + ' / ' + s.questions.length + '</span>' +
                    '</div>' +
                    (idx < s.questions.length - 1
                        ? '<button type="button" class="ts-btn ts-btn-primary ts-btn-sm" onclick="window.tsRbBlocks.jumpQuiz(' + (idx + 1) + ')">Selanjutnya ▶</button>'
                        : '<button type="button" class="ts-btn ts-btn-success ts-btn-sm" onclick="window.tsRbBlocks.finishFocusQuiz()">🏁 Selesai &amp; Ringkasan</button>') +
                '</div>';

            if (window.tsRbMathJax) window.tsRbMathJax.typeset(ov, 40);
        },
        reopenQuizFromSummary: function() {
            if (_focusQuizSession) {
                _focusQuizSession.finished = false;
                this.renderFocusQuizOverlay();
            }
        },
        jumpQuiz: function(i) { if (_focusQuizSession && i >= 0 && i < _focusQuizSession.questions.length) { _focusQuizSession.curIdx = i; this.renderFocusQuizOverlay(); } },
        toggleFocusBahas: function() {
            if (!_focusQuizSession) return;
            var i = _focusQuizSession.curIdx;
            _focusQuizSession.bahasOpen[i] = !_focusQuizSession.bahasOpen[i];
            this.renderFocusQuizOverlay();
        },
        pickQuizPg: function(lbl) {
            var s = _focusQuizSession;
            if (!s || s.locked[s.curIdx]) return;
            var i = s.curIdx, q = s.questions[i];
            var kArr = (Array.isArray(q.correct) ? q.correct : []).map(function(x) { return String(x).toUpperCase().trim().charAt(0); });
            var pickUp = String(lbl || "").toUpperCase().trim().charAt(0);
            var ok = kArr.indexOf(pickUp) !== -1;
            s.answers[i] = pickUp;
            s.locked[i] = true;
            s.results[i] = ok ? "correct" : "wrong";
            s.bahasOpen[i] = true;
            this.renderFocusQuizOverlay();
        },
        toggleQuizPgk: function(lbl) {
            var s = _focusQuizSession;
            if (!s || s.locked[s.curIdx]) return;
            var cur = Array.isArray(s.drafts[s.curIdx]) ? s.drafts[s.curIdx].slice() : [];
            var p = cur.indexOf(lbl); if (p === -1) cur.push(lbl); else cur.splice(p, 1);
            s.drafts[s.curIdx] = cur.sort();
            this.renderFocusQuizOverlay();
        },
        checkFocusPgk: function() {
            var s = _focusQuizSession;
            if (!s || s.locked[s.curIdx]) return;
            var i = s.curIdx, q = s.questions[i];
            var picked = Array.isArray(s.drafts[i]) ? s.drafts[i].slice().sort() : [];
            if (picked.length === 0) { window.tsApp.toast("Centang minimal 1 jawaban terlebih dahulu.", "error"); return; }
            var kArr = (Array.isArray(q.correct) ? q.correct : []).map(function(x) { return String(x).toUpperCase().trim().charAt(0); }).sort();
            var ok = (picked.length === kArr.length) && picked.every(function(v, idx) { return v === kArr[idx]; });
            s.answers[i] = picked;
            s.locked[i] = true;
            s.results[i] = ok ? "correct" : "wrong";
            s.bahasOpen[i] = true;
            this.renderFocusQuizOverlay();
        },
        answerQuizText: function(v) { if (_focusQuizSession && !_focusQuizSession.locked[_focusQuizSession.curIdx]) _focusQuizSession.drafts[_focusQuizSession.curIdx] = v; },
        checkFocusText: function() {
            var s = _focusQuizSession;
            if (!s || s.locked[s.curIdx]) return;
            var i = s.curIdx, q = s.questions[i];
            var inp = document.getElementById("rb-fr-txt-inp");
            var val = inp ? inp.value.trim() : String(s.drafts[i] || "").trim();
            if (q.type !== "Essay" && !val) { window.tsApp.toast("Ketik jawaban terlebih dahulu.", "error"); return; }
            s.answers[i] = val || "(Dibuka)";
            s.locked[i] = true;
            if (q.type === "Essay") {
                s.results[i] = "info";
            } else {
                var keys = [];
                (Array.isArray(q.correct) ? q.correct : []).forEach(function(k) {
                    String(k).split("|").forEach(function(part) { var cl = part.trim().toLowerCase(); if (cl) keys.push(cl); });
                });
                s.results[i] = keys.indexOf(val.toLowerCase()) !== -1 ? "correct" : "wrong";
            }
            s.bahasOpen[i] = true;
            this.renderFocusQuizOverlay();
        },
        finishFocusQuiz: function() { if (_focusQuizSession) { _focusQuizSession.finished = true; this.renderFocusQuizOverlay(); } },

        // === MODE PRESENTASI 1-PAGE FULLSCREEN (PAGE PICKER + FOOTER SLIDE + DRAW LANGSUNG) ===
        openPresentMode: function(bIdx) {
            var ctx = window.tsRuangBelajar.getActivePageContext(); if (!ctx) return;
            _presentActive = true;
            _presentSlug = ctx.page.slug;
            _presentIdx = Number(bIdx) || 0;
            _presentPickerOpen = false;
            _presentDrawActive = false;
            try {
                if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
                    document.documentElement.requestFullscreen().catch(function() {});
                }
            } catch (e) {}
            this.renderPresentOverlay();
        },
        closePresentMode: function() {
            _presentActive = false;
            _presentPickerOpen = false;
            _presentDrawActive = false;
            var ov = document.getElementById("rb-focus-overlay");
            if (ov) ov.remove();
            try {
                if (document.fullscreenElement && document.exitFullscreen) {
                    document.exitFullscreen().catch(function() {});
                }
            } catch (e) {}
            rerenderPage();
        },
        stepPresent: function(delta) {
            if (!_presentActive) return;
            var blocks = getBlocksForSlug(_presentSlug), n = _presentIdx + delta;
            if (n < 0 || n >= blocks.length) return;
            _presentIdx = n;
            _presentPickerOpen = false;
            this.renderPresentOverlay();
        },
        jumpPresent: function(targetIdx) {
            if (!_presentActive) return;
            var blocks = getBlocksForSlug(_presentSlug);
            if (targetIdx < 0 || targetIdx >= blocks.length) return;
            _presentIdx = targetIdx;
            _presentPickerOpen = false;
            this.renderPresentOverlay();
        },
        togglePresentPicker: function(e) {
            if (e) e.stopPropagation();
            _presentPickerOpen = !_presentPickerOpen;
            this.renderPresentOverlay();
        },
        togglePresentDraw: function() {
            _presentDrawActive = !_presentDrawActive;
            _presentPickerOpen = false;
            this.renderPresentOverlay();
        },
        setPresentDrawTool: function(colorHex, isEraser) {
            _drawEraser = Boolean(isEraser);
            if (colorHex) _drawColor = colorHex;
            this.renderPresentOverlay();
        },
        clearPresentDraw: function() {
            var blocks = getBlocksForSlug(_presentSlug);
            if (!blocks[_presentIdx]) return;
            setDrawingSourceForBlock(blocks[_presentIdx], "");
            saveBlocksForSlug(_presentSlug, blocks, true);
            this.renderPresentOverlay();
        },
        stepPresentPdfSlide: function(delta) {
            if (!_presentActive) return;
            var blocks = getBlocksForSlug(_presentSlug), b = blocks[_presentIdx];
            if (!b || b.type !== "pdf_slides" || !Array.isArray(b.slides) || b.slides.length === 0) return;
            var next = Math.max(0, Math.min(b.slides.length - 1, (Number(b.activeSlide) || 0) + delta));
            if (next === b.activeSlide) return;
            b.activeSlide = next;
            saveBlocksForSlug(_presentSlug, blocks, true);
            this.renderPresentOverlay();
        },
        _bindPresentDrawCanvas: function(b, idx) {
            var cvs = document.getElementById("rb-pres-cvs");
            var box = document.getElementById("rb-pres-sheet");
            if (!cvs || !box) return;
            var w = Math.max(300, box.offsetWidth || A4_W);
            var h = Math.max(200, box.offsetHeight || A4_H);
            cvs.width = w;
            cvs.height = h;
            var ctx2d = cvs.getContext("2d");
            ctx2d.clearRect(0, 0, w, h);

            var drawSrc = getDrawingSourceForBlock(b);
            if (drawSrc) {
                var img = new Image();
                img.onload = function() { ctx2d.drawImage(img, 0, 0, w, h); };
                img.src = drawSrc;
            }
            if (!_presentDrawActive) return;

            var drawing = false, lastX = 0, lastY = 0;
            function getPt(ev) {
                var rc = cvs.getBoundingClientRect();
                return {
                    x: ((ev.clientX - rc.left) / Math.max(1, rc.width)) * cvs.width,
                    y: ((ev.clientY - rc.top) / Math.max(1, rc.height)) * cvs.height
                };
            }
            cvs.onpointerdown = function(ev) {
                ev.preventDefault();
                drawing = true;
                var pt = getPt(ev);
                lastX = pt.x; lastY = pt.y;
                try { cvs.setPointerCapture(ev.pointerId); } catch (e) {}
            };
            cvs.onpointermove = function(ev) {
                if (!drawing) return;
                ev.preventDefault();
                var pt = getPt(ev);
                var c2 = cvs.getContext("2d");
                c2.save();
                if (_drawEraser) { c2.globalCompositeOperation = "destination-out"; c2.lineWidth = 24; }
                else { c2.globalCompositeOperation = "source-over"; c2.strokeStyle = _drawColor; c2.lineWidth = _drawSize; }
                c2.lineCap = "round"; c2.lineJoin = "round";
                c2.beginPath(); c2.moveTo(lastX, lastY); c2.lineTo(pt.x, pt.y); c2.stroke();
                c2.restore();
                lastX = pt.x; lastY = pt.y;
            };
            function endStroke(ev) {
                if (!drawing) return;
                drawing = false;
                try { cvs.releasePointerCapture(ev.pointerId); } catch (e) {}
                var list = getBlocksForSlug(_presentSlug);
                if (list[idx]) {
                    setDrawingSourceForBlock(list[idx], cvs.toDataURL("image/png"));
                    saveBlocksForSlug(_presentSlug, list, true);
                }
            }
            cvs.onpointerup = endStroke;
            cvs.onpointercancel = endStroke;
        },
        renderPresentOverlay: function() {
            var blocks = getBlocksForSlug(_presentSlug), b = blocks[_presentIdx];
            if (!b) { this.closePresentMode(); return; }
            var ctx = window.tsRuangBelajar ? window.tsRuangBelajar.getActivePageContext() : null;
            var ov = document.getElementById("rb-focus-overlay");
            if (!ov) { ov = document.createElement("div"); ov.id = "rb-focus-overlay"; document.body.appendChild(ov); }

            var isA4 = (b.type === "text" && b.sheetType !== "media");
            var isPdf = (b.type === "pdf_slides");
            var pdfSlides = isPdf && Array.isArray(b.slides) ? b.slides : [];
            var pdfIdx = isPdf ? Math.max(0, Math.min(pdfSlides.length - 1, Number(b.activeSlide) || 0)) : 0;
            var footerLeft = ctx ? (ctx.babTitle && ctx.babTitle !== ctx.page.title ? (ctx.babTitle + ": " + ctx.page.title) : ctx.page.title) : "Ruang Belajar";

            var inner = "";
            if (b.type === "quiz") {
                inner = '<div class="rb-quiz-start" style="margin:auto; width:min(680px, 100%);"><div style="font-size:38px; margin-bottom:8px;">🧩</div><h2 style="color:#fff; margin:0 0 14px;">' + esc(b.title || "Kuis Pemahaman") + '</h2><button type="button" class="ts-btn ts-btn-gold" onclick="window.tsRbBlocks.closePresentMode(); window.tsRbBlocks.startFocusQuiz(' + _presentIdx + ')">🚀 Mulai Kuis (' + (b.questions ? b.questions.length : 0) + ' Soal)</button></div>';
            } else if (b.type === "voice") {
                var liveAudEl = document.getElementById("rb-voice-el-" + _presentIdx);
                var presAudioUrl = (liveAudEl && liveAudEl.src) || b.audioUrl || "";
                inner =
                    '<div style="margin:auto; width:min(780px, 100%); display:flex; flex-direction:column; gap:14px;">' +
                        '<div class="rb-voice-player-card" style="padding:28px 30px;">' +
                            '<div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap;">' +
                                '<div><div style="font-size:24px; font-weight:800;">🎙️ ' + esc(b.title || "Audio Listening English") + '</div>' +
                                '<div style="font-size:13px; color:#BAE6FD; margin-top:3px;">' + (b.voiceMode === "dialog" ? "🎭 Dialog Multi-Speaker" : "📖 Monolog / Reading") + ' • ' + esc(b.voiceAccent || "en-US") + '</div></div>' +
                                (presAudioUrl ? '<button type="button" class="ts-btn ts-btn-gold ts-btn-sm" onclick="window.tsRbVoice && window.tsRbVoice.downloadMp3(' + _presentIdx + ')">📥 Download MP3</button>' : '') +
                            '</div>' +
                            (presAudioUrl
                                ? '<audio id="rb-pres-voice-el" class="rb-voice-audio" style="height:48px;" controls src="' + esc(presAudioUrl) + '"></audio>' +
                                  '<div class="rb-voice-spd-row">' +
                                      '<div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;"><span style="font-size:13px; font-weight:700; color:#E0F2FE;">Kecepatan:</span>' +
                                          [0.75, 0.85, 1, 1.15].map(function(rt) {
                                              return '<button type="button" class="rb-voice-spd-btn" onclick="var a=document.getElementById(\'rb-pres-voice-el\'); if(a) a.playbackRate=' + rt + ';">' + rt + 'x</button>';
                                          }).join("") +
                                      '</div>' +
                                      (b.voiceScript ? '<button type="button" class="rb-voice-spd-btn" onclick="var t=document.getElementById(\'rb-pres-voice-tr\'); if(t) t.style.display=(t.style.display===\'none\'?\'block\':\'none\');">📜 Buka / Tutup Transkrip</button>' : '') +
                                  '</div>'
                                : '<div style="font-size:14px; color:#FDE047;">Audio belum di-generate. Tutup mode presentasi lalu klik <b>Generate MP3</b> pada blok Voice.</div>') +
                        '</div>' +
                        (b.voiceScript ? '<div id="rb-pres-voice-tr" class="rb-voice-transcript" style="display:none; font-size:16px;"><b>📜 Transkrip Audio:</b><br>' + esc(b.voiceScript) + '</div>' : '') +
                    '</div>';
            } else if (isPdf) {
                var curBg = (pdfSlides[pdfIdx] && pdfSlides[pdfIdx].bg) || "";
                inner =
                    '<canvas id="rb-pres-cvs" class="rb-draw-canvas' + (_presentDrawActive ? ' active' : '') + '"></canvas>' +
                    (curBg
                        ? '<img src="' + esc(curBg) + '" style="width:100%; height:auto; max-height:calc(100dvh - 82px); object-fit:contain; display:block; margin:auto;" onload="window.tsRbBlocks._bindPresentDrawCanvas(window.tsDB.get(\'rbContents\')[\'' + escJs(_presentSlug) + '\'][' + _presentIdx + '],' + _presentIdx + ')">'
                        : '<div class="ts-text-muted" style="margin:auto;">Slide PDF kosong.</div>');
            } else {
                inner =
                    '<canvas id="rb-pres-cvs" class="rb-draw-canvas' + (_presentDrawActive ? ' active' : '') + '"></canvas>' +
                    '<div class="rb-cols-grid' + (b.cols === 2 ? ' cols-2' : '') + '" style="flex:1;"><div>' + (b.html || "") + '</div>' + (b.cols === 2 ? '<div class="col-2">' + (b.html2 || "") + '</div>' : '') + '</div>' +
                    (isA4 ? '<div class="rb-slide-footer"><span>' + esc(footerLeft) + '</span><b>Halaman ' + (_presentIdx + 1) + '</b></div>' : '');
            }

            var sheetStyle = isPdf
                ? 'background:#ffffff; padding:8px; justify-content:center;'
                : ('background:' + esc(b.bg || "#ffffff") + '; color:' + esc(b.color || "#1e293b") + ';');

            var drawBarHtml = _presentDrawActive
                ? '<div class="rb-pres-draw-bar">' +
                    '<button type="button" class="rb-draw-swatch' + (!_drawEraser && _drawColor === "#EA5B4F" ? " active" : "") + '" style="background:#EA5B4F;" onclick="window.tsRbBlocks.setPresentDrawTool(\'#EA5B4F\',false)"></button>' +
                    '<button type="button" class="rb-draw-swatch' + (!_drawEraser && _drawColor === "#0284C7" ? " active" : "") + '" style="background:#0284C7;" onclick="window.tsRbBlocks.setPresentDrawTool(\'#0284C7\',false)"></button>' +
                    '<button type="button" class="rb-draw-swatch' + (!_drawEraser && _drawColor === "#16A34A" ? " active" : "") + '" style="background:#16A34A;" onclick="window.tsRbBlocks.setPresentDrawTool(\'#16A34A\',false)"></button>' +
                    '<button type="button" class="rb-draw-swatch' + (!_drawEraser && _drawColor === "#1E293B" ? " active" : "") + '" style="background:#1E293B;" onclick="window.tsRbBlocks.setPresentDrawTool(\'#1E293B\',false)"></button>' +
                    '<button type="button" class="rb-pnav-btn' + (_drawEraser ? ' is-exit' : '') + '" onclick="window.tsRbBlocks.setPresentDrawTool(null,true)">🧽 Hapus</button>' +
                    '<button type="button" class="rb-pnav-btn" onclick="window.tsRbBlocks.clearPresentDraw()">🗑️ Bersihkan</button>' +
                  '</div>'
                : '';

            var pickerMenuHtml = _presentPickerOpen
                ? '<div class="rb-pres-menu">' +
                    '<div style="padding:8px 12px; font-size:11.5px; font-weight:800; color:#7DD3FC; background:rgba(2,132,199,0.2); border-bottom:1px solid rgba(148,163,184,0.25);">📑 Pilih Halaman (' + blocks.length + ')</div>' +
                    '<div style="max-height:46vh; overflow-y:auto; padding:5px; display:flex; flex-direction:column; gap:3px;">' +
                        blocks.map(function(blk, i) {
                            return '<button type="button" class="rb-pres-mitem' + (i === _presentIdx ? " active" : "") + '" onclick="window.tsRbBlocks.jumpPresent(' + i + ')">' +
                                '<span style="min-width:22px; height:22px; border-radius:6px; background:rgba(255,255,255,0.14); display:inline-flex; align-items:center; justify-content:center; font-size:11px; font-weight:800;">' + (i + 1) + '</span>' +
                                '<span style="flex:1; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">' + esc(blk.title || ("Halaman " + (i + 1))) + '</span>' +
                            '</button>';
                        }).join("") +
                    '</div>' +
                  '</div>'
                : '';

            var pdfNavHtml = isPdf && pdfSlides.length > 1
                ? '<button type="button" class="rb-pnav-btn" ' + (pdfIdx <= 0 ? 'disabled' : '') + ' onclick="window.tsRbBlocks.stepPresentPdfSlide(-1)">◀ Slide</button>' +
                  '<span style="font-size:11px; font-weight:800; color:#FDE047; padding:0 4px;">PDF ' + (pdfIdx + 1) + '/' + pdfSlides.length + '</span>' +
                  '<button type="button" class="rb-pnav-btn" ' + (pdfIdx >= pdfSlides.length - 1 ? 'disabled' : '') + ' onclick="window.tsRbBlocks.stepPresentPdfSlide(1)">Slide ▶</button>' +
                  '<span style="width:1px; height:14px; background:rgba(255,255,255,0.22);"></span>'
                : '';

            ov.innerHTML =
                drawBarHtml +
                '<div class="rb-pres-stage" style="' + (_presentDrawActive ? 'padding-top:52px;' : '') + '">' +
                    '<div id="rb-pres-sheet" class="rb-pres-full-sheet ' + esc(b.pattern || "") + '" style="' + sheetStyle + '">' + inner + '</div>' +
                '</div>' +
                '<div class="rb-pres-corner">' + esc(b.title || ("Halaman " + (_presentIdx + 1))) + '</div>' +
                '<div class="rb-pres-nav">' +
                    pdfNavHtml +
                    '<button type="button" class="rb-pnav-btn" ' + (_presentIdx === 0 ? 'disabled' : '') + ' onclick="window.tsRbBlocks.stepPresent(-1)">◀ Prev</button>' +
                    '<div style="position:relative;">' +
                        '<button type="button" class="rb-pnav-btn" onclick="window.tsRbBlocks.togglePresentPicker(event)">Hal ' + (_presentIdx + 1) + ' / ' + blocks.length + ' ▴</button>' +
                        pickerMenuHtml +
                    '</div>' +
                    '<button type="button" class="rb-pnav-btn" ' + (_presentIdx >= blocks.length - 1 ? 'disabled' : '') + ' onclick="window.tsRbBlocks.stepPresent(1)">Next ▶</button>' +
                    (b.type !== "quiz" && b.type !== "voice" ? '<button type="button" class="rb-pnav-btn is-draw' + (_presentDrawActive ? ' on' : '') + '" onclick="window.tsRbBlocks.togglePresentDraw()">🖍️ Draw</button>' : '') +
                    '<button type="button" class="rb-pnav-btn is-exit" onclick="window.tsRbBlocks.closePresentMode()">✕ Tutup</button>' +
                '</div>';

            if (b.type !== "quiz" && b.type !== "voice") {
                var self = this;
                setTimeout(function() { self._bindPresentDrawCanvas(b, _presentIdx); }, 40);
            }
            if (window.tsRbMathJax) window.tsRbMathJax.typeset(ov, 60);
        },

        // === PRINT PDF & EXPORT WORD A4 LANDSCAPE (297 x 210 mm, MARGIN 1.5 CM) ===
        printActivePage: function(formatOpt) {
            var ctx = window.tsRuangBelajar.getActivePageContext(); if (!ctx) return;
            var blocks = getBlocksForSlug(ctx.page.slug).filter(function(b) { return b.type === "text" && b.sheetType !== "media"; });
            if (blocks.length === 0) { window.tsApp.toast("Tidak ada lembar A4 Landscape pada halaman ini.", "error"); return; }

            var judul = ctx.babTitle && ctx.babTitle !== ctx.page.title ? (ctx.babTitle + ": " + ctx.page.title) : ctx.page.title;

            if (formatOpt === "word") {
                var wSheets = blocks.map(function(b, i) {
                    var body = b.cols === 2 ? '<table style="width:100%; border:none;"><tr><td style="width:50%; border:none; vertical-align:top; padding-right:12pt;">' + (b.html || "") + '</td><td style="width:50%; border:none; vertical-align:top; padding-left:12pt;">' + (b.html2 || "") + '</td></tr></table>' : (b.html || "");
                    return '<div class="SectionA4">' + body + '<div style="margin-top:14pt; border-top:1px solid #94a3b8; padding-top:4pt; font-size:9pt; color:#475569;">' + esc(judul) + ' — Halaman ' + (i + 1) + '</div></div>' + (i < blocks.length - 1 ? '<br clear="all" style="page-break-before:always; mso-break-type:section-break">' : '');
                }).join("");
                var wordHtml = '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><title>' + esc(judul) + '</title><style>@page SectionA4 { size:297mm 210mm; mso-page-orientation:landscape; margin:15mm; } div.SectionA4 { page:SectionA4; font-family:"Times New Roman",serif; font-size:12pt; line-height:1.5; } p { margin:0 0 6pt 0; } table { width:100%; border-collapse:collapse; } th, td { border:1px solid #333; padding:5pt; }</style></head><body lang="ID">' + wSheets + '</body></html>';
                var blob = new Blob(["\ufeff", wordHtml], { type: "application/msword" });
                var url = URL.createObjectURL(blob);
                var a = document.createElement("a"); a.href = url; a.download = "A4_Landscape_" + sanitizeKey(judul) + ".doc";
                document.body.appendChild(a); a.click(); document.body.removeChild(a);
                return;
            }

            var sheetsHtml = blocks.map(function(b, i) {
                var body = b.cols === 2
                    ? '<div style="display:grid; grid-template-columns:1fr 1fr; gap:24px;"><div>' + (b.html || "") + '</div><div style="border-left:1px dashed #cbd5e1; padding-left:18px;">' + (b.html2 || "") + '</div></div>'
                    : (b.html || "");
                return '<div class="a4-sheet' + (i === blocks.length - 1 ? ' last' : '') + '">' +
                    '<div class="a4-body">' + body + '</div>' +
                    '<div class="a4-foot"><span>' + esc(judul) + '</span><span>Halaman ' + (i + 1) + '</span></div>' +
                '</div>';
            }).join("");

            var win = window.open("", "_blank", "width=1160,height=780");
            if (!win) { window.tsApp.toast("Pop-up diblokir browser. Izinkan pop-up untuk mencetak A4 Landscape.", "error"); return; }
            win.document.open();
            win.document.write(
                '<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><title>Print A4 Landscape - ' + esc(judul) + '</title>' +
                '<script>window.MathJax={tex:{inlineMath:[["$","$"],["\\\\(","\\\\)"]],displayMath:[["$$","$$"],["\\\\[","\\\\]"]]}};</script>' +
                '<script async src="https://cdn.jsdelivr.net/npm/mathjax@3/es5/tex-mml-chtml.js"></script>' +
                '<style>@page { size:A4 landscape; margin:0; } * { box-sizing:border-box; -webkit-print-color-adjust:exact !important; print-color-adjust:exact !important; } body { margin:0; background:#cbd5e1; font-family:"Plus Jakarta Sans",Arial,sans-serif; font-size:12pt; line-height:1.5; color:#111; } .bar { position:sticky; top:0; z-index:99; background:#072531; color:#fff; padding:10px 18px; display:flex; justify-content:space-between; align-items:center; font-size:13px; } .bar button { border:none; border-radius:20px; padding:7px 14px; font-weight:700; cursor:pointer; margin-left:6px; } .a4-sheet { width:297mm; height:209.5mm; padding:15mm 15mm 9mm 15mm; margin:16px auto; background:#fff; box-shadow:0 6px 24px rgba(0,0,0,0.18); page-break-after:always; display:flex; flex-direction:column; justify-content:space-between; } .a4-sheet.last { page-break-after:auto; } .a4-body { flex:1; overflow:hidden; } .a4-body > :first-child { margin-top:0 !important; padding-top:0 !important; } .a4-body p { margin:0 0 0.45em 0; } .a4-foot { display:flex; justify-content:space-between; padding-top:4pt; border-top:1px solid #cbd5e1; font-size:9.5pt; color:#475569; font-weight:700; } table { width:100%; border-collapse:collapse; margin:8pt 0; } th, td { border:1px solid #475569; padding:5pt 7pt; } img { max-width:100%; height:auto; } @media print { body { background:#fff; } .bar { display:none !important; } .a4-sheet { margin:0; box-shadow:none; } }</style></head><body>' +
                '<div class="bar"><b>🖨️ Materi A4 Landscape (Margin 1,5 cm) — ' + blocks.length + ' Lembar</b><div><button style="background:#FBC02D; color:#072531;" onclick="window.print()">🖨️ Cetak / Save PDF</button><button style="background:#38BDF8; color:#072531;" onclick="window.opener && window.opener.tsRbBlocks.printActivePage(\'word\')">📄 Export Word</button><button style="background:#EA5B4F; color:#fff;" onclick="window.close()">✕ Tutup</button></div></div>' +
                sheetsHtml + '</body></html>'
            );
            win.document.close();
        }
    };

    document.addEventListener("keydown", function(e) {
        if (_presentActive) {
            if (e.key === "Escape") {
                if (_presentDrawActive) window.tsRbBlocks.togglePresentDraw();
                else window.tsRbBlocks.closePresentMode();
            } else if (e.key === "ArrowRight") window.tsRbBlocks.stepPresent(1);
            else if (e.key === "ArrowLeft") window.tsRbBlocks.stepPresent(-1);
            return;
        }
        if (_focusQuizSession) {
            var act = document.activeElement;
            var typing = act && (act.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/i.test(act.tagName));
            if (e.key === "Escape") {
                window.tsRbBlocks.closeFocusQuiz();
            } else if (!typing && !_focusQuizSession.finished) {
                if (e.key === "ArrowRight") window.tsRbBlocks.jumpQuiz(_focusQuizSession.curIdx + 1);
                else if (e.key === "ArrowLeft") window.tsRbBlocks.jumpQuiz(_focusQuizSession.curIdx - 1);
            }
        }
    });
})();