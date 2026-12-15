/* =========================================================================
   TRIKA SENTIA — MY FILES (MAC FINDER STYLE FILE MANAGER)
   ========================================================================= */
(function() {
    var _currentFolderId = "root";
    var _searchQuery = "";
    var _viewMode = "grid"; // Bisa "grid" atau "list"

    // CSS Injeksi Khusus Room My Files
    var style = document.createElement("style");
    style.innerHTML = `
        .mf-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(135px, 1fr)); gap: 16px; margin-top: 16px; }
        .mf-list { display: flex; flex-direction: column; gap: 8px; margin-top: 16px; }
        
        .mf-grid .mf-item { background: #fff; border: 1.5px solid var(--ts-border); border-radius: 14px; padding: 18px 12px 14px; text-align: center; cursor: pointer; transition: all 0.15s ease; position: relative; display: flex; flex-direction: column; align-items: center; justify-content: flex-start; min-height: 140px; box-shadow: var(--ts-shadow-sm); }
        .mf-list .mf-item { background: #fff; border: 1px solid var(--ts-border); border-radius: 10px; padding: 10px 14px; text-align: left; cursor: pointer; transition: all 0.15s ease; position: relative; display: flex; align-items: center; gap: 12px; box-shadow: var(--ts-shadow-sm); }
        
        .mf-item:hover { transform: translateY(-3px); border-color: var(--ts-orange); box-shadow: var(--ts-shadow-md); background: #FFFDF9; }
        
        .mf-grid .mf-icon { font-size: 48px; margin-bottom: 8px; line-height: 1; filter: drop-shadow(0 4px 6px rgba(92,55,28,0.06)); }
        .mf-list .mf-icon { font-size: 28px; line-height: 1; flex-shrink: 0; }
        
        .mf-grid .mf-name { font-size: 12.5px; font-weight: 700; color: var(--ts-brown-dark); word-break: break-word; line-height: 1.35; padding: 0 4px; }
        .mf-list .mf-name { font-size: 13.5px; font-weight: 700; color: var(--ts-brown-dark); flex: 1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .mf-item.is-link .mf-name { color: #2563EB; text-decoration: underline; text-underline-offset: 3px; }
        .mf-item.is-link:hover .mf-name { color: #1D4ED8; }
        
        .mf-grid .mf-meta { font-size: 10px; font-weight: 600; color: var(--ts-muted); margin-top: 6px; }
        .mf-list .mf-meta { font-size: 11.5px; font-weight: 600; color: var(--ts-muted); width: 100px; text-align: right; flex-shrink: 0; }
        
        .mf-grid .mf-actions { position: absolute; top: 8px; right: 8px; opacity: 0; transition: opacity 0.2s; display:flex; gap:4px; flex-direction:column; }
        .mf-list .mf-actions { opacity: 0; transition: opacity 0.2s; display:flex; gap:6px; flex-shrink: 0; }
        .mf-item:hover .mf-actions { opacity: 1; }
        
        .mf-btn { background: rgba(255,255,255,0.9); border: 1px solid var(--ts-border); border-radius: 8px; width: 28px; height: 28px; display:flex; align-items:center; justify-content:center; cursor:pointer; color:var(--ts-brown); font-size:12px; backdrop-filter: blur(4px); transition: 0.15s; }
        .mf-btn:hover { background: var(--ts-cream); border-color: var(--ts-orange); }
        .mf-btn-danger:hover { background: var(--ts-coral-soft); border-color: var(--ts-coral); color: var(--ts-coral); }
        
        .mf-breadcrumb { display: flex; align-items: center; gap: 6px; font-size: 14.5px; font-weight: 800; color: var(--ts-brown); margin-bottom: 20px; flex-wrap: wrap; background: #fff; padding: 10px 16px; border-radius: 12px; border: 1px solid var(--ts-border); box-shadow: var(--ts-shadow-sm); }
        .mf-crumb { cursor: pointer; color: var(--ts-orange); transition: 0.15s; }
        .mf-crumb:hover { color: var(--ts-orange-hover); text-decoration: underline; }
        .mf-crumb-sep { color: var(--ts-muted); font-size: 12px; opacity: 0.5; }
    `;
    document.head.appendChild(style);

    function getFiles() {
        return window.tsDB.get("myFilesData") || [];
    }

    function saveFiles(data) {
        window.tsDB.set("myFilesData", data);
    }

    function getFileIcon(type, name) {
        if (type === "folder") return "📁";
        if (type === "link") return "🔗";
        var ext = name.split('.').pop().toLowerCase();
        if (["pdf"].includes(ext)) return "📕";
        if (["doc", "docx"].includes(ext)) return "📘";
        if (["xls", "xlsx", "csv"].includes(ext)) return "📗";
        if (["ppt", "pptx"].includes(ext)) return "📙";
        if (["jpg", "jpeg", "png", "gif"].includes(ext)) return "🖼️";
        if (["mp4", "mov"].includes(ext)) return "🎬";
        if (["zip", "rar"].includes(ext)) return "📦";
        return "📄";
    }

    function formatBytes(bytes) {
        if (bytes === 0) return '0 Bytes';
        var k = 1024, sizes = ['Bytes', 'KB', 'MB', 'GB'], i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
    }

    window.renderTabMyFiles = function(container) {
        if (!container) return;
        var esc = window.tsApp.escapeHtml;
        var allFiles = getFiles();

        // 1. Logika Navigasi Breadcrumbs
        var breadcrumbs = [{ id: "root", name: "🏠 My Files" }];
        var currId = _currentFolderId;
        var safety = 0;
        var tempCrumbs = [];
        while (currId !== "root" && safety < 20) {
            var f = allFiles.find(x => x.id === currId);
            if (f) {
                tempCrumbs.unshift({ id: f.id, name: f.name });
                currId = f.parentId;
            } else {
                currId = "root";
            }
            safety++;
        }
        breadcrumbs = breadcrumbs.concat(tempCrumbs);

        var breadcrumbHtml = '<div class="mf-breadcrumb">';
        breadcrumbs.forEach((b, idx) => {
            breadcrumbHtml += '<span class="' + (idx === breadcrumbs.length - 1 ? '' : 'mf-crumb') + '" onclick="window.tsMyFiles.openFolder(\'' + esc(b.id) + '\')">' + esc(b.name) + '</span>';
            if (idx < breadcrumbs.length - 1) breadcrumbHtml += '<span class="mf-crumb-sep">▶</span>';
        });
        breadcrumbHtml += '</div>';

        // 2. Filter Search & Folder Saat Ini
        var items = allFiles.filter(f => f.parentId === _currentFolderId);
        if (_searchQuery) {
            var q = _searchQuery.toLowerCase();
            items = allFiles.filter(f => f.name.toLowerCase().includes(q));
        }

        // 3. Urutkan: Folder lebih dulu, baru alfabetis File
        items.sort((a, b) => {
            if (a.type === 'folder' && b.type !== 'folder') return -1;
            if (a.type !== 'folder' && b.type === 'folder') return 1;
            return a.name.localeCompare(b.name);
        });

        var gridHtml = items.map(f => {
            var isFolder = f.type === 'folder';
            var isLink = f.type === 'link';
            var icon = getFileIcon(f.type, f.name);
            var metaTxt = isFolder
                ? (allFiles.filter(x => x.parentId === f.id).length + ' items')
                : (isLink ? 'Hyperlink' : formatBytes(f.size));
            
            var actionClick = isFolder 
                ? 'window.tsMyFiles.openFolder(\'' + esc(f.id) + '\')' 
                : (isLink ? 'window.tsMyFiles.openLink(\'' + esc(f.id) + '\')' : 'window.tsMyFiles.previewFile(\'' + esc(f.id) + '\')');
            var editClick = isLink
                ? 'window.tsMyFiles.addLink(\'' + esc(f.id) + '\')'
                : 'window.tsMyFiles.renameItem(\'' + esc(f.id) + '\')';

            return `
            <div class="mf-item${isLink ? ' is-link' : ''}" onclick="${actionClick}" title="${esc(isLink ? (f.name + ' — ' + f.url) : f.name)}">
                <div class="mf-icon">${icon}</div>
                <div class="mf-name">${esc(f.name)}</div>
                <div class="mf-meta">${metaTxt}</div>
                <div class="mf-actions">
                    <div class="mf-btn" title="${isLink ? 'Edit Judul & Link' : 'Ganti Nama'}" onclick="event.stopPropagation(); ${editClick}">✏️</div>
                    <div class="mf-btn mf-btn-danger" title="Hapus" onclick="event.stopPropagation(); window.tsMyFiles.deleteItem('${esc(f.id)}')">🗑️</div>
                    ${!isFolder ? `<div class="mf-btn" title="Copy Link URL" onclick="event.stopPropagation(); window.tsMyFiles.shareFile('${esc(f.url)}')">🔗</div>` : ''}
                </div>
            </div>`;
        }).join("");

        var emptyState = items.length === 0 
            ? '<div class="portal-empty-box" style="margin-top:20px;">' + (_searchQuery ? 'Pencarian tidak ditemukan.' : 'Folder ini masih kosong.') + '</div>' 
            : '';
            
        var viewClass = _viewMode === "list" ? "mf-list" : "mf-grid";
        var viewBtnIcon = _viewMode === "list" ? "🔲 Mode Grid" : "📄 Mode List";

        container.innerHTML = `
            <div class="portal-toolbar">
                <div class="portal-toolbar-filters">
                    <strong style="color:var(--ts-brown); font-size:16px;">🗂️ My Files (Drive Interaktif)</strong>
                    <input type="text" id="mf-search" class="ts-input" placeholder="🔍 Cari nama file / folder / link..." value="${esc(_searchQuery)}" oninput="window.tsMyFiles.onSearch(this.value)" style="width:250px;">
                </div>
                <div class="portal-toolbar-actions">
                    <button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsMyFiles.toggleViewMode()">${viewBtnIcon}</button>
                    <button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsMyFiles.newFolder()">📁 Folder Baru</button>
                    <button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsMyFiles.addLink()">🔗 Tambah Link</button>
                    <button type="button" class="ts-btn ts-btn-primary ts-btn-sm" onclick="window.tsMyFiles.uploadFile()">📤 Upload File</button>
                </div>
            </div>
            ${breadcrumbHtml}
            <div class="${viewClass}">${gridHtml}</div>
            ${emptyState}
        `;
    };

    window.tsMyFiles = {
        toggleViewMode: function() {
            _viewMode = _viewMode === "grid" ? "list" : "grid";
            var cont = document.getElementById("portal-main-content");
            if (cont) window.renderTabMyFiles(cont);
        },
        onSearch: function(val) {
            clearTimeout(this._searchTimer);
            this._searchTimer = setTimeout(() => {
                _searchQuery = val || "";
                var cont = document.getElementById("portal-main-content");
                if (cont) window.renderTabMyFiles(cont);
                if (window.tsApp && window.tsApp.restoreFocusById) window.tsApp.restoreFocusById("mf-search");
            }, 220);
        },
        openFolder: function(folderId) {
            _currentFolderId = folderId;
            _searchQuery = ""; 
            var cont = document.getElementById("portal-main-content");
            if (cont) window.renderTabMyFiles(cont);
        },
        newFolder: function() {
            window.tsApp.dialog("prompt", "📁 Buat Folder Baru", "Masukkan nama folder baru:", "", function(val) {
                if (!val || !val.trim()) return;
                var files = getFiles();
                files.push({
                    id: "fld_" + Date.now(),
                    parentId: _currentFolderId,
                    type: "folder",
                    name: val.trim(),
                    size: 0,
                    updatedAt: window.tsApp.getTodayISO()
                });
                saveFiles(files);
                window.tsApp.toast("Folder berhasil dibuat.", "success");
                var cont = document.getElementById("portal-main-content");
                if (cont) window.renderTabMyFiles(cont);
            });
        },
        addLink: function(editId) {
            var files = getFiles();
            var item = editId ? files.find(x => x.id === editId) : null;
            var esc = window.tsApp.escapeHtml;
            var html = `
            <form onsubmit="window.tsMyFiles.saveLink(event, '${esc(editId || '')}')">
                <div class="ts-form-group">
                    <label class="ts-label">Judul / Teks Hyperlink *</label>
                    <input type="text" id="mf-link-name" class="ts-input" value="${esc(item ? item.name : '')}" placeholder="Contoh: Materi Canva Kelas 5 / Video Pembahasan" required>
                </div>
                <div class="ts-form-group">
                    <label class="ts-label">Alamat Link (URL) *</label>
                    <input type="url" id="mf-link-url" class="ts-input" value="${esc(item ? item.url : '')}" placeholder="https://..." required>
                    <div class="ts-text-muted" style="font-size:11px; margin-top:4px;">💡 Teks akan tampil berwarna biru di My Files dan langsung membuka tautan saat diklik.</div>
                </div>
                <div style="display:flex; justify-content:flex-end; gap:8px;">
                    <button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsApp.closeModal('modal-ts-dynamic')">Batal</button>
                    <button type="submit" class="ts-btn ts-btn-primary ts-btn-sm">💾 ${item ? 'Simpan Perubahan' : 'Simpan Link'}</button>
                </div>
            </form>`;
            window.tsApp.openDynamicModal(item ? "✏️ Edit Hyperlink" : "🔗 Tambah Hyperlink Baru", html, 480);
        },
        saveLink: function(e, editId) {
            e.preventDefault();
            var name = document.getElementById("mf-link-name").value.trim();
            var url = document.getElementById("mf-link-url").value.trim();
            if (!name || !url) return;
            if (!/^https?:\/\//i.test(url)) url = "https://" + url;

            var files = getFiles();
            if (editId) {
                var target = files.find(x => x.id === editId);
                if (target) {
                    target.name = name;
                    target.url = url;
                    target.updatedAt = window.tsApp.getTodayISO();
                }
            } else {
                files.push({
                    id: "lnk_" + Date.now(),
                    parentId: _currentFolderId,
                    type: "link",
                    name: name,
                    url: url,
                    size: 0,
                    updatedAt: window.tsApp.getTodayISO()
                });
            }
            saveFiles(files);
            window.tsApp.closeModal("modal-ts-dynamic");
            window.tsApp.toast(editId ? "Hyperlink diperbarui!" : "Hyperlink berhasil ditambahkan!", "success");
            var cont = document.getElementById("portal-main-content");
            if (cont) window.renderTabMyFiles(cont);
        },
        openLink: function(id) {
            var files = getFiles();
            var f = files.find(x => x.id === id);
            if (!f || !f.url) return;
            window.open(f.url, "_blank", "noopener");
        },
        uploadFile: function() {
            var html = `
            <form onsubmit="window.tsMyFiles.processUpload(event)">
                <div class="ts-form-group">
                    <label class="ts-label">Pilih File (Bisa pilih lebih dari 1) *</label>
                    <input type="file" id="mf-upload-inp" class="ts-input" multiple required>
                    <div class="ts-text-muted" style="font-size:11px; margin-top:4px;">Semua file akan diunggah otomatis ke Google Drive Trika Sentia.</div>
                </div>
                <div id="mf-upload-status" class="ts-text-muted" style="font-size:12px; margin-bottom:12px; font-weight:700;"></div>
                <div style="display:flex; justify-content:flex-end; gap:8px;">
                    <button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsApp.closeModal('modal-ts-dynamic')">Batal</button>
                    <button type="submit" id="mf-upload-btn" class="ts-btn ts-btn-primary ts-btn-sm">📤 Upload Sekarang</button>
                </div>
            </form>`;
            window.tsApp.openDynamicModal("📤 Upload File", html, 480);
        },
        processUpload: async function(e) {
            e.preventDefault();
            var fileInp = document.getElementById("mf-upload-inp");
            if (!fileInp.files || fileInp.files.length === 0) return;

            var btn = document.getElementById("mf-upload-btn");
            var stat = document.getElementById("mf-upload-status");
            btn.disabled = true;
            stat.innerHTML = "⏳ Mengunggah " + fileInp.files.length + " file ke Google Drive (Mohon tunggu)...";
            stat.style.color = "var(--ts-orange)";

            try {
                var filesDb = getFiles();
                var uploadPromises = Array.from(fileInp.files).map(function(file, index) {
                    return new Promise(function(resolve, reject) {
                        var reader = new FileReader();
                        reader.onload = async function(ev) {
                            try {
                                var driveUrl = await window.tsApp.uploadToGDrive(ev.target.result, file.type, file.name, "MYFILES");
                                filesDb.push({
                                    id: "file_" + Date.now() + "_" + index,
                                    parentId: _currentFolderId,
                                    type: "file",
                                    name: file.name,
                                    url: driveUrl,
                                    size: file.size,
                                    updatedAt: window.tsApp.getTodayISO()
                                });
                                resolve();
                            } catch(err) { reject(err); }
                        };
                        reader.onerror = function() { reject(new Error("Gagal membaca file " + file.name)); };
                        reader.readAsDataURL(file);
                    });
                });

                await Promise.all(uploadPromises);
                saveFiles(filesDb);
                window.tsApp.closeModal("modal-ts-dynamic");
                window.tsApp.toast(fileInp.files.length + " file berhasil diunggah!", "success");
                var cont = document.getElementById("portal-main-content");
                if (cont) window.renderTabMyFiles(cont);
            } catch (err) {
                stat.innerHTML = "❌ " + err.message;
                stat.style.color = "var(--ts-coral)";
                btn.disabled = false;
            }
        },
        renameItem: function(id) {
            var files = getFiles();
            var f = files.find(x => x.id === id);
            if (!f) return;
            window.tsApp.dialog("prompt", "✏️ Ganti Nama", "Masukkan nama baru:", f.name, function(val) {
                if (!val || !val.trim()) return;
                f.name = val.trim();
                saveFiles(files);
                window.tsApp.toast("Nama berhasil diganti.", "success");
                var cont = document.getElementById("portal-main-content");
                if (cont) window.renderTabMyFiles(cont);
            });
        },
        deleteItem: function(id) {
            window.tsApp.dialog("confirm", "Hapus Item", "Yakin ingin menghapus item ini? (Jika Folder, semua isi didalamnya akan ikut terhapus permanen)", "", function(ok) {
                if (!ok) return;
                var files = getFiles();
                
                function deleteRecursive(targetId) {
                    files = files.filter(x => x.id !== targetId);
                    var children = files.filter(x => x.parentId === targetId);
                    children.forEach(c => deleteRecursive(c.id));
                }
                
                deleteRecursive(id);
                saveFiles(files);
                window.tsApp.toast("Item dihapus.", "");
                var cont = document.getElementById("portal-main-content");
                if (cont) window.renderTabMyFiles(cont);
            });
        },
        shareFile: function(url) {
            try {
                navigator.clipboard.writeText(url);
                window.tsApp.toast("Link URL file berhasil disalin! 🔗", "success");
            } catch (e) {
                window.tsApp.dialog("prompt", "🔗 Link File:", "Copy link berikut secara manual:", url, function(){});
            }
        },
        previewFile: function(id) {
            var files = getFiles();
            var f = files.find(x => x.id === id);
            if (!f || f.type === 'folder') return;
            
            var esc = window.tsApp.escapeHtml;
            var ext = f.name.split('.').pop().toLowerCase();
            var mediaHtml = "";

            if (["jpg", "jpeg", "png", "gif"].includes(ext)) {
                mediaHtml = '<img src="' + esc(f.url) + '" style="max-width:100%; max-height:65vh; border-radius:10px; border:1px solid var(--ts-border); box-shadow:var(--ts-shadow-sm);">';
            } else if (["mp4", "mov"].includes(ext)) {
                mediaHtml = '<video src="' + esc(f.url) + '" controls style="max-width:100%; max-height:65vh; border-radius:10px;"></video>';
            } else {
                // Trik: Ubah URL ujungnya dari /view menjadi /preview agar GDrive mengizinkan Iframe
                var previewUrl = String(f.url).replace(/\/view.*/, '/preview');
                mediaHtml = '<iframe src="' + esc(previewUrl) + '" style="width:100%; height:65vh; border:1px solid var(--ts-border); border-radius:10px;"></iframe>';
            }

            var html = `
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px; gap:10px; flex-wrap:wrap;">
                <div style="font-weight:800; font-size:14px; color:var(--ts-brown);">${esc(f.name)}</div>
                <div style="display:flex; gap:6px;">
                    <button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsMyFiles.shareFile('${esc(f.url)}')">🔗 Copy Link</button>
                    <a href="${esc(f.url)}" target="_blank" download="${esc(f.name)}" class="ts-btn ts-btn-primary ts-btn-xs">📥 Download / Buka Full</a>
                </div>
            </div>
            <div style="text-align:center; background:var(--ts-bg); padding:10px; border-radius:12px;">${mediaHtml}</div>
            `;
            window.tsApp.openDynamicModal("📄 Preview Dokumen", html, 860);
        }
    };
})();