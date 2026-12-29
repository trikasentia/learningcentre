/* =========================================================================
   TRIKA SENTIA — VOICE OVER ENGINE PRO (100% GRATIS TANPA API KEY)
   File: modul-rb-voice.js (v3)
   - Jeda antar pemeran pada mode Dialog ditambah +0,5 detik otomatis
   - 8 Karakter Suara (4 Usia Laki-laki + 4 Usia Perempuan):
     1. Anak Kecil  2. Remaja  3. Dewasa  4. Kakek / Nenek
   - Auto-deteksi gender & usia dari nama pemeran + dropdown ganti suara
   - Nada / emosi diperjelas: Marah, Bahagia, Semangat, Sedih, Pertanyaan,
     Perintah, Tenang, Pelan/Bisik, & Netral (otomatis / manual / tag [...])
   - Render permanen ke 1 file MP3 asli -> siap Play & Download .mp3
   ========================================================================= */

(function() {
    "use strict";

    var _modeMap = {};       // slug__blockId -> "edit" | "preview"
    var _transcriptMap = {}; // slug__blockId -> boolean
    var _rateMap = {};       // slug__blockId -> number
    var _busyMap = {};       // slug__blockId -> string
    var _blobCache = {};     // blockId -> { blobUrl, ext }
    var _saveTimers = {};
    var _lamePromise = null;

    // 8 Karakter Suara (4 Usia Laki-laki & 4 Usia Perempuan)
    var VOICE_CATALOG = [
        // LAKI-LAKI
        { id: "m_anak",   gender: "M", age: "child", accent: "en-US", pitch: 1.25, tempo: 1.06, eq: "child_m",     tremolo: 0,    label: "👦 Anak Kecil — Laki-laki (Ceria & Ringan)" },
        { id: "m_remaja", gender: "M", age: "teen",  accent: "en-US", pitch: 0.90, tempo: 1.04, eq: "male_teen",   tremolo: 0,    label: "🧑 Remaja — Laki-laki (Santai & Energik)" },
        { id: "m_dewasa", gender: "M", age: "adult", accent: "en-GB", pitch: 0.77, tempo: 0.99, eq: "male_adult",  tremolo: 0,    label: "👨 Dewasa — Laki-laki (Mantap & Jelas)" },
        { id: "m_kakek",  gender: "M", age: "elder", accent: "en-AU", pitch: 0.69, tempo: 0.84, eq: "elder_male",  tremolo: 0.14, label: "👴 Kakek — Lansia Laki-laki (Berat & Pelan)" },
        // PEREMPUAN
        { id: "f_anak",   gender: "F", age: "child", accent: "en-US", pitch: 1.33, tempo: 1.07, eq: "child_f",     tremolo: 0,    label: "👧 Anak Kecil — Perempuan (Imut & Ceria)" },
        { id: "f_remaja", gender: "F", age: "teen",  accent: "en-AU", pitch: 1.11, tempo: 1.04, eq: "female_teen", tremolo: 0,    label: "👱‍♀️ Remaja — Perempuan (Cerah & Lincah)" },
        { id: "f_dewasa", gender: "F", age: "adult", accent: "en-US", pitch: 0.99, tempo: 1.00, eq: "female_adult",tremolo: 0,    label: "👩 Dewasa — Perempuan (Jelas & Ramah)" },
        { id: "f_nenek",  gender: "F", age: "elder", accent: "en-GB", pitch: 0.87, tempo: 0.83, eq: "elder_female",tremolo: 0.13, label: "👵 Nenek — Lansia Perempuan (Lembut & Pelan)" }
    ];

    var MALE_VOICES = VOICE_CATALOG.filter(function(v) { return v.gender === "M"; });
    var FEMALE_VOICES = VOICE_CATALOG.filter(function(v) { return v.gender === "F"; });

    // Urutan default saat auto-assign banyak pemeran dengan gender sama
    var MALE_AUTO_ORDER = ["m_dewasa", "m_remaja", "m_anak", "m_kakek"];
    var FEMALE_AUTO_ORDER = ["f_dewasa", "f_remaja", "f_anak", "f_nenek"];

    var MALE_NAMES = {
        robert:1, rob:1, bob:1, bobby:1, tom:1, thomas:1, ben:1, benjamin:1, john:1, johnny:1,
        jack:1, james:1, david:1, dave:1, michael:1, mike:1, daniel:1, dan:1, danny:1, matthew:1,
        matt:1, mark:1, luke:1, lucas:1, paul:1, peter:1, pete:1, kevin:1, brian:1, ryan:1,
        eric:1, adam:1, andrew:1, andy:1, chris:1, christopher:1, charles:1, charlie:1, william:1,
        will:1, bill:1, billy:1, richard:1, rick:1, joseph:1, joe:1, joey:1, george:1, edward:1,
        ed:1, henry:1, harry:1, samuel:1, sam:1, max:1, leo:1, liam:1, noah:1, oliver:1, ethan:1,
        jacob:1, jake:1, josh:1, joshua:1, nathan:1, evan:1, owen:1, dylan:1, tyler:1, jason:1,
        justin:1, brandon:1, steven:1, steve:1, frank:1, nick:1, nicholas:1, tim:1, timothy:1,
        timmy:1, tony:1, anthony:1, arthur:1, albert:1, alan:1, carl:1, donald:1, edwin:1, felix:1,
        gary:1, greg:1, hugo:1, ian:1, ivan:1, jeff:1, jerry:1, keith:1, ken:1, kyle:1, larry:1,
        martin:1, neil:1, oscar:1, patrick:1, philip:1, ray:1, roger:1, ron:1, roy:1, scott:1,
        sean:1, simon:1, ted:1, victor:1, walter:1, wayne:1, alexander:1,
        budi:1, andi:1, dika:1, dimas:1, rizky:1, rizki:1, farhan:1, farel:1, fajar:1, bayu:1,
        agung:1, arif:1, arief:1, bagus:1, bima:1, dani:1, dedi:1, doni:1, eko:1, fadli:1,
        galih:1, gilang:1, hadi:1, hendra:1, ilham:1, indra:1, irfan:1, joko:1, lukman:1,
        maulana:1, muhammad:1, naufal:1, putra:1, rafael:1, rafi:1, rahmat:1, raka:1, rama:1,
        randi:1, reza:1, ridwan:1, rio:1, roni:1, satria:1, slamet:1, surya:1, taufiq:1, teguh:1,
        wahyu:1, wisnu:1, yuda:1, yusuf:1, zaenal:1,
        mr:1, sir:1, father:1, dad:1, daddy:1, uncle:1, brother:1, boy:1, man:1, grandpa:1,
        grandfather:1, opa:1, pak:1, bapak:1, ayah:1, paman:1, kakek:1, mas:1, bang:1, tc:1
    };

    var FEMALE_NAMES = {
        cintya:1, cynthia:1, sintia:1, rose:1, rosa:1, anna:1, anne:1, ann:1, alice:1, amy:1,
        emma:1, emily:1, sarah:1, sara:1, lisa:1, laura:1, linda:1, lucy:1, lily:1, lila:1,
        luna:1, mary:1, maria:1, mia:1, maya:1, chloe:1, claire:1, clara:1, diana:1, diane:1,
        elena:1, ella:1, ellie:1, eva:1, evelyn:1, fiona:1, grace:1, hannah:1, helen:1, irene:1,
        iris:1, isabella:1, bella:1, jane:1, jennifer:1, jenny:1, jessica:1, jessie:1, julia:1,
        julie:1, kate:1, katie:1, katherine:1, kelly:1, lauren:1, leah:1, madison:1, maggie:1,
        megan:1, melissa:1, michelle:1, molly:1, nancy:1, natalie:1, nicole:1, nina:1, nora:1,
        olivia:1, paula:1, rachel:1, rebecca:1, rita:1, ruby:1, samantha:1, sandra:1, sophia:1,
        sophie:1, stella:1, susan:1, tina:1, vanessa:1, victoria:1, wendy:1, zoe:1,
        sari:1, ratna:1, alifa:1, nadia:1, alya:1, citra:1, dewi:1, putri:1, aulia:1, ayu:1,
        bunga:1, cindy:1, dinda:1, fitri:1, gita:1, hana:1, indah:1, intan:1, kartika:1,
        kirana:1, laila:1, lestari:1, mega:1, melati:1, mutia:1, nabila:1, naila:1, nella:1,
        nia:1, nilam:1, nisa:1, novia:1, nur:1, nurul:1, pratiwi:1, rahma:1, rani:1, ratih:1,
        reni:1, rina:1, rini:1, riska:1, salma:1, salsabila:1, santi:1, sekar:1, shinta:1,
        sinta:1, siti:1, sri:1, suci:1, syifa:1, tari:1, tiwi:1, ulfa:1, utami:1, vina:1,
        wati:1, widya:1, wulan:1, yani:1, yanti:1, yuni:1, zahra:1,
        ms:1, mrs:1, miss:1, mom:1, mommy:1, mother:1, aunt:1, sister:1, girl:1, woman:1,
        grandma:1, grandmother:1, oma:1, ibu:1, bu:1, bunda:1, mama:1, tante:1, nenek:1, mbak:1
    };

    // Profil DSP Emosi (pitchMul ketat agar identitas suara pemeran 100% konsisten)
    var EMOTION_PROFILES = {
        neutral:  { badge: "💬 Netral",      pitchMul: 1.00, tempoMul: 1.00, gain: 1.00, endPitchMul: 1.00, contourFrom: 0.72, pauseSec: 0.30, eqEmo: "none",         drive: 0 },
        happy:    { badge: "😄 Bahagia",     pitchMul: 1.03, tempoMul: 1.08, gain: 1.10, endPitchMul: 1.06, contourFrom: 0.68, pauseSec: 0.28, eqEmo: "bright",       drive: 0 },
        excited:  { badge: "🔥 Semangat",    pitchMul: 1.04, tempoMul: 1.13, gain: 1.18, endPitchMul: 1.08, contourFrom: 0.66, pauseSec: 0.25, eqEmo: "bright_punch", drive: 0.12 },
        angry:    { badge: "😠 Marah",       pitchMul: 0.96, tempoMul: 1.13, gain: 1.26, endPitchMul: 0.89, contourFrom: 0.68, pauseSec: 0.30, eqEmo: "angry_punch",  drive: 0.30 },
        sad:      { badge: "😢 Sedih",       pitchMul: 0.95, tempoMul: 0.80, gain: 0.80, endPitchMul: 0.90, contourFrom: 0.62, pauseSec: 0.50, eqEmo: "sad_soft",     drive: 0 },
        question: { badge: "❓ Pertanyaan",  pitchMul: 1.01, tempoMul: 1.00, gain: 1.03, endPitchMul: 1.17, contourFrom: 0.66, pauseSec: 0.34, eqEmo: "none",         drive: 0 },
        command:  { badge: "📢 Perintah",    pitchMul: 0.97, tempoMul: 1.08, gain: 1.20, endPitchMul: 0.92, contourFrom: 0.70, pauseSec: 0.32, eqEmo: "command_crisp",drive: 0.18 },
        calm:     { badge: "📖 Tenang",      pitchMul: 0.98, tempoMul: 0.90, gain: 0.94, endPitchMul: 0.98, contourFrom: 0.72, pauseSec: 0.40, eqEmo: "soft",         drive: 0 },
        whisper:  { badge: "🤫 Pelan/Bisik", pitchMul: 1.00, tempoMul: 0.87, gain: 0.56, endPitchMul: 0.98, contourFrom: 0.72, pauseSec: 0.40, eqEmo: "whisper",      drive: 0 }
    };

    function esc(s) {
        return window.tsApp ? window.tsApp.escapeHtml(s) : String(s === undefined || s === null ? "" : s)
            .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    }

    function escJs(s) {
        return window.tsApp ? window.tsApp.escapeJsStr(s) : String(s === undefined || s === null ? "" : s)
            .replace(/\\/g, "\\\\").replace(/'/g, "\\'");
    }

    function sanitizeFile(s) {
        return String(s || "voice_audio").trim().toLowerCase().replace(/[^a-z0-9_-]+/g, "_").replace(/^_+|_+$/g, "") || "voice_audio";
    }

    function getContentsMap() {
        var m = window.tsDB ? window.tsDB.get("rbContents") : {};
        return (m && typeof m === "object") ? m : {};
    }

    function getVoicePresetById(id) {
        return VOICE_CATALOG.find(function(v) { return v.id === id; }) || VOICE_CATALOG[6];
    }

    function saveBlockPatch(slug, bIdx, patchObj, doRerender) {
        var map = getContentsMap();
        var list = Array.isArray(map[slug]) ? map[slug] : [];
        if (!list[bIdx]) return;
        list[bIdx] = Object.assign({}, list[bIdx], patchObj);
        map[slug] = list;
        window.tsDB.set("rbContents", map);
        if (doRerender && window.tsRuangBelajar && typeof window.tsRuangBelajar.rerender === "function") {
            window.tsRuangBelajar.rerender();
        }
    }

    // =========================================================================
    // 1. AUTO-DETEKSI GENDER, USIA, & NADA EMOSI DARI SCRIPT
    // =========================================================================
    function detectGenderFromName(rawName) {
        var clean = String(rawName || "").trim().toLowerCase().replace(/[^a-z\s]/g, " ").replace(/\s+/g, " ").trim();
        if (!clean) return "F";
        var tokens = clean.split(" ");
        for (var i = 0; i < tokens.length; i++) {
            var tok = tokens[i];
            if (MALE_NAMES[tok]) return "M";
            if (FEMALE_NAMES[tok]) return "F";
        }
        var first = tokens[0];
        if (/(ia|ya|na|ra|la|ta|sa|ti|ni|ri|ey|ie|ah|in)$/.test(first) &&
            !/(joshua|luca|ezra|noah|elijah|jonah|isaiah|reza|raka|rama|bima|dika|yuda|indra|hendra|putra|surya|satria)$/.test(first)) {
            return "F";
        }
        if (/a$/.test(first) && first.length >= 3) return "F";
        return "M";
    }

    function detectAgeHintFromName(rawName) {
        var low = String(rawName || "").toLowerCase();
        if (/\b(grandpa|grandfather|grandma|grandmother|kakek|nenek|opa|oma|eyang|old)\b/.test(low)) return "elder";
        if (/\b(kid|child|boy|girl|little|baby|adik|dek|anak|timmy|bobby|lily|molly|leo)\b/.test(low)) return "child";
        if (/\b(teen|student|siswa|remaja|kak|kakak)\b/.test(low)) return "teen";
        if (/\b(mr|mrs|ms|miss|sir|madam|pak|bapak|bu|ibu|father|dad|mother|mom|teacher|guru|doctor|dr|uncle|aunt)\b/.test(low)) return "adult";
        return "";
    }

    function detectLineEmotion(rawText) {
        var text = String(rawText || "").trim();
        var tagKey = "";

        var tagMatch = text.match(/^\[\s*([a-zA-Z]+)\s*\]\s*/);
        if (tagMatch) {
            var rawTag = tagMatch[1].toLowerCase();
            text = text.slice(tagMatch[0].length).trim();
            if (/^(angry|marah|kesal|furious|mad|stern)$/.test(rawTag)) tagKey = "angry";
            else if (/^(excited|semangat|antusias|cheerful)$/.test(rawTag)) tagKey = "excited";
            else if (/^(happy|bahagia|senang|friendly|warm)$/.test(rawTag)) tagKey = "happy";
            else if (/^(sad|sedih|sorry|empathetic|crying)$/.test(rawTag)) tagKey = "sad";
            else if (/^(command|perintah|tegas|firm|instruction)$/.test(rawTag)) tagKey = "command";
            else if (/^(question|tanya|curious)$/.test(rawTag)) tagKey = "question";
            else if (/^(whisper|bisik|pelan|quiet)$/.test(rawTag)) tagKey = "whisper";
            else if (/^(calm|tenang|narasi|story)$/.test(rawTag)) tagKey = "calm";
            else if (/^(neutral|netral|normal)$/.test(rawTag)) tagKey = "neutral";
        }

        if (tagKey && EMOTION_PROFILES[tagKey]) {
            return { key: tagKey, profile: EMOTION_PROFILES[tagKey], cleanText: text };
        }

        var low = text.toLowerCase();
        var hasExcl = text.indexOf("!") !== -1;
        var hasQuest = text.indexOf("?") !== -1;
        var lettersOnly = text.replace(/[^a-zA-Z]/g, "");
        var isAllCapsShout = hasExcl && lettersOnly.length >= 6 && lettersOnly === lettersOnly.toUpperCase();

        var isAngry = isAllCapsShout || /\b(angry|mad|furious|shut up|stop it|get out|enough|how dare|terrible|horrible|hate|ridiculous|unacceptable|don't touch|never again|marah|kesal|diam|cukup|awas)\b/i.test(low);
        var isSad = /\b(sorry|sad|unfortunately|cry|crying|miss you|hurt|lost|broken|tired|exhausted|poor|failed|oh no|sigh|regret|afraid|worried|lonely|sedih|maaf|kasihan|kecewa)\b/i.test(low);
        var isCommand = /^(listen|look|stop|open|close|stand up|sit down|don't|do not|write|read|repeat|pay attention|be careful|come here|hurry|take|put|check|answer|remember|turn|finish|clean|tidy|please\s+(?:open|close|sit|stand|listen|read|write|be|don't)|tolong|jangan|buka|tutup|dengarkan)\b/i.test(low);
        var isExcited = hasExcl && /\b(wow|awesome|amazing|fantastic|great|yay|hooray|let's|can't wait|super|brilliant|congratulations|yes|cool|excited|incredible|hore|keren|semangat|hebat)\b/i.test(low);
        var isHappy = /\b(happy|glad|wonderful|love|thank you|thanks|good morning|good afternoon|nice to meet|fun|enjoy|smile|welcome|delighted|pleased|bahagia|senang|terima kasih)\b/i.test(low);
        var isQuestion = hasQuest || /^(what|where|when|who|why|how|do|does|did|is|are|was|were|can|could|would|will|have|has|may|shall|apakah|bagaimana|mengapa|siapa|kapan|dimana)\b/i.test(low);

        var key = "neutral";
        if (isAngry) key = "angry";
        else if (isSad) key = "sad";
        else if (isCommand) key = "command";
        else if (isExcited) key = "excited";
        else if (isQuestion) key = "question";
        else if (hasExcl) key = "excited";
        else if (isHappy) key = "happy";

        return { key: key, profile: EMOTION_PROFILES[key], cleanText: text };
    }

    function splitTextToChunks(text, maxLen) {
        var limit = maxLen || 175;
        var clean = String(text || "").replace(/\s+/g, " ").trim();
        if (!clean) return [];
        if (clean.length <= limit) return [clean];

        var sentences = clean.match(/[^.!?]+[.!?]*\s*/g) || [clean];
        var chunks = [];
        var cur = "";
        sentences.forEach(function(sent) {
            var s = sent.trim();
            if (!s) return;
            if ((cur + " " + s).trim().length <= limit) {
                cur = (cur ? cur + " " : "") + s;
            } else {
                if (cur) chunks.push(cur);
                if (s.length <= limit) cur = s;
                else {
                    var words = s.split(" ");
                    cur = "";
                    words.forEach(function(w) {
                        if ((cur + " " + w).trim().length <= limit) cur = (cur ? cur + " " : "") + w;
                        else { if (cur) chunks.push(cur); cur = w; }
                    });
                }
            }
        });
        if (cur) chunks.push(cur);
        return chunks;
    }

    function analyzeScript(rawScript, voiceMode, savedCast, singleVoiceId, emotionOverride) {
        var castMap = (savedCast && typeof savedCast === "object") ? savedCast : {};
        var lines = String(rawScript || "").replace(/\r\n/g, "\n").split("\n").map(function(l) { return l.trim(); }).filter(Boolean);

        var speakers = [];
        var spkIndex = {};
        var turns = [];
        var mCursor = 0;
        var fCursor = 0;

        if (voiceMode === "dialog") {
            lines.forEach(function(line) {
                var m = line.match(/^([A-Za-z0-9 ._'-]{1,24})\s*:\s*(.+)$/);
                var spkName = m ? m[1].trim() : "Narrator";
                var body = m ? m[2].trim() : line;
                var spkKey = spkName.toLowerCase();

                if (spkIndex[spkKey] === undefined) {
                    var autoG = detectGenderFromName(spkName);
                    var ageHint = detectAgeHintFromName(spkName);
                    var defId = "";

                    if (ageHint) {
                        var byHint = VOICE_CATALOG.find(function(v) { return v.gender === autoG && v.age === ageHint; });
                        if (byHint) defId = byHint.id;
                    }
                    if (!defId) {
                        defId = (autoG === "M")
                            ? MALE_AUTO_ORDER[(mCursor++) % MALE_AUTO_ORDER.length]
                            : FEMALE_AUTO_ORDER[(fCursor++) % FEMALE_AUTO_ORDER.length];
                    }

                    var chosenId = (castMap[spkKey] && VOICE_CATALOG.some(function(v) { return v.id === castMap[spkKey]; }))
                        ? castMap[spkKey]
                        : defId;
                    var preset = getVoicePresetById(chosenId);

                    spkIndex[spkKey] = speakers.length;
                    speakers.push({
                        key: spkKey,
                        name: spkName,
                        gender: preset.gender,
                        autoGender: autoG,
                        voiceId: preset.id,
                        voiceShort: preset.label.split("—")[0].trim()
                    });
                }

                var emo = detectLineEmotion(body);
                if (emotionOverride && emotionOverride !== "auto" && EMOTION_PROFILES[emotionOverride]) {
                    emo = { key: emotionOverride, profile: EMOTION_PROFILES[emotionOverride], cleanText: emo.cleanText };
                }
                if (emo.cleanText) {
                    var spkObj = speakers[spkIndex[spkKey]];
                    turns.push({
                        speaker: spkObj.name,
                        speakerKey: spkKey,
                        voiceId: spkObj.voiceId,
                        text: emo.cleanText,
                        emotion: emo
                    });
                }
            });
        } else {
            var validSingle = VOICE_CATALOG.some(function(v) { return v.id === singleVoiceId; }) ? singleVoiceId : "f_dewasa";
            var presetSingle = getVoicePresetById(validSingle);
            speakers.push({
                key: "narrator",
                name: "Narator",
                gender: presetSingle.gender,
                autoGender: presetSingle.gender,
                voiceId: presetSingle.id,
                voiceShort: presetSingle.label.split("—")[0].trim()
            });

            var rawSentences = [];
            lines.forEach(function(ln) {
                if (/^\[\s*[a-zA-Z]+\s*\]/.test(ln)) {
                    rawSentences.push(ln);
                } else {
                    var parts = ln.match(/[^.!?]+[.!?]*\s*/g) || [ln];
                    parts.forEach(function(p) { if (p.trim()) rawSentences.push(p.trim()); });
                }
            });

            rawSentences.forEach(function(sent) {
                var emo = detectLineEmotion(sent);
                if (emotionOverride && emotionOverride !== "auto" && EMOTION_PROFILES[emotionOverride]) {
                    emo = { key: emotionOverride, profile: EMOTION_PROFILES[emotionOverride], cleanText: emo.cleanText };
                }
                if (!emo.cleanText) return;
                var prev = turns[turns.length - 1];
                if (prev && prev.emotion.key === emo.key && emo.key !== "question" && (prev.text.length + emo.cleanText.length) < 420) {
                    prev.text += " " + emo.cleanText;
                } else {
                    turns.push({
                        speaker: "Narator",
                        speakerKey: "narrator",
                        voiceId: presetSingle.id,
                        text: emo.cleanText,
                        emotion: emo
                    });
                }
            });
        }

        var emoSeen = {};
        var detectedEmotions = [];
        turns.forEach(function(t) {
            if (!emoSeen[t.emotion.key]) {
                emoSeen[t.emotion.key] = true;
                detectedEmotions.push(t.emotion.profile.badge);
            }
        });

        return { speakers: speakers, turns: turns, detectedEmotions: detectedEmotions };
    }

    // =========================================================================
    // 2. MESIN OLAH SUARA (WSOLA PITCH/TEMPO + INTONASI + EQ USIA/EMOSI + MP3)
    // =========================================================================
    function trimSilence(samples, sr) {
        var thresh = 0.010;
        var pad = Math.round(sr * 0.025);
        var start = 0;
        var end = samples.length - 1;
        while (start < samples.length && Math.abs(samples[start]) < thresh) start++;
        while (end > start && Math.abs(samples[end]) < thresh) end--;
        if (start >= end) return samples;
        return samples.subarray(Math.max(0, start - pad), Math.min(samples.length, end + pad));
    }

    function wsolaTimeStretch(input, stretchRatio, sr) {
        if (!input || input.length < 512 || Math.abs(stretchRatio - 1) < 0.015) {
            return new Float32Array(input);
        }
        var winSize = Math.round(sr * 0.036);
        if (winSize % 2 !== 0) winSize++;
        var hopS = winSize >> 1;
        var hopA = Math.max(16, Math.round(hopS / stretchRatio));
        var searchDelta = Math.round(sr * 0.009);

        var hann = new Float32Array(winSize);
        for (var w = 0; w < winSize; w++) {
            hann[w] = 0.5 * (1 - Math.cos((2 * Math.PI * w) / winSize));
        }

        var estLen = Math.max(winSize, Math.ceil(input.length * stretchRatio) + winSize);
        var out = new Float32Array(estLen);
        var inLen = input.length;

        for (var k = 0; k < winSize && k < inLen; k++) out[k] = input[k] * hann[k];

        var outPos = hopS;
        var nominalInPos = hopA;
        var prevInPos = 0;

        while (nominalInPos + winSize < inLen && outPos + winSize < estLen) {
            var naturalRef = prevInPos + hopS;
            var bestOff = 0;
            var bestScore = -1e18;

            var minOff = Math.max(-searchDelta, -nominalInPos);
            var maxOff = Math.min(searchDelta, inLen - winSize - nominalInPos);

            if (naturalRef + hopS < inLen) {
                for (var off = minOff; off <= maxOff; off += 2) {
                    var cand = nominalInPos + off;
                    var corr = 0;
                    for (var j = 0; j < hopS; j += 3) corr += input[naturalRef + j] * input[cand + j];
                    if (corr > bestScore) { bestScore = corr; bestOff = off; }
                }
            }

            var chosen = nominalInPos + bestOff;
            for (var n = 0; n < winSize; n++) out[outPos + n] += input[chosen + n] * hann[n];

            prevInPos = chosen;
            outPos += hopS;
            nominalInPos += hopA;
        }

        return out.subarray(0, Math.min(estLen, outPos + hopS));
    }

    function resampleWithContour(input, basePitch, endPitchMul, contourFromFrac) {
        if (!input || input.length < 4) return input;
        var hasContour = Math.abs((endPitchMul || 1) - 1) > 0.015;
        if (Math.abs(basePitch - 1) < 0.01 && !hasContour) return input;

        var minRate = Math.min(basePitch, basePitch * (endPitchMul || 1));
        var estOut = Math.ceil(input.length / Math.max(0.45, minRate)) + 128;
        var tmp = new Float32Array(estOut);
        var pos = 0;
        var outIdx = 0;
        var inLen = input.length;
        var contourStart = inLen * (contourFromFrac || 0.68);

        while (pos < inLen - 1 && outIdx < estOut) {
            var i0 = pos | 0;
            var frac = pos - i0;
            tmp[outIdx++] = input[i0] + (input[i0 + 1] - input[i0]) * frac;

            var step = basePitch;
            if (hasContour && pos > contourStart) {
                var prog = (pos - contourStart) / Math.max(1, inLen - contourStart);
                var smooth = prog * prog * (3 - 2 * prog);
                step = basePitch * (1 + ((endPitchMul - 1) * smooth));
            }
            pos += Math.max(0.45, Math.min(2.4, step));
        }

        return tmp.subarray(0, outIdx);
    }

    async function applyVoiceAndEmotionEq(samples, sr, voiceEq, emoEq, gainVal) {
        var OffCtx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
        if (!OffCtx || !samples || samples.length < 16) return samples;

        var off = new OffCtx(1, samples.length, sr);
        var buf = off.createBuffer(1, samples.length, sr);
        buf.getChannelData(0).set(samples);

        var src = off.createBufferSource();
        src.buffer = buf;

        var lastNode = src;
        function addFilter(type, freq, gainDb, qVal) {
            var flt = off.createBiquadFilter();
            flt.type = type;
            flt.frequency.value = freq;
            if (gainDb !== undefined) flt.gain.value = gainDb;
            if (qVal !== undefined) flt.Q.value = qVal;
            lastNode.connect(flt);
            lastNode = flt;
        }

        // 1. Warna Suara Usia & Gender
        if (voiceEq === "child_m" || voiceEq === "child_f") {
            addFilter("highpass", 190, 0, 0.7);
            addFilter("highshelf", 3200, 3.6);
        } else if (voiceEq === "male_teen") {
            addFilter("lowshelf", 210, 2.8);
            addFilter("peaking", 2300, 1.8, 1.0);
        } else if (voiceEq === "male_adult") {
            addFilter("lowshelf", 190, 5.0);
            addFilter("highshelf", 4000, -2.5);
        } else if (voiceEq === "elder_male") {
            addFilter("lowshelf", 165, 4.8);
            addFilter("peaking", 900, -2.5, 1.0);
            addFilter("lowpass", 3100, 0, 0.7);
        } else if (voiceEq === "female_teen") {
            addFilter("highshelf", 3100, 2.8);
        } else if (voiceEq === "elder_female") {
            addFilter("peaking", 550, 2.2, 0.9);
            addFilter("lowpass", 3400, 0, 0.7);
        }

        // 2. Warna Suara Emosi (jelas terdengar)
        if (emoEq === "angry_punch") {
            addFilter("peaking", 2400, 5.2, 1.0);
            addFilter("lowshelf", 240, 3.0);
        } else if (emoEq === "command_crisp") {
            addFilter("peaking", 2200, 4.0, 1.0);
        } else if (emoEq === "bright_punch") {
            addFilter("highshelf", 3000, 4.2);
            addFilter("peaking", 1800, 2.0, 1.0);
        } else if (emoEq === "bright") {
            addFilter("highshelf", 3000, 3.2);
        } else if (emoEq === "sad_soft") {
            addFilter("lowpass", 3200, 0, 0.7);
            addFilter("peaking", 450, 1.8, 0.9);
        } else if (emoEq === "soft") {
            addFilter("lowpass", 4400, 0, 0.7);
        } else if (emoEq === "whisper") {
            addFilter("highpass", 420, 0, 0.7);
            addFilter("highshelf", 2800, 2.5);
        }

        var gNode = off.createGain();
        gNode.gain.value = gainVal || 1.0;
        lastNode.connect(gNode);
        gNode.connect(off.destination);

        src.start(0);
        var rendered = await off.startRendering();
        return new Float32Array(rendered.getChannelData(0));
    }

    async function processTurnPcm(rawMp3Bytes, preset, emotionObj, targetSr) {
        var AudioCtx = window.AudioContext || window.webkitAudioContext;
        var ctx = new AudioCtx();
        var decoded;
        try {
            decoded = await ctx.decodeAudioData(rawMp3Bytes.slice(0));
        } finally {
            try { ctx.close(); } catch (e) {}
        }

        var OffCtx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
        var normLen = Math.max(16, Math.ceil(decoded.duration * targetSr));
        var resCtx = new OffCtx(1, normLen, targetSr);
        var src = resCtx.createBufferSource();
        src.buffer = decoded;
        src.connect(resCtx.destination);
        src.start(0);
        var normBuf = await resCtx.startRendering();

        var normalizeRms = function(buf, targetRms) {
            var sumSq = 0, activeCnt = 0;
            for (var idx = 0; idx < buf.length; idx++) {
                var a = Math.abs(buf[idx]);
                if (a > 0.012) { sumSq += buf[idx] * buf[idx]; activeCnt++; }
            }
            if (activeCnt < 32) return buf;
            var curRms = Math.sqrt(sumSq / activeCnt);
            if (curRms < 0.001) return buf;
            var mul = Math.max(0.4, Math.min(2.6, targetRms / curRms));
            var out = new Float32Array(buf.length);
            for (var k = 0; k < buf.length; k++) out[k] = Math.max(-0.96, Math.min(0.96, buf[k] * mul));
            return out;
        };

        // 1. Samakan loudness dasar bahan suara sebelum diolah agar konsisten di setiap kalimat
        var pcm = normalizeRms(trimSilence(normBuf.getChannelData(0), targetSr), 0.14);
        var emo = emotionObj.profile;

        var finalPitch = Math.max(0.62, Math.min(1.42, (preset.pitch || 1) * (emo.pitchMul || 1)));
        var finalTempo = Math.max(0.74, Math.min(1.24, (preset.tempo || 1) * (emo.tempoMul || 1)));

        var stretchRatio = finalPitch / finalTempo;
        var stretched = wsolaTimeStretch(pcm, stretchRatio, targetSr);
        var pitched = resampleWithContour(stretched, finalPitch, emo.endPitchMul || 1.0, emo.contourFrom || 0.68);
        var shaped = await applyVoiceAndEmotionEq(pitched, targetSr, preset.eq, emo.eqEmo, 1.0);

        // Efek getaran suara halus untuk karakter Kakek & Nenek
        if (preset.tremolo && preset.tremolo > 0) {
            var tremHz = preset.gender === "M" ? 5.6 : 5.2;
            var depth = preset.tremolo;
            for (var i = 0; i < shaped.length; i++) {
                var mod = 1 - (depth * 0.5) * (1 - Math.sin(2 * Math.PI * tremHz * (i / targetSr)));
                shaped[i] *= mod;
            }
        }

        // Soft-drive ringan untuk emosi Marah / Semangat / Perintah agar lebih tegas
        if (emo.drive && emo.drive > 0) {
            var drv = 1 + (emo.drive * 2.0);
            var invNorm = 1 / Math.tanh(drv);
            for (var d = 0; d < shaped.length; d++) {
                shaped[d] = Math.tanh(shaped[d] * drv) * invNorm;
            }
        }

        // 2. Kunci RMS akhir sesuai dinamika emosi agar volume tiap pemeran tetap seimbang
        return normalizeRms(shaped, 0.14 * (emo.gain || 1.0));
    }

    function floatChunksToInt16(floatChunks, pausesSec, sr) {
        var total = 0;
        floatChunks.forEach(function(arr, i) {
            total += arr.length;
            if (i < floatChunks.length - 1) total += Math.round(sr * (pausesSec[i] || 0.30));
        });
        var merged = new Float32Array(total);
        var off = 0;
        var peak = 0.001;
        floatChunks.forEach(function(arr, i) {
            merged.set(arr, off);
            for (var k = 0; k < arr.length; k++) {
                var a = Math.abs(arr[k]);
                if (a > peak) peak = a;
            }
            off += arr.length;
            if (i < floatChunks.length - 1) off += Math.round(sr * (pausesSec[i] || 0.30));
        });

        var normMul = peak > 0.94 ? (0.94 / peak) : (peak < 0.72 ? Math.min(1.30, 0.86 / peak) : 1.0);
        var int16 = new Int16Array(merged.length);
        for (var j = 0; j < merged.length; j++) {
            var v = Math.max(-1, Math.min(1, merged[j] * normMul));
            int16[j] = v < 0 ? Math.round(v * 32768) : Math.round(v * 32767);
        }
        return int16;
    }

    function ensureLameJsReady() {
        if (window.lamejs && typeof window.lamejs.Mp3Encoder === "function") {
            return Promise.resolve(window.lamejs);
        }
        if (_lamePromise) return _lamePromise;
        _lamePromise = new Promise(function(resolve) {
            var s = document.createElement("script");
            s.src = "https://cdn.jsdelivr.net/npm/lamejs@1.2.1/lame.min.js";
            s.onload = function() {
                resolve((window.lamejs && window.lamejs.Mp3Encoder) ? window.lamejs : null);
            };
            s.onerror = function() { resolve(null); };
            document.head.appendChild(s);
        });
        return _lamePromise;
    }

    function int16ToWavBlob(pcm16, sr) {
        var dataSize = pcm16.length * 2;
        var buf = new ArrayBuffer(44 + dataSize);
        var view = new DataView(buf);
        function ws(o, str) { for (var i = 0; i < str.length; i++) view.setUint8(o + i, str.charCodeAt(i)); }
        ws(0, "RIFF"); view.setUint32(4, 36 + dataSize, true);
        ws(8, "WAVE"); ws(12, "fmt "); view.setUint32(16, 16, true);
        view.setUint16(20, 1, true); view.setUint16(22, 1, true);
        view.setUint32(24, sr, true); view.setUint32(28, sr * 2, true);
        view.setUint16(32, 2, true); view.setUint16(34, 16, true);
        ws(36, "data"); view.setUint32(40, dataSize, true);
        for (var i = 0; i < pcm16.length; i++) view.setInt16(44 + i * 2, pcm16[i], true);
        return new Blob([buf], { type: "audio/wav" });
    }

    async function encodeInt16ToMp3Blob(pcm16, sr) {
        var lame = await ensureLameJsReady();
        if (lame && typeof lame.Mp3Encoder === "function") {
            try {
                var enc = new lame.Mp3Encoder(1, sr, 128);
                var chunks = [];
                var blk = 1152;
                for (var i = 0; i < pcm16.length; i += blk) {
                    var b = enc.encodeBuffer(pcm16.subarray(i, i + blk));
                    if (b && b.length > 0) chunks.push(new Uint8Array(b));
                }
                var tail = enc.flush();
                if (tail && tail.length > 0) chunks.push(new Uint8Array(tail));
                if (chunks.length > 0) return { blob: new Blob(chunks, { type: "audio/mpeg" }), ext: "mp3" };
            } catch (e) {}
        }
        return { blob: int16ToWavBlob(pcm16, sr), ext: "wav" };
    }

    async function fetchTtsRawMp3Bytes(scriptUrl, textStr, langCode) {
        var segs = splitTextToChunks(textStr, 175).map(function(ch) {
            return { text: ch, lang: langCode || "en-US" };
        });
        var res = await fetch(scriptUrl, {
            method: "POST",
            headers: { "Content-Type": "text/plain;charset=utf-8" },
            body: JSON.stringify({ action: "tts", segments: segs })
        });
        var data = await res.json();
        if (!data || (!data.ok && !data.success) || !data.audioBase64) {
            throw new Error((data && data.error) || "Server TTS tidak mengembalikan audio.");
        }
        var bin = atob(data.audioBase64);
        var bytes = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        return bytes.buffer;
    }

    async function uploadAudioBlobToCloudinary(audioBlob, ext, titleSlug) {
        var cfg = (window.tsDB && window.tsDB.get("config")) || {};
        var cl = cfg.cloudinary || {};
        var cloudName = cl.cloudName || "gftacjon";
        var uploadPreset = cl.uploadPreset || "trika_preset";

        var fd = new FormData();
        fd.append("file", audioBlob, (titleSlug || "voice") + "_" + Date.now() + "." + (ext || "mp3"));
        fd.append("upload_preset", uploadPreset);

        var res = await fetch("https://api.cloudinary.com/v1_1/" + cloudName + "/video/upload", {
            method: "POST",
            body: fd
        });
        var data = await res.json().catch(function() { return {}; });
        if (res.ok && data && data.secure_url) return data.secure_url;
        return "";
    }

    // =========================================================================
    // 3. CSS & TAMPILAN BLOK VOICE INLINE
    // =========================================================================
    function injectVoiceCss() {
        var old = document.getElementById("ts-rb-voice-css");
        if (old) old.remove();
        var st = document.createElement("style");
        st.id = "ts-rb-voice-css";
        st.textContent =
            ".rb-voice-shell { display:flex; flex-direction:column; gap:12px; }" +
            ".rb-voice-player-card { background:linear-gradient(135deg,#072531 0%,#0E4D64 60%,#0284C7 100%); color:#FFFFFF; border-radius:14px; padding:18px 20px; display:flex; flex-direction:column; gap:12px; }" +
            ".rb-voice-audio { width:100%; height:40px; border-radius:999px; outline:none; }" +
            ".rb-voice-spd-row { display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; }" +
            ".rb-voice-spd-btn { border:1px solid rgba(255,255,255,0.3); background:rgba(255,255,255,0.12); color:#FFFFFF; border-radius:999px; padding:3px 10px; font-size:11.5px; font-weight:800; cursor:pointer; }" +
            ".rb-voice-spd-btn.active { background:#FBC02D; border-color:#FBC02D; color:#072531; }" +
            ".rb-voice-transcript { background:#FFFDF5; border:1px solid #FDE68A; border-left:4px solid var(--ts-orange); border-radius:10px; padding:12px 15px; font-size:13.5px; line-height:1.65; color:#1E293B; white-space:pre-wrap; }" +
            ".rb-voice-cast-box { background:#F8FAFC; border:1.5px solid #CBD5E1; border-radius:11px; padding:10px 12px; display:flex; flex-direction:column; gap:7px; }" +
            ".rb-voice-cast-row { display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap; background:#FFFFFF; border:1px solid #E2E8F0; border-radius:8px; padding:6px 9px; }" +
            ".rb-voice-emo-chip { display:inline-flex; align-items:center; gap:4px; font-size:10.5px; font-weight:800; padding:2px 8px; border-radius:999px; background:#FEF3C7; color:#92400E; border:1px solid #FCD34D; }";
        document.head.appendChild(st);
    }

    function buildVoiceSelectOptionsHtml(selectedId) {
        var mOpts = MALE_VOICES.map(function(v) {
            return '<option value="' + esc(v.id) + '"' + (selectedId === v.id ? " selected" : "") + '>' + esc(v.label) + '</option>';
        }).join("");
        var fOpts = FEMALE_VOICES.map(function(v) {
            return '<option value="' + esc(v.id) + '"' + (selectedId === v.id ? " selected" : "") + '>' + esc(v.label) + '</option>';
        }).join("");
        return '<optgroup label="👨 Laki-laki (Anak / Remaja / Dewasa / Kakek)">' + mOpts + '</optgroup>' +
               '<optgroup label="👩 Perempuan (Anak / Remaja / Dewasa / Nenek)">' + fOpts + '</optgroup>';
    }

    function buildCastPanelInnerHtml(bIdx, analysis, voiceMode) {
        var spks = analysis.speakers || [];
        var emos = analysis.detectedEmotions || [];

        var emoBar = emos.length > 0
            ? '<div style="display:flex; align-items:center; gap:5px; flex-wrap:wrap; padding-top:5px; border-top:1px dashed #CBD5E1;">' +
                '<span style="font-size:11px; font-weight:800; color:#475569;">🎭 Nada / Emosi Terdeteksi:</span>' +
                emos.map(function(em) { return '<span class="rb-voice-emo-chip">' + esc(em) + '</span>'; }).join("") +
              '</div>'
            : '';

        if (voiceMode !== "dialog") {
            var s0 = spks[0] || { voiceId: "f_dewasa", gender: "F" };
            return '<div style="font-size:11.5px; font-weight:800; color:#072531;">🗣️ Pilihan Karakter Suara (Anak / Remaja / Dewasa / Kakek-Nenek)</div>' +
                '<div class="rb-voice-cast-row">' +
                    '<span class="ts-badge ' + (s0.gender === "M" ? "ts-badge-blue" : "ts-badge-orange") + '" style="font-size:10.5px;">' + (s0.gender === "M" ? "👨 Laki-laki" : "👩 Perempuan") + '</span>' +
                    '<select class="ts-select" style="flex:1; min-width:230px; padding:5px 8px; font-size:12px;" onchange="window.tsRbVoice.setSingleVoice(' + bIdx + ',this.value)">' +
                        buildVoiceSelectOptionsHtml(s0.voiceId) +
                    '</select>' +
                '</div>' + emoBar;
        }

        if (spks.length === 0) {
            return '<div class="ts-text-muted" style="font-size:11.5px;">Ketik dialog format <code>Robert: ...</code>, <code>Grandpa: ...</code>, <code>Rose: ...</code> — mesin otomatis mendeteksi gender &amp; menampilkan pilihan usia suara di sini.</div>';
        }

        var rows = spks.map(function(sp) {
            var gBadge = sp.gender === "M"
                ? '<span class="ts-badge ts-badge-blue" style="font-size:10px;">👨 Laki-laki</span>'
                : '<span class="ts-badge ts-badge-orange" style="font-size:10px;">👩 Perempuan</span>';
            return '<div class="rb-voice-cast-row">' +
                '<div style="display:flex; align-items:center; gap:6px; min-width:140px;">' +
                    '<strong style="font-size:12.5px; color:#0F172A;">' + esc(sp.name) + '</strong>' + gBadge +
                '</div>' +
                '<select class="ts-select" style="flex:1; min-width:230px; padding:5px 8px; font-size:12px;" onchange="window.tsRbVoice.setSpeakerVoice(' + bIdx + ',\'' + escJs(sp.key) + '\',this.value)">' +
                    buildVoiceSelectOptionsHtml(sp.voiceId) +
                '</select>' +
            '</div>';
        }).join("");

        return '<div style="font-size:11.5px; font-weight:800; color:#072531;">🎭 Pemeran Terdeteksi (' + spks.length + ') — Pilih Usia &amp; Karakter Suara (Jeda antar pemeran +0,5 dtk):</div>' + rows + emoBar;
    }

    function renderPlayerCardHtml(b, bIdx, modeKey) {
        var cached = _blobCache[b.id];
        var srcUrl = (cached && cached.blobUrl) || b.audioUrl || "";
        var curRate = _rateMap[modeKey] || 1;
        var showTr = Boolean(_transcriptMap[modeKey]);
        var busyMsg = _busyMap[modeKey] || "";
        var accentLabels = { "en-US": "🇺🇸 English (US)", "en-GB": "🇬🇧 English (UK)", "en-AU": "🇦🇺 English (AU)", "id-ID": "🇮🇩 Indonesia" };
        var accLbl = accentLabels[b.voiceAccent || "en-US"] || (b.voiceAccent || "en-US");
        var vModeLbl = (b.voiceMode === "dialog") ? "🎭 Dialog Multi-Pemeran (+0,5 dtk)" : "📖 Monolog / Reading";

        var spdBtns = [0.75, 0.85, 1, 1.15].map(function(rt) {
            return '<button type="button" class="rb-voice-spd-btn' + (curRate === rt ? " active" : "") + '" onclick="window.tsRbVoice.setPlaybackRate(' + bIdx + ',\'' + escJs(modeKey) + '\',' + rt + ')">' + rt + 'x</button>';
        }).join("");

        var speakersHtml = (Array.isArray(b.voiceSpeakers) && b.voiceSpeakers.length > 0)
            ? '<div style="display:flex; gap:5px; flex-wrap:wrap;">' + b.voiceSpeakers.map(function(sp) {
                var p = getVoicePresetById(sp.voiceId);
                var shortLbl = sp.voiceShort || (p ? p.label.split("—")[0].trim() : "");
                return '<span style="font-size:10.5px; font-weight:700; background:rgba(255,255,255,0.16); padding:2px 9px; border-radius:999px;">' + esc(sp.name) + ' (' + esc(shortLbl) + ')</span>';
            }).join("") + '</div>'
            : '';

        if (!srcUrl) {
            return '<div class="rb-voice-player-card" style="text-align:center; padding:26px 18px;">' +
                '<div style="font-size:32px;">🎙️</div>' +
                '<div style="font-size:17px; font-weight:800;">' + esc(b.title || "Audio Listening English") + '</div>' +
                '<div style="font-size:12.5px; color:#BAE6FD;">' + vModeLbl + ' • ' + accLbl + '</div>' +
                '<div style="margin-top:6px;">' +
                    '<button type="button" class="ts-btn ts-btn-gold ts-btn-sm" ' + (busyMsg ? "disabled" : "") + ' onclick="window.tsRbVoice.generateAudio(' + bIdx + ')">' + (busyMsg || "⚡ Generate Audio Sekarang") + '</button>' +
                '</div>' +
            '</div>';
        }

        return '<div class="rb-voice-player-card">' +
            '<div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px; flex-wrap:wrap;">' +
                '<div>' +
                    '<div style="font-size:16.5px; font-weight:800;">🎙️ ' + esc(b.title || "Audio Listening English") + '</div>' +
                    '<div style="font-size:11.5px; color:#BAE6FD; margin-top:2px;">' + vModeLbl + ' • ' + accLbl + '</div>' +
                '</div>' +
                '<div style="display:flex; gap:6px; flex-wrap:wrap;">' +
                    '<button type="button" class="ts-btn ts-btn-gold ts-btn-xs" onclick="window.tsRbVoice.downloadMp3(' + bIdx + ')">📥 Download MP3</button>' +
                '</div>' +
            '</div>' +
            speakersHtml +
            '<audio id="rb-voice-el-' + bIdx + '" class="rb-voice-audio" controls src="' + esc(srcUrl) + '" onloadedmetadata="this.playbackRate=' + curRate + '"></audio>' +
            '<div class="rb-voice-spd-row">' +
                '<div style="display:flex; align-items:center; gap:5px; flex-wrap:wrap;"><span style="font-size:11.5px; color:#E0F2FE; font-weight:700;">Kecepatan:</span>' + spdBtns + '</div>' +
                (b.voiceScript ? '<button type="button" class="rb-voice-spd-btn" onclick="window.tsRbVoice.toggleTranscript(\'' + escJs(modeKey) + '\')">' + (showTr ? "🙈 Sembunyikan Transkrip" : "📜 Tampilkan Transkrip") + '</button>' : '') +
            '</div>' +
        '</div>' +
        (showTr && b.voiceScript ? '<div class="rb-voice-transcript"><b>📜 Transkrip Audio:</b><br>' + esc(b.voiceScript) + '</div>' : '');
    }

    // =========================================================================
    // 4. PUBLIC API window.tsRbVoice
    // =========================================================================
    window.tsRbVoice = {
        renderVoiceBlockHtml: function(ctx, b, bIdx, isPagePreview) {
            injectVoiceCss();
            var modeKey = ctx.page.slug + "__" + b.id;
            var activeTab = isPagePreview ? "preview" : (_modeMap[modeKey] || (b.audioUrl ? "preview" : "edit"));
            var slugJs = escJs(ctx.page.slug);
            var idJs = escJs(b.id);
            var busyMsg = _busyMap[modeKey] || "";

            var modeBar = !isPagePreview
                ? '<div class="rb-quiz-modebar">' +
                    '<div style="display:flex; gap:5px;">' +
                        '<button type="button" class="ts-btn ' + (activeTab === "edit" ? "ts-btn-brown" : "ts-btn-outline") + ' ts-btn-xs" onclick="window.tsRbVoice.setMode(\'' + slugJs + '\',\'' + idJs + '\',\'edit\')">✏️ Edit Script</button>' +
                        '<button type="button" class="ts-btn ' + (activeTab === "preview" ? "ts-btn-primary" : "ts-btn-outline") + ' ts-btn-xs" onclick="window.tsRbVoice.setMode(\'' + slugJs + '\',\'' + idJs + '\',\'preview\')">▶️ Player Audio</button>' +
                    '</div>' +
                    '<div style="display:flex; gap:5px; flex-wrap:wrap;">' +
                        '<button type="button" class="ts-btn ts-btn-outline ts-btn-xs" onclick="window.tsRbVoice.fillSampleDialog(' + bIdx + ')">🎭 Contoh Dialog</button>' +
                        '<button type="button" class="ts-btn ts-btn-success ts-btn-xs" ' + (busyMsg ? "disabled" : "") + ' onclick="window.tsRbVoice.generateAudio(' + bIdx + ')">' + (busyMsg || "⚡ Generate MP3") + '</button>' +
                    '</div>' +
                  '</div>'
                : '';

            if (activeTab === "preview") {
                return '<div class="rb-voice-shell">' + modeBar + renderPlayerCardHtml(b, bIdx, modeKey) + '</div>';
            }

            var vMode = b.voiceMode || "dialog";
            var vAcc = b.voiceAccent || "en-US";
            var vEmo = b.voiceEmotionMode || "auto";
            var scriptVal = b.voiceScript || "";
            var analysis = analyzeScript(scriptVal, vMode, b.voiceCast, b.voiceSingle || "f_dewasa", vEmo);

            return '<div class="rb-voice-shell">' +
                modeBar +
                '<div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(170px, 1fr)); gap:8px;">' +
                    '<div>' +
                        '<label class="ts-label" style="font-size:11.5px;">Mode Bacaan</label>' +
                        '<select id="rb-v-mode-' + bIdx + '" class="ts-select" style="padding:7px 9px; font-size:12px;" onchange="window.tsRbVoice.onSettingChange(' + bIdx + ',\'voiceMode\',this.value)">' +
                            '<option value="dialog"' + (vMode === "dialog" ? " selected" : "") + '>🎭 Dialog (Auto Pria/Wanita)</option>' +
                            '<option value="monolog"' + (vMode === "monolog" ? " selected" : "") + '>📖 Monolog / Reading (1 Suara)</option>' +
                        '</select>' +
                    '</div>' +
                    '<div>' +
                        '<label class="ts-label" style="font-size:11.5px;">Bahasa / Aksen Dasar</label>' +
                        '<select id="rb-v-acc-' + bIdx + '" class="ts-select" style="padding:7px 9px; font-size:12px;" onchange="window.tsRbVoice.updateField(' + bIdx + ',\'voiceAccent\',this.value)">' +
                            '<option value="en-US"' + (vAcc === "en-US" ? " selected" : "") + '>🇺🇸 English (US)</option>' +
                            '<option value="en-GB"' + (vAcc === "en-GB" ? " selected" : "") + '>🇬🇧 English (UK)</option>' +
                            '<option value="en-AU"' + (vAcc === "en-AU" ? " selected" : "") + '>🇦🇺 English (AU)</option>' +
                            '<option value="id-ID"' + (vAcc === "id-ID" ? " selected" : "") + '>🇮🇩 Bahasa Indonesia</option>' +
                        '</select>' +
                    '</div>' +
                    '<div>' +
                        '<label class="ts-label" style="font-size:11.5px;">Nada / Emosi Suara</label>' +
                        '<select id="rb-v-emo-' + bIdx + '" class="ts-select" style="padding:7px 9px; font-size:12px;" onchange="window.tsRbVoice.onSettingChange(' + bIdx + ',\'voiceEmotionMode\',this.value)">' +
                            '<option value="auto"' + (vEmo === "auto" ? " selected" : "") + '>✨ Otomatis dari Script</option>' +
                            '<option value="neutral"' + (vEmo === "neutral" ? " selected" : "") + '>💬 Netral</option>' +
                            '<option value="happy"' + (vEmo === "happy" ? " selected" : "") + '>😄 Bahagia</option>' +
                            '<option value="excited"' + (vEmo === "excited" ? " selected" : "") + '>🔥 Semangat / Antusias</option>' +
                            '<option value="angry"' + (vEmo === "angry" ? " selected" : "") + '>😠 Marah</option>' +
                            '<option value="sad"' + (vEmo === "sad" ? " selected" : "") + '>😢 Sedih</option>' +
                            '<option value="command"' + (vEmo === "command" ? " selected" : "") + '>📢 Perintah / Tegas</option>' +
                            '<option value="question"' + (vEmo === "question" ? " selected" : "") + '>❓ Pertanyaan</option>' +
                            '<option value="calm"' + (vEmo === "calm" ? " selected" : "") + '>📖 Tenang / Storytelling</option>' +
                            '<option value="whisper"' + (vEmo === "whisper" ? " selected" : "") + '>🤫 Pelan / Bisik</option>' +
                        '</select>' +
                    '</div>' +
                '</div>' +
                '<div>' +
                    '<label class="ts-label" style="font-size:11.5px;">Script Teks (Boleh pakai tag opsional di awal baris: <code>[marah]</code>, <code>[bahagia]</code>, <code>[sedih]</code>, <code>[semangat]</code>, <code>[perintah]</code>, <code>[netral]</code>, <code>[bisik]</code>) *</label>' +
                    '<textarea id="rb-v-script-' + bIdx + '" class="ts-textarea" rows="5" style="font-size:13px; line-height:1.55;" placeholder="Contoh Dialog:\nLeo: [bahagia] Good morning, Grandpa! Are we going to the park today?\nGrandpa: [tenang] Good morning, Leo. Yes, let us go together!\nRose: [marah] Hey Tom, stop taking my pencil right now!\nTom: [sedih] I am really sorry, Rose. I lost mine yesterday." oninput="window.tsRbVoice.onScriptInput(' + bIdx + ',this.value)">' + esc(scriptVal) + '</textarea>' +
                '</div>' +
                '<div id="rb-v-cast-' + bIdx + '" class="rb-voice-cast-box">' +
                    buildCastPanelInnerHtml(bIdx, analysis, vMode) +
                '</div>' +
                '<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">' +
                    '<span id="rb-v-prog-' + bIdx + '" class="ts-text-muted" style="font-size:11.5px;">' + (busyMsg ? esc(busyMsg) : '💡 4 usia suara Pria/Wanita + jeda dialog +0,5 dtk + emosi tegas langsung menyatu ke file MP3.') + '</span>' +
                    '<button type="button" class="ts-btn ts-btn-primary ts-btn-sm" ' + (busyMsg ? "disabled" : "") + ' onclick="window.tsRbVoice.generateAudio(' + bIdx + ')">' + (busyMsg || "🎙️ Generate Suara MP3") + '</button>' +
                '</div>' +
                ((b.audioUrl || _blobCache[b.id]) ? renderPlayerCardHtml(b, bIdx, modeKey) : '') +
            '</div>';
        },

        setMode: function(slug, blockId, mode) {
            _modeMap[slug + "__" + blockId] = (mode === "preview") ? "preview" : "edit";
            if (window.tsRuangBelajar) window.tsRuangBelajar.rerender();
        },

        toggleTranscript: function(modeKey) {
            _transcriptMap[modeKey] = !_transcriptMap[modeKey];
            if (window.tsRuangBelajar) window.tsRuangBelajar.rerender();
        },

        setPlaybackRate: function(bIdx, modeKey, rate) {
            _rateMap[modeKey] = rate;
            var el = document.getElementById("rb-voice-el-" + bIdx);
            if (el) el.playbackRate = rate;
            if (window.tsRuangBelajar) window.tsRuangBelajar.rerender();
        },

        updateField: function(bIdx, key, val) {
            var ctx = window.tsRuangBelajar && window.tsRuangBelajar.getActivePageContext();
            if (!ctx) return;
            var patch = {};
            patch[key] = val;
            saveBlockPatch(ctx.page.slug, bIdx, patch, false);
        },

        onSettingChange: function(bIdx, key, val) {
            var ctx = window.tsRuangBelajar && window.tsRuangBelajar.getActivePageContext();
            if (!ctx) return;
            var patch = {};
            patch[key] = val;
            saveBlockPatch(ctx.page.slug, bIdx, patch, true);
        },

        onScriptInput: function(bIdx, val) {
            var ctx = window.tsRuangBelajar && window.tsRuangBelajar.getActivePageContext();
            if (!ctx) return;
            var slug = ctx.page.slug;
            var b = (getContentsMap()[slug] || [])[bIdx];
            if (!b) return;

            var vMode = (document.getElementById("rb-v-mode-" + bIdx) || {}).value || b.voiceMode || "dialog";
            var vEmo = (document.getElementById("rb-v-emo-" + bIdx) || {}).value || b.voiceEmotionMode || "auto";
            var analysis = analyzeScript(val, vMode, b.voiceCast, b.voiceSingle || "f_dewasa", vEmo);
            var castBox = document.getElementById("rb-v-cast-" + bIdx);
            if (castBox) castBox.innerHTML = buildCastPanelInnerHtml(bIdx, analysis, vMode);

            clearTimeout(_saveTimers[slug + "_" + bIdx]);
            _saveTimers[slug + "_" + bIdx] = setTimeout(function() {
                saveBlockPatch(slug, bIdx, { voiceScript: val }, false);
            }, 350);
        },

        setSingleVoice: function(bIdx, voiceId) {
            var ctx = window.tsRuangBelajar && window.tsRuangBelajar.getActivePageContext();
            if (!ctx) return;
            saveBlockPatch(ctx.page.slug, bIdx, { voiceSingle: voiceId }, true);
        },

        setSpeakerVoice: function(bIdx, speakerKey, voiceId) {
            var ctx = window.tsRuangBelajar && window.tsRuangBelajar.getActivePageContext();
            if (!ctx) return;
            var slug = ctx.page.slug;
            var b = (getContentsMap()[slug] || [])[bIdx];
            if (!b) return;
            var nextCast = Object.assign({}, b.voiceCast || {});
            nextCast[speakerKey] = voiceId;
            saveBlockPatch(slug, bIdx, { voiceCast: nextCast }, true);
        },

        fillSampleDialog: function(bIdx) {
            var ctx = window.tsRuangBelajar && window.tsRuangBelajar.getActivePageContext();
            if (!ctx) return;
            var sample = [
                "Leo: [bahagia] Good morning, Grandpa! Are we going to the zoo today?",
                "Grandpa: [tenang] Good morning, Leo. Yes, we are leaving after breakfast.",
                "Rose: [marah] Hey Tom, stop taking my English notebook right now!",
                "Tom: [sedih] Oh no, I am really sorry, Rose. I lost my notebook yesterday.",
                "Cintya: [semangat] Don't worry, Tom! Let's study together!"
            ].join("\n");
            saveBlockPatch(ctx.page.slug, bIdx, {
                voiceMode: "dialog",
                voiceAccent: "en-US",
                voiceEmotionMode: "auto",
                voiceCast: { leo: "m_anak", grandpa: "m_kakek", rose: "f_remaja", tom: "m_remaja", cintya: "f_dewasa" },
                voiceScript: sample
            }, true);
        },

        generateAudio: async function(bIdx) {
            var ctx = window.tsRuangBelajar && window.tsRuangBelajar.getActivePageContext();
            if (!ctx) return;
            var slug = ctx.page.slug;
            var b = (getContentsMap()[slug] || [])[bIdx];
            if (!b) return;

            var ta = document.getElementById("rb-v-script-" + bIdx);
            var modeEl = document.getElementById("rb-v-mode-" + bIdx);
            var accEl = document.getElementById("rb-v-acc-" + bIdx);
            var emoEl = document.getElementById("rb-v-emo-" + bIdx);

            var script = ta ? ta.value.trim() : String(b.voiceScript || "").trim();
            var voiceMode = modeEl ? modeEl.value : (b.voiceMode || "dialog");
            var voiceAccent = accEl ? accEl.value : (b.voiceAccent || "en-US");
            var voiceEmotionMode = emoEl ? emoEl.value : (b.voiceEmotionMode || "auto");

            if (!script) {
                window.tsApp.toast("Paste script teks terlebih dahulu.", "error");
                return;
            }

            var cfg = (window.tsDB && window.tsDB.get("config")) || {};
            var scriptUrl = (cfg.gdrive && cfg.gdrive.scriptUrl) ? String(cfg.gdrive.scriptUrl).trim() : "";
            if (!scriptUrl) {
                window.tsApp.toast("URL Google Apps Script belum diatur di menu Pengaturan.", "error");
                return;
            }

            var analysis = analyzeScript(script, voiceMode, b.voiceCast, b.voiceSingle || "f_dewasa", voiceEmotionMode);
            if (analysis.turns.length === 0) return;

            var modeKey = slug + "__" + b.id;
            var setProgress = function(msg) {
                _busyMap[modeKey] = msg;
                var pEl = document.getElementById("rb-v-prog-" + bIdx);
                if (pEl) pEl.textContent = msg;
            };

            setProgress("⏳ Menyiapkan suara (0/" + analysis.turns.length + ")...");
            if (window.tsRuangBelajar) window.tsRuangBelajar.rerender();

            try {
                var targetSr = 24000;
                var floatChunks = [];
                var pauses = [];

                for (var i = 0; i < analysis.turns.length; i++) {
                    var turn = analysis.turns[i];
                    var preset = getVoicePresetById(turn.voiceId);
                    setProgress("⏳ Memproses baris " + (i + 1) + " / " + analysis.turns.length + " (" + turn.speaker + " • " + turn.emotion.profile.badge + ")...");

                    var langForTurn = voiceAccent === "id-ID"
                        ? "id-ID"
                        : (voiceMode === "dialog" ? (preset.accent || voiceAccent) : voiceAccent);

                    var rawBuf = await fetchTtsRawMp3Bytes(scriptUrl, turn.text, langForTurn);
                    var shapedPcm = await processTurnPcm(rawBuf, preset, turn.emotion, targetSr);
                    floatChunks.push(shapedPcm);

                    // Tambah jeda +0,5 detik saat berganti pemeran di mode Dialog
                    var basePause = turn.emotion.profile.pauseSec || 0.30;
                    var nextTurn = analysis.turns[i + 1];
                    var actorGapExtra = (voiceMode === "dialog" && nextTurn && nextTurn.speakerKey !== turn.speakerKey) ? 0.50 : 0;
                    pauses.push(basePause + actorGapExtra);
                }

                setProgress("⏳ Menggabungkan & mengubah ke MP3...");
                var merged16 = floatChunksToInt16(floatChunks, pauses, targetSr);
                var encoded = await encodeInt16ToMp3Blob(merged16, targetSr);

                if (_blobCache[b.id] && _blobCache[b.id].blobUrl) {
                    try { URL.revokeObjectURL(_blobCache[b.id].blobUrl); } catch (e) {}
                }
                var blobUrl = URL.createObjectURL(encoded.blob);
                _blobCache[b.id] = { blobUrl: blobUrl, ext: encoded.ext };

                setProgress("⏳ Menyimpan MP3 ke Cloud...");
                var cloudUrl = "";
                try {
                    cloudUrl = await uploadAudioBlobToCloudinary(encoded.blob, encoded.ext, sanitizeFile(b.title || "voice"));
                } catch (upErr) {}

                var lockedCast = Object.assign({}, b.voiceCast || {});
                (analysis.speakers || []).forEach(function(sp) {
                    if (sp && sp.key && sp.voiceId) lockedCast[sp.key] = sp.voiceId;
                });

                saveBlockPatch(slug, bIdx, {
                    voiceMode: voiceMode,
                    voiceAccent: voiceAccent,
                    voiceEmotionMode: voiceEmotionMode,
                    voiceScript: script,
                    voiceCast: lockedCast,
                    voiceSpeakers: analysis.speakers,
                    audioUrl: cloudUrl || b.audioUrl || ""
                }, false);

                _modeMap[modeKey] = "preview";
                window.tsApp.toast("✅ Audio " + encoded.ext.toUpperCase() + " siap diputar & diunduh!", "success");
            } catch (err) {
                window.tsApp.toast("❌ " + (err ? err.message : "Gagal membuat suara."), "error");
            } finally {
                delete _busyMap[modeKey];
                if (window.tsRuangBelajar) window.tsRuangBelajar.rerender();
            }
        },

        downloadMp3: async function(bIdx) {
            var ctx = window.tsRuangBelajar && window.tsRuangBelajar.getActivePageContext();
            if (!ctx) return;
            var b = (getContentsMap()[ctx.page.slug] || [])[bIdx];
            if (!b) return;

            var cached = _blobCache[b.id];
            var ext = (cached && cached.ext) || "mp3";
            var fileName = sanitizeFile(b.title || "trika_voice") + "." + ext;

            if (cached && cached.blobUrl) {
                var a = document.createElement("a");
                a.href = cached.blobUrl;
                a.download = fileName;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                return;
            }

            if (b.audioUrl) {
                try {
                    var resp = await fetch(b.audioUrl);
                    var blob = await resp.blob();
                    var dlUrl = URL.createObjectURL(blob);
                    var a2 = document.createElement("a");
                    a2.href = dlUrl;
                    a2.download = fileName;
                    document.body.appendChild(a2);
                    a2.click();
                    document.body.removeChild(a2);
                    setTimeout(function() { URL.revokeObjectURL(dlUrl); }, 2000);
                } catch (e) {
                    window.open(b.audioUrl, "_blank");
                }
            }
        }
    };
})();