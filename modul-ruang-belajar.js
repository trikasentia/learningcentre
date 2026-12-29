/* =========================================================================
   TRIKA SENTIA — RUANG BELAJAR (DEDICATED WORKSPACE ALA MARDIKAWAN ROOM)
   1. Berpindah penuh ke ruangan khusus (Sidebar & Topbar Portal disembunyikan)
   2. Panel Kiri Khusus (Drawer Gelap ☰): Bank Soal, Pre/Post Test, Cari Page/TP,
      Daftar Isi, Daftar TP, & Pohon Pages Accordion Bertingkat
   3. Pemisahan Menu Jelas: Topbar Ruangan | Admin Action Bar | Content Toolbar |
      Sub-Bar Materi (Kartu TP + Prev/Next) | Kanvas A4 Landscape | Bottom Bar
   ========================================================================= */

(function() {
    var _viewMode = "page";        // "page" | "daftar-isi" | "daftar-tp" | "bank-soal" | "pre-post"
    var _activeSlug = "";
    var _isPreviewMode = true;     // Default Mode Mengajar (bersih); semua staf bisa toggle ke Mode Edit
    var _showTpCard = true;        // Default terbuka otomatis di setiap halaman Bab & Sub-Bab
    var _dtpCollapsedBabs = {};
    var _drawerOpen = false;
    var _drawerSearch = "";
    var _expandedDrawerSlugs = {};
    var _darkCanvas = false;
    var _canvasZoom = 1;

    var _tocSearch = "";
    var _dtpSearch = "";
    var _dtpFilterRoot = "ALL";
    var _dtpFilterStatus = "all";
    var _collapsedModalSlugs = {};
    var _tpSaveTimers = {};
    var _activeBcPopParentIdx = null;
    var _tpModalState = { pageKey: "", idx: -1, kode: "", mode: "append" };

    var KELAS_OPTIONS = [
        "Umum",
        "SD Kelas 1", "SD Kelas 2", "SD Kelas 3", "SD Kelas 4", "SD Kelas 5", "SD Kelas 6",
        "SMP Kelas 7", "SMP Kelas 8", "SMP Kelas 9",
        "SMA Kelas 10", "SMA Kelas 11", "SMA Kelas 12"
    ];

    var MAPEL_OPTIONS = [
        "Umum", "MTK", "Math", "IPAS (SD)", "IPA (SMP)", "Science",
        "B. Indonesia", "B. Inggris", "IPS (SMP)", "PKN", "Seni Budaya", "PJOK"
    ];

    var LEVEL_OPTIONS = ["LOTS", "MOTS", "HOTS"];

    var KKO_REGEX = /^(?:menjelaskan|mengidentifikasi|membedakan|mengurutkan|mengaitkan|merumuskan|menarik|menerapkan|memberikan|menguraikan|menganalisis|merancang|mengelompokkan|menentukan|menggunakan|menyusun|membaca|mengklasifikasikan|membandingkan|menunjukkan|menyebutkan|memahami|mendeskripsikan|mengevaluasi|menyimpulkan|menghitung|menggambarkan|menginterpretasikan|mengamati|membuat|menyajikan|mengomunikasikan|memecahkan|membuktikan|memprediksi|mengukur|menelaah|menemukan|menghubungkan|menguji|mempraktikkan|melakukan|mengetahui|mengenal|mengenali)(?:\s+(?:dan|serta|atau)\s+[a-z]+)?\s+/i;

    function esc(s) {
        return window.tsApp ? window.tsApp.escapeHtml(s) : String(s || "");
    }

    function escJs(s) {
        return window.tsApp ? window.tsApp.escapeJsStr(s) : String(s || "").replace(/\\/g, "\\\\").replace(/'/g, "\\'");
    }

    function sanitizeKey(raw) {
        return String(raw || "page").trim().toLowerCase().replace(/[^a-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "") || "page";
    }

    function cleanBullet(line) {
        return String(line === undefined || line === null ? "" : line).replace(/^[\s•·▪▫◦●○▸◆\-–—*]+/, "").trim();
    }

    function extractBabNum(title, fallbackNum) {
        var m = String(title || "").match(/\bbab\s*(\d+)/i) || String(title || "").match(/^(\d+)\s*[.\-)]/);
        return (m && m[1]) ? parseInt(m[1], 10) : (fallbackNum || 1);
    }

    function getPages() {
        var pages = window.tsDB.get("rbPages");
        return Array.isArray(pages) ? pages : [];
    }

    function savePages(pages) {
        window.tsDB.set("rbPages", pages);
    }

    function getAllTps() {
        var tps = window.tsDB.get("rbTPs");
        return (tps && typeof tps === "object") ? tps : {};
    }

    function saveAllTps(tps) {
        window.tsDB.set("rbTPs", tps);
    }

    function getBranchRange(pages, startIdx) {
        if (!pages[startIdx]) return { start: startIdx, end: startIdx, count: 0 };
        var baseLvl = Number(pages[startIdx].level) || 0;
        var endIdx = startIdx + 1;
        while (endIdx < pages.length && (Number(pages[endIdx].level) || 0) > baseLvl) {
            endIdx++;
        }
        return { start: startIdx, end: endIdx, count: endIdx - startIdx };
    }

    function makeUniqueSlug(pages, title, excludeIdx) {
        var base = sanitizeKey(title);
        var slug = base;
        var n = 2;
        while (pages.some(function(p, idx) { return idx !== excludeIdx && p && p.slug === slug; })) {
            slug = base + "-" + (n++);
        }
        return slug;
    }

    // =========================================================================
    // 1. PARSER & SERIALIZER SOAL UNIVERSAL (SINKRON BANK SOAL)
    // =========================================================================
    function parseRawQuestions(rawText) {
        var text = String(rawText || "")
            .replace(/\r\n/g, "\n")
            .replace(/^\s*#{1,6}\s*/gm, "")
            .replace(/#{2,}/g, "");
        var lines = text.split("\n");
        var blocks = [];
        var cur = [];
        var hasContent = false;

        lines.forEach(function(ln) {
            var tr = ln.trim();
            if (tr === "---") {
                if (cur.length > 0) { blocks.push(cur); cur = []; hasContent = false; }
                return;
            }
            if (tr === "") {
                if (cur.length > 0 && hasContent) { blocks.push(cur); cur = []; hasContent = false; }
                return;
            }
            if (/^soal\s*:/i.test(tr) && cur.length > 0 && hasContent) {
                blocks.push(cur); cur = [tr]; hasContent = false; return;
            }
            if (/^([a-eA-E][\.\)]|kunci\s*:|pembahasan\s*:|tipe\s*:)/i.test(tr)) hasContent = true;
            cur.push(tr);
        });
        if (cur.length > 0) blocks.push(cur);

        var out = [];
        var reB = /[\(\[]\s*benar\s*[\)\]][\.\;\,\s]*$/i;
        var reS = /[\(\[]\s*salah\s*[\)\]][\.\;\,\s]*$/i;

        blocks.forEach(function(bLines) {
            var q = { type: "PG", question: "", options: [], correct: [], explanation: "" };
            var st = "Q";
            bLines.forEach(function(ln) {
                var low = ln.toLowerCase();
                if (low.indexOf("soal:") === 0) {
                    q.question = ln.substring(5).trim(); st = "Q";
                } else if (low.indexOf("tipe:") === 0) {
                    var t = low.substring(5).trim();
                    if (t === "is" || t.indexOf("isian") !== -1) q.type = "IS";
                    else if (t === "essay" || t === "esai" || t === "uraian") q.type = "Essay";
                    else if (t === "pgk" || t.indexOf("kompleks") !== -1) q.type = "PGK";
                } else if (low.indexOf("kunci:") === 0) {
                    st = "K";
                    var kStr = ln.substring(6).trim();
                    if (q.type === "IS") {
                        q.correct = kStr.split("|").map(function(s) { return s.trim(); }).filter(Boolean);
                    } else if (q.type === "Essay") {
                        q.correct = [kStr];
                    } else {
                        var letters = kStr.toUpperCase().split(/[,|;\s]+/).map(function(s) { return s.replace(/[^A-E]/g, ""); }).filter(Boolean);
                        if (letters.length > 1) q.type = "PGK";
                        if (letters.length > 0) q.correct = Array.from(new Set(q.correct.concat(letters))).sort();
                    }
                } else if (low.indexOf("pembahasan:") === 0) {
                    st = "P"; q.explanation = ln.substring(11).trim();
                } else if (/^[a-eA-E][\.\)]\s*/.test(ln)) {
                    st = "O";
                    var lbl = ln.charAt(0).toUpperCase();
                    var oTxt = ln.replace(/^[a-eA-E][\.\)]\s*/, "").trim();
                    if (reB.test(oTxt)) { q.type = "PGK"; oTxt = oTxt.replace(reB, "").trim(); if (q.correct.indexOf(lbl) === -1) q.correct.push(lbl); }
                    else if (reS.test(oTxt)) { q.type = "PGK"; oTxt = oTxt.replace(reS, "").trim(); }
                    q.options.push({ label: lbl, text: oTxt });
                } else {
                    if (st === "O" && q.options.length > 0) {
                        var last = q.options[q.options.length - 1];
                        last.text += " " + ln;
                        if (reB.test(last.text)) { q.type = "PGK"; last.text = last.text.replace(reB, "").trim(); if (q.correct.indexOf(last.label) === -1) q.correct.push(last.label); }
                        else if (reS.test(last.text)) { q.type = "PGK"; last.text = last.text.replace(reS, "").trim(); }
                    } else if (st === "P") {
                        q.explanation += " " + ln;
                    } else if (st === "Q") {
                        q.question = q.question ? (q.question + "<br>" + ln) : ln;
                    }
                }
            });
            if (q.options.length === 0 && q.type === "PG") q.type = "IS";
            if (q.question) out.push(q);
        });
        return out;
    }

    function serializeQuestions(arr) {
        return (arr || []).map(function(q) {
            var lines = ["Soal: " + String(q.question || "").replace(/<br\s*\/?>/gi, "\n")];
            if (q.type === "IS") {
                lines.push("Tipe: IS");
                lines.push("Kunci: " + (Array.isArray(q.correct) ? q.correct.join(" | ") : (q.correct || "")));
            } else if (q.type === "Essay") {
                lines.push("Tipe: Essay");
                lines.push("Kunci: " + (Array.isArray(q.correct) ? q.correct.join(" ") : (q.correct || "")));
            } else if (q.type === "PGK") {
                var corr = Array.isArray(q.correct) ? q.correct : [];
                (q.options || []).forEach(function(o) {
                    lines.push(o.label + ". " + o.text + (corr.indexOf(o.label) !== -1 ? " (benar)" : " (salah)"));
                });
            } else {
                (q.options || []).forEach(function(o) { lines.push(o.label + ". " + o.text); });
                lines.push("Kunci: " + ((Array.isArray(q.correct) && q.correct[0]) ? q.correct[0] : "A"));
            }
            if (q.explanation) lines.push("Pembahasan: " + q.explanation);
            return lines.join("\n");
        }).join("\n---\n");
    }

    function ringkasTopikDariTP(teks) {
        var s = String(teks || "").trim();
        if (!s) return "";
        s = s.replace(/^\d+(?:\.\d+)+\s*[\-–—:\.]?\s*/, "");
        s = s.replace(/\s*\([^)]*\)/g, "");
        s = s.replace(/^(?:peserta\s+didik|siswa|murid)\s+(?:diharapkan\s+)?(?:mampu|dapat)\s+/i, "");
        s = s.replace(KKO_REGEX, "");
        return s.replace(/\s+/g, " ").replace(/^[\s,;:\-\.]+|[\s,;:\-\.]+$/g, "");
    }

    // =========================================================================
    // 2. STRUKTUR PAGES, POHON DRAWER, & PENOMORAN TP (1.1, 1.2, dst.)
    // =========================================================================
    function getPageBullets(slug) {
        var tps = getAllTps();
        var rec = tps[slug];
        if (!rec || !Array.isArray(rec.bullets)) return [];
        return rec.bullets.map(cleanBullet).filter(Boolean);
    }

    function getPageBulletsDraft(slug) {
        var tps = getAllTps();
        var rec = tps[slug];
        if (rec && Array.isArray(rec.bullets) && rec.bullets.length > 0) return rec.bullets.slice();
        return [""];
    }

    function getPageChain(pages, idx) {
        if (idx < 0 || !pages[idx]) return [];
        var chain = [{ idx: idx, page: pages[idx] }];
        var curLvl = Number(pages[idx].level) || 0;
        for (var i = idx - 1; i >= 0; i--) {
            var pLvl = Number(pages[i].level) || 0;
            if (pLvl < curLvl) {
                chain.unshift({ idx: i, page: pages[i] });
                curLvl = pLvl;
            }
            if (curLvl === 0) break;
        }
        return chain;
    }

    function isBabTitle(title) {
        return /^(?:bab|unit|chapter)\s+\d+/i.test(String(title || "").trim());
    }

    function computeBabTpMap(pages, babIdx) {
        var babPage = pages[babIdx];
        if (!babPage) return { babNo: 1, bySlug: {}, allItems: [], subNodes: [] };

        var babLvl = Number(babPage.level) || 0;
        var seq = 1;
        for (var k = babIdx - 1; k >= 0; k--) {
            var lv = Number(pages[k].level) || 0;
            if (lv < babLvl) break;
            if (lv === babLvl) seq++;
        }
        var babNo = extractBabNum(babPage.title, seq);

        var subNodes = [];
        for (var j = babIdx + 1; j < pages.length; j++) {
            var p = pages[j];
            var lvl = Number(p.level) || 0;
            if (lvl <= babLvl) break;
            subNodes.push({ idx: j, page: p, slug: p.slug, title: p.title, level: lvl });
        }

        var bySlug = {};
        var allItems = [];
        var counter = 1;

        subNodes.forEach(function(sn) {
            var sDraft = getPageBulletsDraft(sn.slug);
            var sCodes = [];
            sDraft.forEach(function(txt) {
                var code = babNo + "." + (counter++);
                sCodes.push(code);
                var c = cleanBullet(txt);
                if (c) allItems.push({ kode: code, teks: c, slug: sn.slug, subTitle: sn.title, babTitle: babPage.title });
            });
            bySlug[sn.slug] = { codes: sCodes };
        });
        return { babNo: babNo, bySlug: bySlug, allItems: allItems, subNodes: subNodes };
    }

    function getActivePageContext() {
        if (window.tsRbKatalog && typeof window.tsRbKatalog.ensureStructure === "function") {
            window.tsRbKatalog.ensureStructure();
        }
        var pages = getPages();
        if (pages.length === 0) return null;
        var idx = pages.findIndex(function(p) { return p && p.slug === _activeSlug; });
        if (idx === -1) {
            idx = 0;
            _activeSlug = pages[0].slug;
        }
        var page = pages[idx];
        var chain = getPageChain(pages, idx);
        var rootPage = chain[0] ? chain[0].page : page;
        var babEntry = null;
        for (var ci = chain.length - 1; ci >= 0; ci--) {
            if (isBabTitle(chain[ci].page.title)) {
                babEntry = chain[ci];
                break;
            }
        }
        var hasTp = Boolean(babEntry);
        var lvl = Number(page.level) || 0;

        var kelas = "Umum";
        var mapel = "Umum";
        for (var ki = chain.length - 1; ki >= 0; ki--) {
            if (kelas === "Umum" && chain[ki].page.kelas && chain[ki].page.kelas !== "Umum") {
                kelas = chain[ki].page.kelas;
            }
            if (mapel === "Umum" && chain[ki].page.mapel && chain[ki].page.mapel !== "Umum") {
                mapel = chain[ki].page.mapel;
            }
        }
        var babTitle = babEntry ? babEntry.page.title : page.title;

        var tpList = [];
        var babTpMap = null;
        if (babEntry) {
            babTpMap = computeBabTpMap(pages, babEntry.idx);
            var isInsideSub = lvl > (Number(babEntry.page.level) || 0);
            tpList = isInsideSub
                ? babTpMap.allItems.filter(function(it) { return it.slug === page.slug; })
                : babTpMap.allItems.slice();
        }

        return {
            pages: pages,
            idx: idx,
            page: page,
            chain: chain,
            rootPage: rootPage,
            babEntry: babEntry,
            hasTp: hasTp,
            level: lvl,
            kelas: kelas,
            mapel: mapel,
            babTitle: babTitle,
            babTpMap: babTpMap,
            tpList: tpList,
            prevPage: idx > 0 ? pages[idx - 1] : null,
            nextPage: idx < pages.length - 1 ? pages[idx + 1] : null
        };
    }

    function buildDrawerPageTree(pages) {
        var roots = [];
        var stack = [];
        pages.forEach(function(p, idx) {
            if (!p) return;
            var node = {
                idx: idx,
                title: p.title,
                slug: p.slug,
                level: Number(p.level) || 0,
                hidden: Boolean(p.hidden),
                children: []
            };
            while (stack.length > 0 && stack[stack.length - 1].level >= node.level) {
                stack.pop();
            }
            if (stack.length === 0) roots.push(node);
            else stack[stack.length - 1].children.push(node);
            stack.push(node);
        });
        return roots;
    }

    function branchContainsSlug(node, slug) {
        if (!node) return false;
        if (node.slug === slug) return true;
        return (node.children || []).some(function(c) { return branchContainsSlug(c, slug); });
    }

    function countBankSoalForTp(kelas, mapel, bab, topik) {
        var bank = window.tsDB.get("bankSoal") || {};
        var st = { LOTS: 0, MOTS: 0, HOTS: 0, total: 0, keys: { LOTS: null, MOTS: null, HOTS: null } };
        var kL = String(kelas || "").toLowerCase();
        var mL = String(mapel || "").toLowerCase();
        var bL = String(bab || "").toLowerCase();
        var tL = String(topik || "").toLowerCase();
        if (!bL || !tL) return st;

        Object.keys(bank).forEach(function(k) {
            var it = bank[k];
            if (!it) return;
            if (String(it.kelas || "").toLowerCase() !== kL) return;
            if (String(it.mapel || "").toLowerCase() !== mL) return;
            if (String(it.bab || "").toLowerCase() !== bL) return;
            if (String(it.topik || "Umum").toLowerCase() !== tL) return;
            var lv = LEVEL_OPTIONS.indexOf(it.kesulitan) !== -1 ? it.kesulitan : "LOTS";
            var cnt = Array.isArray(it.soal) ? it.soal.length : 0;
            st[lv] += cnt;
            st.total += cnt;
            if (!st.keys[lv]) st.keys[lv] = k;
        });
        return st;
    }

    // =========================================================================
    // 3. KALKULASI SKALA A4 LANDSCAPE (1123x794px) & CSS RUANG BELAJAR PENUH
    // =========================================================================
    function computeA4Scale() {
        var vw = document.documentElement.clientWidth || window.innerWidth || 1280;
        if (vw <= 780) {
            document.documentElement.style.setProperty("--rb-a4-scale", "1");
            document.documentElement.style.setProperty("--rb-a4-visual-w", "100%");
            return;
        }
        var targetW = Math.min(1123, Math.round(vw * 0.84));
        var sc = (targetW / 1123) * _canvasZoom;
        document.documentElement.style.setProperty("--rb-a4-scale", sc.toFixed(4));
        document.documentElement.style.setProperty("--rb-a4-visual-w", Math.round(1123 * sc) + "px");
    }

    function injectStyles() {
        if (document.getElementById("ts-ruang-belajar-css")) return;
        var st = document.createElement("style");
        st.id = "ts-ruang-belajar-css";
        st.textContent =
            ":root { --rb-a4-scale: 1; --rb-a4-visual-w: 940px; }" +

            /* 1. MODE RUANGAN TERPISAH PENUH (SEMBUNYIKAN SIDEBAR & TOPBAR PORTAL) */
            "body.rb-fullscreen-workspace .portal-sidebar," +
            "body.rb-fullscreen-workspace .portal-topbar," +
            "body.rb-fullscreen-workspace .portal-bottom-nav," +
            "body.rb-fullscreen-workspace .portal-emergency-banner { display:none !important; }" +
            "body.rb-fullscreen-workspace .portal-workspace { width:100% !important; min-height:100vh !important; }" +
            "body.rb-fullscreen-workspace .portal-main { padding:0 !important; margin:0 !important; }" +

            /* 2. HEADER ATAS KHUSUS RUANG BELAJAR (ALA MARDIKAWAN ROOM) */
            ".rb-room-root { min-height:100vh; display:flex; flex-direction:column; background:#DCE4EE; transition:background 0.2s; }" +
            ".rb-room-root.is-dark { background:#0F172A; }" +
            ".rb-room-header { position:sticky; top:0; z-index:420; height:54px; background:#072531; color:#ffffff; padding:0 16px; display:flex; align-items:center; justify-content:space-between; gap:10px; box-shadow:0 3px 12px rgba(0,0,0,0.22); }" +
            ".rb-rh-left { display:flex; align-items:center; gap:10px; min-width:0; }" +
            ".rb-rh-burger { width:36px; height:36px; border-radius:9px; border:1px solid rgba(255,255,255,0.22); background:rgba(255,255,255,0.08); color:#ffffff; font-size:18px; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; flex-shrink:0; transition:0.15s; }" +
            ".rb-rh-burger:hover { background:var(--ts-orange); border-color:var(--ts-orange); }" +
            ".rb-rh-brand { display:flex; align-items:center; gap:9px; min-width:0; cursor:pointer; }" +
            ".rb-rh-brand img { width:32px; height:32px; border-radius:8px; background:#FFFBF6; object-fit:cover; }" +
            ".rb-rh-brand-title { font-family:var(--ts-font-display); font-size:15.5px; font-weight:700; color:#ffffff; white-space:nowrap; }" +
            ".rb-rh-brand-sub { font-size:10.5px; color:#94D2BD; font-weight:600; }" +
            ".rb-rh-right { display:flex; align-items:center; gap:8px; flex-shrink:0; }" +
            ".rb-rh-user { font-size:11.5px; font-weight:700; background:rgba(255,255,255,0.12); border:1px solid rgba(255,255,255,0.2); padding:5px 11px; border-radius:999px; color:#FBC02D; }" +
            ".rb-rh-exit { border:none; background:#EA5B4F; color:#ffffff; border-radius:999px; padding:6px 13px; font-family:var(--ts-font-body); font-size:12px; font-weight:800; cursor:pointer; transition:0.15s; }" +
            ".rb-rh-exit:hover { background:#D4473B; }" +

            /* 3. BAR AKSI ADMIN (TERPISAH & RINGKAS, TIDAK MENUMPUK MENU NAVIGASI) */
            ".rb-admin-bar { position:sticky; top:54px; z-index:410; background:#F8FAFC; border-bottom:1px solid #CBD5E1; padding:6px 16px; display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap; }" +
            ".rb-admin-bar-group { display:flex; align-items:center; gap:6px; flex-wrap:wrap; }" +
            ".rb-adm-chip { border:1px solid #CBD5E1; background:#ffffff; color:#1E293B; border-radius:999px; padding:5px 12px; font-family:var(--ts-font-body); font-size:11.5px; font-weight:700; cursor:pointer; display:inline-flex; align-items:center; gap:5px; transition:0.14s; }" +
            ".rb-adm-chip:hover { border-color:var(--ts-orange); background:#FFF9F2; color:var(--ts-brown); }" +
            ".rb-adm-chip.is-primary { background:#072531; border-color:#072531; color:#ffffff; }" +
            ".rb-adm-chip.is-primary:hover { background:#0E3F52; }" +

            /* 4. PANEL KIRI KHUSUS RUANG BELAJAR (DRAWER GELAP ALA MARDIKAWAN) */
            "#rb-drawer-backdrop { display:none; position:fixed; inset:0; z-index:9600; background:rgba(2,6,23,0.58); backdrop-filter:blur(2px); }" +
            "#rb-drawer-backdrop.open { display:block; }" +
            "#rb-left-drawer { position:fixed; top:0; left:0; bottom:0; width:292px; max-width:86vw; z-index:9650; background:#090B0E; color:#E2E8F0; display:flex; flex-direction:column; border-right:1px solid rgba(255,255,255,0.1); box-shadow:14px 0 40px rgba(0,0,0,0.55); transform:translateX(-106%); transition:transform 0.24s cubic-bezier(0.22,1,0.36,1); }" +
            "#rb-left-drawer.open { transform:translateX(0); }" +
            ".rb-drw-head { padding:14px 14px 12px; border-bottom:1px solid rgba(255,255,255,0.1); display:flex; align-items:center; justify-content:space-between; gap:8px; }" +
            ".rb-drw-close { width:30px; height:30px; border-radius:50%; border:1px solid rgba(255,255,255,0.22); background:rgba(255,255,255,0.06); color:#E2E8F0; font-size:14px; font-weight:800; cursor:pointer; }" +
            ".rb-drw-close:hover { background:#EA5B4F; border-color:#EA5B4F; color:#ffffff; }" +
            ".rb-drw-scroll { flex:1; overflow-y:auto; padding:12px 12px 28px; display:flex; flex-direction:column; gap:12px; }" +
            ".rb-drw-sec-lbl { font-size:10px; font-weight:800; letter-spacing:1px; color:#94A3B8; text-transform:uppercase; padding:4px 8px 2px; }" +
            ".rb-drw-navbtn { width:100%; border:none; background:transparent; color:#E2E8F0; padding:9px 11px; border-radius:10px; font-family:var(--ts-font-body); font-size:12.5px; font-weight:700; text-align:left; cursor:pointer; display:flex; align-items:center; gap:9px; transition:0.14s; }" +
            ".rb-drw-navbtn:hover { background:rgba(255,255,255,0.09); color:#ffffff; }" +
            ".rb-drw-navbtn.active { background:linear-gradient(90deg, #F58A1F, #FBC02D); color:#1A120C; font-weight:800; box-shadow:0 4px 14px rgba(245,138,31,0.38); }" +
            ".rb-drw-search { width:100%; padding:8px 12px; border-radius:999px; border:1px solid rgba(255,255,255,0.18); background:#141921; color:#F8FAFC; font-family:var(--ts-font-body); font-size:12px; outline:none; }" +
            ".rb-drw-search:focus { border-color:#F58A1F; }" +
            ".rb-drw-tree { display:flex; flex-direction:column; gap:3px; }" +
            ".rb-drw-row { display:flex; align-items:center; gap:4px; width:100%; }" +
            ".rb-drw-page-btn { flex:1; min-width:0; border:none; background:transparent; color:#CBD5E1; padding:8px 10px; border-radius:9px; font-family:var(--ts-font-body); font-size:12.5px; font-weight:600; text-align:left; cursor:pointer; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; transition:0.14s; }" +
            ".rb-drw-page-btn:hover { background:rgba(255,255,255,0.08); color:#ffffff; }" +
            ".rb-drw-page-btn.active { background:linear-gradient(90deg, #F58A1F, #FBC02D); color:#1A120C; font-weight:800; box-shadow:0 4px 14px rgba(245,138,31,0.35); }" +
            ".rb-drw-exp { width:26px; height:26px; flex-shrink:0; border-radius:7px; border:1px solid rgba(255,255,255,0.14); background:rgba(255,255,255,0.05); color:#94A3B8; font-size:11px; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; }" +
            ".rb-drw-exp:hover { background:rgba(255,255,255,0.16); color:#ffffff; }" +
            ".rb-drw-children { margin-left:12px; padding-left:8px; border-left:1px solid rgba(255,255,255,0.12); display:flex; flex-direction:column; gap:2px; margin-top:2px; }" +

            /* 5. AREA KANVAS UTAMA (MENENGAHKAN LEMBAR A4 LANDSCAPE) */
            ".rb-workspace-body { flex:1; padding:16px 16px 76px; display:flex; flex-direction:column; align-items:center; }" +
            ".rb-aligned-box { width:var(--rb-a4-visual-w, 940px); max-width:100%; margin:0 auto; }" +
            ".rb-sub-header { display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap; background:#ffffff; border:1px solid #CBD5E1; border-radius:12px; padding:8px 14px; margin-bottom:14px; box-shadow:0 2px 8px rgba(15,23,42,0.06); }" +
            ".rb-room-root.is-dark .rb-sub-header { background:#1E293B; border-color:#334155; color:#F1F5F9; }" +

            /* 6. KARTU TP TERSINKRONISASI */
            ".rb-tp-card { background:#ffffff; border:1.5px solid #CBD5E1; border-radius:12px; overflow:hidden; margin-bottom:16px; box-shadow:0 4px 14px rgba(15,23,42,0.08); }" +
            ".rb-tp-head { background:linear-gradient(135deg, #072531, #0E4D64); color:#ffffff; padding:9px 14px; display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; }" +
            ".rb-tp-body { padding:12px 14px; display:flex; flex-direction:column; gap:8px; background:#F8FAFC; }" +
            ".rb-tp-sub-box { background:#ffffff; border:1px solid #E2E8F0; border-radius:9px; padding:9px 11px; display:flex; flex-direction:column; gap:6px; }" +
            ".rb-tp-row { display:flex; align-items:center; gap:7px; }" +
            ".rb-tp-code { min-width:38px; padding:3px 7px; border-radius:6px; background:#E0F2FE; border:1px solid #7DD3FC; color:#0369A1; font-family:monospace; font-size:11.5px; font-weight:800; text-align:center; cursor:copy; flex-shrink:0; }" +
            ".rb-tp-code:hover { background:#0284C7; color:#ffffff; border-color:#0284C7; }" +
            ".rb-tp-inp { flex:1; min-width:0; padding:6px 10px; border:1.5px solid #CBD5E1; border-radius:7px; font-family:var(--ts-font-body); font-size:12.5px; font-weight:600; color:#0F172A; outline:none; }" +
            ".rb-tp-inp:focus { border-color:#0284C7; }" +
            ".rb-tp-prompt-btn { border:1px solid #BAE6FD; background:#F0F9FF; color:#0369A1; border-radius:6px; padding:4px 9px; font-family:var(--ts-font-body); font-size:11px; font-weight:800; cursor:pointer; flex-shrink:0; white-space:nowrap; display:inline-flex; align-items:center; gap:4px; transition:0.15s; }" +
            ".rb-tp-prompt-btn:hover { background:#0284C7; border-color:#0284C7; color:#FFFFFF; }" +
            ".rb-tp-prompt-btn.copied { background:#10B981; border-color:#10B981; color:#FFFFFF; }" +
            ".rb-tp-soal-btn { border:1px solid #C4B5FD; background:#F5F3FF; color:#6D28D9; border-radius:6px; padding:4px 8px; font-size:11px; font-weight:800; cursor:pointer; flex-shrink:0; white-space:nowrap; }" +
            ".rb-tp-soal-btn:hover { background:#7C3AED; color:#ffffff; }" +
            ".rb-tp-soal-btn.has-soal { background:#DCFCE7; border-color:#86EFAC; color:#15803D; }" +
            ".rb-tp-del-btn { border:none; background:#FEE2E2; color:#DC2626; border-radius:6px; width:25px; height:25px; font-weight:800; cursor:pointer; flex-shrink:0; }" +

            /* 7. MANAJER PAGES, BUAT PAGES MASSAL, & DAFTAR ISI */
            ".rb-page-item { display:flex; align-items:center; justify-content:space-between; gap:8px; padding:8px 10px; border-radius:10px; border:1.5px solid var(--ts-border); background:#ffffff; margin-bottom:6px; }" +
            ".rb-page-item.lvl-0 { background:#FFF9F2; border-left:4px solid var(--ts-brown); }" +
            ".rb-page-item.lvl-1 { background:#FFFDF9; border-left:4px solid var(--ts-orange); }" +
            ".rb-page-item.lvl-2 { background:#ffffff; border-left:4px solid var(--ts-teal); }" +
            ".rb-page-item.lvl-deep { background:#F8FAFC; border-left:4px solid var(--ts-blue); }" +
            ".rb-bulk-top { display:grid; grid-template-columns:1.25fr 1fr; gap:12px; align-items:center; background:#F8FAFC; border:1px solid #CBD5E1; border-radius:12px; padding:12px 14px; margin-bottom:14px; }" +
            ".rb-bulk-grid { display:grid; grid-template-columns:1fr 1fr; gap:14px; }" +
            ".rb-bulk-col { display:flex; flex-direction:column; gap:6px; min-width:0; }" +
            ".rb-bulk-ta { width:100%; height:290px; padding:12px; border:1.5px solid #CBD5E1; border-radius:12px; font-family:'Courier New',monospace; font-size:12.5px; line-height:1.55; color:#0F172A; background:#FFFFFF; resize:vertical; outline:none; }" +
            ".rb-bulk-ta:focus { border-color:#0F766E; box-shadow:0 0 0 3px rgba(15,118,110,0.14); }" +
            ".rb-bulk-preview { height:290px; overflow-y:auto; padding:10px 12px; border:1.5px solid #CBD5E1; border-radius:12px; background:#FFFFFF; display:flex; flex-direction:column; gap:5px; }" +
            ".rb-bulk-prev-row { display:flex; align-items:center; gap:7px; padding:5px 8px; border-radius:8px; background:#F8FAFC; border:1px solid #E2E8F0; font-size:12px; font-weight:700; color:#0F172A; }" +
            ".rb-bulk-lv-pill { font-size:10px; font-weight:800; padding:1px 7px; border-radius:999px; background:#CCFBF1; color:#0F766E; flex-shrink:0; }" +
            "@media (max-width: 720px) { .rb-bulk-top, .rb-bulk-grid { grid-template-columns:1fr; } .rb-bulk-ta, .rb-bulk-preview { height:210px; } }" +
            ".rb-page-title-inp { width:100%; border:none; background:transparent; font-family:var(--ts-font-body); font-size:13px; font-weight:700; color:var(--ts-brown-dark); outline:none; padding:2px 4px; border-radius:5px; }" +
            ".rb-page-title-inp:focus { background:#ffffff; box-shadow:0 0 0 2px rgba(245,138,31,0.28); }" +
            ".rb-toc-item { display:flex; align-items:center; justify-content:space-between; gap:8px; padding:7px 11px; border-radius:9px; cursor:pointer; transition:0.14s; border-left:3px solid transparent; }" +
            ".rb-toc-item:hover { background:#FFF4E5; color:var(--ts-orange); }" +
            ".rb-toc-item.lvl-0 { background:var(--ts-cream); border-left-color:var(--ts-brown); font-weight:800; font-size:14.5px; color:var(--ts-brown-dark); margin-top:10px; }" +
            ".rb-toc-item.lvl-1 { font-weight:700; font-size:13.5px; color:var(--ts-brown); }" +

            /* 8. TOMBOL MELAYANG KIRI BAWAH (PREVIEW) & KANAN BAWAH (ZOOM/SCROLL) */
            ".rb-float-preview-btn { position:fixed; left:14px; bottom:46px; z-index:880; border:none; border-radius:999px; padding:9px 16px; background:#F58A1F; color:#ffffff; font-family:var(--ts-font-body); font-size:12px; font-weight:800; cursor:pointer; box-shadow:0 6px 18px rgba(245,138,31,0.42); transition:0.15s; }" +
            ".rb-float-preview-btn:hover { transform:translateY(-2px); background:#DC7410; }" +
            ".rb-float-preview-btn.is-back { background:#1D9A78; box-shadow:0 6px 18px rgba(29,154,120,0.42); }" +
            ".rb-float-right-rail { position:fixed; right:14px; bottom:46px; z-index:880; display:flex; flex-direction:column; gap:7px; }" +
            ".rb-rail-btn { width:36px; height:36px; border-radius:50%; border:1.5px solid rgba(255,255,255,0.28); background:#072531; color:#ffffff; font-size:14px; font-weight:800; cursor:pointer; display:flex; align-items:center; justify-content:center; box-shadow:0 4px 12px rgba(0,0,0,0.28); transition:0.14s; }" +
            ".rb-rail-btn:hover { background:var(--ts-orange); border-color:var(--ts-orange); transform:scale(1.06); }" +

            /* 9. BREADCRUMB BAR PENUH DI BAWAH LAYAR */
            "#rb-bottom-bar { display:none; position:fixed; left:0; right:0; bottom:0; height:34px; z-index:950; background:#07131A; color:#E2E8F0; border-top:1px solid rgba(255,255,255,0.14); padding:0 14px; align-items:center; justify-content:space-between; gap:10px; font-size:12px; }" +
            "#rb-bc-trail { display:flex; align-items:center; gap:2px; overflow-x:auto; white-space:nowrap; scrollbar-width:none; flex:1; min-width:0; }" +
            "#rb-bc-trail::-webkit-scrollbar { display:none; }" +
            ".rb-bc-btn { border:none; background:transparent; color:#CBD5E1; font-family:var(--ts-font-body); font-size:11.5px; font-weight:600; padding:3px 7px; border-radius:6px; cursor:pointer; white-space:nowrap; }" +
            ".rb-bc-btn:hover { background:rgba(255,255,255,0.14); color:#ffffff; }" +
            ".rb-bc-btn.is-cur { background:rgba(245,138,31,0.26); color:#FBC02D; font-weight:800; cursor:default; }" +
            ".rb-bc-sep { border:none; background:transparent; color:#94A3B8; font-size:13px; font-weight:800; padding:2px 4px; border-radius:5px; cursor:pointer; }" +
            ".rb-bc-sep:hover { background:rgba(255,255,255,0.16); color:#ffffff; }" +
            "#rb-sync-status { font-size:11px; font-weight:700; color:#86EFAC; white-space:nowrap; flex-shrink:0; }" +
            "#rb-bc-popover { display:none; position:fixed; z-index:9800; min-width:210px; max-width:300px; max-height:260px; overflow-y:auto; background:#0F172A; color:#F8FAFC; border:1.5px solid var(--ts-orange); border-radius:11px; padding:5px; box-shadow:0 12px 28px rgba(0,0,0,0.45); flex-direction:column; gap:2px; }" +
            ".rb-bc-pop-item { width:100%; border:none; background:transparent; color:#E2E8F0; text-align:left; padding:7px 10px; border-radius:7px; font-family:var(--ts-font-body); font-size:12px; font-weight:600; cursor:pointer; display:flex; align-items:center; justify-content:space-between; gap:8px; }" +
            ".rb-bc-pop-item:hover { background:rgba(245,138,31,0.25); color:#ffffff; }" +
            ".rb-bc-pop-item.is-active { background:var(--ts-orange); color:#ffffff; font-weight:800; }" +

            "@media (max-width: 780px) { .rb-rh-user { display:none; } .rb-workspace-body { padding:10px 8px 80px; } .rb-float-right-rail { right:8px; bottom:44px; } .rb-float-preview-btn { left:8px; bottom:44px; padding:7px 12px; font-size:11px; } }";
        document.head.appendChild(st);
    }

    // =========================================================================
    // 4. PANEL KIRI KHUSUS (LEFT DRAWER) & PENCARIAN HALAMAN / KODE TP
    // =========================================================================
    function buildDrawerSearchResultsHtml(qRaw) {
        var q = String(qRaw || "").trim().toLowerCase();
        if (!q) return "";
        var pages = getPages();
        var hits = [];

        pages.forEach(function(p, idx) {
            if (_isPreviewMode && p.hidden) return;
            var chain = getPageChain(pages, idx);
            var pathStr = chain.slice(0, -1).map(function(c) { return c.page.title; }).join(" › ");
            if ((p.title + " " + pathStr).toLowerCase().indexOf(q) !== -1) {
                hits.push({ title: p.title, path: pathStr, slug: p.slug, tag: "" });
            }
            if ((Number(p.level) || 0) === 1) {
                var map = computeBabTpMap(pages, idx);
                map.allItems.forEach(function(tp) {
                    if ((tp.kode + " " + tp.teks).toLowerCase().indexOf(q) !== -1) {
                        hits.push({ title: tp.kode + " — " + tp.teks, path: p.title + " › " + tp.subTitle, slug: tp.slug, tag: "TP" });
                    }
                });
            }
        });

        if (hits.length === 0) {
            return '<div style="padding:10px; font-size:11.5px; color:#94A3B8; text-align:center;">Tidak ditemukan halaman atau kode TP.</div>';
        }

        return '<div style="display:flex; flex-direction:column; gap:4px; margin-top:6px;">' +
            hits.slice(0, 20).map(function(h) {
                return '<button type="button" class="rb-drw-page-btn" style="background:rgba(255,255,255,0.06); white-space:normal; line-height:1.35;" onclick="window.tsRuangBelajar.openPageBySlug(\'' + escJs(h.slug) + '\')">' +
                    '<div style="font-weight:700; color:#F8FAFC;">' + (h.tag ? '<span style="color:#FBC02D; margin-right:4px;">[' + h.tag + ']</span>' : '') + esc(h.title) + '</div>' +
                    (h.path ? '<div style="font-size:10px; color:#94A3B8;">' + esc(h.path) + '</div>' : '') +
                '</button>';
            }).join("") +
        '</div>';
    }

    function renderDrawerTreeNodes(nodes) {
        return nodes.map(function(n) {
            if (_isPreviewMode && n.hidden) return "";
            var visKids = (n.children || []).filter(function(c) { return !_isPreviewMode || !c.hidden; });
            var hasKids = visKids.length > 0;
            var isAct = (_viewMode === "page" && n.slug === _activeSlug);
            var isExp = hasKids && (_expandedDrawerSlugs[n.slug] || branchContainsSlug(n, _activeSlug));

            return '<div>' +
                '<div class="rb-drw-row">' +
                    '<button type="button" class="rb-drw-page-btn' + (isAct ? ' active' : '') + '" onclick="window.tsRuangBelajar.openPageBySlug(\'' + escJs(n.slug) + '\')" title="' + esc(n.title) + '">' +
                        (n.hidden ? '🔒 ' : '') + esc(n.title) +
                    '</button>' +
                    (hasKids ? '<button type="button" class="rb-drw-exp" onclick="window.tsRuangBelajar.toggleDrawerNode(event,\'' + escJs(n.slug) + '\')">' + (isExp ? '▾' : '▸') + '</button>' : '') +
                '</div>' +
                (hasKids && isExp ? '<div class="rb-drw-children">' + renderDrawerTreeNodes(visKids) + '</div>' : '') +
            '</div>';
        }).join("");
    }

    function ensureDrawerDom() {
        var bd = document.getElementById("rb-drawer-backdrop");
        if (!bd) {
            bd = document.createElement("div");
            bd.id = "rb-drawer-backdrop";
            bd.onclick = function() { window.tsRuangBelajar.toggleDrawer(false); };
            document.body.appendChild(bd);
        }
        var drw = document.getElementById("rb-left-drawer");
        if (!drw) {
            drw = document.createElement("aside");
            drw.id = "rb-left-drawer";
            document.body.appendChild(drw);
        }
        return { bd: bd, drw: drw };
    }

    function renderLeftDrawer() {
        var pack = ensureDrawerDom();
        var oldScrollEl = pack.drw.querySelector(".rb-drw-scroll");
        var prevScrollTop = oldScrollEl ? oldScrollEl.scrollTop : 0;
        var pages = getPages();
        var tree = buildDrawerPageTree(pages);

        pack.drw.innerHTML =
            '<div class="rb-drw-head">' +
                '<div style="display:flex; align-items:center; gap:9px;">' +
                    '<img src="./icon-192.png" alt="Logo" style="width:34px; height:34px; border-radius:9px; background:#FFFBF6; object-fit:cover;">' +
                    '<div><div style="font-family:var(--ts-font-display); font-size:15px; font-weight:700; color:#ffffff;">Trika Sentia</div><div style="font-size:10.5px; color:#94A3B8;">Daftar Ruang Belajar</div></div>' +
                '</div>' +
                '<button type="button" class="rb-drw-close" onclick="window.tsRuangBelajar.toggleDrawer(false)">✕</button>' +
            '</div>' +
            '<div class="rb-drw-scroll">' +
                '<div>' +
                    '<div class="rb-drw-sec-lbl">EVALUASI &amp; BANK SOAL</div>' +
                    '<button type="button" class="rb-drw-navbtn' + (_viewMode === "bank-soal" ? " active" : "") + '" onclick="window.tsRuangBelajar.setViewMode(\'bank-soal\')"><span>📝</span><span>Bank Soal</span></button>' +
                    '<button type="button" class="rb-drw-navbtn' + (_viewMode === "pre-post" ? " active" : "") + '" onclick="window.tsRuangBelajar.setViewMode(\'pre-post\')"><span>🎯</span><span>Pre-Test &amp; Post-Test</span></button>' +
                '</div>' +
                '<div style="height:1px; background:rgba(255,255,255,0.1);"></div>' +
                '<div>' +
                    '<div class="rb-drw-sec-lbl">RUANG MATERI</div>' +
                    '<button type="button" class="rb-drw-navbtn" style="background:rgba(245,138,31,0.18); color:#FDE047; margin-top:4px;" onclick="window.tsRuangBelajar.toggleDrawer(false); window.tsRbKatalog && window.tsRbKatalog.openOverlay(false);"><span>🧭</span><span>Katalog Kartu Visual</span></button>' +
                    '<div style="margin:6px 0 8px;">' +
                        '<input type="search" id="rb-drw-search-inp" class="rb-drw-search" placeholder="🔍 Cari halaman / sub-bab / TP..." value="' + esc(_drawerSearch) + '" oninput="window.tsRuangBelajar.onDrawerSearch(this.value)">' +
                        '<div id="rb-drw-search-hits">' + buildDrawerSearchResultsHtml(_drawerSearch) + '</div>' +
                    '</div>' +
                    '<button type="button" class="rb-drw-navbtn' + (_viewMode === "daftar-isi" ? " active" : "") + '" onclick="window.tsRuangBelajar.setViewMode(\'daftar-isi\')"><span>📑</span><span>Daftar Isi</span></button>' +
                    '<button type="button" class="rb-drw-navbtn' + (_viewMode === "daftar-tp" ? " active" : "") + '" onclick="window.tsRuangBelajar.setViewMode(\'daftar-tp\')"><span>🎯</span><span>Daftar TP</span></button>' +
                    '<div class="rb-drw-tree" style="margin-top:8px;">' + renderDrawerTreeNodes(tree) + '</div>' +
                '</div>' +
                '<div style="margin-top:auto; padding-top:12px; border-top:1px solid rgba(255,255,255,0.1); display:flex; flex-direction:column; gap:6px;">' +
                    (!_isPreviewMode ? '<button type="button" class="ts-btn ts-btn-gold ts-btn-sm ts-w-full" onclick="window.tsRuangBelajar.toggleDrawer(false); window.tsRuangBelajar.openPagesManagerModal()">⚙️ Kelola Pages</button>' : '') +
                    '<button type="button" class="ts-btn ts-btn-danger ts-btn-sm ts-w-full" onclick="window.tsRuangBelajar.exitToPortal()">← Kembali ke Portal Tim</button>' +
                '</div>' +
            '</div>';

        var newScrollEl = pack.drw.querySelector(".rb-drw-scroll");
        if (newScrollEl && prevScrollTop > 0) {
            newScrollEl.scrollTop = prevScrollTop;
        }

        pack.drw.classList.toggle("open", _drawerOpen);
        pack.bd.classList.toggle("open", _drawerOpen);
    }

    // =========================================================================
    // 5. BREADCRUMB INTERAKTIF DI KIRI BAWAH
    // =========================================================================
    function ensureBottomBar() {
        var bar = document.getElementById("rb-bottom-bar");
        if (!bar) {
            bar = document.createElement("div");
            bar.id = "rb-bottom-bar";
            bar.innerHTML = '<div id="rb-bc-trail"></div><div id="rb-sync-status">☁️ Cloud Sync: Ready</div>';
            document.body.appendChild(bar);
        }
        return bar;
    }

    function closeBcPopover() {
        var pop = document.getElementById("rb-bc-popover");
        if (pop) pop.style.display = "none";
        _activeBcPopParentIdx = null;
    }

    function getDirectChildrenForBc(pages, parentIdx) {
        var parentLvl = (parentIdx >= 0 && pages[parentIdx]) ? (Number(pages[parentIdx].level) || 0) : -1;
        var targetLvl = parentLvl + 1;
        var res = [];
        if (parentIdx < 0) {
            pages.forEach(function(p, idx) {
                if ((Number(p.level) || 0) !== 0) return;
                if (_isPreviewMode && p.hidden) return;
                res.push({ idx: idx, page: p });
            });
            return res;
        }
        for (var i = parentIdx + 1; i < pages.length; i++) {
            var p = pages[i];
            var lv = Number(p.level) || 0;
            if (lv <= parentLvl) break;
            if (lv === targetLvl) {
                if (_isPreviewMode && p.hidden) continue;
                res.push({ idx: i, page: p });
            }
        }
        return res;
    }

    function updateBottomBreadcrumb() {
        var bar = ensureBottomBar();
        var trail = document.getElementById("rb-bc-trail");
        if (!trail) return;
        bar.style.display = "flex";
        closeBcPopover();

        var viewLabels = { "daftar-isi": "📑 Daftar Isi", "daftar-tp": "🎯 Daftar TP", "bank-soal": "📝 Bank Soal", "pre-post": "🎯 Pre-Test & Post-Test" };
        if (viewLabels[_viewMode]) {
            trail.innerHTML =
                '<button type="button" class="rb-bc-btn" onclick="window.tsRuangBelajar.openPageBySlug(\'\')">🏠 Ruang Belajar</button>' +
                '<span class="rb-bc-sep" style="cursor:default;">›</span>' +
                '<button type="button" class="rb-bc-btn is-cur">' + viewLabels[_viewMode] + '</button>';
            return;
        }

        var ctx = getActivePageContext();
        if (!ctx || ctx.chain.length === 0) {
            trail.innerHTML = '<button type="button" class="rb-bc-btn is-cur">🏠 Ruang Belajar</button>';
            return;
        }

        var html =
            '<button type="button" class="rb-bc-btn" title="Daftar Isi" onclick="window.tsRuangBelajar.setViewMode(\'daftar-isi\')">🏠</button>' +
            '<button type="button" class="rb-bc-sep" title="Pilih Halaman Utama" onclick="window.tsRuangBelajar.openBcPopover(event, -1, this)">›</button>';

        ctx.chain.forEach(function(item, pos) {
            var isLast = (pos === ctx.chain.length - 1);
            var p = item.page;
            if (isLast) {
                html += '<button type="button" class="rb-bc-btn is-cur">' + esc(p.title) + '</button>';
                var kids = getDirectChildrenForBc(ctx.pages, item.idx);
                if (kids.length > 0) {
                    html += '<button type="button" class="rb-bc-sep" title="Pilih Sub-Halaman" onclick="window.tsRuangBelajar.openBcPopover(event, ' + item.idx + ', this)">▾</button>';
                }
            } else {
                html += '<button type="button" class="rb-bc-btn" onclick="window.tsRuangBelajar.openPageBySlug(\'' + escJs(p.slug) + '\')">' + esc(p.title) + '</button>';
                html += '<button type="button" class="rb-bc-sep" title="Pilih Sub-Halaman" onclick="window.tsRuangBelajar.openBcPopover(event, ' + item.idx + ', this)">›</button>';
            }
        });

        trail.innerHTML = html;
        trail.scrollLeft = trail.scrollWidth;
    }

    if (!window._rbGlobalEventsBound) {
        window._rbGlobalEventsBound = true;
        document.addEventListener("pointerdown", function(e) {
            if (!e.target.closest("#rb-bc-popover") && !e.target.closest(".rb-bc-sep")) {
                closeBcPopover();
            }
        }, true);
        window.addEventListener("resize", function() {
            if (document.body.classList.contains("rb-fullscreen-workspace")) computeA4Scale();
        });
    }

    // =========================================================================
    // 6. KARTU TP TERSINKRONISASI, DAFTAR ISI, & DAFTAR TP
    // =========================================================================
    function buildTpBulletRowsHtml(slug, codesArr, kelas, mapel, babTitle, isPreview) {
        if (isPreview) {
            var saved = getPageBullets(slug);
            if (saved.length === 0) return '<div class="ts-text-muted" style="font-size:12px;">Belum ada TP pada halaman ini.</div>';
            return saved.map(function(txt, i) {
                var cd = (codesArr && codesArr[i]) ? codesArr[i] : String(i + 1);
                return '<div class="rb-tp-row">' +
                    '<span class="rb-tp-code" title="Klik salin kode" onclick="window.tsRuangBelajar.copyTpCode(\'' + escJs(cd) + '\')">' + esc(cd) + '</span>' +
                    '<span style="font-size:13px; color:#1E293B; font-weight:600;">' + esc(txt) + '</span>' +
                '</div>';
            }).join("");
        }

        var draft = getPageBulletsDraft(slug);
        var rows = draft.map(function(txt, i) {
            var cd = (codesArr && codesArr[i]) ? codesArr[i] : String(i + 1);
            var topik = ringkasTopikDariTP(txt);
            var stok = (topik && babTitle) ? countBankSoalForTp(kelas, mapel, babTitle, topik) : { total: 0 };
            return '<div class="rb-tp-row">' +
                '<span class="rb-tp-code" title="Klik salin kode ' + esc(cd) + '" onclick="window.tsRuangBelajar.copyTpCode(\'' + escJs(cd) + '\')">' + esc(cd) + '</span>' +
                '<input type="text" class="rb-tp-inp" data-tp-slug="' + esc(slug) + '" data-tp-idx="' + i + '" value="' + esc(txt) + '" placeholder="Tulis poin TP (tekan Enter untuk tambah poin)..." ' +
                    'oninput="window.tsRuangBelajar.onEditTpBullet(\'' + escJs(slug) + '\',' + i + ',this.value)" ' +
                    'onkeydown="window.tsRuangBelajar.onKeyTpBullet(event,\'' + escJs(slug) + '\',' + i + ')">' +
                '<button type="button" class="rb-tp-prompt-btn" title="Salin Prompt Materi AI untuk TP ini (dengan konteks 1 Bab penuh)" onclick="window.tsRuangBelajar.copyTpAiPrompt(\'' + escJs(slug) + '\',' + i + ',\'' + escJs(cd) + '\',this)">📋 Salin Prompt</button>' +
                '<button type="button" class="rb-tp-soal-btn' + (stok.total > 0 ? ' has-soal' : '') + '" title="Input / Edit Soal Bank Soal untuk TP ini" onclick="window.tsRuangBelajar.openInputSoalForTp(\'' + escJs(slug) + '\',' + i + ',\'' + escJs(cd) + '\')">📝' + (stok.total > 0 ? ' ' + stok.total : '') + '</button>' +
                '<button type="button" class="rb-tp-del-btn" title="Hapus poin TP" onclick="window.tsRuangBelajar.deleteTpBullet(\'' + escJs(slug) + '\',' + i + ')">✕</button>' +
            '</div>';
        }).join("");

        return rows + '<div style="padding-left:45px; margin-top:2px;"><button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsRuangBelajar.addTpBullet(\'' + escJs(slug) + '\')">+ Tambah Poin TP</button></div>';
    }

    function buildTpCardHtml(ctx) {
        if (!ctx || !ctx.hasTp || !ctx.babTpMap) return "";
        if (!_showTpCard) {
            var tpCount = Array.isArray(ctx.tpList) ? ctx.tpList.length : 0;
            return '<div class="rb-aligned-box" style="margin-bottom:12px;">' +
                '<div class="rb-tp-head" style="border-radius:10px; cursor:pointer;" onclick="window.tsRuangBelajar.toggleTpCard()">' +
                    '<div style="font-size:12.5px; font-weight:800;">🎯 Tujuan Pembelajaran — ' + esc(ctx.page.title) + ' (' + tpCount + ' TP)</div>' +
                    '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" style="background:rgba(255,255,255,0.16); color:#fff; border-color:rgba(255,255,255,0.3);">▸ Buka TP</button>' +
                '</div>' +
            '</div>';
        }
        var isPreview = _isPreviewMode;
        var map = ctx.babTpMap;

        if (ctx.babEntry && ctx.page.slug === ctx.babEntry.page.slug) {
            var babSlugJs = escJs(ctx.page.slug);
            var addSubBabBtn = !isPreview
                ? '<button type="button" class="ts-btn ts-btn-gold ts-btn-xs" onclick="window.tsRbKatalog && window.tsRbKatalog.openAddPageModal(\'' + babSlugJs + '\',\'Sub Bab\')">➕ Tambah Sub Bab</button>'
                : '';

            if (map.subNodes.length === 0) {
                return '<div class="rb-aligned-box"><div class="rb-tp-card">' +
                    '<div class="rb-tp-head">' +
                        '<div style="font-size:13px; font-weight:800;">🎯 Kumpulan TP Sub Bab — ' + esc(ctx.page.title) + '</div>' +
                        '<div style="display:flex; gap:6px; align-items:center;">' + addSubBabBtn + '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" style="background:rgba(255,255,255,0.16); color:#fff; border-color:rgba(255,255,255,0.3);" onclick="window.tsRuangBelajar.toggleTpCard()">Tutup</button></div>' +
                    '</div>' +
                    '<div class="rb-tp-body"><div class="ts-text-muted" style="font-size:12.5px;">Bab ini belum memiliki Sub Bab. Tambahkan Sub Bab untuk mengisi TP.</div></div>' +
                '</div></div>';
            }

            var subBlocks = map.subNodes.map(function(sn, idx) {
                var codes = (map.bySlug[sn.slug] && map.bySlug[sn.slug].codes) || [];
                if (isPreview && getPageBullets(sn.slug).length === 0) return "";
                return '<div class="rb-tp-sub-box">' +
                    '<div><button type="button" style="border:none; background:none; padding:0; font-weight:800; font-size:13px; color:#072531; cursor:pointer;" onclick="window.tsRuangBelajar.openPageBySlug(\'' + escJs(sn.slug) + '\')">' + (idx + 1) + '. ' + esc(sn.title) + ' ➔</button></div>' +
                    buildTpBulletRowsHtml(sn.slug, codes, ctx.kelas, ctx.mapel, ctx.babTitle, isPreview) +
                '</div>';
            }).filter(Boolean).join("");
            if (isPreview && !subBlocks) return "";

            return '<div class="rb-aligned-box"><div class="rb-tp-card">' +
                '<div class="rb-tp-head">' +
                    '<div style="font-size:13px; font-weight:800;">🎯 Kumpulan Semua TP Sub Bab — ' + esc(ctx.page.title) + ' (' + map.allItems.length + ' TP)</div>' +
                    '<div style="display:flex; gap:6px; align-items:center;">' + addSubBabBtn + '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" style="background:rgba(255,255,255,0.16); color:#fff; border-color:rgba(255,255,255,0.3);" onclick="window.tsRuangBelajar.toggleTpCard()">Tutup</button></div>' +
                '</div>' +
                '<div class="rb-tp-body">' + subBlocks + '</div>' +
            '</div></div>';
        }

        var ownCodes = (map.bySlug[ctx.page.slug] && map.bySlug[ctx.page.slug].codes) || [];
        if (isPreview && getPageBullets(ctx.page.slug).length === 0) return "";

        return '<div class="rb-aligned-box"><div class="rb-tp-card">' +
            '<div class="rb-tp-head">' +
                '<div style="font-size:13px; font-weight:800;">🎯 Tujuan Pembelajaran (TP) — ' + esc(ctx.page.title) + '</div>' +
                '<div style="display:flex; gap:6px; align-items:center;">' +
                    (ctx.babEntry && ctx.page.slug !== ctx.babEntry.page.slug ? '<button type="button" class="ts-btn ts-btn-gold ts-btn-xs" onclick="window.tsRuangBelajar.openPageBySlug(\'' + escJs(ctx.babEntry.page.slug) + '\')">📘 ' + esc(ctx.babEntry.page.title) + '</button>' : '') +
                    '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" style="background:rgba(255,255,255,0.16); color:#fff; border-color:rgba(255,255,255,0.3);" onclick="window.tsRuangBelajar.toggleTpCard()">Tutup</button>' +
                '</div>' +
            '</div>' +
            '<div class="rb-tp-body">' +
                buildTpBulletRowsHtml(ctx.page.slug, ownCodes, ctx.kelas, ctx.mapel, ctx.babTitle, isPreview) +
            '</div>' +
        '</div></div>';
    }

    function renderDaftarIsiView() {
        var pages = getPages();
        var q = _tocSearch.trim().toLowerCase();
        var itemsHtml = pages.filter(function(p) {
            if (_isPreviewMode && p.hidden) return false;
            if (q && String(p.title || "").toLowerCase().indexOf(q) === -1) return false;
            return true;
        }).map(function(p) {
            var lv = Math.max(0, Math.min(5, Number(p.level) || 0));
            var cls = lv === 0 ? "lvl-0" : (lv === 1 ? "lvl-1" : "");
            var bullet = lv === 0 ? "📁" : (lv === 1 ? "▸" : "•");
            var tpCnt = getPageBullets(p.slug).length;
            return '<div class="rb-toc-item ' + cls + '" style="margin-left:' + (lv * 20) + 'px;" onclick="window.tsRuangBelajar.openPageBySlug(\'' + escJs(p.slug) + '\')">' +
                '<div style="display:flex; align-items:center; gap:7px; min-width:0;">' +
                    '<span>' + bullet + '</span><span>' + esc(p.title) + '</span>' +
                    (p.hidden ? '<span class="ts-badge ts-badge-red" style="font-size:10px;">🔒 Hidden</span>' : '') +
                '</div>' +
                '<div style="display:flex; gap:5px; align-items:center; flex-shrink:0;">' +
                    (tpCnt > 0 ? '<span class="ts-badge ts-badge-blue" style="font-size:10px;">' + tpCnt + ' TP</span>' : '') +
                    '<span class="ts-text-muted" style="font-size:11px;">' + esc(p.kelas || "") + (p.mapel && p.mapel !== "Umum" ? ' • ' + esc(p.mapel) : '') + '</span>' +
                '</div>' +
            '</div>';
        }).join("");

        return '<div class="ts-card" style="width:100%; max-width:920px; margin:0 auto;">' +
            '<div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; padding-bottom:12px; margin-bottom:12px; border-bottom:2px solid #072531;">' +
                '<div><h3 style="margin:0; font-size:20px; color:#072531;">📑 Daftar Isi Ruang Belajar</h3><div class="ts-text-muted" style="font-size:12px;">Tersinkron otomatis dari struktur Pages (' + pages.length + ' halaman).</div></div>' +
                '<div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap;">' +
                    '<input type="search" id="rb-toc-search" class="ts-input" style="width:220px; padding:7px 12px; font-size:12.5px;" placeholder="🔍 Cari halaman..." value="' + esc(_tocSearch) + '" oninput="window.tsRuangBelajar.onSearchToc(this.value)">' +
                    (!_isPreviewMode ? '<button type="button" class="ts-btn ts-btn-primary ts-btn-sm" onclick="window.tsRuangBelajar.openPagesManagerModal()">⚙️ Kelola Pages</button>' : '') +
                '</div>' +
            '</div>' +
            (itemsHtml || '<div class="ts-text-center ts-text-muted" style="padding:24px;">Halaman tidak ditemukan.</div>') +
        '</div>';
    }

    function buildDaftarTpTreeData() {
        var pages = getPages();
        var roots = [];
        var curRoot = null;
        for (var i = 0; i < pages.length; i++) {
            var p = pages[i];
            var lv = Number(p.level) || 0;
            if (_isPreviewMode && p.hidden) continue;
            if (lv === 0) {
                curRoot = { slug: p.slug, title: p.title, babs: [], totalTP: 0 };
                roots.push(curRoot);
            } else if (curRoot && isBabTitle(p.title)) {
                var chain = getPageChain(pages, i);
                var prefix = chain.slice(1, -1).map(function(c) { return c.page.title; }).join(" › ");
                var map = computeBabTpMap(pages, i);
                var babObj = {
                    slug: p.slug,
                    title: prefix ? (prefix + " — " + p.title) : p.title,
                    babNo: map.babNo,
                    tps: map.subNodes.length === 0 ? map.allItems : [],
                    subs: map.subNodes.map(function(sn) {
                        return { slug: sn.slug, title: sn.title, tps: map.allItems.filter(function(it) { return it.slug === sn.slug; }) };
                    }),
                    totalTP: map.allItems.length
                };
                curRoot.babs.push(babObj);
                curRoot.totalTP += babObj.totalTP;
            }
        }
        return roots.filter(function(r) { return r.babs.length > 0; });
    }

    function renderDaftarTpView() {
        var roots = buildDaftarTpTreeData();
        var q = _dtpSearch.trim().toLowerCase();
        var rootOpts = '<option value="ALL">Semua Ruang</option>' + roots.map(function(r) {
            return '<option value="' + esc(r.slug) + '"' + (_dtpFilterRoot === r.slug ? " selected" : "") + '>' + esc(r.title) + ' (' + r.totalTP + ' TP)</option>';
        }).join("");

        var totalTpAll = 0;
        var treeHtml = roots.filter(function(r) { return _dtpFilterRoot === "ALL" || r.slug === _dtpFilterRoot; }).map(function(r) {
            var babsHtml = r.babs.map(function(b) {
                var babKey = r.slug + "__" + b.slug;
                var isColl = Boolean(_dtpCollapsedBabs[babKey]) && !q;

                var subsHtml = b.subs.map(function(sb) {
                    if (_dtpFilterStatus === "filled" && sb.tps.length === 0) return "";
                    if (_dtpFilterStatus === "empty" && sb.tps.length > 0) return "";
                    var tpMatched = q ? sb.tps.filter(function(t) { return (t.kode + " " + t.teks + " " + sb.title + " " + b.title).toLowerCase().indexOf(q) !== -1; }) : sb.tps;
                    if (q && tpMatched.length === 0 && sb.title.toLowerCase().indexOf(q) === -1) return "";
                    totalTpAll += tpMatched.length;
                    var tpRows = tpMatched.map(function(t) {
                        return '<div class="rb-tp-row" style="margin-top:4px;"><span class="rb-tp-code" onclick="window.tsRuangBelajar.copyTpCode(\'' + escJs(t.kode) + '\')">' + esc(t.kode) + '</span><span style="font-size:12.5px;">' + esc(t.teks) + '</span></div>';
                    }).join("");
                    return '<div style="margin-left:16px; padding:6px 0 6px 12px; border-left:2px solid #E2E8F0;"><button type="button" style="border:none; background:none; padding:0; font-weight:700; font-size:13px; color:#0F172A; cursor:pointer;" onclick="window.tsRuangBelajar.openPageBySlug(\'' + escJs(sb.slug) + '\')">• ' + esc(sb.title) + '</button>' + (tpRows || '<div class="ts-text-muted" style="font-size:11.5px; margin-left:10px;">Belum ada TP.</div>') + '</div>';
                }).filter(Boolean).join("");

                var babOwnRows = "";
                if (b.subs.length === 0) {
                    if (_dtpFilterStatus === "filled" && b.tps.length === 0) return "";
                    if (_dtpFilterStatus === "empty" && b.tps.length > 0) return "";
                    var bMatch = q ? b.tps.filter(function(t) { return (t.kode + " " + t.teks + " " + b.title).toLowerCase().indexOf(q) !== -1; }) : b.tps;
                    if (q && bMatch.length === 0 && b.title.toLowerCase().indexOf(q) === -1) return "";
                    totalTpAll += bMatch.length;
                    babOwnRows = bMatch.map(function(t) {
                        return '<div class="rb-tp-row" style="margin:4px 0 0 18px;"><span class="rb-tp-code" onclick="window.tsRuangBelajar.copyTpCode(\'' + escJs(t.kode) + '\')">' + esc(t.kode) + '</span><span style="font-size:12.5px;">' + esc(t.teks) + '</span></div>';
                    }).join("");
                }
                if (b.subs.length > 0 && !subsHtml) return "";

                return '<div style="margin-bottom:12px;">' +
                    '<div style="display:flex; align-items:center; gap:7px; margin-bottom:4px;">' +
                        '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" style="padding:1px 6px;" onclick="window.tsRuangBelajar.toggleDtpBab(\'' + escJs(babKey) + '\')">' + (isColl ? '▸' : '▾') + '</button>' +
                        '<button type="button" style="border:none; background:none; padding:0; font-weight:800; font-size:14px; color:#072531; cursor:pointer; text-align:left;" onclick="window.tsRuangBelajar.openPageBySlug(\'' + escJs(b.slug) + '\')">📘 ' + esc(b.title) + '</button>' +
                        '<span class="ts-badge ts-badge-blue" style="font-size:10px;">' + b.totalTP + ' TP</span>' +
                    '</div>' +
                    (isColl ? '' : (babOwnRows + subsHtml)) +
                '</div>';
            }).filter(Boolean).join("");

            if (!babsHtml) return "";
            return '<div style="margin-bottom:18px;">' +
                '<div style="border-left:4px solid #072531; background:#F1F5F9; padding:6px 12px; border-radius:0 8px 8px 0; display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:10px;">' +
                    '<span style="font-weight:800; font-size:15px; color:#072531;">' + esc(r.title) + ' (' + r.totalTP + ' TP)</span>' +
                    '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsRuangBelajar.exportDaftarTpPdf(\'' + escJs(r.slug) + '\')">📄 PDF ' + esc(r.title) + '</button>' +
                '</div>' +
                babsHtml +
            '</div>';
        }).filter(Boolean).join("");

        return '<div class="ts-card" style="width:100%; max-width:940px; margin:0 auto;">' +
            '<div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; padding-bottom:12px; margin-bottom:12px; border-bottom:2px solid #072531;">' +
                '<div><h3 style="margin:0; font-size:20px; color:#072531;">🎯 Daftar Tujuan Pembelajaran (TP)</h3><div class="ts-text-muted" style="font-size:12px;">Tersinkron otomatis dari seluruh Pages (' + totalTpAll + ' TP). Klik kode TP untuk salin.</div></div>' +
                '<div style="display:flex; gap:6px; flex-wrap:wrap;">' +
                    '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsRuangBelajar.copyDaftarTpText()">📋 Salin Teks</button>' +
                    '<button type="button" class="ts-btn ts-btn-brown ts-btn-sm" onclick="window.tsRuangBelajar.exportDaftarTpPdf()">🖨️ Export PDF TP</button>' +
                '</div>' +
            '</div>' +
            '<div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:16px;">' +
                '<input type="search" id="rb-dtp-search" class="ts-input" style="flex:1; min-width:200px; padding:7px 12px; font-size:12.5px;" placeholder="🔍 Cari kode (mis. 1.1), judul, atau teks TP..." value="' + esc(_dtpSearch) + '" oninput="window.tsRuangBelajar.onSearchDtp(this.value)">' +
                '<select class="ts-select" style="width:auto; min-width:170px; padding:7px 10px; font-size:12.5px;" onchange="window.tsRuangBelajar.setDtpFilter(this.value, null)">' + rootOpts + '</select>' +
                '<select class="ts-select" style="width:auto; min-width:140px; padding:7px 10px; font-size:12.5px;" onchange="window.tsRuangBelajar.setDtpFilter(null, this.value)"><option value="all"' + (_dtpFilterStatus === "all" ? " selected" : "") + '>Semua Status</option><option value="filled"' + (_dtpFilterStatus === "filled" ? " selected" : "") + '>Sudah Ada TP</option><option value="empty"' + (_dtpFilterStatus === "empty" ? " selected" : "") + '>Belum Ada TP</option></select>' +
            '</div>' +
            (treeHtml || '<div class="ts-text-center ts-text-muted" style="padding:26px;">Belum ada Bab/TP yang cocok.</div>') +
        '</div>';
    }

    // =========================================================================
    // 7. CONTROLLER UTAMA window.tsRuangBelajar
    // =========================================================================
    function rerender() {
        var cont = document.getElementById("portal-main-content");
        if (cont && window.tsApp && window.tsApp.getActiveTab() === "bank-soal") {
            window.renderTabRuangBelajar(cont);
        }
    }

    window.tsRuangBelajar = {
        KELAS_OPTIONS: KELAS_OPTIONS,
        MAPEL_OPTIONS: MAPEL_OPTIONS,
        LEVEL_OPTIONS: LEVEL_OPTIONS,
        parseRawQuestions: parseRawQuestions,
        serializeQuestions: serializeQuestions,
        ringkasTopikDariTP: ringkasTopikDariTP,
        getActivePageContext: getActivePageContext,
        computeA4Scale: computeA4Scale,
        rerender: rerender,
        isPreviewMode: function() { return _isPreviewMode; },

        exitToPortal: function() {
            this.cleanupWorkspace();
            document.body.classList.remove("rb-fullscreen-workspace");
            window.tsApp.openPortalTab("dashboard");
        },

        cleanupWorkspace: function() {
            _drawerOpen = false;
            var bar = document.getElementById("rb-bottom-bar");
            if (bar) bar.style.display = "none";
            var drw = document.getElementById("rb-left-drawer");
            if (drw) drw.classList.remove("open");
            var bd = document.getElementById("rb-drawer-backdrop");
            if (bd) bd.classList.remove("open");
            if (window.tsRbKatalog) {
                window.tsRbKatalog.closeOverlay();
                window.tsRbKatalog.hideCheckpointRail();
            }
            closeBcPopover();
        },

        toggleDtpBab: function(babKey) {
            if (_dtpCollapsedBabs[babKey]) delete _dtpCollapsedBabs[babKey];
            else _dtpCollapsedBabs[babKey] = true;
            rerender();
        },

        copyDaftarTpText: function() {
            var roots = buildDaftarTpTreeData().filter(function(r) { return _dtpFilterRoot === "ALL" || r.slug === _dtpFilterRoot; });
            var lines = [];
            roots.forEach(function(r) {
                lines.push(r.title.toUpperCase() + " (" + r.totalTP + " TP)");
                lines.push("========================================");
                r.babs.forEach(function(b) {
                    lines.push("\n" + b.title);
                    b.tps.forEach(function(t) { lines.push("  " + t.kode + "  " + t.teks); });
                    b.subs.forEach(function(sb) {
                        lines.push("  • " + sb.title);
                        sb.tps.forEach(function(t) { lines.push("    " + t.kode + "  " + t.teks); });
                    });
                });
                lines.push("");
            });
            var out = lines.join("\n").trim();
            if (!out) { window.tsApp.toast("Belum ada data TP untuk disalin.", "error"); return; }
            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(out).then(function() {
                    window.tsApp.toast("📋 Daftar TP tersalin ke clipboard!", "success");
                }).catch(function() {});
            }
        },
        hideBottomBar: function() { this.cleanupWorkspace(); },

        toggleDrawer: function(forceState) {
            _drawerOpen = (typeof forceState === "boolean") ? forceState : !_drawerOpen;
            renderLeftDrawer();
        },

        toggleDrawerNode: function(e, slug) {
            if (e) { e.preventDefault(); e.stopPropagation(); }
            if (_expandedDrawerSlugs[slug]) delete _expandedDrawerSlugs[slug];
            else _expandedDrawerSlugs[slug] = true;
            renderLeftDrawer();
        },

        onDrawerSearch: function(val) {
            _drawerSearch = val || "";
            var host = document.getElementById("rb-drw-search-hits");
            if (host) host.innerHTML = buildDrawerSearchResultsHtml(_drawerSearch);
        },

        toggleDarkCanvas: function() {
            _darkCanvas = !_darkCanvas;
            var root = document.getElementById("rb-room-root");
            if (root) root.classList.toggle("is-dark", _darkCanvas);
        },

        stepCanvasZoom: function(delta) {
            _canvasZoom = Math.max(0.7, Math.min(1.25, Math.round((_canvasZoom + delta) * 100) / 100));
            computeA4Scale();
            window.tsApp.toast("Zoom Kanvas: " + Math.round(_canvasZoom * 100) + "%", "");
        },

        setSyncStatus: function(msg, color) {
            var el = document.getElementById("rb-sync-status");
            if (el) { el.textContent = msg; el.style.color = color || "#86EFAC"; }
        },

        setViewMode: function(mode) {
            _viewMode = mode || "page";
            _drawerOpen = false;
            rerender();
            window.scrollTo({ top: 0, behavior: "smooth" });
        },

        togglePreviewMode: function() {
            _isPreviewMode = !_isPreviewMode;
            rerender();
        },

        toggleTpCard: function() {
            _showTpCard = !_showTpCard;
            rerender();
        },

        openPageBySlug: function(slug) {
            var pages = getPages();
            if (slug && pages.some(function(p) { return p.slug === slug; })) _activeSlug = slug;
            else if (pages[0]) _activeSlug = pages[0].slug;
            _viewMode = "page";
            _drawerOpen = false;
            rerender();
            window.scrollTo({ top: 0, behavior: "smooth" });
        },

        onSearchToc: function(val) {
            clearTimeout(this._tocTimer);
            this._tocTimer = setTimeout(function() {
                _tocSearch = val || "";
                rerender();
                window.tsApp.restoreFocusById("rb-toc-search");
            }, 200);
        },

        onSearchDtp: function(val) {
            clearTimeout(this._dtpTimer);
            this._dtpTimer = setTimeout(function() {
                _dtpSearch = val || "";
                rerender();
                window.tsApp.restoreFocusById("rb-dtp-search");
            }, 200);
        },

        setDtpFilter: function(rootVal, statusVal) {
            if (rootVal !== null && rootVal !== undefined) _dtpFilterRoot = rootVal;
            if (statusVal !== null && statusVal !== undefined) _dtpFilterStatus = statusVal;
            rerender();
        },

        openBcPopover: function(e, parentIdx, anchorEl) {
            if (e) { e.preventDefault(); e.stopPropagation(); }
            var pop = document.getElementById("rb-bc-popover");
            if (!pop) {
                pop = document.createElement("div");
                pop.id = "rb-bc-popover";
                document.body.appendChild(pop);
            }
            if (pop.style.display === "flex" && _activeBcPopParentIdx === parentIdx) {
                closeBcPopover(); return;
            }
            var items = getDirectChildrenForBc(getPages(), parentIdx);
            if (items.length === 0) return;

            pop.innerHTML = items.map(function(it) {
                var isAct = it.page.slug === _activeSlug && _viewMode === "page";
                return '<button type="button" class="rb-bc-pop-item' + (isAct ? ' is-active' : '') + '" onclick="window.tsRuangBelajar.openPageBySlug(\'' + escJs(it.page.slug) + '\')">' +
                    '<span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">' + esc(it.page.title) + '</span>' +
                    (it.page.hidden ? '<span>🔒</span>' : (isAct ? '<span>●</span>' : '')) +
                '</button>';
            }).join("");

            pop.style.display = "flex";
            _activeBcPopParentIdx = parentIdx;
            var rect = anchorEl.getBoundingClientRect();
            var pw = pop.offsetWidth || 220, ph = pop.offsetHeight || 120;
            pop.style.left = Math.max(8, Math.min(window.innerWidth - pw - 8, rect.left)) + "px";
            pop.style.top = Math.max(8, rect.top - ph - 8) + "px";
        },

        // === MANAJER PAGES (10 TINGKAT + MESIN PEMBUAT PAGES MASSAL) ===
        collapseAllModalPages: function() {
            var pages = getPages();
            _collapsedModalSlugs = {};
            pages.forEach(function(p, idx) {
                var nextP = pages[idx + 1];
                if (nextP && (Number(nextP.level) || 0) > (Number(p.level) || 0)) {
                    _collapsedModalSlugs[p.slug] = true;
                }
            });
            this.openPagesManagerModal();
        },

        resetToDefaultPages: function() {
            var self = this;
            window.tsApp.dialog("confirm", "↺ Muat Struktur Pages Default?", "Susunan Pages akan diisi ulang dengan struktur default Trika Sentia (Calistung, Bimbel SD Kelas 3–6, MIPA SMP Kelas 7–9, English Class, & Fokus TKA SD/SMP lengkap dengan bab-babnya).\n\nLanjutkan?", "", function(ok) {
                if (!ok) return;
                if (typeof window.tsDB.buildDefaultRbPages === "function") {
                    var fresh = window.tsDB.buildDefaultRbPages();
                    savePages(fresh);
                    _activeSlug = fresh[0] ? fresh[0].slug : "";
                    _collapsedModalSlugs = {};
                    self._modalCollapseReady = false;
                    window.tsApp.toast("✅ Struktur Pages default (" + fresh.length + " halaman) berhasil dimuat!", "success");
                    rerender();
                    self.openPagesManagerModal();
                }
            });
        },

        openPagesManagerModal: function() {
            var pages = getPages();
            if (!this._modalCollapseReady) {
                this._modalCollapseReady = true;
                pages.forEach(function(p, idx) {
                    var nextP = pages[idx + 1];
                    if (nextP && (Number(nextP.level) || 0) > (Number(p.level) || 0)) {
                        _collapsedModalSlugs[p.slug] = true;
                    }
                });
            }
            var rowsHtml = "";
            var cutoffLvl = null;

            pages.forEach(function(p, idx) {
                var lv = Math.max(0, Math.min(9, Number(p.level) || 0));
                if (cutoffLvl !== null) { if (lv > cutoffLvl) return; cutoffLvl = null; }
                var nextP = pages[idx + 1];
                var hasSub = Boolean(nextP && (Number(nextP.level) || 0) > lv);
                var isColl = hasSub && Boolean(_collapsedModalSlugs[p.slug]);
                if (isColl) cutoffLvl = lv;

                var cls = lv === 0 ? "lvl-0" : (lv === 1 ? "lvl-1" : (lv === 2 ? "lvl-2" : "lvl-deep"));
                var lvlLbl = lv === 0 ? "Utama (Lv.1)" : (lv === 1 ? "Bab (Lv.2)" : "Sub (Lv." + (lv + 1) + ")");

                rowsHtml +=
                    '<div class="rb-page-item ' + cls + '" style="margin-left:' + (lv * 18) + 'px;">' +
                        '<div style="flex:1; min-width:150px;">' +
                            '<input type="text" class="rb-page-title-inp" value="' + esc(p.title) + '" onchange="window.tsRuangBelajar.renamePage(' + idx + ', this.value)">' +
                            '<div style="font-size:10.5px; color:var(--ts-muted); display:flex; gap:6px; flex-wrap:wrap; padding-left:4px;">' +
                                '<span><b>' + lvlLbl + '</b></span>' +
                                '<span>• ' + esc(p.kelas || "Umum") + ' / ' + esc(p.mapel || "Umum") + '</span>' +
                                (p.hidden ? '<span style="color:#B83227; font-weight:800;">• 🔒 Tersembunyi</span>' : '') +
                            '</div>' +
                        '</div>' +
                        '<div style="display:flex; align-items:center; gap:4px; flex-wrap:wrap; flex-shrink:0;">' +
                            '<button type="button" class="ts-btn ts-btn-success ts-btn-xs" onclick="window.tsApp.closeModal(\'modal-ts-dynamic\'); window.tsRuangBelajar.openPageBySlug(\'' + escJs(p.slug) + '\')">GO</button>' +
                            '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsRuangBelajar.movePage(' + idx + ', -1)">▲</button>' +
                            '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsRuangBelajar.movePage(' + idx + ', 1)">▼</button>' +
                            (lv < 9 ? '<button type="button" class="ts-btn ts-btn-gold ts-btn-xs" onclick="window.tsRuangBelajar.addSubPage(' + idx + ')">+Sub</button>' : '') +
                            '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsRuangBelajar.editPageMeta(' + idx + ')" title="Kelas &amp; Mapel">🏷️</button>' +
                            '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsRuangBelajar.toggleHidePage(' + idx + ')">' + (p.hidden ? '👁️' : '🚫') + '</button>' +
                            (idx > 0 ? '<button type="button" class="ts-btn ts-btn-danger ts-btn-xs" onclick="window.tsRuangBelajar.deletePage(' + idx + ')">🗑️</button>' : '') +
                            (hasSub ? '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsRuangBelajar.toggleCollapseModalPage(\'' + escJs(p.slug) + '\')">' + (isColl ? '▸' : '▾') + '</button>' : '') +
                        '</div>' +
                    '</div>';
            });

            var html =
                '<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:12px;">' +
                    '<span class="ts-text-muted" style="font-size:12px;">Total <b>' + pages.length + ' halaman</b> • Klik nama untuk edit, <b>+Sub</b> untuk tambah sub, atau gunakan <b>Buat Massal</b>.</span>' +
                    '<div style="display:flex; gap:6px; flex-wrap:wrap;">' +
                        '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsRuangBelajar.collapseAllModalPages()" title="Tutup semua cabang">📁 Tutup Semua</button>' +
                        '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsRuangBelajar.resetToDefaultPages()" title="Muat ulang struktur default lengkap">↺ Default</button>' +
                        '<button type="button" class="ts-btn ts-btn-success ts-btn-sm" onclick="window.tsRuangBelajar.openBulkPagesModal()">🌳 Buat Pages Massal</button>' +
                        '<button type="button" class="ts-btn ts-btn-primary ts-btn-sm" onclick="window.tsRuangBelajar.addMainPage()">➕ Halaman Utama</button>' +
                    '</div>' +
                '</div>' +
                '<div style="max-height:60vh; overflow-y:auto; padding-right:4px;">' + rowsHtml + '</div>';
            window.tsApp.openDynamicModal("⚙️ Kelola Pages (Struktur Ruang Belajar)", html, 820);
        },

        // === MESIN PEMBUAT PAGES MASSAL (PASTE HIERARKI ├── / └── / SPASI) ===
        openBulkPagesModal: function(presetParentIdx) {
            var pages = getPages();
            var selParent = (typeof presetParentIdx === "number" && presetParentIdx >= 0) ? String(presetParentIdx) : "-1";

            var parentOpts = '<option value="-1"' + (selParent === "-1" ? " selected" : "") + '>🌐 Root Utama (Buat sebagai Main Page / Lv.1)</option>' +
                pages.map(function(p, idx) {
                    var lv = Number(p.level) || 0;
                    var indent = "— ".repeat(lv);
                    return '<option value="' + idx + '"' + (selParent === String(idx) ? " selected" : "") + '>' + esc(indent + p.title + " (Lv." + (lv + 1) + ")") + '</option>';
                }).join("");

            var placeholderText =
                "Biologi Sel, Molekuler, Mikrobiologi\n" +
                "├── Kimia Kehidupan dan Biomolekul\n" +
                "│   ├── Air (polaritas, ikatan hidrogen)\n" +
                "│   └── Karbohidrat\n" +
                "└── Sel\n" +
                "    ├── Teori sel\n" +
                "    └── Membran plasma\n" +
                "        └── Model mosaik fluida";

            var html =
                '<div style="background:linear-gradient(135deg,#0B4F54,#0F766E); color:#ffffff; border-radius:12px; padding:11px 14px; margin-bottom:12px;">' +
                    '<div style="font-size:15px; font-weight:800;">🌳 Mesin Pembuat Pages Massal</div>' +
                    '<div style="font-size:11.5px; color:#CCFBF1; margin-top:2px;">Paste struktur hierarki (├── / └── / spasi / tab), pilih Page Induk, lalu buat sekaligus.</div>' +
                '</div>' +

                '<div class="rb-bulk-top">' +
                    '<div>' +
                        '<label class="ts-label" style="margin-bottom:4px;">📁 Masukkan ke Dalam Page Induk:</label>' +
                        '<select id="rb-bulk-parent" class="ts-select" style="padding:8px 10px; font-weight:700;" onchange="window.tsRuangBelajar.updateBulkPagesPreview()">' + parentOpts + '</select>' +
                    '</div>' +
                    '<div style="display:flex; flex-direction:column; gap:7px; font-size:12px; font-weight:700; color:#334155;">' +
                        '<label style="display:flex; align-items:center; gap:7px; cursor:pointer;">' +
                            '<input type="checkbox" id="rb-bulk-hidden" style="width:16px; height:16px; accent-color:#0F766E;" onchange="window.tsRuangBelajar.updateBulkPagesPreview()">' +
                            '<span>🚫 Buat sebagai Hidden dulu</span>' +
                        '</label>' +
                        '<label style="display:flex; align-items:center; gap:7px; cursor:pointer;">' +
                            '<input type="checkbox" id="rb-bulk-skipfirst" checked style="width:16px; height:16px; accent-color:#0F766E;" onchange="window.tsRuangBelajar.updateBulkPagesPreview()">' +
                            '<span>✅ Lewati baris 1 jika sama dgn Induk</span>' +
                        '</label>' +
                    '</div>' +
                '</div>' +

                '<div class="rb-bulk-grid">' +
                    '<div class="rb-bulk-col">' +
                        '<div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">' +
                            '<label class="ts-label" style="margin:0;">📝 Paste Teks Hierarki di Sini:</label>' +
                            '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsRuangBelajar.fillBulkPagesSample()">📋 Isi Contoh</button>' +
                        '</div>' +
                        '<textarea id="rb-bulk-input" class="rb-bulk-ta" placeholder="' + esc(placeholderText) + '" oninput="window.tsRuangBelajar.updateBulkPagesPreview()"></textarea>' +
                    '</div>' +
                    '<div class="rb-bulk-col">' +
                        '<div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">' +
                            '<label class="ts-label" style="margin:0;">👁️ Pratinjau Struktur Pages:</label>' +
                            '<span id="rb-bulk-count-badge" class="ts-badge ts-badge-blue" style="font-size:11px;">0 Pages</span>' +
                        '</div>' +
                        '<div id="rb-bulk-preview" class="rb-bulk-preview">' +
                            '<div class="ts-text-muted ts-text-center" style="margin:auto; padding:20px; font-size:12px;">Tempel hierarki di kotak kiri untuk melihat pratinjau level secara otomatis.</div>' +
                        '</div>' +
                    '</div>' +
                '</div>' +

                '<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-top:14px; padding-top:12px; border-top:1px solid var(--ts-border);">' +
                    '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsRuangBelajar.clearBulkPagesText()">🧹 Kosongkan Teks</button>' +
                    '<div style="display:flex; gap:8px;">' +
                        '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsRuangBelajar.openPagesManagerModal()">Batal</button>' +
                        '<button type="button" id="rb-bulk-submit-btn" class="ts-btn ts-btn-success ts-btn-sm" disabled onclick="window.tsRuangBelajar.commitBulkPages()">🚀 Buat Pages Sekarang</button>' +
                    '</div>' +
                '</div>';

            window.tsApp.openDynamicModal("🌳 Mesin Pembuat Pages Massal", html, 860);
        },

        parseBulkPagesHierarchy: function(rawText, parentIdx, skipFirstIfMatch) {
            var lines = String(rawText || "").replace(/\r\n/g, "\n").split("\n");
            var rawItems = [];

            lines.forEach(function(line) {
                var expanded = line.replace(/\t/g, "    ");
                if (!expanded.trim()) return;
                var m = expanded.match(/^([\s│┃┆┇┊┋├┣└┗─━+|\\`]*(?:[-•*]\s+)?)(.*)$/);
                var prefix = m ? m[1] : "";
                var title = (m ? m[2] : expanded).trim();
                if (!title) return;
                rawItems.push({ indent: prefix.length, title: title });
            });
            if (rawItems.length === 0) return [];

            // Hitung level relatif otomatis menggunakan indent stack (mendukung spasi, tab, ├──, └──)
            var stack = [];
            var parsed = rawItems.map(function(it) {
                while (stack.length > 0 && stack[stack.length - 1].indent >= it.indent) {
                    stack.pop();
                }
                var relLevel = stack.length;
                stack.push({ indent: it.indent, level: relLevel });
                return { title: it.title, relLevel: relLevel };
            });

            var pages = getPages();
            var parentPage = (parentIdx >= 0 && pages[parentIdx]) ? pages[parentIdx] : null;
            var baseLevel = parentPage ? ((Number(parentPage.level) || 0) + 1) : 0;

            if (skipFirstIfMatch && parentPage && parsed.length > 0) {
                var firstNorm = parsed[0].title.toLowerCase().trim();
                var parentNorm = String(parentPage.title || "").toLowerCase().trim();
                if (firstNorm === parentNorm) {
                    parsed.shift();
                    var minRel = parsed.reduce(function(mn, x) { return Math.min(mn, x.relLevel); }, 99);
                    if (minRel > 0 && minRel < 99) {
                        parsed.forEach(function(x) { x.relLevel = Math.max(0, x.relLevel - minRel); });
                    }
                }
            }

            return parsed.map(function(it) {
                return {
                    title: it.title,
                    level: Math.max(0, Math.min(9, baseLevel + it.relLevel))
                };
            });
        },

        updateBulkPagesPreview: function() {
            var ta = document.getElementById("rb-bulk-input");
            var sel = document.getElementById("rb-bulk-parent");
            var chkHide = document.getElementById("rb-bulk-hidden");
            var chkSkip = document.getElementById("rb-bulk-skipfirst");
            var prevEl = document.getElementById("rb-bulk-preview");
            var badgeEl = document.getElementById("rb-bulk-count-badge");
            var submitBtn = document.getElementById("rb-bulk-submit-btn");
            if (!ta || !prevEl) return;

            var parentIdx = parseInt(sel ? sel.value : "-1", 10);
            var isHidden = Boolean(chkHide && chkHide.checked);
            var skipFirst = Boolean(chkSkip && chkSkip.checked);
            var items = this.parseBulkPagesHierarchy(ta.value, parentIdx, skipFirst);

            if (badgeEl) badgeEl.textContent = items.length + " Pages";
            if (submitBtn) {
                submitBtn.disabled = items.length === 0;
                submitBtn.textContent = items.length > 0 ? ("🚀 Buat " + items.length + " Pages Sekarang") : "🚀 Buat Pages Sekarang";
            }

            if (items.length === 0) {
                prevEl.innerHTML = '<div class="ts-text-muted ts-text-center" style="margin:auto; padding:20px; font-size:12px;">Tempel hierarki di kotak kiri untuk melihat pratinjau level secara otomatis.</div>';
                return;
            }

            var minLv = items.reduce(function(mn, it) { return Math.min(mn, it.level); }, 9);
            prevEl.innerHTML = items.map(function(it) {
                var relIndent = Math.max(0, it.level - minLv) * 16;
                return '<div class="rb-bulk-prev-row" style="margin-left:' + relIndent + 'px;">' +
                    '<span class="rb-bulk-lv-pill">Lv.' + (it.level + 1) + '</span>' +
                    '<span style="flex:1; min-width:0; word-break:break-word;">' + esc(it.title) + '</span>' +
                    (isHidden ? '<span style="font-size:10px; color:#B83227;">🔒</span>' : '') +
                '</div>';
            }).join("");
        },

        fillBulkPagesSample: function() {
            var ta = document.getElementById("rb-bulk-input");
            if (!ta) return;
            var sample =
                "Bab 1: Operasi Bilangan\n" +
                "├── Penjumlahan & Pengurangan\n" +
                "│   ├── Latihan Dasar\n" +
                "│   └── Soal Cerita\n" +
                "└── Perkalian & Pembagian\n" +
                "    ├── Sifat Operasi\n" +
                "    └── Campuran\n" +
                "Bab 2: Pecahan & Desimal\n" +
                "├── Pecahan Senilai\n" +
                "└── Mengubah ke Persen";
            ta.value = sample;
            this.updateBulkPagesPreview();
            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(sample).catch(function() {});
            }
            window.tsApp.toast("Contoh struktur hierarki dimasukkan ke kotak input!", "success");
        },

        clearBulkPagesText: function() {
            var ta = document.getElementById("rb-bulk-input");
            if (ta) { ta.value = ""; ta.focus(); }
            this.updateBulkPagesPreview();
        },

        commitBulkPages: function() {
            var ta = document.getElementById("rb-bulk-input");
            var sel = document.getElementById("rb-bulk-parent");
            var chkHide = document.getElementById("rb-bulk-hidden");
            var chkSkip = document.getElementById("rb-bulk-skipfirst");
            if (!ta) return;

            var parentIdx = parseInt(sel ? sel.value : "-1", 10);
            var isHidden = Boolean(chkHide && chkHide.checked);
            var skipFirst = Boolean(chkSkip && chkSkip.checked);
            var items = this.parseBulkPagesHierarchy(ta.value, parentIdx, skipFirst);

            if (items.length === 0) {
                window.tsApp.toast("Tempel minimal 1 baris halaman terlebih dahulu.", "error");
                return;
            }

            var pages = getPages();
            var parentPage = (parentIdx >= 0 && pages[parentIdx]) ? pages[parentIdx] : null;
            var inheritKelas = parentPage ? (parentPage.kelas || "SD Kelas 4") : "SD Kelas 4";
            var inheritMapel = parentPage ? (parentPage.mapel || "MTK") : "MTK";

            var nowBase = Date.now();
            var newNodes = [];
            items.forEach(function(it, i) {
                var slug = makeUniqueSlug(pages.concat(newNodes), it.title, -1);
                newNodes.push({
                    id: "rbp_" + nowBase + "_" + i,
                    slug: slug,
                    title: it.title,
                    level: it.level,
                    hidden: isHidden,
                    kelas: inheritKelas,
                    mapel: inheritMapel
                });
            });

            if (parentPage) {
                var branch = getBranchRange(pages, parentIdx);
                pages.splice.apply(pages, [branch.end, 0].concat(newNodes));
                delete _collapsedModalSlugs[parentPage.slug];
                _expandedDrawerSlugs[parentPage.slug] = true;
            } else {
                pages = pages.concat(newNodes);
            }

            savePages(pages);
            window.tsApp.toast("✅ Berhasil membuat " + newNodes.length + " halaman sekaligus!", "success");
            rerender();
            this.openPagesManagerModal();
        },

        toggleCollapseModalPage: function(slug) {
            var scrollBox = document.querySelector("#modal-ts-dynamic .ts-modal-body > div:last-child");
            var prevTop = scrollBox ? scrollBox.scrollTop : 0;
            if (_collapsedModalSlugs[slug]) delete _collapsedModalSlugs[slug];
            else _collapsedModalSlugs[slug] = true;
            this.openPagesManagerModal();
            var nextBox = document.querySelector("#modal-ts-dynamic .ts-modal-body > div:last-child");
            if (nextBox && prevTop > 0) nextBox.scrollTop = prevTop;
        },

        addMainPage: function() {
            var self = this;
            window.tsApp.dialog("prompt", "➕ Halaman Utama Baru", "Masukkan nama halaman utama (misal: Fokus TKA IPA / Kelas 5 SD):", "", function(val) {
                var title = String(val || "").trim();
                if (!title) return;
                var pages = getPages();
                pages.push({ id: "rbp_" + Date.now(), slug: makeUniqueSlug(pages, title, -1), title: title, level: 0, hidden: false, kelas: "SD Kelas 4", mapel: "MTK" });
                savePages(pages);
                window.tsApp.toast("Halaman \"" + title + "\" dibuat!", "success");
                rerender();
                self.openPagesManagerModal();
            });
        },

        addSubPage: function(parentIdx) {
            var pages = getPages();
            var parent = pages[parentIdx];
            if (!parent) return;
            var self = this;
            var nextLvl = Math.min(9, (Number(parent.level) || 0) + 1);
            window.tsApp.dialog("prompt", "➕ Tambah Sub-Halaman di bawah \"" + parent.title + "\"", "Masukkan nama sub-halaman:", nextLvl === 1 ? "Bab 1: Judul Bab" : "Sub Bab Baru", function(val) {
                var title = String(val || "").trim();
                if (!title) return;
                var list = getPages();
                var branch = getBranchRange(list, parentIdx);
                list.splice(branch.end, 0, { id: "rbp_" + Date.now(), slug: makeUniqueSlug(list, title, -1), title: title, level: nextLvl, hidden: false, kelas: parent.kelas || "SD Kelas 4", mapel: parent.mapel || "MTK" });
                delete _collapsedModalSlugs[parent.slug];
                _expandedDrawerSlugs[parent.slug] = true;
                savePages(list);
                window.tsApp.toast("Sub-halaman \"" + title + "\" ditambahkan!", "success");
                rerender();
                self.openPagesManagerModal();
            });
        },

        renamePage: function(idx, newTitle) {
            var clean = String(newTitle || "").trim();
            if (!clean) { this.openPagesManagerModal(); return; }
            var pages = getPages();
            if (!pages[idx]) return;
            pages[idx].title = clean;
            savePages(pages);
            rerender();
        },

        editPageMeta: function(idx) {
            var p = getPages()[idx];
            if (!p) return;
            var kOpts = KELAS_OPTIONS.map(function(k) { return '<option value="' + esc(k) + '"' + (p.kelas === k ? " selected" : "") + '>' + esc(k) + '</option>'; }).join("");
            var mOpts = MAPEL_OPTIONS.map(function(m) { return '<option value="' + esc(m) + '"' + (p.mapel === m ? " selected" : "") + '>' + esc(m) + '</option>'; }).join("");
            var html =
                '<form onsubmit="window.tsRuangBelajar.savePageMeta(event,' + idx + ')">' +
                    '<div class="ts-form-group"><label class="ts-label">Halaman</label><input type="text" class="ts-input" value="' + esc(p.title) + '" readonly style="background:#f5f0ea;"></div>' +
                    '<div class="portal-form-grid">' +
                        '<div class="ts-form-group"><label class="ts-label">Kelas (Sinkron Bank Soal)</label><select id="rb-meta-kelas" class="ts-select">' + kOpts + '</select></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Mata Pelajaran</label><select id="rb-meta-mapel" class="ts-select">' + mOpts + '</select></div>' +
                    '</div>' +
                    '<div style="display:flex; justify-content:flex-end; gap:8px;"><button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsRuangBelajar.openPagesManagerModal()">← Kembali</button><button type="submit" class="ts-btn ts-btn-primary ts-btn-sm">💾 Simpan</button></div>' +
                '</form>';
            window.tsApp.openDynamicModal("🏷️ Pengaturan Kelas & Mapel Halaman", html, 500);
        },

        savePageMeta: function(e, idx) {
            e.preventDefault();
            var pages = getPages();
            if (!pages[idx]) return;
            pages[idx].kelas = document.getElementById("rb-meta-kelas").value;
            pages[idx].mapel = document.getElementById("rb-meta-mapel").value;
            savePages(pages);
            window.tsApp.toast("Kelas & Mapel diperbarui!", "success");
            rerender();
            this.openPagesManagerModal();
        },

        toggleHidePage: function(idx) {
            var pages = getPages();
            if (!pages[idx]) return;
            pages[idx].hidden = !pages[idx].hidden;
            savePages(pages);
            rerender();
            this.openPagesManagerModal();
        },

        movePage: function(idx, dir) {
            var pages = getPages();
            if (!pages[idx]) return;
            var branch = getBranchRange(pages, idx);
            var lvl = Number(pages[idx].level) || 0;
            if (dir === -1) {
                var prevIdx = -1;
                for (var i = idx - 1; i >= 0; i--) {
                    var iLvl = Number(pages[i].level) || 0;
                    if (iLvl < lvl) break;
                    if (iLvl === lvl) { prevIdx = i; break; }
                }
                if (prevIdx === -1) return;
                var upItems = pages.splice(branch.start, branch.count);
                pages.splice.apply(pages, [prevIdx, 0].concat(upItems));
            } else if (dir === 1) {
                if (branch.end >= pages.length || (Number(pages[branch.end].level) || 0) !== lvl) return;
                var nextB = getBranchRange(pages, branch.end);
                var dnItems = pages.splice(branch.start, branch.count);
                pages.splice.apply(pages, [nextB.end - branch.count, 0].concat(dnItems));
            }
            savePages(pages);
            rerender();
            this.openPagesManagerModal();
        },

        deletePage: function(idx) {
            var pages = getPages();
            if (!pages[idx] || idx === 0) return;
            var branch = getBranchRange(pages, idx);
            var self = this;
            window.tsApp.dialog("confirm", "🗑️ Hapus Halaman", 'Hapus halaman "' + pages[idx].title + '"' + (branch.count > 1 ? (' beserta ' + (branch.count - 1) + ' sub-halaman?') : '?'), "", function(ok) {
                if (!ok) return;
                var removed = pages.splice(branch.start, branch.count);
                savePages(pages);
                if (removed.some(function(r) { return r.slug === _activeSlug; })) _activeSlug = pages[0] ? pages[0].slug : "";
                rerender();
                self.openPagesManagerModal();
            });
        },

        // === TP EDITOR & INPUT SOAL PER-TP -> BANK SOAL ===
        copyTpCode: function(kode) {
            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(kode).then(function() { window.tsApp.toast("📋 Kode TP \"" + kode + "\" disalin!", "success"); }).catch(function() {});
            }
        },

        copyTpAiPrompt: function(slug, idx, kode, btnEl) {
            var draft = getPageBulletsDraft(slug);
            var targetText = cleanBullet(draft[idx] || "");
            if (!targetText) {
                window.tsApp.toast("⚠️ Isi dulu teks Tujuan Pembelajaran (TP) pada baris ini.", "error");
                return;
            }

            var ctx = getActivePageContext();
            if (!ctx || !ctx.babTpMap) return;

            var mapel = (ctx.mapel && ctx.mapel !== "Umum") ? ctx.mapel : (ctx.page.title || "Umum");
            var tingkat = (ctx.kelas && ctx.kelas !== "Umum") ? ctx.kelas : (ctx.rootPage ? ctx.rootPage.title : "Umum");
            var babTitle = ctx.babTitle || ctx.page.title;
            var babMap = ctx.babTpMap;
            var targetSubTitle = babTitle;
            var blokPetaTP = [];

            if (babMap.subNodes && babMap.subNodes.length > 0) {
                babMap.subNodes.forEach(function(sn) {
                    if (sn.slug === slug) targetSubTitle = sn.title;
                    var prefix = (Number(sn.level) || 2) >= 4 ? "  • " : "- ";
                    blokPetaTP.push(prefix + "Sub Bab: " + sn.title);
                    var items = babMap.allItems.filter(function(it) { return it.slug === sn.slug; });
                    if (items.length === 0) {
                        blokPetaTP.push("    (Belum ada TP)");
                    } else {
                        items.forEach(function(it) {
                            var isTarget = (it.slug === slug && it.kode === kode);
                            blokPetaTP.push("    [" + it.kode + "] " + it.teks + (isTarget ? "  <-- [FOKUS MATERI SAAT INI]" : ""));
                        });
                    }
                });
            } else {
                var all = babMap.allItems || [];
                if (all.length === 0) {
                    blokPetaTP.push("    [" + kode + "] " + targetText + "  <-- [FOKUS MATERI SAAT INI]");
                } else {
                    all.forEach(function(it) {
                        var isTarget = (it.kode === kode);
                        blokPetaTP.push("    [" + it.kode + "] " + it.teks + (isTarget ? "  <-- [FOKUS MATERI SAAT INI]" : ""));
                    });
                }
            }

            var daftarTPBab = blokPetaTP.join("\n");
            var promptFinal = [
                "Kamu adalah guru dan penulis bahan ajar " + mapel + " (" + tingkat + ") yang ahli menyusun materi konseptual, menarik, akurat secara ilmiah, dan mudah dipahami siswa.",
                "",
                "Buatkan materi pembelajaran lengkap yang berfokus HANYA pada satu Tujuan Pembelajaran (TP) target di bawah ini.",
                "",
                "=== IDENTITAS & FOKUS MATERI ===",
                "- Mata Pelajaran : " + mapel,
                "- Jenjang / Kelas: " + tingkat,
                "- Bab            : " + babTitle,
                "- Sub Bab        : " + targetSubTitle,
                "- TP FOKUS       : [" + kode + "] " + targetText,
                "",
                "=== KONTEKS KESELURUHAN TP DALAM BAB INI ===",
                "(Gunakan daftar berikut semata-mata sebagai peta cakupan keseluruhan bab agar kamu tahu konsep apa yang menjadi prasyarat dari TP sebelumnya dan konsep apa yang menjadi jatah TP berikutnya—JANGAN melebar atau membocorkan pembahasan mendalam yang menjadi fokus TP lain):",
                daftarTPBab,
                "",
                "=== STRUKTUR MATERI YANG WAJIB DIIKUTI (BERURUTAN) ===",
                "",
                "1. PERTANYAAN PEMANTIK",
                "   - Buat 1–2 pertanyaan pemantik singkat, sederhana, dan dekat dengan pengalaman sehari-hari atau fenomena nyata, tetapi harus dijawab dengan berpikir kritis dan konsep ilmiah dari TP fokus ini.",
                "   - Contoh gaya yang diinginkan (sekadar acuan gaya, buat yang relevan dengan TP fokus ini):",
                "     • \"Saat sedang makan sambil tertawa atau mengobrol seru, mengapa kita bisa tersedak hingga makanan terkadang keluar lewat hidung?\"",
                "     • \"Mengapa kaki kita sering terasa kesemutan atau kebas setelah duduk bersila terlalu lama?\"",
                "   - PENTING: JANGAN jawab pertanyaan pemantik di bagian ini. Biarkan menggantung untuk memancing rasa ingin tahu siswa.",
                "",
                "2. KATA-KATA KUNCI",
                "   - Perkenalkan 4–8 istilah/kata kunci terpenting yang akan dipakai dalam TP fokus ini beserta penjelasan singkat dan mudah dicerna sebagai bekal awal siswa.",
                "",
                "3. PENJELASAN MATERI INTI",
                "   - Jelaskan materi inti TP [" + kode + "] secara runtut, mendalam namun tetap ramah dibaca siswa, akurat secara ilmiah, menggunakan analogi atau contoh nyata bila membantu, dan tetap fokus pada batas cakupan TP ini saja.",
                "   - Gunakan subjudul, poin, atau tabel perbandingan jika memang memperjelas konsep.",
                "",
                "4. PERTANYAAN PENDEK & PEMBAHASAN (MENGAPA & BAGAIMANA)",
                "   - Berikan 3–4 pertanyaan pendek bertipe \"Mengapa...\" dan \"Bagaimana...\" yang menguji pemahaman sebab-akibat dan mekanisme (bukan sekadar hafalan definisi).",
                "   - Sertakan langsung **Pembahasan** yang ringkas, tajam, dan berbasis konsep ilmiah di bawah setiap pertanyaan.",
                "",
                "5. PEMBAHASAN PERTANYAAN PEMANTIK",
                "   - Tutup materi dengan menjawab tuntas Pertanyaan Pemantik yang diajukan di Bagian 1 secara runtut, mengaitkannya langsung dengan kata-kata kunci dan konsep inti yang baru saja dipelajari.",
                "",
                "=== ATURAN PENULISAN ===",
                "- Langsung mulai dari Judul Materi dan Bagian 1 tanpa kalimat pembuka/penutup basa-basi.",
                "- Gunakan bahasa Indonesia yang baku namun luwes, komunikatif, dan siap langsung dipakai sebagai bacaan belajar siswa."
            ].join("\n");

            var onCopied = function() {
                if (btnEl) {
                    btnEl.classList.add("copied");
                    btnEl.textContent = "✓ Tersalin";
                    setTimeout(function() {
                        btnEl.classList.remove("copied");
                        btnEl.textContent = "📋 Salin Prompt";
                    }, 1600);
                }
                var totalTP = (babMap.allItems || []).length || 1;
                window.tsApp.toast("✅ Prompt materi TP " + kode + " disalin (konteks " + totalTP + " TP dalam " + babTitle + ")", "success");
            };

            if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
                navigator.clipboard.writeText(promptFinal).then(onCopied).catch(function() {
                    window.tsApp.toast("⚠️ Gagal menyalin otomatis. Cek izin clipboard browser.", "error");
                });
            } else {
                var ta = document.createElement("textarea");
                ta.value = promptFinal;
                ta.style.cssText = "position:fixed;left:-9999px;top:0;opacity:0;";
                document.body.appendChild(ta);
                ta.select();
                try { document.execCommand("copy"); onCopied(); } catch (e) {}
                ta.remove();
            }
        },

        onEditTpBullet: function(slug, idx, val) {
            var tps = getAllTps();
            if (!tps[slug] || !Array.isArray(tps[slug].bullets)) tps[slug] = { bullets: [""], updatedAt: Date.now() };
            tps[slug].bullets[idx] = val;
            tps[slug].updatedAt = Date.now();
            this.setSyncStatus("✍️ Menyimpan TP...", "#FBC02D");
            clearTimeout(_tpSaveTimers[slug]);
            _tpSaveTimers[slug] = setTimeout(function() {
                saveAllTps(tps);
                window.tsRuangBelajar.setSyncStatus("☁️ TP Tersimpan", "#86EFAC");
            }, 450);
        },

        addTpBullet: function(slug, afterIdx) {
            var tps = getAllTps();
            var arr = (tps[slug] && Array.isArray(tps[slug].bullets)) ? tps[slug].bullets.slice() : [""];
            var pos = (typeof afterIdx === "number") ? (afterIdx + 1) : arr.length;
            arr.splice(pos, 0, "");
            tps[slug] = { bullets: arr, updatedAt: Date.now() };
            saveAllTps(tps);
            rerender();
            setTimeout(function() {
                var inp = document.querySelector('input.rb-tp-inp[data-tp-slug="' + slug + '"][data-tp-idx="' + pos + '"]');
                if (inp) inp.focus();
            }, 25);
        },

        deleteTpBullet: function(slug, idx) {
            var tps = getAllTps();
            var arr = (tps[slug] && Array.isArray(tps[slug].bullets)) ? tps[slug].bullets.slice() : [""];
            if (arr.length <= 1) arr[0] = ""; else arr.splice(idx, 1);
            tps[slug] = { bullets: arr, updatedAt: Date.now() };
            saveAllTps(tps);
            rerender();
        },

        onKeyTpBullet: function(e, slug, idx) {
            if (e.key === "Enter") { e.preventDefault(); this.addTpBullet(slug, idx); }
            else if (e.key === "Backspace" && e.target && e.target.value === "") {
                var tps = getAllTps();
                if (tps[slug] && Array.isArray(tps[slug].bullets) && tps[slug].bullets.length > 1) {
                    e.preventDefault(); this.deleteTpBullet(slug, idx);
                }
            }
        },

        openInputSoalForTp: function(slug, idx, kode) {
            var tpText = cleanBullet(getPageBulletsDraft(slug)[idx] || "");
            if (!tpText) { window.tsApp.toast("Isi teks TP terlebih dahulu.", "error"); return; }
            var ctx = getActivePageContext();
            var kelas = ctx ? ctx.kelas : "SD Kelas 4", mapel = ctx ? ctx.mapel : "MTK", bab = ctx ? ctx.babTitle : "Umum";
            var topik = ringkasTopikDariTP(tpText) || tpText;
            _tpModalState = { pageKey: slug, idx: idx, kode: kode, mode: "append" };

            var kOpts = KELAS_OPTIONS.filter(function(k) { return k !== "Umum"; }).map(function(k) { return '<option value="' + esc(k) + '"' + (k === kelas ? " selected" : "") + '>' + esc(k) + '</option>'; }).join("");
            var mOpts = MAPEL_OPTIONS.filter(function(m) { return m !== "Umum"; }).map(function(m) { return '<option value="' + esc(m) + '"' + (m === mapel ? " selected" : "") + '>' + esc(m) + '</option>'; }).join("");
            var lOpts = LEVEL_OPTIONS.map(function(l) { return '<option value="' + l + '">Tingkat ' + l + '</option>'; }).join("");

            var html =
                '<div style="background:#F5F3FF; border:1px solid #C4B5FD; border-radius:10px; padding:9px 12px; margin-bottom:10px; font-size:12px; color:#4C1D95;"><b>🎯 TP ' + esc(kode) + ':</b> ' + esc(tpText) + '</div>' +
                '<div style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:8px; margin-bottom:8px;">' +
                    '<div><label class="ts-label">Kelas</label><select id="rb-stp-kelas" class="ts-select" onchange="window.tsRuangBelajar.refreshTpSoalStok()">' + kOpts + '</select></div>' +
                    '<div><label class="ts-label">Mapel</label><select id="rb-stp-mapel" class="ts-select" onchange="window.tsRuangBelajar.refreshTpSoalStok()">' + mOpts + '</select></div>' +
                    '<div><label class="ts-label">Tingkat</label><select id="rb-stp-level" class="ts-select" onchange="window.tsRuangBelajar.onTpSoalLevelChange()">' + lOpts + '</select></div>' +
                '</div>' +
                '<div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; margin-bottom:8px;">' +
                    '<div><label class="ts-label">Bab</label><input type="text" id="rb-stp-bab" class="ts-input" value="' + esc(bab) + '" oninput="window.tsRuangBelajar.refreshTpSoalStok()"></div>' +
                    '<div><label class="ts-label">Topik (Ringkas dari TP)</label><input type="text" id="rb-stp-topik" class="ts-input" value="' + esc(topik) + '" oninput="window.tsRuangBelajar.refreshTpSoalStok()"></div>' +
                '</div>' +
                '<div id="rb-stp-stok-bar" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px; background:var(--ts-cream); border:1px solid var(--ts-border); border-radius:9px; padding:7px 11px; font-size:12px; margin-bottom:10px;"></div>' +
                '<div style="display:flex; gap:6px; margin-bottom:8px;">' +
                    '<button type="button" id="rb-stp-m-append" class="ts-btn ts-btn-primary ts-btn-xs" style="flex:1;" onclick="window.tsRuangBelajar.setTpSoalMode(\'append\')">➕ Tambah Soal</button>' +
                    '<button type="button" id="rb-stp-m-replace" class="ts-btn ts-btn-outline ts-btn-xs" style="flex:1;" onclick="window.tsRuangBelajar.setTpSoalMode(\'replace\')">✏️ Edit Tersimpan</button>' +
                    '<button type="button" class="ts-btn ts-btn-gold ts-btn-xs" onclick="window.tsBankSoal && window.tsBankSoal.copyAiPrompt(\'rb-stp-kelas\',\'rb-stp-mapel\',\'rb-stp-topik\',\'rb-stp-level\')">🤖 Prompt AI</button>' +
                '</div>' +
                '<textarea id="rb-stp-raw" class="ts-textarea" rows="10" style="font-family:monospace; font-size:12px;" placeholder="Soal: ...\nA. ...\nB. ...\nKunci: A\nPembahasan: ..."></textarea>' +
                '<div style="display:flex; justify-content:flex-end; gap:8px; margin-top:10px;"><button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsApp.closeModal(\'modal-ts-dynamic\')">Batal</button><button type="button" class="ts-btn ts-btn-success ts-btn-sm" onclick="window.tsRuangBelajar.saveTpSoalToBank()">💾 Simpan ke Bank Soal</button></div>';
            window.tsApp.openDynamicModal("📝 Input Soal TP " + esc(kode) + " ➔ Bank Soal", html, 680);
            this.refreshTpSoalStok();
        },

        refreshTpSoalStok: function() {
            var bar = document.getElementById("rb-stp-stok-bar");
            if (!bar) return;
            var st = countBankSoalForTp((document.getElementById("rb-stp-kelas") || {}).value, (document.getElementById("rb-stp-mapel") || {}).value, ((document.getElementById("rb-stp-bab") || {}).value || "").trim(), ((document.getElementById("rb-stp-topik") || {}).value || "").trim());
            bar.innerHTML = '<span><b>📦 Stok di Bank Soal:</b></span><div style="display:flex; gap:6px;"><span class="ts-badge ts-badge-green">LOTS: ' + st.LOTS + '</span><span class="ts-badge ts-badge-orange">MOTS: ' + st.MOTS + '</span><span class="ts-badge ts-badge-red">HOTS: ' + st.HOTS + '</span></div>';
        },

        setTpSoalMode: function(mode) {
            _tpModalState.mode = (mode === "replace") ? "replace" : "append";
            var bA = document.getElementById("rb-stp-m-append"), bR = document.getElementById("rb-stp-m-replace"), ta = document.getElementById("rb-stp-raw");
            if (bA) bA.className = "ts-btn " + (_tpModalState.mode === "append" ? "ts-btn-primary" : "ts-btn-outline") + " ts-btn-xs";
            if (bR) bR.className = "ts-btn " + (_tpModalState.mode === "replace" ? "ts-btn-primary" : "ts-btn-outline") + " ts-btn-xs";
            if (_tpModalState.mode === "replace" && ta) {
                var lv = (document.getElementById("rb-stp-level") || {}).value || "LOTS";
                var st = countBankSoalForTp((document.getElementById("rb-stp-kelas") || {}).value, (document.getElementById("rb-stp-mapel") || {}).value, ((document.getElementById("rb-stp-bab") || {}).value || "").trim(), ((document.getElementById("rb-stp-topik") || {}).value || "").trim());
                var ex = st.keys[lv] ? (window.tsDB.get("bankSoal") || {})[st.keys[lv]] : null;
                ta.value = ex ? serializeQuestions(ex.soal || []) : "";
            } else if (ta) ta.value = "";
        },

        onTpSoalLevelChange: function() { this.refreshTpSoalStok(); if (_tpModalState.mode === "replace") this.setTpSoalMode("replace"); },

        saveTpSoalToBank: function() {
            var k = (document.getElementById("rb-stp-kelas") || {}).value || "SD Kelas 4";
            var m = (document.getElementById("rb-stp-mapel") || {}).value || "MTK";
            var b = ((document.getElementById("rb-stp-bab") || {}).value || "").trim();
            var t = ((document.getElementById("rb-stp-topik") || {}).value || "").trim() || "Umum";
            var lv = (document.getElementById("rb-stp-level") || {}).value || "LOTS";
            var raw = ((document.getElementById("rb-stp-raw") || {}).value || "").trim();
            if (!b) { window.tsApp.toast("Nama Bab wajib diisi.", "error"); return; }
            var parsed = raw ? parseRawQuestions(raw) : [];
            if (raw && parsed.length === 0) { window.tsApp.toast("Format soal tidak terbaca. Pastikan diawali 'Soal:'.", "error"); return; }

            var bank = window.tsDB.get("bankSoal") || {};
            var st = countBankSoalForTp(k, m, b, t);
            var key = st.keys[lv] || ("bs_tp_" + sanitizeKey(k + "_" + m + "_" + b + "_" + t + "_" + lv).slice(0, 60));
            var user = window.tsAuth.getUser();
            var finalSoal = (_tpModalState.mode === "append" && bank[key] && Array.isArray(bank[key].soal)) ? bank[key].soal.concat(parsed) : parsed;
            if (finalSoal.length === 0) delete bank[key];
            else bank[key] = { id: key, kelas: k, mapel: m, bab: b, topik: t, tpKode: _tpModalState.kode || "", kesulitan: lv, soal: finalSoal, author: user ? user.nama : "Tutor", updatedAt: window.tsApp.getTodayISO() };
            window.tsDB.set("bankSoal", bank);
            window.tsApp.closeModal("modal-ts-dynamic");
            window.tsApp.toast("✅ " + finalSoal.length + " soal tersinkron ke Bank Soal (" + lv + ")!", "success");
            rerender();
        },

        exportDaftarTpPdf: function(targetRootSlugOpt) {
            var roots = buildDaftarTpTreeData();
            var filterSlug = targetRootSlugOpt || _dtpFilterRoot;
            var kop = (window.tsPdf && typeof window.tsPdf.buildPdfKop === "function") ? window.tsPdf.buildPdfKop("DAFTAR TUJUAN PEMBELAJARAN") : '<h2>TRIKA SENTIA</h2>';
            var sections = roots.filter(function(r) { return filterSlug === "ALL" || r.slug === filterSlug; }).map(function(r) {
                var rows = "";
                r.babs.forEach(function(b) {
                    rows += '<tr style="background:#FFF2E2;"><td colspan="3"><b>' + esc(b.title) + ' (' + b.totalTP + ' TP)</b></td></tr>';
                    if (b.subs.length === 0) {
                        b.tps.forEach(function(t) { rows += '<tr><td style="text-align:center; font-weight:800;">' + esc(t.kode) + '</td><td>' + esc(b.title) + '</td><td>' + esc(t.teks) + '</td></tr>'; });
                    } else {
                        b.subs.forEach(function(sb) {
                            if (sb.tps.length === 0) rows += '<tr><td style="text-align:center;">-</td><td>' + esc(sb.title) + '</td><td style="color:#888; font-style:italic;">Belum ada TP</td></tr>';
                            else sb.tps.forEach(function(t, i) { rows += '<tr><td style="text-align:center; font-weight:800;">' + esc(t.kode) + '</td>' + (i === 0 ? '<td rowspan="' + sb.tps.length + '"><b>' + esc(sb.title) + '</b></td>' : '') + '<td>' + esc(t.teks) + '</td></tr>'; });
                        });
                    }
                });
                return '<h3 style="margin:14px 0 6px; color:#5C371C;">' + esc(r.title) + '</h3><table class="pdf-table"><thead><tr><th style="width:52px; text-align:center;">Kode</th><th style="width:28%;">Sub Bab</th><th>Tujuan Pembelajaran (TP)</th></tr></thead><tbody>' + rows + '</tbody></table>';
            }).join("");
            var sheet = '<div class="pdf-sheet">' + kop + '<h2 style="text-align:center; font-size:17px; color:#5C371C;">DAFTAR TUJUAN PEMBELAJARAN (TP)</h2>' + (sections || '<p>Belum ada data TP.</p>') + '</div>';
            if (window.tsPdf && typeof window.tsPdf.openPrintPreviewModal === "function") window.tsPdf.openPrintPreviewModal("🎯 Preview PDF Daftar TP", sheet, "Daftar_TP_Trika_Sentia");
        }
    };

    // =========================================================================
    // 8. RENDERER UTAMA RUANGAN TERPISAH "RUANG BELAJAR"
    // =========================================================================
    window.renderTabRuangBelajar = function(container) {
        if (!container) return;
        injectStyles();
        computeA4Scale();

        var user = window.tsAuth.getUser();
        var ctx = getActivePageContext();
        var isHomePage = Boolean(
            ctx && ctx.idx === 0 &&
            (/^(?:beranda|home)/i.test(ctx.page.title || "") || /^(?:beranda|home)/i.test(ctx.page.slug || ""))
        );

        // 1. HEADER ATAS KHUSUS RUANG BELAJAR
        var roomHeaderHtml =
            '<header class="rb-room-header">' +
                '<div class="rb-rh-left">' +
                    '<button type="button" class="rb-rh-burger" onclick="window.tsRuangBelajar.toggleDrawer()" title="Buka Menu Ruang Belajar">☰</button>' +
                    '<div class="rb-rh-brand" onclick="window.tsRuangBelajar.openPageBySlug(\'\')">' +
                        '<img src="./icon-192.png" alt="Logo">' +
                        '<div>' +
                            '<div class="rb-rh-brand-title">Ruang Belajar</div>' +
                            '<div class="rb-rh-brand-sub">Trika Sentia Learning Centre</div>' +
                        '</div>' +
                    '</div>' +
                '</div>' +
                '<div class="rb-rh-right">' +
                    '<button type="button" class="ts-btn ts-btn-gold ts-btn-xs" onclick="window.tsRbKatalog && window.tsRbKatalog.openAtActivePage()">🧭 Katalog</button>' +
                    '<button type="button" class="ts-btn ' + (_isPreviewMode ? 'ts-btn-primary' : 'ts-btn-success') + ' ts-btn-xs" onclick="window.tsRuangBelajar.togglePreviewMode()">' + (_isPreviewMode ? '✏️ Mode Edit' : '🎓 Mode Mengajar') + '</button>' +
                    (user ? '<span class="rb-rh-user">👤 ' + esc(user.nama) + '</span>' : '') +
                    '<button type="button" class="rb-rh-exit" onclick="window.tsRuangBelajar.exitToPortal()">← Portal</button>' +
                '</div>' +
            '</header>';

        // 2. BAR AKSI EDIT (TAMPIL HANYA SAAT MODE EDIT AKTIF)
        var adminBarHtml = !_isPreviewMode
            ? '<div class="rb-admin-bar">' +
                '<div class="rb-admin-bar-group">' +
                    '<button type="button" class="rb-adm-chip is-primary" onclick="window.tsRuangBelajar.openPagesManagerModal()">⚙️ Pages</button>' +
                    (_viewMode === "page" && window.tsRbBlocks && typeof window.tsRbBlocks.printActivePage === "function"
                        ? '<button type="button" class="rb-adm-chip" onclick="window.tsRbBlocks.printActivePage()">🖨️ Print A4</button>' : '') +
                    (_viewMode === "page" && window.tsRbBlocks && typeof window.tsRbBlocks.syncNow === "function"
                        ? '<button type="button" class="rb-adm-chip" onclick="window.tsRbBlocks.syncNow()">🔄 Sync Bank Soal</button>' : '') +
                '</div>' +
                '<span class="ts-text-muted" style="font-size:11.5px;">✏️ <b>Mode Edit Aktif</b> — Semua staf dapat menyusun Pages, materi A4, TP, &amp; kartu latihan.</span>' +
              '</div>'
            : '';

        // 3. KONTEN UTAMA SESUAI VIEW MODE
        var mainInnerHtml = "";
        var toolbarHtml = "";

        if (_viewMode === "bank-soal") {
            mainInnerHtml = '<div style="width:100%; max-width:1120px; margin:0 auto;"><div id="rb-banksoal-host"></div></div>';
        } else if (_viewMode === "pre-post") {
            mainInnerHtml = '<div style="width:100%; max-width:1120px; margin:0 auto;"><div id="rb-prepost-host"></div></div>';
        } else if (_viewMode === "daftar-isi") {
            mainInnerHtml = renderDaftarIsiView();
        } else if (_viewMode === "daftar-tp") {
            mainInnerHtml = renderDaftarTpView();
        } else if (!ctx) {
            mainInnerHtml = '<div class="portal-empty-box" style="max-width:600px;">Belum ada halaman. Aktifkan <b>✏️ Mode Edit</b> lalu klik <b>⚙️ Pages</b>.</div>';
        } else {
            toolbarHtml = (!_isPreviewMode && window.tsRbBlocks && typeof window.tsRbBlocks.renderToolbarHtml === "function")
                ? window.tsRbBlocks.renderToolbarHtml(ctx)
                : '';

            var topSectionHtml = "";
            if (isHomePage && window.tsRbKatalog && typeof window.tsRbKatalog.renderHomeBannerHtml === "function") {
                topSectionHtml = window.tsRbKatalog.renderHomeBannerHtml();
            } else if (window.tsRbKatalog && typeof window.tsRbKatalog.renderStudyStripHtml === "function") {
                topSectionHtml = window.tsRbKatalog.renderStudyStripHtml(ctx);
            }

            var blocksHtml = (window.tsRbBlocks && typeof window.tsRbBlocks.renderBlocksHtml === "function")
                ? window.tsRbBlocks.renderBlocksHtml(ctx, _isPreviewMode)
                : '';

            mainInnerHtml = topSectionHtml + buildTpCardHtml(ctx) + '<div id="rb-blocks-host" style="width:100%;">' + blocksHtml + '</div>';
        }

        // 4. TOMBOL MELAYANG KIRI BAWAH (TOGGLE MODE EDIT/MENGAJAR) & KANAN BAWAH
        var floatingWidgetsHtml =
            '<button type="button" class="rb-float-preview-btn' + (!_isPreviewMode ? ' is-back' : '') + '" onclick="window.tsRuangBelajar.togglePreviewMode()">' +
                (_isPreviewMode ? '✏️ Mode Edit' : '🎓 Selesai Edit (Mengajar)') +
            '</button>' +
            '<div class="rb-float-right-rail">' +
                '<button type="button" class="rb-rail-btn" title="Buka Katalog Kartu" onclick="window.tsRbKatalog && window.tsRbKatalog.openAtActivePage()">🧭</button>' +
                '<button type="button" class="rb-rail-btn" title="Ganti Tema Kanvas" onclick="window.tsRuangBelajar.toggleDarkCanvas()">' + (_darkCanvas ? '☀️' : '🌙') + '</button>' +
                '<button type="button" class="rb-rail-btn" title="Perbesar Kanvas" onclick="window.tsRuangBelajar.stepCanvasZoom(0.08)">+</button>' +
                '<button type="button" class="rb-rail-btn" title="Perkecil Kanvas" onclick="window.tsRuangBelajar.stepCanvasZoom(-0.08)">−</button>' +
                (_viewMode === "page" && window.tsRbBlocks && typeof window.tsRbBlocks.openPresentMode === "function"
                    ? '<button type="button" class="rb-rail-btn" title="Presentasi 1-Page Fullscreen" onclick="window.tsRbBlocks.openPresentMode(0)">🖥️</button>' : '') +
                '<button type="button" class="rb-rail-btn" title="Ke Atas" onclick="window.scrollTo({top:0,behavior:\'smooth\'})">⬆</button>' +
            '</div>';

        container.innerHTML =
            '<div id="rb-room-root" class="rb-room-root' + (_darkCanvas ? ' is-dark' : '') + '">' +
                roomHeaderHtml +
                adminBarHtml +
                toolbarHtml +
                '<div class="rb-workspace-body">' + mainInnerHtml + '</div>' +
                floatingWidgetsHtml +
            '</div>';

        if (_viewMode === "bank-soal") {
            var bsHost = document.getElementById("rb-banksoal-host");
            if (bsHost && typeof window.renderTabBankSoal === "function") window.renderTabBankSoal(bsHost);
        } else if (_viewMode === "pre-post") {
            var ppHost = document.getElementById("rb-prepost-host");
            if (ppHost && typeof window.renderTabPrePostTest === "function") window.renderTabPrePostTest(ppHost);
        }

        renderLeftDrawer();
        updateBottomBreadcrumb();
        if (window.tsRbKatalog && typeof window.tsRbKatalog.renderCheckpointRail === "function") {
            window.tsRbKatalog.renderCheckpointRail((_viewMode === "page" && ctx && !isHomePage) ? ctx : null);
        }
        if (window.tsRbBlocks && typeof window.tsRbBlocks.refreshA4OverflowAll === "function") {
            setTimeout(function() { window.tsRbBlocks.refreshA4OverflowAll(); }, 80);
        }
    };
})();