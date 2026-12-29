/* =========================================================================
   TRIKA SENTIA — KATALOG KARTU VISUAL RUANG BELAJAR (KHUSUS MENGAJAR TUTOR)
   File: modul-rb-katalog.js
   - Alur kartu dinamis mengikuti struktur Pages:
     Program / Ruang Utama -> Kelas / Mapel -> Bab -> Sub Bab -> Kartu TP
   - Tanpa progres siswa / timer baca / XP / centang tuntas
   - Banner Hub di Beranda Ruang Belajar + Riwayat Terakhir Mengajar
   - Strip Navigasi Cepat di atas materi + Sticky TP Checkpoint Rail (kiri)
   ========================================================================= */

(function() {
    "use strict";

    var _state = {
        open: false,
        pathStack: [],
        searchQuery: "",
        activeTpUid: "",
        cpMinimized: false,
        cpMobOpen: false,
        cpActiveKode: ""
    };

    var LAST_TEACH_KEY = "ts_rb_last_teach_v1";

    function esc(s) {
        return window.tsApp ? window.tsApp.escapeHtml(s) : String(s === undefined || s === null ? "" : s)
            .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    }

    function escJs(s) {
        return window.tsApp ? window.tsApp.escapeJsStr(s) : String(s === undefined || s === null ? "" : s)
            .replace(/\\/g, "\\\\").replace(/'/g, "\\'");
    }

    function cleanTitle(str) {
        return String(str || "")
            .replace(/\uFE0F/g, "")
            .replace(/[▸▾▼▶◀◄►⌄⌃❯›»→➔➜➡➤]/g, " ")
            .replace(/\s+/g, " ")
            .trim();
    }

    function sanitizeKey(raw) {
        return String(raw || "item").trim().toLowerCase().replace(/[^a-z0-9_-]+/g, "_").replace(/^_+|_+$/g, "") || "item";
    }

    function makeTpUid(slug, kode) {
        return sanitizeKey(slug || "page") + "__" + sanitizeKey(kode || "materi");
    }

    function isBabTitle(title) {
        return /^(?:bab|unit|chapter|tema|modul)\s*\d+/i.test(String(title || "").trim()) || /^\d+\s*[.\-)]/.test(String(title || "").trim());
    }

    function extractBabNum(title, fallbackNum) {
        var m = String(title || "").match(/(?:bab|unit|chapter|tema|modul)\s*(\d+)/i) || String(title || "").match(/^(\d+)\s*[.\-)]/);
        return (m && m[1]) ? parseInt(m[1], 10) : (fallbackNum || 1);
    }

    function isEditMode() {
        return Boolean(window.tsRuangBelajar && typeof window.tsRuangBelajar.isPreviewMode === "function" && !window.tsRuangBelajar.isPreviewMode());
    }

    function getPages() {
        var arr = window.tsDB ? window.tsDB.get("rbPages") : [];
        return Array.isArray(arr) ? arr.filter(Boolean) : [];
    }

    function getAllTps() {
        var obj = window.tsDB ? window.tsDB.get("rbTPs") : {};
        return (obj && typeof obj === "object") ? obj : {};
    }

    function getContentsMap() {
        var obj = window.tsDB ? window.tsDB.get("rbContents") : {};
        return (obj && typeof obj === "object") ? obj : {};
    }

    function getPageBullets(slug) {
        var rec = getAllTps()[slug];
        if (!rec || !Array.isArray(rec.bullets)) return [];
        return rec.bullets.map(function(l) {
            return String(l || "").replace(/^[\s•·▪▫◦●○▸◆\-–—*]+/, "").trim();
        }).filter(Boolean);
    }

    function getVisualForProgram(title) {
        var u = String(title || "").toUpperCase();
        if (/CALISTUNG|TK|PAUD/.test(u)) return { ico: "✏️", grad: "linear-gradient(135deg,#EA5B4F,#F58A1F)", accent: "#EA5B4F" };
        if (/BIMBEL SD|\bSD\b/.test(u)) return { ico: "🎒", grad: "linear-gradient(135deg,#F58A1F,#D97706)", accent: "#F58A1F" };
        if (/MIPA|\bSMP\b|IPA|SAINS|SCIENCE/.test(u)) return { ico: "🔬", grad: "linear-gradient(135deg,#1D9A78,#0F766E)", accent: "#1D9A78" };
        if (/\bSMA\b|BIOLOGI|KIMIA|FISIKA/.test(u)) return { ico: "🧬", grad: "linear-gradient(135deg,#0284C7,#1D4ED8)", accent: "#0284C7" };
        if (/ENGLISH|INGGRIS/.test(u)) return { ico: "🇬🇧", grad: "linear-gradient(135deg,#8B5A2B,#5C371C)", accent: "#8B5A2B" };
        if (/TKA|UTBK|SNBT|OLIMPIADE/.test(u)) return { ico: "🎯", grad: "linear-gradient(135deg,#9333EA,#6D28D9)", accent: "#7C3AED" };
        if (/MTK|MATH|MATEMATIKA/.test(u)) return { ico: "📐", grad: "linear-gradient(135deg,#2563EB,#1E40AF)", accent: "#2563EB" };
        return { ico: "📘", grad: "linear-gradient(135deg,#072531,#0E4D64)", accent: "#0E4D64" };
    }

    function getVisualForSubNode(title) {
        var u = String(title || "").toUpperCase();
        if (/MTK|MATH|MATEMATIKA/.test(u)) return "📐";
        if (/IPA|IPAS|SAINS|SCIENCE|BIOLOGI/.test(u)) return "🧬";
        if (/FISIKA/.test(u)) return "⚡";
        if (/KIMIA/.test(u)) return "🧪";
        if (/ENGLISH|INGGRIS/.test(u)) return "🗣️";
        if (/INDONESIA/.test(u)) return "📖";
        if (/KELAS\s*[1-6]|SD/.test(u)) return "🎒";
        if (/KELAS\s*[7-9]|SMP/.test(u)) return "📘";
        if (/KELAS\s*1[0-2]|SMA/.test(u)) return "🎓";
        return "📂";
    }

    // =========================================================================
    // 1. PEMBANGUN POHON KURIKULUM DINAMIS DARI rbPages + rbTPs + rbContents
    // =========================================================================
    function countBlocksForPage(slug, tpKode) {
        var blocks = getContentsMap()[slug];
        if (!Array.isArray(blocks) || blocks.length === 0) return { materi: 0, kuis: 0 };
        var filtered = tpKode
            ? blocks.filter(function(b) { return b && String(b.tpKode || "").trim() === String(tpKode).trim(); })
            : blocks;
        if (tpKode && filtered.length === 0) filtered = blocks;
        var materi = 0, kuis = 0;
        filtered.forEach(function(b) {
            if (!b) return;
            if (b.type === "quiz") kuis++;
            else materi++;
        });
        return { materi: materi, kuis: kuis };
    }

    function countLatihanForTp(tpObj) {
        if (window.tsRbLatihan && typeof window.tsRbLatihan.countCardsForTp === "function") {
            return window.tsRbLatihan.countCardsForTp(tpObj);
        }
        var raw = (window.tsDB && window.tsDB.get("rbLatihanTp")) || {};
        var arr = Array.isArray(raw[tpObj.uid]) ? raw[tpObj.uid] : [];
        return arr.length;
    }

    function collectTpsInNode(node, acc) {
        if (!node) return acc;
        if (Array.isArray(node.tps)) node.tps.forEach(function(t) { acc.push(t); });
        if (Array.isArray(node.children)) node.children.forEach(function(c) { collectTpsInNode(c, acc); });
        return acc;
    }

    function countNodeSummary(node) {
        var tps = [];
        collectTpsInNode(node, tps);
        var realTps = tps.filter(function(t) { return !t.isFallback; }).length;
        var babCount = 0;
        var latihanCount = 0;

        function walkBabs(n) {
            if (!n) return;
            if (n.isBabNode) babCount++;
            (n.children || []).forEach(walkBabs);
        }
        (node.children || []).forEach(walkBabs);
        tps.forEach(function(t) { latihanCount += countLatihanForTp(t); });

        return {
            totalTp: realTps > 0 ? realTps : tps.length,
            hasRealTp: realTps > 0,
            totalBab: babCount,
            totalChildren: (node.children || []).length,
            totalLatihan: latihanCount
        };
    }

    var _structureCheckedThisRun = false;

    // Migrasi 1x (tersimpan di Cloud): hapus TP lama yang nempel langsung di Bab,
    // lalu beri 2 Sub Bab sementara + TP sementara untuk Bab yang belum punya Sub Bab
    function ensureBabSubBabStructureOnce() {
        if (_structureCheckedThisRun || !window.tsDB) return;
        var pages = getPages();
        if (pages.length === 0) return;

        var tps = Object.assign({}, getAllTps());
        if (tps.__meta_subbab_v1) {
            _structureCheckedThisRun = true;
            return;
        }

        var nextPages = [];
        var usedSlugs = {};
        pages.forEach(function(p) { if (p && p.slug) usedSlugs[p.slug] = true; });

        var makeUniqSlug = function(base) {
            var clean = sanitizeKey(base).replace(/_/g, "-");
            var cand = clean, n = 2;
            while (usedSlugs[cand]) cand = clean + "-" + (n++);
            usedSlugs[cand] = true;
            return cand;
        };

        var pagesChanged = false;
        var nowBase = Date.now();

        for (var i = 0; i < pages.length; i++) {
            var p = pages[i];
            if (!p) continue;
            nextPages.push(p);

            if (isBabTitle(p.title)) {
                // Hapus data TP lama yang menempel langsung di Bab
                if (tps[p.slug]) delete tps[p.slug];

                var babLvl = Number(p.level) || 0;
                var nextP = pages[i + 1];
                var hasSubBab = Boolean(nextP && (Number(nextP.level) || 0) > babLvl);

                if (!hasSubBab) {
                    var babClean = cleanTitle(p.title);
                    var subLvl = Math.min(9, babLvl + 1);
                    var sub1Slug = makeUniqSlug(p.slug + "-sub-1");
                    var sub2Slug = makeUniqSlug(p.slug + "-sub-2");

                    nextPages.push({
                        id: "rbp_sub1_" + nowBase + "_" + i,
                        slug: sub1Slug,
                        title: "Sub Bab 1: Konsep Dasar",
                        level: subLvl,
                        hidden: Boolean(p.hidden),
                        kelas: p.kelas || "Umum",
                        mapel: p.mapel || "Umum"
                    });
                    nextPages.push({
                        id: "rbp_sub2_" + nowBase + "_" + i,
                        slug: sub2Slug,
                        title: "Sub Bab 2: Penerapan & Latihan",
                        level: subLvl,
                        hidden: Boolean(p.hidden),
                        kelas: p.kelas || "Umum",
                        mapel: p.mapel || "Umum"
                    });

                    tps[sub1Slug] = {
                        bullets: [
                            "Memahami konsep dasar pada " + babClean + " (edit TP ini)",
                            "Mengidentifikasi contoh penerapan awal pada " + babClean + " (edit TP ini)"
                        ],
                        updatedAt: nowBase
                    };
                    tps[sub2Slug] = {
                        bullets: [
                            "Menerapkan konsep " + babClean + " dalam penyelesaian masalah (edit TP ini)",
                            "Menyimpulkan poin penting dari latihan " + babClean + " (edit TP ini)"
                        ],
                        updatedAt: nowBase
                    };
                    pagesChanged = true;
                }
            }
        }

        tps.__meta_subbab_v1 = { migratedAt: nowBase };
        _structureCheckedThisRun = true;

        if (pagesChanged) window.tsDB.set("rbPages", nextPages);
        window.tsDB.set("rbTPs", tps);
    }

    function buildCurriculumTree() {
        ensureBabSubBabStructureOnce();
        var pages = getPages();
        var editNow = isEditMode();
        var roots = [];
        var stack = [];
        var hiddenCutoff = null;

        for (var i = 0; i < pages.length; i++) {
            var p = pages[i];
            if (!p || !p.slug) continue;
            var lvl = Math.max(0, Math.min(9, Number(p.level) || 0));

            if (hiddenCutoff !== null) {
                if (lvl > hiddenCutoff) continue;
                hiddenCutoff = null;
            }
            if (!editNow && p.hidden) {
                hiddenCutoff = lvl;
                continue;
            }

            var node = {
                idx: i,
                title: cleanTitle(p.title || p.slug),
                slug: String(p.slug).trim(),
                level: lvl,
                hidden: Boolean(p.hidden),
                kelas: p.kelas || "Umum",
                mapel: p.mapel || "Umum",
                isBabNode: isBabTitle(p.title),
                visual: lvl === 0 ? getVisualForProgram(p.title) : null,
                children: [],
                tps: []
            };

            while (stack.length > 0 && stack[stack.length - 1].level >= lvl) {
                stack.pop();
            }
            if (stack.length === 0) roots.push(node);
            else stack[stack.length - 1].children.push(node);
            stack.push(node);
        }

        // Kecualikan halaman pembuka "Beranda Belajar" yang tidak punya sub-halaman dari grid kartu kurikulum
        var filteredRoots = roots.filter(function(r, idx) {
            if (idx === 0 && r.children.length === 0 && (/^(?:beranda|home)/i.test(r.title) || /^(?:beranda|home)/i.test(r.slug))) {
                return false;
            }
            return true;
        });
        if (filteredRoots.length === 0) filteredRoots = roots;

        // Isi TP bernomor otomatis HANYA di Sub Bab (berlanjut 1.1, 1.2, 1.3... dalam 1 Bab)
        function assignTpsBranch(node, trailTitles, babTitleCtx, babNoCtx, counterRef, rootTitle) {
            var curTrail = trailTitles.concat([node.title]);
            var curBabTitle = babTitleCtx;
            var curBabNo = babNoCtx;
            var curCounter = counterRef;
            var insideBab = Boolean(babTitleCtx);

            node.isInsideBab = insideBab;

            if (node.isBabNode) {
                curBabTitle = node.title;
                curBabNo = extractBabNum(node.title, babNoCtx || 1);
                curCounter = { n: 1 };
                node.tps = [];
            } else {
                var bullets = getPageBullets(node.slug);
                var hasKids = node.children.length > 0;

                if (insideBab) {
                    if (bullets.length > 0) {
                        var numPrefix = curBabNo || 1;
                        var cntObj = curCounter || { n: 1 };
                        node.tps = bullets.map(function(txt) {
                            var kode = numPrefix + "." + (cntObj.n++);
                            return {
                                uid: makeTpUid(node.slug, kode),
                                kode: kode,
                                teks: txt,
                                slug: node.slug,
                                subTitle: node.title,
                                babTitle: curBabTitle || node.title,
                                rootTitle: rootTitle,
                                kelas: node.kelas,
                                mapel: node.mapel,
                                pathLabel: curTrail.join(" › "),
                                isFallback: false
                            };
                        });
                    } else {
                        node.tps = [];
                    }
                } else if (bullets.length > 0) {
                    var cntFree = { n: 1 };
                    node.tps = bullets.map(function(txt) {
                        var kode = "1." + (cntFree.n++);
                        return {
                            uid: makeTpUid(node.slug, kode),
                            kode: kode,
                            teks: txt,
                            slug: node.slug,
                            subTitle: node.title,
                            babTitle: node.title,
                            rootTitle: rootTitle,
                            kelas: node.kelas,
                            mapel: node.mapel,
                            pathLabel: curTrail.join(" › "),
                            isFallback: false
                        };
                    });
                } else if (!hasKids) {
                    node.tps = [{
                        uid: makeTpUid(node.slug, "materi"),
                        kode: "Materi",
                        teks: "Buka lembar materi & kuis pada " + node.title,
                        slug: node.slug,
                        subTitle: node.title,
                        babTitle: node.title,
                        rootTitle: rootTitle,
                        kelas: node.kelas,
                        mapel: node.mapel,
                        pathLabel: curTrail.join(" › "),
                        isFallback: true
                    }];
                }
            }

            node.children.forEach(function(ch, cIdx) {
                var nextBabNo = node.isBabNode ? curBabNo : (ch.isBabNode ? extractBabNum(ch.title, cIdx + 1) : curBabNo);
                assignTpsBranch(ch, curTrail, curBabTitle, nextBabNo, curCounter, rootTitle);
            });
        }

        filteredRoots.forEach(function(r) {
            assignTpsBranch(r, [], "", 0, null, r.title);
        });

        return filteredRoots;
    }

    function resolveNodeFromStack(tree, stackArr) {
        if (!Array.isArray(stackArr) || stackArr.length === 0) return null;
        var list = tree;
        var cur = null;
        for (var i = 0; i < stackArr.length; i++) {
            var st = stackArr[i];
            var found = (list || []).find(function(n) { return n.slug === st.slug; });
            if (!found) break;
            cur = found;
            list = found.children || [];
        }
        return cur;
    }

    function buildStackForSlug(tree, targetSlug) {
        var best = null;
        function dfs(nodes, trail) {
            for (var i = 0; i < (nodes || []).length; i++) {
                var n = nodes[i];
                var nextTrail = trail.concat([{ slug: n.slug, title: n.title }]);
                if (n.slug === targetSlug) {
                    best = nextTrail;
                    return;
                }
                if (n.children && n.children.length > 0) {
                    dfs(n.children, nextTrail);
                    if (best) return;
                }
            }
        }
        dfs(tree, []);
        return best || [];
    }

    function findNodeBySlug(tree, targetSlug) {
        var hit = null;
        function dfs(nodes) {
            for (var i = 0; i < (nodes || []).length; i++) {
                var n = nodes[i];
                if (n.slug === targetSlug) { hit = n; return; }
                if (n.children && n.children.length > 0) { dfs(n.children); if (hit) return; }
            }
        }
        dfs(tree, []);
        return hit;
    }

    // =========================================================================
    // 2. RIWAYAT TERAKHIR MENGAJAR (LOCALSTORAGE)
    // =========================================================================
    function saveLastTaught(ctx) {
        if (!ctx || !ctx.page || !ctx.page.slug) return;
        if (ctx.idx === 0 && (/^(?:beranda|home)/i.test(ctx.page.title) || /^(?:beranda|home)/i.test(ctx.page.slug))) return;
        var rec = {
            slug: ctx.page.slug,
            title: ctx.page.title,
            babTitle: ctx.babTitle && ctx.babTitle !== ctx.page.title ? ctx.babTitle : "",
            kelas: ctx.kelas && ctx.kelas !== "Umum" ? ctx.kelas : "",
            mapel: ctx.mapel && ctx.mapel !== "Umum" ? ctx.mapel : "",
            ts: Date.now()
        };
        try { localStorage.setItem(LAST_TEACH_KEY, JSON.stringify(rec)); } catch (e) {}
    }

    function getLastTaught() {
        try {
            var raw = localStorage.getItem(LAST_TEACH_KEY);
            return raw ? JSON.parse(raw) : null;
        } catch (e) { return null; }
    }

    // =========================================================================
    // 3. CSS KATALOG KARTU VISUAL, BANNER BERANDA, STRIP MATERI, & CHECKPOINT RAIL
    // =========================================================================
    function injectStyles() {
        if (document.getElementById("ts-rb-katalog-css")) return;
        var st = document.createElement("style");
        st.id = "ts-rb-katalog-css";
        st.textContent =
            /* BANNER HUB DI BERANDA RUANG BELAJAR (OPSI 1B) */
            ".rbk-home-hub { width:var(--rb-a4-visual-w, 940px); max-width:100%; margin:0 auto 16px auto; display:flex; flex-direction:column; gap:10px; }" +
            ".rbk-hub-top { display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap; background:#FFFFFF; border:1.5px solid #CBD5E1; border-radius:14px; padding:12px 16px; box-shadow:0 4px 14px rgba(15,23,42,0.06); }" +
            ".rbk-hub-hello { font-size:15.5px; font-weight:800; color:#072531; }" +
            ".rbk-hub-hello span { color:var(--ts-orange); }" +
            ".rbk-hub-sub { font-size:11.5px; color:#64748B; font-weight:600; margin-top:2px; }" +
            ".rbk-resume-btn { width:100%; border:1.5px solid #7DD3FC; background:linear-gradient(90deg, #F0F9FF 0%, #FFFFFF 100%); border-radius:13px; padding:10px 14px; display:flex; align-items:center; justify-content:space-between; gap:10px; cursor:pointer; text-align:left; font-family:var(--ts-font-body); transition:0.15s; }" +
            ".rbk-resume-btn:hover { border-color:#0284C7; transform:translateY(-1px); }" +
            ".rbk-cta-banner { width:100%; border:none; border-radius:16px; padding:15px 18px; cursor:pointer; background:linear-gradient(135deg, #072531 0%, #0E4D64 55%, #1D9A78 100%); color:#FFFFFF; display:flex; align-items:center; justify-content:space-between; gap:14px; flex-wrap:wrap; box-shadow:0 10px 26px rgba(7,37,49,0.22); text-align:left; font-family:var(--ts-font-body); transition:transform 0.16s ease, box-shadow 0.16s ease; }" +
            ".rbk-cta-banner:hover { transform:translateY(-2px); box-shadow:0 14px 30px rgba(7,37,49,0.3); }" +
            ".rbk-cta-ico { width:48px; height:48px; border-radius:13px; background:rgba(255,255,255,0.16); display:flex; align-items:center; justify-content:center; font-size:25px; flex-shrink:0; }" +
            ".rbk-cta-pill { background:#FBC02D; color:#072531; padding:8px 16px; border-radius:999px; font-size:12.5px; font-weight:800; white-space:nowrap; box-shadow:0 4px 12px rgba(0,0,0,0.18); }" +
            ".rbk-shortcuts { display:grid; grid-template-columns:repeat(4, minmax(0, 1fr)); gap:8px; }" +
            ".rbk-sc-card { background:#FFFFFF; border:1.5px solid #CBD5E1; border-radius:12px; padding:10px 8px; display:flex; align-items:center; gap:9px; cursor:pointer; font-family:var(--ts-font-body); text-align:left; transition:0.14s; }" +
            ".rbk-sc-card:hover { border-color:var(--ts-orange); background:#FFFBF6; transform:translateY(-1px); }" +
            ".rbk-sc-ico { width:34px; height:34px; border-radius:10px; background:var(--ts-cream); display:flex; align-items:center; justify-content:center; font-size:18px; flex-shrink:0; }" +
            ".rb-room-root.is-dark .rbk-hub-top, .rb-room-root.is-dark .rbk-sc-card { background:#1E293B; border-color:#334155; color:#F8FAFC; }" +
            ".rb-room-root.is-dark .rbk-hub-hello { color:#F8FAFC; }" +
            ".rb-room-root.is-dark .rbk-hub-sub { color:#94A3B8; }" +
            ".rb-room-root.is-dark .rbk-resume-btn { background:#1E293B; border-color:#0284C7; color:#F8FAFC; }" +

            /* STRIP NAVIGASI DI ATAS MATERI */
            ".rbk-study-strip { width:var(--rb-a4-visual-w, 940px); max-width:100%; margin:0 auto 10px auto; padding:7px 11px; background:#FFFFFF; border:1.5px solid #CBD5E1; border-radius:12px; display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap; box-shadow:0 2px 8px rgba(15,23,42,0.06); }" +
            ".rb-room-root.is-dark .rbk-study-strip { background:#1E293B; border-color:#334155; color:#F1F5F9; }" +
            ".rbk-strip-back { border:none; border-radius:8px; padding:5px 11px; background:#072531; color:#FFFFFF; font-family:var(--ts-font-body); font-size:11.5px; font-weight:800; cursor:pointer; white-space:nowrap; }" +
            ".rbk-strip-back:hover { background:var(--ts-orange); }" +

            /* OVERLAY KATALOG KARTU VISUAL (Z-INDEX 8500: DI BAWAH MODAL TS 9000) */
            "body.rbk-overlay-open { overflow:hidden !important; }" +
            "#rb-katalog-overlay { position:fixed; inset:0; z-index:8500; background:#F1F5F9; display:none; flex-direction:column; font-family:var(--ts-font-body); }" +
            "#rb-katalog-overlay.is-dark { background:#0F172A; color:#F8FAFC; }" +
            ".rbk-topbar { background:#072531; color:#FFFFFF; padding:10px 18px; display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap; flex-shrink:0; box-shadow:0 4px 14px rgba(0,0,0,0.2); }" +
            ".rbk-tb-left { display:flex; align-items:center; gap:9px; flex:1; min-width:0; flex-wrap:wrap; }" +
            ".rbk-back-btn { border:1px solid rgba(255,255,255,0.28); background:rgba(255,255,255,0.12); color:#FFFFFF; border-radius:999px; padding:5px 13px; font-family:inherit; font-size:12px; font-weight:800; cursor:pointer; white-space:nowrap; }" +
            ".rbk-back-btn:hover { background:var(--ts-orange); border-color:var(--ts-orange); }" +
            ".rbk-brand-pill { background:rgba(251,192,45,0.18); border:1px solid rgba(251,192,45,0.45); color:#FDE047; padding:5px 12px; border-radius:999px; font-size:12px; font-weight:800; white-space:nowrap; }" +
            ".rbk-bc-trail { display:flex; align-items:center; gap:3px; overflow-x:auto; max-width:100%; scrollbar-width:none; }" +
            ".rbk-bc-trail::-webkit-scrollbar { display:none; }" +
            ".rbk-bc-btn { border:none; background:transparent; color:#BAE6FD; font-family:inherit; font-size:12px; font-weight:600; padding:3px 7px; border-radius:6px; cursor:pointer; white-space:nowrap; }" +
            ".rbk-bc-btn:hover { background:rgba(255,255,255,0.14); color:#FFFFFF; }" +
            ".rbk-bc-btn.is-cur { color:#FBC02D; font-weight:800; }" +
            ".rbk-close-btn { border:none; background:#EA5B4F; color:#FFFFFF; border-radius:999px; padding:6px 14px; font-family:inherit; font-size:12px; font-weight:800; cursor:pointer; }" +
            ".rbk-close-btn:hover { background:#D4473B; }" +

            ".rbk-hero { background:linear-gradient(135deg, #FFFFFF 0%, #FFF9F2 100%); border-bottom:1px solid #CBD5E1; padding:14px 24px; display:flex; align-items:center; justify-content:space-between; gap:14px; flex-wrap:wrap; flex-shrink:0; }" +
            "#rb-katalog-overlay.is-dark .rbk-hero { background:#1E293B; border-bottom-color:#334155; }" +
            ".rbk-hero-title { margin:0; font-family:var(--ts-font-display); font-size:21px; font-weight:700; color:#072531; }" +
            "#rb-katalog-overlay.is-dark .rbk-hero-title { color:#F8FAFC; }" +
            ".rbk-hero-sub { margin:2px 0 0; font-size:12.5px; color:#64748B; }" +
            "#rb-katalog-overlay.is-dark .rbk-hero-sub { color:#94A3B8; }" +
            ".rbk-search-inp { width:300px; max-width:100%; padding:9px 14px; border:1.5px solid #CBD5E1; border-radius:999px; font-family:inherit; font-size:12.5px; background:#FFFFFF; color:#0F172A; outline:none; }" +
            ".rbk-search-inp:focus { border-color:var(--ts-orange); box-shadow:0 0 0 3px rgba(245,138,31,0.16); }" +
            "#rb-katalog-overlay.is-dark .rbk-search-inp { background:#0F172A; border-color:#475569; color:#F8FAFC; }" +

            ".rbk-stage { flex:1; overflow-y:auto; padding:20px 24px 44px; max-width:1160px; width:100%; margin:0 auto; box-sizing:border-box; }" +
            ".rbk-sec-hdr { display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; font-size:14px; font-weight:800; color:#072531; margin:0 0 12px 0; }" +
            "#rb-katalog-overlay.is-dark .rbk-sec-hdr { color:#F8FAFC; }" +

            /* GRID KARTU PROGRAM / MAPEL / BAB / SUB BAB */
            ".rbk-grid { display:grid; gap:14px; }" +
            ".rbk-grid-prog { grid-template-columns:repeat(auto-fill, minmax(250px, 1fr)); }" +
            ".rbk-grid-mapel { grid-template-columns:repeat(auto-fill, minmax(280px, 1fr)); }" +
            ".rbk-grid-bab { grid-template-columns:repeat(auto-fill, minmax(320px, 1fr)); }" +

            ".rbk-card { width:100%; text-align:left; background:#FFFFFF; border:1.5px solid #E2E8F0; border-radius:16px; overflow:hidden; cursor:pointer; font-family:inherit; padding:0; box-shadow:0 4px 14px rgba(15,23,42,0.06); transition:transform 0.16s ease, box-shadow 0.16s ease, border-color 0.16s ease; display:flex; flex-direction:column; }" +
            ".rbk-card:hover { transform:translateY(-3px); border-color:var(--ts-orange); box-shadow:0 12px 26px rgba(245,138,31,0.16); }" +
            "#rb-katalog-overlay.is-dark .rbk-card { background:#1E293B; border-color:#334155; color:#F8FAFC; }" +
            ".rbk-prog-banner { height:84px; padding:14px 16px; display:flex; align-items:flex-start; justify-content:space-between; }" +
            ".rbk-prog-ico { font-size:36px; line-height:1; filter:drop-shadow(0 3px 6px rgba(0,0,0,0.22)); }" +
            ".rbk-ribbon { background:rgba(255,255,255,0.22); backdrop-filter:blur(4px); color:#FFFFFF; font-size:11px; font-weight:800; padding:3px 10px; border-radius:999px; }" +
            ".rbk-card-body { padding:14px 16px; flex:1; display:flex; flex-direction:column; gap:5px; }" +
            ".rbk-card-title { font-family:var(--ts-font-display); font-size:15.5px; font-weight:700; color:#0F172A; line-height:1.3; }" +
            "#rb-katalog-overlay.is-dark .rbk-card-title { color:#F8FAFC; }" +
            ".rbk-card-meta { font-size:11.5px; color:#64748B; font-weight:600; }" +
            "#rb-katalog-overlay.is-dark .rbk-card-meta { color:#94A3B8; }" +
            ".rbk-card-foot { margin-top:auto; padding-top:8px; border-top:1px dashed #E2E8F0; display:flex; justify-content:space-between; align-items:center; font-size:11.5px; font-weight:700; color:#475569; }" +
            "#rb-katalog-overlay.is-dark .rbk-card-foot { border-top-color:#334155; color:#CBD5E1; }" +

            ".rbk-card-mapel { padding:15px 16px; }" +
            ".rbk-mapel-ico { width:44px; height:44px; border-radius:12px; background:#FFF4E5; display:flex; align-items:center; justify-content:center; font-size:22px; flex-shrink:0; }" +

            ".rbk-card-bab { padding:12px 14px 14px; gap:8px; }" +
            ".rbk-bab-top { display:flex; justify-content:space-between; align-items:center; gap:6px; }" +
            ".rbk-bab-row { display:flex; align-items:center; gap:11px; }" +
            ".rbk-bab-num { width:34px; height:34px; border-radius:10px; background:#072531; color:#FBC02D; font-size:13px; font-weight:800; display:flex; align-items:center; justify-content:center; flex-shrink:0; }" +
            ".rbk-lat-pill-btn { border:1px solid #7DD3FC; background:linear-gradient(135deg,#0284C7,#0EA5E9); color:#FFFFFF; border-radius:999px; padding:4px 11px; font-family:inherit; font-size:11px; font-weight:800; cursor:pointer; white-space:nowrap; transition:0.14s; }" +
            ".rbk-lat-pill-btn:hover { filter:brightness(1.08); transform:translateY(-1px); }" +
            ".rbk-card-edit-btn { border:1px solid #CBD5E1; background:rgba(255,255,255,0.92); color:#475569; border-radius:8px; width:28px; height:28px; font-size:12px; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; flex-shrink:0; transition:0.14s; }" +
            ".rbk-card-edit-btn:hover { background:#FEF3C7; border-color:#F59E0B; color:#92400E; transform:scale(1.06); }" +
            ".rbk-bab-tp-group { background:#FFFFFF; border:1.5px solid #E2E8F0; border-radius:14px; padding:12px 14px; margin-bottom:12px; box-shadow:0 3px 10px rgba(15,23,42,0.04); }" +
            "#rb-katalog-overlay.is-dark .rbk-bab-tp-group { background:#1E293B; border-color:#334155; }" +
            ".rbk-bab-tp-group-head { display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap; padding-bottom:9px; margin-bottom:9px; border-bottom:1px dashed #CBD5E1; }" +
            "#rb-katalog-overlay.is-dark .rbk-bab-tp-group-head { border-bottom-color:#334155; }" +

            /* KARTU TP */
            ".rbk-tp-list { display:flex; flex-direction:column; gap:10px; }" +
            ".rbk-tp-card { display:flex; align-items:center; gap:13px; background:#FFFFFF; border:1.5px solid #CBD5E1; border-radius:13px; padding:13px 15px; cursor:pointer; box-shadow:0 3px 10px rgba(15,23,42,0.05); transition:0.14s; }" +
            ".rbk-tp-card:hover { transform:translateY(-2px); border-color:var(--ts-orange); box-shadow:0 8px 20px rgba(245,138,31,0.14); }" +
            "#rb-katalog-overlay.is-dark .rbk-tp-card { background:#1E293B; border-color:#334155; }" +
            ".rbk-tp-code { min-width:48px; padding:6px 10px; border-radius:10px; background:#E0F2FE; color:#0369A1; font-size:13px; font-weight:900; text-align:center; flex-shrink:0; }" +
            ".rbk-tp-text { font-size:13.5px; font-weight:700; color:#0F172A; line-height:1.45; }" +
            "#rb-katalog-overlay.is-dark .rbk-tp-text { color:#F8FAFC; }" +
            ".rbk-tp-chips { display:flex; gap:5px; flex-wrap:wrap; margin-top:5px; }" +
            ".rbk-chip { font-size:10.5px; font-weight:700; padding:2px 8px; border-radius:999px; background:#F1F5F9; color:#475569; border:1px solid #E2E8F0; }" +
            ".rbk-chip.is-blue { background:#E0F2FE; color:#0369A1; border-color:#BAE6FD; }" +
            ".rbk-chip.is-green { background:#DCFCE7; color:#15803D; border-color:#86EFAC; }" +
            ".rbk-open-btn { background:var(--ts-orange); color:#FFFFFF; padding:6px 13px; border-radius:999px; font-size:11.5px; font-weight:800; white-space:nowrap; }" +

            /* STICKY TP CHECKPOINT RAIL (SISI KIRI RUANG MATERI) */
            "#rb-tp-checkpoint-rail { display:none; position:fixed; left:10px; top:52%; transform:translateY(-50%); z-index:700; flex-direction:column; align-items:center; gap:6px; padding:8px 6px; border-radius:999px; background:rgba(255,255,255,0.92); backdrop-filter:blur(8px); border:1.5px solid #CBD5E1; box-shadow:0 6px 20px rgba(15,23,42,0.14); }" +
            "#rb-tp-checkpoint-rail.is-min { left:0; border-radius:0 12px 12px 0; padding:7px 5px; }" +
            "#rb-tp-checkpoint-rail.is-min .rbk-cp-track { display:none !important; }" +
            ".rbk-cp-toggle { border:none; background:#E2E8F0; color:#334155; border-radius:999px; min-width:26px; height:22px; padding:0 6px; font-size:10px; font-weight:800; cursor:pointer; }" +
            ".rbk-cp-toggle:hover { background:#072531; color:#FFFFFF; }" +
            ".rbk-cp-track { display:flex; flex-direction:column; align-items:center; gap:6px; max-height:58vh; overflow-y:auto; scrollbar-width:none; }" +
            ".rbk-cp-track::-webkit-scrollbar { display:none; }" +
            ".rbk-cp-item { min-width:34px; height:26px; padding:0 7px; border-radius:999px; border:1.5px solid #CBD5E1; background:#FFFFFF; color:#334155; font-size:10.5px; font-weight:800; cursor:pointer; white-space:nowrap; transition:0.14s; }" +
            ".rbk-cp-item:hover { border-color:var(--ts-orange); color:var(--ts-orange); }" +
            ".rbk-cp-item.is-active { background:var(--ts-orange); border-color:var(--ts-orange); color:#FFFFFF; }" +
            "body.rbk-overlay-open #rb-tp-checkpoint-rail { display:none !important; }" +

            "@media (max-width: 768px) {" +
                ".rbk-shortcuts { grid-template-columns:repeat(2, minmax(0, 1fr)); }" +
                ".rbk-hero { padding:10px 12px; gap:8px; }" +
                ".rbk-hero-title { font-size:16px; }" +
                ".rbk-hero-sub { display:none; }" +
                ".rbk-search-inp { width:100%; }" +
                ".rbk-stage { padding:12px 10px 36px; }" +
                ".rbk-grid-prog { grid-template-columns:repeat(2, minmax(0, 1fr)); gap:9px; }" +
                ".rbk-grid-mapel, .rbk-grid-bab { grid-template-columns:1fr; gap:9px; }" +
                ".rbk-prog-banner { height:58px; padding:9px 10px; }" +
                ".rbk-prog-ico { font-size:26px; }" +
                ".rbk-card-body { padding:10px; }" +
                ".rbk-tp-card { flex-wrap:wrap; padding:10px 12px; }" +
                "#rb-tp-checkpoint-rail { left:0; border-radius:0 12px 12px 0; padding:5px; }" +
                "#rb-tp-checkpoint-rail:not(.is-mob-open) .rbk-cp-track { display:none !important; }" +
                "#rb-tp-checkpoint-rail.is-mob-open { align-items:flex-start; max-width:74vw; padding:8px; }" +
            "}";
        document.head.appendChild(st);
    }

    // =========================================================================
    // 4. BANNER BERANDA & STRIP NAVIGASI MATERI
    // =========================================================================
    function renderHomeBannerHtml() {
        injectStyles();
        var user = window.tsAuth ? window.tsAuth.getUser() : null;
        var jam = new Date().getHours();
        var sapaan = jam < 11 ? "Selamat Pagi" : (jam < 15 ? "Selamat Siang" : (jam < 18 ? "Selamat Sore" : "Selamat Malam"));
        var namaTampil = user ? (user.nama || user.username) : "Pengajar";
        var tree = buildCurriculumTree();
        var totalProg = tree.length;
        var totalTpAll = 0;
        var totalBabAll = 0;
        tree.forEach(function(r) {
            var sm = countNodeSummary(r);
            totalTpAll += sm.totalTp;
            totalBabAll += sm.totalBab;
        });

        var last = getLastTaught();
        var resumeHtml = (last && last.slug)
            ? '<button type="button" class="rbk-resume-btn" onclick="window.tsRuangBelajar.openPageBySlug(\'' + escJs(last.slug) + '\')">' +
                '<div style="min-width:0; flex:1;">' +
                    '<span class="ts-badge ts-badge-blue" style="font-size:10px; margin-bottom:3px;">▶ TERAKHIR DIBUKA</span>' +
                    '<div style="font-size:13.5px; font-weight:800; color:#072531; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">' + esc((last.babTitle ? last.babTitle + " • " : "") + last.title) + '</div>' +
                    (last.kelas || last.mapel ? '<div class="ts-text-muted" style="font-size:11px;">' + esc([last.kelas, last.mapel].filter(Boolean).join(" • ")) + '</div>' : '') +
                '</div>' +
                '<span class="ts-btn ts-btn-primary ts-btn-xs">Buka ➔</span>' +
              '</button>'
            : "";

        return '<div class="rbk-home-hub">' +
            '<div class="rbk-hub-top">' +
                '<div>' +
                    '<div class="rbk-hub-hello">' + esc(sapaan) + ', <span>' + esc(namaTampil) + '</span>! 👋</div>' +
                    '<div class="rbk-hub-sub">Ruang Mengajar Trika Sentia • ' + totalProg + ' Program/Ruang • ' + totalBabAll + ' Bab • ' + totalTpAll + ' Topik/TP</div>' +
                '</div>' +
                '<span class="ts-badge ' + (isEditMode() ? "ts-badge-orange" : "ts-badge-green") + '">' + (isEditMode() ? "✏️ Mode Edit Aktif" : "🎓 Mode Mengajar") + '</span>' +
            '</div>' +
            resumeHtml +
            '<button type="button" class="rbk-cta-banner" onclick="window.tsRbKatalog.openOverlay(false)">' +
                '<div style="display:flex; align-items:center; gap:13px; flex:1; min-width:220px;">' +
                    '<div class="rbk-cta-ico">🧭</div>' +
                    '<div>' +
                        '<div style="font-family:var(--ts-font-display); font-size:17.5px; font-weight:700; color:#FFFFFF;">Katalog Materi &amp; Latihan Soal</div>' +
                        '<div style="font-size:12px; color:#CCFBF1; margin-top:2px;">Jelajahi kartu Program ➔ Kelas/Mapel ➔ Bab ➔ Sub Bab ➔ TP &amp; Latihan Soal secara visual.</div>' +
                    '</div>' +
                '</div>' +
                '<span class="rbk-cta-pill">Buka Katalog Kartu ➔</span>' +
            '</button>' +
            '<div class="rbk-shortcuts">' +
                '<button type="button" class="rbk-sc-card" onclick="window.tsRuangBelajar.setViewMode(\'bank-soal\')"><div class="rbk-sc-ico">📝</div><div><div style="font-size:12.5px; font-weight:800;">Bank Soal</div><div class="ts-text-muted" style="font-size:10.5px;">Arsip &amp; Cetak</div></div></button>' +
                '<button type="button" class="rbk-sc-card" onclick="window.tsRuangBelajar.setViewMode(\'pre-post\')"><div class="rbk-sc-ico">🎯</div><div><div style="font-size:12.5px; font-weight:800;">Pre / Post</div><div class="ts-text-muted" style="font-size:10.5px;">Evaluasi Siswa</div></div></button>' +
                '<button type="button" class="rbk-sc-card" onclick="window.tsRuangBelajar.setViewMode(\'daftar-isi\')"><div class="rbk-sc-ico">📑</div><div><div style="font-size:12.5px; font-weight:800;">Daftar Isi</div><div class="ts-text-muted" style="font-size:10.5px;">Semua Halaman</div></div></button>' +
                '<button type="button" class="rbk-sc-card" onclick="window.tsRuangBelajar.setViewMode(\'daftar-tp\')"><div class="rbk-sc-ico">📋</div><div><div style="font-size:12.5px; font-weight:800;">Daftar TP</div><div class="ts-text-muted" style="font-size:10.5px;">Peta &amp; PDF A4</div></div></button>' +
            '</div>' +
        '</div>';
    }

    function renderStudyStripHtml(ctx) {
        if (!ctx || !ctx.page) return "";
        injectStyles();
        saveLastTaught(ctx);

        var slugJs = escJs(ctx.page.slug);
        var activeTp = (ctx.tpList || []).find(function(t) { return makeTpUid(t.slug, t.kode) === _state.activeTpUid; }) || (ctx.tpList && ctx.tpList[0]) || null;
        var labelHtml = activeTp
            ? '<span class="ts-badge ts-badge-blue" style="font-size:10.5px;">TP ' + esc(activeTp.kode) + '</span><span style="font-size:12px; font-weight:700; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">' + esc(activeTp.teks) + '</span>'
            : '<span style="font-size:12.5px; font-weight:800; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">' + esc(ctx.page.title) + '</span>';

        return '<div class="rbk-study-strip">' +
            '<div style="display:flex; align-items:center; gap:7px; flex:1; min-width:180px; overflow:hidden;">' +
                '<button type="button" class="rbk-strip-back" onclick="window.tsRbKatalog.openAtActivePage()">← 🧭 Katalog Kartu</button>' +
                labelHtml +
            '</div>' +
            '<div style="display:flex; align-items:center; gap:5px; flex-shrink:0;">' +
                '<button type="button" class="ts-btn ts-btn-primary ts-btn-xs" onclick="window.tsRbKatalog.openLatihanBySlug(\'' + slugJs + '\')">📝 Latihan</button>' +
                '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" ' + (ctx.prevPage ? 'onclick="window.tsRuangBelajar.openPageBySlug(\'' + escJs(ctx.prevPage.slug) + '\')"' : 'disabled') + '>◀ Prev</button>' +
                '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" ' + (ctx.nextPage ? 'onclick="window.tsRuangBelajar.openPageBySlug(\'' + escJs(ctx.nextPage.slug) + '\')"' : 'disabled') + '>Next ▶</button>' +
            '</div>' +
        '</div>';
    }

    // =========================================================================
    // 5. OVERLAY KATALOG KARTU VISUAL (PROGRAM -> MAPEL -> BAB -> SUB -> TP)
    // =========================================================================
    function ensureOverlayEl() {
        injectStyles();
        var ov = document.getElementById("rb-katalog-overlay");
        if (!ov) {
            ov = document.createElement("div");
            ov.id = "rb-katalog-overlay";
            document.body.appendChild(ov);
        }
        return ov;
    }

    function renderTpCardHtml(tp, showPath) {
        var blkStat = countBlocksForPage(tp.slug, tp.isFallback ? "" : tp.kode);
        var latCnt = countLatihanForTp(tp);
        var slugJs = escJs(tp.slug);
        var kodeJs = escJs(tp.isFallback ? "" : tp.kode);
        var uidJs = escJs(tp.uid);
        var teksJs = escJs(tp.teks);

        return '<div class="rbk-tp-card" onclick="window.tsRbKatalog.openTpMaterial(\'' + slugJs + '\',\'' + kodeJs + '\',\'' + uidJs + '\')">' +
            '<div class="rbk-tp-code">' + esc(tp.kode) + '</div>' +
            '<div style="flex:1; min-width:180px;">' +
                (showPath ? '<div style="font-size:10.5px; font-weight:700; color:#0284C7; margin-bottom:2px;">' + esc(tp.pathLabel) + '</div>' : '') +
                '<div class="rbk-tp-text">' + esc(tp.teks) + '</div>' +
                '<div class="rbk-tp-chips">' +
                    (blkStat.materi > 0 ? '<span class="rbk-chip">📄 ' + blkStat.materi + ' Lembar</span>' : '') +
                    (blkStat.kuis > 0 ? '<span class="rbk-chip is-blue">🧩 ' + blkStat.kuis + ' Kuis Inline</span>' : '') +
                    (latCnt > 0 ? '<span class="rbk-chip is-green">📝 ' + latCnt + ' Paket Latihan</span>' : '') +
                '</div>' +
            '</div>' +
            '<div style="display:flex; align-items:center; gap:6px; flex-shrink:0;">' +
                (!tp.isFallback ? '<button type="button" class="rbk-card-edit-btn" title="Edit Teks TP" onclick="event.stopPropagation(); window.tsRbKatalog.openEditTpModal(\'' + slugJs + '\',\'' + kodeJs + '\',\'' + teksJs + '\')">✏️</button>' : '') +
                '<button type="button" class="rbk-lat-pill-btn" onclick="event.stopPropagation(); window.tsRbKatalog.openLatihanTp(\'' + uidJs + '\',\'' + slugJs + '\')">📝 Latihan' + (latCnt > 0 ? (' (' + latCnt + ')') : '') + '</button>' +
                '<span class="rbk-open-btn">📖 Materi ➔</span>' +
            '</div>' +
        '</div>';
    }

    function renderGridOnly() {
        var stage = document.getElementById("rbk-stage-body");
        if (!stage) return;

        var tree = buildCurriculumTree();
        var activeNode = resolveNodeFromStack(tree, _state.pathStack);
        var depth = _state.pathStack.length;
        var q = String(_state.searchQuery || "").trim().toLowerCase();

        // Mode Pencarian Cepat
        if (q) {
            var allTps = [];
            if (activeNode) collectTpsInNode(activeNode, allTps);
            else tree.forEach(function(r) { collectTpsInNode(r, allTps); });

            var tokens = q.split(/\s+/).filter(Boolean);
            var hits = allTps.filter(function(tp) {
                var hay = (tp.kode + " " + tp.teks + " " + tp.pathLabel + " " + tp.kelas + " " + tp.mapel).toLowerCase();
                return tokens.every(function(t) { return hay.indexOf(t) !== -1; });
            }).slice(0, 50);

            if (hits.length === 0) {
                stage.innerHTML = '<div class="portal-empty-box">🔍 Tidak ditemukan materi atau TP dengan kata kunci "<b>' + esc(q) + '</b>".</div>';
                return;
            }
            stage.innerHTML =
                '<div class="rbk-sec-hdr">🔍 Hasil Pencarian (' + hits.length + ' Kartu TP)</div>' +
                '<div class="rbk-tp-list">' + hits.map(function(tp) { return renderTpCardHtml(tp, true); }).join("") + '</div>';
            return;
        }

        // Depth 0: Kartu Program / Ruang Utama
        if (depth === 0) {
            var addProgBtn = '<button type="button" class="ts-btn ts-btn-primary ts-btn-xs" onclick="window.tsRbKatalog.openAddPageModal(\'\', \'Program / Ruang\')">➕ Tambah Program</button>';
            if (tree.length === 0) {
                stage.innerHTML = '<div class="portal-empty-box">Belum ada struktur Program.<div style="margin-top:10px;">' + addProgBtn + '</div></div>';
                return;
            }
            var progCards = tree.map(function(r) {
                var sm = countNodeSummary(r);
                var vis = r.visual || getVisualForProgram(r.title);
                var rSlugJs = escJs(r.slug);
                return '<div role="button" tabindex="0" class="rbk-card" onclick="window.tsRbKatalog.pushNode(\'' + rSlugJs + '\',\'' + escJs(r.title) + '\')">' +
                    '<div class="rbk-prog-banner" style="background:' + vis.grad + ';">' +
                        '<span class="rbk-prog-ico">' + vis.ico + '</span>' +
                        '<div style="display:flex; align-items:center; gap:5px;">' +
                            '<span class="rbk-ribbon">' + (sm.totalBab > 0 ? (sm.totalBab + ' Bab') : (sm.totalChildren + ' Sub')) + '</span>' +
                            '<button type="button" class="rbk-card-edit-btn" title="Edit Nama Program" onclick="event.stopPropagation(); window.tsRbKatalog.openEditPageModal(\'' + rSlugJs + '\')">✏️</button>' +
                        '</div>' +
                    '</div>' +
                    '<div class="rbk-card-body">' +
                        '<div class="rbk-card-title">' + esc(r.title) + (r.hidden ? ' 🔒' : '') + '</div>' +
                        '<div class="rbk-card-meta">' + sm.totalTp + ' Topik/TP' + (sm.totalLatihan > 0 ? (' • ' + sm.totalLatihan + ' Paket Latihan') : '') + '</div>' +
                        '<div class="rbk-card-foot"><span>' + esc(r.kelas !== "Umum" ? r.kelas : "Program Belajar") + '</span><span style="color:' + vis.accent + '; font-weight:800;">Buka ➔</span></div>' +
                    '</div>' +
                '</div>';
            }).join("");

            stage.innerHTML =
                '<div class="rbk-sec-hdr"><span>🏫 Pilih Program / Ruang Belajar (' + tree.length + ')</span>' + addProgBtn + '</div>' +
                '<div class="rbk-grid rbk-grid-prog">' + progCards + '</div>';
            if (window.tsRbMathJax) window.tsRbMathJax.typeset(stage, 60);
            return;
        }

        if (!activeNode) {
            _state.pathStack = [];
            renderOverlay();
            return;
        }

        var htmlOut = "";
        var tpsHere = activeNode.tps || [];
        var kids = activeNode.children || [];
        var activeSlugJs = escJs(activeNode.slug);

        // === KASUS KHUSUS 1B: SEDANG DI DALAM BAB (TAMPILKAN KARTU SUB BAB + SEMUA TP DARI TIAP SUB BAB) ===
        if (activeNode.isBabNode) {
            var addSubBtn = '<button type="button" class="ts-btn ts-btn-primary ts-btn-xs" onclick="window.tsRbKatalog.openAddPageModal(\'' + activeSlugJs + '\',\'Sub Bab\')">➕ Tambah Sub Bab</button>';
            var openBabPageBtn = '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsRbKatalog.openDirectPage(\'' + activeSlugJs + '\')">📖 Buka Halaman Bab</button>';

            htmlOut +=
                '<div class="rbk-sec-hdr">' +
                    '<span>📂 Daftar Sub Bab (' + kids.length + ')</span>' +
                    '<div style="display:flex; gap:6px; flex-wrap:wrap;">' + addSubBtn + openBabPageBtn + '</div>' +
                '</div>';

            if (kids.length === 0) {
                htmlOut += '<div class="portal-empty-box" style="padding:26px 16px;">Bab ini belum memiliki Sub Bab. Tambahkan Sub Bab terlebih dahulu untuk menyusun Tujuan Pembelajaran (TP).<div style="margin-top:10px;">' + addSubBtn + '</div></div>';
            } else {
                var subCardsHtml = kids.map(function(ch, idx) {
                    var sm = countNodeSummary(ch);
                    var slugJs = escJs(ch.slug);
                    var titleJs = escJs(ch.title);
                    return '<div role="button" tabindex="0" class="rbk-card rbk-card-bab" onclick="window.tsRbKatalog.pushNode(\'' + slugJs + '\',\'' + titleJs + '\')">' +
                        '<div class="rbk-bab-top" style="justify-content:flex-end;">' +
                            '<button type="button" class="rbk-card-edit-btn" title="Edit Nama Sub Bab" onclick="event.stopPropagation(); window.tsRbKatalog.openEditPageModal(\'' + slugJs + '\')">✏️</button>' +
                            '<button type="button" class="rbk-lat-pill-btn" onclick="event.stopPropagation(); window.tsRbKatalog.openLatihanBySlug(\'' + slugJs + '\')">📝 Latihan Soal' + (sm.totalLatihan > 0 ? (' (' + sm.totalLatihan + ')') : '') + '</button>' +
                        '</div>' +
                        '<div class="rbk-bab-row">' +
                            '<div class="rbk-bab-num">' + (idx + 1) + '</div>' +
                            '<div style="flex:1; min-width:0;">' +
                                '<div class="rbk-card-title">' + esc(ch.title) + (ch.hidden ? ' 🔒' : '') + '</div>' +
                                '<div class="rbk-card-meta">' + sm.totalTp + ' TP' + (sm.totalLatihan > 0 ? (' • ' + sm.totalLatihan + ' Paket Latihan') : '') + '</div>' +
                            '</div>' +
                            '<span style="font-size:20px; color:#94A3B8; font-weight:800;">›</span>' +
                        '</div>' +
                    '</div>';
                }).join("");

                htmlOut += '<div class="rbk-grid rbk-grid-bab">' + subCardsHtml + '</div>';

                // Rangkuman Semua TP dari Setiap Sub Bab pada Layar yang Sama (1B)
                var totalTpBab = 0;
                var groupedTpHtml = kids.map(function(sb, sIdx) {
                    var sbTps = [];
                    collectTpsInNode(sb, sbTps);
                    var realSbTps = sbTps.filter(function(t) { return !t.isFallback; });
                    totalTpBab += realSbTps.length;
                    var sbSlugJs = escJs(sb.slug);
                    var sbTitleJs = escJs(sb.title);

                    return '<div class="rbk-bab-tp-group">' +
                        '<div class="rbk-bab-tp-group-head">' +
                            '<button type="button" style="border:none; background:none; padding:0; display:inline-flex; align-items:center; gap:8px; cursor:pointer; text-align:left; font-family:inherit;" onclick="window.tsRbKatalog.pushNode(\'' + sbSlugJs + '\',\'' + sbTitleJs + '\')">' +
                                '<span class="rbk-bab-num" style="width:26px; height:26px; font-size:11.5px; border-radius:8px;">' + (sIdx + 1) + '</span>' +
                                '<strong style="font-size:14px; color:inherit;">' + esc(sb.title) + '</strong>' +
                                '<span class="ts-badge ts-badge-blue" style="font-size:10px;">' + realSbTps.length + ' TP</span>' +
                            '</button>' +
                            '<div style="display:flex; gap:5px; flex-wrap:wrap;">' +
                                '<button type="button" class="ts-btn ts-btn-primary ts-btn-xs" onclick="window.tsRbKatalog.openAddTpModal(\'' + sbSlugJs + '\')">➕ Tambah TP</button>' +
                                '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsRbKatalog.openDirectPage(\'' + sbSlugJs + '\')">📖 Halaman Sub Bab</button>' +
                            '</div>' +
                        '</div>' +
                        (realSbTps.length > 0
                            ? '<div class="rbk-tp-list">' + realSbTps.map(function(tp) { return renderTpCardHtml(tp, false); }).join("") + '</div>'
                            : '<div class="ts-text-muted" style="font-size:12px; padding:4px 2px;">Belum ada TP pada Sub Bab ini. Klik <b>➕ Tambah TP</b> di kanan atas kotak ini.</div>') +
                    '</div>';
                }).join("");

                htmlOut +=
                    '<div class="rbk-sec-hdr" style="margin-top:22px;">' +
                        '<span>🎯 Semua Tujuan Pembelajaran (TP) pada ' + esc(activeNode.title) + ' (' + totalTpBab + ' TP)</span>' +
                    '</div>' +
                    groupedTpHtml;
            }

            stage.innerHTML = htmlOut;
            if (window.tsRbMathJax) window.tsRbMathJax.typeset(stage, 60);
            return;
        }

        // === KASUS SUB BAB (DI DALAM BAB) ===
        if (activeNode.isInsideBab) {
            var realSubTps = tpsHere.filter(function(t) { return !t.isFallback; });
            htmlOut +=
                '<div class="rbk-sec-hdr">' +
                    '<span>🎯 Tujuan Pembelajaran — ' + esc(activeNode.title) + ' (' + realSubTps.length + ' TP)</span>' +
                    '<div style="display:flex; gap:6px; flex-wrap:wrap;">' +
                        '<button type="button" class="ts-btn ts-btn-primary ts-btn-xs" onclick="window.tsRbKatalog.openAddTpModal(\'' + activeSlugJs + '\')">➕ Tambah TP</button>' +
                        '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsRbKatalog.openDirectPage(\'' + activeSlugJs + '\')">📖 Buka Halaman Sub Bab</button>' +
                    '</div>' +
                '</div>' +
                (realSubTps.length > 0
                    ? '<div class="rbk-tp-list">' + realSubTps.map(function(tp) { return renderTpCardHtml(tp, false); }).join("") + '</div>'
                    : '<div class="portal-empty-box" style="padding:24px 16px;">Belum ada TP di Sub Bab ini.<div style="margin-top:10px;"><button type="button" class="ts-btn ts-btn-primary ts-btn-xs" onclick="window.tsRbKatalog.openAddTpModal(\'' + activeSlugJs + '\')">➕ Tambah TP Pertama</button></div></div>');

            if (kids.length > 0) {
                var deepCards = kids.map(function(ch, idx) {
                    var sm = countNodeSummary(ch);
                    var slugJs = escJs(ch.slug);
                    return '<div role="button" tabindex="0" class="rbk-card rbk-card-bab" onclick="window.tsRbKatalog.pushNode(\'' + slugJs + '\',\'' + escJs(ch.title) + '\')">' +
                        '<div class="rbk-bab-top" style="justify-content:flex-end;">' +
                            '<button type="button" class="rbk-card-edit-btn" title="Edit Nama" onclick="event.stopPropagation(); window.tsRbKatalog.openEditPageModal(\'' + slugJs + '\')">✏️</button>' +
                            '<button type="button" class="rbk-lat-pill-btn" onclick="event.stopPropagation(); window.tsRbKatalog.openLatihanBySlug(\'' + slugJs + '\')">📝 Latihan Soal' + (sm.totalLatihan > 0 ? (' (' + sm.totalLatihan + ')') : '') + '</button>' +
                        '</div>' +
                        '<div class="rbk-bab-row">' +
                            '<div class="rbk-bab-num">' + (idx + 1) + '</div>' +
                            '<div style="flex:1; min-width:0;"><div class="rbk-card-title">' + esc(ch.title) + '</div><div class="rbk-card-meta">' + sm.totalTp + ' TP</div></div>' +
                            '<span style="font-size:20px; color:#94A3B8; font-weight:800;">›</span>' +
                        '</div>' +
                    '</div>';
                }).join("");
                htmlOut += '<div class="rbk-sec-hdr" style="margin-top:20px;"><span>📂 Sub Topik (' + kids.length + ')</span></div><div class="rbk-grid rbk-grid-bab">' + deepCards + '</div>';
            }

            stage.innerHTML = htmlOut;
            if (window.tsRbMathJax) window.tsRbMathJax.typeset(stage, 60);
            return;
        }

        // === KASUS LEVEL ATAS (PROGRAM -> KELAS -> MAPEL -> DAFTAR BAB) ===
        var kidsAreBab = kids.some(function(c) { return c.isBabNode; }) || depth >= 2;
        var addChildLabel = kidsAreBab ? "Bab" : (depth === 1 ? "Kelas / Mapel" : "Mapel / Bab");
        var secTitle = kidsAreBab
            ? ('📚 Daftar Bab (' + kids.length + ')')
            : ('📘 Pilih Kelas / Mata Pelajaran (' + kids.length + ')');
        var addChildBtnHtml = '<button type="button" class="ts-btn ts-btn-primary ts-btn-xs" onclick="window.tsRbKatalog.openAddPageModal(\'' + activeSlugJs + '\',\'' + escJs(addChildLabel) + '\')">➕ Tambah ' + esc(addChildLabel) + '</button>';

        if (kids.length > 0) {
            var cardsHtml = kids.map(function(ch, idx) {
                var sm = countNodeSummary(ch);
                var slugJs = escJs(ch.slug);
                var titleJs = escJs(ch.title);

                if (!kidsAreBab) {
                    return '<div role="button" tabindex="0" class="rbk-card rbk-card-mapel" onclick="window.tsRbKatalog.pushNode(\'' + slugJs + '\',\'' + titleJs + '\')">' +
                        '<div style="display:flex; align-items:center; gap:12px;">' +
                            '<div class="rbk-mapel-ico">' + getVisualForSubNode(ch.title) + '</div>' +
                            '<div style="flex:1; min-width:0;">' +
                                '<div class="rbk-card-title">' + esc(ch.title) + (ch.hidden ? ' 🔒' : '') + '</div>' +
                                '<div class="rbk-card-meta">' + (sm.totalBab > 0 ? (sm.totalBab + ' Bab • ') : (sm.totalChildren > 0 ? (sm.totalChildren + ' Sub • ') : '')) + sm.totalTp + ' TP</div>' +
                            '</div>' +
                            '<button type="button" class="rbk-card-edit-btn" title="Edit Nama Kartu" onclick="event.stopPropagation(); window.tsRbKatalog.openEditPageModal(\'' + slugJs + '\')">✏️</button>' +
                            '<span style="font-size:20px; color:#94A3B8; font-weight:800;">›</span>' +
                        '</div>' +
                        '<div class="rbk-card-foot" style="margin-top:10px;">' +
                            '<span>' + (sm.totalLatihan > 0 ? ('📝 ' + sm.totalLatihan + ' Paket Latihan') : 'Siap Mengajar') + '</span>' +
                            '<span style="color:#0284C7; font-weight:800;">Buka ➔</span>' +
                        '</div>' +
                    '</div>';
                }

                var subInfo = ch.children.length + ' Sub Bab • ' + sm.totalTp + ' TP';
                return '<div role="button" tabindex="0" class="rbk-card rbk-card-bab" onclick="window.tsRbKatalog.pushNode(\'' + slugJs + '\',\'' + titleJs + '\')">' +
                    '<div class="rbk-bab-top" style="justify-content:flex-end;">' +
                        '<button type="button" class="rbk-card-edit-btn" title="Edit Nama Bab" onclick="event.stopPropagation(); window.tsRbKatalog.openEditPageModal(\'' + slugJs + '\')">✏️</button>' +
                        '<button type="button" class="rbk-lat-pill-btn" onclick="event.stopPropagation(); window.tsRbKatalog.openLatihanBySlug(\'' + slugJs + '\')">📝 Latihan Soal' + (sm.totalLatihan > 0 ? (' (' + sm.totalLatihan + ')') : '') + '</button>' +
                    '</div>' +
                    '<div class="rbk-bab-row">' +
                        '<div class="rbk-bab-num">' + (idx + 1) + '</div>' +
                        '<div style="flex:1; min-width:0;">' +
                            '<div class="rbk-card-title">' + esc(ch.title) + (ch.hidden ? ' 🔒' : '') + '</div>' +
                            '<div class="rbk-card-meta">' + subInfo + '</div>' +
                        '</div>' +
                        '<span style="font-size:20px; color:#94A3B8; font-weight:800;">›</span>' +
                    '</div>' +
                '</div>';
            }).join("");

            htmlOut +=
                '<div class="rbk-sec-hdr"><span>' + secTitle + '</span>' + addChildBtnHtml + '</div>' +
                '<div class="rbk-grid ' + (kidsAreBab ? 'rbk-grid-bab' : 'rbk-grid-mapel') + '">' + cardsHtml + '</div>';
        } else {
            htmlOut +=
                '<div class="rbk-sec-hdr"><span>' + secTitle + '</span>' + addChildBtnHtml + '</div>' +
                '<div class="portal-empty-box" style="padding:24px 16px;">Belum ada ' + esc(addChildLabel) + ' di dalam ' + esc(activeNode.title) + '.<div style="margin-top:10px;">' + addChildBtnHtml + '</div></div>';
        }

        stage.innerHTML = htmlOut;
        if (window.tsRbMathJax) window.tsRbMathJax.typeset(stage, 60);
    }

    function renderOverlay() {
        var ov = ensureOverlayEl();
        var isDark = Boolean(document.getElementById("rb-room-root") && document.getElementById("rb-room-root").classList.contains("is-dark"));
        ov.classList.toggle("is-dark", isDark);

        var tree = buildCurriculumTree();
        var activeNode = resolveNodeFromStack(tree, _state.pathStack);
        var depth = _state.pathStack.length;
        var user = window.tsAuth ? window.tsAuth.getUser() : null;

        var bcHtml = '<button type="button" class="rbk-bc-btn' + (depth === 0 ? " is-cur" : "") + '" onclick="window.tsRbKatalog.jumpBreadcrumb(-1)">🧭 Semua Program</button>';
        _state.pathStack.forEach(function(st, i) {
            bcHtml += '<span style="opacity:0.5;">›</span>' +
                '<button type="button" class="rbk-bc-btn' + (i === depth - 1 ? " is-cur" : "") + '" onclick="window.tsRbKatalog.jumpBreadcrumb(' + i + ')">' + esc(st.title) + '</button>';
        });

        var heroTitle = depth === 0 ? "Katalog Ruang Belajar Trika Sentia" : (activeNode ? activeNode.title : "Katalog Materi");
        var heroSub = depth === 0
            ? "Pilih kartu Program ➔ Kelas/Mapel ➔ Bab ➔ Sub Bab ➔ TP untuk membuka lembar materi A4 atau latihan soal."
            : "Pilih kartu di bawah untuk langsung mengajar, atau klik tombol Latihan Soal pada Bab/Sub Bab/TP.";

        ov.innerHTML =
            '<div class="rbk-topbar">' +
                '<div class="rbk-tb-left">' +
                    (depth > 0
                        ? '<button type="button" class="rbk-back-btn" onclick="window.tsRbKatalog.jumpBreadcrumb(' + (depth - 2) + ')">← Kembali</button>'
                        : '<span class="rbk-brand-pill">🧭 Katalog Mengajar</span>') +
                    '<div class="rbk-bc-trail" id="rbk-bc-trail">' + bcHtml + '</div>' +
                '</div>' +
                '<div style="display:flex; align-items:center; gap:8px; flex-shrink:0;">' +
                    (user ? '<span class="ts-badge ts-badge-brown" style="background:rgba(255,255,255,0.12); color:#FDE047; border-color:rgba(255,255,255,0.2);">👩‍🏫 ' + esc(user.nama) + '</span>' : '') +
                    '<button type="button" class="rbk-close-btn" onclick="window.tsRbKatalog.closeOverlay()">✕ Tutup</button>' +
                '</div>' +
            '</div>' +
            '<div class="rbk-hero">' +
                '<div>' +
                    '<h2 class="rbk-hero-title">' + esc(heroTitle) + '</h2>' +
                    '<p class="rbk-hero-sub">' + esc(heroSub) + '</p>' +
                '</div>' +
                '<input type="search" id="rbk-search-inp" class="rbk-search-inp" value="' + esc(_state.searchQuery) + '" placeholder="🔍 Cari mapel, bab, sub bab, atau kode TP..." oninput="window.tsRbKatalog.onSearch(this.value)">' +
            '</div>' +
            '<div class="rbk-stage" id="rbk-stage-body"></div>';

        renderGridOnly();
        var trailEl = document.getElementById("rbk-bc-trail");
        if (trailEl) trailEl.scrollLeft = trailEl.scrollWidth;
    }

    // =========================================================================
    // 6. STICKY TP CHECKPOINT RAIL (SISI KIRI HALAMAN MATERI)
    // =========================================================================
    function renderCheckpointRail(ctx) {
        injectStyles();
        var rail = document.getElementById("rb-tp-checkpoint-rail");
        var list = (ctx && ctx.hasTp && Array.isArray(ctx.tpList)) ? ctx.tpList : [];

        if (!ctx || list.length === 0 || !document.body.classList.contains("rb-fullscreen-workspace")) {
            if (rail) rail.style.display = "none";
            return;
        }

        if (!rail) {
            rail = document.createElement("nav");
            rail.id = "rb-tp-checkpoint-rail";
            rail.setAttribute("aria-label", "Navigasi Cepat TP");
            document.body.appendChild(rail);
        }

        var isMob = window.innerWidth <= 768;
        rail.classList.toggle("is-min", !isMob && _state.cpMinimized);
        rail.classList.toggle("is-mob-open", isMob && _state.cpMobOpen);

        var activeKode = _state.cpActiveKode || (list[0] && list[0].kode) || "";
        var toggleLbl = isMob ? (_state.cpMobOpen ? "✕ TP" : "📍 TP") : (_state.cpMinimized ? "TP ›" : "‹");

        var itemsHtml = list.map(function(tp) {
            var isAct = tp.kode === activeKode;
            return '<button type="button" class="rbk-cp-item' + (isAct ? " is-active" : "") + '" title="TP ' + esc(tp.kode) + ' — ' + esc(tp.teks) + '" onclick="window.tsRbKatalog.scrollToTpBlock(\'' + escJs(tp.kode) + '\')">' +
                esc(tp.kode) +
            '</button>';
        }).join("");

        rail.innerHTML =
            '<button type="button" class="rbk-cp-toggle" onclick="window.tsRbKatalog.toggleCheckpointRail()">' + toggleLbl + '</button>' +
            '<div class="rbk-cp-track">' + itemsHtml + '</div>';
        rail.style.display = "flex";
    }

    // =========================================================================
    // 7. PUBLIC API window.tsRbKatalog
    // =========================================================================
    window.tsRbKatalog = {
        ensureStructure: ensureBabSubBabStructureOnce,
        buildCurriculumTree: buildCurriculumTree,
        findNodeBySlug: findNodeBySlug,
        collectTpsInNode: collectTpsInNode,
        renderHomeBannerHtml: renderHomeBannerHtml,
        renderStudyStripHtml: renderStudyStripHtml,
        renderCheckpointRail: renderCheckpointRail,

        hideCheckpointRail: function() {
            var rail = document.getElementById("rb-tp-checkpoint-rail");
            if (rail) rail.style.display = "none";
        },

        toggleCheckpointRail: function() {
            if (window.innerWidth <= 768) _state.cpMobOpen = !_state.cpMobOpen;
            else _state.cpMinimized = !_state.cpMinimized;
            var ctx = window.tsRuangBelajar ? window.tsRuangBelajar.getActivePageContext() : null;
            renderCheckpointRail(ctx);
        },

        scrollToTpBlock: function(tpKode) {
            _state.cpActiveKode = tpKode;
            _state.cpMobOpen = false;
            var ctx = window.tsRuangBelajar ? window.tsRuangBelajar.getActivePageContext() : null;
            renderCheckpointRail(ctx);

            var target = document.querySelector('[data-rb-tp="' + tpKode + '"]');
            if (target) {
                target.scrollIntoView({ behavior: "smooth", block: "center" });
                var shell = target.querySelector(".rb-sheet-shell") || target;
                shell.style.outline = "3px solid #F58A1F";
                shell.style.outlineOffset = "3px";
                setTimeout(function() { shell.style.outline = ""; shell.style.outlineOffset = ""; }, 1800);
            } else if (window.tsApp) {
                window.tsApp.toast("Belum ada blok materi yang ditautkan ke TP " + tpKode + ".", "");
            }
        },

        openOverlay: function(keepStack) {
            if (!keepStack) {
                _state.pathStack = [];
                _state.searchQuery = "";
            }
            _state.open = true;
            var ov = ensureOverlayEl();
            ov.style.display = "flex";
            document.body.classList.add("rbk-overlay-open");
            renderOverlay();
        },

        openAtActivePage: function() {
            var ctx = window.tsRuangBelajar ? window.tsRuangBelajar.getActivePageContext() : null;
            var tree = buildCurriculumTree();
            if (ctx && ctx.page && ctx.page.slug) {
                var st = buildStackForSlug(tree, ctx.page.slug);
                if (st.length > 0) {
                    _state.pathStack = st;
                    _state.searchQuery = "";
                    this.openOverlay(true);
                    return;
                }
            }
            this.openOverlay(false);
        },

        closeOverlay: function() {
            _state.open = false;
            if (window.tsRbLatihan && typeof window.tsRbLatihan.resetSession === "function") {
                window.tsRbLatihan.resetSession();
            }
            var ov = document.getElementById("rb-katalog-overlay");
            if (ov) ov.style.display = "none";
            document.body.classList.remove("rbk-overlay-open");
        },

        pushNode: function(slug, title) {
            _state.searchQuery = "";
            _state.pathStack.push({ slug: slug, title: title });
            renderOverlay();
        },

        jumpBreadcrumb: function(depth) {
            if (window.tsRbLatihan && typeof window.tsRbLatihan.resetSession === "function") {
                window.tsRbLatihan.resetSession();
            }
            _state.searchQuery = "";
            _state.pathStack = depth < 0 ? [] : _state.pathStack.slice(0, depth + 1);
            renderOverlay();
        },

        onSearch: function(val) {
            _state.searchQuery = val || "";
            renderGridOnly();
        },

        openDirectPage: function(slug) {
            this.closeOverlay();
            if (window.tsRuangBelajar) window.tsRuangBelajar.openPageBySlug(slug);
        },

        openTpMaterial: function(slug, tpKode, tpUid) {
            _state.activeTpUid = tpUid || "";
            _state.cpActiveKode = tpKode || "";
            this.closeOverlay();
            if (window.tsRuangBelajar) window.tsRuangBelajar.openPageBySlug(slug);
            if (tpKode) {
                var self = this;
                setTimeout(function() { self.scrollToTpBlock(tpKode); }, 220);
            }
        },

        openLatihanBySlug: function(slug) {
            if (window.tsRbLatihan && typeof window.tsRbLatihan.openForSlug === "function") {
                if (!_state.open) {
                    var tree = buildCurriculumTree();
                    var st = buildStackForSlug(tree, slug);
                    if (st.length > 0) _state.pathStack = st;
                    _state.open = true;
                    var ov = ensureOverlayEl();
                    ov.style.display = "flex";
                    document.body.classList.add("rbk-overlay-open");
                }
                window.tsRbLatihan.openForSlug(slug);
            } else if (window.tsApp) {
                window.tsApp.toast("Modul Latihan Per-TP (Tahap 2) belum dipasang.", "");
            }
        },

        openLatihanTp: function(tpUid, slug) {
            if (window.tsRbLatihan && typeof window.tsRbLatihan.openForTp === "function") {
                if (!_state.open) {
                    var tree = buildCurriculumTree();
                    var st = buildStackForSlug(tree, slug);
                    if (st.length > 0) _state.pathStack = st;
                    _state.open = true;
                    var ov = ensureOverlayEl();
                    ov.style.display = "flex";
                    document.body.classList.add("rbk-overlay-open");
                }
                window.tsRbLatihan.openForTp(tpUid, slug);
            } else if (window.tsApp) {
                window.tsApp.toast("Modul Latihan Per-TP (Tahap 2) belum dipasang.", "");
            }
        },

        // --- TAMBAH & EDIT LANGSUNG DARI KATALOG KARTU ---
        openAddPageModal: function(parentSlug, labelKind) {
            var pages = getPages();
            var parentObj = parentSlug ? pages.find(function(p) { return p && p.slug === parentSlug; }) : null;
            var defKelas = parentObj ? (parentObj.kelas || "Umum") : "Umum";
            var defMapel = parentObj ? (parentObj.mapel || "Umum") : "Umum";
            var kOpts = ((window.tsRuangBelajar && window.tsRuangBelajar.KELAS_OPTIONS) || ["Umum", "SD Kelas 1", "SD Kelas 2", "SD Kelas 3", "SD Kelas 4", "SD Kelas 5", "SD Kelas 6", "SMP Kelas 7", "SMP Kelas 8", "SMP Kelas 9", "SMA Kelas 10", "SMA Kelas 11", "SMA Kelas 12"]).map(function(k) {
                return '<option value="' + esc(k) + '"' + (k === defKelas ? " selected" : "") + '>' + esc(k) + '</option>';
            }).join("");
            var mOpts = ((window.tsRuangBelajar && window.tsRuangBelajar.MAPEL_OPTIONS) || ["Umum", "MTK", "Math", "IPAS (SD)", "IPA (SMP)", "Science", "B. Indonesia", "B. Inggris", "IPS (SMP)"]).map(function(m) {
                return '<option value="' + esc(m) + '"' + (m === defMapel ? " selected" : "") + '>' + esc(m) + '</option>';
            }).join("");

            var placeholder = labelKind === "Bab"
                ? "Contoh: Bab 7: Bangun Ruang"
                : (labelKind === "Sub Bab" ? "Contoh: Sifat-Sifat Kubus" : "Contoh: Matematika / Kelas 7 / IPA");

            var html =
                '<form onsubmit="window.tsRbKatalog.saveNewPageCard(event,\'' + escJs(parentSlug || "") + '\')">' +
                    (parentObj ? '<div style="background:#FFF9F2; border:1px solid var(--ts-border); border-radius:9px; padding:7px 11px; font-size:12px; margin-bottom:10px;">📁 Induk: <b>' + esc(parentObj.title) + '</b></div>' : '') +
                    '<div class="ts-form-group"><label class="ts-label">Nama ' + esc(labelKind || "Halaman") + ' *</label><input type="text" id="rbk-add-title" class="ts-input" placeholder="' + esc(placeholder) + '" required></div>' +
                    '<div class="portal-form-grid">' +
                        '<div class="ts-form-group"><label class="ts-label">Kelas (Opsional)</label><select id="rbk-add-kelas" class="ts-select">' + kOpts + '</select></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Mapel (Opsional)</label><select id="rbk-add-mapel" class="ts-select">' + mOpts + '</select></div>' +
                    '</div>' +
                    '<div style="display:flex; justify-content:flex-end; gap:8px; margin-top:8px;">' +
                        '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsApp.closeModal(\'modal-ts-dynamic\')">Batal</button>' +
                        '<button type="submit" class="ts-btn ts-btn-primary ts-btn-sm">➕ Tambahkan</button>' +
                    '</div>' +
                '</form>';
            window.tsApp.openDynamicModal("➕ Tambah " + (labelKind || "Kartu Baru"), html, 500);
            setTimeout(function() { var inp = document.getElementById("rbk-add-title"); if (inp) inp.focus(); }, 60);
        },

        saveNewPageCard: function(e, parentSlug) {
            e.preventDefault();
            var title = ((document.getElementById("rbk-add-title") || {}).value || "").trim();
            if (!title) return;
            var kelas = (document.getElementById("rbk-add-kelas") || {}).value || "Umum";
            var mapel = (document.getElementById("rbk-add-mapel") || {}).value || "Umum";

            var pages = getPages().slice();
            var baseSlug = sanitizeKey(title).replace(/_/g, "-");
            var slug = baseSlug, n = 2;
            while (pages.some(function(p) { return p && p.slug === slug; })) slug = baseSlug + "-" + (n++);

            var parentIdx = parentSlug ? pages.findIndex(function(p) { return p && p.slug === parentSlug; }) : -1;
            var newLvl = 0;
            var insertPos = pages.length;

            if (parentIdx >= 0) {
                var baseLvl = Number(pages[parentIdx].level) || 0;
                newLvl = Math.min(9, baseLvl + 1);
                insertPos = parentIdx + 1;
                while (insertPos < pages.length && (Number(pages[insertPos].level) || 0) > baseLvl) {
                    insertPos++;
                }
            }

            var nowTs = Date.now();
            pages.splice(insertPos, 0, {
                id: "rbp_" + nowTs,
                slug: slug,
                title: title,
                level: newLvl,
                hidden: false,
                kelas: kelas,
                mapel: mapel
            });

            // Jika yang baru dibuat adalah Bab, otomatis sertakan 1 Sub Bab & TP sementara agar siap diedit
            if (isBabTitle(title)) {
                var subSlug = slug + "-sub-1";
                var sn = 2;
                while (pages.some(function(p) { return p && p.slug === subSlug; })) subSlug = slug + "-sub-" + (sn++);
                pages.splice(insertPos + 1, 0, {
                    id: "rbp_sub_" + nowTs,
                    slug: subSlug,
                    title: "Sub Bab 1: Konsep Dasar",
                    level: Math.min(9, newLvl + 1),
                    hidden: false,
                    kelas: kelas,
                    mapel: mapel
                });
                var tpsMap = Object.assign({}, getAllTps());
                tpsMap[subSlug] = {
                    bullets: ["Memahami konsep dasar pada " + cleanTitle(title) + " (edit TP ini)"],
                    updatedAt: nowTs
                };
                window.tsDB.set("rbTPs", tpsMap);
            }

            window.tsDB.set("rbPages", pages);
            window.tsApp.closeModal("modal-ts-dynamic");
            window.tsApp.toast("✅ \"" + title + "\" berhasil ditambahkan!", "success");
            renderOverlay();
            if (window.tsRuangBelajar) window.tsRuangBelajar.rerender();
        },

        openEditPageModal: function(slug) {
            var pages = getPages();
            var idx = pages.findIndex(function(p) { return p && p.slug === slug; });
            if (idx === -1) return;
            var p = pages[idx];
            var kOpts = ((window.tsRuangBelajar && window.tsRuangBelajar.KELAS_OPTIONS) || ["Umum", "SD Kelas 1", "SD Kelas 2", "SD Kelas 3", "SD Kelas 4", "SD Kelas 5", "SD Kelas 6", "SMP Kelas 7", "SMP Kelas 8", "SMP Kelas 9", "SMA Kelas 10", "SMA Kelas 11", "SMA Kelas 12"]).map(function(k) {
                return '<option value="' + esc(k) + '"' + (k === (p.kelas || "Umum") ? " selected" : "") + '>' + esc(k) + '</option>';
            }).join("");
            var mOpts = ((window.tsRuangBelajar && window.tsRuangBelajar.MAPEL_OPTIONS) || ["Umum", "MTK", "Math", "IPAS (SD)", "IPA (SMP)", "Science", "B. Indonesia", "B. Inggris", "IPS (SMP)"]).map(function(m) {
                return '<option value="' + esc(m) + '"' + (m === (p.mapel || "Umum") ? " selected" : "") + '>' + esc(m) + '</option>';
            }).join("");

            var html =
                '<form onsubmit="window.tsRbKatalog.saveEditPageCard(event,\'' + escJs(slug) + '\')">' +
                    '<div class="ts-form-group"><label class="ts-label">Judul Kartu *</label><input type="text" id="rbk-ed-title" class="ts-input" value="' + esc(p.title) + '" required></div>' +
                    '<div class="portal-form-grid">' +
                        '<div class="ts-form-group"><label class="ts-label">Kelas</label><select id="rbk-ed-kelas" class="ts-select">' + kOpts + '</select></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Mapel</label><select id="rbk-ed-mapel" class="ts-select">' + mOpts + '</select></div>' +
                    '</div>' +
                    '<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-top:10px;">' +
                        (idx > 0 ? '<button type="button" class="ts-btn ts-btn-danger ts-btn-xs" onclick="window.tsRbKatalog.deletePageCard(\'' + escJs(slug) + '\')">🗑️ Hapus Kartu</button>' : '<span></span>') +
                        '<div style="display:flex; gap:8px;">' +
                            '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsApp.closeModal(\'modal-ts-dynamic\')">Batal</button>' +
                            '<button type="submit" class="ts-btn ts-btn-success ts-btn-sm">💾 Simpan Perubahan</button>' +
                        '</div>' +
                    '</div>' +
                '</form>';
            window.tsApp.openDynamicModal("✏️ Edit Kartu", html, 500);
            setTimeout(function() { var inp = document.getElementById("rbk-ed-title"); if (inp) { inp.focus(); inp.select(); } }, 60);
        },

        saveEditPageCard: function(e, slug) {
            e.preventDefault();
            var newTitle = ((document.getElementById("rbk-ed-title") || {}).value || "").trim();
            if (!newTitle) return;
            var pages = getPages().slice();
            var idx = pages.findIndex(function(p) { return p && p.slug === slug; });
            if (idx === -1) return;

            pages[idx].title = newTitle;
            pages[idx].kelas = (document.getElementById("rbk-ed-kelas") || {}).value || pages[idx].kelas || "Umum";
            pages[idx].mapel = (document.getElementById("rbk-ed-mapel") || {}).value || pages[idx].mapel || "Umum";
            window.tsDB.set("rbPages", pages);

            _state.pathStack.forEach(function(st) { if (st.slug === slug) st.title = newTitle; });
            window.tsApp.closeModal("modal-ts-dynamic");
            window.tsApp.toast("✅ Kartu diperbarui!", "success");
            renderOverlay();
            if (window.tsRuangBelajar) window.tsRuangBelajar.rerender();
        },

        deletePageCard: function(slug) {
            var pages = getPages().slice();
            var idx = pages.findIndex(function(p) { return p && p.slug === slug; });
            if (idx <= 0) return;
            var baseLvl = Number(pages[idx].level) || 0;
            var endIdx = idx + 1;
            while (endIdx < pages.length && (Number(pages[endIdx].level) || 0) > baseLvl) endIdx++;
            var count = endIdx - idx;
            var title = pages[idx].title;

            window.tsApp.dialog("confirm", "🗑️ Hapus Kartu?", 'Hapus "' + title + '"' + (count > 1 ? (' beserta ' + (count - 1) + ' sub-bagian di dalamnya?') : '?'), "", function(ok) {
                if (!ok) return;
                pages.splice(idx, count);
                window.tsDB.set("rbPages", pages);
                _state.pathStack = _state.pathStack.filter(function(st) { return pages.some(function(p) { return p.slug === st.slug; }); });
                window.tsApp.closeModal("modal-ts-dynamic");
                window.tsApp.toast("Kartu dihapus.", "");
                renderOverlay();
                if (window.tsRuangBelajar) window.tsRuangBelajar.rerender();
            });
        },

        openAddTpModal: function(pageSlug) {
            var html =
                '<form onsubmit="window.tsRbKatalog.saveNewTpCards(event,\'' + escJs(pageSlug) + '\')">' +
                    '<div class="ts-form-group"><label class="ts-label">Tulis Tujuan Pembelajaran (TP) Baru *</label>' +
                        '<textarea id="rbk-add-tp-ta" class="ts-textarea" rows="5" placeholder="Tulis 1 TP per baris. Bisa sekaligus menambahkan beberapa TP sekaligus..." required></textarea>' +
                    '</div>' +
                    '<div class="ts-text-muted" style="font-size:11.5px; margin-bottom:10px;">💡 Nomor kode TP (misal <code>1.1</code>, <code>1.2</code>) otomatis dibuat oleh sistem.</div>' +
                    '<div style="display:flex; justify-content:flex-end; gap:8px;">' +
                        '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsApp.closeModal(\'modal-ts-dynamic\')">Batal</button>' +
                        '<button type="submit" class="ts-btn ts-btn-primary ts-btn-sm">➕ Tambahkan TP</button>' +
                    '</div>' +
                '</form>';
            window.tsApp.openDynamicModal("➕ Tambah Tujuan Pembelajaran (TP)", html, 540);
            setTimeout(function() { var ta = document.getElementById("rbk-add-tp-ta"); if (ta) ta.focus(); }, 60);
        },

        saveNewTpCards: function(e, pageSlug) {
            e.preventDefault();
            var raw = ((document.getElementById("rbk-add-tp-ta") || {}).value || "");
            var lines = raw.split(/\r?\n/).map(function(l) {
                return l.replace(/^[\s•·▪▫◦●○▸◆\-–—*]+/, "").trim();
            }).filter(Boolean);
            if (lines.length === 0) return;

            var tps = Object.assign({}, getAllTps());
            var existing = getPageBullets(pageSlug);
            tps[pageSlug] = { bullets: existing.concat(lines), updatedAt: Date.now() };
            window.tsDB.set("rbTPs", tps);

            window.tsApp.closeModal("modal-ts-dynamic");
            window.tsApp.toast("✅ " + lines.length + " TP berhasil ditambahkan!", "success");
            renderOverlay();
            if (window.tsRuangBelajar) window.tsRuangBelajar.rerender();
        },

        openEditTpModal: function(pageSlug, tpKode, oldText) {
            this._editingTpMeta = { slug: pageSlug, kode: tpKode, oldText: oldText };
            var html =
                '<form onsubmit="window.tsRbKatalog.saveEditTpCard(event)">' +
                    '<div class="ts-form-group"><label class="ts-label">Teks TP ' + esc(tpKode) + ' *</label>' +
                        '<textarea id="rbk-ed-tp-ta" class="ts-textarea" rows="3" required>' + esc(oldText) + '</textarea>' +
                    '</div>' +
                    '<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-top:10px;">' +
                        '<button type="button" class="ts-btn ts-btn-danger ts-btn-xs" onclick="window.tsRbKatalog.deleteTpCard()">🗑️ Hapus TP</button>' +
                        '<div style="display:flex; gap:8px;">' +
                            '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsApp.closeModal(\'modal-ts-dynamic\')">Batal</button>' +
                            '<button type="submit" class="ts-btn ts-btn-success ts-btn-sm">💾 Simpan TP</button>' +
                        '</div>' +
                    '</div>' +
                '</form>';
            window.tsApp.openDynamicModal("✏️ Edit Tujuan Pembelajaran (" + esc(tpKode) + ")", html, 540);
            setTimeout(function() { var ta = document.getElementById("rbk-ed-tp-ta"); if (ta) { ta.focus(); ta.select(); } }, 60);
        },

        saveEditTpCard: function(e) {
            e.preventDefault();
            var m = this._editingTpMeta; if (!m) return;
            var newTxt = ((document.getElementById("rbk-ed-tp-ta") || {}).value || "").replace(/^[\s•·▪▫◦●○▸◆\-–—*]+/, "").trim();
            if (!newTxt) return;

            var tps = Object.assign({}, getAllTps());
            var arr = getPageBullets(m.slug);
            var pos = arr.findIndex(function(t) { return t === m.oldText; });
            if (pos === -1) return;
            arr[pos] = newTxt;
            tps[m.slug] = { bullets: arr, updatedAt: Date.now() };
            window.tsDB.set("rbTPs", tps);

            window.tsApp.closeModal("modal-ts-dynamic");
            window.tsApp.toast("✅ TP " + m.kode + " diperbarui!", "success");
            renderOverlay();
            if (window.tsRuangBelajar) window.tsRuangBelajar.rerender();
        },

        deleteTpCard: function() {
            var m = this._editingTpMeta; if (!m) return;
            window.tsApp.dialog("confirm", "🗑️ Hapus TP " + m.kode + "?", "Yakin ingin menghapus poin TP ini?", "", function(ok) {
                if (!ok) return;
                var tps = Object.assign({}, getAllTps());
                var arr = getPageBullets(m.slug);
                var pos = arr.findIndex(function(t) { return t === m.oldText; });
                if (pos !== -1) arr.splice(pos, 1);
                tps[m.slug] = { bullets: arr, updatedAt: Date.now() };
                window.tsDB.set("rbTPs", tps);
                window.tsApp.closeModal("modal-ts-dynamic");
                window.tsApp.toast("TP dihapus.", "");
                renderOverlay();
                if (window.tsRuangBelajar) window.tsRuangBelajar.rerender();
            });
        },

        getPathStack: function() { return _state.pathStack.slice(); },
        renderOverlay: renderOverlay
    };

    document.addEventListener("keydown", function(e) {
        if (e.key === "Escape" && _state.open) {
            var dynModal = document.getElementById("modal-ts-dynamic");
            if (dynModal && dynModal.style.display === "flex") return;
            if (window.tsRbLatihan && typeof window.tsRbLatihan.handleEscape === "function" && window.tsRbLatihan.handleEscape()) {
                return;
            }
            window.tsRbKatalog.closeOverlay();
        }
    });
})();