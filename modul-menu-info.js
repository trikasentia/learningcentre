/* =========================================================================
   TRIKA SENTIA — IKON INFO (i) DI UJUNG KANAN SETIAP TOMBOL RUANG SIDEBAR
   File: modul-menu-info.js
   - Menampilkan ikon (i) rapi di sisi kanan setiap tombol menu sidebar
   - Klik (i) membuka penjelasan detail per poin yang mudah dipahami orang awam
   - Tidak memicu perpindahan tab saat ikon (i) diklik
   ========================================================================= */

(function() {
    var ROOM_INFO_MAP = {
        "dashboard": {
            icon: "🏠",
            title: "Beranda",
            tagline: "Halaman utama untuk aktivitas harian dan ringkasan kondisi bimbel hari ini.",
            who: "Semua Karyawan (Manager, Admin, Fulltimer, & Tutor)",
            points: [
                { bold: "Absen Masuk & Pulang (Check-in / Check-out):", text: "Tombol cepat di bagian atas untuk mencatat kehadiran kerja harian sesuai shift dengan verifikasi lokasi GPS." },
                { bold: "Isi Mood Harian:", text: "Mencatat suasana hati Anda hari ini agar kondisi tim tetap terpantau dan saling mendukung." },
                { bold: "Info Hari Ini & Peringatan Otomatis:", text: "Menampilkan pemberitahuan penting secara otomatis, seperti calon siswa yang masuk Waiting List atau kelas yang kursinya sudah penuh." },
                { bold: "Kalender Jadwal Mengajar:", text: "Melihat jadwal sesi hari ini atau mingguan. Klik kotak sesi untuk langsung isi presensi, atau klik slot kosong untuk menambah catatan." },
                { bold: "Tombol Akses Cepat:", text: "Jalan pintas 1-klik untuk tambah siswa baru, tukar jadwal, isi presensi mengajar, dan membuka kalender mood." }
            ],
            tip: "Biasakan membuka Beranda setiap mulai bekerja untuk Check-in, cek Info Hari Ini, dan memastikan jadwal mengajar Anda aman."
        },
        "sesiku": {
            icon: "📚",
            title: "Sesiku",
            tagline: "Ruang kerja khusus tutor untuk mengelola kelas yang sedang diajar setiap hari.",
            who: "Tutor, Fulltimer, Admin, & Manager yang mengajar",
            points: [
                { bold: "Daftar Sesi Mengajar:", text: "Menampilkan seluruh jadwal kelas yang menjadi tanggung jawab Anda hari ini maupun sepanjang minggu." },
                { bold: "Presensi Siswa per Sesi:", text: "Mencatat kehadiran murid (hadir, izin, sakit, atau alpa) secara langsung pada sesi yang sedang berjalan." },
                { bold: "Jurnal & Catatan Belajar:", text: "Menuliskan topik materi yang baru diajarkan serta catatan perkembangan singkat siswa setelah kelas selesai." },
                { bold: "Pantau Sesi Pengganti:", text: "Memudahkan tutor melihat jika ada kelas pengganti atau perubahan jadwal sementara dari koordinasi admin." }
            ],
            tip: "Segera isi presensi mengajar tepat setelah kelas selesai agar tercatat rapi dan tidak terkena pengurangan poin Trika Stars."
        },
        "siswa-mutasi": {
            icon: "👥",
            title: "Jadwal & Siswa",
            tagline: "Pusat database seluruh siswa, pengaturan jadwal kelas, kuota kursi, dan daftar tunggu.",
            who: "Manager, Admin, & Fulltimer",
            points: [
                { bold: "Database Siswa Lengkap:", text: "Menambah siswa baru, mengedit profil siswa, melihat jenjang kelas, program yang diambil, dan nomor kontak orang tua." },
                { bold: "Atur Jadwal & Kapasitas Sesi:", text: "Membuat sesi kelas baru, mengatur batas maksimal siswa per sesi, dan menempatkan siswa ke jadwal yang sesuai." },
                { bold: "Daftar Tunggu (Waiting List):", text: "Menampung calon siswa baru saat kuota sesi penuh agar tidak terlewat ketika ada kursi kosong." },
                { bold: "Mutasi & Status Siswa:", text: "Mencatat riwayat siswa yang pindah jadwal, ganti program, cuti sementara, atau berhenti belajar dengan tertib." }
            ],
            tip: "Periksa kapasitas kursi sebelum memasukkan siswa baru agar pembagian kelompok belajar tetap nyaman dan merata."
        },
        "spp-keuangan": {
            icon: "💳",
            title: "Keuangan",
            tagline: "Ruang pencatatan pembayaran SPP siswa serta arus kas pemasukan dan pengeluaran bimbel.",
            who: "Manager, Admin, & Fulltimer",
            points: [
                { bold: "Tagihan & Pembayaran SPP:", text: "Mencatat pembayaran bulanan siswa, memantau siapa yang sudah lunas atau belum bayar, serta menyimpan riwayat transaksi." },
                { bold: "Pemasukan & Pengeluaran Operasional:", text: "Merekap kas masuk lain dan seluruh biaya operasional harian/bulanan agar pembukuan selalu rapi." },
                { bold: "Rekap & Pemantauan Kas:", text: "Membantu melihat total pendapatan dan pengeluaran secara ringkas tanpa perlu menghitung manual." },
                { bold: "Simulasi & Evaluasi Keuangan:", text: "Membantu perencanaan anggaran dan pengecekan bukti pembayaran saat orang tua menanyakan status SPP." }
            ],
            tip: "Catat setiap pembayaran atau pengeluaran di hari yang sama agar saldo kas selalu akurat saat tutup buku bulanan."
        },
        "brosur-sop": {
            icon: "📂",
            title: "Dokumen",
            tagline: "Perpustakaan dokumen resmi lembaga berisi SOP kerja, brosur program, dan arsip penting.",
            who: "Semua Karyawan",
            points: [
                { bold: "SOP & Panduan Kerja:", text: "Berisi aturan kerja dan standar pelayanan Trika Sentia agar seluruh tim memiliki acuan yang seragam." },
                { bold: "Brosur & Info Program Terbaru:", text: "Menyimpan brosur kelas, daftar biaya, dan materi informasi yang siap dibagikan ke calon orang tua siswa." },
                { bold: "Arsip Resmi Lembaga:", text: "Semua file penting tersimpan terpusat di satu tempat sehingga tidak perlu lagi mencari-cari di tumpukan chat." }
            ],
            tip: "Gunakan dokumen dan brosur dari ruang ini agar informasi yang diberikan ke orang tua selalu versi paling baru."
        },
        "rapor-siswa": {
            icon: "📄",
            title: "Rapor",
            tagline: "Ruang pembuatan, pengisian evaluasi, dan pencetakan rapor resmi siswa dalam format PDF.",
            who: "Semua Karyawan (Tutor, Fulltimer, Admin, & Manager)",
            points: [
                { bold: "Input Nilai & Evaluasi Belajar:", text: "Memasukkan capaian akademik, keaktifan kelas, serta catatan saran perkembangan untuk setiap siswa." },
                { bold: "Cetak & Export Rapor PDF:", text: "Mengubah data evaluasi menjadi file rapor PDF resmi berkop Trika Sentia yang rapi dan siap dikirim ke orang tua." },
                { bold: "Arsip Perkembangan Siswa:", text: "Menyimpan riwayat rapor periode sebelumnya agar kemajuan belajar anak mudah dibandingkan dari waktu ke waktu." }
            ],
            tip: "Gunakan bahasa yang positif, konkret, dan membangun pada bagian catatan guru agar orang tua memahami kemajuan anaknya."
        },
        "admin-ops": {
            icon: "📋",
            title: "Tim",
            tagline: "Ruang khusus Manager untuk mengelola data karyawan, jadwal shift, dan memantau kinerja tim.",
            who: "Khusus Manager",
            points: [
                { bold: "Kelola Akun & Peran Tim:", text: "Menambah karyawan baru, memperbarui profil, dan mengatur hak akses (Manager, Admin, Fulltimer, atau Tutor)." },
                { bold: "Pantau Kehadiran & Shift:", text: "Melihat rekap jam masuk/pulang (check-in/check-out), ketepatan waktu, dan jadwal kerja seluruh karyawan." },
                { bold: "Koordinasi Operasional & Tukar Jadwal:", text: "Memantau kelancaran tugas harian tim serta meninjau pergantian jadwal atau sesi pengganti." }
            ],
            tip: "Gunakan data kehadiran di ruang Tim sebagai bahan verifikasi yang adil saat mencatat poin kinerja di Trika Stars."
        },
        "trika-stars": {
            icon: "⭐",
            title: "Trika Stars",
            tagline: "Sistem poin kinerja bulanan untuk semua karyawan yang bisa ditabung dan ditukar hadiah/voucher.",
            who: "Semua Karyawan (Pengaturan & Persetujuan Khusus Manager)",
            points: [
                { bold: "Saldo & Tabungan Stars:", text: "Menampilkan total Stars Anda. Poin tidak pernah hangus di akhir bulan dan otomatis dibawa ke bulan berikutnya." },
                { bold: "Katalog Hadiah & Penukaran:", text: "Tukar Stars mulai dari 150 Stars (voucher Rp15.000 hingga hadiah Rp150.000) dengan aturan maksimal 1 kali penukaran per bulan kalender." },
                { bold: "Riwayat Tambah & Kurang Stars:", text: "Melihat catatan transparan setiap kali Stars bertambah dari kontribusi/disiplin atau berkurang karena pelanggaran." },
                { bold: "Panel Kelola Manager (Khusus Manager):", text: "Tempat Manager mencatat poin tim, memantau saldo seluruh karyawan, menyetujui klaim hadiah, dan mengatur katalog." }
            ],
            tip: "Anda boleh memilih hadiah lebih kecil setiap bulan atau menabung Stars beberapa bulan untuk mengejar hadiah yang lebih besar."
        },
        "my-files": {
            icon: "🗂️",
            title: "My Files",
            tagline: "Ruang penyimpanan file kerja pribadi di cloud untuk menyimpan worksheet, PDF, dan bahan ajar.",
            who: "Semua Karyawan",
            points: [
                { bold: "Unggah & Simpan Bahan Ajar:", text: "Menyimpan file gambar, dokumen PDF, soal latihan, atau catatan pribadi agar aman dan tidak memenuhi memori HP." },
                { bold: "Bisa Dibuka dari Perangkat Mana Saja:", text: "File yang tersimpan bisa diakses kembali kapan pun Anda login dari laptop maupun HP." },
                { bold: "Terpisah Rapi dari Dokumen Lembaga:", text: "Memudahkan Anda mengatur koleksi materi pribadi tanpa tercampur dengan arsip resmi di menu Dokumen." }
            ],
            tip: "Beri nama file yang jelas (misal: 'SD4_MTK_Pecahan.pdf') agar cepat ditemukan saat dibutuhkan mendadak di kelas."
        },
        "bank-soal": {
            icon: "📖",
            title: "Ruang Belajar",
            tagline: "Ruangan kerja layar penuh khusus untuk menyusun materi ajar, TP, kuis interaktif, dan Bank Soal.",
            who: "Semua Karyawan (Tutor, Fulltimer, Admin, & Manager)",
            points: [
                { bold: "Panel Kiri Khusus (Ikon ☰):", text: "Saat masuk, tampilan berpindah penuh ke Ruang Belajar dengan daftar khusus berisi Program, Kelas, Mapel, Bab, Daftar Isi, Daftar TP, dan Bank Soal." },
                { bold: "Lembar Materi A4 Landscape:", text: "Menyusun materi tepat ukuran kertas A4 Landscape lengkap dengan tabel, gambar/video, rumus, coretan (Draw), mode presentasi 1-Page, dan cetak PDF." },
                { bold: "Kartu TP Bernomor Otomatis:", text: "Setiap Bab & Sub-Bab memiliki poin Tujuan Pembelajaran (1.1, 1.2, dst.) yang terhubung langsung ke materi dan input soal." },
                { bold: "Blok Kuis & Bank Soal Tersinkron:", text: "Membuat kuis interaktif di halaman materi yang otomatis tersimpan ke Bank Soal, atau menarik soal dari Bank Soal ke kuis." }
            ],
            tip: "Gunakan tombol '← Kembali ke Portal' di pojok kanan atas kapan saja Anda ingin kembali ke menu utama Trika Sentia."
        },
        "pre-post-test": {
            icon: "📝",
            title: "Bank Soal",
            tagline: "Pusat kumpulan soal latihan serta evaluasi Pre-Test & Post-Test siswa dalam satu tempat.",
            who: "Semua Karyawan (Tutor, Fulltimer, Admin, & Manager)",
            points: [
                { bold: "Ruang Bank Soal Latihan:", text: "Menyimpan, mengelola, dan menyusun koleksi soal latihan berdasarkan kelas, mapel, bab, topik, dan tingkat kesulitan (LOTS, MOTS, HOTS), lengkap dengan cetak LJK dan paket soal." },
                { bold: "Ruang Pre-Test & Post-Test:", text: "Menjalankan tes kemampuan awal (Pre-Test) dan tes akhir (Post-Test) untuk mengukur peningkatan pemahaman siswa secara objektif." },
                { bold: "Antrean Siap Post-Test Otomatis:", text: "Menampilkan daftar siswa yang sudah menyelesaikan Pre-Test sehingga tutor bisa langsung mengarahkan ke Post-Test dengan 1 klik." },
                { bold: "Tersinkron dengan Ruang Belajar:", text: "Soal yang dibuat di sini dapat ditarik ke kuis Ruang Belajar, dan sebaliknya soal dari TP Ruang Belajar otomatis tersimpan di Bank Soal." }
            ],
            tip: "Pindah antara ruang Bank Soal Latihan dan Pre-Test & Post-Test lewat dua tombol di bagian paling atas halaman."
        },
        "pengaturan": {
            icon: "⚙️",
            title: "Pengaturan",
            tagline: "Ruang konfigurasi identitas lembaga, preferensi sistem, dan pemeliharaan data portal.",
            who: "Manager, Admin, & Fulltimer",
            points: [
                { bold: "Identitas & Profil Lembaga:", text: "Mengatur nama lembaga, alamat, kontak resmi, serta informasi yang tampil di web publik dan kop rapor." },
                { bold: "Konfigurasi Teknis & Cloud:", text: "Mengelola pengaturan koneksi penyimpanan cloud (Firebase/Cloudinary) agar data tersinkron lancar antar perangkat." },
                { bold: "Cadangan & Pemeliharaan Data:", text: "Membantu menjaga keamanan data portal melalui fitur backup/export atau pembaruan pengaturan sistem." }
            ],
            tip: "Pastikan perubahan di menu Pengaturan dilakukan dengan hati-hati karena berpengaruh langsung ke tampilan dan sistem portal."
        }
    };

    var LABEL_TO_ID = {
        "beranda": "dashboard",
        "sesiku": "sesiku",
        "jadwal & siswa": "siswa-mutasi",
        "keuangan": "spp-keuangan",
        "dokumen": "brosur-sop",
        "rapor": "rapor-siswa",
        "tim": "admin-ops",
        "trika stars": "trika-stars",
        "my files": "my-files",
        "ruang belajar": "bank-soal",
        "bank soal": "pre-post-test",
        "pre/post test": "pre-post-test",
        "pengaturan": "pengaturan"
    };

    function esc(s) {
        return window.tsApp ? window.tsApp.escapeHtml(s) : String(s || "");
    }

    function escJs(s) {
        return window.tsApp ? window.tsApp.escapeJsStr(s) : String(s || "").replace(/\\/g, "\\\\").replace(/'/g, "\\'");
    }

    function injectInfoStyles() {
        if (document.getElementById("ts-menu-info-css")) return;
        var st = document.createElement("style");
        st.id = "ts-menu-info-css";
        st.textContent =
            ".portal-sidebar .ts-has-menu-info { position:relative !important; padding-right:36px !important; }" +
            ".ts-menu-info-btn { position:absolute; right:8px; top:50%; transform:translateY(-50%); width:20px; height:20px; border-radius:50%; border:1.5px solid rgba(255,249,242,0.45); background:rgba(255,255,255,0.12); color:#FFF9F2; font-family:Georgia,serif; font-style:italic; font-weight:800; font-size:11.5px; line-height:1; display:inline-flex; align-items:center; justify-content:center; cursor:pointer; transition:0.15s; z-index:4; user-select:none; }" +
            ".ts-menu-info-btn:hover { background:#FBC02D; border-color:#FBC02D; color:#3B220E; transform:translateY(-50%) scale(1.12); }" +
            ".portal-sidebar .active .ts-menu-info-btn { background:rgba(74,43,19,0.28); border-color:rgba(255,255,255,0.75); color:#FFFFFF; }" +
            ".portal-sidebar .active .ts-menu-info-btn:hover { background:#FFFFFF; border-color:#FFFFFF; color:#C25E00; }" +
            ".ts-info-modal-hero { background:linear-gradient(135deg, #4A2B13, #8A4F1D); color:#FFF9F2; border-radius:12px; padding:14px 16px; margin-bottom:14px; display:flex; align-items:center; gap:12px; }" +
            ".ts-info-modal-ico { width:44px; height:44px; border-radius:12px; background:rgba(255,255,255,0.16); display:flex; align-items:center; justify-content:center; font-size:22px; flex-shrink:0; }" +
            ".ts-info-point-list { list-style:none; padding:0; margin:0 0 14px; display:flex; flex-direction:column; gap:8px; }" +
            ".ts-info-point-item { background:#FFFDF9; border:1px solid var(--ts-border); border-left:3.5px solid var(--ts-orange); border-radius:9px; padding:9px 12px; font-size:13px; line-height:1.5; color:var(--ts-text); }" +
            ".ts-info-tip-box { background:#E6F7F1; border:1px solid #9EE0CB; color:#0E5A45; border-radius:10px; padding:10px 12px; font-size:12.5px; line-height:1.5; margin-bottom:14px; }";
        document.head.appendChild(st);
    }

    function detectTabIdFromElement(el) {
        if (!el) return "";
        var attrId = el.getAttribute("data-tab") || el.getAttribute("data-menu-id") || el.getAttribute("data-id") || "";
        if (attrId && ROOM_INFO_MAP[attrId]) return attrId;

        var onclickStr = el.getAttribute("onclick") || "";
        var m = onclickStr.match(/openPortalTab\(\s*['"]([^'"]+)['"]/);
        if (m && m[1] && ROOM_INFO_MAP[m[1]]) return m[1];

        var clone = el.cloneNode(true);
        var oldBadge = clone.querySelector(".ts-menu-info-btn");
        if (oldBadge) oldBadge.remove();
        var cleanTxt = (clone.textContent || "")
            .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F]/gu, "")
            .replace(/\s+/g, " ")
            .trim()
            .toLowerCase();

        if (LABEL_TO_ID[cleanTxt]) return LABEL_TO_ID[cleanTxt];
        return "";
    }

    function attachInfoIconsToSidebar() {
        var sidebar = document.querySelector(".portal-sidebar");
        if (!sidebar) return;

        var buttons = sidebar.querySelectorAll("button, a");
        buttons.forEach(function(btn) {
            if (btn.querySelector(".ts-menu-info-btn")) return;
            var tabId = detectTabIdFromElement(btn);
            if (!tabId || !ROOM_INFO_MAP[tabId]) return;

            btn.classList.add("ts-has-menu-info");
            var infoSpan = document.createElement("span");
            infoSpan.className = "ts-menu-info-btn";
            infoSpan.setAttribute("role", "button");
            infoSpan.setAttribute("tabindex", "0");
            infoSpan.setAttribute("title", "Info Ruang: " + ROOM_INFO_MAP[tabId].title);
            infoSpan.setAttribute("aria-label", "Penjelasan ruang " + ROOM_INFO_MAP[tabId].title);
            infoSpan.textContent = "i";

            var openFn = function(e) {
                e.preventDefault();
                e.stopPropagation();
                if (typeof e.stopImmediatePropagation === "function") e.stopImmediatePropagation();
                window.tsMenuInfo.open(tabId);
            };

            infoSpan.addEventListener("click", openFn, true);
            infoSpan.addEventListener("mousedown", function(e) { e.stopPropagation(); }, true);
            infoSpan.addEventListener("keydown", function(e) {
                if (e.key === "Enter" || e.key === " ") openFn(e);
            });

            btn.appendChild(infoSpan);
        });
    }

    window.tsMenuInfo = {
        open: function(tabId) {
            var info = ROOM_INFO_MAP[tabId];
            if (!info || !window.tsApp || typeof window.tsApp.openDynamicModal !== "function") return;

            var pointsHtml = info.points.map(function(pt) {
                return '<li class="ts-info-point-item"><b>' + esc(pt.bold) + '</b> ' + esc(pt.text) + '</li>';
            }).join("");

            var html =
                '<div class="ts-info-modal-hero">' +
                    '<div class="ts-info-modal-ico">' + esc(info.icon) + '</div>' +
                    '<div>' +
                        '<div style="font-family:var(--ts-font-display); font-size:18px; font-weight:700; color:#FBC02D;">Ruang ' + esc(info.title) + '</div>' +
                        '<div style="font-size:12.5px; color:#FFF9F2; margin-top:2px; line-height:1.45;">' + esc(info.tagline) + '</div>' +
                    '</div>' +
                '</div>' +
                '<div style="font-size:12px; color:var(--ts-muted); margin-bottom:10px;">👤 <b>Digunakan oleh:</b> ' + esc(info.who) + '</div>' +
                '<div style="font-weight:800; font-size:13.5px; color:var(--ts-brown-dark); margin-bottom:8px;">✨ Apa Saja yang Bisa Dilakukan di Sini?</div>' +
                '<ul class="ts-info-point-list">' + pointsHtml + '</ul>' +
                '<div class="ts-info-tip-box"><b>💡 Tips Praktis:</b> ' + esc(info.tip) + '</div>' +
                '<div style="display:flex; justify-content:flex-end; gap:8px; flex-wrap:wrap;">' +
                    '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsApp.closeModal(\'modal-ts-dynamic\')">Tutup</button>' +
                    '<button type="button" class="ts-btn ts-btn-primary ts-btn-sm" onclick="window.tsApp.closeModal(\'modal-ts-dynamic\'); window.tsApp.openPortalTab(\'' + escJs(tabId) + '\')">🚀 Buka ' + esc(info.title) + '</button>' +
                '</div>';

            window.tsApp.openDynamicModal("ℹ️ Panduan Ruang: " + info.title, html, 600);
        },
        refresh: attachInfoIconsToSidebar
    };

    function boot() {
        injectInfoStyles();
        attachInfoIconsToSidebar();

        var sidebar = document.querySelector(".portal-sidebar");
        if (sidebar && !sidebar.getAttribute("data-info-obs")) {
            sidebar.setAttribute("data-info-obs", "1");
            new MutationObserver(function() {
                attachInfoIconsToSidebar();
            }).observe(sidebar, { childList: true, subtree: true });
        }
    }

    document.addEventListener("DOMContentLoaded", function() {
        boot();
        setTimeout(boot, 500);
        setInterval(attachInfoIconsToSidebar, 1800);
    });
})();