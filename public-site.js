/* =========================================================================
   TRIKA SENTIA — PUBLIC WEBSITE MODULE
   Menampilkan Beranda, About, Our Programs (Sinkron Kuota & Brosur),
   Gallery, Testimonials, FAQ, Registration (Auto Waiting List), & Contact Us.
   ========================================================================= */

(function() {
    window.tsPublic = {
        toggleMobileNav: function(forceClose) {
            var drawer = document.getElementById("pub-mobile-drawer");
            if (!drawer) return;
            if (forceClose === true) drawer.classList.remove("open");
            else drawer.classList.toggle("open");
        },

        scrollToSection: function(sectionId) {
            this.toggleMobileNav(true);
            var target = document.getElementById(sectionId);
            if (target) {
                target.scrollIntoView({ behavior: "smooth", block: "start" });
            }
        },

        selectProgramAndScroll: function(programId) {
            var sel = document.getElementById("pub-reg-program");
            if (sel) {
                sel.value = programId;
                this.onProgramSelectChange();
            }
            this.scrollToSection("sec-registration");
        },

        onProgramSelectChange: function() {
            var sel = document.getElementById("pub-reg-program");
            var infoBox = document.getElementById("pub-reg-quota-info");
            var btnSubmit = document.getElementById("pub-reg-submit-btn");
            if (!sel || !infoBox) return;

            var progId = sel.value;
            if (!progId) {
                infoBox.className = "pub-reg-quota-info";
                infoBox.innerHTML = "ℹ️ Pilih program belajar untuk melihat status ketersediaan kursi secara langsung.";
                if (btnSubmit) btnSubmit.textContent = "Kirim Pendaftaran ➔";
                return;
            }

            var programs = window.tsDB.get("programs") || [];
            var prog = programs.find(function(p) { return p.id === progId; });
            var q = window.tsDB.getProgramQuota(progId);

            if (q.isFull) {
                infoBox.className = "pub-reg-quota-info is-full";
                infoBox.innerHTML =
                    "⚠️ <b>Seluruh Sesi Program " + window.tsApp.escapeHtml(prog ? prog.nama : "") + " Saat Ini Penuh (" + q.filled + "/" + q.max + ").</b><br>" +
                    "Pendaftaran Anda akan otomatis masuk ke <b>Waiting List Resmi</b> dan langsung diinfokan kepada Miss Ratna.";
                if (btnSubmit) btnSubmit.textContent = "Masuk Waiting List Program Ini ➔";
            } else {
                var sisa = q.openSeats !== undefined ? q.openSeats : Math.max(0, q.max - q.filled);
                var sesiTxt = q.sessionsCount > 0 ? (" • " + q.openSessions + " dari " + q.sessionsCount + " sesi tersedia") : "";
                infoBox.className = "pub-reg-quota-info";
                infoBox.innerHTML =
                    "✅ <b>Kursi Tersedia untuk " + window.tsApp.escapeHtml(prog ? prog.nama : "") + "!</b> " +
                    "Sisa kuota: <b>" + sisa + " kursi</b>" + sesiTxt + ".";
                if (btnSubmit) btnSubmit.textContent = "Kirim Pendaftaran Sekarang ➔";
            }
        },

        toggleFaq: function(idx) {
            var el = document.getElementById("pub-faq-" + idx);
            if (!el) return;
            el.classList.toggle("open");
        },

        openBrosur: function(programId) {
            // Jika modul-pdf-rapor.js (Tahap 6) sudah tersedia, langsung generate PDF brosur resmi
            if (window.tsPdf && typeof window.tsPdf.printBrosur === "function") {
                window.tsPdf.printBrosur(programId || "ALL");
                return;
            }

            // Preview brosur interaktif agar tombol sudah langsung berfungsi sejak Tahap 2
            var cfg = window.tsDB.get("config");
            var programs = window.tsDB.get("programs") || [];
            var list = programId && programId !== "ALL"
                ? programs.filter(function(p) { return p.id === programId; })
                : programs;

            var cardsHtml = "";
            list.forEach(function(p) {
                var q = window.tsDB.getProgramQuota(p.id);
                cardsHtml +=
                    '<div style="border:1.5px solid var(--ts-border); border-radius:14px; padding:14px; margin-bottom:12px; background:var(--ts-bg);">' +
                        '<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">' +
                            '<strong style="font-size:16px; color:var(--ts-brown);">' + window.tsApp.escapeHtml(p.nama) + ' (' + window.tsApp.escapeHtml(p.jenjang) + ')</strong>' +
                            '<span class="ts-badge ' + (q.isFull ? 'ts-badge-red' : 'ts-badge-green') + '">' + (q.isFull ? 'Full (Waiting List)' : 'Available') + '</span>' +
                        '</div>' +
                        '<p style="font-size:12.5px; color:var(--ts-muted); margin:6px 0 10px;">' + window.tsApp.escapeHtml(p.deskripsi) + '</p>' +
                        '<div style="font-size:12px; display:grid; grid-template-columns:repeat(2,1fr); gap:6px;">' +
                            '<div>📌 Jenis Kelas: <b>' + window.tsApp.escapeHtml(p.jenisKelas) + '</b></div>' +
                            '<div>🗓️ Pertemuan: <b>' + p.jumlahPertemuan + 'x / bulan</b></div>' +
                            '<div>⏱️ Durasi: <b>' + p.durasiMenit + ' menit / sesi</b></div>' +
                            '<div>👥 Max Siswa: <b>' + p.maxSiswaPerKelas + ' siswa / kelas</b></div>' +
                            '<div>💵 Per Pertemuan: <b>' + window.tsApp.formatRupiah(p.biayaPerPertemuan) + '</b></div>' +
                            '<div>💳 Per Bulan: <b>' + window.tsApp.formatRupiah(p.biayaPromo || p.biayaPerBulan) + '</b>' +
                                (p.biayaPromo && p.biayaPromo < p.biayaPerBulan ? ' <span style="text-decoration:line-through; color:#999;">' + window.tsApp.formatRupiah(p.biayaPerBulan) + '</span>' : '') +
                            '</div>' +
                        '</div>' +
                    '</div>';
            });

            var title = (programId && programId !== "ALL" && list[0])
                ? "📄 Brosur Program: " + window.tsApp.escapeHtml(list[0].nama)
                : "📄 Brosur Lengkap Program Trika Sentia";

            var modalBody =
                '<div style="background:linear-gradient(135deg, var(--ts-brown), var(--ts-orange)); color:#fff; padding:16px; border-radius:14px; text-align:center; margin-bottom:14px;">' +
                    '<div style="font-family:var(--ts-font-display); font-size:20px; font-weight:700;">' + window.tsApp.escapeHtml(cfg.brandName) + '</div>' +
                    '<div style="font-size:12.5px; color:#FFF4CC; margin-top:2px;">' + window.tsApp.escapeHtml(cfg.tagline) + '</div>' +
                    '<div style="font-size:11.5px; margin-top:6px;">📍 ' + window.tsApp.escapeHtml(cfg.address) + ' • 📞 ' + window.tsApp.escapeHtml(cfg.whatsappDisplay) + '</div>' +
                '</div>' +
                cardsHtml +
                '<div style="display:flex; gap:8px; justify-content:flex-end; flex-wrap:wrap; margin-top:12px;">' +
                    '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsApp.closeModal(\'modal-ts-dynamic\')">Tutup</button>' +
                    '<button type="button" class="ts-btn ts-btn-primary ts-btn-sm" onclick="window.print()">🖨️ Cetak / Simpan PDF</button>' +
                '</div>';

            window.tsApp.openDynamicModal(title, modalBody, 660);
        },

        handleRegistrationSubmit: function(e) {
            e.preventDefault();
            var namaCalon = document.getElementById("pub-reg-nama").value.trim();
            var jenjang = document.getElementById("pub-reg-jenjang").value.trim();
            var sekolah = (document.getElementById("pub-reg-sekolah") || {}).value ? document.getElementById("pub-reg-sekolah").value.trim() : "";
            var alamat = (document.getElementById("pub-reg-alamat") || {}).value ? document.getElementById("pub-reg-alamat").value.trim() : "";
            var jenisKelas = (document.getElementById("pub-reg-jenis") || {}).value || "Reguler";
            var ortuNama = document.getElementById("pub-reg-ortu").value.trim();
            var ortuWa = document.getElementById("pub-reg-wa").value.trim();
            var progId = document.getElementById("pub-reg-program").value;
            var catatan = document.getElementById("pub-reg-catatan").value.trim();

            if (!namaCalon || !ortuNama || !ortuWa || !progId) {
                window.tsApp.toast("Mohon lengkapi semua kolom wajib pendaftaran.", "error");
                return;
            }

            var programs = window.tsDB.get("programs") || [];
            var prog = programs.find(function(p) { return p.id === progId; });
            var q = window.tsDB.getProgramQuota(progId);
            var isFull = q.isFull;

            var list = window.tsDB.get("waitingList") || [];
            var entry = {
                id: "wl_" + Date.now(),
                namaCalon: namaCalon,
                sekolah: sekolah,
                alamat: alamat,
                jenisKelas: jenisKelas,
                jenjang: jenjang || (prog ? prog.jenjang : "-"),
                ortuNama: ortuNama,
                ortuWa: ortuWa,
                programId: progId,
                catatan: catatan,
                jenisDaftar: isFull ? "Waiting List" : "Pendaftar Baru",
                status: "Menunggu",
                createdAt: new Date().toISOString()
            };
            list.unshift(entry);
            window.tsDB.set("waitingList", list);
            window.tsApp.updateAlertBadge();

            // Reset form
            document.getElementById("pub-form-registration").reset();
            this.onProgramSelectChange();

            // Susun pesan WA otomatis (versi gratis) untuk konfirmasi ke Miss Ratna
            var cfg = window.tsDB.get("config");
            var waMsg = "Halo Miss Ratna / Admin Trika Sentia,\n" +
                "Saya ingin konfirmasi " + (isFull ? "pendaftaran Waiting List" : "pendaftaran siswa baru") + ":\n" +
                "• Nama Siswa: " + namaCalon + "\n" +
                "• Jenjang/Kelas: " + entry.jenjang + "\n" +
                "• Program: " + (prog ? prog.nama : "-") + "\n" +
                "• Nama Orang Tua: " + ortuNama + "\n" +
                "• No. WA: " + ortuWa + "\n" +
                (catatan ? "• Catatan: " + catatan + "\n" : "") +
                "Terima kasih!";

            var safeMsgAttr = window.tsApp.escapeHtml(waMsg).replace(/'/g, "&#39;");

            var infoHtml =
                '<div class="ts-text-center" style="padding:8px 4px;">' +
                    '<div style="font-size:46px; margin-bottom:8px;">' + (isFull ? '⏳' : '🎉') + '</div>' +
                    '<h3 style="margin:0 0 8px;">' + (isFull ? 'Masuk Waiting List Resmi!' : 'Pendaftaran Berhasil Dikirim!') + '</h3>' +
                    '<p class="ts-text-muted" style="margin:0 0 14px;">' +
                        (isFull
                            ? 'Kuota program <b>' + window.tsApp.escapeHtml(prog ? prog.nama : '') + '</b> saat ini penuh. Data ananda <b>' + window.tsApp.escapeHtml(namaCalon) + '</b> telah tercatat di Waiting List dan otomatis masuk ke notifikasi Miss Ratna.'
                            : 'Terima kasih! Data pendaftaran ananda <b>' + window.tsApp.escapeHtml(namaCalon) + '</b> untuk program <b>' + window.tsApp.escapeHtml(prog ? prog.nama : '') + '</b> telah diterima oleh tim Trika Sentia.') +
                    '</p>' +
                    '<div style="display:flex; flex-direction:column; gap:8px;">' +
                        '<button type="button" class="ts-btn ts-btn-success ts-w-full" onclick="window.tsApp.openWhatsApp(\'' + cfg.whatsappNumber + '\', decodeURIComponent(\'' + encodeURIComponent(waMsg) + '\'))">💬 Konfirmasi Langsung ke WhatsApp Miss Ratna</button>' +
                        '<button type="button" class="ts-btn ts-btn-outline ts-w-full" onclick="window.tsApp.closeModal(\'modal-ts-dynamic\')">Tutup</button>' +
                    '</div>' +
                '</div>';

            window.tsApp.openDynamicModal(isFull ? "⏳ Konfirmasi Waiting List" : "✅ Pendaftaran Diterima", infoHtml, 470);
        }
    };

    window.renderPublicSite = function() {
        var root = document.getElementById("public-root");
        if (!root) return;

        var cfg = window.tsDB.get("config");
        var programs = window.tsDB.get("programs") || [];
        var gallery = (window.tsDB.get("gallery") || []).filter(function(g) { return g.approved !== false; });
        var testimonials = window.tsDB.get("testimonials") || [];
        var faqs = window.tsDB.get("faqs") || [];
        var esc = window.tsApp.escapeHtml;
        var rp = window.tsApp.formatRupiah;
        var isLoggedIn = window.tsAuth.isLoggedIn();

        // 1. Kartu Statistik
        var statsHtml = "";
        (cfg.stats || []).forEach(function(st) {
            statsHtml +=
                '<div class="pub-stat-card ' + esc(st.color || "brown") + '">' +
                    '<div class="pub-stat-val">' + esc(st.value) + '</div>' +
                    '<div class="pub-stat-lbl">' + esc(st.label) + '</div>' +
                '</div>';
        });

        // 2. Kartu Our Programs (sinkron kuota real-time)
        var programsHtml = "";
        var programOptionsHtml = '<option value="">-- Pilih Program Belajar --</option>';

        programs.forEach(function(p) {
            var q = window.tsDB.getProgramQuota(p.id);
            var sisa = q.openSeats !== undefined ? q.openSeats : Math.max(0, q.max - q.filled);
            var badgeQuota = q.isFull
                ? '<span class="ts-badge ts-badge-red">🔴 Full • Waiting List</span>'
                : '<span class="ts-badge ts-badge-green">🟢 Available (' + (q.sessionsCount > 0 ? (q.openSessions + '/' + q.sessionsCount + ' Sesi • ') : '') + sisa + ' kursi)</span>';

            programOptionsHtml += '<option value="' + esc(p.id) + '">' + esc(p.nama) + ' (' + esc(p.jenjang) + ') — ' + (q.isFull ? 'FULL / Waiting List' : 'Tersedia') + '</option>';

            var hasPromo = p.biayaPromo && Number(p.biayaPromo) < Number(p.biayaPerBulan);
            var priceDisplay = hasPromo
                ? '<span class="pub-price-strike">' + rp(p.biayaPerBulan) + '</span><span class="pub-price-main">' + rp(p.biayaPromo) + '</span><small style="color:var(--ts-muted);"> /bulan</small>'
                : '<span class="pub-price-main">' + rp(p.biayaPerBulan) + '</span><small style="color:var(--ts-muted);"> /bulan</small>';

            programsHtml +=
                '<article class="pub-program-card">' +
                    '<div class="pub-prog-banner ' + esc(p.warnaTag || "orange") + '">' +
                        '<div>' +
                            '<h3 class="pub-prog-title">' + esc(p.nama) + '</h3>' +
                            '<div class="pub-prog-jenjang">Jenjang: ' + esc(p.jenjang) + '</div>' +
                        '</div>' +
                        badgeQuota +
                    '</div>' +
                    '<div class="pub-prog-body">' +
                        '<p class="pub-prog-desc">' + esc(p.deskripsi) + '</p>' +
                        '<div class="pub-prog-specs">' +
                            '<div class="pub-prog-spec-item"><span>Jenis Kelas</span><strong>' + esc(p.jenisKelas) + '</strong></div>' +
                            '<div class="pub-prog-spec-item"><span>Jumlah Pertemuan</span><strong>' + p.jumlahPertemuan + 'x Pertemuan / Bulan</strong></div>' +
                            '<div class="pub-prog-spec-item"><span>Durasi per Sesi</span><strong>' + p.durasiMenit + ' Menit / Sesi</strong></div>' +
                            '<div class="pub-prog-spec-item"><span>Maksimal Siswa</span><strong>Max ' + p.maxSiswaPerKelas + ' Siswa / Kelas</strong></div>' +
                        '</div>' +
                        '<div class="pub-prog-price-box">' +
                            '<div>' +
                                '<div style="font-size:11px; font-weight:700; color:var(--ts-muted);">Biaya Bulanan</div>' +
                                '<div>' + priceDisplay + '</div>' +
                            '</div>' +
                            '<div style="text-align:right;">' +
                                '<div style="font-size:11px; font-weight:700; color:var(--ts-muted);">Per Pertemuan</div>' +
                                '<strong style="color:var(--ts-brown); font-size:14px;">' + rp(p.biayaPerPertemuan) + '</strong>' +
                            '</div>' +
                        '</div>' +
                        '<div class="pub-prog-actions">' +
                            '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsPublic.openBrosur(\'' + esc(p.id) + '\')">📄 Brosur PDF</button>' +
                            '<button type="button" class="ts-btn ' + (q.isFull ? 'ts-btn-brown' : 'ts-btn-primary') + ' ts-btn-sm" onclick="window.tsPublic.selectProgramAndScroll(\'' + esc(p.id) + '\')">' +
                                (q.isFull ? '⏳ Masuk Waiting List' : 'Daftar Program ➔') +
                            '</button>' +
                        '</div>' +
                    '</div>' +
                '</article>';
        });

        // 3. Highlights About
        var highlightsHtml = "";
        (cfg.highlights || []).forEach(function(h) {
            highlightsHtml +=
                '<div class="pub-highlight-card">' +
                    '<div class="pub-highlight-icon">' + esc(h.icon) + '</div>' +
                    '<h4>' + esc(h.title) + '</h4>' +
                    '<p>' + esc(h.desc) + '</p>' +
                '</div>';
        });

        // 4. Galeri Kegiatan
        var galleryHtml = "";
        var galIcons = ["📚", "✏️", "🔬", "🎨", "🌟", "🧩"];
        gallery.forEach(function(g, i) {
            var mediaHtml = g.foto
                ? '<img src="' + esc(g.foto) + '" alt="' + esc(g.judul) + '">'
                : '<span>' + galIcons[i % galIcons.length] + '</span>';
            galleryHtml +=
                '<div class="pub-gallery-card">' +
                    '<div class="pub-gallery-thumb">' + mediaHtml + '</div>' +
                    '<div class="pub-gallery-caption">' +
                        '<span class="ts-badge ts-badge-orange">' + esc(g.kategori || "Kegiatan") + '</span>' +
                        '<h4>' + esc(g.judul) + '</h4>' +
                        '<div class="ts-text-muted" style="font-size:11.5px;">📅 ' + window.tsApp.formatTanggalIndo(g.tanggal) + '</div>' +
                    '</div>' +
                '</div>';
        });

        // 5. Testimoni
        var testiHtml = "";
        testimonials.forEach(function(t) {
            var stars = "★".repeat(Math.min(5, Math.max(1, Number(t.rating) || 5)));
            testiHtml +=
                '<div class="pub-testi-card">' +
                    '<div class="pub-testi-stars">' + stars + '</div>' +
                    '<p class="pub-testi-quote">"' + esc(t.isi) + '"</p>' +
                    '<div class="pub-testi-author">' +
                        '<div class="pub-testi-avatar">' + esc((t.nama || "O").charAt(0).toUpperCase()) + '</div>' +
                        '<div>' +
                            '<strong style="font-size:13.5px; color:var(--ts-brown); display:block;">' + esc(t.nama) + '</strong>' +
                            '<small style="font-size:11.5px; color:var(--ts-muted);">' + esc(t.peran) + '</small>' +
                        '</div>' +
                    '</div>' +
                '</div>';
        });

        // 6. FAQ
        var faqHtml = "";
        faqs.forEach(function(f, idx) {
            faqHtml +=
                '<div class="pub-faq-item' + (idx === 0 ? ' open' : '') + '" id="pub-faq-' + idx + '">' +
                    '<button type="button" class="pub-faq-q" onclick="window.tsPublic.toggleFaq(' + idx + ')">' +
                        '<span>' + esc(f.q) + '</span>' +
                        '<span class="pub-faq-icon" style="transition:transform 0.2s;">▾</span>' +
                    '</button>' +
                    '<div class="pub-faq-a">' + esc(f.a) + '</div>' +
                '</div>';
        });

        root.innerHTML =
            // TOP PROMO BAR
            '<div class="pub-promo-bar">' +
                '<span>🎉 ' + esc(cfg.promoBanner) + '</span>' +
                '<button type="button" class="pub-promo-pill" onclick="window.tsPublic.scrollToSection(\'sec-registration\')">Ambil Kuota ➔</button>' +
            '</div>' +

            // STICKY NAVBAR
            '<header class="pub-navbar">' +
                '<div class="pub-container pub-nav-inner">' +
                    '<div class="pub-brand" onclick="window.tsPublic.scrollToSection(\'sec-home\')">' +
                        '<img src="./logo-trika.png" alt="Trika Sentia Learning Centre" class="pub-brand-logo">' +
                    '</div>' +

                    '<ul class="pub-nav-links">' +
                        '<li><a href="#sec-home" onclick="event.preventDefault(); window.tsPublic.scrollToSection(\'sec-home\')">Beranda</a></li>' +
                        '<li><a href="#sec-about" onclick="event.preventDefault(); window.tsPublic.scrollToSection(\'sec-about\')">About</a></li>' +
                        '<li><a href="#sec-programs" onclick="event.preventDefault(); window.tsPublic.scrollToSection(\'sec-programs\')">Programs</a></li>' +
                        '<li><a href="#sec-gallery" onclick="event.preventDefault(); window.tsPublic.scrollToSection(\'sec-gallery\')">Gallery</a></li>' +
                        '<li><a href="#sec-testimonials" onclick="event.preventDefault(); window.tsPublic.scrollToSection(\'sec-testimonials\')">Testimoni</a></li>' +
                        '<li><a href="#sec-faq" onclick="event.preventDefault(); window.tsPublic.scrollToSection(\'sec-faq\')">FAQ</a></li>' +
                        '<li><a href="#sec-contact" onclick="event.preventDefault(); window.tsPublic.scrollToSection(\'sec-contact\')">Contact</a></li>' +
                    '</ul>' +

                    '<div class="pub-nav-actions">' +
                        '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsApp.openLoginOrPortal()">' +
                            (isLoggedIn ? '🔓 Buka Portal Tim' : '🔐 Portal Tim') +
                        '</button>' +
                        '<button type="button" class="ts-btn ts-btn-primary ts-btn-sm pub-btn-daftar-nav" onclick="window.tsPublic.scrollToSection(\'sec-registration\')">Daftar Sekarang</button>' +
                        '<button type="button" class="pub-hamburger" onclick="window.tsPublic.toggleMobileNav()" aria-label="Menu">☰</button>' +
                    '</div>' +
                '</div>' +

                '<div id="pub-mobile-drawer" class="pub-mobile-drawer">' +
                    '<a href="#sec-home" onclick="event.preventDefault(); window.tsPublic.scrollToSection(\'sec-home\')">🏠 Beranda</a>' +
                    '<a href="#sec-about" onclick="event.preventDefault(); window.tsPublic.scrollToSection(\'sec-about\')">ℹ️ About Trika Sentia</a>' +
                    '<a href="#sec-programs" onclick="event.preventDefault(); window.tsPublic.scrollToSection(\'sec-programs\')">⭐ Our Programs</a>' +
                    '<a href="#sec-gallery" onclick="event.preventDefault(); window.tsPublic.scrollToSection(\'sec-gallery\')">🖼️ Gallery / Kegiatan</a>' +
                    '<a href="#sec-testimonials" onclick="event.preventDefault(); window.tsPublic.scrollToSection(\'sec-testimonials\')">💬 Testimoni Orang Tua</a>' +
                    '<a href="#sec-faq" onclick="event.preventDefault(); window.tsPublic.scrollToSection(\'sec-faq\')">❓ FAQ</a>' +
                    '<a href="#sec-registration" onclick="event.preventDefault(); window.tsPublic.scrollToSection(\'sec-registration\')">📝 Registration / Daftar</a>' +
                    '<a href="#sec-contact" onclick="event.preventDefault(); window.tsPublic.scrollToSection(\'sec-contact\')">📞 Contact Us</a>' +
                '</div>' +
            '</header>' +

            // HERO SECTION
            '<section id="sec-home" class="pub-hero">' +
                '<div class="pub-container">' +
                    '<div class="pub-hero-grid">' +
                        '<div>' +
                            '<div class="pub-hero-eyebrow">🌟 Bimbingan Belajar ' + esc(cfg.levelsText) + ' • Batu Aji, Batam</div>' +
                            '<h1 class="pub-hero-title">Belajar <span class="hl-orange">Sepenuh Hati</span>, Bertumbuh <span class="hl-teal">Setiap Hari.</span></h1>' +
                            '<p class="pub-hero-tagline">' + esc(cfg.brandName) + '</p>' +
                            '<p class="pub-hero-desc">Mendampingi putra-putri Anda dari Calistung, Bimbel SD, MTK &amp; IPA SMP hingga Bahasa Inggris dengan ruang belajar nyaman ber-AC, maksimal 10 siswa per ruangan, dan rapor perkembangan rutin.</p>' +
                            '<div class="pub-hero-cta">' +
                                '<button type="button" class="ts-btn ts-btn-gold" onclick="window.tsPublic.scrollToSection(\'sec-registration\')">📝 Daftar Sekarang ➔</button>' +
                                '<button type="button" class="ts-btn ts-btn-outline" onclick="window.tsPublic.openBrosur(\'ALL\')">📄 Download Brosur Umum (PDF)</button>' +
                            '</div>' +
                            '<div class="pub-hero-trust">' +
                                '<span>✅ Pengajar Profesional</span>' +
                                '<span>✅ Ruangan ber-AC</span>' +
                                '<span>✅ Rapor Perkembangan PDF</span>' +
                            '</div>' +
                        '</div>' +

                        '<div class="pub-hero-visual">' +
                            '<div class="pub-hero-circle">' +
                                '<div class="pub-hero-circle-inner">' +
                                    '<img src="./logo-trika.png" alt="Trika Sentia Learning Centre" class="pub-hero-circle-logo">' +
                                '</div>' +
                            '</div>' +
                            '<div class="pub-float-badge top-left">🎉 Pendaftaran Dibuka!</div>' +
                            '<div class="pub-float-badge bottom-right">👥 Max 10 Siswa / Kelas</div>' +
                        '</div>' +
                    '</div>' +

                    '<div class="pub-stats-grid">' + statsHtml + '</div>' +
                '</div>' +
            '</section>' +

            // OUR PROGRAMS SECTION
            '<section id="sec-programs" class="pub-section">' +
                '<div class="pub-container">' +
                    '<div class="pub-section-head">' +
                        '<span class="pub-section-eyebrow">Our Programs</span>' +
                        '<h2 class="pub-section-title">Program Belajar untuk Setiap Langkah Tumbuh Anak</h2>' +
                        '<p class="pub-section-sub">Transparansi jadwal, durasi sesi, biaya per pertemuan &amp; bulanan, serta status kuota kelas secara langsung.</p>' +
                    '</div>' +
                    '<div class="pub-programs-grid">' + programsHtml + '</div>' +
                    '<div class="ts-text-center" style="margin-top:26px;">' +
                        '<button type="button" class="ts-btn ts-btn-brown" onclick="window.tsPublic.openBrosur(\'ALL\')">📚 Unduh Brosur Semua Program (Format Pamflet PDF)</button>' +
                    '</div>' +
                '</div>' +
            '</section>' +

            // ABOUT TRIKA SENTIA
            '<section id="sec-about" class="pub-section pub-section-soft">' +
                '<div class="pub-container">' +
                    '<div class="pub-about-grid">' +
                        '<div>' +
                            '<span class="pub-section-eyebrow">About Trika Sentia</span>' +
                            '<h2 class="pub-section-title" style="text-align:left;">Tempat Belajar yang Hangat Seperti Rumah Kedua</h2>' +
                            '<p style="color:var(--ts-muted); font-size:14.5px; margin:0;">Kami percaya setiap anak punya potensi unik. Dengan pendekatan yang sabar, terukur, dan menyenangkan, anak tidak hanya paham pelajaran sekolah, tetapi juga tumbuh rasa percaya dirinya.</p>' +
                            '<div class="pub-highlight-grid">' + highlightsHtml + '</div>' +
                        '</div>' +
                        '<div class="pub-visi-card">' +
                            '<span class="ts-badge ts-badge-orange" style="margin-bottom:12px;">Profil, Visi &amp; Misi</span>' +
                            '<h3>Visi Kami</h3>' +
                            '<p style="margin:0 0 18px; font-size:14px; color:#FFF4E6;">Menjadi pusat bimbingan belajar terpercaya di Batam yang menumbuhkan kecintaan belajar sepenuh hati dan karakter positif pada setiap siswa.</p>' +
                            '<h3>Misi &amp; Tujuan</h3>' +
                            '<ul class="pub-visi-list">' +
                                '<li>Menyediakan pendampingan belajar intensif dengan rasio kelas kecil (maksimal 10 siswa).</li>' +
                                '<li>Membangun komunikasi aktif bersama orang tua melalui Rapor Perkembangan Siswa berkala.</li>' +
                                '<li>Menciptakan lingkungan belajar ber-AC yang aman, bersih, ramah, dan bebas tekanan.</li>' +
                            '</ul>' +
                        '</div>' +
                    '</div>' +
                '</div>' +
            '</section>' +

            // GALLERY / OUR ACTIVITIES
            '<section id="sec-gallery" class="pub-section">' +
                '<div class="pub-container">' +
                    '<div class="pub-section-head">' +
                        '<span class="pub-section-eyebrow">Gallery &amp; Activities</span>' +
                        '<h2 class="pub-section-title">Dokumentasi Kegiatan Belajar di Kelas</h2>' +
                        '<p class="pub-section-sub">Suasana belajar ceria, diskusi aktif, dan momen bertumbuh bersama tutor Trika Sentia.</p>' +
                    '</div>' +
                    '<div class="pub-gallery-grid">' + galleryHtml + '</div>' +

                    '<div class="pub-mid-banner" style="margin-top:42px;">' +
                        '<div>' +
                            '<h3>Komitmen Kualitas Belajar Setiap Pertemuan</h3>' +
                            '<p style="margin:0; font-size:13.5px; color:#FCE7CC;">Setiap kehadiran siswa, jurnal materi tutor, hingga capaian belajar tercatat rapi dalam sistem internal kami demi transparansi bagi orang tua.</p>' +
                        '</div>' +
                        '<div class="pub-mid-metrics">' +
                            '<div class="pub-mid-metric-box"><strong>10</strong><span>Max Siswa/Kelas</span></div>' +
                            '<div class="pub-mid-metric-box"><strong>4</strong><span>Program Utama</span></div>' +
                            '<div class="pub-mid-metric-box"><strong>100%</strong><span>Terpantau Rapor</span></div>' +
                        '</div>' +
                    '</div>' +
                '</div>' +
            '</section>' +

            // TESTIMONIALS
            '<section id="sec-testimonials" class="pub-section pub-section-cream">' +
                '<div class="pub-container">' +
                    '<div class="pub-section-head">' +
                        '<span class="pub-section-eyebrow">Testimonials</span>' +
                        '<h2 class="pub-section-title">Dipercaya Orang Tua Siswa</h2>' +
                        '<p class="pub-section-sub">Cerita nyata dari para orang tua yang mempercayakan pendampingan belajar buah hatinya di Trika Sentia.</p>' +
                    '</div>' +
                    '<div class="pub-testi-grid">' + testiHtml + '</div>' +
                '</div>' +
            '</section>' +

            // FAQ
            '<section id="sec-faq" class="pub-section">' +
                '<div class="pub-container">' +
                    '<div class="pub-section-head">' +
                        '<span class="pub-section-eyebrow">Frequently Asked Questions</span>' +
                        '<h2 class="pub-section-title">Pertanyaan yang Sering Diajukan</h2>' +
                        '<p class="pub-section-sub">Jawaban ringkas seputar kuota kelas, waiting list, biaya, dan laporan perkembangan belajar.</p>' +
                    '</div>' +
                    '<div class="pub-faq-list">' + faqHtml + '</div>' +
                '</div>' +
            '</section>' +

            // REGISTRATION (4 LANGKAH + FORM)
            '<section id="sec-registration" class="pub-section pub-section-soft">' +
                '<div class="pub-container">' +
                    '<div class="pub-reg-grid">' +
                        '<div>' +
                            '<span class="pub-section-eyebrow">Registration</span>' +
                            '<h2 class="pub-section-title" style="text-align:left;">Bergabung Bersama Trika Sentia dalam 4 Langkah Mudah</h2>' +
                            '<p class="pub-section-sub" style="text-align:left;">Isi formulir di samping. Jika kelas sedang penuh, sistem otomatis menempatkan ananda di Waiting List prioritas kami.</p>' +
                            '<div class="pub-steps-list">' +
                                '<div class="pub-step-row"><div class="pub-step-num s1">1</div><div><strong>Isi Formulir Online</strong><div class="ts-text-muted">Pilih program belajar &amp; lengkapi data siswa beserta nomor WhatsApp orang tua.</div></div></div>' +
                                '<div class="pub-step-row"><div class="pub-step-num s2">2</div><div><strong>Cek Kuota &amp; Konfirmasi WA</strong><div class="ts-text-muted">Miss Ratna / Admin mengonfirmasi jadwal kelas yang tersedia atau nomor antrean Waiting List.</div></div></div>' +
                                '<div class="pub-step-row"><div class="pub-step-num s3">3</div><div><strong>Penempatan Kelas</strong><div class="ts-text-muted">Penyesuaian jenjang, hari belajar, dan tutor pendamping sesuai kebutuhan anak.</div></div></div>' +
                                '<div class="pub-step-row"><div class="pub-step-num s4">4</div><div><strong>Mulai Belajar!</strong><div class="ts-text-muted">Ananda siap bertumbuh di kelas ber-AC nyaman dengan laporan perkembangan berkala.</div></div></div>' +
                            '</div>' +
                        '</div>' +

                        '<div class="pub-reg-form-card">' +
                            '<h3>📝 Formulir Pendaftaran Siswa</h3>' +
                            '<p style="margin:0 0 16px; font-size:13px; color:#FCE7CC;">Daftar program reguler atau masuk Waiting List resmi.</p>' +
                            '<div id="pub-reg-quota-info" class="pub-reg-quota-info">ℹ️ Pilih program belajar untuk melihat status ketersediaan kursi secara langsung.</div>' +
                            '<form id="pub-form-registration" onsubmit="window.tsPublic.handleRegistrationSubmit(event)">' +
                                '<div class="ts-form-group">' +
                                    '<label class="ts-label">Pilih Program Belajar *</label>' +
                                    '<select id="pub-reg-program" class="ts-select" required onchange="window.tsPublic.onProgramSelectChange()">' + programOptionsHtml + '</select>' +
                                '</div>' +
                                '<div class="ts-form-group">' +
                                    '<label class="ts-label">Pilihan Jenis Kelas *</label>' +
                                    '<select id="pub-reg-jenis" class="ts-select" required><option value="Reguler">Reguler</option><option value="Privat">Privat</option><option value="Intensif">Intensif</option></select>' +
                                '</div>' +
                                '<div class="ts-form-group">' +
                                    '<label class="ts-label">Nama Lengkap Calon Siswa *</label>' +
                                    '<input type="text" id="pub-reg-nama" class="ts-input" placeholder="Contoh: Nadia Putri" required>' +
                                '</div>' +
                                '<div class="ts-form-group">' +
                                    '<label class="ts-label">Sekolah Siswa &amp; Jenjang</label>' +
                                    '<div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">' +
                                        '<input type="text" id="pub-reg-sekolah" class="ts-input" placeholder="Nama Sekolah (misal: SDN 004)">' +
                                        '<input type="text" id="pub-reg-jenjang" class="ts-input" placeholder="Kelas (misal: Kelas 3 SD)">' +
                                    '</div>' +
                                '</div>' +
                                '<div class="ts-form-group">' +
                                    '<label class="ts-label">Alamat Rumah</label>' +
                                    '<input type="text" id="pub-reg-alamat" class="ts-input" placeholder="Contoh: Perum Pemda II Blok B No. 12, Batu Aji">' +
                                '</div>' +
                                '<div class="ts-form-group">' +
                                    '<label class="ts-label">Nama Orang Tua / Wali *</label>' +
                                    '<input type="text" id="pub-reg-ortu" class="ts-input" placeholder="Contoh: Ibu Rina" required>' +
                                '</div>' +
                                '<div class="ts-form-group">' +
                                    '<label class="ts-label">Nomor WhatsApp Aktif *</label>' +
                                    '<input type="tel" id="pub-reg-wa" class="ts-input" placeholder="Contoh: 0812-3456-7890" required>' +
                                '</div>' +
                                '<div class="ts-form-group">' +
                                    '<label class="ts-label">Catatan / Preferensi Jadwal (Opsional)</label>' +
                                    '<textarea id="pub-reg-catatan" class="ts-textarea" rows="2" placeholder="Misal: Bisa mulai hari Senin sore..."></textarea>' +
                                '</div>' +
                                '<button type="submit" id="pub-reg-submit-btn" class="ts-btn ts-btn-gold ts-w-full" style="padding:13px;">Kirim Pendaftaran ➔</button>' +
                            '</form>' +
                        '</div>' +
                    '</div>' +
                '</div>' +
            '</section>' +

            // CONTACT US & FOOTER
            '<footer id="sec-contact" class="pub-footer">' +
                '<div class="pub-container">' +
                    '<div class="pub-footer-grid">' +
                        '<div>' +
                            '<div class="pub-footer-logo-badge">' +
                                '<img src="./logo-trika.png" alt="Trika Sentia Learning Centre">' +
                            '</div>' +
                            '<p style="font-size:13px; margin:0 0 12px; color:#E8D5C4;">' + esc(cfg.tagline) + '</p>' +
                            '<div style="font-size:12.5px; color:var(--ts-gold); font-weight:700;">' + esc(cfg.levelsText) + '</div>' +
                        '</div>' +

                        '<div>' +
                            '<h4>Menu Utama</h4>' +
                            '<ul class="pub-footer-links">' +
                                '<li><a href="#sec-home" onclick="event.preventDefault(); window.tsPublic.scrollToSection(\'sec-home\')">Beranda</a></li>' +
                                '<li><a href="#sec-about" onclick="event.preventDefault(); window.tsPublic.scrollToSection(\'sec-about\')">About Trika Sentia</a></li>' +
                                '<li><a href="#sec-programs" onclick="event.preventDefault(); window.tsPublic.scrollToSection(\'sec-programs\')">Our Programs</a></li>' +
                                '<li><a href="#sec-gallery" onclick="event.preventDefault(); window.tsPublic.scrollToSection(\'sec-gallery\')">Gallery &amp; Activities</a></li>' +
                                '<li><a href="#sec-faq" onclick="event.preventDefault(); window.tsPublic.scrollToSection(\'sec-faq\')">FAQ</a></li>' +
                            '</ul>' +
                        '</div>' +

                        '<div>' +
                            '<h4>Layanan &amp; Akses</h4>' +
                            '<ul class="pub-footer-links">' +
                                '<li><a href="javascript:void(0)" onclick="window.tsPublic.openBrosur(\'ALL\')">📄 Download Brosur PDF</a></li>' +
                                '<li><a href="#sec-registration" onclick="event.preventDefault(); window.tsPublic.scrollToSection(\'sec-registration\')">📝 Formulir Pendaftaran</a></li>' +
                                '<li><a href="javascript:void(0)" onclick="window.tsApp.openLoginOrPortal()">🔐 Staff Portal (Tim Trika)</a></li>' +
                            '</ul>' +
                        '</div>' +

                        '<div>' +
                            '<h4>Contact Us</h4>' +
                            '<ul class="pub-footer-links">' +
                                '<li>📍 ' + esc(cfg.address) + '</li>' +
                                '<li>📞 WhatsApp: <b>' + esc(cfg.whatsappDisplay) + '</b></li>' +
                                '<li>📸 Instagram: <b>' + esc(cfg.instagram) + '</b></li>' +
                                '<li style="margin-top:8px;">' +
                                    '<a href="' + esc(cfg.mapsEmbedUrl) + '" target="_blank" rel="noopener" class="ts-btn ts-btn-gold ts-btn-xs">🗺️ Buka Peta Lokasi</a>' +
                                '</li>' +
                            '</ul>' +
                        '</div>' +
                    '</div>' +

                    '<div class="pub-footer-bottom">' +
                        '<span>© ' + new Date().getFullYear() + ' ' + esc(cfg.brandName) + '. All rights reserved.</span>' +
                        '<span>Belajar Sepenuh Hati, Bertumbuh Setiap Hari.</span>' +
                    '</div>' +
                '</div>' +
            '</footer>' +

            // FLOATING WHATSAPP BUTTON
            '<button type="button" class="pub-wa-float" onclick="window.tsApp.openWhatsApp(\'' + esc(cfg.whatsappNumber) + '\', \'Halo Trika Sentia Learning Centre, saya ingin bertanya mengenai program bimbel.\')" title="Chat WhatsApp Trika Sentia">' +
                '💬 <span>Tanya via WhatsApp</span>' +
            '</button>';
    };
})();