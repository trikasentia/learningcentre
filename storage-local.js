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

    function buildDefaultRbPages() {
        var out = [];
        var usedSlugs = {};
        var seq = 1;

        function pushNode(title, level, kelas, mapel, slugSeed) {
            var base = String(slugSeed || title).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "page";
            var slug = base;
            var n = 2;
            while (usedSlugs[slug]) { slug = base + "-" + (n++); }
            usedSlugs[slug] = true;
            out.push({
                id: "rbp_" + (seq++),
                slug: slug,
                title: title,
                level: level,
                hidden: false,
                kelas: kelas || "Umum",
                mapel: mapel || "Umum"
            });
        }

        function pushBabs(prefixSlug, kelas, mapel, babList, startLevel) {
            (babList || []).forEach(function(bTitle, i) {
                pushNode(bTitle, startLevel, kelas, mapel, prefixSlug + "-b" + (i + 1) + "-" + bTitle.slice(0, 24));
            });
        }

        // 1. BERANDA BELAJAR
        pushNode("Beranda Belajar", 0, "Umum", "Umum", "beranda-belajar");

        // 2. CALISTUNG
        pushNode("Calistung", 0, "SD Kelas 1", "B. Indonesia", "calistung");
        pushBabs("calistung", "SD Kelas 1", "B. Indonesia", [
            "Bab 1: Pengenalan Huruf & Suku Kata",
            "Bab 2: Membaca Kata & Kalimat Sederhana",
            "Bab 3: Menulis Rapi & Dikte Dasar",
            "Bab 4: Mengenal Angka, Penjumlahan & Pengurangan"
        ], 1);

        // 3. BIMBEL SD (KELAS 3 SD - KELAS 6 SD)
        pushNode("Bimbel SD", 0, "SD Kelas 3", "Umum", "bimbel-sd");
        var sdData = [
            {
                label: "Kelas 3 SD", kelas: "SD Kelas 3", code: "sd3",
                subjects: [
                    { title: "IPAS", mapel: "IPAS (SD)", babs: [
                        "Bab 1: Mari Kenali Hewan di Sekitar Kita",
                        "Bab 2: Ayo, Mengenal Siklus pada Makhluk Hidup",
                        "Bab 3: Hidup Bersama Alam",
                        "Bab 4: Berkenalan dengan Energi",
                        "Bab 5: Aku dan Lingkungan Sekitarku",
                        "Bab 6: Aku Bagian dari Masyarakat",
                        "Bab 7: Cerita dari Kampung Halaman",
                        "Bab 8: Bentang Alam Indonesia"
                    ]},
                    { title: "Bahasa Indonesia", mapel: "B. Indonesia", babs: [
                        "Bab 1: Ayo, Main!",
                        "Bab 2: Kawan Seiring",
                        "Bab 3: Pengobar Semangat",
                        "Bab 4: Senyum di Sekitarku",
                        "Bab 5: Bola-Bola Cokelat",
                        "Bab 6: Tersesat",
                        "Bab 7: Aku dan Si Merah",
                        "Bab 8: Sahabat dari Seberang"
                    ]},
                    { title: "MTK", mapel: "MTK", babs: [
                        "Bab 1: Bilangan Cacah sampai 1.000",
                        "Bab 2: Kalimat Matematika",
                        "Bab 3: Pengukuran Panjang dan Berat",
                        "Bab 4: Unsur-Unsur Bangun Datar",
                        "Bab 5: Penyajian Data dalam Tabel"
                    ]},
                    { title: "Bahasa Inggris", mapel: "B. Inggris", babs: [
                        "Unit 1: Food and Drink (I Like Mi Aceh)",
                        "Unit 2: Likes and Dislikes",
                        "Unit 3: Meals of the Day (Breakfast, Lunch, Dinner)",
                        "Unit 4: Hobbies and Activities",
                        "Unit 5: Days of the Week",
                        "Unit 6: Rooms at School",
                        "Unit 7: Prepositions of Place",
                        "Unit 8: Activities at School"
                    ]},
                    { title: "Science", mapel: "Science", babs: [
                        "Chapter 1: Living Things & Life Processes",
                        "Chapter 2: Plants & Their Parts",
                        "Chapter 3: Materials & Mixtures",
                        "Chapter 4: Forces & Magnets",
                        "Chapter 5: Light & Shadows",
                        "Chapter 6: Earth & Space"
                    ]},
                    { title: "Math", mapel: "Math", babs: [
                        "Chapter 1: Numbers up to 1,000 & Place Value",
                        "Chapter 2: Addition & Subtraction",
                        "Chapter 3: Multiplication & Division",
                        "Chapter 4: Introduction to Fractions",
                        "Chapter 5: Length, Mass & Time",
                        "Chapter 6: 2D/3D Shapes & Data Tables"
                    ]}
                ]
            },
            {
                label: "Kelas 4 SD", kelas: "SD Kelas 4", code: "sd4",
                subjects: [
                    { title: "IPAS", mapel: "IPAS (SD)", babs: [
                        "Bab 1: Tumbuhan, Sumber Kehidupan di Bumi",
                        "Bab 2: Wujud Zat dan Perubahannya",
                        "Bab 3: Gaya di Sekitar Kita",
                        "Bab 4: Mengubah Bentuk Energi",
                        "Bab 5: Cerita tentang Daerahku",
                        "Bab 6: Indonesiaku Kaya Budaya",
                        "Bab 7: Bagaimana Mendapatkan Semua Keperluan Kita?",
                        "Bab 8: Membangun Masyarakat yang Beradab"
                    ]},
                    { title: "Bahasa Indonesia", mapel: "B. Indonesia", babs: [
                        "Bab 1: Sudah Besar",
                        "Bab 2: Di Bawah Atap",
                        "Bab 3: Lihat Sekitar",
                        "Bab 4: Meliuk dan Menerjang",
                        "Bab 5: Bertukar atau Membayar",
                        "Bab 6: Satu Titik",
                        "Bab 7: Asal-Usul",
                        "Bab 8: Sehatlah Ragaku"
                    ]},
                    { title: "MTK", mapel: "MTK", babs: [
                        "Bab 1: Bilangan Cacah sampai 10.000",
                        "Bab 2: Pecahan",
                        "Bab 3: Pola Gambar dan Pola Bilangan",
                        "Bab 4: Pengukuran Luas dan Volume",
                        "Bab 5: Bangun Datar",
                        "Bab 6: Piktogram dan Diagram Batang"
                    ]},
                    { title: "Bahasa Inggris", mapel: "B. Inggris", babs: [
                        "Unit 1: What Are You Doing? (Present Continuous)",
                        "Unit 2: Numbers 50–100",
                        "Unit 3: Rooms in My House",
                        "Unit 4: Daily Activities at Home",
                        "Unit 5: Things in the Room & Prepositions",
                        "Unit 6: Abilities (Can / Cannot)",
                        "Unit 7: Telling Time (Be On Time!)",
                        "Unit 8: Daily Routines & Frequency",
                        "Unit 9: Vehicles & Transportation"
                    ]},
                    { title: "Science", mapel: "Science", babs: [
                        "Chapter 1: Human Body & Skeletons",
                        "Chapter 2: Habitats & Food Chains",
                        "Chapter 3: States of Matter (Solids, Liquids & Gases)",
                        "Chapter 4: Energy & Sound",
                        "Chapter 5: Electricity & Simple Circuits",
                        "Chapter 6: Earth, Volcanoes & Earthquakes"
                    ]},
                    { title: "Math", mapel: "Math", babs: [
                        "Chapter 1: Numbers up to 10,000 & Negative Numbers",
                        "Chapter 2: Factors, Multiples & Operations",
                        "Chapter 3: Fractions & Decimals",
                        "Chapter 4: Perimeter & Area",
                        "Chapter 5: Angles, Symmetry & 2D/3D Shapes",
                        "Chapter 6: Time, Coordinates & Data Handling"
                    ]}
                ]
            },
            {
                label: "Kelas 5 SD", kelas: "SD Kelas 5", code: "sd5",
                subjects: [
                    { title: "IPAS", mapel: "IPAS (SD)", babs: [
                        "Bab 1: Melihat karena Cahaya, Mendengar karena Bunyi",
                        "Bab 2: Harmoni dalam Ekosistem",
                        "Bab 3: Magnet, Listrik, dan Teknologi untuk Kehidupan",
                        "Bab 4: Berkenalan dengan Bumi Kita",
                        "Bab 5: Bagaimana Kita Hidup dan Bertumbuh",
                        "Bab 6: Indonesiaku Kaya Raya",
                        "Bab 7: Daerahku Kebanggaanku",
                        "Bab 8: Bumiku Sayang, Bumiku Malang"
                    ]},
                    { title: "Bahasa Indonesia", mapel: "B. Indonesia", babs: [
                        "Bab 1: Aku yang Unik",
                        "Bab 2: Buku Jendela Dunia",
                        "Bab 3: Ekspresi Diri Melalui Hobi",
                        "Bab 4: Belajar Berwirausaha",
                        "Bab 5: Menjadi Warga Dunia",
                        "Bab 6: Cinta Indonesia",
                        "Bab 7: Sayangi Bumi",
                        "Bab 8: Bergerak Bersama"
                    ]},
                    { title: "MTK", mapel: "MTK", babs: [
                        "Bab 1: Bilangan Cacah sampai 100.000",
                        "Bab 2: KPK dan FPB",
                        "Bab 3: Bilangan Pecahan",
                        "Bab 4: Keliling Bangun Datar",
                        "Bab 5: Luas Daerah Bangun Datar",
                        "Bab 6: Sudut",
                        "Bab 7: Ciri-Ciri Bangun Datar",
                        "Bab 8: Data & Bilangan sampai 1.000.000"
                    ]},
                    { title: "Bahasa Inggris", mapel: "B. Inggris", babs: [
                        "Unit 1: Taste of Food & Drinks",
                        "Unit 2: Quantifiers (A Cone, A Bottle, A Bowl)",
                        "Unit 3: Asking & Telling Prices",
                        "Unit 4: Health Problems",
                        "Unit 5: Clothes & Describing People",
                        "Unit 6: Parts of the Body",
                        "Unit 7: Comparative Adjectives",
                        "Unit 8: Superlative Adjectives",
                        "Unit 9: Dates, Months & Celebrations"
                    ]},
                    { title: "Science", mapel: "Science", babs: [
                        "Chapter 1: Flowering Plants & Life Cycles",
                        "Chapter 2: Human Digestive System & Adaptation",
                        "Chapter 3: Solutions, Dissolving & Water Cycle",
                        "Chapter 4: Forces, Gravity & Friction",
                        "Chapter 5: Sound & Vibration",
                        "Chapter 6: Earth's Orbit & The Solar System"
                    ]},
                    { title: "Math", mapel: "Math", babs: [
                        "Chapter 1: Place Value, Powers of 10 & Operations",
                        "Chapter 2: LCM, HCF & Prime Numbers",
                        "Chapter 3: Fractions, Decimals & Percentages",
                        "Chapter 4: Perimeter, Area & Volume",
                        "Chapter 5: Angles, Triangles & Coordinates",
                        "Chapter 6: Ratio, Proportion & Statistics"
                    ]}
                ]
            },
            {
                label: "Kelas 6 SD", kelas: "SD Kelas 6", code: "sd6",
                subjects: [
                    { title: "IPAS", mapel: "IPAS (SD)", babs: [
                        "Bab 1: Bagaimana Tubuh Kita Bergerak?",
                        "Bab 2: Cerita tentang Indonesia Kita",
                        "Bab 3: Pelesir Keliling Dunia",
                        "Bab 4: Indonesia dan Masyarakat Dunia",
                        "Bab 5: Menjelajahi Bumi dan Antariksa",
                        "Bab 6: Energi di Bumi dan Penghematannya",
                        "Bab 7: Bumi Kita Terancam Bahaya",
                        "Bab 8: Proyek Akhir IPAS"
                    ]},
                    { title: "Bahasa Indonesia", mapel: "B. Indonesia", babs: [
                        "Bab 1: Bangga Menjadi Anak Indonesia",
                        "Bab 2: Musisi Indonesia di Pentas Dunia",
                        "Bab 3: Taman Nasional dan Situs Warisan Dunia",
                        "Bab 4: Jeda untuk Iklim",
                        "Bab 5: Anak-Anak yang Mengubah Dunia",
                        "Bab 6: Liburan Perpisahan Kelas",
                        "Bab 7: Aku Bisa Berempati",
                        "Bab 8: Aman di Dunia Maya"
                    ]},
                    { title: "MTK", mapel: "MTK", babs: [
                        "Bab 1: Pecahan dan Desimal",
                        "Bab 2: Rasio",
                        "Bab 3: Kubus dan Balok",
                        "Bab 4: Peluang"
                    ]},
                    { title: "Bahasa Inggris", mapel: "B. Inggris", babs: [
                        "Unit 1: Simple Past Tense (Regular & Irregular)",
                        "Unit 2: Past Activities & Holidays",
                        "Unit 3: Was / Were & Feelings",
                        "Unit 4: Telling Past Experiences",
                        "Unit 5: Simple Future Tense (Will)",
                        "Unit 6: Future Plans & Dreams"
                    ]},
                    { title: "Science", mapel: "Science", babs: [
                        "Chapter 1: Human Circulatory & Respiratory Systems",
                        "Chapter 2: Microorganisms, Food Webs & Disease",
                        "Chapter 3: Reversible & Irreversible Changes",
                        "Chapter 4: Light, Reflection & Refraction",
                        "Chapter 5: Electrical Circuits & Conductors",
                        "Chapter 6: Rocks, Soil & The Solar System"
                    ]},
                    { title: "Math", mapel: "Math", babs: [
                        "Chapter 1: Integers & Order of Operations",
                        "Chapter 2: Fractions, Decimals & Percentages",
                        "Chapter 3: Ratio & Proportion",
                        "Chapter 4: Geometry, Circles & 3D Solids",
                        "Chapter 5: Algebra Basics & Coordinates",
                        "Chapter 6: Probability & Data Statistics"
                    ]}
                ]
            }
        ];

        sdData.forEach(function(kObj) {
            pushNode(kObj.label, 1, kObj.kelas, "Umum", kObj.code);
            kObj.subjects.forEach(function(sub) {
                var subSlug = kObj.code + "-" + sub.title.toLowerCase().replace(/[^a-z0-9]+/g, "-");
                pushNode(sub.title, 2, kObj.kelas, sub.mapel, subSlug);
                pushBabs(subSlug, kObj.kelas, sub.mapel, sub.babs, 3);
            });
        });

        // 4. MIPA SMP (KELAS 7 - KELAS 9)
        pushNode("MIPA SMP", 0, "SMP Kelas 7", "Umum", "mipa-smp");
        var smpData = [
            {
                label: "Kelas 7", kelas: "SMP Kelas 7", code: "smp7",
                subjects: [
                    { title: "MTK", mapel: "MTK", babs: [
                        "Bab 1: Bilangan Bulat",
                        "Bab 2: Bilangan Rasional",
                        "Bab 3: Rasio",
                        "Bab 4: Bentuk Aljabar",
                        "Bab 5: Kesebangunan",
                        "Bab 6: Data dan Diagram"
                    ]},
                    { title: "IPA", mapel: "IPA (SMP)", babs: [
                        "Bab 1: Hakikat Ilmu Sains dan Metode Ilmiah",
                        "Bab 2: Zat dan Perubahannya",
                        "Bab 3: Suhu, Kalor, dan Pemuaian",
                        "Bab 4: Gerak dan Gaya",
                        "Bab 5: Klasifikasi Makhluk Hidup",
                        "Bab 6: Ekologi dan Keanekaragaman Hayati",
                        "Bab 7: Bumi dan Tata Surya"
                    ]},
                    { title: "Bahasa Inggris", mapel: "B. Inggris", babs: [
                        "Chapter 1: About Me (Introduction & Hobbies)",
                        "Chapter 2: Culinary and Me",
                        "Chapter 3: Home Sweet Home",
                        "Chapter 4: My School Activities",
                        "Chapter 5: This Is My School"
                    ]},
                    { title: "Math", mapel: "Math", babs: [
                        "Chapter 1: Integers, Powers & Roots",
                        "Chapter 2: Expressions, Formulae & Equations",
                        "Chapter 3: Fractions, Decimals & Percentages",
                        "Chapter 4: Ratio, Proportion & Rates",
                        "Chapter 5: Lines, Angles & 2D/3D Geometry",
                        "Chapter 6: Sequences, Functions & Statistics"
                    ]},
                    { title: "Science", mapel: "Science", babs: [
                        "Chapter 1: Cells & Microorganisms",
                        "Chapter 2: States of Matter & Particle Theory",
                        "Chapter 3: Forces, Energy & Gravity",
                        "Chapter 4: Grouping & Identifying Organisms",
                        "Chapter 5: Materials, Acids & Alkalis",
                        "Chapter 6: Earth Physics, Sound & Space"
                    ]}
                ]
            },
            {
                label: "Kelas 8", kelas: "SMP Kelas 8", code: "smp8",
                subjects: [
                    { title: "MTK", mapel: "MTK", babs: [
                        "Bab 1: Bilangan Berpangkat",
                        "Bab 2: Teorema Pythagoras",
                        "Bab 3: Persamaan dan Pertidaksamaan Linier Satu Variabel",
                        "Bab 4: Relasi dan Fungsi",
                        "Bab 5: Persamaan Garis Lurus",
                        "Bab 6: Statistika"
                    ]},
                    { title: "IPA", mapel: "IPA (SMP)", babs: [
                        "Bab 1: Pengenalan Sel",
                        "Bab 2: Struktur dan Fungsi Tubuh Makhluk Hidup",
                        "Bab 3: Usaha, Energi, dan Pesawat Sederhana",
                        "Bab 4: Getaran, Gelombang, dan Cahaya",
                        "Bab 5: Unsur, Senyawa, dan Campuran",
                        "Bab 6: Struktur Bumi dan Perkembangannya"
                    ]},
                    { title: "Bahasa Inggris", mapel: "B. Inggris", babs: [
                        "Chapter 1: Celebrating Independence Day (Recount)",
                        "Chapter 2: Kindness Begins with Me (Narrative)",
                        "Chapter 3: Love Our World (Environment)",
                        "Chapter 4: No Littering (Past Continuous)",
                        "Chapter 5: Embrace Yourself (Opinions & Comparisons)"
                    ]},
                    { title: "Math", mapel: "Math", babs: [
                        "Chapter 1: Indices & Standard Form",
                        "Chapter 2: Algebra, Equations & Inequalities",
                        "Chapter 3: Pythagoras Theorem & Geometry",
                        "Chapter 4: Linear Functions & Graphs",
                        "Chapter 5: Area, Volume & Transformations",
                        "Chapter 6: Statistics & Probability"
                    ]},
                    { title: "Science", mapel: "Science", babs: [
                        "Chapter 1: Respiration & Human Health",
                        "Chapter 2: Properties of Materials & Chemical Reactions",
                        "Chapter 3: Forces, Pressure & Energy",
                        "Chapter 4: Light, Waves & Sound",
                        "Chapter 5: Ecosystems & Earth Cycles",
                        "Chapter 6: Electricity & Magnetism"
                    ]}
                ]
            },
            {
                label: "Kelas 9", kelas: "SMP Kelas 9", code: "smp9",
                subjects: [
                    { title: "MTK", mapel: "MTK", babs: [
                        "Bab 1: Sistem Persamaan Linear Dua Variabel (SPLDV)",
                        "Bab 2: Bangun Ruang",
                        "Bab 3: Transformasi Geometri",
                        "Bab 4: Peluang dan Pemilihan Sampel"
                    ]},
                    { title: "IPA", mapel: "IPA (SMP)", babs: [
                        "Bab 1: Pertumbuhan dan Perkembangan",
                        "Bab 2: Sistem Koordinasi, Reproduksi, dan Homeostasis",
                        "Bab 3: Tekanan",
                        "Bab 4: Listrik, Magnet, dan Energi Alternatif",
                        "Bab 5: Reaksi-Reaksi Kimia dan Dinamikanya",
                        "Bab 6: Pewarisan Sifat dan Bioteknologi",
                        "Bab 7: Isu-Isu Lingkungan"
                    ]},
                    { title: "Bahasa Inggris", mapel: "B. Inggris", babs: [
                        "Chapter 1: Exploring Fauna of Indonesia (Report)",
                        "Chapter 2: Taking Trips (Recount)",
                        "Chapter 3: Journey to Fantasy Worlds (Narrative)",
                        "Chapter 4: Upcycling Used Materials (Procedure)",
                        "Chapter 5: Digital Life"
                    ]},
                    { title: "Math", mapel: "Math", babs: [
                        "Chapter 1: Simultaneous & Quadratic Equations",
                        "Chapter 2: Surface Area & Volume of 3D Solids",
                        "Chapter 3: Congruence, Similarity & Transformations",
                        "Chapter 4: Trigonometry Basics",
                        "Chapter 5: Sequences, Graphs & Functions",
                        "Chapter 6: Probability & Data Analysis"
                    ]},
                    { title: "Science", mapel: "Science", babs: [
                        "Chapter 1: Photosynthesis, Carbon Cycle & Genetics",
                        "Chapter 2: Atomic Structure, Bonding & Reactions",
                        "Chapter 3: Density, Pressure & Thermal Energy",
                        "Chapter 4: Electricity, Resistance & Circuits",
                        "Chapter 5: Sound Waves & Interference",
                        "Chapter 6: Tectonics & Space Exploration"
                    ]}
                ]
            }
        ];

        smpData.forEach(function(kObj) {
            pushNode(kObj.label, 1, kObj.kelas, "Umum", kObj.code);
            kObj.subjects.forEach(function(sub) {
                var subSlug = kObj.code + "-" + sub.title.toLowerCase().replace(/[^a-z0-9]+/g, "-");
                pushNode(sub.title, 2, kObj.kelas, sub.mapel, subSlug);
                pushBabs(subSlug, kObj.kelas, sub.mapel, sub.babs, 3);
            });
        });

        // 5. ENGLISH CLASS
        pushNode("English Class", 0, "Umum", "B. Inggris", "english-class");
        pushBabs("english-class", "Umum", "B. Inggris", [
            "Bab 1: Vocabulary & Daily Expressions",
            "Bab 2: Basic Grammar & Tenses",
            "Bab 3: Reading Comprehension",
            "Bab 4: Speaking & Conversation Practice",
            "Bab 5: Writing Sentences & Paragraphs"
        ], 1);

        // 6. FOKUS TKA (SD & SMP)
        pushNode("Fokus TKA", 0, "Umum", "Umum", "fokus-tka");
        pushNode("SD", 1, "SD Kelas 6", "Umum", "fokus-tka-sd");
        pushBabs("tka-sd", "SD Kelas 6", "MTK", [
            "Bab 1: Literasi Membaca & Pemahaman Teks",
            "Bab 2: Numerasi Bilangan & Operasi Hitung",
            "Bab 3: Geometri, Pengukuran & Data",
            "Bab 4: Penalaran Sains & Pemecahan Masalah",
            "Bab 5: Tryout & Pembahasan TKA SD"
        ], 2);

        pushNode("SMP", 1, "SMP Kelas 9", "Umum", "fokus-tka-smp");
        pushBabs("tka-smp", "SMP Kelas 9", "MTK", [
            "Bab 1: Literasi & Analisis Teks Kompleks",
            "Bab 2: Numerasi Aljabar & Fungsi",
            "Bab 3: Geometri, Pythagoras & Statistika",
            "Bab 4: Penalaran IPA Terpadu (Fisika, Kimia, Biologi)",
            "Bab 5: Tryout & Pembahasan TKA SMP"
        ], 2);

        return out;
    }

    function buildDefaultTrikaStarsConfig() {
        return {
            rewards: [
                { id: "rew_150",  stars: 150,  title: "Voucher Jajan / Minuman Rp15.000",     nominal: 15000,  icon: "🧋" },
                { id: "rew_300",  stars: 300,  title: "Voucher Makanan / Pulsa Rp30.000",     nominal: 30000,  icon: "🍱" },
                { id: "rew_500",  stars: 500,  title: "Voucher Belanja / E-Wallet Rp50.000",  nominal: 50000,  icon: "💳" },
                { id: "rew_800",  stars: 800,  title: "Voucher Belanja / Perlengkapan Rp80.000", nominal: 80000, icon: "🛍️" },
                { id: "rew_1200", stars: 1200, title: "Special Reward Rp120.000",             nominal: 120000, icon: "🎁" },
                { id: "rew_1500", stars: 1500, title: "Special Gift Rp150.000",               nominal: 150000, icon: "🏆" }
            ],
            activities: [
                // A. Kehadiran & Kedisiplinan
                { id: "act_on_time",   kategori: "A. Kehadiran & Kedisiplinan",  label: "Hadir tepat waktu",                             points: 2,  maxPerMonth: 0,  note: "Setiap hari kerja terjadwal" },
                { id: "act_early_10",  kategori: "A. Kehadiran & Kedisiplinan",  label: "Hadir 10 menit lebih awal",                     points: 1,  maxPerMonth: 10, note: "Bonus tambahan, maks 10x/bulan" },
                { id: "act_no_late_w", kategori: "A. Kehadiran & Kedisiplinan",  label: "Tidak pernah terlambat selama 1 minggu",        points: 3,  maxPerMonth: 5,  note: "Setiap minggu memenuhi syarat" },
                { id: "act_full_m",    kategori: "A. Kehadiran & Kedisiplinan",  label: "Kehadiran penuh selama 1 bulan sesuai jadwal",  points: 10, maxPerMonth: 1,  note: "Bonus bulanan" },
                { id: "act_presensi",  kategori: "A. Kehadiran & Kedisiplinan",  label: "Mengisi presensi mengajar",                     points: 1,  maxPerMonth: 0,  note: "Setiap hari mengajar" },
                // B. Kebersihan & Tanggung Jawab
                { id: "act_clean",     kategori: "B. Kebersihan & Tanggung Jawab", label: "Membantu membersihkan area bersama tanpa diminta", points: 3, maxPerMonth: 4, note: "Maks 4x/bulan (di luar tugas rutin)" },
                // C. Kerja Sama & Pengembangan Diri
                { id: "act_sub_cls",   kategori: "C. Kerja Sama & Pengembangan Diri", label: "Menggantikan kelas dengan persetujuan & koordinasi", points: 3, maxPerMonth: 0, note: "Per kelas yang digantikan" },
                { id: "act_training",  kategori: "C. Kerja Sama & Pengembangan Diri", label: "Mengikuti pelatihan pengembangan diri",    points: 5,  maxPerMonth: 2,  note: "Maks 2 kegiatan/bulan" },
                // D. Pengurangan (-)
                { id: "pen_late",      kategori: "D. Pengurangan Stars",         label: "Terlambat",                                     points: -3, maxPerMonth: 0,  note: "Per kejadian (kecuali darurat)" },
                { id: "pen_late_abs",  kategori: "D. Pengurangan Stars",         label: "Terlambat mengisi presensi mengajar murid",     points: -1, maxPerMonth: 0,  note: "Per kejadian" },
                { id: "pen_admin",     kategori: "D. Pengurangan Stars",         label: "Tidak menyelesaikan tugas administrasi tanpa alasan", points: -3, maxPerMonth: 0, note: "Per tugas" },
                { id: "pen_clean_cmp", kategori: "D. Pengurangan Stars",         label: "Komplain valid terkait kebersihan kelas",       points: -3, maxPerMonth: 0,  note: "Setelah verifikasi & klarifikasi" }
            ]
        };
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
                sppDueDay: 10,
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
                    scriptUrl: "https://script.google.com/macros/s/AKfycbwyxU3lp9_ZQF_NTI7gx25D8pTDb8F-fezm_AHsDWtd90SBrkM11J04KhGh7NXJmW0i/exec"
                },
                highlights: [
                    { icon: "👩‍🏫", title: "Pengajar Profesional", desc: "Tutor sabar, berpengalaman, dan komunikatif mendampingi anak." },
                    { icon: "❄️", title: "Ruangan Nyaman ber-AC", desc: "Suasana kelas bersih, sejuk, dan kondusif untuk fokus belajar." },
                    { icon: "👥", title: "Maksimal 10 Siswa/Ruangan", desc: "Perhatian tutor lebih merata agar progres anak terpantau jelas." },
                    { icon: "📊", title: "Rapor Perkembangan Siswa", desc: "Laporan berkala yang transparan untuk orang tua setiap periode." }
                ],
                stats: [
                    { value: "7", label: "Program Unggulan", color: "brown" },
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
                ratna: { username: "ratna", password: "trika123", nama: "Miss Ratna", nickname: "Ratna", gender: "P", role: "manager",   canEmergency: true,  checkoutTime: "20:00", phone: "6287882412877", active: true },
                alifa: { username: "alifa", password: "trika123", nama: "Miss Alifa", nickname: "Alifa", gender: "P", role: "admin",     canEmergency: true,  checkoutTime: "18:00", monthlySalary: 2000000, phone: "6287882412877", active: true },
                nadia: { username: "nadia", password: "trika123", nama: "Miss Nadia", nickname: "Nadia", gender: "P", role: "fulltimer", canEmergency: false, checkoutTime: "20:00", monthlySalary: 2500000, phone: "6281200003333", active: true },
                sari:  { username: "sari",  password: "trika123", nama: "Miss Sari",  nickname: "Sari",  gender: "P", role: "tutor",     canEmergency: false, checkoutTime: "",      phone: "6281200001111", active: true },
                dika:  { username: "dika",  password: "trika123", nama: "Mr. Dika",   nickname: "Dika",  gender: "L", role: "tutor",     canEmergency: false, checkoutTime: "",      phone: "6281200002222", active: true }
            },
            programs: [
                { id: "prog_calistung", nama: "Calistung",      jenjang: "TK & SD Awal",         jenisKelas: "Reguler / Privat / Intensif", jumlahPertemuan: 12, durasiMenit: 60, biayaPerPertemuan: 15000, biayaPerBulan: 180000, biayaPromo: 100000, maxSiswaPerKelas: 10, deskripsi: "Fondasi membaca, menulis, dan berhitung dengan metode ceria agar anak siap masuk SD dengan percaya diri.", foto: "", warnaTag: "coral" },
                { id: "prog_english",   nama: "English",        jenjang: "SD - SMP - SMA - Umum", jenisKelas: "Reguler / Privat / Intensif", jumlahPertemuan: 8,  durasiMenit: 90, biayaPerPertemuan: 25000, biayaPerBulan: 200000, biayaPromo: 150000, maxSiswaPerKelas: 10, deskripsi: "Latihan kosakata, tata bahasa, membaca, dan keberanian berbicara Bahasa Inggris dalam suasana interaktif.", foto: "", warnaTag: "brown" },
                { id: "prog_sd",        nama: "Bimbel SD",      jenjang: "Kelas 1 - 6 SD",       jenisKelas: "Reguler / Privat / Intensif", jumlahPertemuan: 12, durasiMenit: 90, biayaPerPertemuan: 20000, biayaPerBulan: 225000, biayaPromo: 125000, maxSiswaPerKelas: 10, deskripsi: "Pendampingan PR sekolah, penguatan konsep Matematika, IPA, Bahasa Indonesia, dan persiapan ulangan harian.", foto: "", warnaTag: "orange" },
                { id: "prog_smp",       nama: "MIPA SMP",       jenjang: "Kelas 7 - 9 SMP",      jenisKelas: "Reguler / Privat / Intensif", jumlahPertemuan: 12, durasiMenit: 90, biayaPerPertemuan: 20000, biayaPerBulan: 225000, biayaPromo: 125000, maxSiswaPerKelas: 10, deskripsi: "Bedah konsep Matematika dan IPA secara runtut dari dasar hingga soal HOTS dan persiapan ujian semester.", foto: "", warnaTag: "teal" },
                { id: "prog_sma",       nama: "Bimbel SMA",     jenjang: "Kelas 10 - 12 SMA",    jenisKelas: "Reguler / Privat / Intensif", jumlahPertemuan: 12, durasiMenit: 90, biayaPerPertemuan: 25000, biayaPerBulan: 250000, biayaPromo: 0,      maxSiswaPerKelas: 10, deskripsi: "Pendampingan mata pelajaran inti SMA, latihan soal mendalam, serta persiapan ujian sekolah dan seleksi lanjut.", foto: "", warnaTag: "blue" },
                { id: "prog_tka_sd",    nama: "Fokus TKA SD",   jenjang: "Kelas 6 SD",           jenisKelas: "Reguler / Privat / Intensif", jumlahPertemuan: 12, durasiMenit: 90, biayaPerPertemuan: 25000, biayaPerBulan: 250000, biayaPromo: 0,      maxSiswaPerKelas: 10, deskripsi: "Program fokus persiapan Tes Kemampuan Akademik (TKA) SD dengan bedah kisi-kisi, latihan soal HOTS, dan evaluasi berkala.", foto: "", warnaTag: "purple" },
                { id: "prog_tka_smp",   nama: "Fokus TKA SMP",  jenjang: "Kelas 9 SMP",          jenisKelas: "Reguler / Privat / Intensif", jumlahPertemuan: 12, durasiMenit: 90, biayaPerPertemuan: 25000, biayaPerBulan: 275000, biayaPromo: 0,      maxSiswaPerKelas: 10, deskripsi: "Program fokus persiapan Tes Kemampuan Akademik (TKA) SMP dengan penguatan materi inti, strategi pengerjaan cepat, dan tryout rutin.", foto: "", warnaTag: "indigo" }
            ],
            tutors: [
                { id: "tut_alifa", username: "alifa", nama: "Miss Alifa", role: "admin",     spesialisasi: "Administrasi & Pengajar", tglMulai: "2025-07-01", tglOff: "", status: "Aktif", phone: "6287882412877", honorRates: { Reguler: 35000, Privat: 50000, Intensif: 45000 } },
                { id: "tut_nadia", username: "nadia", nama: "Miss Nadia", role: "fulltimer", spesialisasi: "Full Timer & Pengajar",   tglMulai: "2025-07-01", tglOff: "", status: "Aktif", phone: "6281200003333", honorRates: { Reguler: 35000, Privat: 50000, Intensif: 45000 } },
                { id: "tut_sari",  username: "sari",  nama: "Miss Sari",  role: "tutor",     spesialisasi: "Calistung & Bimbel SD",   tglMulai: "2025-07-01", tglOff: "", status: "Aktif", phone: "0812-0000-1111", honorRates: { Reguler: 35000, Privat: 50000, Intensif: 45000 } },
                { id: "tut_dika",  username: "dika",  nama: "Mr. Dika",   role: "tutor",     spesialisasi: "MIPA SMP & English",      tglMulai: "2025-08-10", tglOff: "", status: "Aktif", phone: "0812-0000-2222", honorRates: { Reguler: 40000, Privat: 55000, Intensif: 50000 } }
            ],
            classes: [],
            schedules: buildDefaultSchedules(),
            scheduleOverrides: [],
            cancelledSessions: [],
            scheduleSwaps: [],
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
            sppKhususRecords: {},
            expenses: buildDefaultExpenses(),
            otherIncomes: buildDefaultOtherIncomes(),
            monthlyClosings: buildDefaultClosings(),
            savingsGoals: [],
            raporList: [],
            learningModules: [],
            bankSoal: {},
            bankPrePost: {},
            prePostResults: [],
            rbPages: buildDefaultRbPages(),
            rbContents: {},
            rbTPs: {},
            trikaStarsConfig: buildDefaultTrikaStarsConfig(),
            trikaStarsLogs: [],
            trikaStarsRedemptions: [],
            notifications: [],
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
        if (!db.config.sppDueDay) {
            db.config.sppDueDay = 10;
            changed = true;
        }

        // Sinkronkan kredensial Cloud jika belum valid
        if (!db.config.cloudinary || !db.config.cloudinary.cloudName || db.config.cloudinary.cloudName.indexOf("ISI_") === 0) {
            db.config.cloudinary = { enabled: true, cloudName: "gftacjon", uploadPreset: "trika_preset" };
            changed = true;
        }
        if (!db.config.firebase || !db.config.firebase.apiKey || db.config.firebase.apiKey.indexOf("ISI_") === 0) {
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
            changed = true;
        }
        var oldBrokenGDrive = "AKfycbw1jQAg2ZfuEjTh5OEH0LLZ4nNF9PhzWaJ0yV2C_tZs0-FlN4P2NPCKVrDF7ksJFBkj";
        var newDefaultGDrive = "https://script.google.com/macros/s/AKfycbwyxU3lp9_ZQF_NTI7gx25D8pTDb8F-fezm_AHsDWtd90SBrkM11J04KhGh7NXJmW0i/exec";
        if (!db.config.gdrive || !db.config.gdrive.scriptUrl || db.config.gdrive.scriptUrl.indexOf("ISI_") !== -1) {
            db.config.gdrive = {
                enabled: true,
                folderId: "1mIXvhAZf2rP9U0j36Qo2mDf8TOdeimKi",
                folderUrl: "https://drive.google.com/drive/folders/1mIXvhAZf2rP9U0j36Qo2mDf8TOdeimKi",
                scriptUrl: newDefaultGDrive
            };
            changed = true;
        } else if (db.config.gdrive.scriptUrl.indexOf(oldBrokenGDrive) !== -1) {
            db.config.gdrive.scriptUrl = newDefaultGDrive;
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

        // 2. Migrasi & Tambah Program Baru (Bimbel SMA, Fokus TKA SD, Fokus TKA SMP)
        if (!Array.isArray(db.programs)) db.programs = [];
        db.programs.forEach(function(p) {
            if (p.id === "prog_english" && p.nama !== "English") { p.nama = "English"; changed = true; }
            if (p.id === "prog_smp" && p.nama !== "MIPA SMP") { p.nama = "MIPA SMP"; changed = true; }
        });
        var extraPrograms = [
            { id: "prog_sma",     nama: "Bimbel SMA",    jenjang: "Kelas 10 - 12 SMA", jenisKelas: "Reguler / Privat / Intensif", jumlahPertemuan: 12, durasiMenit: 90, biayaPerPertemuan: 25000, biayaPerBulan: 250000, biayaPromo: 0, maxSiswaPerKelas: 10, deskripsi: "Pendampingan mata pelajaran inti SMA, latihan soal mendalam, serta persiapan ujian sekolah dan seleksi lanjut.", foto: "", warnaTag: "blue" },
            { id: "prog_tka_sd",  nama: "Fokus TKA SD",  jenjang: "Kelas 6 SD",        jenisKelas: "Reguler / Privat / Intensif", jumlahPertemuan: 12, durasiMenit: 90, biayaPerPertemuan: 25000, biayaPerBulan: 250000, biayaPromo: 0, maxSiswaPerKelas: 10, deskripsi: "Program fokus persiapan Tes Kemampuan Akademik (TKA) SD dengan bedah kisi-kisi, latihan soal HOTS, dan evaluasi berkala.", foto: "", warnaTag: "purple" },
            { id: "prog_tka_smp", nama: "Fokus TKA SMP", jenjang: "Kelas 9 SMP",       jenisKelas: "Reguler / Privat / Intensif", jumlahPertemuan: 12, durasiMenit: 90, biayaPerPertemuan: 25000, biayaPerBulan: 275000, biayaPromo: 0, maxSiswaPerKelas: 10, deskripsi: "Program fokus persiapan Tes Kemampuan Akademik (TKA) SMP dengan penguatan materi inti, strategi pengerjaan cepat, dan tryout rutin.", foto: "", warnaTag: "indigo" }
        ];
        extraPrograms.forEach(function(ep) {
            var exists = db.programs.some(function(p) { return p.id === ep.id || String(p.nama || "").toLowerCase() === ep.nama.toLowerCase(); });
            if (!exists) {
                db.programs.push(ep);
                changed = true;
            }
        });
        db.programs.forEach(function(p) {
            if (!Array.isArray(p.tarifMatrix)) {
                p.tarifMatrix = [];
                changed = true;
            }
        });
        var orderIds = ["prog_calistung", "prog_english", "prog_sd", "prog_smp", "prog_sma", "prog_tka_sd", "prog_tka_smp"];
        db.programs.sort(function(a, b) {
            var ia = orderIds.indexOf(a.id); if (ia === -1) ia = 99;
            var ib = orderIds.indexOf(b.id); if (ib === -1) ib = 99;
            return ia - ib;
        });

        // 3. Migrasi User & Auto-Sinkron Semua Staf Non-Manager (termasuk Ms Alifa & Ms Nadia) ke daftar tutors
        if (!db.users) db.users = {};
        if (!db.users.nadia) {
            db.users.nadia = { username: "nadia", password: "trika123", nama: "Miss Nadia", role: "fulltimer", canEmergency: false, checkoutTime: "20:00", monthlySalary: 2500000, phone: "6281200003333", active: true };
            changed = true;
        }
        if (!Array.isArray(db.tutors)) { db.tutors = []; changed = true; }
        Object.keys(db.users).forEach(function(uKey) {
            var u = db.users[uKey];
            if (!u) return;
            var rawNama = String(u.nama || uKey).trim();
            if (!u.gender) {
                u.gender = /^(?:mr\.?|tc\.?|pak|bapak)\s+/i.test(rawNama) ? "L" : "P";
                changed = true;
            }
            if (!u.nickname) {
                var stripped = rawNama.replace(/^(?:miss|ms\.?|mr\.?|tc\.?|ibu|bu|pak|bapak)\s+/i, "").trim();
                u.nickname = (stripped.split(/\s+/)[0] || uKey);
                changed = true;
            }
            if (u.role === "manager") return;
            var existingT = db.tutors.find(function(t) { return t.username === uKey; });
            if (!existingT) {
                db.tutors.push({
                    id: "tut_" + uKey,
                    username: uKey,
                    nama: u.nama || uKey,
                    nickname: u.nickname || uKey,
                    gender: u.gender || "P",
                    role: u.role || "tutor",
                    spesialisasi: u.role === "admin" ? "Administrasi & Pengajar" : (u.role === "fulltimer" ? "Full Timer & Pengajar" : "Pengajar"),
                    tglMulai: new Date().toISOString().slice(0, 10),
                    tglOff: "",
                    status: u.active === false ? "Off" : "Aktif",
                    phone: u.phone || "",
                    honorRates: u.honorRates || { Reguler: 35000, Privat: 50000, Intensif: 45000 }
                });
                changed = true;
            } else {
                if (existingT.role !== u.role) { existingT.role = u.role; changed = true; }
                if (u.nama && existingT.nama !== u.nama) { existingT.nama = u.nama; changed = true; }
                if (u.nickname && existingT.nickname !== u.nickname) { existingT.nickname = u.nickname; changed = true; }
                if (u.gender && existingT.gender !== u.gender) { existingT.gender = u.gender; changed = true; }
            }
        });

        // 4. Migrasi Students -> pastikan punya jenisKelas, sekolah, alamat, catatanKhusus, isBimbelKhusus
        if (Array.isArray(db.students)) {
            db.students.forEach(function(s) {
                if (!s.jenisKelas || CLASS_TYPES.indexOf(s.jenisKelas) === -1) {
                    s.jenisKelas = "Reguler";
                    changed = true;
                }
                if (s.sekolah === undefined) { s.sekolah = ""; changed = true; }
                if (s.alamat === undefined) { s.alamat = ""; changed = true; }
                if (s.catatanKhusus === undefined) { s.catatanKhusus = ""; changed = true; }
                if (s.isBimbelKhusus === undefined) { s.isBimbelKhusus = false; changed = true; }
                if (s.jenjang === undefined) { s.jenjang = ""; changed = true; }
            });
        }

        // 5. Migrasi Schedules (Sesi) -> isi programId, jenisKelas, ruangan baru, maxSiswa, studentIds
        var oldClsMap = {};
        (db.classes || []).forEach(function(c) { oldClsMap[c.id] = c; });

        if (!db.meta) db.meta = {};
        if (db.schedules && typeof db.schedules === "object" && !Array.isArray(db.schedules)) {
            db.schedules = Object.values(db.schedules).filter(Boolean);
            changed = true;
        } else if (!Array.isArray(db.schedules)) {
            // Jika database sudah pernah diinisialisasi, biarkan kosong (jangan isi ulang jadwal bawaan)
            db.schedules = db.meta.seeded ? [] : buildDefaultSchedules();
            changed = true;
        }
        if (!db.meta.seeded) {
            db.meta.seeded = true;
            changed = true;
        }
        if (db.schedules.length > 0) {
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
        if (!Array.isArray(db.scheduleSwaps)) { db.scheduleSwaps = []; changed = true; }
        if (!db.sppKhususRecords || typeof db.sppKhususRecords !== "object") { db.sppKhususRecords = {}; changed = true; }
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
        if (!Array.isArray(db.savingsGoals)) { db.savingsGoals = []; changed = true; }
        if (!Array.isArray(db.learningModules)) { db.learningModules = []; changed = true; }
        if (!Array.isArray(db.auditLogs)) { db.auditLogs = []; changed = true; }
        if (!db.honorPayouts || typeof db.honorPayouts !== "object") { db.honorPayouts = {}; changed = true; }
        if (!db.honorBonuses || typeof db.honorBonuses !== "object") { db.honorBonuses = {}; changed = true; }
        if (!db.bankSoal || typeof db.bankSoal !== "object") { db.bankSoal = {}; changed = true; }
        if (!db.bankPrePost || typeof db.bankPrePost !== "object") { db.bankPrePost = {}; changed = true; }
        if (!Array.isArray(db.prePostResults)) { db.prePostResults = []; changed = true; }
        var isOldDefaultRbPages = Array.isArray(db.rbPages) && db.rbPages.length === 10 && db.rbPages.some(function(p) { return p && p.id === "rbp_sd_b1_s1"; });
        if (!Array.isArray(db.rbPages) || db.rbPages.length === 0 || isOldDefaultRbPages) {
            db.rbPages = buildDefaultRbPages();
            changed = true;
        }
        if (!db.rbContents || typeof db.rbContents !== "object") { db.rbContents = {}; changed = true; }
        if (!db.rbTPs || typeof db.rbTPs !== "object") { db.rbTPs = {}; changed = true; }
        if (!db.trikaStarsConfig || typeof db.trikaStarsConfig !== "object" || !Array.isArray(db.trikaStarsConfig.rewards)) {
            db.trikaStarsConfig = buildDefaultTrikaStarsConfig();
            changed = true;
        } else if (Array.isArray(db.trikaStarsConfig.activities)) {
            // Hapus Poin C lama (Kualitas Pembelajaran) & rapikan label kategori D->C, E->D
            var prevActLen = db.trikaStarsConfig.activities.length;
            db.trikaStarsConfig.activities = db.trikaStarsConfig.activities.filter(function(a) {
                if (!a) return false;
                var kat = String(a.kategori || "");
                return a.id !== "act_report" && kat.indexOf("Kualitas Pembelajaran") === -1;
            });
            if (db.trikaStarsConfig.activities.length !== prevActLen) changed = true;
            db.trikaStarsConfig.activities.forEach(function(a) {
                if (a.kategori === "D. Kerja Sama & Pengembangan Diri") { a.kategori = "C. Kerja Sama & Pengembangan Diri"; changed = true; }
                if (a.kategori === "E. Pengurangan Stars") { a.kategori = "D. Pengurangan Stars"; changed = true; }
            });
        }

        // Bersihkan simbol ## pada seluruh soal lama di Bank Soal & Pre/Post Test
        var cleanHashText = function(txt) {
            return String(txt || "").replace(/^\s*#{1,6}\s*/gm, "").replace(/#{2,}/g, "").replace(/[ \t]{2,}/g, " ").trim();
        };
        [db.bankSoal, db.bankPrePost].forEach(function(bankObj) {
            if (!bankObj || typeof bankObj !== "object") return;
            Object.keys(bankObj).forEach(function(k) {
                var item = bankObj[k];
                if (!item || !Array.isArray(item.soal)) return;
                item.soal.forEach(function(q) {
                    if (!q) return;
                    if (typeof q.question === "string" && q.question.indexOf("#") !== -1) {
                        var cq = cleanHashText(q.question);
                        if (cq !== q.question) { q.question = cq; changed = true; }
                    }
                    if (typeof q.explanation === "string" && q.explanation.indexOf("#") !== -1) {
                        var ce = cleanHashText(q.explanation);
                        if (ce !== q.explanation) { q.explanation = ce; changed = true; }
                    }
                    if (Array.isArray(q.options)) {
                        q.options.forEach(function(o) {
                            if (o && typeof o.text === "string" && o.text.indexOf("#") !== -1) {
                                var co = cleanHashText(o.text);
                                if (co !== o.text) { o.text = co; changed = true; }
                            }
                        });
                    }
                });
            });
        });
        if (!Array.isArray(db.trikaStarsLogs)) { db.trikaStarsLogs = []; changed = true; }
        if (!Array.isArray(db.trikaStarsRedemptions)) { db.trikaStarsRedemptions = []; changed = true; }
        if (!Array.isArray(db.notifications)) { db.notifications = []; changed = true; }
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

        // Perbaiki otomatis URL tanda tangan lama Google Drive (/view -> thumbnail langsung agar tampil di Rapor)
        var normalizeSigImgUrl = function(url) {
            var s = String(url || "").trim();
            if (!s) return s;
            var m = s.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/) ||
                    s.match(/drive\.google\.com\/open\?id=([a-zA-Z0-9_-]+)/) ||
                    s.match(/drive\.google\.com\/uc\?.*id=([a-zA-Z0-9_-]+)/);
            return (m && m[1]) ? ("https://drive.google.com/thumbnail?id=" + m[1] + "&sz=w600") : s;
        };
        Object.keys(db.users || {}).forEach(function(k) {
            var u = db.users[k];
            if (u && u.signature) {
                var fxU = normalizeSigImgUrl(u.signature);
                if (fxU !== u.signature) { u.signature = fxU; changed = true; }
            }
        });
        if (Array.isArray(db.tutors)) {
            db.tutors.forEach(function(t) {
                if (t && t.signature) {
                    var fxT = normalizeSigImgUrl(t.signature);
                    if (fxT !== t.signature) { t.signature = fxT; changed = true; }
                }
            });
        }
        if (Array.isArray(db.raporList)) {
            db.raporList.forEach(function(rp) {
                if (!rp) return;
                ["signature", "tutorSignature", "managerSignature"].forEach(function(sk) {
                    if (rp[sk]) {
                        var fxR = normalizeSigImgUrl(rp[sk]);
                        if (fxR !== rp[sk]) { rp[sk] = fxR; changed = true; }
                    }
                });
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
        buildDefaultRbPages: buildDefaultRbPages,
        buildDefaultTrikaStarsConfig: buildDefaultTrikaStarsConfig,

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

        getStaffGreetingName: function(userOrUsername) {
            var users = this.get("users") || {};
            var u = typeof userOrUsername === "string"
                ? (users[userOrUsername] || null)
                : userOrUsername;
            if (!u) return "Tim Trika";
            var fresh = (u.username && users[u.username]) ? users[u.username] : u;
            var rawNama = String(fresh.nama || fresh.username || "Tim").trim();
            var gender = fresh.gender || (/^(?:mr\.?|tc\.?|pak|bapak)\s+/i.test(rawNama) ? "L" : "P");
            var nick = String(fresh.nickname || "").trim();
            if (!nick) {
                var stripped = rawNama.replace(/^(?:miss|ms\.?|mr\.?|tc\.?|ibu|bu|pak|bapak)\s+/i, "").trim();
                nick = stripped.split(/\s+/)[0] || rawNama;
            }
            var cleanNick = nick.replace(/^(?:miss|ms\.?|mr\.?|tc\.?)\s+/i, "").trim() || nick;
            return (gender === "L" ? "Tc. " : "Miss ") + cleanNick;
        },

        getSlotTutors: function(slot, classObj) {
            if (slot && Array.isArray(slot.tutorUsernames) && slot.tutorUsernames.length > 0) return slot.tutorUsernames;
            if (classObj && Array.isArray(classObj.tutorUsernames) && classObj.tutorUsernames.length > 0) return classObj.tutorUsernames;
            if (classObj && classObj.tutorUsername) return [classObj.tutorUsername];
            return [];
        },

        getProgramNameOnly: function(slot) {
            if (!slot) return "-";
            var progs = this.get("programs") || [];
            var p = progs.find(function(x) { return x.id === slot.programId; });
            return p ? p.nama : "Program";
        },

        // Pembaca tarif tunggal dari Brosur berdasarkan kombinasi Program + Jenjang + Jenis Kelas
        getTarifInfoFromBrosur: function(programId, jenjangRaw, jenisKelasRaw) {
            var progs = this.get("programs") || [];
            var p = progs.find(function(x) { return x.id === programId; });
            if (!p) return { amount: 0, sourceLabel: "Program tidak ditemukan", isMatrixMatch: false };

            var normJenjang = function(v) {
                var s = String(v || "").trim().toLowerCase();
                if (!s || s === "all" || s === "semua" || s === "semua jenjang") return "ALL";
                if (s === "umum / dewasa" || s === "umum/dewasa" || s === "dewasa") return "umum";
                return s.replace(/\s+/g, " ");
            };
            var normJenis = function(v) {
                var s = String(v || "").trim().toLowerCase();
                if (!s || s === "all" || s === "semua" || s === "semua kelas") return "ALL";
                return s;
            };

            var targetJ = normJenjang(jenjangRaw);
            var targetK = normJenis(jenisKelasRaw || "Reguler");
            var matrix = Array.isArray(p.tarifMatrix) ? p.tarifMatrix : [];

            var findRow = function(matchJ, matchK) {
                return matrix.find(function(r) {
                    if (!r) return false;
                    var rPrice = Number(r.harga) || 0;
                    if (rPrice <= 0) return false;
                    var rj = normJenjang(r.jenjang);
                    var rk = normJenis(r.jenisKelas);
                    return rj === matchJ && rk === matchK;
                });
            };

            var hit = null;
            if (targetJ !== "ALL") hit = findRow(targetJ, targetK);
            if (!hit) hit = findRow("ALL", targetK);
            if (!hit && targetJ !== "ALL") hit = findRow(targetJ, "ALL");
            if (!hit) hit = findRow("ALL", "ALL");

            if (hit) {
                var lblJ = normJenjang(hit.jenjang) === "ALL" ? "Semua Jenjang" : hit.jenjang;
                var lblK = normJenis(hit.jenisKelas) === "ALL" ? "Semua Kelas" : hit.jenisKelas;
                return {
                    amount: Number(hit.harga) || 0,
                    sourceLabel: "Brosur: " + lblJ + " • " + lblK,
                    isMatrixMatch: true
                };
            }

            var parseNum = function(val) {
                if (window.tsApp && typeof window.tsApp.parseBiayaNumeric === "function") return window.tsApp.parseBiayaNumeric(val);
                return parseInt(String(val || "0").replace(/[^0-9]/g, ""), 10) || 0;
            };
            var promoNum = parseNum(p.biayaPromo);
            var baseNum = promoNum > 0 ? promoNum : parseNum(p.biayaPerBulan);
            return {
                amount: baseNum,
                sourceLabel: promoNum > 0 ? "Tarif Promo Default Program" : "Tarif Default Program",
                isMatrixMatch: false
            };
        },

        getStudentTarifFromBrosur: function(studentObj) {
            if (!studentObj) return 0;
            return this.getTarifInfoFromBrosur(studentObj.programId, studentObj.jenjang || "", studentObj.jenisKelas || "Reguler").amount;
        },

        // Sinkronkan seluruh tagihan SPP yang BELUM LUNAS (Reguler & Khusus) ke tarif brosur terbaru;
        // riwayat yang sudah LUNAS tetap terkunci pada nominal saat dibayar.
        syncUnpaidSppWithBrosur: function() {
            var students = this.get("students") || [];
            var stMap = {};
            students.forEach(function(s) { if (s && s.id) stMap[s.id] = s; });

            var spp = this.get("sppRecords") || {};
            var sppChanged = false;
            Object.keys(spp).forEach(function(mk) {
                var monthRec = spp[mk];
                if (!monthRec || typeof monthRec !== "object") return;
                Object.keys(monthRec).forEach(function(sid) {
                    var rec = monthRec[sid];
                    var st = stMap[sid];
                    if (!rec || rec.paid || !st) return;
                    var newBase = window.tsDB.getStudentTarifFromBrosur(st);
                    var disc = Math.max(0, Math.min(newBase, Number(rec.discount) || 0));
                    var newNet = Math.max(0, newBase - disc);
                    if (Number(rec.baseAmount) !== newBase || Number(rec.amount) !== newNet) {
                        rec.baseAmount = newBase;
                        rec.discount = disc;
                        rec.amount = newNet;
                        sppChanged = true;
                    }
                });
            });
            if (sppChanged) this.set("sppRecords", spp);

            var sppK = this.get("sppKhususRecords") || {};
            var sppKChanged = false;
            Object.keys(sppK).forEach(function(sid) {
                var st = stMap[sid];
                var pkgMap = sppK[sid];
                if (!st || !pkgMap || typeof pkgMap !== "object") return;
                Object.keys(pkgMap).forEach(function(pkgKey) {
                    var rec = pkgMap[pkgKey];
                    if (!rec || rec.paid) return;
                    var newBase = window.tsDB.getStudentTarifFromBrosur(st);
                    var disc = Math.max(0, Math.min(newBase, Number(rec.discount) || 0));
                    var newNet = Math.max(0, newBase - disc);
                    if (Number(rec.baseAmount) !== newBase || Number(rec.amount) !== newNet) {
                        rec.baseAmount = newBase;
                        rec.discount = disc;
                        rec.amount = newNet;
                        sppKChanged = true;
                    }
                });
            });
            if (sppKChanged) this.set("sppKhususRecords", sppK);
        },

        formatShortClassType: function(jenisKelas) {
            var j = String(jenisKelas || "Reguler").trim().toLowerCase();
            if (j === "privat") return "Priv";
            if (j === "intensif") return "Int";
            return "Reg";
        },

        // Kecualikan English, Calistung, & Fokus TKA karena 1 sesi bisa lintas jenjang
        isGradeExemptProgram: function(slotOrProgramId) {
            var progId = typeof slotOrProgramId === "string"
                ? slotOrProgramId
                : (slotOrProgramId ? slotOrProgramId.programId : "");
            if (!progId) return true;
            if (["prog_calistung", "prog_english", "prog_tka_sd", "prog_tka_smp"].indexOf(progId) !== -1) return true;
            var progs = this.get("programs") || [];
            var p = progs.find(function(x) { return x.id === progId; });
            var pLow = String((p && p.nama) || progId).toLowerCase();
            return pLow.indexOf("calistung") !== -1 || pLow.indexOf("english") !== -1 || pLow.indexOf("tka") !== -1;
        },

        // Ambil jenjang kelas sesi secara otomatis dari data siswa aktif di dalamnya
        getSessionGradeLabel: function(slotOrId) {
            var slot = typeof slotOrId === "string"
                ? (this.get("schedules") || []).find(function(s) { return s.id === slotOrId; })
                : slotOrId;
            if (!slot || this.isGradeExemptProgram(slot)) return "";

            var students = this.getSessionStudents(slot);
            var seen = [];
            students.forEach(function(st) {
                var g = String((st && st.jenjang) || "").trim();
                if (g && seen.indexOf(g) === -1) seen.push(g);
            });
            if (seen.length === 0) return "";
            if (seen.length === 1) return seen[0];
            return seen.slice(0, 2).join(" / ") + (seen.length > 2 ? "+" : "");
        },

        getScheduleLabel: function(slot) {
            if (!slot) return "-";
            var pName = this.getProgramNameOnly(slot);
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
            var allStudents = this.get("students") || [];
            var filled = allStudents.length > 0
                ? this.getSessionStudents(slot).length
                : (Array.isArray(slot.studentIds) ? slot.studentIds.length : 0);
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
                    isSwapOverride: false,
                    overrideType: "",
                    overrideId: "",
                    overrideBadge: ""
                });
                result.push(Object.assign(item, window.tsDB.evaluateSessionCancelStatus(item)));
            });

            overrides.forEach(function(ov) {
                if (ov.newDate !== dateISO) return;
                var base = schMap[ov.scheduleId];
                if (!base) return;
                var isSwap = ov.overrideType
                    ? (ov.overrideType === "swap")
                    : (String(ov.id || "").indexOf("ovr_swp_") === 0 || /^tukar jadwal/i.test(String(ov.reason || "").trim()));
                var overrideType = isSwap ? "swap" : "reschedule";
                var movedDay = ov.origDate !== ov.newDate;
                var badgeText = isSwap
                    ? "🔄 Tukar Jadwal"
                    : (movedDay ? "🔄 Rencana Ulang" : "🔄 Rencana Ulang (Pengganti)");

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
                    isSwapOverride: isSwap,
                    overrideType: overrideType,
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
        },

        // Hitung progres pertemuan & paket 12x untuk siswa Bimbel Khusus
        // Syarat sah: Tutor Check-in di tanggal kelas + mengisi Presensi Mengajar (H/S/I/A semua dihitung)
        getKhususStudentProgress: function(studentId) {
            var PACKAGE_SIZE = 12;
            var REMINDER_AT = 11;
            var monthNames = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];

            var formatPeriodRange = function(startIso, endIso) {
                if (!startIso) return "Belum ada pertemuan";
                var p1 = String(startIso).split("T")[0].split("-");
                var p2 = String(endIso || startIso).split("T")[0].split("-");
                if (p1.length < 2 || p2.length < 2) return startIso;
                var y1 = p1[0], m1 = monthNames[parseInt(p1[1], 10) - 1] || p1[1];
                var y2 = p2[0], m2 = monthNames[parseInt(p2[1], 10) - 1] || p2[1];
                if (y1 === y2 && m1 === m2) return m1 + " " + y1;
                if (y1 === y2) return m1 + " – " + m2 + " " + y1;
                return m1 + " " + y1 + " – " + m2 + " " + y2;
            };

            var students = this.get("students") || [];
            var st = students.find(function(x) { return x.id === studentId; });
            if (!st) return null;

            var checkins = this.get("adminCheckins") || [];
            var cancels = this.get("cancelledSessions") || [];
            var schedules = this.get("schedules") || [];
            var schMap = {};
            schedules.forEach(function(sc) { schMap[sc.id] = sc; });

            var attSessions = this.get("attendanceSessions") || [];
            var validMeetings = [];

            attSessions.forEach(function(sess) {
                if (!sess || !sess.date || !sess.records) return;
                var statusCode = sess.records[studentId];
                // Semua status absensi (H, S, I, A) tetap dihitung selama kelas berjalan
                if (!statusCode || ["H", "S", "I", "A"].indexOf(statusCode) === -1) return;

                // Abaikan jika sesi dibatalkan manual
                var isManualCancel = cancels.some(function(c) {
                    return c.scheduleId === sess.slotId && c.date === sess.date;
                });
                if (isManualCancel) return;

                // Wajib ada tutor yang Check-in pada tanggal sesi tersebut
                var slotRef = schMap[sess.slotId];
                var candidateTutors = [];
                if (sess.tutorUsername) candidateTutors.push(sess.tutorUsername);
                if (slotRef && Array.isArray(slotRef.tutorUsernames)) {
                    slotRef.tutorUsernames.forEach(function(u) {
                        if (candidateTutors.indexOf(u) === -1) candidateTutors.push(u);
                    });
                }
                var tutorCheckedIn = candidateTutors.some(function(u) {
                    return checkins.some(function(c) {
                        return c.date === sess.date && c.username === u && Boolean(c.checkIn);
                    });
                });
                if (!tutorCheckedIn) return;

                validMeetings.push({
                    sessionId: sess.id,
                    date: sess.date,
                    jamMulai: sess.jamMulai || "00:00",
                    status: statusCode,
                    className: sess.className || "-",
                    ruangan: sess.ruangan || "-",
                    tutorName: sess.tutorName || sess.tutorUsername || "-",
                    mapel: sess.mapel || "",
                    judulMateri: sess.judulMateri || ""
                });
            });

            validMeetings.sort(function(a, b) {
                var cmp = String(a.date).localeCompare(String(b.date));
                return cmp !== 0 ? cmp : String(a.jamMulai).localeCompare(String(b.jamMulai));
            });

            var sppKhususAll = this.get("sppKhususRecords") || {};
            var stRecs = sppKhususAll[studentId] || {};

            var totalValid = validMeetings.length;
            var basePkgCount = Math.max(1, Math.ceil(totalValid / PACKAGE_SIZE));

            // Sertakan paket tambahan jika sudah ada catatan bayar paket lebih tinggi
            Object.keys(stRecs).forEach(function(k) {
                var m = k.match(/^pkg_(\d+)$/);
                if (m) {
                    var n = parseInt(m[1], 10);
                    if (n > basePkgCount) basePkgCount = n;
                }
            });

            // Jika paket terakhir sudah >= 11 pertemuan dan sudah lunas di awal, siapkan baris paket berikutnya
            var lastBaseRec = stRecs["pkg_" + basePkgCount];
            var lastBaseSliceLen = Math.max(0, totalValid - ((basePkgCount - 1) * PACKAGE_SIZE));
            if (lastBaseSliceLen >= REMINDER_AT && lastBaseRec && lastBaseRec.paid) {
                basePkgCount += 1;
            }

            var packages = [];
            for (var p = 1; p <= basePkgCount; p++) {
                var slice = validMeetings.slice((p - 1) * PACKAGE_SIZE, p * PACKAGE_SIZE);
                var pkgKey = "pkg_" + p;
                var rec = stRecs[pkgKey] || null;
                var firstD = slice.length > 0 ? slice[0].date : (p === 1 ? (st.tglMasuk || "") : "");
                var lastD = slice.length > 0 ? slice[slice.length - 1].date : firstD;
                var customPeriod = rec && rec.periodLabel ? rec.periodLabel : "";
                var autoPeriod = slice.length > 0 ? formatPeriodRange(firstD, lastD) : (p === 1 && st.tglMasuk ? ("Mulai " + formatPeriodRange(st.tglMasuk, st.tglMasuk)) : "Paket Berikutnya");

                packages.push({
                    pkgNum: p,
                    pkgKey: pkgKey,
                    count: slice.length,
                    target: PACKAGE_SIZE,
                    firstDate: firstD,
                    lastDate: lastD,
                    periodLabel: customPeriod || autoPeriod,
                    meetings: slice,
                    record: rec,
                    isPaid: Boolean(rec && rec.paid)
                });
            }

            // Paket berjalan (paket terakhir yang memiliki pertemuan, atau Paket 1 jika baru masuk)
            var activePkg = packages[0];
            for (var i = packages.length - 1; i >= 0; i--) {
                if (packages[i].count > 0) {
                    activePkg = packages[i];
                    break;
                }
            }

            // Tentukan apakah notifikasi pengingat SPP (11x pertemuan) harus menyala
            var needReminder = false;
            var reminderPkg = null;
            var isRenewalReminder = false;

            // Cek 1: Adakah paket dengan >= 11 pertemuan yang belum lunas?
            for (var j = 0; j < packages.length; j++) {
                if (packages[j].count >= REMINDER_AT && !packages[j].isPaid) {
                    needReminder = true;
                    reminderPkg = packages[j];
                    isRenewalReminder = false;
                    break;
                }
            }

            // Cek 2: Jika paket berjalan sudah >= 11 pertemuan dan sudah lunas di awal, cek paket berikutnya
            if (!needReminder && activePkg && activePkg.count >= REMINDER_AT && activePkg.isPaid) {
                var nextPkg = packages.find(function(x) { return x.pkgNum === activePkg.pkgNum + 1; });
                if (nextPkg && !nextPkg.isPaid) {
                    needReminder = true;
                    reminderPkg = nextPkg;
                    isRenewalReminder = true;
                }
            }

            return {
                student: st,
                totalMeetings: totalValid,
                packageSize: PACKAGE_SIZE,
                activePkg: activePkg,
                packages: packages,
                needReminder: needReminder,
                reminderPkg: reminderPkg,
                isRenewalReminder: isRenewalReminder
            };
        },

        runMigration: function() {
            var db = loadAll();
            if (migrateIfNeeded(db)) {
                saveAll();
                return true;
            }
            return false;
        },

        // Pindahkan seluruh relasi data saat username login diubah agar tidak ada riwayat terputus
        renameUsername: function(oldUsername, newUsernameRaw) {
            var oldU = String(oldUsername || "").trim().toLowerCase();
            var newU = String(newUsernameRaw || "").trim().toLowerCase().replace(/[^a-z0-9_]/g, "");
            if (!oldU || !newU) return { ok: false, message: "Username baru tidak boleh kosong (gunakan huruf/angka/garis bawah)." };
            if (oldU === newU) return { ok: true, changed: false, username: oldU };

            var users = this.get("users") || {};
            if (!users[oldU]) return { ok: false, message: "Akun asal tidak ditemukan." };
            if (users[newU]) return { ok: false, message: "Username '" + newU + "' sudah dipakai akun lain." };

            // 1. Pindah key di users
            users[newU] = Object.assign({}, users[oldU], { username: newU });
            delete users[oldU];
            this.set("users", users);

            // 2. Update tutors
            var tutors = this.get("tutors") || [];
            var tutChanged = false;
            tutors.forEach(function(t) {
                if (t && t.username === oldU) { t.username = newU; tutChanged = true; }
            });
            if (tutChanged) this.set("tutors", tutors);

            // 3. Update schedules, scheduleOverrides, scheduleSwaps
            var replaceInArr = function(arr) {
                if (!Array.isArray(arr)) return false;
                var hit = false;
                for (var i = 0; i < arr.length; i++) {
                    if (arr[i] === oldU) { arr[i] = newU; hit = true; }
                }
                return hit;
            };

            var schedules = this.get("schedules") || [];
            if (schedules.some(function(s) { return replaceInArr(s.tutorUsernames); })) {
                this.set("schedules", schedules);
            }

            var overrides = this.get("scheduleOverrides") || [];
            var ovHit = false;
            overrides.forEach(function(o) {
                if (replaceInArr(o.origTutorUsernames)) ovHit = true;
                if (replaceInArr(o.newTutorUsernames)) ovHit = true;
            });
            if (ovHit) this.set("scheduleOverrides", overrides);

            var swaps = this.get("scheduleSwaps") || [];
            var swHit = false;
            swaps.forEach(function(sw) {
                if (sw.fromUsername === oldU) { sw.fromUsername = newU; swHit = true; }
                if (sw.toUsername === oldU) { sw.toUsername = newU; swHit = true; }
            });
            if (swHit) this.set("scheduleSwaps", swaps);

            // 4. Update presensi, jurnal, check-in, rapor, evaluasi, galeri
            var updateField = function(colKey, fieldName) {
                var list = window.tsDB.get(colKey);
                if (!Array.isArray(list)) return;
                var hit = false;
                list.forEach(function(item) {
                    if (item && item[fieldName] === oldU) { item[fieldName] = newU; hit = true; }
                });
                if (hit) window.tsDB.set(colKey, list);
            };
            updateField("attendanceSessions", "tutorUsername");
            updateField("tutorAttendance", "tutorUsername");
            updateField("journals", "tutorUsername");
            updateField("adminCheckins", "username");
            updateField("evaluations", "targetUsername");
            updateField("gallery", "uploadedByUsername");
            updateField("raporList", "tutorUsername");

            // 5. Pindah key object langsung (personalTodos, tutorStudentNotes, moodLogs)
            ["personalTodos", "tutorStudentNotes", "moodLogs"].forEach(function(objKey) {
                var obj = window.tsDB.get(objKey);
                if (obj && obj[oldU] !== undefined) {
                    obj[newU] = obj[oldU];
                    delete obj[oldU];
                    window.tsDB.set(objKey, obj);
                }
            });

            // 6. Pindah key compound "prefix__username" (adminDailyLogs, staffCalendarLogs, honorPayouts, honorBonuses)
            ["adminDailyLogs", "staffCalendarLogs", "honorPayouts", "honorBonuses"].forEach(function(objKey) {
                var obj = window.tsDB.get(objKey);
                if (!obj || typeof obj !== "object") return;
                var hit = false;
                Object.keys(obj).forEach(function(k) {
                    if (k.slice(-("__".length + oldU.length)) === "__" + oldU) {
                        var newKey = k.slice(0, -oldU.length) + newU;
                        obj[newKey] = obj[k];
                        if (obj[newKey] && obj[newKey].username === oldU) obj[newKey].username = newU;
                        delete obj[k];
                        hit = true;
                    }
                });
                if (hit) window.tsDB.set(objKey, obj);
            });

            // 7. Update sesi login jika user yang sedang aktif mengganti username-nya sendiri
            try {
                ["sessionStorage", "localStorage"].forEach(function(stName) {
                    var raw = window[stName].getItem("trika_sentia_session_user");
                    if (!raw) return;
                    var parsed = JSON.parse(raw);
                    if (parsed && parsed.username === oldU) {
                        parsed.username = newU;
                        window[stName].setItem("trika_sentia_session_user", JSON.stringify(parsed));
                    }
                });
            } catch (e) {}

            this.logAudit("Ubah Username Login", "Username '" + oldU + "' diubah menjadi '" + newU + "'.");
            return { ok: true, changed: true, username: newU };
        }
    };
})();