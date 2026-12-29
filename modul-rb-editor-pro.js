/* =========================================================================
   TRIKA SENTIA — EDITOR PRO RUANG BELAJAR (GAMBAR, TABEL WORD, & PDF SLIDE)
   File: modul-rb-editor-pro.js (v2)
   1. Gambar: Copy (Ctrl/Cmd+C) & Paste (Ctrl/Cmd+V), geser posisi dengan
      menahan kursor (drag live-reflow), resize sudut/tepi kanan, & toolbar
      (berfungsi di Content Block A4 maupun di Modal Edit Soal).
   2. Tabel ala Microsoft Word: TIDAK memaksa lebar 100%, bebas seret tepi
      kolom, tepi baris, maupun sudut kanan-bawah tabel untuk atur panjang/lebar.
   3. Konverter PDF -> Slide Gambar (PDF.js + JPG Cloudinary).
   ========================================================================= */

(function() {
    "use strict";

    var _selImg = null;
    var _lastHostEditable = null;
    var _copiedImgSrc = "";
    var _copiedImgWidth = "";
    var _copiedImgStyle = "";
    var _justDraggedImgTs = 0;
    var _pinchImgState = null;

    var _activeCell = null;
    var _activeTable = null;
    var _selCells = [];
    var _isDragSelCells = false;
    var _startSelCell = null;
    var _resizingCol = null;
    var _resizingRow = null;
    var _pdfJsPromise = null;

    var EDITABLE_SEL = ".rb-a4-editable[contenteditable='true'], .rb-qf-rich[contenteditable='true']";

    function notifyEditableChanged(editableEl) {
        if (!editableEl) return;
        editableEl.dispatchEvent(new Event("input", { bubbles: true }));
    }

    function getZoomScaleOfElement(el) {
        if (!el) return 1;
        var rect = el.getBoundingClientRect();
        var ow = el.offsetWidth || 0;
        if (ow > 10 && rect.width > 10) {
            var ratio = rect.width / ow;
            if (isFinite(ratio) && ratio > 0.2 && ratio < 4) return ratio;
        }
        return parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--rb-a4-scale")) || 1;
    }

    function isEditableImage(img) {
        if (!img || img.tagName !== "IMG") return false;
        if (img.classList.contains("rb-pdf-slide-img")) return false;
        return Boolean(img.closest && img.closest(EDITABLE_SEL));
    }

    function getCaretRangeFromPoint(x, y) {
        if (document.caretRangeFromPoint) return document.caretRangeFromPoint(x, y);
        if (document.caretPositionFromPoint) {
            var pos = document.caretPositionFromPoint(x, y);
            if (pos && pos.offsetNode) {
                var r = document.createRange();
                r.setStart(pos.offsetNode, pos.offset);
                r.collapse(true);
                return r;
            }
        }
        return null;
    }

    // =========================================================================
    // 1. CSS OVERLAY GAMBAR & TABEL BEBAS RESIZE
    // =========================================================================
    function injectProCss() {
        var old = document.getElementById("ts-rb-editor-pro-css");
        if (old) old.remove();
        var st = document.createElement("style");
        st.id = "ts-rb-editor-pro-css";
        st.textContent =
            ".rb-a4-editable[contenteditable='true'] img, .rb-qf-rich[contenteditable='true'] img { cursor:grab; user-select:none; -webkit-user-drag:none; }" +
            "img.rb-img-dragging { opacity:0.55 !important; outline:2.5px dashed #0284C7 !important; cursor:grabbing !important; }" +
            "#rb-img-resizer-box { display:none; position:fixed; z-index:100500; border:2px solid #0284C7; box-sizing:border-box; pointer-events:none; border-radius:4px; }" +
            ".rb-img-handle { position:absolute; pointer-events:auto; background:#0284C7; border:2px solid #FFFFFF; box-shadow:0 2px 8px rgba(0,0,0,0.35); touch-action:none; }" +
            ".rb-img-handle.br { right:-8px; bottom:-8px; width:16px; height:16px; border-radius:50%; cursor:nwse-resize; }" +
            ".rb-img-handle.rm { right:-6px; top:50%; transform:translateY(-50%); width:10px; height:28px; border-radius:6px; cursor:ew-resize; }" +
            "#rb-tbl-resizer { display:none; position:fixed; z-index:100510; width:16px; height:16px; border-radius:4px; background:#0284C7; border:2px solid #FFFFFF; box-shadow:0 2px 8px rgba(0,0,0,0.35); cursor:nwse-resize; touch-action:none; }" +
            "#rb-img-toolbar, #rb-tbl-toolbar { display:none; position:fixed; z-index:100550; background:#0F172A; color:#F8FAFC; padding:5px 8px; border-radius:10px; box-shadow:0 10px 26px rgba(0,0,0,0.38); border:1px solid #38BDF8; align-items:center; gap:4px; flex-wrap:nowrap; white-space:nowrap; font-family:var(--ts-font-body); font-size:11.5px; }" +
            "#rb-img-toolbar button, #rb-tbl-toolbar button { border:1px solid rgba(255,255,255,0.16); background:rgba(255,255,255,0.08); color:#F8FAFC; border-radius:6px; padding:3px 7px; font-family:inherit; font-size:11px; font-weight:700; cursor:pointer; }" +
            "#rb-img-toolbar button:hover, #rb-tbl-toolbar button:hover { background:#0284C7; border-color:#38BDF8; color:#FFFFFF; }" +
            "#rb-img-toolbar button.is-del:hover, #rb-tbl-toolbar button.is-del:hover { background:#DC2626; border-color:#EF4444; }" +
            ".rb-tbl-swatch { width:18px; height:18px; border-radius:4px; border:1px solid #94A3B8; padding:0 !important; }" +
            /* Tabel TIDAK memaksa width:100% agar bebas diatur lebar & panjangnya */
            ".rb-a4-editable table { width:auto; max-width:100%; border-collapse:collapse; margin:10px 0; }" +
            ".rb-a4-editable td, .rb-a4-editable th { position:relative; min-width:44px; box-sizing:border-box; }" +
            ".rb-a4-editable td.rb-td-sel, .rb-a4-editable th.rb-td-sel { background:rgba(56, 189, 248, 0.24) !important; outline:1.5px solid #0284C7; }" +
            ".rb-pdf-slide-bar { background:#072531; color:#FFFFFF; padding:7px 12px; display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap; font-size:12px; }" +
            ".rb-pdf-slide-bar button { border:1px solid rgba(255,255,255,0.25); background:rgba(255,255,255,0.12); color:#FFFFFF; border-radius:8px; padding:4px 10px; font-family:inherit; font-size:11.5px; font-weight:700; cursor:pointer; }" +
            ".rb-pdf-slide-bar button:hover:not(:disabled) { background:#0284C7; border-color:#38BDF8; }" +
            ".rb-pdf-slide-bar button:disabled { opacity:0.35; cursor:not-allowed; }" +
            ".rb-pdf-slide-stage { position:relative; width:100%; background:#F8FAFC; display:flex; align-items:center; justify-content:center; min-height:360px; overflow:hidden; }" +
            ".rb-pdf-slide-img { width:100%; height:auto; display:block; user-select:none; -webkit-user-drag:none; }";
        document.head.appendChild(st);
    }

    // =========================================================================
    // 2. UPLOAD GAMBAR KOMPRESI KE CLOUDINARY
    // =========================================================================
    async function uploadImageBlobToCloudinary(fileOrBlob, fileNameOpt) {
        var cfg = (window.tsDB && window.tsDB.get("config")) || {};
        var cl = cfg.cloudinary || {};
        var cloudName = cl.cloudName || "gftacjon";
        var uploadPreset = cl.uploadPreset || "trika_preset";

        var fd = new FormData();
        fd.append("file", fileOrBlob, fileNameOpt || ("rb_img_" + Date.now() + ".jpg"));
        fd.append("upload_preset", uploadPreset);

        var res = await fetch("https://api.cloudinary.com/v1_1/" + cloudName + "/image/upload", { method: "POST", body: fd });
        var data = await res.json().catch(function() { return {}; });
        if (!res.ok || !data || !data.secure_url) {
            throw new Error((data && data.error && data.error.message) ? data.error.message : ("HTTP " + res.status));
        }
        return data.secure_url;
    }

    function compressImageFile(fileBlob) {
        var isGif = (fileBlob.type === "image/gif");
        var isPng = (fileBlob.type === "image/png");
        return new Promise(function(resolve, reject) {
            var reader = new FileReader();
            reader.onload = function(ev) {
                if (isGif) return resolve({ blob: fileBlob, fallback: ev.target.result, ext: "gif" });
                var im = new Image();
                im.onload = function() {
                    var w = im.width || 1, h = im.height || 1, maxDim = 1280;
                    if (w > maxDim || h > maxDim) {
                        var r = Math.min(maxDim / w, maxDim / h);
                        w = Math.max(1, Math.round(w * r));
                        h = Math.max(1, Math.round(h * r));
                    }
                    var cvs = document.createElement("canvas");
                    cvs.width = w; cvs.height = h;
                    var ctx = cvs.getContext("2d");
                    if (!isPng) { ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, w, h); }
                    ctx.drawImage(im, 0, 0, w, h);
                    var mime = isPng ? "image/png" : "image/jpeg";
                    var fallback = cvs.toDataURL(mime, 0.82);
                    if (cvs.toBlob) {
                        cvs.toBlob(function(b) {
                            resolve({ blob: b || fileBlob, fallback: fallback, ext: isPng ? "png" : "jpg" });
                        }, mime, 0.84);
                    } else {
                        resolve({ blob: fileBlob, fallback: fallback, ext: isPng ? "png" : "jpg" });
                    }
                };
                im.onerror = function() { reject(new Error("Gambar tidak valid.")); };
                im.src = ev.target.result;
            };
            reader.onerror = function() { reject(new Error("Gagal membaca file.")); };
            reader.readAsDataURL(fileBlob);
        });
    }

    async function uploadCompressedImage(fileBlob) {
        var proc = await compressImageFile(fileBlob);
        if (navigator.onLine === false) return proc.fallback;
        try {
            return await uploadImageBlobToCloudinary(proc.blob, "rb_img_" + Date.now() + "." + proc.ext);
        } catch (e) {
            return proc.fallback;
        }
    }

    // =========================================================================
    // 3. KONTROL GAMBAR (RESIZE SUDUT, DRAG TAHAN KURSOR, COPY/PASTE)
    // =========================================================================
    function ensureImageOverlayEls() {
        injectProCss();
        var box = document.getElementById("rb-img-resizer-box");
        if (!box) {
            box = document.createElement("div");
            box.id = "rb-img-resizer-box";
            box.innerHTML =
                '<div class="rb-img-handle br" data-handle="br" title="Tarik sudut ini untuk mengubah ukuran gambar"></div>' +
                '<div class="rb-img-handle rm" data-handle="rm" title="Tarik tepi kanan untuk mengubah lebar gambar"></div>';
            document.body.appendChild(box);
            bindCornerResizeHandles(box);
        }
        var tb = document.getElementById("rb-img-toolbar");
        if (!tb) {
            tb = document.createElement("div");
            tb.id = "rb-img-toolbar";
            tb.innerHTML =
                '<button type="button" onclick="window.tsRbEditorPro.stepImgWidth(-40)" title="Perkecil">➖</button>' +
                '<span id="rb-img-w-lbl" style="color:#FDE047; font-weight:800; padding:0 4px;">320px</span>' +
                '<button type="button" onclick="window.tsRbEditorPro.stepImgWidth(40)" title="Perbesar">➕</button>' +
                '<button type="button" onclick="window.tsRbEditorPro.setImgLayout(\'inline\')">📝 Inline</button>' +
                '<button type="button" onclick="window.tsRbEditorPro.setImgLayout(\'left\')">◧ Kiri</button>' +
                '<button type="button" onclick="window.tsRbEditorPro.setImgLayout(\'right\')">◨ Kanan</button>' +
                '<button type="button" onclick="window.tsRbEditorPro.setImgLayout(\'center\')">≡ Tengah</button>' +
                '<button type="button" onclick="window.tsRbEditorPro.copySelectedImg()" style="color:#FDE047;">📋 Copy</button>' +
                '<button type="button" class="is-del" onclick="window.tsRbEditorPro.deleteSelectedImg()" title="Hapus Gambar">🗑️</button>';
            document.body.appendChild(tb);
        }
        return { box: box, tb: tb };
    }

    function positionImageOverlays() {
        if (!_selImg || !document.body.contains(_selImg)) { hideImageOverlays(); return; }
        var els = ensureImageOverlayEls();
        var rc = _selImg.getBoundingClientRect();

        els.box.style.display = "block";
        els.box.style.left = Math.round(rc.left) + "px";
        els.box.style.top = Math.round(rc.top) + "px";
        els.box.style.width = Math.round(rc.width) + "px";
        els.box.style.height = Math.round(rc.height) + "px";

        els.tb.style.display = "flex";
        var tbW = els.tb.offsetWidth || 430;
        var topY = rc.top - 42;
        if (topY < 8) topY = Math.min(window.innerHeight - 44, rc.bottom + 8);
        els.tb.style.left = Math.round(Math.max(8, Math.min(window.innerWidth - tbW - 8, rc.left))) + "px";
        els.tb.style.top = Math.round(topY) + "px";

        var lbl = document.getElementById("rb-img-w-lbl");
        if (lbl) lbl.textContent = Math.round(_selImg.offsetWidth || rc.width) + "px";
    }

    function hideImageOverlays() {
        _selImg = null;
        var box = document.getElementById("rb-img-resizer-box");
        var tb = document.getElementById("rb-img-toolbar");
        if (box) box.style.display = "none";
        if (tb) tb.style.display = "none";
    }

    function bindCornerResizeHandles(box) {
        box.addEventListener("pointerdown", function(ev) {
            var h = ev.target && ev.target.closest ? ev.target.closest(".rb-img-handle") : null;
            if (!h || !_selImg) return;
            ev.preventDefault();
            ev.stopPropagation();

            var img = _selImg;
            var host = img.closest(EDITABLE_SEL);
            var startX = ev.clientX;
            var startW = img.offsetWidth || 280;
            var zoomScale = getZoomScaleOfElement(img);
            var maxW = host ? Math.max(120, host.clientWidth - 8) : 1000;

            try { h.setPointerCapture(ev.pointerId); } catch (e) {}

            function onMove(mv) {
                mv.preventDefault();
                var dxLogical = (mv.clientX - startX) / zoomScale;
                var nextW = Math.max(48, Math.min(maxW, Math.round(startW + dxLogical)));
                img.removeAttribute("height");
                img.style.width = nextW + "px";
                img.style.height = "auto";
                img.style.maxWidth = "100%";
                positionImageOverlays();
            }

            function onUp(upEv) {
                try { h.releasePointerCapture(upEv.pointerId); } catch (e) {}
                document.removeEventListener("pointermove", onMove, true);
                document.removeEventListener("pointerup", onUp, true);
                document.removeEventListener("pointercancel", onUp, true);
                notifyEditableChanged(host);
            }

            document.addEventListener("pointermove", onMove, true);
            document.addEventListener("pointerup", onUp, true);
            document.addEventListener("pointercancel", onUp, true);
        });
    }

    // Geser gambar secara langsung dengan menahan kursor (Live-Reflow Drag)
    function startHoldDragImage(e, img) {
        if (!isEditableImage(img)) return;
        if (e.button !== undefined && e.button !== 0 && e.pointerType === "mouse") return;
        var origHost = img.closest(EDITABLE_SEL);
        if (!origHost) return;

        var startX = e.clientX, startY = e.clientY;
        var dragging = false;
        var lastMoveTs = 0;

        function onMove(ev) {
            if (!dragging) {
                if (Math.hypot(ev.clientX - startX, ev.clientY - startY) < 6) return;
                dragging = true;
                img.classList.add("rb-img-dragging");
                var box = document.getElementById("rb-img-resizer-box");
                var tb = document.getElementById("rb-img-toolbar");
                if (box) box.style.display = "none";
                if (tb) tb.style.display = "none";
            }
            ev.preventDefault();
            var now = Date.now();
            if (now - lastMoveTs < 28) return;
            lastMoveTs = now;

            var prevPE = img.style.pointerEvents;
            img.style.pointerEvents = "none";
            var rng = getCaretRangeFromPoint(ev.clientX, ev.clientY);
            img.style.pointerEvents = prevPE;

            if (!rng || !rng.startContainer) return;
            var node = rng.startContainer;
            var el = node.nodeType === 3 ? node.parentElement : node;
            var targetHost = el && el.closest ? el.closest(EDITABLE_SEL) : null;
            if (!targetHost) return;
            if (el === img || img.contains(el)) return;
            if (el.closest("[contenteditable='false'], button, canvas")) return;

            if (node === img.parentNode) {
                var idxImg = Array.prototype.indexOf.call(node.childNodes, img);
                if (rng.startOffset === idxImg || rng.startOffset === idxImg + 1) return;
            }
            try {
                rng.collapse(true);
                rng.insertNode(img);
            } catch (err) {}
        }

        function onUp() {
            document.removeEventListener("pointermove", onMove, true);
            document.removeEventListener("pointerup", onUp, true);
            document.removeEventListener("pointercancel", onUp, true);
            if (dragging) {
                img.classList.remove("rb-img-dragging");
                _justDraggedImgTs = Date.now();
                _selImg = img;
                var newHost = img.closest(EDITABLE_SEL);
                _lastHostEditable = newHost || origHost;
                positionImageOverlays();
                notifyEditableChanged(origHost);
                if (newHost && newHost !== origHost) notifyEditableChanged(newHost);
            }
        }

        document.addEventListener("pointermove", onMove, true);
        document.addEventListener("pointerup", onUp, true);
        document.addEventListener("pointercancel", onUp, true);
    }

    function insertImageUrlIntoEditable(ed, url, widthOpt, styleOpt) {
        if (!ed || !url) return;
        var img = document.createElement("img");
        img.src = url;
        img.alt = "Gambar";
        if (styleOpt) {
            img.setAttribute("style", styleOpt);
        } else {
            img.style.cssText = "width:" + (widthOpt || "340px") + "; max-width:100%; height:auto; display:inline-block; vertical-align:middle; margin:6px 8px; border-radius:6px;";
        }

        var sel = window.getSelection();
        if (sel && sel.rangeCount > 0 && ed.contains(sel.getRangeAt(0).commonAncestorContainer)) {
            var rng = sel.getRangeAt(0);
            rng.deleteContents();
            rng.insertNode(img);
            rng.setStartAfter(img);
            rng.collapse(true);
            sel.removeAllRanges();
            sel.addRange(rng);
        } else if (_selImg && ed.contains(_selImg) && _selImg.parentNode) {
            _selImg.parentNode.insertBefore(img, _selImg.nextSibling);
        } else {
            ed.appendChild(img);
        }

        _selImg = img;
        _lastHostEditable = ed;
        positionImageOverlays();
        notifyEditableChanged(ed);
    }

    // =========================================================================
    // 4. KONTROL TABEL BEBAS RESIZE (KOLOM, BARIS, & SUDUT KANAN-BAWAH)
    // =========================================================================
    function ensureTableUiEls() {
        injectProCss();
        var tb = document.getElementById("rb-tbl-toolbar");
        if (!tb) {
            tb = document.createElement("div");
            tb.id = "rb-tbl-toolbar";
            tb.innerHTML =
                '<button type="button" onclick="window.tsRbEditorPro.addTableRow()" title="Tambah Baris">+ Baris</button>' +
                '<button type="button" onclick="window.tsRbEditorPro.addTableCol()" title="Tambah Kolom">+ Kolom</button>' +
                '<button type="button" onclick="window.tsRbEditorPro.delTableRow()" title="Hapus Baris">− Baris</button>' +
                '<button type="button" onclick="window.tsRbEditorPro.delTableCol()" title="Hapus Kolom">− Kolom</button>' +
                '<button type="button" class="rb-tbl-swatch" style="background:#FFFFFF;" title="Putih" onclick="window.tsRbEditorPro.colorTableCells(\'#FFFFFF\')"></button>' +
                '<button type="button" class="rb-tbl-swatch" style="background:#FEF3C7;" title="Kuning" onclick="window.tsRbEditorPro.colorTableCells(\'#FEF3C7\')"></button>' +
                '<button type="button" class="rb-tbl-swatch" style="background:#E0F2FE;" title="Biru" onclick="window.tsRbEditorPro.colorTableCells(\'#E0F2FE\')"></button>' +
                '<button type="button" class="rb-tbl-swatch" style="background:#DCFCE7;" title="Hijau" onclick="window.tsRbEditorPro.colorTableCells(\'#DCFCE7\')"></button>' +
                '<button type="button" onclick="window.tsRbEditorPro.toggleTableFullWidth()" title="Toggle 100% / Bebas">⬌ 100%</button>' +
                '<button type="button" class="is-del" onclick="window.tsRbEditorPro.deleteWholeTable()" title="Hapus Tabel">🗑️</button>';
            document.body.appendChild(tb);
        }
        var handle = document.getElementById("rb-tbl-resizer");
        if (!handle) {
            handle = document.createElement("div");
            handle.id = "rb-tbl-resizer";
            handle.title = "Tarik sudut ini untuk mengatur lebar & panjang tabel secara bebas";
            document.body.appendChild(handle);
            bindTableCornerResizer(handle);
        }
        return { tb: tb, handle: handle };
    }

    function positionTableUi(cellOrTable) {
        var tbl = cellOrTable && (cellOrTable.tagName === "TABLE" ? cellOrTable : cellOrTable.closest("table"));
        if (!tbl || !document.body.contains(tbl)) { hideTableUi(); return; }
        _activeTable = tbl;
        var els = ensureTableUiEls();
        var rc = tbl.getBoundingClientRect();

        els.tb.style.display = "flex";
        var tbW = els.tb.offsetWidth || 440;
        var topY = rc.top - 40;
        if (topY < 8) topY = Math.min(window.innerHeight - 44, rc.bottom + 8);
        els.tb.style.top = Math.round(topY) + "px";
        els.tb.style.left = Math.round(Math.max(8, Math.min(window.innerWidth - tbW - 8, rc.left))) + "px";

        els.handle.style.display = "block";
        els.handle.style.left = Math.round(rc.right - 8) + "px";
        els.handle.style.top = Math.round(rc.bottom - 8) + "px";
    }

    function hideTableUi() {
        var tb = document.getElementById("rb-tbl-toolbar");
        var handle = document.getElementById("rb-tbl-resizer");
        if (tb) tb.style.display = "none";
        if (handle) handle.style.display = "none";
        _activeCell = null;
        _activeTable = null;
        clearCellSelection();
    }

    function bindTableCornerResizer(handle) {
        handle.addEventListener("pointerdown", function(ev) {
            if (!_activeTable || !document.body.contains(_activeTable)) return;
            ev.preventDefault();
            ev.stopPropagation();

            var tbl = _activeTable;
            var host = tbl.closest(".rb-a4-editable");
            var zoom = getZoomScaleOfElement(tbl);
            var startX = ev.clientX, startY = ev.clientY;
            var startW = tbl.offsetWidth || 360;
            var startH = tbl.offsetHeight || 120;
            var maxW = host ? Math.max(180, host.clientWidth - 4) : 1000;
            var rowCount = Math.max(1, tbl.rows.length);

            // Kunci rasio kolom saat mulai resize menyeluruh
            var firstRow = tbl.rows[0];
            var colRatios = firstRow ? Array.from(firstRow.cells).map(function(c) { return (c.offsetWidth || 80) / Math.max(1, startW); }) : [];

            try { handle.setPointerCapture(ev.pointerId); } catch (e) {}

            function onMove(mv) {
                mv.preventDefault();
                var nextW = Math.max(140, Math.min(maxW, Math.round(startW + (mv.clientX - startX) / zoom)));
                var nextH = Math.max(rowCount * 26, Math.round(startH + (mv.clientY - startY) / zoom));
                tbl.style.tableLayout = "fixed";
                tbl.style.width = nextW + "px";
                var perRowH = Math.max(26, Math.round(nextH / rowCount));
                Array.from(tbl.rows).forEach(function(tr) {
                    tr.style.height = perRowH + "px";
                    colRatios.forEach(function(r, cIdx) {
                        if (tr.cells[cIdx]) tr.cells[cIdx].style.width = Math.max(40, Math.round(nextW * r)) + "px";
                    });
                });
                positionTableUi(tbl);
            }

            function onUp(upEv) {
                try { handle.releasePointerCapture(upEv.pointerId); } catch (e) {}
                document.removeEventListener("pointermove", onMove, true);
                document.removeEventListener("pointerup", onUp, true);
                document.removeEventListener("pointercancel", onUp, true);
                notifyEditableChanged(host);
            }

            document.addEventListener("pointermove", onMove, true);
            document.addEventListener("pointerup", onUp, true);
            document.addEventListener("pointercancel", onUp, true);
        });
    }

    function clearCellSelection() {
        document.querySelectorAll(".rb-a4-editable td.rb-td-sel, .rb-a4-editable th.rb-td-sel").forEach(function(c) {
            c.classList.remove("rb-td-sel");
        });
        _selCells = [];
    }

    function selectCellRange(table, cellA, cellB) {
        if (!table || !cellA || !cellB) return;
        var r1 = Math.min(cellA.parentElement.rowIndex, cellB.parentElement.rowIndex);
        var r2 = Math.max(cellA.parentElement.rowIndex, cellB.parentElement.rowIndex);
        var c1 = Math.min(cellA.cellIndex, cellB.cellIndex);
        var c2 = Math.max(cellA.cellIndex, cellB.cellIndex);
        clearCellSelection();
        for (var r = r1; r <= r2; r++) {
            var row = table.rows[r];
            if (!row) continue;
            for (var c = c1; c <= c2; c++) {
                if (row.cells[c]) { row.cells[c].classList.add("rb-td-sel"); _selCells.push(row.cells[c]); }
            }
        }
    }

    function extractClipboardTableMatrix(clip) {
        if (!clip) return null;
        var html = clip.getData("text/html") || "";
        var plain = clip.getData("text/plain") || "";
        if (html && /<table[\s>]/i.test(html)) {
            var tmp = document.createElement("div");
            tmp.innerHTML = html;
            var tbl = tmp.querySelector("table");
            if (tbl && tbl.rows.length > 0) {
                var rows = Array.from(tbl.rows).map(function(tr) {
                    return Array.from(tr.cells).map(function(c) {
                        var t = (c.textContent || "").trim();
                        return t ? t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;") : "<br>";
                    });
                }).filter(function(r) { return r.length > 0; });
                if (rows.length > 0) return rows;
            }
        }
        if (plain && plain.indexOf("\t") !== -1) {
            var lines = plain.replace(/\r\n/g, "\n").split("\n").filter(function(l) { return l.trim() !== ""; });
            if (lines.length > 0) {
                return lines.map(function(l) {
                    return l.split("\t").map(function(c) {
                        var t = c.trim();
                        return t ? t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;") : "<br>";
                    });
                });
            }
        }
        return null;
    }

    // =========================================================================
    // 5. KONVERTER PDF -> SLIDE GAMBAR (PDF.JS + CLOUDINARY JPG)
    // =========================================================================
    function ensurePdfJsReady() {
        if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
        if (_pdfJsPromise) return _pdfJsPromise;
        _pdfJsPromise = new Promise(function(resolve, reject) {
            var s = document.createElement("script");
            s.src = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
            s.onload = function() {
                if (window.pdfjsLib) {
                    window.pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
                    resolve(window.pdfjsLib);
                } else reject(new Error("PDF.js gagal dimuat."));
            };
            s.onerror = function() { reject(new Error("Gagal memuat mesin PDF.js.")); };
            document.head.appendChild(s);
        });
        return _pdfJsPromise;
    }

    async function convertPdfToSlides(file, onProgress) {
        if (onProgress) onProgress("⏳ Memuat mesin pembaca PDF...");
        var pdfjs = await ensurePdfJsReady();
        var buf = await file.arrayBuffer();
        var pdfDoc = await pdfjs.getDocument({ data: buf }).promise;
        var total = Math.min(pdfDoc.numPages, 40);
        var slides = [];

        for (var p = 1; p <= total; p++) {
            if (onProgress) onProgress("⏳ Mengonversi & mengunggah halaman " + p + " / " + total + "...");
            var page = await pdfDoc.getPage(p);
            var vp1 = page.getViewport({ scale: 1 });
            var scale = Math.min(2.2, Math.max(1.4, 1500 / Math.max(1, vp1.width)));
            var vp = page.getViewport({ scale: scale });

            var cvs = document.createElement("canvas");
            cvs.width = Math.round(vp.width);
            cvs.height = Math.round(vp.height);
            var ctx = cvs.getContext("2d");
            ctx.fillStyle = "#ffffff";
            ctx.fillRect(0, 0, cvs.width, cvs.height);
            await page.render({ canvasContext: ctx, viewport: vp }).promise;

            var blob = await new Promise(function(res) { cvs.toBlob(res, "image/jpeg", 0.84); });
            var url = await uploadImageBlobToCloudinary(blob, "pdf_slide_" + Date.now() + "_p" + p + ".jpg");
            slides.push({ bg: url, drawing: "" });
        }

        return { title: String(file.name || "Materi PDF").replace(/\.pdf$/i, ""), totalOriginal: pdfDoc.numPages, slides: slides };
    }

    // =========================================================================
    // 6. EVENT LISTENERS GLOBAL (DRAG GAMBAR, COPY/PASTE, & TABEL BEBAS)
    // =========================================================================
    document.addEventListener("dragstart", function(e) {
        if (e.target && e.target.tagName === "IMG" && isEditableImage(e.target)) e.preventDefault();
    }, true);

    document.addEventListener("pointerdown", function(e) {
        if (e.target && e.target.tagName === "IMG" && isEditableImage(e.target)) {
            startHoldDragImage(e, e.target);
        }
    }, true);

    document.addEventListener("click", function(e) {
        if (e.target && e.target.tagName === "IMG" && isEditableImage(e.target)) {
            _selImg = e.target;
            _lastHostEditable = e.target.closest(EDITABLE_SEL);
            positionImageOverlays();
        } else if (!e.target.closest("#rb-img-toolbar") && !e.target.closest("#rb-img-resizer-box")) {
            if (Date.now() - _justDraggedImgTs < 240) return;
            hideImageOverlays();
        }
    });

    // Copy Gambar (Ctrl/Cmd+C)
    document.addEventListener("copy", function(e) {
        if (!_selImg || !document.body.contains(_selImg)) return;
        var selTxt = window.getSelection ? window.getSelection().toString().trim() : "";
        if (selTxt.length > 0) return;
        var src = _selImg.currentSrc || _selImg.src || "";
        if (!src) return;
        _copiedImgSrc = src;
        _copiedImgWidth = _selImg.style.width || (_selImg.offsetWidth + "px");
        _copiedImgStyle = _selImg.getAttribute("style") || "";
        e.preventDefault();
        if (e.clipboardData) {
            e.clipboardData.setData("text/html", _selImg.outerHTML);
            e.clipboardData.setData("text/plain", src);
        }
        if (window.tsApp) window.tsApp.toast("📋 Gambar disalin! Tekan Ctrl/Cmd+V untuk menempel.", "success");
    });

    // Paste Cerdas (File Gambar, Gambar Hasil Copy Ctrl/Cmd+C, & Tabel Word/Excel)
    document.addEventListener("paste", function(e) {
        var ed = e.target && e.target.closest ? e.target.closest(EDITABLE_SEL) : null;
        if (!ed && _selImg && document.body.contains(_selImg)) ed = _selImg.closest(EDITABLE_SEL);
        if (!ed) return;
        var clip = e.clipboardData || window.clipboardData;
        if (!clip) return;

        // 1. Paste File Gambar (Screenshot / Copy dari luar browser)
        var items = clip.items || [];
        for (var i = 0; i < items.length; i++) {
            var it = items[i];
            if (it && it.kind === "file" && it.type && it.type.indexOf("image/") === 0) {
                e.preventDefault();
                e.stopPropagation();
                var blob = it.getAsFile();
                if (!blob) return;

                var ph = document.createElement("span");
                ph.setAttribute("contenteditable", "false");
                ph.style.cssText = "display:inline-block; padding:3px 10px; background:#E0F2FE; color:#0369A1; border:1px dashed #38BDF8; border-radius:6px; font-size:12px; font-weight:700;";
                ph.textContent = "⏳ Mengunggah gambar...";

                var sel = window.getSelection();
                if (sel && sel.rangeCount > 0 && ed.contains(sel.getRangeAt(0).commonAncestorContainer)) {
                    var rng = sel.getRangeAt(0);
                    rng.deleteContents();
                    rng.insertNode(ph);
                } else {
                    ed.appendChild(ph);
                }

                uploadCompressedImage(blob).then(function(url) {
                    var img = document.createElement("img");
                    img.src = url;
                    img.alt = "Gambar";
                    img.style.cssText = "width:340px; max-width:100%; height:auto; display:inline-block; vertical-align:middle; margin:6px 8px; border-radius:6px;";
                    if (ph.parentNode) ph.parentNode.replaceChild(img, ph);
                    else ed.appendChild(img);
                    _selImg = img;
                    _lastHostEditable = ed;
                    positionImageOverlays();
                    notifyEditableChanged(ed);
                    if (window.tsApp) window.tsApp.toast("🖼️ Gambar berhasil ditempel!", "success");
                }).catch(function() {
                    if (ph.parentNode) ph.remove();
                });
                return;
            }
        }

        // 2. Paste Gambar Hasil Copy Internal / HTML <img> (Ctrl/Cmd+C -> Ctrl/Cmd+V)
        var htmlClip = clip.getData("text/html") || "";
        var plainClip = (clip.getData("text/plain") || "").trim();
        if (htmlClip && /<img[\s>]/i.test(htmlClip) && (!plainClip || plainClip === _copiedImgSrc || /^https?:\/\//i.test(plainClip))) {
            var holder = document.createElement("div");
            holder.innerHTML = htmlClip;
            var pastedIm = holder.querySelector("img");
            if (pastedIm && pastedIm.src) {
                e.preventDefault();
                e.stopPropagation();
                insertImageUrlIntoEditable(ed, pastedIm.src, pastedIm.style.width || _copiedImgWidth || "340px", pastedIm.getAttribute("style") || _copiedImgStyle);
                return;
            }
        } else if (_copiedImgSrc && (!plainClip || plainClip === _copiedImgSrc)) {
            e.preventDefault();
            e.stopPropagation();
            insertImageUrlIntoEditable(ed, _copiedImgSrc, _copiedImgWidth || "340px", _copiedImgStyle);
            return;
        }

        // 3. Paste Tabel dari Word / Excel (khusus di Content Block A4)
        if (ed.classList.contains("rb-a4-editable")) {
            var matrix = extractClipboardTableMatrix(clip);
            if (matrix && matrix.length > 0) {
                e.preventDefault();
                var maxCols = Math.max.apply(null, matrix.map(function(r) { return r.length; }));
                var htmlTbl = '<table style="width:auto;"><tbody>' + matrix.map(function(r, rIdx) {
                    var tag = rIdx === 0 && matrix.length > 1 ? "th" : "td";
                    var tds = "";
                    for (var c = 0; c < maxCols; c++) tds += '<' + tag + ' style="width:120px;">' + (r[c] || "<br>") + "</" + tag + ">";
                    return "<tr>" + tds + "</tr>";
                }).join("") + '</tbody></table><p><br></p>';
                document.execCommand("insertHTML", false, htmlTbl);
                notifyEditableChanged(ed);
            }
        }
    }, true);

    // Resize Kolom & Baris Tabel Secara Bebas (Tidak Terkunci 100%)
    document.addEventListener("mousemove", function(e) {
        if (_resizingCol) {
            var dx = (e.clientX - _resizingCol.startX) / _resizingCol.zoom;
            var nextW = Math.max(44, Math.round(_resizingCol.startW + dx));
            _resizingCol.table.style.tableLayout = "fixed";
            _resizingCol.table.style.width = "auto";
            Array.from(_resizingCol.table.rows).forEach(function(tr) {
                if (tr.cells[_resizingCol.colIdx]) tr.cells[_resizingCol.colIdx].style.width = nextW + "px";
            });
            positionTableUi(_resizingCol.table);
            return;
        }
        if (_resizingRow) {
            var dy = (e.clientY - _resizingRow.startY) / _resizingRow.zoom;
            _resizingRow.row.style.height = Math.max(26, Math.round(_resizingRow.startH + dy)) + "px";
            positionTableUi(_resizingRow.table);
            return;
        }
        if (_isDragSelCells && _startSelCell) {
            var ovCell = e.target && e.target.closest ? e.target.closest("td, th") : null;
            if (ovCell && ovCell !== _startSelCell && ovCell.closest("table") === _startSelCell.closest("table")) {
                selectCellRange(ovCell.closest("table"), _startSelCell, ovCell);
            }
            return;
        }

        var cell = e.target && e.target.closest ? e.target.closest(".rb-a4-editable[contenteditable='true'] td, .rb-a4-editable[contenteditable='true'] th") : null;
        if (!cell) return;
        var rc = cell.getBoundingClientRect();
        if (rc.right - e.clientX <= 7) cell.style.cursor = "col-resize";
        else if (rc.bottom - e.clientY <= 6) cell.style.cursor = "row-resize";
        else cell.style.cursor = "text";
    }, { passive: true });

    document.addEventListener("mousedown", function(e) {
        var cell = e.target && e.target.closest ? e.target.closest(".rb-a4-editable[contenteditable='true'] td, .rb-a4-editable[contenteditable='true'] th") : null;
        if (cell) {
            var tbl = cell.closest("table");
            _activeCell = cell;
            positionTableUi(tbl);

            var rc = cell.getBoundingClientRect();
            var zoom = getZoomScaleOfElement(tbl);
            if (rc.right - e.clientX <= 7) {
                e.preventDefault();
                // Bekukan lebar setiap kolom dalam px dulu agar hanya kolom ini yang memanjang/memendek
                Array.from(tbl.rows).forEach(function(tr) {
                    Array.from(tr.cells).forEach(function(c) {
                        if (!c.style.width) c.style.width = Math.max(44, Math.round(c.offsetWidth)) + "px";
                    });
                });
                _resizingCol = { table: tbl, colIdx: cell.cellIndex, startX: e.clientX, startW: cell.offsetWidth, zoom: zoom };
                return;
            }
            if (rc.bottom - e.clientY <= 6) {
                e.preventDefault();
                _resizingRow = { table: tbl, row: cell.parentElement, startY: e.clientY, startH: cell.parentElement.offsetHeight, zoom: zoom };
                return;
            }
            clearCellSelection();
            _isDragSelCells = true;
            _startSelCell = cell;
            return;
        }
        if (!e.target.closest("#rb-tbl-toolbar") && !e.target.closest("#rb-tbl-resizer")) hideTableUi();
    });

    document.addEventListener("mouseup", function() {
        if (_resizingCol) {
            var edC = _resizingCol.table.closest(".rb-a4-editable");
            _resizingCol = null;
            notifyEditableChanged(edC);
        }
        if (_resizingRow) {
            var edR = _resizingRow.table.closest(".rb-a4-editable");
            _resizingRow = null;
            notifyEditableChanged(edR);
        }
        _isDragSelCells = false;
        _startSelCell = null;
    });

    // Pinch 2 jari di layar sentuh
    document.addEventListener("touchstart", function(e) {
        if (!_selImg || !e.touches || e.touches.length !== 2) return;
        var dx = e.touches[0].clientX - e.touches[1].clientX;
        var dy = e.touches[0].clientY - e.touches[1].clientY;
        _pinchImgState = { dist: Math.hypot(dx, dy) || 1, startW: _selImg.offsetWidth || 280 };
    }, { passive: true });

    document.addEventListener("touchmove", function(e) {
        if (!_pinchImgState || !_selImg || !e.touches || e.touches.length !== 2) return;
        e.preventDefault();
        var dx = e.touches[0].clientX - e.touches[1].clientX;
        var dy = e.touches[0].clientY - e.touches[1].clientY;
        var host = _selImg.closest(EDITABLE_SEL);
        var maxW = host ? Math.max(120, host.clientWidth - 8) : 1000;
        var nextW = Math.max(48, Math.min(maxW, Math.round(_pinchImgState.startW * ((Math.hypot(dx, dy) || 1) / _pinchImgState.dist))));
        _selImg.style.width = nextW + "px";
        _selImg.style.height = "auto";
        positionImageOverlays();
    }, { passive: false });

    document.addEventListener("touchend", function() {
        if (_pinchImgState && _selImg) notifyEditableChanged(_selImg.closest(EDITABLE_SEL));
        _pinchImgState = null;
    });

    document.addEventListener("keydown", function(e) {
        if ((e.key === "Delete" || e.key === "Backspace") && _selImg && document.body.contains(_selImg)) {
            var aTag = document.activeElement ? document.activeElement.tagName : "";
            if (aTag !== "INPUT" && aTag !== "TEXTAREA") {
                e.preventDefault();
                window.tsRbEditorPro.deleteSelectedImg();
                return;
            }
        }
        if (e.key === "Tab") {
            var sel = window.getSelection();
            if (!sel || sel.rangeCount === 0) return;
            var nd = sel.anchorNode;
            var el = nd && nd.nodeType === 3 ? nd.parentElement : nd;
            var cell = el && el.closest ? el.closest(".rb-a4-editable[contenteditable='true'] td, .rb-a4-editable[contenteditable='true'] th") : null;
            if (!cell) return;
            e.preventDefault();
            var tbl = cell.closest("table");
            var all = Array.from(tbl.querySelectorAll("th, td"));
            var pos = all.indexOf(cell);
            var target = e.shiftKey ? all[pos - 1] : all[pos + 1];
            if (!target && !e.shiftKey) {
                _activeCell = cell;
                window.tsRbEditorPro.addTableRow();
                all = Array.from(tbl.querySelectorAll("th, td"));
                target = all[pos + 1];
            }
            if (target) {
                _activeCell = target;
                var r = document.createRange();
                r.selectNodeContents(target);
                r.collapse(false);
                sel.removeAllRanges();
                sel.addRange(r);
                positionTableUi(tbl);
            }
        }
    });

    window.addEventListener("scroll", function() {
        if (_selImg) positionImageOverlays();
        if (_activeTable && document.body.contains(_activeTable)) positionTableUi(_activeTable);
    }, { capture: true, passive: true });

    window.addEventListener("resize", function() {
        if (_selImg) positionImageOverlays();
        if (_activeTable && document.body.contains(_activeTable)) positionTableUi(_activeTable);
    });

    window.tsRbEditorPro = {
        convertPdfToSlides: convertPdfToSlides,
        uploadCompressedImage: uploadCompressedImage,
        hideImageOverlays: hideImageOverlays,

        stepImgWidth: function(delta) {
            if (!_selImg) return;
            var host = _selImg.closest(EDITABLE_SEL);
            var maxW = host ? Math.max(120, host.clientWidth - 8) : 1000;
            _selImg.style.width = Math.max(48, Math.min(maxW, (_selImg.offsetWidth || 280) + delta)) + "px";
            _selImg.style.height = "auto";
            positionImageOverlays();
            notifyEditableChanged(host);
        },

        setImgLayout: function(mode) {
            if (!_selImg) return;
            var img = _selImg;
            var host = img.closest(EDITABLE_SEL);
            img.style.height = "auto";
            img.style.maxWidth = "100%";
            if (mode === "inline") { img.style.float = "none"; img.style.display = "inline-block"; img.style.verticalAlign = "middle"; img.style.margin = "4px 8px"; }
            else if (mode === "left") { img.style.display = "inline-block"; img.style.float = "left"; img.style.margin = "4px 16px 8px 0"; }
            else if (mode === "right") { img.style.display = "inline-block"; img.style.float = "right"; img.style.margin = "4px 0 8px 16px"; }
            else { img.style.float = "none"; img.style.display = "block"; img.style.margin = "12px auto"; }
            positionImageOverlays();
            notifyEditableChanged(host);
        },

        copySelectedImg: function() {
            if (!_selImg) return;
            _copiedImgSrc = _selImg.currentSrc || _selImg.src;
            _copiedImgWidth = _selImg.style.width || (_selImg.offsetWidth + "px");
            _copiedImgStyle = _selImg.getAttribute("style") || "";
            if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(_copiedImgSrc).catch(function() {});
            if (window.tsApp) window.tsApp.toast("📋 Gambar disalin! Tekan Ctrl/Cmd+V untuk menempel.", "success");
        },

        deleteSelectedImg: function() {
            if (!_selImg) return;
            var host = _selImg.closest(EDITABLE_SEL);
            _selImg.remove();
            hideImageOverlays();
            notifyEditableChanged(host);
        },

        addTableRow: function() {
            if (!_activeCell) return;
            var row = _activeCell.parentElement;
            var tbl = row.closest("table");
            var newRow = document.createElement("tr");
            for (var i = 0; i < row.cells.length; i++) {
                var td = document.createElement("td");
                if (row.cells[i].style.width) td.style.width = row.cells[i].style.width;
                td.innerHTML = "<br>";
                newRow.appendChild(td);
            }
            if (row.nextSibling) row.parentElement.insertBefore(newRow, row.nextSibling);
            else row.parentElement.appendChild(newRow);
            notifyEditableChanged(tbl.closest(".rb-a4-editable"));
            positionTableUi(tbl);
        },

        addTableCol: function() {
            if (!_activeCell) return;
            var tbl = _activeCell.closest("table");
            var cIdx = _activeCell.cellIndex;
            Array.from(tbl.rows).forEach(function(tr, rIdx) {
                var isTh = rIdx === 0 && tr.cells[0] && tr.cells[0].tagName === "TH";
                var cell = document.createElement(isTh ? "th" : "td");
                cell.style.width = "120px";
                cell.innerHTML = "<br>";
                if (cIdx + 1 < tr.cells.length) tr.insertBefore(cell, tr.cells[cIdx + 1]);
                else tr.appendChild(cell);
            });
            notifyEditableChanged(tbl.closest(".rb-a4-editable"));
            positionTableUi(tbl);
        },

        delTableRow: function() {
            if (!_activeCell) return;
            var tr = _activeCell.parentElement;
            var tbl = tr.closest("table");
            if (tbl.rows.length <= 1) { this.deleteWholeTable(); return; }
            var ed = tbl.closest(".rb-a4-editable");
            tr.remove();
            hideTableUi();
            notifyEditableChanged(ed);
        },

        delTableCol: function() {
            if (!_activeCell) return;
            var tbl = _activeCell.closest("table");
            var cIdx = _activeCell.cellIndex;
            if (tbl.rows[0] && tbl.rows[0].cells.length <= 1) { this.deleteWholeTable(); return; }
            var ed = tbl.closest(".rb-a4-editable");
            Array.from(tbl.rows).forEach(function(r) { if (r.cells.length > cIdx) r.deleteCell(cIdx); });
            hideTableUi();
            notifyEditableChanged(ed);
        },

        colorTableCells: function(hex) {
            var targets = _selCells.length > 0 ? _selCells : (_activeCell ? [_activeCell] : []);
            if (targets.length === 0) return;
            var ed = targets[0].closest(".rb-a4-editable");
            targets.forEach(function(c) { c.style.backgroundColor = hex; });
            notifyEditableChanged(ed);
        },

        toggleTableFullWidth: function() {
            if (!_activeTable) return;
            var tbl = _activeTable;
            tbl.style.width = (tbl.style.width === "100%") ? "auto" : "100%";
            notifyEditableChanged(tbl.closest(".rb-a4-editable"));
            positionTableUi(tbl);
        },

        deleteWholeTable: function() {
            if (!_activeTable) return;
            var tbl = _activeTable;
            var ed = tbl.closest(".rb-a4-editable");
            tbl.remove();
            hideTableUi();
            notifyEditableChanged(ed);
        }
    };

    document.addEventListener("DOMContentLoaded", injectProCss);
})();