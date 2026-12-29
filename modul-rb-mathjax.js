/* =========================================================================
   TRIKA SENTIA — MESIN MATHJAX / LATEX KHUSUS RUANG BELAJAR (v4)
   File: modul-rb-mathjax.js
   - Mendukung Cmd+A / Ctrl+A untuk memblok seluruh isi termasuk rumus LaTeX
     (disertai sorotan biru & hapus bersih saat menekan Backspace/Delete)
   - Mendukung blok multi-baris & campur teks biasa + banyak rumus $...$
   - Tanpa kotak/background, anti auto-enter, anti rusak rata tengah/kanan
   - Klik 2x pada rumus di Mode Edit -> kembali jadi teks mentah untuk diedit
   - Auto-serialize bersih ke DB (simpan \(...\) ringan, bukan DOM MathJax)
   ========================================================================= */

(function() {
    "use strict";

    var _mjPromise = null;
    var _typesetTimer = null;
    var _pendingNodes = [];
    var LATEX_DETECT_RE = /\$\$|\\\(|\\\[|\$[^\s$][^$]{0,180}\$/;
    var INLINE_DELIM_RE = /(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|\$[^\s$](?:[^$]*[^\s$])?\$)/g;

    function esc(s) {
        return String(s === undefined || s === null ? "" : s)
            .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    }

    function stripDelimiters(rawLatex) {
        return String(rawLatex || "").trim()
            .replace(/^\$\$|\$\$$/g, "")
            .replace(/^\$|\$$/g, "")
            .replace(/^\\\(|\\\)$/g, "")
            .replace(/^\\\[|\\\]$/g, "")
            .trim();
    }

    function injectMathCss() {
        var old = document.getElementById("ts-rb-mathjax-css");
        if (old) old.remove();
        var st = document.createElement("style");
        st.id = "ts-rb-mathjax-css";
        st.textContent =
            ".rb-latex-inline {" +
                "display: inline-block;" +
                "background: transparent !important;" +
                "border: none !important;" +
                "padding: 0 !important;" +
                "margin: 0 2px;" +
                "vertical-align: baseline;" +
                "white-space: nowrap;" +
                "line-height: normal;" +
                "box-shadow: none !important;" +
                "user-select: text !important;" +
                "-webkit-user-select: text !important;" +
            "}" +
            ".rb-a4-editable[contenteditable='true'] .rb-latex-inline {" +
                "cursor: pointer;" +
                "border-radius: 4px;" +
            "}" +
            ".rb-a4-editable[contenteditable='true'] .rb-latex-inline:hover {" +
                "background: rgba(56, 189, 248, 0.14) !important;" +
            "}" +
            ".rb-latex-block {" +
                "display: block;" +
                "text-align: center;" +
                "background: transparent !important;" +
                "border: none !important;" +
                "padding: 4px 0 !important;" +
                "margin: 6px 0;" +
                "box-shadow: none !important;" +
                "user-select: text !important;" +
                "-webkit-user-select: text !important;" +
            "}" +
            ".rb-a4-editable[contenteditable='true'] .rb-latex-block {" +
                "cursor: pointer;" +
                "border-radius: 6px;" +
            "}" +
            ".rb-a4-editable[contenteditable='true'] .rb-latex-block:hover {" +
                "background: rgba(56, 189, 248, 0.10) !important;" +
            "}" +
            ".rb-latex-inline.is-mj-selected, .rb-latex-block.is-mj-selected {" +
                "background: rgba(59, 130, 246, 0.28) !important;" +
                "border-radius: 4px !important;" +
                "box-shadow: 0 0 0 1px rgba(59, 130, 246, 0.35) !important;" +
            "}" +
            "mjx-container[jax='CHTML'] {" +
                "user-select: text !important;" +
                "-webkit-user-select: text !important;" +
            "}" +
            "mjx-container[jax='CHTML']:not([display='true']) {" +
                "display: inline-block !important;" +
                "overflow: visible !important;" +
                "max-width: none !important;" +
                "margin: 0 !important;" +
            "}" +
            "mjx-container[jax='CHTML'][display='true'] {" +
                "display: block !important;" +
                "max-width: 100%;" +
                "overflow-x: auto;" +
                "overflow-y: hidden;" +
                "margin: 6px 0 !important;" +
            "}";
        document.head.appendChild(st);
    }

    function ensureMathJaxReady() {
        if (window.MathJax && typeof window.MathJax.typesetPromise === "function") {
            return Promise.resolve(window.MathJax);
        }
        if (_mjPromise) return _mjPromise;

        _mjPromise = new Promise(function(resolve) {
            if (!window.MathJax) {
                window.MathJax = {
                    tex: {
                        inlineMath: [["$", "$"], ["\\(", "\\)"]],
                        displayMath: [["$$", "$$"], ["\\[", "\\]"]],
                        processEscapes: true
                    },
                    options: {
                        skipHtmlTags: ["script", "noscript", "style", "textarea", "pre", "code"]
                    },
                    startup: {
                        typeset: false,
                        ready: function() {
                            window.MathJax.startup.defaultReady();
                            resolve(window.MathJax);
                        }
                    }
                };
            }

            if (document.getElementById("ts-mathjax-v3-script")) {
                var guard = 0;
                var poll = setInterval(function() {
                    guard++;
                    if (window.MathJax && typeof window.MathJax.typesetPromise === "function") {
                        clearInterval(poll);
                        resolve(window.MathJax);
                    } else if (guard > 60) {
                        clearInterval(poll);
                        resolve(null);
                    }
                }, 150);
                return;
            }

            var s = document.createElement("script");
            s.id = "ts-mathjax-v3-script";
            s.async = true;
            s.src = "https://cdn.jsdelivr.net/npm/mathjax@3/es5/tex-mml-chtml.js";
            s.onerror = function() { resolve(null); };
            document.head.appendChild(s);
        });

        return _mjPromise;
    }

    function hasLatexContent(el) {
        if (!el) return false;
        if (el.classList && (el.classList.contains("rb-latex-inline") || el.classList.contains("rb-latex-block"))) {
            return !el.querySelector("mjx-container");
        }
        if (el.querySelector) {
            var nodes = el.querySelectorAll(".rb-latex-inline, .rb-latex-block");
            for (var i = 0; i < nodes.length; i++) {
                if (!nodes[i].querySelector("mjx-container")) return true;
            }
        }
        return LATEX_DETECT_RE.test(el.textContent || "");
    }

    function collectRenderTargets(customRoot) {
        if (customRoot && customRoot.nodeType === 1) return [customRoot];
        var out = [];
        var editNow = Boolean(window.tsRuangBelajar && typeof window.tsRuangBelajar.isPreviewMode === "function" && !window.tsRuangBelajar.isPreviewMode());

        var blocksHost = document.getElementById("rb-blocks-host");
        if (blocksHost) {
            if (editNow) {
                blocksHost.querySelectorAll(".rb-latex-inline, .rb-latex-block").forEach(function(sp) {
                    if (!sp.querySelector("mjx-container")) out.push(sp);
                });
            } else {
                out.push(blocksHost);
            }
        }

        ["#rb-pres-sheet", "#rb-focus-overlay", "#rb-katalog-overlay", "#rb-banksoal-host", "#rb-prepost-host"].forEach(function(sel) {
            var el = document.querySelector(sel);
            if (!el) return;
            if (el.style && el.style.display === "none") return;
            out.push(el);
        });
        return out;
    }

    function runTypesetNow(targets) {
        var valid = (targets || []).filter(function(el) {
            return el && el.isConnected && hasLatexContent(el);
        });
        if (valid.length === 0) return;

        ensureMathJaxReady().then(function(mj) {
            if (!mj || typeof mj.typesetPromise !== "function") return;
            var stillConnected = valid.filter(function(el) { return el.isConnected; });
            if (stillConnected.length === 0) return;
            try {
                mj.typesetPromise(stillConnected).catch(function() {});
            } catch (e) {}
        });
    }

    function scheduleTypeset(customRoot, delayMs) {
        if (customRoot && customRoot.nodeType === 1) {
            if (_pendingNodes.indexOf(customRoot) === -1) _pendingNodes.push(customRoot);
        }
        clearTimeout(_typesetTimer);
        _typesetTimer = setTimeout(function() {
            var batch = _pendingNodes.length > 0 ? _pendingNodes.slice() : collectRenderTargets(null);
            _pendingNodes = [];
            runTypesetNow(batch);
        }, typeof delayMs === "number" ? delayMs : 60);
    }

    function createLatexNode(rawLatex, isBlock) {
        var clean = stripDelimiters(rawLatex);
        if (!clean) return null;
        var el = document.createElement("span");
        el.className = isBlock ? "rb-latex-block" : "rb-latex-inline";
        el.setAttribute("contenteditable", "false");
        el.setAttribute("data-raw", clean);
        el.setAttribute("title", "Klik 2x di Mode Edit untuk mengedit rumus");
        el.textContent = isBlock ? ("\\[" + clean + "\\]") : ("\\(" + clean + "\\)");
        return el;
    }

    function buildLatexSpanHtml(rawLatex, isBlock) {
        var node = createLatexNode(rawLatex, isBlock);
        return node ? node.outerHTML : "";
    }

    // Deteksi presisi apakah sebuah node rumus berada penuh di dalam range seleksi
    function isMathNodeSelected(rng, node) {
        if (!rng || rng.collapsed || !node || !node.parentNode) return false;
        try {
            var parent = node.parentNode;
            var idx = Array.prototype.indexOf.call(parent.childNodes, node);
            if (idx === -1) return false;
            return rng.comparePoint(parent, idx) === 0 && rng.comparePoint(parent, idx + 1) === 0;
        } catch (e) {
            return false;
        }
    }

    // Sinkronkan sorotan biru pada rumus LaTeX yang ikut terblok
    function syncSelectedMathHighlight() {
        document.querySelectorAll(".rb-latex-inline.is-mj-selected, .rb-latex-block.is-mj-selected").forEach(function(n) {
            n.classList.remove("is-mj-selected");
        });

        var sel = window.getSelection();
        if (!sel || sel.rangeCount === 0) return;
        var rng = sel.getRangeAt(0);
        if (rng.collapsed) return;

        var anc = rng.commonAncestorContainer;
        var el = anc && anc.nodeType === 3 ? anc.parentElement : anc;
        var editable = el && el.closest ? el.closest(".rb-a4-editable[contenteditable='true']") : null;
        if (!editable) return;

        editable.querySelectorAll(".rb-latex-inline, .rb-latex-block").forEach(function(node) {
            if (isMathNodeSelected(rng, node)) {
                node.classList.add("is-mj-selected");
            }
        });
    }

    function collectTextSlicesInRange(editableEl, rng) {
        var slices = [];
        if (!editableEl || !rng || rng.collapsed) return slices;

        var walker = document.createTreeWalker(editableEl, NodeFilter.SHOW_TEXT, null, false);
        var tn = walker.nextNode();
        while (tn) {
            var parentEl = tn.parentElement;
            var skipInsideMath = Boolean(parentEl && parentEl.closest && parentEl.closest(".rb-latex-inline, .rb-latex-block, mjx-container"));
            var len = tn.nodeValue ? tn.nodeValue.length : 0;

            if (!skipInsideMath && len > 0) {
                var startOff = -1;
                var endOff = -1;

                try {
                    var pStart = rng.comparePoint(tn, 0);
                    var pEnd = rng.comparePoint(tn, len);

                    if (tn === rng.startContainer) startOff = rng.startOffset;
                    else if (pStart === 0) startOff = 0;

                    if (tn === rng.endContainer) endOff = rng.endOffset;
                    else if (pEnd === 0) endOff = len;
                } catch (e) {}

                if (startOff >= 0 && endOff > startOff) {
                    var sub = tn.nodeValue.slice(startOff, endOff);
                    if (sub.trim() !== "") {
                        slices.push({ tn: tn, startOff: startOff, endOff: endOff, text: sub });
                    }
                }
            }
            tn = walker.nextNode();
        }
        return slices;
    }

    function buildNodesForSingleLine(lineStr, useDelimiterMode, createdNodesAcc) {
        var frag = document.createDocumentFragment();
        if (!lineStr) return frag;

        if (!lineStr.trim()) {
            frag.appendChild(document.createTextNode(lineStr));
            return frag;
        }

        if (useDelimiterMode) {
            INLINE_DELIM_RE.lastIndex = 0;
            var lastIdx = 0;
            var match;
            var matchedAny = false;

            while ((match = INLINE_DELIM_RE.exec(lineStr)) !== null) {
                matchedAny = true;
                if (match.index > lastIdx) {
                    frag.appendChild(document.createTextNode(lineStr.slice(lastIdx, match.index)));
                }
                var tok = match[0];
                var isDisplay = (/^\$\$|^\\\[/).test(tok) && lineStr.trim() === tok;
                var node = createLatexNode(tok, isDisplay);
                if (node) {
                    frag.appendChild(node);
                    createdNodesAcc.push(node);
                } else {
                    frag.appendChild(document.createTextNode(tok));
                }
                lastIdx = match.index + tok.length;
            }

            if (!matchedAny) {
                frag.appendChild(document.createTextNode(lineStr));
            } else if (lastIdx < lineStr.length) {
                frag.appendChild(document.createTextNode(lineStr.slice(lastIdx)));
            }
            return frag;
        }

        var leadSpace = (lineStr.match(/^\s+/) || [""])[0];
        var trailSpace = (lineStr.match(/\s+$/) || [""])[0];
        var core = lineStr.trim();

        if (leadSpace) frag.appendChild(document.createTextNode(leadSpace));
        var singleNode = createLatexNode(core, false);
        if (singleNode) {
            frag.appendChild(singleNode);
            createdNodesAcc.push(singleNode);
        } else {
            frag.appendChild(document.createTextNode(core));
        }
        if (trailSpace) frag.appendChild(document.createTextNode(trailSpace));
        return frag;
    }

    function insertLatexNodeAtRange(editableEl, range, rawLatex, isBlock, leadSpace, trailSpace) {
        if (!editableEl || !range) return null;
        var latexNode = createLatexNode(rawLatex, isBlock);
        if (!latexNode) return null;
        if (!editableEl.contains(range.commonAncestorContainer)) return null;

        range.deleteContents();

        var frag = document.createDocumentFragment();
        if (!isBlock && leadSpace) {
            frag.appendChild(document.createTextNode(leadSpace));
        }
        frag.appendChild(latexNode);

        var afterCaretNode = null;
        if (isBlock) {
            var pAfter = document.createElement("div");
            pAfter.innerHTML = "<br>";
            frag.appendChild(pAfter);
            afterCaretNode = pAfter;
        } else {
            afterCaretNode = document.createTextNode(trailSpace || "\u200B");
            frag.appendChild(afterCaretNode);
        }

        range.insertNode(frag);

        try {
            var sel = window.getSelection();
            var newRng = document.createRange();
            if (isBlock) newRng.setStart(afterCaretNode, 0);
            else newRng.setStart(afterCaretNode, afterCaretNode.nodeValue.length);
            newRng.collapse(true);
            sel.removeAllRanges();
            sel.addRange(newRng);
        } catch (e) {}

        runTypesetNow([latexNode]);
        editableEl.dispatchEvent(new Event("input", { bubbles: true }));
        return latexNode;
    }

    function revertLatexToRaw(el) {
        if (!el || !el.parentNode) return;
        var editableHost = el.closest ? el.closest(".rb-a4-editable[contenteditable='true']") : null;
        if (!editableHost) return;

        var rawText = stripDelimiters(el.getAttribute("data-raw") || el.textContent || "");
        var txtNode = document.createTextNode(rawText);
        el.parentNode.replaceChild(txtNode, el);

        try {
            editableHost.focus();
            var rng = document.createRange();
            rng.selectNodeContents(txtNode);
            var sel = window.getSelection();
            sel.removeAllRanges();
            sel.addRange(rng);
        } catch (e) {}

        editableHost.dispatchEvent(new Event("input", { bubbles: true }));
    }

    function serializeCleanHtml(editableEl) {
        if (!editableEl) return "";
        var clone = editableEl.cloneNode(true);
        clone.querySelectorAll(".rb-latex-inline, .rb-latex-block").forEach(function(node) {
            var raw = stripDelimiters(node.getAttribute("data-raw") || node.textContent || "");
            if (!raw) return;
            var isBlk = node.classList.contains("rb-latex-block");
            node.classList.remove("is-mj-selected");
            node.setAttribute("data-raw", raw);
            node.setAttribute("contenteditable", "false");
            node.textContent = isBlk ? ("\\[" + raw + "\\]") : ("\\(" + raw + "\\)");
        });
        return clone.innerHTML.replace(/\u200B/g, "");
    }

    // 1. Klik 2x pada rumus LaTeX di Mode Edit -> kembali jadi teks mentah untuk diedit
    document.addEventListener("dblclick", function(e) {
        var latexEl = e.target && e.target.closest ? e.target.closest(".rb-latex-inline, .rb-latex-block") : null;
        if (!latexEl) return;
        if (!latexEl.closest(".rb-a4-editable[contenteditable='true']")) return;
        e.preventDefault();
        e.stopPropagation();
        revertLatexToRaw(latexEl);
    }, true);

    // 2. Pantau perubahan blok seleksi untuk menyorot rumus LaTeX yang terpilih
    document.addEventListener("selectionchange", syncSelectedMathHighlight);

    // 3. Tangani Cmd+A / Ctrl+A & Backspace/Delete di dalam editor A4 agar rumus LaTeX selalu terdeteksi
    document.addEventListener("keydown", function(e) {
        var active = document.activeElement;
        var editable = active && active.closest ? active.closest(".rb-a4-editable[contenteditable='true']") : null;

        if (!editable) {
            var selFallback = window.getSelection();
            if (selFallback && selFallback.rangeCount > 0) {
                var ancNode = selFallback.getRangeAt(0).commonAncestorContainer;
                var ancEl = ancNode && ancNode.nodeType === 3 ? ancNode.parentElement : ancNode;
                editable = ancEl && ancEl.closest ? ancEl.closest(".rb-a4-editable[contenteditable='true']") : null;
            }
        }
        if (!editable) return;

        // Cmd+A / Ctrl+A: blok seluruh isi lembar termasuk semua rumus LaTeX
        if ((e.metaKey || e.ctrlKey) && !e.altKey && String(e.key || "").toLowerCase() === "a") {
            e.preventDefault();
            e.stopPropagation();
            editable.focus();
            var rng = document.createRange();
            rng.selectNodeContents(editable);
            var sel = window.getSelection();
            sel.removeAllRanges();
            sel.addRange(rng);
            syncSelectedMathHighlight();
            return;
        }

        // Backspace / Delete: hapus bersih jika ada rumus LaTeX di dalam area terblok
        if (e.key === "Backspace" || e.key === "Delete") {
            var selDel = window.getSelection();
            if (!selDel || selDel.rangeCount === 0) return;
            var rngDel = selDel.getRangeAt(0);
            if (rngDel.collapsed || !editable.contains(rngDel.commonAncestorContainer)) return;

            var selectedMaths = Array.from(editable.querySelectorAll(".rb-latex-inline, .rb-latex-block")).filter(function(nd) {
                return isMathNodeSelected(rngDel, nd);
            });
            if (selectedMaths.length === 0) return;

            var fullRng = document.createRange();
            fullRng.selectNodeContents(editable);
            var isAllSelected = (
                rngDel.compareBoundaryPoints(Range.START_TO_START, fullRng) <= 0 &&
                rngDel.compareBoundaryPoints(Range.END_TO_END, fullRng) >= 0
            );

            e.preventDefault();
            if (isAllSelected) {
                editable.innerHTML = "<p><br></p>";
                var firstP = editable.firstChild;
                var caretRng = document.createRange();
                caretRng.setStart(firstP, 0);
                caretRng.collapse(true);
                selDel.removeAllRanges();
                selDel.addRange(caretRng);
            } else {
                rngDel.deleteContents();
                selectedMaths.forEach(function(nd) {
                    if (nd.isConnected) nd.remove();
                });
                if (!editable.innerHTML.trim()) {
                    editable.innerHTML = "<p><br></p>";
                }
            }
            syncSelectedMathHighlight();
            editable.dispatchEvent(new Event("input", { bubbles: true }));
        }
    }, true);

    function attachWorkspaceObserver() {
        var mainHost = document.getElementById("portal-main-content");
        if (mainHost && !mainHost._rbMjObserved) {
            mainHost._rbMjObserved = true;
            new MutationObserver(function() {
                if (document.body.classList.contains("rb-fullscreen-workspace")) {
                    scheduleTypeset(null, 100);
                }
            }).observe(mainHost, { childList: true });
        }

        if (!document.body._rbMjBodyObserved) {
            document.body._rbMjBodyObserved = true;
            new MutationObserver(function(muts) {
                var hit = muts.some(function(m) {
                    return Array.from(m.addedNodes || []).some(function(n) {
                        return n.nodeType === 1 && (n.id === "rb-focus-overlay" || n.id === "rb-katalog-overlay");
                    });
                });
                if (hit) scheduleTypeset(null, 80);
            }).observe(document.body, { childList: true });
        }
    }

    window.tsRbMathJax = {
        ensureReady: ensureMathJaxReady,
        typeset: scheduleTypeset,
        buildLatexSpanHtml: buildLatexSpanHtml,
        revertLatexToRaw: revertLatexToRaw,
        serializeCleanHtml: serializeCleanHtml,
        syncSelectedMathHighlight: syncSelectedMathHighlight,

        tryConvertSelectedText: function(editableEl, savedRangeOpt) {
            if (!editableEl) return false;
            var sel = window.getSelection();
            var rng = (sel && sel.rangeCount > 0 && editableEl.contains(sel.getRangeAt(0).commonAncestorContainer))
                ? sel.getRangeAt(0)
                : (savedRangeOpt && editableEl.contains(savedRangeOpt.commonAncestorContainer) ? savedRangeOpt : null);

            if (!rng || rng.collapsed) return false;

            var slices = collectTextSlicesInRange(editableEl, rng);
            if (slices.length === 0) return false;

            var useDelimiterMode = slices.some(function(item) {
                INLINE_DELIM_RE.lastIndex = 0;
                return INLINE_DELIM_RE.test(item.text);
            });

            var createdNodes = [];
            var lastCaretNode = null;

            slices.forEach(function(item, sIdx) {
                var tn = item.tn;
                if (!tn || !tn.parentNode) return;

                var beforeTxt = tn.nodeValue.slice(0, item.startOff);
                var afterTxt = tn.nodeValue.slice(item.endOff);
                var frag = document.createDocumentFragment();

                if (beforeTxt) {
                    frag.appendChild(document.createTextNode(beforeTxt));
                }

                var parts = item.text.split(/\r?\n/);
                parts.forEach(function(part, pIdx) {
                    if (pIdx > 0) frag.appendChild(document.createElement("br"));
                    frag.appendChild(buildNodesForSingleLine(part, useDelimiterMode, createdNodes));
                });

                if (afterTxt) {
                    var afterNode = document.createTextNode(afterTxt);
                    frag.appendChild(afterNode);
                    if (sIdx === slices.length - 1) lastCaretNode = { node: afterNode, offset: 0 };
                } else if (sIdx === slices.length - 1) {
                    var zwsp = document.createTextNode("\u200B");
                    frag.appendChild(zwsp);
                    lastCaretNode = { node: zwsp, offset: 1 };
                }

                tn.parentNode.replaceChild(frag, tn);
            });

            if (createdNodes.length === 0) return false;

            if (lastCaretNode && lastCaretNode.node && lastCaretNode.node.isConnected) {
                try {
                    var newRng = document.createRange();
                    newRng.setStart(lastCaretNode.node, lastCaretNode.offset);
                    newRng.collapse(true);
                    sel.removeAllRanges();
                    sel.addRange(newRng);
                } catch (e) {}
            }

            syncSelectedMathHighlight();
            runTypesetNow(createdNodes);
            editableEl.dispatchEvent(new Event("input", { bubbles: true }));
            return true;
        },

        insertLatexAtRange: function(editableEl, savedRangeOpt, rawLatex, isBlock) {
            if (!editableEl) return false;
            editableEl.focus();
            var sel = window.getSelection();
            var rng = (savedRangeOpt && editableEl.contains(savedRangeOpt.commonAncestorContainer))
                ? savedRangeOpt.cloneRange()
                : ((sel && sel.rangeCount > 0 && editableEl.contains(sel.getRangeAt(0).commonAncestorContainer)) ? sel.getRangeAt(0) : null);

            if (!rng) {
                rng = document.createRange();
                rng.selectNodeContents(editableEl);
                rng.collapse(false);
            }
            return Boolean(insertLatexNodeAtRange(editableEl, rng, rawLatex, Boolean(isBlock), "", " "));
        },

        fillPreset: function(texCode) {
            var inp = document.getElementById("rb-latex-inp");
            if (!inp) return;
            inp.value = texCode;
            inp.focus();
            this.previewInput(texCode);
        },

        previewInput: function(val) {
            var prev = document.getElementById("rb-latex-live-prev");
            if (!prev) return;
            var cl = stripDelimiters(val);
            if (!cl) { prev.innerHTML = '<span class="ts-text-muted">Pratinjau rumus muncul di sini...</span>'; return; }
            prev.innerHTML = "\\(" + esc(cl) + "\\)";
            runTypesetNow([prev]);
        }
    };

    document.addEventListener("DOMContentLoaded", function() {
        injectMathCss();
        attachWorkspaceObserver();
    });
})();