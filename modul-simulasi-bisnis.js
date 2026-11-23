/* =========================================================================
   TRIKA SENTIA — MODUL SIMULASI BISNIS & PROYEKSI LABA RUGI (KHUSUS MANAGER)
   Fitur:
   1. Kalkulator Multi-Ruangan (Vivara, Floria, Semaya, Akara + ekspansi):
      Jumlah anak, kapasitas, harga SPP, durasi (menit), sesi/bln, honor tutor
   2. Gaji Karyawan Tetap, Pengeluaran Rutin, Pengeluaran Tertentu/Lainnya,
      Biaya Variabel per Siswa, & Pemasukan Tambahan
   3. Proyeksi Laba Rugi (Bulanan & Tahunan), Break-Even Point (BEP),
      Analisis Per Ruangan, Rasio Beban SDM, Unit Economics,
      Sensitivitas 3 Skenario (70% / 100% / 120%), Diagnosis Otomatis,
      Simpan/Muat Skenario, & Export PDF Proyeksi
   ========================================================================= */

(function() {
    var _state = null;
    var _hostEl = null;

    function cloneObj(obj) {
        return JSON.parse(JSON.stringify(obj));
    }

    function getRoomList() {
        var cfg = window.tsDB.get("config") || {};
        var base = (Array.isArray(cfg.rooms) && cfg.rooms.length > 0) ? cfg.rooms.slice() : ["Vivara", "Floria", "Semaya", "Akara"];
        if (base.indexOf("Ruang Baru (Simulasi)") === -1) base.push("Ruang Baru (Simulasi)");
        return base;
    }

    function buildDefaultPresetState() {
        return {
            scenarioName: "Proyeksi Target Operasional",
            roomHoursAvailablePerMonth: 208,
            varCostPerStudent: 10000,
            otherIncomeMonthly: 150000,
            slots: [
                { id: "sl_1", room: "Vivara", label: "Calistung Reguler (Gel. 1)", students: 8, maxCap: 10, price: 150000, durationMin: 60, sessionsPerMonth: 12, tutorRate: 35000 },
                { id: "sl_2", room: "Vivara", label: "Calistung Reguler (Gel. 2)", students: 8, maxCap: 10, price: 150000, durationMin: 60, sessionsPerMonth: 12, tutorRate: 35000 },
                { id: "sl_3", room: "Floria", label: "Bimbel SD Reguler (Gel. 1)", students: 9, maxCap: 10, price: 180000, durationMin: 90, sessionsPerMonth: 12, tutorRate: 35000 },
                { id: "sl_4", room: "Floria", label: "Bimbel SD Reguler (Gel. 2)", students: 8, maxCap: 10, price: 180000, durationMin: 90, sessionsPerMonth: 12, tutorRate: 35000 },
                { id: "sl_5", room: "Semaya", label: "MIPA SMP Reguler", students: 8, maxCap: 10, price: 200000, durationMin: 90, sessionsPerMonth: 12, tutorRate: 40000 },
                { id: "sl_6", room: "Akara",  label: "English Reguler", students: 7, maxCap: 10, price: 180000, durationMin: 90, sessionsPerMonth: 8,  tutorRate: 40000 }
            ],
            fixedStaff: [
                { id: "fs_1", name: "Admin (Miss Alifa)", salary: 2000000, bonus: 0 },
                { id: "fs_2", name: "Full Timer (Miss Nadia)", salary: 2500000, bonus: 0 }
            ],
            fixedExpenses: [
                { id: "fe_1", name: "Listrik, Air & Wi-Fi Trika", amount: 350000 },
                { id: "fe_2", name: "Sewa / Perawatan Tempat", amount: 1000000 }
            ],
            otherExpenses: [
                { id: "oe_1", name: "ATK, Spidol & Cetak Modul", amount: 150000, freq: "monthly" },
                { id: "oe_2", name: "Promosi / Iklan Media Sosial", amount: 200000, freq: "monthly" },
                { id: "oe_3", name: "Servis AC & Pemeliharaan (Per Tahun)", amount: 1200000, freq: "yearly" }
            ]
        };
    }

    function buildStateFromActualData() {
        var progs = window.tsDB.get("programs") || [];
        var progsMap = {};
        progs.forEach(function(p) { progsMap[p.id] = p; });
        var schedules = window.tsDB.get("schedules") || [];
        var users = window.tsDB.get("users") || {};
        var expenses = window.tsDB.get("expenses") || [];
        var otherIncs = window.tsDB.get("otherIncomes") || [];
        var curMonth = window.tsApp.getMonthKey();

        // Kelompokkan jadwal berdasarkan Ruangan + Program + Jenis Kelas agar tidak dobel hitung SPP per siswa
        var groupMap = {};
        schedules.forEach(function(sch) {
            var gKey = (sch.ruangan || "Vivara") + "__" + sch.programId + "__" + (sch.jenisKelas || "Reguler");
            var prog = progsMap[sch.programId];
            if (!groupMap[gKey]) {
                var tuts = window.tsDB.getSlotTutors(sch);
                var firstTut = tuts[0] || "";
                var uFirst = users[firstTut];
                var isFixed = uFirst && (uFirst.role === "admin" || uFirst.role === "fulltimer" || uFirst.role === "manager");
                var rate = isFixed ? 0 : window.tsDB.getStaffHonorRate(firstTut, sch.jenisKelas || "Reguler");
                var sppPrice = prog ? (Number(prog.biayaPromo || prog.biayaPerBulan) || 150000) : 150000;

                groupMap[gKey] = {
                    room: sch.ruangan || "Vivara",
                    label: (prog ? prog.nama : "Program") + " (" + (sch.jenisKelas || "Reguler") + ")",
                    studentSet: {},
                    maxCap: Number(sch.maxSiswa) || 10,
                    price: sppPrice,
                    durationMin: Number(sch.durasiMenit) || 60,
                    weeklySlots: 0,
                    tutorRate: rate
                };
            }
            groupMap[gKey].weeklySlots += 1;
            (sch.studentIds || []).forEach(function(sid) { groupMap[gKey].studentSet[sid] = true; });
            if ((Number(sch.maxSiswa) || 0) > groupMap[gKey].maxCap) groupMap[gKey].maxCap = Number(sch.maxSiswa);
        });

        var slots = Object.keys(groupMap).map(function(k, idx) {
            var g = groupMap[k];
            return {
                id: "act_sl_" + idx,
                room: g.room,
                label: g.label,
                students: Object.keys(g.studentSet).length,
                maxCap: g.maxCap,
                price: g.price,
                durationMin: g.durationMin,
                sessionsPerMonth: g.weeklySlots * 4,
                tutorRate: g.tutorRate
            };
        });

        if (slots.length === 0) slots = buildDefaultPresetState().slots;

        var fixedStaff = [];
        Object.keys(users).forEach(function(k, idx) {
            var u = users[k];
            if (u.active === false) return;
            if (u.role === "admin" || u.role === "fulltimer") {
                fixedStaff.push({
                    id: "act_fs_" + idx,
                    name: u.nama + " (" + (u.role === "admin" ? "Admin" : "Full Timer") + ")",
                    salary: window.tsDB.getStaffMonthlySalary(u.username),
                    bonus: 0
                });
            }
        });

        var fixedExpenses = [];
        var otherExpenses = [];
        expenses.forEach(function(ex, idx) {
            var mk = ex.monthKey || String(ex.date || "").slice(0, 7);
            if (mk !== curMonth) return;
            if (ex.kategori === "Honor Tutor" || ex.kategori === "Gaji Staf") return;
            if (ex.kategori === "Listrik & Wi-Fi" || ex.kategori === "Sewa & Perawatan") {
                fixedExpenses.push({ id: "act_fe_" + idx, name: ex.keterangan || ex.kategori, amount: Number(ex.amount) || 0 });
            } else {
                otherExpenses.push({ id: "act_oe_" + idx, name: ex.keterangan || ex.kategori, amount: Number(ex.amount) || 0, freq: "monthly" });
            }
        });
        if (fixedExpenses.length === 0) fixedExpenses = [{ id: "act_fe_0", name: "Listrik, Air & Wi-Fi Trika", amount: 350000 }];
        if (otherExpenses.length === 0) otherExpenses = [{ id: "act_oe_0", name: "ATK & Cetak Modul", amount: 85000, freq: "monthly" }];

        var otherIncSum = 0;
        otherIncs.forEach(function(inc) {
            var mk = inc.monthKey || String(inc.date || "").slice(0, 7);
            if (mk === curMonth) otherIncSum += (Number(inc.amount) || 0);
        });

        return {
            scenarioName: "Data Aktual Bimbel (" + curMonth + ")",
            roomHoursAvailablePerMonth: 208,
            varCostPerStudent: 10000,
            otherIncomeMonthly: otherIncSum,
            slots: slots,
            fixedStaff: fixedStaff,
            fixedExpenses: fixedExpenses,
            otherExpenses: otherExpenses
        };
    }

    function ensureStateLoaded() {
        if (_state) return _state;
        var saved = window.tsDB.get("lastSimulationState");
        if (saved && Array.isArray(saved.slots)) {
            _state = cloneObj(saved);
        } else {
            _state = buildDefaultPresetState();
        }
        return _state;
    }

    function persistDraftState() {
        if (_state) window.tsDB.set("lastSimulationState", cloneObj(_state));
    }

    // =====================================================================
    // MESIN KALKULASI PROYEKSI LABA RUGI, BEP, RUANGAN, & SENSITIVITAS
    // =====================================================================
    function computeSimulation(st) {
        var varPerStd = Math.max(0, Number(st.varCostPerStudent) || 0);
        var otherInc = Math.max(0, Number(st.otherIncomeMonthly) || 0);
        var roomAvailHrs = Math.max(1, Number(st.roomHoursAvailablePerMonth) || 208);

        var totalStudents = 0, totalCapacity = 0, totalSppRevenue = 0;
        var totalTutorHonor = 0, totalSessionsMonth = 0, totalRoomHoursUsed = 0;
        var roomAgg = {};
        var lossMakingSlots = [];

        var slotResults = (st.slots || []).map(function(s) {
            var students = Math.max(0, Number(s.students) || 0);
            var maxCap = Math.max(1, Number(s.maxCap) || 10);
            var price = Math.max(0, Number(s.price) || 0);
            var durMin = Math.max(15, Number(s.durationMin) || 60);
            var sesiBln = Math.max(0, Number(s.sessionsPerMonth) || 0);
            var tutorRate = Math.max(0, Number(s.tutorRate) || 0);

            var revenue = students * price;
            var honor = sesiBln * tutorRate;
            var varCost = students * varPerStd;
            var directCost = honor + varCost;
            var contribution = revenue - directCost;
            var hoursMonth = (durMin * sesiBln) / 60;
            var occupancyPct = Math.min(200, (students / maxCap) * 100);
            var minStudentsCoverTutor = (price - varPerStd) > 0 ? Math.ceil(honor / (price - varPerStd)) : 0;

            totalStudents += students;
            totalCapacity += maxCap;
            totalSppRevenue += revenue;
            totalTutorHonor += honor;
            totalSessionsMonth += sesiBln;
            totalRoomHoursUsed += hoursMonth;

            var rmKey = s.room || "Vivara";
            if (!roomAgg[rmKey]) {
                roomAgg[rmKey] = { room: rmKey, groups: 0, students: 0, capacity: 0, sessions: 0, hours: 0, revenue: 0, directCost: 0, contribution: 0 };
            }
            roomAgg[rmKey].groups += 1;
            roomAgg[rmKey].students += students;
            roomAgg[rmKey].capacity += maxCap;
            roomAgg[rmKey].sessions += sesiBln;
            roomAgg[rmKey].hours += hoursMonth;
            roomAgg[rmKey].revenue += revenue;
            roomAgg[rmKey].directCost += directCost;
            roomAgg[rmKey].contribution += contribution;

            if (contribution < 0) {
                lossMakingSlots.push({
                    label: s.label || "Sesi",
                    room: rmKey,
                    students: students,
                    minCover: minStudentsCoverTutor,
                    deficit: Math.abs(contribution)
                });
            }

            return {
                id: s.id,
                room: rmKey,
                label: s.label || "-",
                students: students,
                maxCap: maxCap,
                price: price,
                durationMin: durMin,
                sessionsPerMonth: sesiBln,
                tutorRate: tutorRate,
                revenue: revenue,
                honor: honor,
                varCost: varCost,
                contribution: contribution,
                marginPct: revenue > 0 ? (contribution / revenue) * 100 : 0,
                hoursMonth: hoursMonth,
                occupancyPct: occupancyPct,
                minStudentsCoverTutor: minStudentsCoverTutor
            };
        });

        var totalFixedStaff = 0;
        (st.fixedStaff || []).forEach(function(f) {
            totalFixedStaff += Math.max(0, Number(f.salary) || 0) + Math.max(0, Number(f.bonus) || 0);
        });

        var totalFixedOpex = 0;
        (st.fixedExpenses || []).forEach(function(e) {
            totalFixedOpex += Math.max(0, Number(e.amount) || 0);
        });

        var totalOtherExpensesMonthly = 0;
        (st.otherExpenses || []).forEach(function(e) {
            var amt = Math.max(0, Number(e.amount) || 0);
            totalOtherExpensesMonthly += (e.freq === "yearly") ? (amt / 12) : amt;
        });

        var totalVarCost = totalStudents * varPerStd;
        var totalRevenue = totalSppRevenue + otherInc;
        var totalDirectCost = totalTutorHonor + totalVarCost;
        var grossProfit = totalRevenue - totalDirectCost;
        var grossMarginPct = totalRevenue > 0 ? (grossProfit / totalRevenue) * 100 : 0;

        var totalOverhead = totalFixedStaff + totalFixedOpex + totalOtherExpensesMonthly;
        var totalExpenses = totalDirectCost + totalOverhead;
        var netProfit = totalRevenue - totalExpenses;
        var netMarginPct = totalRevenue > 0 ? (netProfit / totalRevenue) * 100 : 0;

        // Unit Economics & BEP (Honor tutor dianggap semi-tetap mengikuti kelas berjalan)
        var avgSpp = totalStudents > 0 ? (totalSppRevenue / totalStudents) : 0;
        var cmPerStudent = avgSpp - varPerStd;
        var fixedNeedToCover = Math.max(0, totalOverhead + totalTutorHonor - otherInc);
        var bepStudents = cmPerStudent > 0 ? Math.ceil(fixedNeedToCover / cmPerStudent) : 0;
        var bepRevenue = cmPerStudent > 0 ? (fixedNeedToCover / cmPerStudent) * avgSpp + otherInc : totalExpenses;
        var marginOfSafetyPct = totalRevenue > 0 ? ((totalRevenue - bepRevenue) / totalRevenue) * 100 : 0;

        var sdmCost = totalFixedStaff + totalTutorHonor;
        var sdmRatioPct = totalRevenue > 0 ? (sdmCost / totalRevenue) * 100 : 0;
        var avgOccupancyPct = totalCapacity > 0 ? (totalStudents / totalCapacity) * 100 : 0;
        var costPerStudent = totalStudents > 0 ? (totalExpenses / totalStudents) : 0;
        var profitPerStudent = totalStudents > 0 ? (netProfit / totalStudents) : 0;

        // Ringkasan Per Ruangan (pastikan 4 ruangan utama selalu tampil meski 0 sesi)
        var baseRooms = getRoomList().filter(function(r) { return r !== "Ruang Baru (Simulasi)"; });
        Object.keys(roomAgg).forEach(function(rk) { if (baseRooms.indexOf(rk) === -1) baseRooms.push(rk); });
        var roomBreakdown = baseRooms.map(function(rm) {
            var r = roomAgg[rm] || { room: rm, groups: 0, students: 0, capacity: 0, sessions: 0, hours: 0, revenue: 0, directCost: 0, contribution: 0 };
            return Object.assign({}, r, {
                occupancyPct: r.capacity > 0 ? (r.students / r.capacity) * 100 : 0,
                hourUtilPct: Math.min(100, (r.hours / roomAvailHrs) * 100),
                revPerHour: r.hours > 0 ? (r.revenue / r.hours) : 0,
                contribPerHour: r.hours > 0 ? (r.contribution / r.hours) : 0
            });
        });

        // Analisis Sensitivitas 3 Skenario (Pesimis 70%, Realistis 100%, Optimis 120% Siswa — dibatasi kapasitas 100% jika mau atau skala langsung)
        function calcScenario(label, factor) {
            var scStudents = Math.round(totalStudents * factor);
            var scSpp = Math.round(totalSppRevenue * factor);
            var scRev = scSpp + otherInc;
            var scVar = scStudents * varPerStd;
            var scExp = totalTutorHonor + scVar + totalOverhead;
            var scNet = scRev - scExp;
            return {
                label: label,
                factorPct: Math.round(factor * 100),
                students: scStudents,
                revenue: scRev,
                expenses: scExp,
                netProfit: scNet,
                netMarginPct: scRev > 0 ? (scNet / scRev) * 100 : 0
            };
        }
        var sensitivity = [
            calcScenario("Pesimis (-30% Siswa)", 0.7),
            calcScenario("Realistis (Simulasi Ini)", 1.0),
            calcScenario("Optimis (+20% Siswa)", 1.2)
        ];

        // Diagnosis & Saran Otomatis Berbasis Angka
        var insights = [];
        var rp = window.tsApp.formatRupiah;
        if (netProfit < 0) {
            var gapStd = Math.max(1, bepStudents - totalStudents);
            insights.push({
                level: "danger",
                title: "Proyeksi Masih Rugi " + rp(Math.abs(netProfit)) + " / bulan",
                text: "Untuk mencapai titik impas (BEP), dibutuhkan tambahan minimal " + gapStd + " siswa (total " + bepStudents + " siswa) dengan rata-rata SPP " + rp(Math.round(avgSpp)) + ", atau efisiensi biaya tetap/penyesuaian tarif."
            });
        } else {
            var reserveFund = Math.round(netProfit * 0.15);
            insights.push({
                level: "success",
                title: "Proyeksi Sehat: Untung Bersih " + rp(netProfit) + " / bulan (" + netMarginPct.toFixed(1) + "%)",
                text: "Proyeksi laba tahunan mencapai " + rp(netProfit * 12) + ". Disarankan menyisihkan 15% (" + rp(reserveFund) + "/bulan) sebagai dana cadangan operasional."
            });
        }

        if (sdmRatioPct > 60) {
            insights.push({
                level: "warning",
                title: "Rasio Beban SDM Tinggi (" + sdmRatioPct.toFixed(1) + "% dari Omzet)",
                text: "Total gaji tetap dan honor tutor mencapai " + rp(sdmCost) + ". Pertimbangkan menugaskan Full Timer/Admin pada sebagian sesi agar biaya honor tutor per sesi turun, atau naikkan okupansi kelas."
            });
        }

        if (lossMakingSlots.length > 0) {
            var firstLoss = lossMakingSlots[0];
            insights.push({
                level: "danger",
                title: lossMakingSlots.length + " Sesi Merugi (Omzet di bawah Honor Tutor)",
                text: "Contoh: \"" + firstLoss.label + "\" di " + firstLoss.room + " defisit " + rp(firstLoss.deficit) + "/bln. Minimal butuh " + firstLoss.minCover + " siswa agar sesi ini menutup biaya tutornya sendiri (saat ini " + firstLoss.students + " siswa)."
            });
        }

        var idleRooms = roomBreakdown.filter(function(r) { return r.groups === 0 || r.occupancyPct < 50; });
        if (idleRooms.length > 0) {
            insights.push({
                level: "info",
                title: "Peluang Ekspansi di " + idleRooms.length + " Ruangan",
                text: "Ruangan " + idleRooms.map(function(r) { return r.room + " (" + r.occupancyPct.toFixed(0) + "%)"; }).join(", ") + " masih punya ruang kosong besar. Menambah 1 gelombang sesi sore di ruangan ini menaikkan omzet tanpa menambah biaya sewa tempat."
            });
        }

        return {
            slotResults: slotResults,
            roomBreakdown: roomBreakdown,
            totalStudents: totalStudents,
            totalCapacity: totalCapacity,
            avgOccupancyPct: avgOccupancyPct,
            totalSessionsMonth: totalSessionsMonth,
            totalRoomHoursUsed: totalRoomHoursUsed,
            totalSppRevenue: totalSppRevenue,
            otherIncomeMonthly: otherInc,
            totalRevenue: totalRevenue,
            totalTutorHonor: totalTutorHonor,
            totalVarCost: totalVarCost,
            totalDirectCost: totalDirectCost,
            grossProfit: grossProfit,
            grossMarginPct: grossMarginPct,
            totalFixedStaff: totalFixedStaff,
            totalFixedOpex: totalFixedOpex,
            totalOtherExpensesMonthly: totalOtherExpensesMonthly,
            totalOverhead: totalOverhead,
            totalExpenses: totalExpenses,
            netProfit: netProfit,
            netMarginPct: netMarginPct,
            avgSpp: avgSpp,
            costPerStudent: costPerStudent,
            profitPerStudent: profitPerStudent,
            bepStudents: bepStudents,
            bepRevenue: bepRevenue,
            marginOfSafetyPct: marginOfSafetyPct,
            sdmCost: sdmCost,
            sdmRatioPct: sdmRatioPct,
            sensitivity: sensitivity,
            insights: insights
        };
    }

    function buildResultsHtml(res) {
        var esc = window.tsApp.escapeHtml;
        var rp = window.tsApp.formatRupiah;
        var isProfit = res.netProfit >= 0;

        // 1. Kartu KPI Utama
        var kpiHtml =
            '<div class="portal-kpi-grid">' +
                '<div class="portal-kpi-card teal">' +
                    '<div class="portal-kpi-label">Proyeksi Pendapatan / Bln</div>' +
                    '<div class="portal-kpi-value">' + rp(Math.round(res.totalRevenue)) + '</div>' +
                    '<div class="portal-kpi-sub">' + res.totalStudents + '/' + res.totalCapacity + ' kursi (' + res.avgOccupancyPct.toFixed(1) + '%) • Thn: ' + rp(Math.round(res.totalRevenue * 12)) + '</div>' +
                '</div>' +
                '<div class="portal-kpi-card coral">' +
                    '<div class="portal-kpi-label">Total Biaya Operasional / Bln</div>' +
                    '<div class="portal-kpi-value">' + rp(Math.round(res.totalExpenses)) + '</div>' +
                    '<div class="portal-kpi-sub">SDM: ' + rp(Math.round(res.sdmCost)) + ' (' + res.sdmRatioPct.toFixed(1) + '% omzet)</div>' +
                '</div>' +
                '<div class="portal-kpi-card ' + (isProfit ? 'brown' : 'coral') + '">' +
                    '<div class="portal-kpi-label">Proyeksi ' + (isProfit ? 'Laba Bersih' : 'Rugi Bersih') + ' / Bln</div>' +
                    '<div class="portal-kpi-value" style="color:' + (isProfit ? '#116D54' : '#B83227') + ';">' + (isProfit ? '+' : '-') + rp(Math.abs(Math.round(res.netProfit))) + '</div>' +
                    '<div class="portal-kpi-sub">Net Margin: <b>' + res.netMarginPct.toFixed(1) + '%</b> • Thn: ' + (isProfit ? '+' : '-') + rp(Math.abs(Math.round(res.netProfit * 12))) + '</div>' +
                '</div>' +
                '<div class="portal-kpi-card blue">' +
                    '<div class="portal-kpi-label">Break-Even Point (Titik Impas)</div>' +
                    '<div class="portal-kpi-value">' + res.bepStudents + ' Siswa</div>' +
                    '<div class="portal-kpi-sub">Min Omzet: ' + rp(Math.round(res.bepRevenue)) + ' • Margin Aman: ' + res.marginOfSafetyPct.toFixed(1) + '%</div>' +
                '</div>' +
            '</div>';

        // 2. Laporan Proyeksi Laba Rugi (P&L) & Unit Economics
        var pnlHtml =
            '<div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(320px, 1fr)); gap:16px; margin-bottom:18px;">' +
                '<div class="ts-card">' +
                    '<h3 style="margin:0 0 10px; font-size:16px;">📑 Proyeksi Laba Rugi (P&amp;L) Bulanan &amp; Tahunan</h3>' +
                    '<div class="ts-table-wrap"><table class="ts-table" style="font-size:12.5px;">' +
                        '<thead><tr><th>Pos Keuangan</th><th style="text-align:right;">Per Bulan</th><th style="text-align:right;">Per Tahun (12 Bln)</th></tr></thead>' +
                        '<tbody>' +
                            '<tr><td><b>Pendapatan SPP Siswa</b></td><td style="text-align:right; color:#116D54; font-weight:700;">' + rp(Math.round(res.totalSppRevenue)) + '</td><td style="text-align:right;">' + rp(Math.round(res.totalSppRevenue * 12)) + '</td></tr>' +
                            '<tr><td>Pemasukan Lain-lain</td><td style="text-align:right;">' + rp(Math.round(res.otherIncomeMonthly)) + '</td><td style="text-align:right;">' + rp(Math.round(res.otherIncomeMonthly * 12)) + '</td></tr>' +
                            '<tr style="background:var(--ts-teal-soft); font-weight:800;"><td>Total Pendapatan</td><td style="text-align:right; color:#116D54;">' + rp(Math.round(res.totalRevenue)) + '</td><td style="text-align:right;">' + rp(Math.round(res.totalRevenue * 12)) + '</td></tr>' +
                            '<tr><td>(-) Honor Tutor (' + res.totalSessionsMonth + ' sesi/bln)</td><td style="text-align:right; color:#B83227;">-' + rp(Math.round(res.totalTutorHonor)) + '</td><td style="text-align:right;">-' + rp(Math.round(res.totalTutorHonor * 12)) + '</td></tr>' +
                            '<tr><td>(-) Biaya Variabel Siswa (' + res.totalStudents + ' anak)</td><td style="text-align:right; color:#B83227;">-' + rp(Math.round(res.totalVarCost)) + '</td><td style="text-align:right;">-' + rp(Math.round(res.totalVarCost * 12)) + '</td></tr>' +
                            '<tr style="background:var(--ts-cream); font-weight:800;"><td>Laba Kotor (Gross Margin ' + res.grossMarginPct.toFixed(1) + '%)</td><td style="text-align:right;">' + rp(Math.round(res.grossProfit)) + '</td><td style="text-align:right;">' + rp(Math.round(res.grossProfit * 12)) + '</td></tr>' +
                            '<tr><td>(-) Gaji Karyawan Tetap &amp; Bonus</td><td style="text-align:right; color:#B83227;">-' + rp(Math.round(res.totalFixedStaff)) + '</td><td style="text-align:right;">-' + rp(Math.round(res.totalFixedStaff * 12)) + '</td></tr>' +
                            '<tr><td>(-) Pengeluaran Tetap / Rutin</td><td style="text-align:right; color:#B83227;">-' + rp(Math.round(res.totalFixedOpex)) + '</td><td style="text-align:right;">-' + rp(Math.round(res.totalFixedOpex * 12)) + '</td></tr>' +
                            '<tr><td>(-) Pengeluaran Tertentu / Lainnya</td><td style="text-align:right; color:#B83227;">-' + rp(Math.round(res.totalOtherExpensesMonthly)) + '</td><td style="text-align:right;">-' + rp(Math.round(res.totalOtherExpensesMonthly * 12)) + '</td></tr>' +
                            '<tr style="background:' + (isProfit ? '#E6F7F1' : '#FDECEB') + '; font-weight:900; font-size:13.5px;"><td>PROYEKSI ' + (isProfit ? 'LABA BERSIH' : 'RUGI BERSIH') + '</td><td style="text-align:right; color:' + (isProfit ? '#116D54' : '#B83227') + ';">' + (isProfit ? '+' : '-') + rp(Math.abs(Math.round(res.netProfit))) + '</td><td style="text-align:right; color:' + (isProfit ? '#116D54' : '#B83227') + ';">' + (isProfit ? '+' : '-') + rp(Math.abs(Math.round(res.netProfit * 12))) + '</td></tr>' +
                        '</tbody>' +
                    '</table></div>' +
                '</div>' +

                '<div class="ts-card" style="display:flex; flex-direction:column; gap:12px;">' +
                    '<h3 style="margin:0; font-size:16px;">🔬 Unit Economics &amp; Sensitivitas 3 Skenario</h3>' +
                    '<div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:8px; text-align:center;">' +
                        '<div style="background:var(--ts-cream); border:1px solid var(--ts-border); border-radius:10px; padding:9px;"><div style="font-size:10.5px; color:var(--ts-muted); font-weight:700;">Rata-Rata SPP/Anak</div><strong style="font-size:14px; color:var(--ts-brown);">' + rp(Math.round(res.avgSpp)) + '</strong></div>' +
                        '<div style="background:var(--ts-cream); border:1px solid var(--ts-border); border-radius:10px; padding:9px;"><div style="font-size:10.5px; color:var(--ts-muted); font-weight:700;">Total Biaya/Anak</div><strong style="font-size:14px; color:#B83227;">' + rp(Math.round(res.costPerStudent)) + '</strong></div>' +
                        '<div style="background:' + (res.profitPerStudent >= 0 ? 'var(--ts-teal-soft)' : 'var(--ts-coral-soft)') + '; border:1px solid var(--ts-border); border-radius:10px; padding:9px;"><div style="font-size:10.5px; color:var(--ts-muted); font-weight:700;">Laba Bersih/Anak</div><strong style="font-size:14px; color:' + (res.profitPerStudent >= 0 ? '#116D54' : '#B83227') + ';">' + (res.profitPerStudent >= 0 ? '+' : '-') + rp(Math.abs(Math.round(res.profitPerStudent))) + '</strong></div>' +
                    '</div>' +

                    '<div class="ts-table-wrap"><table class="ts-table" style="font-size:12px;">' +
                        '<thead><tr><th>Skenario</th><th style="text-align:center;">Siswa</th><th style="text-align:right;">Pendapatan</th><th style="text-align:right;">Laba / Rugi</th><th style="text-align:right;">Margin</th></tr></thead>' +
                        '<tbody>' + res.sensitivity.map(function(sc, i) {
                            var pos = sc.netProfit >= 0;
                            return '<tr style="' + (i === 1 ? 'background:#FFF7EA; font-weight:800;' : '') + '">' +
                                '<td>' + esc(sc.label) + '</td>' +
                                '<td style="text-align:center;">' + sc.students + '</td>' +
                                '<td style="text-align:right;">' + rp(Math.round(sc.revenue)) + '</td>' +
                                '<td style="text-align:right; font-weight:800; color:' + (pos ? '#116D54' : '#B83227') + ';">' + (pos ? '+' : '-') + rp(Math.abs(Math.round(sc.netProfit))) + '</td>' +
                                '<td style="text-align:right;">' + sc.netMarginPct.toFixed(1) + '%</td>' +
                            '</tr>';
                        }).join("") + '</tbody>' +
                    '</table></div>' +

                    '<div>' +
                        '<div style="font-weight:800; font-size:13px; color:var(--ts-brown); margin-bottom:6px;">💡 Diagnosis &amp; Rekomendasi Bisnis:</div>' +
                        '<div style="display:flex; flex-direction:column; gap:7px;">' +
                            res.insights.map(function(ins) {
                                var bg = ins.level === "danger" ? "var(--ts-coral-soft)" : (ins.level === "warning" ? "#FFF7EA" : (ins.level === "success" ? "var(--ts-teal-soft)" : "var(--ts-blue-soft)"));
                                var bd = ins.level === "danger" ? "var(--ts-coral)" : (ins.level === "warning" ? "var(--ts-orange)" : (ins.level === "success" ? "var(--ts-teal)" : "var(--ts-blue)"));
                                return '<div style="background:' + bg + '; border-left:4px solid ' + bd + '; border-radius:9px; padding:8px 11px; font-size:12px;">' +
                                    '<div style="font-weight:800; color:var(--ts-brown-dark);">' + esc(ins.title) + '</div>' +
                                    '<div style="color:var(--ts-text); margin-top:2px;">' + esc(ins.text) + '</div>' +
                                '</div>';
                            }).join("") +
                        '</div>' +
                    '</div>' +
                '</div>' +
            '</div>';

        // 3. Analisis Per Ruangan (Vivara, Floria, Semaya, Akara)
        var roomRows = res.roomBreakdown.map(function(r) {
            var occPct = Math.min(100, Math.round(r.occupancyPct));
            return '<tr>' +
                '<td><strong>🏠 ' + esc(r.room) + '</strong><div class="ts-text-muted" style="font-size:11px;">' + r.groups + ' kelompok • ' + r.sessions + ' sesi/bln</div></td>' +
                '<td><b>' + r.students + ' / ' + r.capacity + '</b> (' + r.occupancyPct.toFixed(0) + '%)<div class="portal-quota-bar" style="width:110px;"><div class="portal-quota-fill ' + (r.occupancyPct >= 90 ? 'full' : '') + '" style="width:' + occPct + '%;"></div></div></td>' +
                '<td><b>' + r.hours.toFixed(1) + ' jam</b><div class="ts-text-muted" style="font-size:11px;">Utilisasi ' + r.hourUtilPct.toFixed(1) + '%</div></td>' +
                '<td style="text-align:right; font-weight:700;">' + rp(Math.round(r.revenue)) + '</td>' +
                '<td style="text-align:right; color:#B83227;">-' + rp(Math.round(r.directCost)) + '</td>' +
                '<td style="text-align:right; font-weight:800; color:' + (r.contribution >= 0 ? '#116D54' : '#B83227') + ';">' + (r.contribution >= 0 ? '+' : '-') + rp(Math.abs(Math.round(r.contribution))) + '</td>' +
                '<td style="text-align:right; font-size:12px;">' + rp(Math.round(r.revPerHour)) + '/jam</td>' +
            '</tr>';
        }).join("");

        var roomTableHtml =
            '<div class="ts-card" style="margin-bottom:18px;">' +
                '<div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:10px;">' +
                    '<h3 style="margin:0; font-size:16px;">🏠 Analisis Profitabilitas &amp; Utilisasi Per Ruangan</h3>' +
                    '<span class="ts-badge ts-badge-brown">Total Jam Pakai: ' + res.totalRoomHoursUsed.toFixed(1) + ' jam/bln</span>' +
                '</div>' +
                '<div class="ts-table-wrap"><table class="ts-table">' +
                    '<thead><tr><th>Ruangan</th><th>Okupansi Kursi</th><th>Jam Pakai/Bln</th><th style="text-align:right;">Omzet Ruangan</th><th style="text-align:right;">Biaya Langsung</th><th style="text-align:right;">Kontribusi Laba</th><th style="text-align:right;">Omzet/Jam</th></tr></thead>' +
                    '<tbody>' + roomRows + '</tbody>' +
                '</table></div>' +
            '</div>';

        return kpiHtml + pnlHtml + roomTableHtml;
    }

    function updateResultsOnly() {
        persistDraftState();
        var res = computeSimulation(_state);

        // Update ringkasan angka per baris pada tabel ruangan tanpa rebuild input yang sedang diketik
        res.slotResults.forEach(function(sr, idx) {
            var revEl = document.getElementById("sim-sl-rev-" + idx);
            var honEl = document.getElementById("sim-sl-hon-" + idx);
            var netEl = document.getElementById("sim-sl-net-" + idx);
            if (revEl) revEl.textContent = window.tsApp.formatRupiah(sr.revenue);
            if (honEl) honEl.textContent = window.tsApp.formatRupiah(sr.honor) + " (" + sr.hoursMonth.toFixed(1) + "j)";
            if (netEl) {
                var pos = sr.contribution >= 0;
                netEl.textContent = (pos ? "+" : "-") + window.tsApp.formatRupiah(Math.abs(sr.contribution));
                netEl.className = "ts-badge " + (pos ? "ts-badge-green" : "ts-badge-red");
            }
        });

        var host = document.getElementById("ts-sim-results-host");
        if (host) host.innerHTML = buildResultsHtml(res);
    }

    function rerenderFull() {
        persistDraftState();
        if (_hostEl && document.body.contains(_hostEl)) {
            window.tsSimulasi.render(_hostEl);
        } else {
            var h = document.getElementById("ts-simulasi-host");
            if (h) window.tsSimulasi.render(h);
        }
    }

    window.tsSimulasi = {
        render: function(container) {
            if (!container) return;
            if (!window.tsAuth.hasRole("manager")) {
                container.innerHTML = '<div class="portal-empty-box">🔒 Ruang Simulasi Bisnis khusus untuk akun Manager.</div>';
                return;
            }
            _hostEl = container;
            var st = ensureStateLoaded();
            var res = computeSimulation(st);
            var esc = window.tsApp.escapeHtml;
            var rp = window.tsApp.formatRupiah;
            var rooms = getRoomList();
            var savedList = window.tsDB.get("businessSimulations") || [];

            var savedOpts = '<option value="">📂 Muat Skenario Tersimpan (' + savedList.length + ')</option>' + savedList.map(function(sc) {
                return '<option value="' + esc(sc.id) + '">' + esc(sc.name) + ' (' + esc(sc.savedAt) + ')</option>';
            }).join("");

            var slotRowsHtml = st.slots.map(function(s, idx) {
                var sr = res.slotResults[idx];
                var pos = sr.contribution >= 0;
                var rmOpts = rooms.map(function(rm) {
                    return '<option value="' + esc(rm) + '"' + (rm === s.room ? " selected" : "") + '>' + esc(rm) + '</option>';
                }).join("");

                return '<tr>' +
                    '<td><select class="ts-select" style="min-width:112px; padding:5px 7px; font-size:12px;" onchange="window.tsSimulasi.updateSlot(' + idx + ', \'room\', this.value)">' + rmOpts + '</select></td>' +
                    '<td><input type="text" class="ts-input" style="min-width:155px; padding:5px 8px; font-size:12px;" value="' + esc(s.label) + '" oninput="window.tsSimulasi.updateSlot(' + idx + ', \'label\', this.value)"></td>' +
                    '<td><div style="display:flex; align-items:center; gap:4px;"><input type="number" class="ts-input" style="width:58px; padding:5px 6px; font-size:12px;" min="0" value="' + s.students + '" oninput="window.tsSimulasi.updateSlot(' + idx + ', \'students\', this.value)"><span>/</span><input type="number" class="ts-input" style="width:56px; padding:5px 6px; font-size:12px;" min="1" value="' + s.maxCap + '" oninput="window.tsSimulasi.updateSlot(' + idx + ', \'maxCap\', this.value)"></div></td>' +
                    '<td><input type="number" class="ts-input" style="width:105px; padding:5px 7px; font-size:12px;" min="0" step="5000" value="' + s.price + '" oninput="window.tsSimulasi.updateSlot(' + idx + ', \'price\', this.value)"></td>' +
                    '<td><div style="display:flex; align-items:center; gap:4px;"><input type="number" class="ts-input" style="width:62px; padding:5px 6px; font-size:12px;" min="15" step="15" value="' + s.durationMin + '" title="Durasi per sesi (menit)" oninput="window.tsSimulasi.updateSlot(' + idx + ', \'durationMin\', this.value)"><span>m ×</span><input type="number" class="ts-input" style="width:54px; padding:5px 6px; font-size:12px;" min="0" value="' + s.sessionsPerMonth + '" title="Jumlah pertemuan per bulan" oninput="window.tsSimulasi.updateSlot(' + idx + ', \'sessionsPerMonth\', this.value)"></div></td>' +
                    '<td><input type="number" class="ts-input" style="width:96px; padding:5px 7px; font-size:12px;" min="0" step="5000" value="' + s.tutorRate + '" title="Isi 0 jika diajar Staf Tetap / Manager" oninput="window.tsSimulasi.updateSlot(' + idx + ', \'tutorRate\', this.value)"></td>' +
                    '<td style="text-align:right; font-size:12px; font-weight:700; white-space:nowrap;"><div id="sim-sl-rev-' + idx + '">' + rp(sr.revenue) + '</div><div id="sim-sl-hon-' + idx + '" class="ts-text-muted" style="font-size:10.5px;">' + rp(sr.honor) + ' (' + sr.hoursMonth.toFixed(1) + 'j)</div></td>' +
                    '<td style="text-align:right; white-space:nowrap;"><span id="sim-sl-net-' + idx + '" class="ts-badge ' + (pos ? 'ts-badge-green' : 'ts-badge-red') + '">' + (pos ? '+' : '-') + rp(Math.abs(sr.contribution)) + '</span></td>' +
                    '<td><button type="button" class="ts-btn ts-btn-danger ts-btn-xs" onclick="window.tsSimulasi.removeSlot(' + idx + ')">✕</button></td>' +
                '</tr>';
            }).join("");

            var staffRowsHtml = st.fixedStaff.map(function(f, idx) {
                return '<tr>' +
                    '<td><input type="text" class="ts-input" style="padding:5px 8px; font-size:12px;" value="' + esc(f.name) + '" oninput="window.tsSimulasi.updateListItem(\'fixedStaff\', ' + idx + ', \'name\', this.value)"></td>' +
                    '<td><input type="number" class="ts-input" style="width:120px; padding:5px 7px; font-size:12px;" min="0" step="50000" value="' + f.salary + '" oninput="window.tsSimulasi.updateListItem(\'fixedStaff\', ' + idx + ', \'salary\', this.value)"></td>' +
                    '<td><input type="number" class="ts-input" style="width:105px; padding:5px 7px; font-size:12px;" min="0" step="25000" value="' + (f.bonus || 0) + '" oninput="window.tsSimulasi.updateListItem(\'fixedStaff\', ' + idx + ', \'bonus\', this.value)"></td>' +
                    '<td><button type="button" class="ts-btn ts-btn-danger ts-btn-xs" onclick="window.tsSimulasi.removeListItem(\'fixedStaff\', ' + idx + ')">✕</button></td>' +
                '</tr>';
            }).join("");

            var fixedExpRowsHtml = st.fixedExpenses.map(function(e, idx) {
                return '<tr>' +
                    '<td><input type="text" class="ts-input" style="padding:5px 8px; font-size:12px;" value="' + esc(e.name) + '" oninput="window.tsSimulasi.updateListItem(\'fixedExpenses\', ' + idx + ', \'name\', this.value)"></td>' +
                    '<td><input type="number" class="ts-input" style="width:130px; padding:5px 7px; font-size:12px;" min="0" step="25000" value="' + e.amount + '" oninput="window.tsSimulasi.updateListItem(\'fixedExpenses\', ' + idx + ', \'amount\', this.value)"></td>' +
                    '<td><button type="button" class="ts-btn ts-btn-danger ts-btn-xs" onclick="window.tsSimulasi.removeListItem(\'fixedExpenses\', ' + idx + ')">✕</button></td>' +
                '</tr>';
            }).join("");

            var otherExpRowsHtml = st.otherExpenses.map(function(e, idx) {
                return '<tr>' +
                    '<td><input type="text" class="ts-input" style="padding:5px 8px; font-size:12px;" value="' + esc(e.name) + '" oninput="window.tsSimulasi.updateListItem(\'otherExpenses\', ' + idx + ', \'name\', this.value)"></td>' +
                    '<td><input type="number" class="ts-input" style="width:120px; padding:5px 7px; font-size:12px;" min="0" step="25000" value="' + e.amount + '" oninput="window.tsSimulasi.updateListItem(\'otherExpenses\', ' + idx + ', \'amount\', this.value)"></td>' +
                    '<td><select class="ts-select" style="width:118px; padding:5px 6px; font-size:11.5px;" onchange="window.tsSimulasi.updateListItem(\'otherExpenses\', ' + idx + ', \'freq\', this.value)"><option value="monthly"' + (e.freq !== "yearly" ? " selected" : "") + '>Per Bulan</option><option value="yearly"' + (e.freq === "yearly" ? " selected" : "") + '>Per Tahun (/12)</option></select></td>' +
                    '<td><button type="button" class="ts-btn ts-btn-danger ts-btn-xs" onclick="window.tsSimulasi.removeListItem(\'otherExpenses\', ' + idx + ')">✕</button></td>' +
                '</tr>';
            }).join("");

            container.innerHTML =
                '<div class="portal-toolbar">' +
                    '<div class="portal-toolbar-filters">' +
                        '<input type="text" class="ts-input" style="min-width:210px; font-weight:700;" value="' + esc(st.scenarioName) + '" placeholder="Nama skenario simulasi..." oninput="window.tsSimulasi.updateGlobal(\'scenarioName\', this.value)">' +
                        '<select class="ts-select" style="min-width:190px;" onchange="if(this.value) window.tsSimulasi.loadScenario(this.value)">' + savedOpts + '</select>' +
                    '</div>' +
                    '<div class="portal-toolbar-actions">' +
                        '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsSimulasi.loadFromActual()">📥 Tarik Data Aktual</button>' +
                        '<button type="button" class="ts-btn ts-btn-gold ts-btn-sm" onclick="window.tsSimulasi.loadPresetOptimal()">🎯 Contoh Target</button>' +
                        '<button type="button" class="ts-btn ts-btn-success ts-btn-sm" onclick="window.tsSimulasi.saveScenario()">💾 Simpan Skenario</button>' +
                        '<button type="button" class="ts-btn ts-btn-brown ts-btn-sm" onclick="window.tsSimulasi.printReportPdf()">🖨️ Export PDF</button>' +
                    '</div>' +
                '</div>' +

                '<div id="ts-sim-results-host">' + buildResultsHtml(res) + '</div>' +

                // BAGIAN 1: KALKULATOR RUANGAN, ANAK, HARGA, DURASI, & HONOR TUTOR
                '<div class="ts-card" style="margin-bottom:16px;">' +
                    '<div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; margin-bottom:10px;">' +
                        '<div>' +
                            '<h3 style="margin:0; font-size:16px;">🏫 1. Simulasi Ruangan, Jumlah Anak, Harga, Durasi, &amp; Honor Tutor</h3>' +
                            '<div class="ts-text-muted" style="font-size:12px;">Bisa menambah beberapa kelompok/gelombang pada ruangan yang sama. Isi Honor Tutor = 0 jika diajar karyawan tetap/Manager.</div>' +
                        '</div>' +
                        '<button type="button" class="ts-btn ts-btn-primary ts-btn-sm" onclick="window.tsSimulasi.addSlot()">➕ Tambah Ruangan / Sesi</button>' +
                    '</div>' +
                    '<div class="ts-table-wrap"><table class="ts-table">' +
                        '<thead><tr><th>Ruangan</th><th>Program / Kelompok</th><th>Anak / Max</th><th>Harga SPP/Bln</th><th>Durasi × Sesi/Bln</th><th>Honor Tutor/Sesi</th><th style="text-align:right;">Omzet &amp; Honor</th><th style="text-align:right;">Kontribusi</th><th></th></tr></thead>' +
                        '<tbody>' + (slotRowsHtml || '<tr><td colspan="9" class="ts-text-center" style="padding:18px;">Klik "➕ Tambah Ruangan / Sesi" untuk mulai simulasi.</td></tr>') + '</tbody>' +
                    '</table></div>' +
                '</div>' +

                // BAGIAN 2: GAJI KARYAWAN TETAP & PENGELUARAN TETAP/LAINNYA
                '<div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(330px, 1fr)); gap:16px; margin-bottom:16px;">' +
                    '<div class="ts-card">' +
                        '<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:10px;">' +
                            '<h3 style="margin:0; font-size:15.5px;">💼 2. Gaji Karyawan Tetap (Per Bulan)</h3>' +
                            '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsSimulasi.addListItem(\'fixedStaff\')">➕ Tambah</button>' +
                        '</div>' +
                        '<div class="ts-table-wrap"><table class="ts-table">' +
                            '<thead><tr><th>Jabatan / Nama</th><th>Gaji Pokok (Rp)</th><th>Bonus (Rp)</th><th></th></tr></thead>' +
                            '<tbody>' + (staffRowsHtml || '<tr><td colspan="4" class="ts-text-center ts-text-muted" style="padding:14px;">Belum ada karyawan tetap.</td></tr>') + '</tbody>' +
                        '</table></div>' +
                    '</div>' +

                    '<div class="ts-card">' +
                        '<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:10px;">' +
                            '<h3 style="margin:0; font-size:15.5px;">🧾 3. Pengeluaran Tetap / Rutin (Bulanan)</h3>' +
                            '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsSimulasi.addListItem(\'fixedExpenses\')">➕ Tambah</button>' +
                        '</div>' +
                        '<div class="ts-table-wrap"><table class="ts-table">' +
                            '<thead><tr><th>Nama Pengeluaran Rutin</th><th>Nominal / Bln (Rp)</th><th></th></tr></thead>' +
                            '<tbody>' + (fixedExpRowsHtml || '<tr><td colspan="3" class="ts-text-center ts-text-muted" style="padding:14px;">Belum ada pengeluaran rutin.</td></tr>') + '</tbody>' +
                        '</table></div>' +
                    '</div>' +
                '</div>' +

                // BAGIAN 3: PENGELUARAN TERTENTU / LAINNYA & PARAMETER TAMBAHAN
                '<div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(330px, 1fr)); gap:16px;">' +
                    '<div class="ts-card">' +
                        '<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:10px;">' +
                            '<h3 style="margin:0; font-size:15.5px;">📌 4. Pengeluaran Tertentu / Lainnya</h3>' +
                            '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsSimulasi.addListItem(\'otherExpenses\')">➕ Tambah</button>' +
                        '</div>' +
                        '<div class="ts-table-wrap"><table class="ts-table">' +
                            '<thead><tr><th>Keterangan Biaya</th><th>Nominal (Rp)</th><th>Frekuensi</th><th></th></tr></thead>' +
                            '<tbody>' + (otherExpRowsHtml || '<tr><td colspan="4" class="ts-text-center ts-text-muted" style="padding:14px;">Belum ada pengeluaran lainnya.</td></tr>') + '</tbody>' +
                        '</table></div>' +
                    '</div>' +

                    '<div class="ts-card">' +
                        '<h3 style="margin:0 0 10px; font-size:15.5px;">⚙️ 5. Parameter Variabel &amp; Pemasukan Lain</h3>' +
                        '<div class="ts-form-group"><label class="ts-label">Biaya Variabel per Anak / Bulan (Cetak Modul, Worksheet, Reward)</label><input type="number" class="ts-input" min="0" step="2500" value="' + (st.varCostPerStudent || 0) + '" oninput="window.tsSimulasi.updateGlobal(\'varCostPerStudent\', this.value)"></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Estimasi Pemasukan Tambahan / Bulan (Pendaftaran, Penjualan Buku)</label><input type="number" class="ts-input" min="0" step="25000" value="' + (st.otherIncomeMonthly || 0) + '" oninput="window.tsSimulasi.updateGlobal(\'otherIncomeMonthly\', this.value)"></div>' +
                        '<div class="ts-form-group" style="margin-bottom:0;"><label class="ts-label">Jam Operasional Tersedia per Ruangan / Bulan (Default: 26 hari × 8 jam = 208 jam)</label><input type="number" class="ts-input" min="20" step="8" value="' + (st.roomHoursAvailablePerMonth || 208) + '" oninput="window.tsSimulasi.updateGlobal(\'roomHoursAvailablePerMonth\', this.value)"></div>' +
                    '</div>' +
                '</div>';
        },

        updateGlobal: function(field, val) {
            var st = ensureStateLoaded();
            st[field] = (field === "scenarioName") ? String(val || "") : (Number(val) || 0);
            updateResultsOnly();
        },

        updateSlot: function(idx, field, val) {
            var st = ensureStateLoaded();
            if (!st.slots[idx]) return;
            st.slots[idx][field] = (field === "room" || field === "label") ? String(val || "") : (Number(val) || 0);
            updateResultsOnly();
        },

        addSlot: function() {
            var st = ensureStateLoaded();
            var rooms = getRoomList();
            var nextRoom = rooms[st.slots.length % Math.min(4, rooms.length)] || "Vivara";
            st.slots.push({
                id: "sl_" + Date.now(),
                room: nextRoom,
                label: "Kelompok Baru (" + nextRoom + ")",
                students: 6,
                maxCap: 10,
                price: 150000,
                durationMin: 90,
                sessionsPerMonth: 12,
                tutorRate: 35000
            });
            rerenderFull();
        },

        removeSlot: function(idx) {
            var st = ensureStateLoaded();
            st.slots.splice(idx, 1);
            rerenderFull();
        },

        updateListItem: function(listKey, idx, field, val) {
            var st = ensureStateLoaded();
            if (!st[listKey] || !st[listKey][idx]) return;
            st[listKey][idx][field] = (field === "name" || field === "freq") ? String(val || "") : (Number(val) || 0);
            updateResultsOnly();
        },

        addListItem: function(listKey) {
            var st = ensureStateLoaded();
            if (listKey === "fixedStaff") {
                st.fixedStaff.push({ id: "fs_" + Date.now(), name: "Staf Tetap Baru", salary: 2000000, bonus: 0 });
            } else if (listKey === "fixedExpenses") {
                st.fixedExpenses.push({ id: "fe_" + Date.now(), name: "Biaya Rutin Baru", amount: 250000 });
            } else if (listKey === "otherExpenses") {
                st.otherExpenses.push({ id: "oe_" + Date.now(), name: "Pengeluaran Khusus Baru", amount: 150000, freq: "monthly" });
            }
            rerenderFull();
        },

        removeListItem: function(listKey, idx) {
            var st = ensureStateLoaded();
            if (!st[listKey]) return;
            st[listKey].splice(idx, 1);
            rerenderFull();
        },

        loadFromActual: function() {
            _state = buildStateFromActualData();
            rerenderFull();
            window.tsApp.toast("Simulasi diisi otomatis dari data aktual Trika Sentia!", "success");
        },

        loadPresetOptimal: function() {
            _state = buildDefaultPresetState();
            rerenderFull();
            window.tsApp.toast("Preset target optimal dimuat.", "success");
        },

        saveScenario: function() {
            var st = ensureStateLoaded();
            var name = String(st.scenarioName || "").trim() || ("Skenario " + window.tsApp.getTodayISO());
            var list = window.tsDB.get("businessSimulations") || [];
            var idx = list.findIndex(function(x) { return x.name.toLowerCase() === name.toLowerCase(); });
            var record = {
                id: idx !== -1 ? list[idx].id : ("sim_" + Date.now()),
                name: name,
                savedAt: window.tsApp.getTodayISO(),
                data: cloneObj(st)
            };
            if (idx !== -1) list[idx] = record;
            else list.unshift(record);
            window.tsDB.set("businessSimulations", list);
            window.tsApp.toast("Skenario \"" + name + "\" tersimpan!", "success");
            rerenderFull();
        },

        loadScenario: function(simId) {
            var list = window.tsDB.get("businessSimulations") || [];
            var found = list.find(function(x) { return x.id === simId; });
            if (!found || !found.data) return;
            _state = cloneObj(found.data);
            rerenderFull();
            window.tsApp.toast("Skenario \"" + found.name + "\" dimuat.", "success");
        },

        printReportPdf: function() {
            var st = ensureStateLoaded();
            var res = computeSimulation(st);
            var esc = window.tsApp.escapeHtml;
            var rp = window.tsApp.formatRupiah;
            var cfg = window.tsDB.get("config") || {};
            var isProfit = res.netProfit >= 0;

            var roomRows = res.roomBreakdown.map(function(r) {
                return '<tr><td><b>' + esc(r.room) + '</b></td><td style="text-align:center;">' + r.groups + '</td><td style="text-align:center;">' + r.students + '/' + r.capacity + ' (' + r.occupancyPct.toFixed(0) + '%)</td><td style="text-align:center;">' + r.hours.toFixed(1) + ' jam</td><td style="text-align:right;">' + rp(Math.round(r.revenue)) + '</td><td style="text-align:right;">' + rp(Math.round(r.contribution)) + '</td></tr>';
            }).join("");

            var sensRows = res.sensitivity.map(function(sc) {
                return '<tr><td>' + esc(sc.label) + '</td><td style="text-align:center;">' + sc.students + '</td><td style="text-align:right;">' + rp(Math.round(sc.revenue)) + '</td><td style="text-align:right;">' + rp(Math.round(sc.expenses)) + '</td><td style="text-align:right; font-weight:800; color:' + (sc.netProfit >= 0 ? '#116D54' : '#B83227') + ';">' + (sc.netProfit >= 0 ? '+' : '-') + rp(Math.abs(Math.round(sc.netProfit))) + ' (' + sc.netMarginPct.toFixed(1) + '%)</td></tr>';
            }).join("");

            var sheetHtml =
                '<div class="pdf-sheet">' +
                    '<div class="pdf-kop">' +
                        '<img src="./icon-192.png" alt="Logo" class="pdf-kop-logo" style="border-radius:10px;">' +
                        '<div style="flex:1;"><div style="font-family:var(--ts-font-display); font-size:20px; font-weight:700; color:#5C371C;">' + esc(cfg.brandName || "Trika Sentia Learning Centre") + '</div><div style="font-size:12px; font-weight:700; color:#F58A1F;">LAPORAN SIMULASI &amp; PROYEKSI BISNIS (INTERNAL MANAGER)</div></div>' +
                        '<div style="text-align:right;"><span style="background:#5C371C; color:#FBC02D; padding:5px 10px; border-radius:8px; font-size:11px; font-weight:800;">' + window.tsApp.formatTanggalIndo(window.tsApp.getTodayISO()) + '</span></div>' +
                    '</div>' +
                    '<h3 style="margin:0 0 10px; color:#5C371C;">Skenario: ' + esc(st.scenarioName) + '</h3>' +
                    '<div style="display:grid; grid-template-columns:repeat(4,1fr); gap:8px; margin-bottom:14px; text-align:center; font-size:11.5px;">' +
                        '<div style="background:#E6F7F1; border:1px solid #A7E3D1; border-radius:8px; padding:8px;"><div>Pendapatan/Bln</div><strong>' + rp(Math.round(res.totalRevenue)) + '</strong></div>' +
                        '<div style="background:#FDECEB; border:1px solid #F6BEB9; border-radius:8px; padding:8px;"><div>Total Biaya/Bln</div><strong>' + rp(Math.round(res.totalExpenses)) + '</strong></div>' +
                        '<div style="background:#FFF4E5; border:1px solid #F9CEA0; border-radius:8px; padding:8px;"><div>' + (isProfit ? 'Laba Bersih/Bln' : 'Rugi Bersih/Bln') + '</div><strong style="color:' + (isProfit ? '#116D54' : '#B83227') + ';">' + (isProfit ? '+' : '-') + rp(Math.abs(Math.round(res.netProfit))) + '</strong></div>' +
                        '<div style="background:#EEF2FF; border:1px solid #C7D4FE; border-radius:8px; padding:8px;"><div>BEP (Titik Impas)</div><strong>' + res.bepStudents + ' Siswa</strong></div>' +
                    '</div>' +
                    '<div style="font-weight:800; font-size:12.5px; margin:10px 0 4px;">1. Proyeksi Laba Rugi (Bulanan &amp; Tahunan)</div>' +
                    '<table class="pdf-table">' +
                        '<thead><tr><th>Komponen</th><th style="text-align:right;">Per Bulan</th><th style="text-align:right;">Per Tahun (12 Bln)</th></tr></thead>' +
                        '<tbody>' +
                            '<tr><td>Pendapatan SPP (' + res.totalStudents + ' siswa) + Lainnya</td><td style="text-align:right; font-weight:700;">' + rp(Math.round(res.totalRevenue)) + '</td><td style="text-align:right;">' + rp(Math.round(res.totalRevenue * 12)) + '</td></tr>' +
                            '<tr><td>Biaya Langsung (Honor Tutor + Variabel Siswa)</td><td style="text-align:right;">-' + rp(Math.round(res.totalDirectCost)) + '</td><td style="text-align:right;">-' + rp(Math.round(res.totalDirectCost * 12)) + '</td></tr>' +
                            '<tr><td><b>Laba Kotor (' + res.grossMarginPct.toFixed(1) + '%)</b></td><td style="text-align:right; font-weight:700;">' + rp(Math.round(res.grossProfit)) + '</td><td style="text-align:right;">' + rp(Math.round(res.grossProfit * 12)) + '</td></tr>' +
                            '<tr><td>Gaji Karyawan Tetap + Rutin + Pengeluaran Lain</td><td style="text-align:right;">-' + rp(Math.round(res.totalOverhead)) + '</td><td style="text-align:right;">-' + rp(Math.round(res.totalOverhead * 12)) + '</td></tr>' +
                            '<tr style="background:#FFF2E2; font-weight:900;"><td>PROYEKSI ' + (isProfit ? 'LABA BERSIH' : 'RUGI BERSIH') + ' (' + res.netMarginPct.toFixed(1) + '%)</td><td style="text-align:right; color:' + (isProfit ? '#116D54' : '#B83227') + ';">' + (isProfit ? '+' : '-') + rp(Math.abs(Math.round(res.netProfit))) + '</td><td style="text-align:right;">' + (isProfit ? '+' : '-') + rp(Math.abs(Math.round(res.netProfit * 12))) + '</td></tr>' +
                        '</tbody>' +
                    '</table>' +
                    '<div style="font-weight:800; font-size:12.5px; margin:12px 0 4px;">2. Analisis Per Ruangan</div>' +
                    '<table class="pdf-table"><thead><tr><th>Ruangan</th><th style="text-align:center;">Kelompok</th><th style="text-align:center;">Okupansi</th><th style="text-align:center;">Jam/Bln</th><th style="text-align:right;">Omzet</th><th style="text-align:right;">Kontribusi Laba</th></tr></thead><tbody>' + roomRows + '</tbody></table>' +
                    '<div style="font-weight:800; font-size:12.5px; margin:12px 0 4px;">3. Analisis Sensitivitas (70% / 100% / 120% Siswa)</div>' +
                    '<table class="pdf-table"><thead><tr><th>Skenario</th><th style="text-align:center;">Siswa</th><th style="text-align:right;">Pendapatan</th><th style="text-align:right;">Biaya</th><th style="text-align:right;">Laba / Rugi</th></tr></thead><tbody>' + sensRows + '</tbody></table>' +
                '</div>';

            var host = document.getElementById("ts-print-host");
            if (!host) return;
            var wrapper =
                '<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; background:var(--ts-cream); padding:10px 14px; border-radius:12px; border:1px solid var(--ts-border); margin-bottom:12px;">' +
                    '<span style="font-size:12px; font-weight:700; color:var(--ts-brown);">💡 Pilih Save as PDF pada dialog cetak untuk menyimpan laporan simulasi.</span>' +
                    '<div style="display:flex; gap:6px;"><button type="button" class="ts-btn ts-btn-primary ts-btn-sm" onclick="window.tsSimulasi.execPrint()">🖨️ Cetak / Simpan PDF</button><button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsApp.closeModal(\'modal-ts-dynamic\')">Tutup</button></div>' +
                '</div>' +
                '<div id="ts-sim-print-canvas" style="border:1px solid var(--ts-border); border-radius:12px; overflow:hidden; background:#fff;">' + sheetHtml + '</div>';

            this._lastSheetHtml = sheetHtml;
            window.tsApp.openDynamicModal("📊 Preview PDF Proyeksi Bisnis", wrapper, 860);
        },

        execPrint: function() {
            var host = document.getElementById("ts-print-host");
            if (!host || !this._lastSheetHtml) return;
            var oldTitle = document.title;
            host.innerHTML = this._lastSheetHtml;
            document.title = "Simulasi_Bisnis_Trika_Sentia_" + window.tsApp.getTodayISO();
            setTimeout(function() {
                window.print();
                setTimeout(function() { document.title = oldTitle; }, 400);
            }, 120);
        }
    };
})();