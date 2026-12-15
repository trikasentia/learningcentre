/* =========================================================================
   TRIKA SENTIA — MODUL TRIKA STARS (SISTEM POIN KINERJA & REDEMPTION)
   - Semua karyawan mengumpulkan Stars & melihat dashboard/katalog pribadi
   - Pengaturan, input/koreksi poin, pemantauan tim, & approval KHUSUS MANAGER
   - Aturan kunci:
     1) Redemption mulai 150 Stars (Opsi 3)
     2) Maksimal 1x redemption per bulan kalender (berdasarkan YYYY-MM)
     3) Saldo tidak hangus (rollover ke bulan berikutnya)
     4) Validasi batas maksimal bulanan per jenis aktivitas secara otomatis
   ========================================================================= */

(function() {
    var _activeSubTab = "my-stars"; // "my-stars" | "my-history" | "mgr-monitor" | "mgr-approval" | "mgr-settings"
    var _filterMonth = "";
    var _filterUser = "ALL";
    var _selectedInputUser = "";
    var _selectedInputAct = "";
    var _selectedInputDate = "";

    function esc(s) {
        return window.tsApp ? window.tsApp.escapeHtml(s) : String(s || "");
    }

    function escJs(s) {
        return window.tsApp ? window.tsApp.escapeJsStr(s) : String(s || "").replace(/\\/g, "\\\\").replace(/'/g, "\\'");
    }

    function todayISO() {
        return (window.tsApp && typeof window.tsApp.getTodayISO === "function")
            ? window.tsApp.getTodayISO()
            : new Date().toISOString().slice(0, 10);
    }

    function currentMonthISO() {
        return todayISO().slice(0, 7);
    }

    function fmtRp(n) {
        return "Rp" + (Number(n) || 0).toLocaleString("id-ID");
    }

    function formatMonthLabel(ym) {
        if (!ym || ym.length < 7) return ym || "-";
        var months = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
        var parts = ym.split("-");
        var mIdx = parseInt(parts[1], 10) - 1;
        return (months[mIdx] || parts[1]) + " " + parts[0];
    }

    function getCurrentUser() {
        return (window.tsAuth && typeof window.tsAuth.getUser === "function") ? window.tsAuth.getUser() : null;
    }

    function getUserId(u) {
        return u ? String(u.id || u.username || "").trim() : "";
    }

    function isManager() {
        var u = getCurrentUser();
        return Boolean(u && u.role === "manager");
    }

    function getEmployees() {
        var users = window.tsDB.get("users") || [];
        return users.filter(function(u) { return u && (u.id || u.username); });
    }

    function getConfig() {
        var cfg = window.tsDB.get("trikaStarsConfig");
        if (!cfg || !Array.isArray(cfg.rewards) || !Array.isArray(cfg.activities)) {
            cfg = (typeof window.tsDB.buildDefaultTrikaStarsConfig === "function")
                ? window.tsDB.buildDefaultTrikaStarsConfig()
                : { rewards: [], activities: [] };
            window.tsDB.set("trikaStarsConfig", cfg);
        }
        return cfg;
    }

    function getLogs() {
        var arr = window.tsDB.get("trikaStarsLogs");
        return Array.isArray(arr) ? arr : [];
    }

    function getRedemptions() {
        var arr = window.tsDB.get("trikaStarsRedemptions");
        return Array.isArray(arr) ? arr : [];
    }

    // =========================================================================
    // 1. MESIN KALKULASI SALDO, BULAN BERJALAN, & BATAS AKTIVITAS
    // =========================================================================
    function computeUserStarsStats(userId, targetMonth) {
        var ym = targetMonth || currentMonthISO();
        var logs = getLogs().filter(function(l) { return l && l.userId === userId; });
        var reds = getRedemptions().filter(function(r) { return r && r.userId === userId; });

        var totalEarned = 0;
        var totalDeducted = 0;
        var monthEarned = 0;
        var monthDeducted = 0;

        logs.forEach(function(l) {
            var pts = Number(l.points) || 0;
            if (pts >= 0) totalEarned += pts;
            else totalDeducted += Math.abs(pts);

            if ((l.bulan || String(l.tanggal || "").slice(0, 7)) === ym) {
                if (pts >= 0) monthEarned += pts;
                else monthDeducted += Math.abs(pts);
            }
        });

        var totalApprovedSpent = 0;
        var monthClaim = null;
        var approvedCount = 0;

        reds.forEach(function(r) {
            if (r.status === "approved") {
                totalApprovedSpent += (Number(r.cost) || 0);
                approvedCount++;
            }
            if ((r.bulan || String(r.tanggal || "").slice(0, 7)) === ym && (r.status === "approved" || r.status === "pending")) {
                monthClaim = r;
            }
        });

        var balance = (totalEarned - totalDeducted) - totalApprovedSpent;
        var monthNet = monthEarned - monthDeducted;

        return {
            balance: balance,
            totalEarned: totalEarned,
            totalDeducted: totalDeducted,
            totalApprovedSpent: totalApprovedSpent,
            monthEarned: monthEarned,
            monthDeducted: monthDeducted,
            monthNet: monthNet,
            monthClaim: monthClaim,
            approvedCount: approvedCount,
            logs: logs,
            redemptions: reds
        };
    }

    function countActivityInMonth(userId, activityId, ym) {
        return getLogs().filter(function(l) {
            return l && l.userId === userId && l.activityId === activityId && (l.bulan || String(l.tanggal || "").slice(0, 7)) === ym;
        }).length;
    }

    function getRoleLabel(role) {
        var map = { manager: "Manager", admin: "Admin", fulltimer: "Fulltimer", tutor: "Tutor" };
        return map[role] || role || "Karyawan";
    }

    // =========================================================================
    // 2. CSS KHUSUS MODUL TRIKA STARS
    // =========================================================================
    function injectStyles() {
        if (document.getElementById("ts-trika-stars-css")) return;
        var st = document.createElement("style");
        st.id = "ts-trika-stars-css";
        st.textContent =
            ".ts-stars-hero { background:linear-gradient(135deg, #4A2B13 0%, #7A461C 58%, #E67E17 100%); color:#FFF9F2; border-radius:16px; padding:20px 22px; margin-bottom:16px; box-shadow:var(--ts-shadow-md); display:flex; justify-content:space-between; align-items:center; gap:16px; flex-wrap:wrap; }" +
            ".ts-stars-hero-val { font-family:var(--ts-font-display); font-size:36px; font-weight:700; color:#FBC02D; line-height:1.05; }" +
            ".ts-stars-kpi-grid { display:grid; grid-template-columns:repeat(3, minmax(0, 1fr)); gap:12px; margin-bottom:16px; }" +
            ".ts-stars-kpi { background:#FFFFFF; border:1.5px solid var(--ts-border); border-radius:14px; padding:14px 16px; box-shadow:var(--ts-shadow-sm); }" +
            ".ts-stars-kpi-lbl { font-size:11.5px; font-weight:700; color:var(--ts-muted); text-transform:uppercase; letter-spacing:0.4px; }" +
            ".ts-stars-kpi-num { font-family:var(--ts-font-display); font-size:26px; font-weight:700; color:var(--ts-brown-dark); margin-top:4px; }" +
            ".ts-stars-tabs { display:flex; gap:7px; flex-wrap:wrap; margin-bottom:16px; }" +
            ".ts-stars-tab { border:1.5px solid var(--ts-border); background:#FFFFFF; color:var(--ts-brown); border-radius:999px; padding:8px 15px; font-family:var(--ts-font-body); font-size:12.5px; font-weight:700; cursor:pointer; display:inline-flex; align-items:center; gap:6px; transition:0.15s; }" +
            ".ts-stars-tab:hover { border-color:var(--ts-orange); background:var(--ts-cream); }" +
            ".ts-stars-tab.active { background:var(--ts-brown); color:#FFFFFF; border-color:var(--ts-brown); }" +
            ".ts-stars-reward-grid { display:grid; grid-template-columns:repeat(auto-fill, minmax(230px, 1fr)); gap:12px; }" +
            ".ts-stars-rew-card { background:#FFFFFF; border:1.5px solid var(--ts-border); border-radius:14px; padding:15px; display:flex; flex-direction:column; justify-content:space-between; gap:10px; transition:0.15s; }" +
            ".ts-stars-rew-card.can-claim { border-color:#1D9A78; background:#FAFFFD; box-shadow:0 4px 14px rgba(29,154,120,0.12); }" +
            ".ts-stars-prog-track { width:100%; height:10px; background:#EADBC8; border-radius:999px; overflow:hidden; margin-top:6px; }" +
            ".ts-stars-prog-fill { height:100%; background:linear-gradient(90deg, #F58A1F, #FBC02D); border-radius:999px; transition:width 0.3s ease; }" +
            ".ts-stars-pts-pos { display:inline-block; padding:2px 9px; border-radius:999px; background:#DCFCE7; color:#15803D; font-weight:800; font-size:12px; }" +
            ".ts-stars-pts-neg { display:inline-block; padding:2px 9px; border-radius:999px; background:#FEE2E2; color:#B91C1C; font-weight:800; font-size:12px; }" +
            ".ts-stars-mgr-grid { display:grid; grid-template-columns:1.1fr 1fr; gap:14px; margin-bottom:16px; }" +
            "@media (max-width: 820px) { .ts-stars-kpi-grid { grid-template-columns:1fr; } .ts-stars-mgr-grid { grid-template-columns:1fr; } }";
        document.head.appendChild(st);
    }

    // =========================================================================
    // 3. VIEW 1: DASHBOARD PRIBADI & KATALOG HADIAH (SEMUA KARYAWAN)
    // =========================================================================
    function renderMyStarsView(user) {
        var uid = getUserId(user);
        var ym = currentMonthISO();
        var stats = computeUserStarsStats(uid, ym);
        var cfg = getConfig();
        var rewards = (cfg.rewards || []).slice().sort(function(a, b) { return (Number(a.stars) || 0) - (Number(b.stars) || 0); });

        var nextReward = rewards.find(function(r) { return stats.balance < (Number(r.stars) || 0); }) || rewards[rewards.length - 1];
        var progPct = nextReward ? Math.max(0, Math.min(100, Math.round((Math.max(0, stats.balance) / Math.max(1, Number(nextReward.stars) || 1)) * 100))) : 100;
        var kurang = nextReward ? Math.max(0, (Number(nextReward.stars) || 0) - stats.balance) : 0;

        var claimBannerHtml = "";
        if (stats.monthClaim) {
            if (stats.monthClaim.status === "pending") {
                claimBannerHtml =
                    '<div style="background:#FFF8E1; border:1.5px solid #F59E0B; border-radius:12px; padding:11px 14px; margin-bottom:14px; font-size:12.5px; color:#92400E;">' +
                        '⏳ <b>Menunggu Persetujuan Manager:</b> Permintaan tukar <b>' + esc(stats.monthClaim.rewardTitle) + '</b> (' + stats.monthClaim.cost + ' Stars) pada ' + esc(stats.monthClaim.tanggal) + ' sedang ditinjau. Anda tidak dapat mengajukan penukaran kedua di bulan ' + esc(formatMonthLabel(ym)) + '.' +
                    '</div>';
            } else if (stats.monthClaim.status === "approved") {
                claimBannerHtml =
                    '<div style="background:#E6F7F1; border:1.5px solid #1D9A78; border-radius:12px; padding:11px 14px; margin-bottom:14px; font-size:12.5px; color:#0E5A45;">' +
                        '✅ <b>Redemption Bulan ' + esc(formatMonthLabel(ym)) + ' Sudah Digunakan:</b> ' + esc(stats.monthClaim.rewardTitle) + ' (' + stats.monthClaim.cost + ' Stars). Sisa Stars Anda tetap tersimpan dan kesempatan klaim berikutnya terbuka pada bulan depan.' +
                    '</div>';
            }
        }

        var rewardCardsHtml = rewards.map(function(r) {
            var cost = Number(r.stars) || 0;
            var enough = stats.balance >= cost;
            var lockedMonth = Boolean(stats.monthClaim);
            var canClaim = enough && !lockedMonth;

            var btnHtml = "";
            if (lockedMonth) {
                btnHtml = '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm ts-w-full" disabled>🔒 Jatah Bulan Ini Terpakai</button>';
            } else if (enough) {
                btnHtml = '<button type="button" class="ts-btn ts-btn-success ts-btn-sm ts-w-full" onclick="window.tsTrikaStars.requestRedemption(\'' + escJs(r.id) + '\')">🎁 Ajukan Penukaran</button>';
            } else {
                btnHtml = '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm ts-w-full" disabled>Kurang ' + (cost - stats.balance) + ' Stars</button>';
            }

            return '<div class="ts-stars-rew-card' + (canClaim ? ' can-claim' : '') + '">' +
                '<div>' +
                    '<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:6px;">' +
                        '<span style="font-size:26px;">' + esc(r.icon || "🎁") + '</span>' +
                        '<span class="ts-badge ' + (enough ? 'ts-badge-green' : 'ts-badge-orange') + '" style="font-size:11.5px;">⭐ ' + cost.toLocaleString("id-ID") + ' Stars</span>' +
                    '</div>' +
                    '<div style="font-weight:800; font-size:14px; color:var(--ts-brown-dark); line-height:1.35;">' + esc(r.title) + '</div>' +
                '</div>' +
                btnHtml +
            '</div>';
        }).join("");

        var myRedsHtml = stats.redemptions.length === 0
            ? '<div class="ts-text-muted" style="font-size:12.5px; padding:10px 0;">Belum ada riwayat penukaran hadiah.</div>'
            : '<div class="ts-table-wrap"><table class="ts-table"><thead><tr><th>Tanggal</th><th>Bulan</th><th>Hadiah</th><th>Stars</th><th>Status</th><th>Catatan</th></tr></thead><tbody>' +
                stats.redemptions.slice().reverse().map(function(r) {
                    var badge = r.status === "approved"
                        ? '<span class="ts-badge ts-badge-green">✅ Disetujui</span>'
                        : (r.status === "rejected" ? '<span class="ts-badge ts-badge-red">❌ Ditolak</span>' : '<span class="ts-badge ts-badge-orange">⏳ Menunggu</span>');
                    return '<tr>' +
                        '<td>' + esc(r.tanggal) + '</td>' +
                        '<td>' + esc(formatMonthLabel(r.bulan)) + '</td>' +
                        '<td><b>' + esc(r.rewardTitle) + '</b></td>' +
                        '<td><b>' + (Number(r.cost) || 0) + ' ⭐</b></td>' +
                        '<td>' + badge + '</td>' +
                        '<td style="font-size:12px;">' + esc(r.note || "-") + '</td>' +
                    '</tr>';
                }).join("") +
              '</tbody></table></div>';

        return '<div class="ts-stars-hero">' +
                '<div>' +
                    '<div style="font-size:12px; color:#FCE7CC; font-weight:700; letter-spacing:0.5px;">⭐ SALDO TRIKA STARS TERSEDIA</div>' +
                    '<div class="ts-stars-hero-val">' + stats.balance.toLocaleString("id-ID") + ' <span style="font-size:18px; color:#FFF9F2;">Stars</span></div>' +
                    '<div style="font-size:12.5px; color:#FCE7CC; margin-top:4px;">Halo, <b>' + esc(user.nama) + '</b> (' + esc(getRoleLabel(user.role)) + ') • Sisa Stars tidak hangus &amp; otomatis ditabung.</div>' +
                '</div>' +
                '<div style="display:flex; flex-direction:column; gap:6px; align-items:flex-end;">' +
                    '<button type="button" class="ts-btn ts-btn-gold ts-btn-sm" onclick="window.tsTrikaStars.openRulesModal()">📘 Panduan &amp; Daftar Poin</button>' +
                    '<span style="font-size:11.5px; color:#FCE7CC;">Batas penukaran: Maks. <b>1× / bulan kalender</b></span>' +
                '</div>' +
            '</div>' +

            '<div class="ts-stars-kpi-grid">' +
                '<div class="ts-stars-kpi">' +
                    '<div class="ts-stars-kpi-lbl">Perolehan ' + esc(formatMonthLabel(ym)) + '</div>' +
                    '<div class="ts-stars-kpi-num" style="color:' + (stats.monthNet >= 0 ? '#15803D' : '#B91C1C') + ';">' + (stats.monthNet >= 0 ? '+' : '') + stats.monthNet + ' ⭐</div>' +
                    '<div class="ts-text-muted" style="font-size:11.5px; margin-top:3px;">Tambah: +' + stats.monthEarned + ' • Kurang: −' + stats.monthDeducted + '</div>' +
                '</div>' +
                '<div class="ts-stars-kpi">' +
                    '<div class="ts-stars-kpi-lbl">Status Klaim Bulan Ini</div>' +
                    '<div class="ts-stars-kpi-num" style="font-size:20px;">' + (stats.monthClaim ? (stats.monthClaim.status === "approved" ? "✅ Sudah Klaim" : "⏳ Menunggu") : "🟢 Tersedia (0/1)") + '</div>' +
                    '<div class="ts-text-muted" style="font-size:11.5px; margin-top:3px;">Total klaim disetujui: ' + stats.approvedCount + '×</div>' +
                '</div>' +
                '<div class="ts-stars-kpi">' +
                    '<div class="ts-stars-kpi-lbl">Target Berikutnya</div>' +
                    '<div style="font-size:13px; font-weight:800; color:var(--ts-brown-dark); margin-top:5px;">' + esc(nextReward ? nextReward.title : "Semua tier tercapai") + '</div>' +
                    '<div class="ts-stars-prog-track"><div class="ts-stars-prog-fill" style="width:' + progPct + '%;"></div></div>' +
                    '<div class="ts-text-muted" style="font-size:11px; margin-top:4px;">' + (kurang > 0 ? ('Kurang <b>' + kurang + ' Stars</b> lagi (' + progPct + '%)') : '🎉 Saldo sudah cukup untuk diklaim!') + '</div>' +
                '</div>' +
            '</div>' +

            claimBannerHtml +

            '<div class="ts-card" style="margin-bottom:16px;">' +
                '<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:12px;">' +
                    '<div><h3 style="margin:0; font-size:16.5px;">🎁 Katalog Hadiah Trika Stars</h3><div class="ts-text-muted" style="font-size:12px;">Pilih 1 hadiah tertinggi sesuai saldo Anda, atau tabung terus untuk hadiah lebih besar.</div></div>' +
                    '<span class="ts-badge ts-badge-brown">Mulai 150 Stars</span>' +
                '</div>' +
                '<div class="ts-stars-reward-grid">' + rewardCardsHtml + '</div>' +
            '</div>' +

            '<div class="ts-card">' +
                '<h3 style="margin:0 0 10px; font-size:16px;">🧾 Riwayat Redemption Saya</h3>' +
                myRedsHtml +
            '</div>';
    }

    // =========================================================================
    // 4. VIEW 2: RIWAYAT PENAMBAHAN & PENGURANGAN STARS PRIBADI
    // =========================================================================
    function renderMyHistoryView(user) {
        var uid = getUserId(user);
        var ymFilter = _filterMonth || "";
        var logs = getLogs().filter(function(l) {
            if (!l || l.userId !== uid) return false;
            if (ymFilter && (l.bulan || String(l.tanggal || "").slice(0, 7)) !== ymFilter) return false;
            return true;
        }).slice().reverse();

        var rows = logs.map(function(l) {
            var pts = Number(l.points) || 0;
            return '<tr>' +
                '<td>' + esc(l.tanggal) + '</td>' +
                '<td><span class="ts-badge ts-badge-brown" style="font-size:10px;">' + esc(l.kategori || "-") + '</span></td>' +
                '<td><b>' + esc(l.label) + '</b>' + (l.note ? '<div class="ts-text-muted" style="font-size:11.5px;">' + esc(l.note) + '</div>' : '') + '</td>' +
                '<td><span class="' + (pts >= 0 ? 'ts-stars-pts-pos' : 'ts-stars-pts-neg') + '">' + (pts >= 0 ? '+' : '') + pts + ' ⭐</span></td>' +
                '<td style="font-size:12px;">' + esc(l.createdBy || "Manager") + '</td>' +
            '</tr>';
        }).join("");

        return '<div class="ts-card">' +
            '<div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; margin-bottom:12px;">' +
                '<div><h3 style="margin:0; font-size:16.5px;">📜 Riwayat Mutasi Trika Stars Saya</h3><div class="ts-text-muted" style="font-size:12px;">Seluruh catatan penambahan dan pengurangan Stars yang diverifikasi Manager.</div></div>' +
                '<div style="display:flex; gap:6px; align-items:center;">' +
                    '<input type="month" class="ts-input" style="width:auto; padding:6px 10px;" value="' + esc(ymFilter) + '" onchange="window.tsTrikaStars.setMonthFilter(this.value)">' +
                    (ymFilter ? '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsTrikaStars.setMonthFilter(\'\')">Semua Bulan</button>' : '') +
                '</div>' +
            '</div>' +
            (rows
                ? '<div class="ts-table-wrap"><table class="ts-table"><thead><tr><th>Tanggal</th><th>Kategori</th><th>Aktivitas &amp; Catatan</th><th>Poin</th><th>Dicatat Oleh</th></tr></thead><tbody>' + rows + '</tbody></table></div>'
                : '<div class="portal-empty-box">Belum ada catatan penambahan atau pengurangan Stars' + (ymFilter ? (' pada bulan ' + esc(formatMonthLabel(ymFilter))) : '') + '.</div>') +
        '</div>';
    }

    // =========================================================================
    // 5. VIEW 3 (KHUSUS MANAGER): PANTAU TIM & INPUT / KOREKSI STARS
    // =========================================================================
    function renderManagerMonitorView() {
        if (!isManager()) return '<div class="portal-empty-box">🔒 Halaman ini hanya dapat diakses oleh Manager.</div>';

        var emps = getEmployees();
        var cfg = getConfig();
        var acts = cfg.activities || [];
        var ymView = _filterMonth || currentMonthISO();
        var inpDate = _selectedInputDate || todayISO();
        var inpYm = inpDate.slice(0, 7);

        if (!_selectedInputUser && emps[0]) _selectedInputUser = getUserId(emps[0]);
        if (!_selectedInputAct && acts[0]) _selectedInputAct = acts[0].id;

        var empOpts = emps.map(function(e) {
            var id = getUserId(e);
            return '<option value="' + esc(id) + '"' + (id === _selectedInputUser ? " selected" : "") + '>' + esc(e.nama + " (" + getRoleLabel(e.role) + ")") + '</option>';
        }).join("");

        var actOpts = acts.map(function(a) {
            var p = Number(a.points) || 0;
            var sign = p >= 0 ? ("+" + p) : String(p);
            var cap = a.maxPerMonth > 0 ? (" [maks " + a.maxPerMonth + "x/bln]") : "";
            return '<option value="' + esc(a.id) + '"' + (a.id === _selectedInputAct ? " selected" : "") + '>' + esc("[" + sign + " ⭐] " + a.label + cap) + '</option>';
        }).join("");

        var selActObj = acts.find(function(a) { return a.id === _selectedInputAct; }) || acts[0];
        var usedThisMonth = (selActObj && _selectedInputUser) ? countActivityInMonth(_selectedInputUser, selActObj.id, inpYm) : 0;
        var capReached = Boolean(selActObj && selActObj.maxPerMonth > 0 && usedThisMonth >= selActObj.maxPerMonth);

        var capHintHtml = selActObj
            ? '<div style="padding:8px 11px; border-radius:9px; font-size:12px; font-weight:700; margin-bottom:10px; background:' + (capReached ? '#FEE2E2; color:#B91C1C; border:1px solid #FCA5A5;' : '#FFF8EC; color:#7A461C; border:1px solid #F3D1A8;') + '">' +
                (selActObj.maxPerMonth > 0
                    ? (capReached
                        ? ('⚠️ Batas bulanan tercapai (' + usedThisMonth + '/' + selActObj.maxPerMonth + ' kali di ' + esc(formatMonthLabel(inpYm)) + '). Aktivitas ini tidak bisa ditambahkan lagi bulan ini.')
                        : ('📊 Pemakaian bulan ' + esc(formatMonthLabel(inpYm)) + ': <b>' + usedThisMonth + ' / ' + selActObj.maxPerMonth + ' kali</b> • ' + esc(selActObj.note || "")))
                    : ('ℹ️ ' + esc(selActObj.note || "Tanpa batas jumlah bulanan") + ' • Tercatat ' + usedThisMonth + '× di ' + esc(formatMonthLabel(inpYm)))) +
              '</div>'
            : '';

        // Rekap seluruh karyawan
        var teamRows = emps.map(function(e) {
            var id = getUserId(e);
            var st = computeUserStarsStats(id, ymView);
            return '<tr>' +
                '<td><b>' + esc(e.nama) + '</b><div class="ts-text-muted" style="font-size:11px;">' + esc(getRoleLabel(e.role)) + '</div></td>' +
                '<td><strong style="font-size:15px; color:var(--ts-brown-dark);">⭐ ' + st.balance + '</strong></td>' +
                '<td><span class="' + (st.monthNet >= 0 ? 'ts-stars-pts-pos' : 'ts-stars-pts-neg') + '">' + (st.monthNet >= 0 ? '+' : '') + st.monthNet + '</span></td>' +
                '<td style="font-size:12px;">' + (st.monthClaim ? (st.monthClaim.status === "approved" ? '✅ ' + esc(st.monthClaim.rewardTitle) : '⏳ Pending') : '<span class="ts-text-muted">Belum klaim</span>') + '</td>' +
            '</tr>';
        }).join("");

        // Log tim terbaru
        var filterEmpOpts = '<option value="ALL">Semua Karyawan</option>' + emps.map(function(e) {
            var id = getUserId(e);
            return '<option value="' + esc(id) + '"' + (id === _filterUser ? " selected" : "") + '>' + esc(e.nama) + '</option>';
        }).join("");

        var teamLogs = getLogs().filter(function(l) {
            if (!l) return false;
            if (_filterUser !== "ALL" && l.userId !== _filterUser) return false;
            if (_filterMonth && (l.bulan || String(l.tanggal || "").slice(0, 7)) !== _filterMonth) return false;
            return true;
        }).slice().reverse();

        var logRows = teamLogs.slice(0, 60).map(function(l) {
            var pts = Number(l.points) || 0;
            return '<tr>' +
                '<td>' + esc(l.tanggal) + '</td>' +
                '<td><b>' + esc(l.userName) + '</b></td>' +
                '<td>' + esc(l.label) + (l.note ? '<div class="ts-text-muted" style="font-size:11px;">' + esc(l.note) + '</div>' : '') + '</td>' +
                '<td><span class="' + (pts >= 0 ? 'ts-stars-pts-pos' : 'ts-stars-pts-neg') + '">' + (pts >= 0 ? '+' : '') + pts + ' ⭐</span></td>' +
                '<td><button type="button" class="ts-btn ts-btn-danger ts-btn-xs" onclick="window.tsTrikaStars.deleteLog(\'' + escJs(l.id) + '\')" title="Hapus entri ini">🗑️</button></td>' +
            '</tr>';
        }).join("");

        return '<div class="ts-stars-mgr-grid">' +
            '<div class="ts-card">' +
                '<h3 style="margin:0 0 10px; font-size:16px;">✍️ Catat Penambahan / Pengurangan Stars</h3>' +
                '<form onsubmit="window.tsTrikaStars.submitStarLog(event)">' +
                    '<div class="ts-form-group"><label class="ts-label">Pilih Karyawan *</label><select id="ts-st-emp" class="ts-select" onchange="window.tsTrikaStars.onInputMetaChange()">' + empOpts + '</select></div>' +
                    '<div class="ts-form-group"><label class="ts-label">Tanggal Kejadian *</label><input type="date" id="ts-st-date" class="ts-input" value="' + esc(inpDate) + '" required onchange="window.tsTrikaStars.onInputMetaChange()"></div>' +
                    '<div class="ts-form-group"><label class="ts-label">Jenis Aktivitas / Penilaian *</label><select id="ts-st-act" class="ts-select" onchange="window.tsTrikaStars.onInputMetaChange()">' + actOpts + '</select></div>' +
                    capHintHtml +
                    '<div class="ts-form-group"><label class="ts-label">Catatan / Keterangan Verifikasi (Opsional)</label><input type="text" id="ts-st-note" class="ts-input" placeholder="Misal: Gantikan kelas SD 4 jam 16.00 / Terlambat 15 menit"></div>' +
                    '<button type="submit" class="ts-btn ts-btn-primary ts-w-full" ' + (capReached ? 'disabled' : '') + '>💾 Simpan Catatan Stars</button>' +
                '</form>' +
            '</div>' +

            '<div class="ts-card">' +
                '<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:10px;">' +
                    '<h3 style="margin:0; font-size:16px;">📊 Rekap Saldo Semua Karyawan</h3>' +
                    '<span class="ts-badge ts-badge-orange">' + esc(formatMonthLabel(ymView)) + '</span>' +
                '</div>' +
                '<div class="ts-table-wrap"><table class="ts-table"><thead><tr><th>Karyawan</th><th>Saldo</th><th>Bulan Ini</th><th>Klaim</th></tr></thead><tbody>' +
                    (teamRows || '<tr><td colspan="4" class="ts-text-center ts-text-muted">Belum ada data karyawan.</td></tr>') +
                '</tbody></table></div>' +
            '</div>' +
        '</div>' +

        '<div class="ts-card">' +
            '<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:12px;">' +
                '<h3 style="margin:0; font-size:16px;">📋 Log Mutasi Stars Seluruh Tim (' + teamLogs.length + ')</h3>' +
                '<div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">' +
                    '<select class="ts-select" style="width:auto; padding:6px 10px;" onchange="window.tsTrikaStars.setUserFilter(this.value)">' + filterEmpOpts + '</select>' +
                    '<input type="month" class="ts-input" style="width:auto; padding:6px 10px;" value="' + esc(_filterMonth) + '" onchange="window.tsTrikaStars.setMonthFilter(this.value)">' +
                    (_filterMonth ? '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsTrikaStars.setMonthFilter(\'\')">Reset Bulan</button>' : '') +
                '</div>' +
            '</div>' +
            (logRows
                ? '<div class="ts-table-wrap"><table class="ts-table"><thead><tr><th>Tanggal</th><th>Karyawan</th><th>Aktivitas</th><th>Poin</th><th>Aksi</th></tr></thead><tbody>' + logRows + '</tbody></table></div>'
                : '<div class="portal-empty-box">Belum ada log mutasi Stars pada filter ini.</div>') +
        '</div>';
    }

    // =========================================================================
    // 6. VIEW 4 (KHUSUS MANAGER): APPROVAL KLAIM REDEMPTION
    // =========================================================================
    function renderManagerApprovalView() {
        if (!isManager()) return '<div class="portal-empty-box">🔒 Halaman ini hanya dapat diakses oleh Manager.</div>';

        var reds = getRedemptions().slice().reverse();
        var pendingList = reds.filter(function(r) { return r && r.status === "pending"; });
        var doneList = reds.filter(function(r) { return r && r.status !== "pending"; });

        var pendingHtml = pendingList.length === 0
            ? '<div class="ts-text-muted" style="font-size:13px; padding:10px 0;">✅ Tidak ada permintaan penukaran hadiah yang menunggu persetujuan.</div>'
            : pendingList.map(function(r) {
                var st = computeUserStarsStats(r.userId, r.bulan);
                return '<div style="display:flex; justify-content:space-between; align-items:center; gap:12px; flex-wrap:wrap; background:#FFFBF2; border:1.5px solid #F59E0B; border-radius:12px; padding:12px 14px; margin-bottom:10px;">' +
                    '<div>' +
                        '<div style="font-weight:800; font-size:14.5px; color:var(--ts-brown-dark);">' + esc(r.userName) + ' ➔ ' + esc(r.rewardTitle) + '</div>' +
                        '<div class="ts-text-muted" style="font-size:12px; margin-top:2px;">Diajukan: ' + esc(r.tanggal) + ' (' + esc(formatMonthLabel(r.bulan)) + ') • Harga: <b>' + r.cost + ' Stars</b> • Saldo saat ini: <b>' + st.balance + ' Stars</b></div>' +
                    '</div>' +
                    '<div style="display:flex; gap:6px;">' +
                        '<button type="button" class="ts-btn ts-btn-success ts-btn-sm" onclick="window.tsTrikaStars.reviewRedemption(\'' + escJs(r.id) + '\',\'approved\')">✅ Setujui &amp; Potong Saldo</button>' +
                        '<button type="button" class="ts-btn ts-btn-danger ts-btn-sm" onclick="window.tsTrikaStars.reviewRedemption(\'' + escJs(r.id) + '\',\'rejected\')">❌ Tolak</button>' +
                    '</div>' +
                '</div>';
            }).join("");

        var doneRows = doneList.map(function(r) {
            var badge = r.status === "approved"
                ? '<span class="ts-badge ts-badge-green">✅ Disetujui</span>'
                : '<span class="ts-badge ts-badge-red">❌ Ditolak</span>';
            return '<tr>' +
                '<td>' + esc(r.tanggal) + '</td>' +
                '<td><b>' + esc(r.userName) + '</b></td>' +
                '<td>' + esc(r.rewardTitle) + '</td>' +
                '<td><b>' + r.cost + ' ⭐</b></td>' +
                '<td>' + badge + '</td>' +
                '<td style="font-size:12px;">' + esc(r.note || "-") + '</td>' +
            '</tr>';
        }).join("");

        return '<div class="ts-card" style="margin-bottom:16px;">' +
                '<h3 style="margin:0 0 10px; font-size:16.5px;">⏳ Menunggu Persetujuan Manager (' + pendingList.length + ')</h3>' +
                pendingHtml +
            '</div>' +
            '<div class="ts-card">' +
                '<h3 style="margin:0 0 10px; font-size:16px;">📜 Riwayat Persetujuan Redemption</h3>' +
                (doneRows
                    ? '<div class="ts-table-wrap"><table class="ts-table"><thead><tr><th>Tanggal</th><th>Karyawan</th><th>Hadiah</th><th>Stars</th><th>Status</th><th>Catatan</th></tr></thead><tbody>' + doneRows + '</tbody></table></div>'
                    : '<div class="ts-text-muted" style="font-size:12.5px;">Belum ada riwayat persetujuan.</div>') +
            '</div>';
    }

    // =========================================================================
    // 7. VIEW 5 (KHUSUS MANAGER): PENGATURAN KATALOG & ATURAN POIN
    // =========================================================================
    function renderManagerSettingsView() {
        if (!isManager()) return '<div class="portal-empty-box">🔒 Pengaturan hanya dapat diakses oleh Manager.</div>';
        var cfg = getConfig();

        var rewRows = (cfg.rewards || []).slice().sort(function(a, b) { return a.stars - b.stars; }).map(function(r) {
            return '<tr>' +
                '<td>' + esc(r.icon || "🎁") + ' <b>' + esc(r.title) + '</b></td>' +
                '<td><span class="ts-badge ts-badge-orange">⭐ ' + r.stars + '</span></td>' +
                '<td>' + fmtRp(r.nominal) + '</td>' +
                '<td><button type="button" class="ts-btn ts-btn-danger ts-btn-xs" onclick="window.tsTrikaStars.deleteReward(\'' + escJs(r.id) + '\')">🗑️</button></td>' +
            '</tr>';
        }).join("");

        var actRows = (cfg.activities || []).map(function(a) {
            var p = Number(a.points) || 0;
            return '<tr>' +
                '<td style="font-size:11.5px;">' + esc(a.kategori) + '</td>' +
                '<td><b>' + esc(a.label) + '</b><div class="ts-text-muted" style="font-size:11px;">' + esc(a.note || "") + '</div></td>' +
                '<td><span class="' + (p >= 0 ? 'ts-stars-pts-pos' : 'ts-stars-pts-neg') + '">' + (p >= 0 ? '+' : '') + p + '</span></td>' +
                '<td>' + (a.maxPerMonth > 0 ? (a.maxPerMonth + '× / bln') : 'Tanpa batas') + '</td>' +
                '<td><button type="button" class="ts-btn ts-btn-danger ts-btn-xs" onclick="window.tsTrikaStars.deleteActivity(\'' + escJs(a.id) + '\')">🗑️</button></td>' +
            '</tr>';
        }).join("");

        return '<div style="display:flex; justify-content:flex-end; margin-bottom:12px;">' +
                '<button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsTrikaStars.resetDefaultConfig()">↺ Reset Aturan &amp; Katalog ke Default</button>' +
            '</div>' +

            '<div class="ts-card" style="margin-bottom:16px;">' +
                '<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:10px;">' +
                    '<h3 style="margin:0; font-size:16px;">🎁 Pengaturan Katalog Hadiah</h3>' +
                    '<button type="button" class="ts-btn ts-btn-primary ts-btn-xs" onclick="window.tsTrikaStars.openAddRewardModal()">➕ Tambah Hadiah</button>' +
                '</div>' +
                '<div class="ts-table-wrap"><table class="ts-table"><thead><tr><th>Nama Hadiah</th><th>Harga Stars</th><th>Nilai Nominal</th><th>Aksi</th></tr></thead><tbody>' + rewRows + '</tbody></table></div>' +
            '</div>' +

            '<div class="ts-card">' +
                '<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:10px;">' +
                    '<h3 style="margin:0; font-size:16px;">⭐ Pengaturan Daftar Aktivitas &amp; Bobot Poin</h3>' +
                    '<button type="button" class="ts-btn ts-btn-primary ts-btn-xs" onclick="window.tsTrikaStars.openAddActivityModal()">➕ Tambah Aktivitas</button>' +
                '</div>' +
                '<div class="ts-table-wrap"><table class="ts-table"><thead><tr><th>Kategori</th><th>Aktivitas</th><th>Poin</th><th>Batas/Bulan</th><th>Aksi</th></tr></thead><tbody>' + actRows + '</tbody></table></div>' +
            '</div>';
    }

    // =========================================================================
    // 8. CONTROLLER AKSI window.tsTrikaStars
    // =========================================================================
    function rerender() {
        var cont = document.getElementById("portal-main-content");
        if (cont && window.tsApp && window.tsApp.getActiveTab() === "trika-stars") {
            window.renderTabTrikaStars(cont);
        }
    }

    window.tsTrikaStars = {
        setSubTab: function(tab) {
            if (tab.indexOf("mgr-") === 0 && !isManager()) return;
            _activeSubTab = tab;
            rerender();
        },
        setMonthFilter: function(val) { _filterMonth = val || ""; rerender(); },
        setUserFilter: function(val) { _filterUser = val || "ALL"; rerender(); },

        onInputMetaChange: function() {
            var eEl = document.getElementById("ts-st-emp");
            var aEl = document.getElementById("ts-st-act");
            var dEl = document.getElementById("ts-st-date");
            if (eEl) _selectedInputUser = eEl.value;
            if (aEl) _selectedInputAct = aEl.value;
            if (dEl) _selectedInputDate = dEl.value;
            rerender();
        },

        // Ajukan Penukaran Hadiah (Semua Karyawan, maks 1x per bulan kalender)
        requestRedemption: function(rewardId) {
            var user = getCurrentUser();
            if (!user) return;
            var uid = getUserId(user);
            var ym = currentMonthISO();
            var cfg = getConfig();
            var rew = (cfg.rewards || []).find(function(r) { return r.id === rewardId; });
            if (!rew) return;

            var st = computeUserStarsStats(uid, ym);
            if (st.monthClaim) {
                window.tsApp.toast("Anda sudah menggunakan jatah 1× redemption untuk bulan " + formatMonthLabel(ym) + ".", "error");
                return;
            }
            if (st.balance < (Number(rew.stars) || 0)) {
                window.tsApp.toast("Saldo Stars belum mencukupi untuk hadiah ini.", "error");
                return;
            }

            window.tsApp.dialog("confirm", "🎁 Ajukan Penukaran Trika Stars?",
                "Tukar " + rew.stars + " Stars dengan \"" + rew.title + "\"?\n\nAturan: Maksimal 1× redemption per bulan kalender. Saldo akan dipotong setelah disetujui oleh Manager.", "",
                function(ok) {
                    if (!ok) return;
                    var reds = getRedemptions();
                    reds.push({
                        id: "red_" + Date.now(),
                        userId: uid,
                        userName: user.nama,
                        bulan: ym,
                        tanggal: todayISO(),
                        rewardId: rew.id,
                        rewardTitle: rew.title,
                        cost: Number(rew.stars) || 0,
                        status: "pending",
                        note: "",
                        reviewedBy: "",
                        reviewedAt: "",
                        createdAt: Date.now()
                    });
                    window.tsDB.set("trikaStarsRedemptions", reds);
                    window.tsApp.toast("✅ Permintaan penukaran dikirim ke Manager!", "success");
                    rerender();
                }
            );
        },

        // Input Penambahan / Pengurangan Stars (KHUSUS MANAGER)
        submitStarLog: function(e) {
            e.preventDefault();
            if (!isManager()) return;
            var mgr = getCurrentUser();
            var empId = (document.getElementById("ts-st-emp") || {}).value;
            var tgl = (document.getElementById("ts-st-date") || {}).value || todayISO();
            var actId = (document.getElementById("ts-st-act") || {}).value;
            var note = ((document.getElementById("ts-st-note") || {}).value || "").trim();

            var emp = getEmployees().find(function(u) { return getUserId(u) === empId; });
            var act = (getConfig().activities || []).find(function(a) { return a.id === actId; });
            if (!emp || !act) return;

            var ym = tgl.slice(0, 7);
            if (act.maxPerMonth > 0) {
                var used = countActivityInMonth(empId, act.id, ym);
                if (used >= act.maxPerMonth) {
                    window.tsApp.toast("Batas bulanan aktivitas ini (" + act.maxPerMonth + "×/bln) sudah tercapai untuk " + emp.nama + ".", "error");
                    return;
                }
            }

            var logs = getLogs();
            logs.push({
                id: "stlog_" + Date.now() + "_" + Math.floor(Math.random() * 999),
                userId: empId,
                userName: emp.nama,
                bulan: ym,
                tanggal: tgl,
                activityId: act.id,
                label: act.label,
                kategori: act.kategori,
                points: Number(act.points) || 0,
                note: note,
                createdBy: mgr ? mgr.nama : "Manager",
                createdAt: Date.now()
            });
            window.tsDB.set("trikaStarsLogs", logs);
            _selectedInputUser = empId;
            _selectedInputAct = actId;
            _selectedInputDate = tgl;
            window.tsApp.toast("✅ " + (act.points >= 0 ? "+" : "") + act.points + " Stars dicatat untuk " + emp.nama + "!", "success");
            rerender();
        },

        deleteLog: function(logId) {
            if (!isManager()) return;
            window.tsApp.dialog("confirm", "🗑️ Hapus Catatan Stars?", "Yakin ingin menghapus entri Stars ini? Saldo karyawan akan otomatis dihitung ulang.", "", function(ok) {
                if (!ok) return;
                var next = getLogs().filter(function(l) { return l && l.id !== logId; });
                window.tsDB.set("trikaStarsLogs", next);
                window.tsApp.toast("Catatan Stars dihapus.", "");
                rerender();
            });
        },

        // Persetujuan / Penolakan Redemption (KHUSUS MANAGER)
        reviewRedemption: function(redId, nextStatus) {
            if (!isManager()) return;
            var mgr = getCurrentUser();
            var reds = getRedemptions();
            var target = reds.find(function(r) { return r && r.id === redId; });
            if (!target || target.status !== "pending") return;

            if (nextStatus === "approved") {
                var st = computeUserStarsStats(target.userId, target.bulan);
                if (st.balance < (Number(target.cost) || 0)) {
                    window.tsApp.toast("Saldo " + target.userName + " (" + st.balance + " Stars) tidak cukup untuk menyetujui klaim ini.", "error");
                    return;
                }
                window.tsApp.dialog("prompt", "✅ Setujui Klaim Hadiah", "Catatan serah terima untuk " + target.userName + " (opsional):", "Hadiah diberikan", function(val) {
                    if (val === null) return;
                    target.status = "approved";
                    target.note = String(val || "").trim() || "Disetujui Manager";
                    target.reviewedBy = mgr ? mgr.nama : "Manager";
                    target.reviewedAt = todayISO();
                    window.tsDB.set("trikaStarsRedemptions", reds);
                    window.tsApp.toast("✅ Klaim disetujui & saldo dipotong " + target.cost + " Stars!", "success");
                    rerender();
                });
            } else {
                window.tsApp.dialog("prompt", "❌ Tolak Klaim Hadiah", "Tuliskan alasan penolakan (jatah klaim bulan ini akan terbuka kembali):", "", function(val) {
                    if (val === null) return;
                    target.status = "rejected";
                    target.note = String(val || "").trim() || "Ditolak Manager";
                    target.reviewedBy = mgr ? mgr.nama : "Manager";
                    target.reviewedAt = todayISO();
                    window.tsDB.set("trikaStarsRedemptions", reds);
                    window.tsApp.toast("Klaim ditolak. Saldo tidak dipotong.", "");
                    rerender();
                });
            }
        },

        // Pengaturan Katalog & Aktivitas (KHUSUS MANAGER)
        openAddRewardModal: function() {
            if (!isManager()) return;
            var html =
                '<form onsubmit="window.tsTrikaStars.saveNewReward(event)">' +
                    '<div class="ts-form-group"><label class="ts-label">Nama Hadiah *</label><input type="text" id="ts-nr-title" class="ts-input" placeholder="Contoh: Voucher Belanja Rp100.000" required></div>' +
                    '<div class="portal-form-grid">' +
                        '<div class="ts-form-group"><label class="ts-label">Harga Stars *</label><input type="number" id="ts-nr-stars" class="ts-input" min="10" required></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Nominal (Rp)</label><input type="number" id="ts-nr-nom" class="ts-input" min="0" value="0"></div>' +
                    '</div>' +
                    '<div class="ts-form-group"><label class="ts-label">Ikon Emoji</label><input type="text" id="ts-nr-ico" class="ts-input" value="🎁"></div>' +
                    '<div style="display:flex; justify-content:flex-end; gap:8px;"><button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsApp.closeModal(\'modal-ts-dynamic\')">Batal</button><button type="submit" class="ts-btn ts-btn-primary ts-btn-sm">💾 Simpan</button></div>' +
                '</form>';
            window.tsApp.openDynamicModal("➕ Tambah Hadiah Katalog", html, 480);
        },

        saveNewReward: function(e) {
            e.preventDefault();
            if (!isManager()) return;
            var title = ((document.getElementById("ts-nr-title") || {}).value || "").trim();
            var stars = parseInt((document.getElementById("ts-nr-stars") || {}).value, 10) || 0;
            var nom = parseInt((document.getElementById("ts-nr-nom") || {}).value, 10) || 0;
            var ico = ((document.getElementById("ts-nr-ico") || {}).value || "🎁").trim();
            if (!title || stars <= 0) return;
            var cfg = getConfig();
            cfg.rewards.push({ id: "rew_" + Date.now(), stars: stars, title: title, nominal: nom, icon: ico || "🎁" });
            window.tsDB.set("trikaStarsConfig", cfg);
            window.tsApp.closeModal("modal-ts-dynamic");
            window.tsApp.toast("✅ Hadiah ditambahkan!", "success");
            rerender();
        },

        deleteReward: function(id) {
            if (!isManager()) return;
            window.tsApp.dialog("confirm", "Hapus Hadiah?", "Hapus item ini dari katalog hadiah?", "", function(ok) {
                if (!ok) return;
                var cfg = getConfig();
                cfg.rewards = (cfg.rewards || []).filter(function(r) { return r.id !== id; });
                window.tsDB.set("trikaStarsConfig", cfg);
                rerender();
            });
        },

        openAddActivityModal: function() {
            if (!isManager()) return;
            var html =
                '<form onsubmit="window.tsTrikaStars.saveNewActivity(event)">' +
                    '<div class="ts-form-group"><label class="ts-label">Kategori *</label>' +
                        '<select id="ts-na-kat" class="ts-select">' +
                            '<option value="A. Kehadiran & Kedisiplinan">A. Kehadiran &amp; Kedisiplinan</option>' +
                            '<option value="B. Kebersihan & Tanggung Jawab">B. Kebersihan &amp; Tanggung Jawab</option>' +
                            '<option value="C. Kualitas Pembelajaran">C. Kualitas Pembelajaran</option>' +
                            '<option value="D. Kerja Sama & Pengembangan Diri">D. Kerja Sama &amp; Pengembangan Diri</option>' +
                            '<option value="E. Pengurangan Stars">E. Pengurangan Stars</option>' +
                        '</select>' +
                    '</div>' +
                    '<div class="ts-form-group"><label class="ts-label">Nama Aktivitas *</label><input type="text" id="ts-na-lbl" class="ts-input" required></div>' +
                    '<div class="portal-form-grid">' +
                        '<div class="ts-form-group"><label class="ts-label">Poin (+ atau −) *</label><input type="number" id="ts-na-pts" class="ts-input" required placeholder="Contoh: 3 atau -3"></div>' +
                        '<div class="ts-form-group"><label class="ts-label">Maks. per Bulan (0 = Bebas)</label><input type="number" id="ts-na-max" class="ts-input" min="0" value="0"></div>' +
                    '</div>' +
                    '<div class="ts-form-group"><label class="ts-label">Ketentuan Singkat</label><input type="text" id="ts-na-note" class="ts-input" placeholder="Contoh: Setelah verifikasi Manager"></div>' +
                    '<div style="display:flex; justify-content:flex-end; gap:8px;"><button type="button" class="ts-btn ts-btn-outline ts-btn-sm" onclick="window.tsApp.closeModal(\'modal-ts-dynamic\')">Batal</button><button type="submit" class="ts-btn ts-btn-primary ts-btn-sm">💾 Simpan</button></div>' +
                '</form>';
            window.tsApp.openDynamicModal("➕ Tambah Aktivitas Penilaian Stars", html, 520);
        },

        saveNewActivity: function(e) {
            e.preventDefault();
            if (!isManager()) return;
            var kat = (document.getElementById("ts-na-kat") || {}).value;
            var lbl = ((document.getElementById("ts-na-lbl") || {}).value || "").trim();
            var pts = parseInt((document.getElementById("ts-na-pts") || {}).value, 10);
            var max = parseInt((document.getElementById("ts-na-max") || {}).value, 10) || 0;
            var note = ((document.getElementById("ts-na-note") || {}).value || "").trim();
            if (!lbl || isNaN(pts) || pts === 0) return;
            var cfg = getConfig();
            cfg.activities.push({ id: "act_" + Date.now(), kategori: kat, label: lbl, points: pts, maxPerMonth: Math.max(0, max), note: note });
            window.tsDB.set("trikaStarsConfig", cfg);
            window.tsApp.closeModal("modal-ts-dynamic");
            window.tsApp.toast("✅ Aktivitas penilaian ditambahkan!", "success");
            rerender();
        },

        deleteActivity: function(id) {
            if (!isManager()) return;
            window.tsApp.dialog("confirm", "Hapus Aktivitas?", "Hapus aktivitas ini dari daftar aturan? (Log lama tetap aman.)", "", function(ok) {
                if (!ok) return;
                var cfg = getConfig();
                cfg.activities = (cfg.activities || []).filter(function(a) { return a.id !== id; });
                window.tsDB.set("trikaStarsConfig", cfg);
                rerender();
            });
        },

        resetDefaultConfig: function() {
            if (!isManager()) return;
            window.tsApp.dialog("confirm", "↺ Reset Pengaturan Default?", "Kembalikan katalog hadiah (150–1.500 Stars) dan daftar aktivitas ke aturan baku Trika Stars?", "", function(ok) {
                if (!ok) return;
                if (typeof window.tsDB.buildDefaultTrikaStarsConfig === "function") {
                    window.tsDB.set("trikaStarsConfig", window.tsDB.buildDefaultTrikaStarsConfig());
                    window.tsApp.toast("✅ Aturan & katalog Trika Stars dikembalikan ke default!", "success");
                    rerender();
                }
            });
        },

        openRulesModal: function() {
            var cfg = getConfig();
            var actRows = (cfg.activities || []).map(function(a) {
                var p = Number(a.points) || 0;
                return '<tr><td><b>' + esc(a.label) + '</b><div class="ts-text-muted" style="font-size:11px;">' + esc(a.kategori) + '</div></td><td><span class="' + (p >= 0 ? 'ts-stars-pts-pos' : 'ts-stars-pts-neg') + '">' + (p >= 0 ? '+' : '') + p + '</span></td><td style="font-size:12px;">' + esc(a.note || "-") + '</td></tr>';
            }).join("");

            var html =
                '<div style="background:var(--ts-cream); border:1px solid var(--ts-border); border-radius:10px; padding:10px 12px; font-size:12px; margin-bottom:12px; line-height:1.55;">' +
                    '<b>Aturan Utama Trika Stars:</b><br>' +
                    '• Maksimal <b>1× redemption per bulan kalender</b> (mulai 150 Stars).<br>' +
                    '• Stars <b>tidak hangus</b> dan sisa saldo otomatis dibawa ke bulan berikutnya.<br>' +
                    '• Izin disetujui, sakit, atau keadaan darurat yang dapat dipertanggungjawabkan tidak dikenakan pengurangan Stars.<br>' +
                    '• Satu kejadian tidak dikenakan pengurangan poin ganda.' +
                '</div>' +
                '<div class="ts-table-wrap"><table class="ts-table"><thead><tr><th>Aktivitas</th><th>Poin</th><th>Ketentuan</th></tr></thead><tbody>' + actRows + '</tbody></table></div>';
            window.tsApp.openDynamicModal("📘 Panduan & Daftar Poin Trika Stars", html, 680);
        }
    };

    // =========================================================================
    // 9. RENDERER UTAMA TAB TRIKA STARS
    // =========================================================================
    window.renderTabTrikaStars = function(container) {
        if (!container) return;
        injectStyles();

        var user = getCurrentUser();
        if (!user) {
            container.innerHTML = '<div class="portal-empty-box">Silakan login terlebih dahulu untuk membuka Trika Stars.</div>';
            return;
        }

        var mgr = isManager();
        if (!mgr && _activeSubTab.indexOf("mgr-") === 0) _activeSubTab = "my-stars";

        var pendingCount = mgr ? getRedemptions().filter(function(r) { return r && r.status === "pending"; }).length : 0;

        var tabsHtml =
            '<div class="ts-stars-tabs">' +
                '<button type="button" class="ts-stars-tab' + (_activeSubTab === "my-stars" ? " active" : "") + '" onclick="window.tsTrikaStars.setSubTab(\'my-stars\')">⭐ Dashboard &amp; Hadiah</button>' +
                '<button type="button" class="ts-stars-tab' + (_activeSubTab === "my-history" ? " active" : "") + '" onclick="window.tsTrikaStars.setSubTab(\'my-history\')">📜 Riwayat Saya</button>' +
                (mgr ? '<button type="button" class="ts-stars-tab' + (_activeSubTab === "mgr-monitor" ? " active" : "") + '" onclick="window.tsTrikaStars.setSubTab(\'mgr-monitor\')">👥 Pantau &amp; Input Tim</button>' : '') +
                (mgr ? '<button type="button" class="ts-stars-tab' + (_activeSubTab === "mgr-approval" ? " active" : "") + '" onclick="window.tsTrikaStars.setSubTab(\'mgr-approval\')">✅ Approval Klaim' + (pendingCount > 0 ? ' <span class="ts-badge ts-badge-red" style="font-size:10px;">' + pendingCount + '</span>' : '') + '</button>' : '') +
                (mgr ? '<button type="button" class="ts-stars-tab' + (_activeSubTab === "mgr-settings" ? " active" : "") + '" onclick="window.tsTrikaStars.setSubTab(\'mgr-settings\')">⚙️ Pengaturan</button>' : '') +
            '</div>';

        var bodyHtml = "";
        if (_activeSubTab === "my-history") bodyHtml = renderMyHistoryView(user);
        else if (_activeSubTab === "mgr-monitor") bodyHtml = renderManagerMonitorView();
        else if (_activeSubTab === "mgr-approval") bodyHtml = renderManagerApprovalView();
        else if (_activeSubTab === "mgr-settings") bodyHtml = renderManagerSettingsView();
        else bodyHtml = renderMyStarsView(user);

        container.innerHTML = tabsHtml + bodyHtml;
    };
})();