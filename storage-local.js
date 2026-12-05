/* =========================================================================
   TRIKA SENTIA — LOCAL STORAGE ADAPTER & MASTER SEED DATA (V5)
   3 Komponen Jadwal Sesi:
   - Ruangan : Vivara, Floria, Semaya, Akara
   - Program : Calistung, English, Bimbel SD, MIPA SMP
   - Kelas   : Reguler, Privat, Intensif
   Mendukung Manager ikut mengajar & sinkronisasi data siswa per sesi.
   ========================================================================= */

(function() {
    var STORAGE_KEY = "trika_sentia_db_v1";
    var DAYS_ORDER = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"];
    var DEFAULT_ROOMS = ["Vivara", "Floria", "Semaya", "Akara"];
    var CLASS_TYPES = ["Reguler", "Privat", "Intensif"];

    function getOffsetMonthKey(offsetMonths) {
        var d = new Date();
        d.setDate(1);
        d.setMonth(d.getMonth() + offsetMonths);
        return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
    }

    function buildDefaultClosings() {
        var m3 = getOffsetMonthKey(-3);
        var m2 = getOffsetMonthKey(-2);
        var m1 = getOffsetMonthKey(-1);
        var obj = {};
        obj[m3] = { monthKey: m3, totalIncome: 3200000, totalExpense: 1950000, netIncome: 1250000, closedAt: m3 + "-28 20:00", closedBy: "Miss Ratna", note: "Tutup buku bulanan" };
        obj[m2] = { monthKey: m2, totalIncome: 3850000, totalExpense: 2100000, netIncome: 1750000, closedAt: m2 + "-28 20:00", closedBy: "Miss Ratna", note: "Pertumbuhan siswa baru" };
        obj[m1] = { monthKey: m1, totalIncome: 3500000, totalExpense: 2200000, netIncome: 1300000, closedAt: m1 + "-28 20:00", closedBy: "Miss Ratna", note: "Perawatan AC & cetak modul" };
        return obj;
    }

    function buildDefaultExpenses() {
        var today = new Date();
        var ym = today.getFullYear() + "-" + String(today.getMonth() + 1).padStart(2, "0");
        return [
            { id: "exp_001", date: ym + "-03", monthKey: ym, kategori: "Listrik & Wi-Fi", keterangan: "Tagihan Wi-Fi Trika & Token Listrik", amount: 350000, by: "Miss Ratna" },
            { id: "exp_002", date: ym + "-06", monthKey: ym, kategori: "ATK & Modul", keterangan: "Cetak worksheet Calistung & spidol papan tulis", amount: 85000, by: "Miss Ratna" }
        ];
    }

    function buildDefaultOtherIncomes() {
        var today = new Date();
        var ym = today.getFullYear() + "-" + String(today.getMonth() + 1).padStart(2, "0");
        return [
            { id: "inc_001", date: ym + "-05", monthKey: ym, kategori: "Modul & Buku", keterangan: "Pembelian buku latihan siswa baru", amount: 150000, by: "Miss Ratna" }
        ];
    }

    function buildDefaultSchedules() {
        return [
            { id: "sch_001", programId: "prog_calistung", jenisKelas: "Reguler",  hari: "Senin",  jamMulai: "14:00", durasiMenit: 60, ruangan: "Vivara", maxSiswa: 2,  tutorUsernames: ["sari"],          studentIds: ["std_001", "std_002"] },
            { id: "sch_002", programId: "prog_calistung", jenisKelas: "Reguler",  hari: "Rabu",   jamMulai: "15:00", durasiMenit: 60, ruangan: "Vivara", maxSiswa: 2,  tutorUsernames: ["sari"],          studentIds: ["std_001", "std_002"] },
            { id: "sch_003", programId: "prog_calistung", jenisKelas: "Reguler",  hari: "Jumat",  jamMulai: "14:30", durasiMenit: 60, ruangan: "Vivara", maxSiswa: 2,  tutorUsernames: ["sari", "ratna"], studentIds: ["std_001", "std_002"] },

            { id: "sch_004", programId: "prog_sd",        jenisKelas: "Reguler",  hari: "Senin",  jamMulai: "15:30", durasiMenit: 90, ruangan: "Floria", maxSiswa: 10, tutorUsernames: ["sari"],          studentIds: ["std_003"] },
            { id: "sch_005", programId: "prog_sd",        jenisKelas: "Reguler",  hari: "Rabu",   jamMulai: "16:30", durasiMenit: 90, ruangan: "Floria", maxSiswa: 10, tutorUsernames: ["sari", "dika"],  studentIds: ["std_003"] },
            { id: "sch_006", programId: "prog_sd",        jenisKelas: "Intensif", hari: "Jumat",  jamMulai: "16:00", durasiMenit: 90, ruangan: "Semaya", maxSiswa: 6,  tutorUsernames: ["sari"],          studentIds: ["std_003"] },

            { id: "sch_007", programId: "prog_smp",       jenisKelas: "Reguler",  hari: "Selasa", jamMulai: "16:00", durasiMenit: 90, ruangan: "Semaya", maxSiswa: 10, tutorUsernames: ["dika"],          studentIds: ["std_004"] },
            { id: "sch_008", programId: "prog_smp",       jenisKelas: "Intensif", hari: "Kamis",  jamMulai: "15:30", durasiMenit: 90, ruangan: "Semaya", maxSiswa: 6,  tutorUsernames: ["dika", "ratna"], studentIds: ["std_004"] },
            { id: "sch_009", programId: "prog_smp",       jenisKelas: "Reguler",  hari: "Sabtu",  jamMulai: "09:30", durasiMenit: 90, ruangan: "Akara",  maxSiswa: 10, tutorUsernames: ["dika", "sari"],  studentIds: ["std_004"] },

            { id: "sch_010", programId: "prog_english",   jenisKelas: "Privat",   hari: "Selasa", jamMulai: "18:30", durasiMenit: 90, ruangan: "Akara",  maxSiswa: 3,  tutorUsernames: ["dika"],          studentIds: [] },
            { id: "sch_011", programId: "prog_english",   jenisKelas: "Reguler",  hari: "Kamis",  jamMulai: "18:00", durasiMenit: 90, ruangan: "Vivara", maxSiswa: 10, tutorUsernames: ["dika"],          studentIds: [] }
        ];
    }

    function buildSeedData() {
        var today = new Date();
        var yyyy = today.getFullYear();
        var mm = String(today.getMonth() + 1).padStart(2, "0");

        return {
            meta: { app: "TrikaSentia", version: "1.4.0", updatedAt: new Date().toISOString() },
            config: {
                brandName: "Trika Sentia Learning Centre",
                shortName: "Trika Sentia",
                tagline: "Belajar Sepenuh Hati, Bertumbuh Setiap Hari.",
                promoBanner: "PROMO AWAL TAHUN AJARAN — GRATIS Biaya Pendaftaran bagi 20 orang pertama!",
                levelsText: "TK - SD - SMP - SMA - UMUM",
                aboutTitle: "Tempat Belajar yang Hangat Seperti Rumah Kedua",
                aboutText: "Kami percaya setiap anak punya potensi unik. Dengan pendekatan yang sabar, terukur, dan menyenangkan, anak tidak hanya paham pelajaran sekolah, tetapi juga tumbuh rasa percaya dirinya.",
                visiText: "Menjadi pusat bimbingan belajar terpercaya di Batam yang menumbuhkan kecintaan belajar sepenuh hati dan karakter positif pada setiap siswa.",
                misiText: "Menyediakan pendampingan belajar intensif dengan rasio kelas kecil (maksimal 10 siswa).\nMembangun komunikasi aktif bersama orang tua melalui Rapor Perkembangan Siswa berkala.\nMenciptakan lingkungan belajar ber-AC yang aman, bersih, ramah, dan bebas tekanan.",
                address: "Perum Pemda II Batu Aji, Jalan Pulau Mendora No. 159, Batam",
                whatsappDisplay: "0878-8241-2877",
                whatsappNumber: "6287882412877",
                instagram: "@bimbeltrikasentia",
                email: "trikasentia.lc@gmail.com",
                resetVerifyEmail: "trikasentiaeducation@gmail.com",
                waTemplates: {
                    late: "Halo [Ortu],\nKami dari *[Bimbel]* mengabarkan bahwa ananda *[Siswa]* belum hadir di kelas hingga lebih dari 10 menit sejak jadwal dimulai.\nMohon informasinya apakah ada kendala di perjalanan. Terima kasih.",
                    alpha: "Halo [Ortu],\nKami dari *[Bimbel]* mengonfirmasi bahwa ananda *[Siswa]* sudah tercatat Alpha *[Total]* kali.\nMohon informasinya apakah ada kendala jadwal yang bisa kami bantu sesuaikan. Terima kasih.",
                    sppReminder: "Halo [Ortu],\nKami dari *[Bimbel]* mengingatkan dengan hormat terkait pembayaran SPP periode *[Periode]*:\n• Nama Siswa: [Siswa]\n• Program: [Program]\n• *Total yang Harus Dibayar: [TotalTagihan]*\n\nApabila sudah melakukan pembayaran, mohon kirimkan bukti transfer agar dapat kami centang di sistem. Terima kasih.",
                    rapor: "Halo [Ortu],\nBerikut kami lampirkan *PDF Rapor Perkembangan & Agenda Belajar* ananda *[Siswa]* untuk periode *[Periode]*.\n\nKehadiran: [Kehadiran]\nPerkembangan: *[Perkembangan]*\n\nTerima kasih atas kerja sama dan kepercayaan Bapak/Ibu bersama *[Bimbel]*."
                },
                resetEmailWebhookUrl: "",
                mapsEmbedUrl: "https://maps.google.com/?q=Perum+Pemda+II+Batu+Aji+Batam",
                alphaThreshold: 5,
                rooms: DEFAULT_ROOMS.slice(),
                gps: { enabled: false, lat: 1.0456, lng: 103.9721, radiusMeters: 100 },
                cloudinary: {
                    enabled: true,
                    cloudName: "gftacjon",
                    uploadPreset: "trika_preset"
                },
                firebase: {
                    enabled: true,
                    apiKey: "AIzaSyCQB1IfInDdd82PmcTeirG_uBrcTUSMZYY",
                    authDomain: "trika-sentia.firebaseapp.com",
                    databaseURL: "https://trika-sentia-default-rtdb.asia-southeast1.firebasedatabase.app",
                    projectId: "trika-sentia",
                    storageBucket: "trika-sentia.firebasestorage.app",
                    messagingSenderId: "394389832173",
                    appId: "1:394389832173:web:128fed31b943261064e7e4",
                    measurementId: "G-091F7W3N2L"
                },
                gdrive: {
                    enabled: true,
                    folderId: "1mIXvhAZf2rP9U0j36Qo2mDf8TOdeimKi",
                    folderUrl: "https://drive.google.com/drive/folders/1mIXvhAZf2rP9U0j36Qo2mDf8TOdeimKi",
                    scriptUrl: "https://script.google.com/macros/s/AKfycbw1jQAg2ZfuEjTh5OEH0LLZ4nNF9PhzWaJ0yV2C_tZs0-FlN4P2NPCKVrDF7ksJFBkj/exec"
                },
                cloudinary: {
                    enabled: true,
                    cloudName: "ISI_CLOUD_NAME_CLOUDINARY",
                    uploadPreset: "ISI_UPLOAD_PRESET_CLOUDINARY"
                },
                firebase: {
                    enabled: true,
                    apiKey: "ISI_API_KEY_FIREBASE",
                    projectId: "ISI_PROJECT_ID_FIREBASE",
                    databaseURL: "https://ISI_PROJECT_ID_FIREBASE-default-rtdb.asia-southeast1.firebasedatabase.app"
                },
                gdrive: {
                    enabled: true,
                    scriptUrl: "https://script.google.com/macros/s/ISI_DEPLOYMENT_ID_GDRIVE/exec"
                },
                highlights: [
                    { icon: "👩‍🏫", title: "Pengajar Profesional", desc: "Tutor sabar, berpengalaman, dan komunikatif mendampingi anak." },
                    { icon: "❄️", title: "Ruangan Nyaman ber-AC", desc: "Suasana kelas bersih, sejuk, dan kondusif untuk fokus belajar." },
                    { icon: "👥", title: "Maksimal 10 Siswa/Ruangan", desc: "Perhatian tutor lebih merata agar progres anak terpantau jelas." },
                    { icon: "📊", title: "Rapor Perkembangan Siswa", desc: "Laporan berkala yang transparan untuk orang tua setiap periode." }
                ],
                stats: [
                    { value: "4", label: "Program Unggulan", color: "brown" },
                    { value: "Max 10", label: "Siswa per Ruangan", color: "coral" },
                    { value: "4 Ruang", label: "Vivara • Floria • Semaya • Akara", color: "teal" },
                    { value: "Rutin", label: "Rapor Perkembangan", color: "orange" }
                ],
                network: {
                    strictWifiForAttendance: false,
                    wifiWhitelistIps: [],
                    emergencyMode: { active: false, activatedBy: "", activatedAt: "", expiresAt: 0, allowedIp: "", emergencyPin: "" }
                }
            },
            users: {
                ratna: { username: "ratna", password: "trika123", nama: "Miss Ratna", role: "manager",   canEmergency: true,  checkoutTime: "20:00", phone: "6287882412877", active: true },
                alifa: { username: "alifa", password: "trika123", nama: "Miss Alifa", role: "admin",     canEmergency: true,  checkoutTime: "18:00", monthlySalary: 2000000, phone: "6287882412877", active: true },
                nadia: { username: "nadia", password: "trika123", nama: "Miss Nadia", role: "fulltimer", canEmergency: false, checkoutTime: "20:00", monthlySalary: 2500000, phone: "6281200003333", active: true },
                sari:  { username: "sari",  password: "trika123", nama: "Miss Sari",  role: "tutor",     canEmergency: false, checkoutTime: "",      phone: "6281200001111", active: true },
                dika:  { username: "dika",  password: "trika123", nama: "Mr. Dika",   role: "tutor",     canEmergency: false, checkoutTime: "",      phone: "6281200002222", active: true }
            },
            programs: [
                { id: "prog_calistung", nama: "Calistung", jenjang: "TK & SD Awal", jenisKelas: "Reguler / Privat / Intensif", jumlahPertemuan: 12, durasiMenit: 60, biayaPerPertemuan: 15000, biayaPerBulan: 180000, biayaPromo: 100000, maxSiswaPerKelas: 10, deskripsi: "Fondasi membaca, menulis, dan berhitung dengan metode ceria agar anak siap masuk SD dengan percaya diri.", foto: "", warnaTag: "coral" },
                { id: "prog_english",   nama: "English",   jenjang: "SD - SMP - SMA - Umum", jenisKelas: "Reguler / Privat / Intensif", jumlahPertemuan: 8, durasiMenit: 90, biayaPerPertemuan: 25000, biayaPerBulan: 200000, biayaPromo: 150000, maxSiswaPerKelas: 10, deskripsi: "Latihan kosakata, tata bahasa, membaca, dan keberanian berbicara Bahasa Inggris dalam suasana interaktif.", foto: "", warnaTag: "brown" },
                { id: "prog_sd",        nama: "Bimbel SD", jenjang: "Kelas 1 - 6 SD", jenisKelas: "Reguler / Privat / Intensif", jumlahPertemuan: 12, durasiMenit: 90, biayaPerPertemuan: 20000, biayaPerBulan: 225000, biayaPromo: 125000, maxSiswaPerKelas: 10, deskripsi: "Pendampingan PR sekolah, penguatan konsep Matematika, IPA, Bahasa Indonesia, dan persiapan ulangan harian.", foto: "", warnaTag: "orange" },
                { id: "prog_smp",       nama: "MIPA SMP",  jenjang: "Kelas 7 - 9 SMP", jenisKelas: "Reguler / Privat / Intensif", jumlahPertemuan: 12, durasiMenit: 90, biayaPerPertemuan: 20000, biayaPerBulan: 225000, biayaPromo: 125000, maxSiswaPerKelas: 10, deskripsi: "Bedah konsep Matematika dan IPA secara runtut dari dasar hingga soal HOTS dan persiapan ujian semester.", foto: "", warnaTag: "teal" }
            ],
            tutors: [
                { id: "tut_sari", username: "sari", nama: "Miss Sari", spesialisasi: "Calistung & Bimbel SD", tglMulai: "2025-07-01", tglOff: "", status: "Aktif", phone: "0812-0000-1111", honorRates: { Reguler: 35000, Privat: 50000, Intensif: 45000 } },
                { id: "tut_dika", username: "dika", nama: "Mr. Dika", spesialisasi: "MIPA SMP & English", tglMulai: "2025-08-10", tglOff: "", status: "Aktif", phone: "0812-0000-2222", honorRates: { Reguler: 40000, Privat: 55000, Intensif: 50000 } }
            ],
            classes: [],
            schedules: buildDefaultSchedules(),
            scheduleOverrides: [],
            cancelledSessions: [],
            students: [
                { id: "std_001", nama: "Alya Putri Ramadhani", sekolah: "TK Pembina Batu Aji", alamat: "Perum Pemda II Blok B No. 12", catatanKhusus: "", ortuNama: "Ibu Rina", ortuWa: "6281234560001", programId: "prog_calistung", jenisKelas: "Reguler", tglMasuk: "2026-07-05", tglKeluar: "", status: "Aktif", alphaManualOffset: 0, catatanMutasi: "" },
                { id: "std_002", nama: "Bima Pratama", sekolah: "TK Kartini Batam", alamat: "Perum Griya Prima Blok C No. 5", catatanKhusus: "", ortuNama: "Bapak Hendra", ortuWa: "6281234560002", programId: "prog_calistung", jenisKelas: "Reguler", tglMasuk: "2026-07-08", tglKeluar: "", status: "Aktif", alphaManualOffset: 0, catatanMutasi: "" },
                { id: "std_003", nama: "Citra Dewi Lestari", sekolah: "SDN 004 Batu Aji", alamat: "Perum MKGR Blok D No. 8", catatanKhusus: "Perlu pendampingan ekstra saat membaca soal cerita.", ortuNama: "Ibu Sari", ortuWa: "6281234560003", programId: "prog_sd", jenisKelas: "Reguler", tglMasuk: "2026-07-10", tglKeluar: "", status: "Aktif", alphaManualOffset: 5, catatanMutasi: "Perlu hubungi orang tua (Alpha mencapai 5x)" },
                { id: "std_004", nama: "Dimas Anggara", sekolah: "SMPN 11 Batam", alamat: "Perum Putri Hijau Blok A No. 21", catatanKhusus: "", ortuNama: "Ibu Wati", ortuWa: "6281234560004", programId: "prog_smp", jenisKelas: "Reguler", tglMasuk: "2026-08-01", tglKeluar: "", status: "Aktif", alphaManualOffset: 1, catatanMutasi: "" }
            ],
            waitingList: [
                { id: "wl_001", namaCalon: "Farel Maulana", ortuNama: "Ibu Dewi", ortuWa: "6281234560099", programId: "prog_calistung", jenisKelas: "Reguler", jenjang: "TK B", prefHari: "Senin, Rabu, Jumat", prefJam: "Sore (15:30 - 18:00)", catatan: "Minta jadwal sore", createdAt: new Date().toISOString(), status: "Menunggu" }
            ],
            attendanceSessions: [],
            tutorAttendance: [],
            journals: [],
            adminCheckins: [],
            adminTaskTemplates: [
                "Buka ruangan kelas & nyalakan AC 15 menit sebelum belajar",
                "Cek kebersihan meja, papan tulis, dan spidol",
                "Rekap pembayaran SPP harian & cek bukti transfer",
                "Balas pesan WhatsApp orang tua / calon pendaftar",
                "Pastikan AC dan lampu dimatikan sebelum pulang"
            ],
            adminDailyLogs: {},
            staffCalendarLogs: {},
            personalTodos: {},
            tutorStudentNotes: {},
            moodLogs: {},
            sessionNotes: {},
            lessonPlans: {},
            businessSimulations: [],
            lastSimulationState: null,
            sppRecords: {},
            expenses: buildDefaultExpenses(),
            otherIncomes: buildDefaultOtherIncomes(),
            monthlyClosings: buildDefaultClosings(),
            raporList: [],
            learningModules: [],
            bankSoal: {},
            bankPrePost: {},
            prePostResults: [],
            documents: [
                { id: "doc_001", kategori: "SOP", judul: "SOP Penerimaan Siswa & Waiting List Trika Sentia", link: "https://drive.google.com/", catatan: "Panduan standar admin saat kuota kelas sudah penuh.", updatedAt: yyyy + "-" + mm + "-01" },
                { id: "doc_002", kategori: "Modul", judul: "Modul Calistung Jilid 1 (Pengenalan Huruf & Suku Kata)", link: "https://drive.google.com/", catatan: "Digunakan untuk pertemuan 1 sampai 12.", updatedAt: yyyy + "-" + mm + "-01" }
            ],
            evaluations: [],
            auditLogs: [],
            honorPayouts: {},
            receiptCounters: {},
            testimonials: [
                { id: "testi_1", nama: "Ibu Rina", peran: "Orang Tua Siswa Calistung", rating: 5, isi: "Anak saya sekarang jauh lebih semangat belajar membaca! Tutornya sabar banget dan ruangannya adem nyaman." },
                { id: "testi_2", nama: "Bapak Hendra", peran: "Orang Tua Siswa SD", rating: 5, isi: "Sangat terbantu dengan rapor perkembangannya. Jadi tahu persis bagian mana yang anak sudah kuasai dan perlu dilatih lagi." },
                { id: "testi_3", nama: "Ibu Wati", peran: "Orang Tua Siswa SMP", rating: 5, isi: "Kelasnya dibatasi maksimal 10 anak jadi belajarnya fokus. Nilai Matematika dan IPA anak saya naik signifikan." }
            ],
            faqs: [
                { q: "Berapa jumlah maksimal siswa dalam satu ruangan kelas?", a: "Setiap ruangan (Vivara, Floria, Semaya, Akara) dibatasi maksimal 10 siswa agar tutor bisa membimbing masing-masing anak secara optimal." },
                { q: "Bagaimana jika kuota program yang saya pilih sedang penuh?", a: "Anda tetap bisa mengisi formulir pendaftaran untuk masuk ke Waiting List resmi kami. Begitu kursi tersedia, Miss Ratna / Admin akan langsung menghubungi Anda via WhatsApp." },
                { q: "Apakah orang tua mendapatkan laporan perkembangan belajar anak?", a: "Ya, tutor menyusun Rapor Perkembangan Siswa secara berkala dalam bentuk PDF yang dikirim langsung kepada orang tua." },
                { q: "Di mana lokasi Trika Sentia Learning Centre?", a: "Kami berlokasi di Perum Pemda II Batu Aji, Jalan Pulau Mendora No. 159, Batam." }
            ],
            gallery: [
                { id: "gal_1", judul: "Belajar Calistung Ceria", kategori: "Calistung", tanggal: yyyy + "-" + mm + "-05", foto: "", approved: true },
                { id: "gal_2", judul: "Diskusi Soal MIPA SMP", kategori: "MIPA SMP", tanggal: yyyy + "-" + mm + "-10", foto: "", approved: true }
            ]
        };
    }

    var _cache = null;

    function mapOldRoomName(rm) {
        var s = String(rm || "").trim();
        if (DEFAULT_ROOMS.indexOf(s) !== -1) return s;
        if (s.indexOf("1") !== -1) return "Vivara";
        if (s.indexOf("2") !== -1) return "Floria";
        if (s.indexOf("3") !== -1) return "Semaya";
        if (s.indexOf("4") !== -1) return "Akara";
        return "Vivara";
    }

    function migrateIfNeeded(db) {
        var changed = false;
        if (!db.config) db.config = {};

        // 1. Migrasi Ruangan -> Vivara, Floria, Semaya, Akara
        if (!Array.isArray(db.config.rooms) || db.config.rooms.indexOf("Vivara") === -1) {
            db.config.rooms = DEFAULT_ROOMS.slice();
            changed = true;
        }
        if (!db.config.gps || typeof db.config.gps !== "object") {
            db.config.gps = { enabled: false, lat: 1.0456, lng: 103.9721, radiusMeters: 100 };
            changed = true;
        }
        if (!db.config.resetVerifyEmail) {
            db.config.resetVerifyEmail = "trikasentiaeducation@gmail.com";
            changed = true;
        }
        if (db.config.resetEmailWebhookUrl === undefined) {
            db.config.resetEmailWebhookUrl = "";
            changed = true;
        }

        // Paksa sinkronisasi kredensial Cloud terbaru ke cache lokal browser
        db.config.cloudinary = {
            enabled: true,
            cloudName: (db.config.cloudinary && db.config.cloudinary.cloudName && db.config.cloudinary.cloudName !== "ISI_CLOUD_NAME_CLOUDINARY") ? db.config.cloudinary.cloudName : "gftacjon",
            uploadPreset: (db.config.cloudinary && db.config.cloudinary.uploadPreset && db.config.cloudinary.uploadPreset !== "ISI_UPLOAD_PRESET_CLOUDINARY") ? db.config.cloudinary.uploadPreset : "trika_preset"
        };
        db.config.firebase = {
            enabled: true,
            apiKey: "AIzaSyCQB1IfInDdd82PmcTeirG_uBrcTUSMZYY",
            authDomain: "trika-sentia.firebaseapp.com",
            databaseURL: "https://trika-sentia-default-rtdb.asia-southeast1.firebasedatabase.app",
            projectId: "trika-sentia",
            storageBucket: "trika-sentia.firebasestorage.app",
            messagingSenderId: "394389832173",
            appId: "1:394389832173:web:128fed31b943261064e7e4",
            measurementId: "G-091F7W3N2L"
        };
        db.config.gdrive = {
            enabled: true,
            folderId: "1mIXvhAZf2rP9U0j36Qo2mDf8TOdeimKi",
            folderUrl: "https://drive.google.com/drive/folders/1mIXvhAZf2rP9U0j36Qo2mDf8TOdeimKi",
            scriptUrl: "https://script.google.com/macros/s/AKfycbw1jQAg2ZfuEjTh5OEH0LLZ4nNF9PhzWaJ0yV2C_tZs0-FlN4P2NPCKVrDF7ksJFBkj/exec"
        };
        changed = true;
        if (!db.config.cloudinary) {
            db.config.cloudinary = { enabled: true, cloudName: "ISI_CLOUD_NAME_CLOUDINARY", uploadPreset: "ISI_UPLOAD_PRESET_CLOUDINARY" };
            changed = true;
        }
        if (!db.config.firebase) {
            db.config.firebase = { enabled: true, apiKey: "ISI_API_KEY_FIREBASE", projectId: "ISI_PROJECT_ID_FIREBASE", databaseURL: "https://ISI_PROJECT_ID_FIREBASE-default-rtdb.asia-southeast1.firebasedatabase.app" };
            changed = true;
        }
        if (!db.config.gdrive) {
            db.config.gdrive = { enabled: true, scriptUrl: "https://script.google.com/macros/s/ISI_DEPLOYMENT_ID_GDRIVE/exec" };
            changed = true;
        }
        
        // Migrasi teks dinamis web publik
        if (db.config.aboutTitle === undefined) {
            db.config.aboutTitle = "Tempat Belajar yang Hangat Seperti Rumah Kedua";
            db.config.aboutText = "Kami percaya setiap anak punya potensi unik. Dengan pendekatan yang sabar, terukur, dan menyenangkan, anak tidak hanya paham pelajaran sekolah, tetapi juga tumbuh rasa percaya dirinya.";
            db.config.visiText = "Menjadi pusat bimbingan belajar terpercaya di Batam yang menumbuhkan kecintaan belajar sepenuh hati dan karakter positif pada setiap siswa.";
            db.config.misiText = "Menyediakan pendampingan belajar intensif dengan rasio kelas kecil (maksimal 10 siswa).\nMembangun komunikasi aktif bersama orang tua melalui Rapor Perkembangan Siswa berkala.\nMenciptakan lingkungan belajar ber-AC yang aman, bersih, ramah, dan bebas tekanan.";
            changed = true;
        }

        // 2. Migrasi Nama Program -> Calistung, English, Bimbel SD, MIPA SMP
        if (Array.isArray(db.programs)) {
            db.programs.forEach(function(p) {
                if (p.id === "prog_english" && p.nama !== "English") { p.nama = "English"; changed = true; }
                if (p.id === "prog_smp" && p.nama !== "MIPA SMP") { p.nama = "MIPA SMP"; changed = true; }
            });
            var orderIds = ["prog_calistung", "prog_english", "prog_sd", "prog_smp"];
            db.programs.sort(function(a, b) {
                var ia = orderIds.indexOf(a.id); if (ia === -1) ia = 99;
                var ib = orderIds.indexOf(b.id); if (ib === -1) ib = 99;
                return ia - ib;
            });
        }

        // 3. Migrasi User Full Timer
        if (!db.users) db.users = {};
        if (!db.users.nadia) {
            db.users.nadia = { username: "nadia", password: "trika123", nama: "Miss Nadia", role: "fulltimer", canEmergency: false, checkoutTime: "20:00", phone: "6281200003333", active: true };
            changed = true;
        }

        // 4. Migrasi Students -> pastikan punya jenisKelas, sekolah, alamat, catatanKhusus
        if (Array.isArray(db.students)) {
            db.students.forEach(function(s) {
                if (!s.jenisKelas || CLASS_TYPES.indexOf(s.jenisKelas) === -1) {
                    s.jenisKelas = "Reguler";
                    changed = true;
                }
                if (s.sekolah === undefined) { s.sekolah = ""; changed = true; }
                if (s.alamat === undefined) { s.alamat = ""; changed = true; }
                if (s.catatanKhusus === undefined) { s.catatanKhusus = ""; changed = true; }
            });
        }

        // 5. Migrasi Schedules (Sesi) -> isi programId, jenisKelas, ruangan baru, maxSiswa, studentIds
        var oldClsMap = {};
        (db.classes || []).forEach(function(c) { oldClsMap[c.id] = c; });

        if (!Array.isArray(db.schedules)) {
            db.schedules = buildDefaultSchedules();
            changed = true;
        } else {
            db.schedules.forEach(function(sch) {
                var oldC = sch.classId ? oldClsMap[sch.classId] : null;
                if (!sch.programId) {
                    sch.programId = (oldC && oldC.programId) ? oldC.programId : "prog_calistung";
                    changed = true;
                }
                if (!sch.jenisKelas || CLASS_TYPES.indexOf(sch.jenisKelas) === -1) {
                    sch.jenisKelas = "Reguler";
                    changed = true;
                }
                var mappedRoom = mapOldRoomName(sch.ruangan);
                if (sch.ruangan !== mappedRoom) {
                    sch.ruangan = mappedRoom;
                    changed = true;
                }
                if (!sch.maxSiswa) {
                    sch.maxSiswa = (oldC && oldC.maxSiswa) ? Number(oldC.maxSiswa) : 10;
                    changed = true;
                }
                if (!Array.isArray(sch.studentIds)) {
                    var linkedIds = [];
                    if (sch.classId && Array.isArray(db.students)) {
                        db.students.forEach(function(st) {
                            if (st.classId === sch.classId && st.status === "Aktif") linkedIds.push(st.id);
                        });
                    }
                    sch.studentIds = linkedIds;
                    changed = true;
                }
            });
        }

        if (!Array.isArray(db.scheduleOverrides)) { db.scheduleOverrides = []; changed = true; }
        if (!Array.isArray(db.cancelledSessions)) { db.cancelledSessions = []; changed = true; }
        if (!db.staffCalendarLogs || typeof db.staffCalendarLogs !== "object") { db.staffCalendarLogs = {}; changed = true; }
        if (!db.personalTodos || typeof db.personalTodos !== "object") { db.personalTodos = {}; changed = true; }
        if (!db.tutorStudentNotes || typeof db.tutorStudentNotes !== "object") { db.tutorStudentNotes = {}; changed = true; }
        if (!db.moodLogs || typeof db.moodLogs !== "object") { db.moodLogs = {}; changed = true; }
        if (!db.sessionNotes || typeof db.sessionNotes !== "object") { db.sessionNotes = {}; changed = true; }
        if (!db.lessonPlans || typeof db.lessonPlans !== "object") { db.lessonPlans = {}; changed = true; }
        if (!Array.isArray(db.businessSimulations)) { db.businessSimulations = []; changed = true; }
        if (db.lastSimulationState === undefined) { db.lastSimulationState = null; changed = true; }
        if (!Array.isArray(db.expenses)) { db.expenses = buildDefaultExpenses(); changed = true; }
        if (!Array.isArray(db.otherIncomes)) { db.otherIncomes = buildDefaultOtherIncomes(); changed = true; }
        if (!db.monthlyClosings || typeof db.monthlyClosings !== "object") { db.monthlyClosings = buildDefaultClosings(); changed = true; }
        if (!Array.isArray(db.learningModules)) { db.learningModules = []; changed = true; }
        if (!Array.isArray(db.auditLogs)) { db.auditLogs = []; changed = true; }
        if (!db.honorPayouts || typeof db.honorPayouts !== "object") { db.honorPayouts = {}; changed = true; }
        if (!db.honorBonuses || typeof db.honorBonuses !== "object") { db.honorBonuses = {}; changed = true; }
        if (!db.bankSoal || typeof db.bankSoal !== "object") { db.bankSoal = {}; changed = true; }
        if (!db.bankPrePost || typeof db.bankPrePost !== "object") { db.bankPrePost = {}; changed = true; }
        if (!Array.isArray(db.prePostResults)) { db.prePostResults = []; changed = true; }
        if (!db.receiptCounters || typeof db.receiptCounters !== "object") { db.receiptCounters = {}; changed = true; }
        Object.keys(db.users || {}).forEach(function(k) {
            var u = db.users[k];
            if ((u.role === "admin" || u.role === "fulltimer") && u.monthlySalary === undefined) {
                u.monthlySalary = u.role === "fulltimer" ? 2500000 : 2000000;
                changed = true;
            }
        });
        if (Array.isArray(db.tutors)) {
            db.tutors.forEach(function(t) {
                if (!t.honorRates || typeof t.honorRates !== "object") {
                    t.honorRates = { Reguler: 35000, Privat: 50000, Intensif: 45000 };
                    changed = true;
                }
            });
        }
        return changed;
    }

    function loadAll() {
        if (_cache) return _cache;
        try {
            var raw = localStorage.getItem(STORAGE_KEY);
            if (raw) {
                _cache = JSON.parse(raw);
                if (migrateIfNeeded(_cache)) saveAll();
                return _cache;
            }
        } catch (e) {
            console.warn("Gagal membaca localStorage, memuat data default:", e);
        }
        _cache = buildSeedData();
        saveAll();
        return _cache;
    }

    function saveAll() {
        if (!_cache) return;
        _cache.meta = _cache.meta || {};
        _cache.meta.updatedAt = new Date().toISOString();
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(_cache));
        } catch (e) {
            console.error("Gagal menyimpan ke localStorage:", e);
        }
    }

    function timeToMinutes(hhmm) {
        var parts = String(hhmm || "08:00").split(":");
        return (parseInt(parts[0], 10) || 0) * 60 + (parseInt(parts[1], 10) || 0);
    }

    function minutesToTime(totalMin) {
        var h = Math.floor(totalMin / 60) % 24;
        var m = totalMin % 60;
        return String(h).padStart(2, "0") + ":" + String(m).padStart(2, "0");
    }

    window.tsDB = {
        DAYS_ORDER: DAYS_ORDER,
        DEFAULT_ROOMS: DEFAULT_ROOMS,
        CLASS_TYPES: CLASS_TYPES,

        init: function() { return loadAll(); },
        getAll: function() { return loadAll(); },
        get: function(key) { return loadAll()[key]; },
        set: function(key, value) {
            var db = loadAll();
            db[key] = value;
            saveAll();
            return value;
        },
        importAll: function(newObj) {
            if (!newObj || typeof newObj !== "object" || !newObj.config) {
                throw new Error("Format file backup Trika Sentia tidak valid.");
            }
            migrateIfNeeded(newObj);
            _cache = newObj;
            saveAll();
            return _cache;
        },
        resetDefault: function() {
            _cache = buildSeedData();
            saveAll();
            return _cache;
        },

        timeToMinutes: timeToMinutes,
        minutesToTime: minutesToTime,
        getSlotEndTime: function(slot) {
            return minutesToTime(timeToMinutes(slot.jamMulai) + (Number(slot.durasiMenit) || 60));
        },
        formatDurasiLabel: function(menit) {
            var m = Number(menit) || 60;
            if (m === 60) return "1 Jam";
            if (m === 90) return "1,5 Jam";
            if (m === 120) return "2 Jam";
            return m + " Menit";
        },

        // Daftar semua staf aktif yang boleh ditugaskan mengajar (TERMASUK MANAGER)
        getAllAssignableStaff: function() {
            var users = this.get("users") || {};
            var tutors = this.get("tutors") || [];
            var map = {};

            Object.keys(users).forEach(function(k) {
                var u = users[k];
                if (u && u.active !== false) {
                    map[k] = { username: k, nama: u.nama, role: u.role };
                }
            });
            tutors.forEach(function(t) {
                if (t && t.status === "Aktif" && !map[t.username]) {
                    map[t.username] = { username: t.username, nama: t.nama, role: "tutor" };
                }
            });

            var roleOrder = { manager: 1, admin: 2, fulltimer: 3, tutor: 4 };
            return Object.keys(map).map(function(k) { return map[k]; }).sort(function(a, b) {
                return (roleOrder[a.role] || 9) - (roleOrder[b.role] || 9);
            });
        },

        getStaffNameMap: function() {
            var map = {};
            var users = this.get("users") || {};
            Object.keys(users).forEach(function(k) { map[k] = users[k].nama; });
            (this.get("tutors") || []).forEach(function(t) { map[t.username] = t.nama; });
            return map;
        },

        getSlotTutors: function(slot, classObj) {
            if (slot && Array.isArray(slot.tutorUsernames) && slot.tutorUsernames.length > 0) return slot.tutorUsernames;
            if (classObj && Array.isArray(classObj.tutorUsernames) && classObj.tutorUsernames.length > 0) return classObj.tutorUsernames;
            if (classObj && classObj.tutorUsername) return [classObj.tutorUsername];
            return [];
        },

        getScheduleLabel: function(slot) {
            if (!slot) return "-";
            var progs = this.get("programs") || [];
            var p = progs.find(function(x) { return x.id === slot.programId; });
            var pName = p ? p.nama : "Program";
            var kType = slot.jenisKelas || "Reguler";
            return pName + " • " + kType;
        },

        getSessionStudents: function(slotOrId) {
            var slot = typeof slotOrId === "string"
                ? (this.get("schedules") || []).find(function(s) { return s.id === slotOrId; })
                : slotOrId;
            if (!slot) return [];
            var activeStudents = (this.get("students") || []).filter(function(s) { return s.status === "Aktif"; });
            var ids = Array.isArray(slot.studentIds) ? slot.studentIds : [];
            return activeStudents.filter(function(s) { return ids.indexOf(s.id) !== -1; });
        },

        getSessionQuota: function(slotOrId) {
            var slot = typeof slotOrId === "string"
                ? (this.get("schedules") || []).find(function(s) { return s.id === slotOrId; })
                : slotOrId;
            if (!slot) return { filled: 0, max: 10, isFull: false };
            var filled = this.getSessionStudents(slot).length;
            var max = Number(slot.maxSiswa) || 10;
            return { filled: filled, max: max, isFull: filled >= max };
        },

        // Kuota Per Program berbasis ketersediaan tiap sesi:
        // Jika Sesi A (3/8) masih ada kursi dan Sesi B (8/8) penuh, hanya Sesi B yang penuh;
        // program baru dianggap FULL jika SELURUH sesi di program tersebut penuh.
        getProgramQuota: function(programId) {
            var prog = (this.get("programs") || []).find(function(x) { return x.id === programId; });
            var activeInProg = (this.get("students") || []).filter(function(s) {
                return s.programId === programId && s.status === "Aktif";
            });
            var progSchedules = (this.get("schedules") || []).filter(function(sch) {
                return sch.programId === programId;
            });

            if (progSchedules.length > 0) {
                var totalFilledSeats = 0;
                var totalMaxSeats = 0;
                var openSessions = 0;
                var fullSessions = 0;
                var openSeats = 0;

                progSchedules.forEach(function(sch) {
                    var sq = window.tsDB.getSessionQuota(sch);
                    totalFilledSeats += sq.filled;
                    totalMaxSeats += sq.max;
                    if (sq.isFull) {
                        fullSessions++;
                    } else {
                        openSessions++;
                        openSeats += Math.max(0, sq.max - sq.filled);
                    }
                });

                return {
                    filled: totalFilledSeats,
                    max: totalMaxSeats,
                    activeStudents: activeInProg.length,
                    openSeats: openSeats,
                    openSessions: openSessions,
                    fullSessions: fullSessions,
                    isFull: openSessions === 0,
                    sessionsCount: progSchedules.length
                };
            }

            var maxCap = prog ? (Number(prog.maxSiswaPerKelas) || 10) : 10;
            var rem = Math.max(0, maxCap - activeInProg.length);
            return {
                filled: activeInProg.length,
                max: maxCap,
                activeStudents: activeInProg.length,
                openSeats: rem,
                openSessions: rem > 0 ? 1 : 0,
                fullSessions: rem > 0 ? 0 : 1,
                isFull: activeInProg.length >= maxCap,
                sessionsCount: 0
            };
        },

        // Kompatibilitas mundur jika ada modul lama yang memanggil getClassQuota / getClassTutors
        getClassQuota: function(id) {
            var sch = (this.get("schedules") || []).find(function(s) { return s.id === id; });
            if (sch) return this.getSessionQuota(sch);
            return { filled: 0, max: 10, isFull: false };
        },
        getClassTutors: function(id) {
            var sch = (this.get("schedules") || []).find(function(s) { return s.id === id; });
            return sch ? (sch.tutorUsernames || []) : [];
        },
        syncClassSummaryFromSchedules: function() {},

        parseISODate: function(isoStr) {
            var p = String(isoStr || "").split("T")[0].split("-");
            if (p.length !== 3) return new Date();
            return new Date(parseInt(p[0], 10), parseInt(p[1], 10) - 1, parseInt(p[2], 10));
        },

        toISODate: function(dObj) {
            return dObj.getFullYear() + "-" + String(dObj.getMonth() + 1).padStart(2, "0") + "-" + String(dObj.getDate()).padStart(2, "0");
        },

        addDaysISO: function(isoStr, deltaDays) {
            var d = window.tsDB.parseISODate(isoStr);
            d.setDate(d.getDate() + (Number(deltaDays) || 0));
            return window.tsDB.toISODate(d);
        },

        getDayNameFromISO: function(isoStr) {
            var d = window.tsDB.parseISODate(isoStr);
            var map = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
            return map[d.getDay()] || "Senin";
        },

        getWeekDateMap: function(refIsoDate) {
            var base = window.tsDB.parseISODate(refIsoDate || window.tsDB.toISODate(new Date()));
            var dayIdx = base.getDay();
            var diffToMon = dayIdx === 0 ? -6 : (1 - dayIdx);
            var monday = new Date(base.getTime());
            monday.setDate(base.getDate() + diffToMon);

            var map = {};
            DAYS_ORDER.forEach(function(dName, idx) {
                var d = new Date(monday.getTime());
                d.setDate(monday.getDate() + idx);
                map[dName] = window.tsDB.toISODate(d);
            });
            return map;
        },

        computeRescheduleDate: function(origDateISO, targetDayName) {
            var origDayName = window.tsDB.getDayNameFromISO(origDateISO);
            var origIdx = DAYS_ORDER.indexOf(origDayName);
            var targetIdx = DAYS_ORDER.indexOf(targetDayName);
            if (origIdx === -1 || targetIdx === -1) return { newDate: origDateISO, diffDays: 0, note: "Hari yang sama" };

            if (targetIdx === origIdx) {
                return { newDate: origDateISO, diffDays: 0, note: "Hari yang sama (minggu ini)" };
            }
            if (targetIdx > origIdx) {
                var diffSame = targetIdx - origIdx;
                return { newDate: window.tsDB.addDaysISO(origDateISO, diffSame), diffDays: diffSame, note: "Minggu yang sama" };
            }
            var diffNext = 7 - (origIdx - targetIdx);
            return { newDate: window.tsDB.addDaysISO(origDateISO, diffNext), diffDays: diffNext, note: "Minggu depan" };
        },

        isSessionTimePassed: function(dateISO, jamMulai, durasiMenit) {
            if (!dateISO) return false;
            var now = new Date();
            var todayISO = window.tsDB.toISODate(now);
            if (dateISO < todayISO) return true;
            if (dateISO > todayISO) return false;
            var nowMin = now.getHours() * 60 + now.getMinutes();
            var endMin = timeToMinutes(jamMulai) + (Number(durasiMenit) || 60);
            return nowMin > endMin;
        },

        // Cek apakah sesi di-cancel manual atau otomatis cancel karena tidak digubris
        // (jam sesi sudah lewat, pengajar tidak check-in, dan presensi mengajar tidak diisi)
        evaluateSessionCancelStatus: function(sessionItem) {
            var dateISO = sessionItem.occurrenceDate;
            var baseId = sessionItem.baseScheduleId || sessionItem.id;
            var ovId = sessionItem.overrideId || "";

            // 1. Cek Cancel Manual oleh Manager / Admin / Full Timer
            var cancels = window.tsDB.get("cancelledSessions") || [];
            var manual = cancels.find(function(c) {
                return c.scheduleId === baseId && c.date === dateISO && String(c.overrideId || "") === String(ovId);
            });
            if (manual) {
                return {
                    isCancelled: true,
                    cancelMode: "manual",
                    cancelId: manual.id,
                    cancelBy: manual.by || "Staf",
                    cancelReason: manual.reason || "Dibatalkan oleh staf",
                    cancelBadge: "🚫 Cancel"
                };
            }

            // 2. Cek Auto-Cancel (Tidak Digubris): waktu sesi sudah berlalu + tidak ada presensi + pengajar tidak check-in
            if (window.tsDB.isSessionTimePassed(dateISO, sessionItem.jamMulai, sessionItem.durasiMenit)) {
                var recId = "att_" + baseId + "_" + dateISO + (ovId ? "_" + ovId : "");
                var attList = window.tsDB.get("attendanceSessions") || [];
                var hasPresensi = attList.some(function(a) {
                    return a.id === recId || (a.slotId === baseId && a.date === dateISO);
                });

                if (!hasPresensi) {
                    var tuts = window.tsDB.getSlotTutors(sessionItem);
                    var checkins = window.tsDB.get("adminCheckins") || [];
                    var anyTutorCheckedIn = tuts.some(function(u) {
                        return checkins.some(function(c) {
                            return c.date === dateISO && c.username === u && Boolean(c.checkIn);
                        });
                    });

                    var todayISO = window.tsDB.toISODate(new Date());
                    if (!anyTutorCheckedIn) {
                        return {
                            isCancelled: true,
                            cancelMode: "auto",
                            cancelId: "",
                            cancelBy: "Sistem Otomatis",
                            cancelReason: "Tidak digubris (pengajar tidak check-in & tidak mengisi presensi mengajar)",
                            cancelBadge: "⛔ Auto-Cancel"
                        };
                    }
                    // Jika pengajar check-in (misal untuk sesi lain di hari yang sama) namun sampai lewat hari presensi sesi ini tetap kosong
                    if (dateISO < todayISO) {
                        return {
                            isCancelled: true,
                            cancelMode: "auto",
                            cancelId: "",
                            cancelBy: "Sistem Otomatis",
                            cancelReason: "Presensi mengajar tidak diisi hingga lewat hari",
                            cancelBadge: "⛔ Auto-Cancel"
                        };
                    }
                }
            }

            return {
                isCancelled: false,
                cancelMode: "",
                cancelId: "",
                cancelBy: "",
                cancelReason: "",
                cancelBadge: ""
            };
        },

        getEffectiveSessionsForDate: function(dateISO, optionalStaffUsername) {
            var dayName = window.tsDB.getDayNameFromISO(dateISO);
            var schedules = window.tsDB.get("schedules") || [];
            var overrides = window.tsDB.get("scheduleOverrides") || [];
            var schMap = {};
            schedules.forEach(function(s) { schMap[s.id] = s; });

            var result = [];

            schedules.forEach(function(sch) {
                if (sch.hari !== dayName) return;
                var hasOverrideOnDate = overrides.some(function(ov) {
                    return ov.scheduleId === sch.id && ov.origDate === dateISO;
                });
                if (hasOverrideOnDate) return;

                var item = Object.assign({}, sch, {
                    baseScheduleId: sch.id,
                    occurrenceDate: dateISO,
                    isOverride: false,
                    overrideId: "",
                    overrideBadge: ""
                });
                result.push(Object.assign(item, window.tsDB.evaluateSessionCancelStatus(item)));
            });

            overrides.forEach(function(ov) {
                if (ov.newDate !== dateISO) return;
                var base = schMap[ov.scheduleId];
                if (!base) return;
                var movedDay = ov.origDate !== ov.newDate;
                var badgeText = movedDay ? "🔄 Pindahan 1x" : "🔄 Tutor Pengganti";

                var item = {
                    id: base.id,
                    baseScheduleId: base.id,
                    occurrenceDate: dateISO,
                    programId: base.programId,
                    jenisKelas: base.jenisKelas,
                    maxSiswa: base.maxSiswa,
                    studentIds: Array.isArray(base.studentIds) ? base.studentIds.slice() : [],
                    hari: ov.newDay || dayName,
                    jamMulai: ov.newJamMulai || base.jamMulai,
                    durasiMenit: Number(ov.newDurasiMenit) || Number(base.durasiMenit) || 60,
                    ruangan: ov.newRuangan || base.ruangan,
                    tutorUsernames: Array.isArray(ov.newTutorUsernames) && ov.newTutorUsernames.length > 0
                        ? ov.newTutorUsernames.slice()
                        : (base.tutorUsernames || []),
                    isOverride: true,
                    overrideId: ov.id,
                    overrideBadge: badgeText,
                    overrideOrigDate: ov.origDate,
                    overrideOrigDay: ov.origDay,
                    overrideOrigTutors: ov.origTutorUsernames || [],
                    overrideReason: ov.reason || ""
                };
                result.push(Object.assign(item, window.tsDB.evaluateSessionCancelStatus(item)));
            });

            if (optionalStaffUsername) {
                result = result.filter(function(item) {
                    return window.tsDB.getSlotTutors(item).indexOf(optionalStaffUsername) !== -1;
                });
            }

            result.sort(function(a, b) {
                return timeToMinutes(a.jamMulai) - timeToMinutes(b.jamMulai);
            });
            return result;
        },

        getEffectiveSessionsForWeek: function(refDateISO, optionalStaffUsername) {
            var weekMap = window.tsDB.getWeekDateMap(refDateISO);
            var all = [];
            DAYS_ORDER.forEach(function(dName) {
                var list = window.tsDB.getEffectiveSessionsForDate(weekMap[dName], optionalStaffUsername);
                list.forEach(function(it) { all.push(it); });
            });
            return all;
        },

        getTutorDayWindow: function(tutorUsername, dayNameOrISO) {
            var dateISO = String(dayNameOrISO || "").indexOf("-") !== -1
                ? dayNameOrISO
                : window.tsDB.toISODate(new Date());
            // Sesi yang di-cancel manual tidak dihitung sebagai jam wajib hadir tutor
            var daySlots = window.tsDB.getEffectiveSessionsForDate(dateISO, tutorUsername).filter(function(sl) {
                return sl.cancelMode !== "manual";
            });
            if (daySlots.length === 0) return { hasSchedule: false, slots: [], firstStart: "", lastEnd: "" };
            var minStart = 99999, maxEnd = -1;
            daySlots.forEach(function(sl) {
                var st = timeToMinutes(sl.jamMulai);
                var en = st + (Number(sl.durasiMenit) || 60);
                if (st < minStart) minStart = st;
                if (en > maxEnd) maxEnd = en;
            });
            return { hasSchedule: true, slots: daySlots, firstStart: minutesToTime(minStart), lastEnd: minutesToTime(maxEnd) };
        },

        // Normalisasi jadwal kerja per hari (Senin-Minggu) untuk Admin & Full Timer
        getUserWorkSchedule: function(userObj) {
            var u = userObj || {};
            var defaultStart = u.workStart || "09:00";
            var defaultEnd = u.checkoutTime || (u.role === "fulltimer" ? "20:00" : "18:00");
            var legacyDays = (Array.isArray(u.workDays) && u.workDays.length > 0)
                ? u.workDays
                : ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
            var existing = (u.workSchedule && typeof u.workSchedule === "object") ? u.workSchedule : null;

            var sched = {};
            DAYS_ORDER.forEach(function(dayName) {
                if (existing && existing[dayName]) {
                    sched[dayName] = {
                        active: Boolean(existing[dayName].active),
                        start: existing[dayName].start || defaultStart,
                        end: existing[dayName].end || defaultEnd
                    };
                } else {
                    sched[dayName] = {
                        active: legacyDays.indexOf(dayName) !== -1,
                        start: defaultStart,
                        end: defaultEnd
                    };
                }
            });
            return sched;
        },

        // Ambil jam masuk & jam pulang spesifik untuk 1 hari/tanggal tertentu
        getUserWorkShiftForDay: function(userObj, dayNameOrISO) {
            var dayName = String(dayNameOrISO || "").indexOf("-") !== -1
                ? window.tsDB.getDayNameFromISO(dayNameOrISO)
                : (dayNameOrISO || window.tsDB.getDayNameFromISO(window.tsDB.toISODate(new Date())));
            var sched = window.tsDB.getUserWorkSchedule(userObj);
            var item = sched[dayName] || { active: false, start: "09:00", end: "18:00" };
            return {
                dayName: dayName,
                active: Boolean(item.active),
                start: item.start,
                end: item.end
            };
        },

        // Ringkas jadwal kerja per kelompok jam yang sama (misal: ["Sen–Jum: 09:00–18:00", "Sab: 08:00–15:00"])
        formatUserWorkSummary: function(userObj) {
            var sched = window.tsDB.getUserWorkSchedule(userObj);
            var groups = [];
            DAYS_ORDER.forEach(function(dayName, idx) {
                var s = sched[dayName];
                if (!s || !s.active) return;
                var rangeStr = s.start + "–" + s.end;
                var last = groups.length > 0 ? groups[groups.length - 1] : null;
                if (last && last.range === rangeStr && last.lastIdx === idx - 1) {
                    last.days.push(dayName);
                    last.lastIdx = idx;
                } else {
                    groups.push({ range: rangeStr, days: [dayName], lastIdx: idx });
                }
            });
            if (groups.length === 0) return ["Belum diatur"];
            return groups.map(function(g) {
                var labelHari = g.days.length >= 3
                    ? (g.days[0].slice(0, 3) + "–" + g.days[g.days.length - 1].slice(0, 3))
                    : g.days.map(function(d) { return d.slice(0, 3); }).join(", ");
                return labelHari + ": " + g.range;
            });
        },

        // Audit Log untuk mencatat aksi penting (pembatalan SPP, diskon, cancel kelas, hapus data)
        logAudit: function(action, detail) {
            try {
                var user = (window.tsAuth && typeof window.tsAuth.getUser === "function") ? window.tsAuth.getUser() : null;
                var logs = this.get("auditLogs") || [];
                var now = new Date();
                var ts = this.toISODate(now) + " " + String(now.getHours()).padStart(2, "0") + ":" + String(now.getMinutes()).padStart(2, "0");
                logs.unshift({
                    id: "aud_" + Date.now() + "_" + Math.floor(Math.random() * 1000),
                    timestamp: ts,
                    actor: user ? user.nama : "Sistem",
                    role: user ? user.role : "-",
                    action: String(action || "-"),
                    detail: String(detail || "-")
                });
                if (logs.length > 300) logs = logs.slice(0, 300);
                this.set("auditLogs", logs);
            } catch (e) {}
        },

        // Penomoran kuitansi resmi berurutan per bulan: TS/SPP/YYYYMM/001
        generateReceiptNo: function(monthKey) {
            var mk = String(monthKey || this.toISODate(new Date()).slice(0, 7));
            var counters = this.get("receiptCounters") || {};
            var nextNum = (Number(counters[mk]) || 0) + 1;
            counters[mk] = nextNum;
            this.set("receiptCounters", counters);
            return "TS/SPP/" + mk.replace("-", "") + "/" + String(nextNum).padStart(3, "0");
        },

        // Gaji bulanan spesifik per karyawan (khusus Admin & Full Timer)
        getStaffMonthlySalary: function(username) {
            var users = this.get("users") || {};
            var u = users[username];
            if (!u) return 0;
            if (u.monthlySalary !== undefined) return Math.max(0, Number(u.monthlySalary) || 0);
            if (u.role === "fulltimer") return 2500000;
            if (u.role === "admin") return 2000000;
            return 0;
        },

        // Tarif honor per sesi (Reguler / Privat / Intensif) per staf/tutor
        getStaffHonorRate: function(username, jenisKelas) {
            var k = jenisKelas || "Reguler";
            var defaults = { Reguler: 35000, Privat: 50000, Intensif: 45000 };
            var users = this.get("users") || {};
            var u = users[username];
            if (u && u.honorRates && u.honorRates[k] !== undefined) return Number(u.honorRates[k]) || 0;
            var tut = (this.get("tutors") || []).find(function(t) { return t.username === username; });
            if (tut && tut.honorRates && tut.honorRates[k] !== undefined) return Number(tut.honorRates[k]) || 0;
            return defaults[k] || 35000;
        },

        getStudentAlphaCount: function(studentId) {
            var s = (this.get("students") || []).find(function(x) { return x.id === studentId; });
            var baseOffset = s ? (Number(s.alphaManualOffset) || 0) : 0;
            var fromSessions = 0;
            (this.get("attendanceSessions") || []).forEach(function(sess) {
                if (sess.records && sess.records[studentId] === "A") fromSessions++;
            });
            return baseOffset + fromSessions;
        }
    };
})();